<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\ProductUnit;
use App\Models\RegisteredDevice;
use App\Models\SalesInvoice;
use App\Models\SalesInvoiceItem;
use App\Models\SyncEventLog;
use App\Models\Warehouse;
use App\Services\Catalog\ProductBarcodeService;
use App\Services\Inventory\InventoryLedgerService;
use Carbon\Carbon;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;
use Illuminate\Support\Facades\DB;

class SyncController extends Controller implements HasMiddleware
{
    public function __construct(
        protected InventoryLedgerService $inventoryLedger,
        protected ProductBarcodeService $barcodeService,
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
     * Process batch of offline sync events idempotently.
     */
    public function batch(Request $request)
    {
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
        if (is_string($deviceFingerprint) && trim($deviceFingerprint) !== '') {
            $cleanFingerprint = trim($deviceFingerprint);
            $request->attributes->set('device_fingerprint', $cleanFingerprint);
            RegisteredDevice::bindOrTouch(
                tenantId: $tenantId,
                fingerprint: $cleanFingerprint,
                userId: $user?->id,
                deviceName: $request->input('device_name') ?? $terminalId,
                platform: $request->input('platform') ?? $request->header('X-Device-Platform'),
                appVersion: $request->input('app_version') ?? $request->header('X-App-Version'),
            );
        }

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

            // 1. Idempotency Check: Have we already processed this event_id for this tenant?
            $existingLog = SyncEventLog::where('tenant_id', $tenantId)
                ->where('event_id', $eventId)
                ->first();
            if ($existingLog) {
                $processedEventIds[] = $eventId;
                continue;
            }

            DB::beginTransaction();
            try {
                switch ($eventType) {
                    case 'invoice_created':
                        $this->processInvoiceCreated($payload, $tenantId, $terminalId, $eventId);
                        break;

                    default:
                        // General event fallback
                        break;
                }

                // Record event log
                SyncEventLog::create([
                    'tenant_id' => $tenantId,
                    'terminal_id' => $terminalId,
                    'event_id' => $eventId,
                    'event_type' => $eventType,
                    'payload' => $payload,
                    'status' => 'processed',
                    'synced_at' => Carbon::now(),
                ]);

                DB::commit();
                $processedEventIds[] = $eventId;
            } catch (\Exception $e) {
                DB::rollBack();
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
     * Process an invoice_created event.
     */
    protected function processInvoiceCreated(array $payload, int $tenantId, string $terminalId, string $eventId): void
    {
        $clientUuid = $payload['client_uuid'] ?? $payload['clientUuid'] ?? $eventId;

        // Idempotency check against sales_invoices table scoped to tenant
        $existingInvoice = SalesInvoice::where('tenant_id', $tenantId)
            ->where('client_uuid', $clientUuid)
            ->first();
        if ($existingInvoice) {
            return;
        }

        $grandTotal = $payload['grand_total'] ?? $payload['grandTotal'] ?? 0;

        $invoice = SalesInvoice::create([
            'tenant_id' => $tenantId,
            'client_uuid' => $clientUuid,
            'invoice_no' => $payload['invoice_number'] ?? $payload['invoiceNumber'] ?? ('OFF-' . substr($clientUuid, 0, 8)),
            'invoice_type' => $payload['invoice_type'] ?? $payload['invoiceType'] ?? 'pos_quick',
            'status' => 'completed',
            'source' => 'POS',
            'payment_method' => $payload['payment_method'] ?? $payload['paymentMethod'] ?? 'cash',
            'shift_id' => $payload['shift_id'] ?? $payload['shiftId'] ?? null,
            'cashier_id' => $payload['cashier_id'] ?? $payload['cashierId'] ?? null,
            'client_name' => $payload['client_name'] ?? $payload['clientName'] ?? 'عميل نقدي يومي',
            'terminal_id' => $terminalId,
            'is_offline_sale' => true,
            'subtotal' => $payload['subtotal'] ?? 0,
            'discount_amount' => $payload['discount_total'] ?? $payload['discountTotal'] ?? 0,
            'tax_amount' => $payload['tax_total'] ?? $payload['taxTotal'] ?? 0,
            'total_net' => $grandTotal,
            'paid_amount' => $payload['paid_amount'] ?? $payload['paidAmount'] ?? $grandTotal,
            'remaining_amount' => $payload['remaining_amount'] ?? $payload['remainingAmount'] ?? 0,
            'synced_at' => Carbon::now(),
            'created_at' => $payload['created_at'] ?? $payload['createdAt'] ?? Carbon::now(),
        ]);

        if (!empty($payload['items']) && is_array($payload['items'])) {
            $warehouseId = $payload['warehouse_id'] ?? $payload['warehouseId'] ?? null;
            $warehouse = $warehouseId
                ? Warehouse::where('tenant_id', $tenantId)->where('status', 'active')->find($warehouseId)
                : Warehouse::where('tenant_id', $tenantId)->where('status', 'active')->orderBy('id')->first();

            foreach ($payload['items'] as $item) {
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

                $quantity = (float) ($item['quantity'] ?? 1);
                $explicitFactor = $item['conversion_factor'] ?? $item['conversionFactor'] ?? null;
                $conversionFactor = $this->inventoryLedger->resolveConversionFactor($matchedUnit, $explicitFactor);
                $baseQty = $this->inventoryLedger->calculateBaseQuantity($quantity, $conversionFactor);

                SalesInvoiceItem::create([
                    'tenant_id' => $tenantId,
                    'invoice_id' => $invoice->id,
                    'product_id' => $product?->id,
                    'product_unit_id' => $matchedUnit?->id,
                    'product_name' => $item['product_name'] ?? $item['productName'] ?? ($product?->name ?? 'منتج'),
                    'sku' => $item['sku'] ?? $product?->sku,
                    'barcode' => $item['barcode'] ?? ($matchedUnit?->barcode ?? $product?->barcode ?? ''),
                    'unit_name' => $item['unit_name'] ?? $item['unitName'] ?? $matchedUnit?->name ?? $product?->unit ?? 'قطعة',
                    'conversion_factor' => $conversionFactor,
                    'base_quantity' => $baseQty,
                    'quantity' => $quantity,
                    'unit_price' => $item['unit_price'] ?? $item['unitPrice'] ?? 0,
                    'discount_amount' => $item['discount'] ?? $item['discount_amount'] ?? 0,
                    'total_price' => $item['total'] ?? $item['total_price'] ?? 0,
                ]);

                // Optimistic stock update: allow inventory below zero on concurrent offline depletion.
                if (!$product || $quantity <= 0) {
                    continue;
                }

                $this->inventoryLedger->applyMovement(
                    tenantId: $tenantId,
                    productId: (int) $product->id,
                    warehouse: $warehouse,
                    quantity: $quantity,
                    conversionFactor: $conversionFactor,
                    direction: 'out',
                    referenceType: 'sales_invoice',
                    referenceId: (int) $invoice->id,
                    notes: "صرف مبيعات متزامنة فاتورة [{$invoice->invoice_no}]",
                    userId: $invoice->cashier_id ? (int) $invoice->cashier_id : null,
                    allowNegative: true,
                );
            }
        }
    }
}

