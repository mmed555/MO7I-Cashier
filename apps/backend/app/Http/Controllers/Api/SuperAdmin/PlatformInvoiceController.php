<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\SuperAdmin;

use App\Http\Controllers\Controller;
use App\Models\PlatformInvoice;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Services\AuditLogService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PlatformInvoiceController extends Controller
{
    public function __construct(
        private readonly AuditLogService $auditLogService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $query = PlatformInvoice::query()->with(['tenant', 'plan']);

        if ($request->filled('tenant_id')) {
            $query->where('tenant_id', $request->integer('tenant_id'));
        }

        if ($request->filled('status')) {
            $query->where('status', (string) $request->input('status'));
        }

        if ($request->filled('gateway')) {
            $query->where('gateway', (string) $request->input('gateway'));
        }

        $perPage = max(1, min(100, $request->integer('per_page', 15)));

        return response()->json($query->orderByDesc('id')->paginate($perPage));
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'tenant_id' => ['required', 'integer', 'exists:tenants,id'],
            'plan_id' => ['nullable', 'integer', 'exists:subscription_plans,id'],
            'invoice_number' => ['nullable', 'string', 'max:64', 'unique:platform_invoices,invoice_number'],
            'amount' => ['required', 'numeric', 'min:0'],
            'currency' => ['nullable', 'string', 'max:10'],
            'status' => ['nullable', 'string', 'in:draft,pending,paid,failed,refunded,void'],
            'gateway' => ['nullable', 'string', 'in:stripe,paymob,bank_transfer,cash,manual'],
            'external_reference' => ['nullable', 'string', 'max:255'],
            'period_start' => ['nullable', 'date'],
            'period_end' => ['nullable', 'date'],
            'paid_at' => ['nullable', 'date'],
            'due_date' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $tenant = Tenant::findOrFail((int) $validated['tenant_id']);
        $status = (string) ($validated['status'] ?? 'pending');
        $paidAt = isset($validated['paid_at'])
            ? Carbon::parse((string) $validated['paid_at'])
            : ($status === 'paid' ? Carbon::now() : null);

        $invoice = PlatformInvoice::create([
            'invoice_number' => $validated['invoice_number'] ?? $this->generateInvoiceNumber(),
            'tenant_id' => $tenant->id,
            'plan_id' => $validated['plan_id'] ?? $tenant->plan_id,
            'amount' => (float) $validated['amount'],
            'currency' => strtoupper((string) ($validated['currency'] ?? $tenant->currency ?? 'SAR')),
            'status' => $status,
            'gateway' => (string) ($validated['gateway'] ?? 'manual'),
            'external_reference' => $validated['external_reference'] ?? null,
            'period_start' => $validated['period_start'] ?? null,
            'period_end' => $validated['period_end'] ?? null,
            'paid_at' => $paidAt,
            'due_date' => $validated['due_date'] ?? null,
            'notes' => $validated['notes'] ?? null,
            'recorded_by' => $request->user()?->id,
        ]);

        $this->auditLogService->record(
            action: 'platform_invoice.created',
            actor: $request->user(),
            targetType: 'platform_invoice',
            targetId: $invoice->id,
            tenantId: $tenant->id,
            metadata: [
                'invoice_number' => $invoice->invoice_number,
                'amount' => $invoice->amount,
                'currency' => $invoice->currency,
                'status' => $invoice->status,
                'gateway' => $invoice->gateway,
            ],
            request: $request,
        );

        return response()->json($invoice->load(['tenant', 'plan']), 201);
    }

    public function show(int $id): JsonResponse
    {
        $invoice = PlatformInvoice::with(['tenant', 'plan'])->findOrFail($id);

        return response()->json($invoice);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $invoice = PlatformInvoice::findOrFail($id);

        $validated = $request->validate([
            'tenant_id' => ['sometimes', 'integer', 'exists:tenants,id'],
            'plan_id' => ['nullable', 'integer', 'exists:subscription_plans,id'],
            'amount' => ['sometimes', 'numeric', 'min:0'],
            'currency' => ['sometimes', 'string', 'max:10'],
            'status' => ['sometimes', 'string', 'in:draft,pending,paid,failed,refunded,void'],
            'gateway' => ['sometimes', 'string', 'in:stripe,paymob,bank_transfer,cash,manual'],
            'external_reference' => ['nullable', 'string', 'max:255'],
            'period_start' => ['nullable', 'date'],
            'period_end' => ['nullable', 'date'],
            'paid_at' => ['nullable', 'date'],
            'due_date' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        if (isset($validated['currency'])) {
            $validated['currency'] = strtoupper((string) $validated['currency']);
        }

        $nextStatus = $validated['status'] ?? $invoice->status;
        if ($nextStatus === 'paid' && ! array_key_exists('paid_at', $validated) && $invoice->paid_at === null) {
            $validated['paid_at'] = Carbon::now();
        }

        $previousStatus = $invoice->status;
        $invoice->update($validated);

        $this->auditLogService->record(
            action: 'platform_invoice.updated',
            actor: $request->user(),
            targetType: 'platform_invoice',
            targetId: $invoice->id,
            tenantId: $invoice->tenant_id,
            metadata: [
                'invoice_number' => $invoice->invoice_number,
                'previous_status' => $previousStatus,
                'status' => $invoice->status,
                'amount' => $invoice->amount,
            ],
            request: $request,
        );

        return response()->json($invoice->fresh(['tenant', 'plan']));
    }

    public function recordManualPayment(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'tenant_id' => ['required', 'integer', 'exists:tenants,id'],
            'plan_id' => ['nullable', 'integer', 'exists:subscription_plans,id'],
            'amount' => ['required', 'numeric', 'min:0'],
            'currency' => ['nullable', 'string', 'max:10'],
            'gateway' => ['nullable', 'string', 'in:bank_transfer,cash,manual'],
            'external_reference' => ['nullable', 'string', 'max:255'],
            'extend_days' => ['nullable', 'integer', 'min:1', 'max:3650'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $extendDays = (int) ($validated['extend_days'] ?? 30);

        $invoice = DB::transaction(function () use ($request, $validated, $extendDays): PlatformInvoice {
            $tenant = Tenant::lockForUpdate()->findOrFail((int) $validated['tenant_id']);
            $now = Carbon::now();

            $currentExpires = $tenant->subscription_expires_at
                ? Carbon::parse($tenant->subscription_expires_at)
                : null;
            $baseDate = ($currentExpires && $currentExpires->isFuture()) ? $currentExpires : $now;
            $newExpiresAt = $baseDate->copy()->addDays($extendDays);

            $plan = ! empty($validated['plan_id'])
                ? SubscriptionPlan::find((int) $validated['plan_id'])
                : null;

            $tenantUpdates = [
                'is_active' => true,
                'is_demo' => false,
                'subscription_status' => 'active',
                'grace_period_expires_at' => null,
                'subscription_expires_at' => $newExpiresAt,
                'last_paid_period_end' => $newExpiresAt,
                'suspended_reason' => null,
            ];

            if ($plan) {
                $tenantUpdates['plan_id'] = $plan->id;
                $tenantUpdates['subscription_plan'] = $plan->slug ?? $plan->name;
            }

            $tenant->update($tenantUpdates);

            $currency = strtoupper(trim((string) ($validated['currency'] ?? $tenant->currency ?? 'SAR')));
            $extRef = isset($validated['external_reference']) && trim((string) $validated['external_reference']) !== ''
                ? trim((string) $validated['external_reference'])
                : null;

            $invoice = PlatformInvoice::create([
                'invoice_number' => PlatformInvoice::generateNextInvoiceNumber(),
                'tenant_id' => $tenant->id,
                'plan_id' => $plan?->id ?? $tenant->plan_id,
                'amount' => (float) $validated['amount'],
                'amount_cents' => \App\Services\Billing\CurrencyAmount::toMinorUnitsOrNull($validated['amount'], $currency),
                'refunded_amount_cents' => 0,
                'currency' => $currency,
                'status' => 'paid',
                'gateway' => strtolower(trim((string) ($validated['gateway'] ?? 'manual'))),
                'external_reference' => $extRef,
                'period_start' => $baseDate,
                'period_end' => $newExpiresAt,
                'paid_at' => $now,
                'notes' => $validated['notes'] ?? null,
                'recorded_by' => $request->user()?->id,
            ]);

            $this->auditLogService->record(
                action: 'platform_invoice.manual_payment_recorded',
                actor: $request->user(),
                targetType: 'platform_invoice',
                targetId: $invoice->id,
                tenantId: $tenant->id,
                metadata: [
                    'invoice_number' => $invoice->invoice_number,
                    'amount' => $invoice->amount,
                    'currency' => $invoice->currency,
                    'gateway' => $invoice->gateway,
                    'extend_days' => $extendDays,
                    'plan_id' => $invoice->plan_id,
                    'new_subscription_expires_at' => $newExpiresAt->toIso8601String(),
                ],
                request: $request,
            );

            return $invoice;
        });

        return response()->json($invoice->load(['tenant', 'plan']), 201);
    }

    private function generateInvoiceNumber(): string
    {
        $datePart = Carbon::now()->format('Ymd');

        do {
            $candidate = 'INV-'.$datePart.'-'.strtoupper(Str::random(4));
        } while (PlatformInvoice::where('invoice_number', $candidate)->exists());

        return $candidate;
    }
}
