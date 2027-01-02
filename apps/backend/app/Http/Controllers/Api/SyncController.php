<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CashierShift;
use App\Models\ChartOfAccount;
use App\Models\Customer;
use App\Models\Product;
use App\Models\ProductUnit;
use App\Models\RegisteredDevice;
use App\Models\Role;
use App\Models\Safe;
use App\Models\SalesInvoice;
use App\Models\SalesInvoiceItem;
use App\Models\SyncEventLog;
use App\Models\Tenant;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\AccountingService;
use App\Services\AuditLogService;
use App\Services\Catalog\ProductBarcodeService;
use App\Services\Inventory\InventoryLedgerService;
use App\Services\TreasuryService;
use App\Support\VatCalculator;
use Carbon\Carbon;
use Closure;
use Illuminate\Database\QueryException;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class SyncController extends Controller implements HasMiddleware
{
    /** @var list<string> */
    private const ALLOWED_PAYMENT_METHODS = [
        'cash',
        'card',
        'visa',
        'mastercard',
        'wallet',
        'instapay',
        'vodafone_cash',
        'bank_transfer',
        'credit',
    ];

    public function __construct(
        protected InventoryLedgerService $inventoryLedger,
        protected ProductBarcodeService $barcodeService,
        protected TreasuryService $treasuryService,
        protected AccountingService $accountingService,
        protected AuditLogService $auditLogService,
    ) {
    }

    public static function middleware(): array
    {
        if (class_exists(\Laravel\Sanctum\SanctumServiceProvider::class) || config()->has('auth.guards.sanctum')) {
            return [new Middleware('auth:sanctum')];
        }

        return [
            new Middleware(function (Request $request, Closure $next) {
                if (!$request->user()) {
                    return response()->json(['message' => 'Unauthenticated.'], 401);
                }

                return $next($request);
            }),
        ];
    }

    /**
     * Process batch of offline sync events idempotently with strict authorization,
     * approved-device enforcement, authoritative server-side pricing/factors, and Safe/GL posting.
     */
    public function batch(Request $request)
    {
        /** @var User|null $user */
        $user = $request->user();
        $resolvedTenantId = app()->bound('current_tenant_id')
            ? (int) app('current_tenant_id')
            : ($user?->tenant_id ? (int) $user->tenant_id : null);

        if (!$resolvedTenantId) {
            return response()->json([
                'message' => 'Tenant context is required for synchronization.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        if ($user && $user->tenant_id !== null && (int) $user->tenant_id !== $resolvedTenantId) {
            return response()->json([
                'message' => 'Authenticated user does not belong to the requested tenant.',
                'code' => 'TENANT_MISMATCH',
            ], 403);
        }

        if (!$user || !$this->canSyncPosSales($user, $resolvedTenantId)) {
            return response()->json([
                'message' => 'غير مصرح لك بمزامنة عمليات نقطة البيع.',
                'code' => 'SYNC_PERMISSION_DENIED',
            ], 403);
        }

        $validated = $request->validate([
            'terminal_id' => 'required|string|max:191',
            'tenant_id' => 'nullable|integer',
            'device_fingerprint' => 'nullable|string|max:255',
            'events' => 'required|array',
            'events.*.event_id' => 'required|uuid',
            'events.*.event_type' => 'required|string|max:100',
            'events.*.payload' => 'required|array',
            'events.*.timestamp' => 'required|string',
            'events.*.tenant_id' => 'nullable|integer',
            'events.*.terminal_id' => 'nullable|string|max:191',
        ]);

        if (isset($validated['tenant_id']) && (int) $validated['tenant_id'] !== $resolvedTenantId) {
            return response()->json([
                'message' => 'Batch tenant_id does not match resolved tenant context.',
                'code' => 'TENANT_MISMATCH',
            ], 403);
        }

        // Bind resolved tenant to container so TenantScope is active even without X-Tenant-ID header
        app()->instance('current_tenant_id', $resolvedTenantId);
        config(['tenant.current_id' => $resolvedTenantId]);

        $tenantId = $resolvedTenantId;
        $terminalId = $validated['terminal_id'];
        $deviceFingerprint = $validated['device_fingerprint'] ?? $request->header('X-Device-Fingerprint');

        if (!is_string($deviceFingerprint) || trim($deviceFingerprint) === '') {
            return response()->json([
                'message' => 'بصمة الجهاز مطلوبة لإتمام عملية المزامنة.',
                'code' => 'DEVICE_FINGERPRINT_REQUIRED',
            ], 403);
        }

        $cleanFingerprint = trim($deviceFingerprint);
        $request->attributes->set('device_fingerprint', $cleanFingerprint);

        // Enforce approved, non-revoked RegisteredDevice (never auto-approve unknown devices)
        RegisteredDevice::assertApprovedForSync(
            tenantId: $tenantId,
            fingerprint: $cleanFingerprint,
            userId: $user->id,
            deviceName: $request->input('device_name') ?? $terminalId,
            platform: $request->input('platform') ?? $request->header('X-Device-Platform'),
            appVersion: $request->input('app_version') ?? $request->header('X-App-Version'),
        );

        $events = $validated['events'];
        $processedEventIds = [];
        $failedEventIds = [];

        foreach ($events as $event) {
            $eventId = $event['event_id'];
            $eventType = $event['event_type'];
            $payload = $event['payload'];

            if (isset($event['tenant_id']) && (int) $event['tenant_id'] !== $tenantId) {
                $failedEventIds[] = [
                    'event_id' => $eventId,
                    'reason' => 'Tenant mismatch on sync event.',
                ];
                continue;
            }

            /** @var list<array{action: string, metadata: array<string, mixed>}> $pendingAudits */
            $pendingAudits = [];

            try {
                DB::transaction(function () use ($eventType, $payload, $tenantId, $terminalId, $eventId, $user, &$pendingAudits): void {
                    // Atomic idempotency check inside DB transaction (explicit cross-tenant check)
                    $existingLog = SyncEventLog::withoutGlobalScopes()
                        ->where('event_id', $eventId)
                        ->lockForUpdate()
                        ->first();
                    if ($existingLog) {
                        if ((int) $existingLog->tenant_id !== $tenantId) {
                            throw new InvalidArgumentException('Event identifier conflict across tenants.');
                        }

                        return;
                    }

                    // Claim event_id first so concurrent workers hit the DB unique constraint immediately
                    $eventLog = SyncEventLog::create([
                        'tenant_id' => $tenantId,
                        'terminal_id' => $terminalId,
                        'event_id' => $eventId,
                        'event_type' => $eventType,
                        'payload' => $payload,
                        'status' => 'processed',
                        'synced_at' => Carbon::now(),
                    ]);

                    switch ($eventType) {
                        case 'invoice_created':
                            $this->processInvoiceCreated($payload, $tenantId, $terminalId, $eventId, $user, $pendingAudits);
                            break;

                        default:
                            // General event fallback
                            break;
                    }

                    $eventLog->touch();
                });

                $this->flushAuditEvents($pendingAudits, $user, $tenantId, $request);
                $processedEventIds[] = $eventId;
            } catch (QueryException $e) {
                $this->flushAuditEvents($pendingAudits, $user, $tenantId, $request);
                if ($this->isUniqueConstraintViolation($e)) {
                    $existingLog = SyncEventLog::withoutGlobalScopes()
                        ->where('tenant_id', $tenantId)
                        ->where('event_id', $eventId)
                        ->first();
                    if ($existingLog) {
                        $processedEventIds[] = $eventId;
                        continue;
                    }
                }

                $failedEventIds[] = [
                    'event_id' => $eventId,
                    'reason' => 'Sync event persistence failed.',
                ];
            } catch (\Throwable $e) {
                // Persist security/tampering audit events outside the rolled-back transaction
                $this->flushAuditEvents($pendingAudits, $user, $tenantId, $request);
                $failedEventIds[] = [
                    'event_id' => $eventId,
                    'reason' => $e->getMessage(),
                ];
            }
        }

        return response()->json([
            'processed_event_ids' => $processedEventIds,
            'failed_event_ids' => $failedEventIds,
            'synced_at' => Carbon::now()->toIso8601String(),
        ]);
    }

    /**
     * Authorize POS offline sync access (rejects drivers, customers, and roles lacking POS sale rights).
     */
    private function canSyncPosSales(User $user, int $tenantId): bool
    {
        if (!$user->is_active) {
            return false;
        }

        if ($user->isSuperAdmin()) {
            return true;
        }

        if (!empty($user->role_id)) {
            $role = Role::find($user->role_id);
            if (
                !$role
                || !$role->is_active
                || ($role->tenant_id !== null && (int) $role->tenant_id !== $tenantId)
            ) {
                return false;
            }

            return $role->hasActionPermission('sales_create_invoice')
                || $role->hasActionPermission('pos_sell');
        }

        return in_array($user->user_type, ['owner', 'admin', 'tenant_admin', 'cashier', 'supervisor', 'manager'], true);
    }

    /**
     * Process an invoice_created event with authoritative server-side pricing, conversion factors,
     * identity binding, payment/credit integrity, audit variance tracking, and atomic Safe/GL posting.
     *
     * @param  list<array{action: string, metadata: array<string, mixed>}>  $pendingAudits
     */
    protected function processInvoiceCreated(
        array $payload,
        int $tenantId,
        string $terminalId,
        string $eventId,
        User $user,
        array &$pendingAudits,
    ): void {
        $clientUuid = (string) ($payload['client_uuid'] ?? $payload['clientUuid'] ?? $eventId);

        // Idempotency check against sales_invoices table scoped to tenant
        $existingInvoice = SalesInvoice::withoutGlobalScopes()
            ->where('client_uuid', $clientUuid)
            ->lockForUpdate()
            ->first();
        if ($existingInvoice) {
            if ((int) $existingInvoice->tenant_id !== $tenantId) {
                throw new InvalidArgumentException('Invoice client UUID conflict across tenants.');
            }

            return;
        }

        $rawItems = $payload['items'] ?? null;
        if (!is_array($rawItems) || count($rawItems) === 0) {
            throw new InvalidArgumentException('Offline invoice must contain at least one item.');
        }

        $paymentMethod = strtolower(trim((string) ($payload['payment_method'] ?? $payload['paymentMethod'] ?? 'cash')));
        if (!in_array($paymentMethod, self::ALLOWED_PAYMENT_METHODS, true)) {
            throw new InvalidArgumentException("Unsupported payment method: {$paymentMethod}.");
        }

        // Bind cashier_id strictly to authenticated user; audit if payload attempted spoofing
        $claimedCashierId = $payload['cashier_id'] ?? $payload['cashierId'] ?? null;
        if ($claimedCashierId !== null && (int) $claimedCashierId !== (int) $user->id) {
            $pendingAudits[] = [
                'action' => 'sync.cashier_id_mismatch',
                'metadata' => [
                    'event_id' => $eventId,
                    'claimed_cashier_id' => (int) $claimedCashierId,
                    'authenticated_user_id' => (int) $user->id,
                    'terminal_id' => $terminalId,
                ],
            ];
        }

        // Validate shift_id strictly belongs to tenant, is open, and owned by user (unless treasury manager)
        $shiftId = null;
        $requestedShiftId = $payload['shift_id'] ?? $payload['shiftId'] ?? null;
        if (!empty($requestedShiftId) && is_numeric($requestedShiftId)) {
            $shift = CashierShift::where('tenant_id', $tenantId)
                ->where('status', 'open')
                ->find((int) $requestedShiftId);
            if ($shift && ((int) $shift->user_id === (int) $user->id || $user->hasActionPermission('treasury_manage'))) {
                $shiftId = $shift->id;
            }
        }

        // Bound offline created_at within safe window (-30 days .. +5 minutes)
        $createdAt = $this->resolveBoundedCreatedAt($payload['created_at'] ?? $payload['createdAt'] ?? null);

        $warehouseId = $payload['warehouse_id'] ?? $payload['warehouseId'] ?? null;
        $warehouse = $warehouseId
            ? Warehouse::where('tenant_id', $tenantId)->where('status', 'active')->find($warehouseId)
            : Warehouse::where('tenant_id', $tenantId)->where('status', 'active')->orderBy('id')->first();

        $canChangePrice = $user->hasActionPermission('change_sale_price');
        $canApplyDiscount = $user->hasActionPermission('apply_custom_discount');

        $preparedItems = [];
        $resolvedProductCount = 0;
        $subtotal = 0.0;
        $taxableSubtotal = 0.0;
        $totalCost = 0.0;

        foreach ($rawItems as $item) {
            if (!is_array($item)) {
                throw new InvalidArgumentException('Malformed item entry in offline invoice.');
            }

            $requestedProductId = $item['product_id'] ?? $item['productId'] ?? null;
            $itemBarcode = isset($item['barcode']) ? trim((string) $item['barcode']) : '';
            $product = !empty($requestedProductId)
                ? Product::with('units')->where('tenant_id', $tenantId)->find($requestedProductId)
                : null;

            $matchedUnit = null;
            if (!$product && $itemBarcode !== '') {
                $resolvedUnit = $this->barcodeService->resolveByCode($tenantId, $itemBarcode);
                if ($resolvedUnit && $resolvedUnit->product && (int) $resolvedUnit->product->tenant_id === $tenantId) {
                    $matchedUnit = $resolvedUnit;
                    $product = $resolvedUnit->product;
                }
            }

            if ($product && !$matchedUnit) {
                $requestedUnitId = $item['product_unit_id'] ?? $item['productUnitId'] ?? null;
                $itemUnitName = $item['unit_name'] ?? $item['unitName'] ?? null;

                if (!empty($requestedUnitId)) {
                    $matchedUnit = $product->units->firstWhere('id', (int) $requestedUnitId);
                }
                if (!$matchedUnit && $itemBarcode !== '') {
                    $matchedUnit = $product->units->firstWhere('barcode', $itemBarcode);
                    if (!$matchedUnit) {
                        $matchedUnit = ProductUnit::where('tenant_id', $tenantId)
                            ->where('product_id', $product->id)
                            ->where('barcode', $itemBarcode)
                            ->first();
                    }
                    if (!$matchedUnit) {
                        $resolvedUnit = $this->barcodeService->resolveByCode($tenantId, $itemBarcode);
                        if ($resolvedUnit && (int) $resolvedUnit->product_id === (int) $product->id) {
                            $matchedUnit = $resolvedUnit;
                        }
                    }
                }
                if (!$matchedUnit && !empty($itemUnitName)) {
                    $matchedUnit = $product->units->firstWhere('name', (string) $itemUnitName);
                }
            }

            $quantity = $this->parseFiniteFloat($item['quantity'] ?? null, 'Item quantity');
            if ($quantity <= 0) {
                throw new InvalidArgumentException('Item quantity must be greater than zero.');
            }

            // NEVER trust client conversion_factor: strictly derive from DB ProductUnit (or 1.0 for base unit)
            $conversionFactor = $this->inventoryLedger->resolveConversionFactor($matchedUnit, null);
            $baseQty = $this->inventoryLedger->calculateBaseQuantity($quantity, $conversionFactor);

            $clientPriceRaw = $item['unit_price'] ?? $item['unitPrice'] ?? null;
            $clientDiscountRaw = $item['discount'] ?? $item['discount_amount'] ?? 0;
            $clientDiscount = $this->parseFiniteFloat($clientDiscountRaw, 'Item discount');
            if ($clientDiscount < 0) {
                throw new InvalidArgumentException('Negative item discount is not permitted.');
            }

            $unitPrice = 0.0;
            $lineDiscount = 0.0;
            $lineTotal = 0.0;
            $lineCost = 0.0;

            if ($product) {
                $resolvedProductCount++;
                $catalogPrice = $this->resolveAuthoritativeUnitPrice($product, $matchedUnit, $conversionFactor);
                $effectivePrice = $catalogPrice;

                if ($clientPriceRaw !== null && $clientPriceRaw !== '') {
                    $clientPrice = round($this->parseFiniteFloat($clientPriceRaw, 'Item unit price'), 2);
                    if ($clientPrice < 0) {
                        throw new InvalidArgumentException('Negative unit price is not permitted.');
                    }

                    if ($catalogPrice > 0 && $clientPrice < ($catalogPrice - 0.01)) {
                        if (!$canChangePrice || $clientPrice <= 0) {
                            $pendingAudits[] = [
                                'action' => 'sync.price_tampering_rejected',
                                'metadata' => [
                                    'event_id' => $eventId,
                                    'product_id' => $product->id,
                                    'catalog_price' => $catalogPrice,
                                    'client_price' => $clientPrice,
                                    'terminal_id' => $terminalId,
                                ],
                            ];

                            throw new InvalidArgumentException(
                                "Unit price tampering detected for product {$product->id}: expected {$catalogPrice}, received {$clientPrice}."
                            );
                        }

                        $effectivePrice = $clientPrice;
                        $pendingAudits[] = [
                            'action' => 'sync.price_variance',
                            'metadata' => [
                                'event_id' => $eventId,
                                'product_id' => $product->id,
                                'catalog_price' => $catalogPrice,
                                'applied_price' => $effectivePrice,
                                'terminal_id' => $terminalId,
                            ],
                        ];
                    } elseif ($clientPrice > $catalogPrice + 0.01 && $canChangePrice) {
                        $effectivePrice = $clientPrice;
                    }
                }

                $lineGross = round($quantity * $effectivePrice, 2);
                if ($clientDiscount > 0.001) {
                    if (!$canApplyDiscount) {
                        throw new InvalidArgumentException('Custom line discount requires supervisor/discount permission.');
                    }
                    $lineDiscount = min($lineGross, round($clientDiscount, 2));
                }

                $unitPrice = $effectivePrice;
                $lineTotal = max(0.0, round($lineGross - $lineDiscount, 2));

                $baseUnitCost = (float) ($product->purchase_price ?? $product->cost_price ?? 0);
                $lineCost = round($baseQty * $baseUnitCost, 2);

                $subtotal = round($subtotal + $lineTotal, 2);
                if ((bool) ($product->is_taxable ?? false)) {
                    $taxableSubtotal = round($taxableSubtotal + $lineTotal, 2);
                }
                $totalCost = round($totalCost + $lineCost, 2);
            } else {
                // Unresolved / cross-tenant product reference: isolate (zero financial contribution, no stock movement)
                $pendingAudits[] = [
                    'action' => 'sync.unresolved_product_isolated',
                    'metadata' => [
                        'event_id' => $eventId,
                        'requested_product_id' => $requestedProductId,
                        'barcode' => $itemBarcode,
                        'terminal_id' => $terminalId,
                    ],
                ];
            }

            $preparedItems[] = [
                'product' => $product,
                'matched_unit' => $matchedUnit,
                'raw' => $item,
                'conversion_factor' => $conversionFactor,
                'base_quantity' => $baseQty,
                'quantity' => $quantity,
                'unit_price' => $unitPrice,
                'discount_amount' => $lineDiscount,
                'total_price' => $lineTotal,
                'cost_price' => $lineCost,
            ];
        }

        if ($resolvedProductCount === 0) {
            throw new InvalidArgumentException('Offline invoice contains no valid products belonging to this tenant.');
        }

        // Invoice-level discount validation
        $requestedInvoiceDiscount = $this->parseFiniteFloat(
            $payload['discount_total'] ?? $payload['discountTotal'] ?? $payload['discount_amount'] ?? 0,
            'Invoice discount'
        );
        if ($requestedInvoiceDiscount < 0) {
            throw new InvalidArgumentException('Negative invoice discount is not permitted.');
        }
        if ($requestedInvoiceDiscount > 0.001 && !$canApplyDiscount) {
            throw new InvalidArgumentException('Invoice discount requires discount permission.');
        }
        $invoiceDiscount = min($subtotal, round($requestedInvoiceDiscount, 2));

        // Server-side tax & grand total calculation
        $tenant = Tenant::find($tenantId);
        $currency = strtoupper((string) ($tenant?->currency ?: 'SAR'));
        $vatDefaults = VatCalculator::defaultsForCurrency($currency);
        $vatRate = $tenant?->vat_rate !== null ? (float) $tenant->vat_rate : $vatDefaults['vat_rate'];
        $vatMode = in_array($tenant?->vat_mode, ['inclusive', 'exclusive'], true)
            ? (string) $tenant->vat_mode
            : $vatDefaults['vat_mode'];

        $taxAmount = 0.0;
        $totalNet = max(0.0, round($subtotal - $invoiceDiscount, 2));
        if ($taxableSubtotal > 0 && $vatRate > 0) {
            $taxableAfterDiscount = max(0.0, round($taxableSubtotal - min($taxableSubtotal, $invoiceDiscount), 2));
            $nonTaxableAfterDiscount = max(0.0, round(($subtotal - $taxableSubtotal) - max(0.0, $invoiceDiscount - $taxableSubtotal), 2));
            $breakdown = VatCalculator::breakdown($taxableAfterDiscount, $vatRate, $vatMode);
            $taxAmount = round((float) $breakdown['tax'], 2);
            $totalNet = round((float) $breakdown['gross'] + $nonTaxableAfterDiscount, 2);
        }

        // Payment & Credit Integrity Enforcement
        $customerIdRaw = $payload['customer_id'] ?? $payload['customerId'] ?? null;
        $customer = null;
        if (!empty($customerIdRaw) && is_numeric($customerIdRaw)) {
            $customer = Customer::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->whereKey((int) $customerIdRaw)
                ->lockForUpdate()
                ->first();
            if (!$customer) {
                throw new InvalidArgumentException('Specified customer does not belong to this tenant.');
            }
        }

        $rawPaid = $payload['paid_amount'] ?? $payload['paidAmount'] ?? null;
        if ($rawPaid !== null && $rawPaid !== '') {
            $paidRequested = round($this->parseFiniteFloat($rawPaid, 'Paid amount'), 2);
            if ($paidRequested < 0) {
                throw new InvalidArgumentException('Negative paid_amount is not permitted.');
            }
        } else {
            $paidRequested = $paymentMethod === 'credit' ? 0.0 : $totalNet;
        }

        if ($paymentMethod === 'credit') {
            if (!$customer) {
                throw new InvalidArgumentException('Offline credit sales require a verified tenant customer_id.');
            }
            if (
                $customer->is_active === false
                || strtolower((string) ($customer->credit_status ?? '')) === 'blacklisted'
                || (bool) ($customer->blacklisted ?? false)
            ) {
                throw new InvalidArgumentException('Credit sales are blocked for blacklisted or inactive customers.');
            }
            $paidAmount = round(min($paidRequested, $totalNet), 2);
            $remainingAmount = max(0.0, round($totalNet - $paidAmount, 2));

            $creditLimit = (float) ($customer->credit_limit ?? 0);
            if ($remainingAmount > 0 && $creditLimit > 0) {
                $projectedBalance = round((float) ($customer->current_balance ?? 0) + $remainingAmount, 2);
                if ($projectedBalance > $creditLimit + 0.001 && !$user->hasActionPermission('override_credit_limit')) {
                    throw new InvalidArgumentException('Customer credit limit exceeded for offline credit sale.');
                }
            }
        } else {
            // Non-credit sales (cash/card/wallet) MUST be fully collected to prevent silent cash skimming
            if ($rawPaid !== null && $rawPaid !== '' && $paidRequested < ($totalNet - 0.01)) {
                $pendingAudits[] = [
                    'action' => 'sync.underpayment_rejected',
                    'metadata' => [
                        'event_id' => $eventId,
                        'payment_method' => $paymentMethod,
                        'expected_total' => $totalNet,
                        'claimed_paid' => $paidRequested,
                        'terminal_id' => $terminalId,
                    ],
                ];
                throw new InvalidArgumentException(
                    "Underpayment rejected for {$paymentMethod} offline sale: expected {$totalNet}, received {$paidRequested}."
                );
            }
            $paidAmount = $totalNet;
            $remainingAmount = 0.0;
        }

        $invoice = SalesInvoice::create([
            'tenant_id' => $tenantId,
            'client_uuid' => $clientUuid,
            'invoice_no' => $payload['invoice_number'] ?? $payload['invoiceNumber'] ?? ('OFF-' . substr($clientUuid, 0, 8)),
            'invoice_type' => $payload['invoice_type'] ?? $payload['invoiceType'] ?? 'pos_quick',
            'status' => 'completed',
            'source' => 'POS',
            'payment_method' => $paymentMethod,
            'shift_id' => $shiftId,
            'cashier_id' => $user->id,
            'customer_id' => $customer?->id,
            'client_name' => $payload['client_name'] ?? $payload['clientName'] ?? ($customer?->name ?? 'عميل نقدي يومي'),
            'terminal_id' => $terminalId,
            'is_offline_sale' => true,
            'subtotal' => $subtotal,
            'discount_amount' => $invoiceDiscount,
            'tax_amount' => $taxAmount,
            'total_net' => $totalNet,
            'paid_amount' => $paidAmount,
            'remaining_amount' => $remainingAmount,
            'total_cost' => $totalCost,
            'total_profit' => round(($totalNet - $taxAmount) - $totalCost, 2),
            'synced_at' => Carbon::now(),
            'created_at' => $createdAt,
        ]);

        if ($customer && $remainingAmount > 0) {
            $customer->current_balance = round((float) ($customer->current_balance ?? 0) + $remainingAmount, 2);
            $customer->save();
        }

        foreach ($preparedItems as $entry) {
            /** @var Product|null $product */
            $product = $entry['product'];
            /** @var ProductUnit|null $matchedUnit */
            $matchedUnit = $entry['matched_unit'];
            $item = $entry['raw'];

            SalesInvoiceItem::create([
                'tenant_id' => $tenantId,
                'invoice_id' => $invoice->id,
                'product_id' => $product?->id,
                'product_unit_id' => $matchedUnit?->id,
                'product_name' => $item['product_name'] ?? $item['productName'] ?? ($product?->name ?? 'منتج'),
                'sku' => $item['sku'] ?? $product?->sku,
                'barcode' => $item['barcode'] ?? ($matchedUnit?->barcode ?? $product?->barcode ?? ''),
                'unit_name' => $item['unit_name'] ?? $item['unitName'] ?? $matchedUnit?->name ?? $product?->unit ?? 'قطعة',
                'conversion_factor' => $entry['conversion_factor'],
                'base_quantity' => $entry['base_quantity'],
                'quantity' => $entry['quantity'],
                'unit_price' => $entry['unit_price'],
                'discount_amount' => $entry['discount_amount'],
                'total_price' => $entry['total_price'],
            ]);

            if (!$product || $entry['quantity'] <= 0) {
                continue;
            }

            // Optimistic stock update: allow inventory below zero on concurrent offline depletion.
            $this->inventoryLedger->applyMovement(
                tenantId: $tenantId,
                productId: (int) $product->id,
                warehouse: $warehouse,
                quantity: (float) $entry['quantity'],
                conversionFactor: (float) $entry['conversion_factor'],
                direction: 'out',
                referenceType: 'sales_invoice',
                referenceId: (int) $invoice->id,
                notes: "صرف مبيعات متزامنة فاتورة [{$invoice->invoice_no}]",
                userId: (int) $user->id,
                allowNegative: true,
            );
        }

        // Post corresponding Treasury SafeTransaction & General Ledger JournalEntry
        $this->postTreasuryAndAccounting($invoice, $tenantId, $user, $shiftId, $paidAmount, $remainingAmount, $taxAmount, $totalCost);
    }

    private function parseFiniteFloat(mixed $value, string $label): float
    {
        if (!is_numeric($value)) {
            throw new InvalidArgumentException("{$label} must be a valid number.");
        }
        $floatVal = (float) $value;
        if (!is_finite($floatVal)) {
            throw new InvalidArgumentException("{$label} must be a finite number.");
        }

        return $floatVal;
    }

    private function resolveAuthoritativeUnitPrice(Product $product, ?ProductUnit $unit, float $conversionFactor): float
    {
        if ($unit && (float) ($unit->selling_price ?? 0) > 0) {
            return round((float) $unit->selling_price, 2);
        }

        $basePrice = 0.0;
        foreach ([$product->selling_price, $product->sale_price, $product->price] as $candidate) {
            if ($candidate !== null && is_numeric($candidate) && (float) $candidate > 0) {
                $basePrice = (float) $candidate;
                break;
            }
        }

        if ($conversionFactor > 0 && abs($conversionFactor - 1.0) > 0.0001 && $basePrice > 0) {
            return round($basePrice * $conversionFactor, 2);
        }

        return round(max(0.0, $basePrice), 2);
    }

    private function resolveBoundedCreatedAt(mixed $raw): Carbon
    {
        $now = Carbon::now();
        if (!is_string($raw) || trim($raw) === '') {
            return $now;
        }

        try {
            $parsed = Carbon::parse($raw);
        } catch (\Throwable) {
            return $now;
        }

        if ($parsed->greaterThan($now->copy()->addMinutes(5)) || $parsed->lessThan($now->copy()->subDays(30))) {
            return $now;
        }

        return $parsed;
    }

    private function postTreasuryAndAccounting(
        SalesInvoice $invoice,
        int $tenantId,
        User $user,
        ?int $shiftId,
        float $collected,
        float $remaining,
        float $tax,
        float $totalCost,
    ): void {
        if ($collected > 0) {
            $safe = null;
            if (in_array($invoice->payment_method, ['card', 'visa', 'mastercard', 'bank_transfer'], true)) {
                $safe = Safe::where('tenant_id', $tenantId)->where('type', 'bank_account')->where('status', 'active')->first();
            } elseif (in_array($invoice->payment_method, ['wallet', 'instapay', 'vodafone_cash'], true)) {
                $safe = Safe::where('tenant_id', $tenantId)->where('type', 'digital_wallet')->where('status', 'active')->first();
            }
            if (!$safe) {
                $safe = Safe::where('tenant_id', $tenantId)->where('type', 'pos_drawer')->where('status', 'active')->first()
                    ?? Safe::where('tenant_id', $tenantId)->where('status', 'active')->first();
            }

            if ($safe) {
                $txType = in_array($invoice->payment_method, ['card', 'visa', 'mastercard'], true) ? 'sales_card' : 'sales_cash';
                $this->treasuryService->recordTransaction(
                    $safe->id,
                    'debit',
                    $txType,
                    $collected,
                    "تحصيل مبيعات متزامنة فاتورة [{$invoice->invoice_no}] - العميل: {$invoice->client_name}",
                    [
                        'shift_id' => $shiftId,
                        'source_document_type' => 'SalesInvoice',
                        'source_document_id' => $invoice->id,
                        'source_document_number' => $invoice->invoice_no,
                        'entity_type' => 'customer',
                        'entity_id' => $invoice->customer_id,
                        'entity_name' => $invoice->client_name,
                        'created_by' => $user->id,
                    ]
                );
            }
        }

        if ((float) $invoice->total_net <= 0) {
            return;
        }

        $cashCode = in_array($invoice->payment_method, ['card', 'visa', 'mastercard', 'wallet', 'instapay', 'vodafone_cash', 'bank_transfer'], true)
            ? '1120'
            : '1112';

        $cashAccount = ChartOfAccount::where('tenant_id', $tenantId)->where('code', $cashCode)->first()
            ?? ChartOfAccount::where('tenant_id', $tenantId)->where('code', '1111')->first();
        $salesAccount = ChartOfAccount::where('tenant_id', $tenantId)->where('code', '4101')->first();

        if (!$cashAccount || !$salesAccount) {
            return;
        }

        $lines = [];
        if ($collected > 0) {
            $lines[] = [
                'account_id' => $cashAccount->id,
                'debit' => round($collected, 2),
                'credit' => 0,
                'description' => "تحصيل مبيعات متزامنة فاتورة [{$invoice->invoice_no}]",
            ];
        }
        if ($remaining > 0) {
            $arAccount = ChartOfAccount::where('tenant_id', $tenantId)->where('code', '1130')->first();
            if ($arAccount) {
                $lines[] = [
                    'account_id' => $arAccount->id,
                    'debit' => round($remaining, 2),
                    'credit' => 0,
                    'description' => "ذمم مبيعات متزامنة فاتورة [{$invoice->invoice_no}]",
                ];
            } else {
                // Skip unbalanced GL if AR account is not configured for this tenant
                return;
            }
        }

        $netRevenue = round(max(0.0, (float) $invoice->total_net - $tax), 2);
        $salesLineIndex = null;
        if ($netRevenue > 0) {
            $salesLineIndex = count($lines);
            $lines[] = [
                'account_id' => $salesAccount->id,
                'debit' => 0,
                'credit' => $netRevenue,
                'description' => "إيراد مبيعات متزامنة فاتورة [{$invoice->invoice_no}]",
            ];
        }
        if ($tax > 0) {
            // Canonical Output VAT account code is 2120 (matching SalesController & AccountingService)
            $vatAccount = ChartOfAccount::where('tenant_id', $tenantId)->where('code', '2120')->first();
            if ($vatAccount) {
                $lines[] = [
                    'account_id' => $vatAccount->id,
                    'debit' => 0,
                    'credit' => round($tax, 2),
                    'description' => "ضريبة قيمة مضافة فاتورة متزامنة [{$invoice->invoice_no}]",
                ];
            } elseif ($salesLineIndex !== null) {
                $lines[$salesLineIndex]['credit'] = round($lines[$salesLineIndex]['credit'] + $tax, 2);
            } else {
                $lines[] = [
                    'account_id' => $salesAccount->id,
                    'debit' => 0,
                    'credit' => round($tax, 2),
                    'description' => "إيراد مبيعات متزامنة شامل الضريبة [{$invoice->invoice_no}]",
                ];
            }
        }

        // Optional COGS (5101) / Inventory (1210) recognition when CoA accounts exist
        if ($totalCost > 0) {
            $cogsAccount = ChartOfAccount::where('tenant_id', $tenantId)->where('code', '5101')->first();
            $inventoryAccount = ChartOfAccount::where('tenant_id', $tenantId)->where('code', '1210')->first();
            if ($cogsAccount && $inventoryAccount) {
                $lines[] = [
                    'account_id' => $cogsAccount->id,
                    'debit' => round($totalCost, 2),
                    'credit' => 0,
                    'description' => "تكلفة بضاعة مباعة متزامنة [{$invoice->invoice_no}]",
                ];
                $lines[] = [
                    'account_id' => $inventoryAccount->id,
                    'debit' => 0,
                    'credit' => round($totalCost, 2),
                    'description' => "منصرف مخزون مبيعات متزامنة [{$invoice->invoice_no}]",
                ];
            }
        }

        if (count($lines) >= 2) {
            $this->accountingService->postEntry([
                'entry_date' => Carbon::now()->toDateString(),
                'type' => 'automated',
                'source_document_type' => 'SalesInvoice',
                'source_document_id' => $invoice->id,
                'source_document_number' => $invoice->invoice_no,
                'notes' => "قيد مبيعات متزامنة فاتورة [{$invoice->invoice_no}]",
                'lines' => $lines,
            ], $user->id);
        }
    }

    /**
     * @param  list<array{action: string, metadata: array<string, mixed>}>  $pendingAudits
     */
    private function flushAuditEvents(array $pendingAudits, User $actor, int $tenantId, Request $request): void
    {
        foreach ($pendingAudits as $entry) {
            try {
                $this->auditLogService->record(
                    action: $entry['action'],
                    actor: $actor,
                    targetType: 'sync_batch',
                    targetId: $tenantId,
                    tenantId: $tenantId,
                    metadata: $entry['metadata'],
                    request: $request,
                );
            } catch (\Throwable) {
                // Never break sync response on secondary audit write failure
            }
        }
    }

    private function isUniqueConstraintViolation(QueryException $e): bool
    {
        $sqlState = (string) ($e->errorInfo[0] ?? $e->getCode());

        return in_array($sqlState, ['23000', '23505'], true);
    }
}
