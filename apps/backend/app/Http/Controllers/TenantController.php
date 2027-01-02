<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Models\ImpersonationSession;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\User;
use App\Services\AuditLogService;
use App\Services\TenantProvisioningService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Laravel\Sanctum\PersonalAccessToken;

class TenantController extends Controller
{
    public function __construct(
        private readonly TenantProvisioningService $provisioningService,
        private readonly AuditLogService $auditLogService,
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $query = Tenant::query()
            ->select('tenants.*')
            ->with('plan')
            ->withCount(['users', 'products', 'invoices']);

        if (Schema::hasTable('registered_devices')) {
            $query->addSelect([
                'devices_count' => DB::table('registered_devices')
                    ->selectRaw('COUNT(*)')
                    ->whereColumn('registered_devices.tenant_id', 'tenants.id'),
            ]);
        }

        if ($request->filled('search')) {
            $search = strtolower(trim((string) $request->input('search')));
            $query->where(function ($subQuery) use ($search) {
                $subQuery->whereRaw('LOWER(name) LIKE ?', ["%{$search}%"])
                    ->orWhereRaw('LOWER(COALESCE(slug, \'\')) LIKE ?', ["%{$search}%"])
                    ->orWhereRaw('LOWER(subdomain) LIKE ?', ["%{$search}%"])
                    ->orWhereRaw('LOWER(COALESCE(owner_name, \'\')) LIKE ?', ["%{$search}%"])
                    ->orWhereRaw('LOWER(COALESCE(email, \'\')) LIKE ?', ["%{$search}%"])
                    ->orWhereRaw('LOWER(COALESCE(domain, \'\')) LIKE ?', ["%{$search}%"]);
            });
        }

        if ($request->filled('plan_id')) {
            $query->where('plan_id', $request->integer('plan_id'));
        }

        if ($request->filled('status')) {
            $status = (string) $request->input('status');
            $now = Carbon::now();

            match ($status) {
                'active' => $query->where('is_active', true),
                'inactive' => $query->where('is_active', false),
                'demo' => $query->where('is_demo', true),
                'expired' => $query->where(function ($expiredQuery) use ($now) {
                    $expiredQuery->where(function ($demoQuery) use ($now) {
                        $demoQuery->where('is_demo', true)
                            ->whereNotNull('demo_expires_at')
                            ->where('demo_expires_at', '<', $now);
                    })->orWhere(function ($subQuery) use ($now) {
                        $subQuery->whereNotNull('subscription_expires_at')
                            ->where('subscription_expires_at', '<', $now);
                    })->orWhere('subscription_status', 'suspended');
                }),
                default => null,
            };
        }

        $perPage = max(1, min(100, $request->integer('per_page', 15)));

        return response()->json($query->orderByDesc('id')->paginate($perPage));
    }

    public function store(Request $request): JsonResponse
    {
        if ($request->filled('slug')) {
            $request->merge(['slug' => Str::slug((string) $request->input('slug'))]);
        }
        if ($request->filled('subdomain')) {
            $request->merge(['subdomain' => Str::slug((string) $request->input('subdomain'))]);
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'slug' => ['nullable', 'string', 'max:120', 'unique:tenants,slug'],
            'subdomain' => ['nullable', 'string', 'max:120', 'unique:tenants,subdomain'],
            'domain' => ['nullable', 'string', 'max:255', 'unique:tenants,domain'],
            'plan_id' => ['nullable', 'integer', 'exists:subscription_plans,id'],
            'subscription_plan' => ['nullable', 'string', 'max:100'],
            'owner_name' => ['required', 'string', 'max:255'],
            'owner_email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'owner_password' => ['required', 'string', 'min:6'],
            'owner_phone' => ['nullable', 'string', 'max:50'],
            'currency' => ['nullable', 'string', 'max:10'],
            'is_demo' => ['nullable', 'boolean'],
            'demo_hours' => ['nullable', 'integer', 'min:1', 'max:8760'],
            'demo_days' => ['nullable', 'integer', 'min:1', 'max:365'],
            'subscription_expires_at' => ['nullable', 'date'],
        ]);

        $tenant = $this->provisioningService->provision($validated);

        $this->auditLogService->record(
            action: 'tenant.created',
            actor: $request->user(),
            targetType: 'tenant',
            targetId: $tenant->id,
            tenantId: $tenant->id,
            metadata: [
                'name' => $tenant->name,
                'slug' => $tenant->slug,
                'plan_id' => $tenant->plan_id,
                'is_demo' => (bool) $tenant->is_demo,
                'owner_email' => $tenant->email,
            ],
            request: $request,
        );

        return response()->json($tenant, 201);
    }

    public function storeDemo(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'slug' => ['nullable', 'string', 'max:120'],
            'subdomain' => ['nullable', 'string', 'max:120'],
            'owner_name' => ['nullable', 'string', 'max:255'],
            'owner_email' => ['nullable', 'email', 'max:255', 'unique:users,email'],
            'owner_password' => ['nullable', 'string', 'min:6'],
            'owner_phone' => ['nullable', 'string', 'max:50'],
            'plan_id' => ['nullable', 'integer', 'exists:subscription_plans,id'],
            'duration_hours' => ['nullable', 'integer', 'min:1', 'max:8760'],
            'duration_days' => ['nullable', 'integer', 'min:1', 'max:365'],
        ]);

        $tenant = $this->provisioningService->provisionDemo($validated);

        $this->auditLogService->record(
            action: 'tenant.demo_created',
            actor: $request->user(),
            targetType: 'tenant',
            targetId: $tenant->id,
            tenantId: $tenant->id,
            metadata: [
                'name' => $tenant->name,
                'slug' => $tenant->slug,
                'plan_id' => $tenant->plan_id,
                'demo_expires_at' => $tenant->demo_expires_at?->toIso8601String(),
            ],
            request: $request,
        );

        return response()->json($tenant, 201);
    }

    public function show(int|string $id): JsonResponse
    {
        $query = Tenant::query()
            ->select('tenants.*')
            ->with('plan')
            ->withCount(['users', 'products', 'invoices']);

        if (Schema::hasTable('registered_devices')) {
            $query->addSelect([
                'devices_count' => DB::table('registered_devices')
                    ->selectRaw('COUNT(*)')
                    ->whereColumn('registered_devices.tenant_id', 'tenants.id'),
            ]);
        }

        $tenant = $query->findOrFail($id);

        return response()->json($tenant);
    }

    public function update(Request $request, int|string $id): JsonResponse
    {
        if ($request->filled('slug')) {
            $request->merge(['slug' => Str::slug((string) $request->input('slug'))]);
        }
        if ($request->filled('subdomain')) {
            $request->merge(['subdomain' => Str::slug((string) $request->input('subdomain'))]);
        }

        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:255'],
            'slug' => ['sometimes', 'required', 'string', 'max:120', Rule::unique('tenants', 'slug')->ignore($id)],
            'subdomain' => ['sometimes', 'required', 'string', 'max:120', Rule::unique('tenants', 'subdomain')->ignore($id)],
            'domain' => ['nullable', 'string', 'max:255', Rule::unique('tenants', 'domain')->ignore($id)],
            'plan_id' => ['nullable', 'integer', 'exists:subscription_plans,id'],
            'subscription_plan' => ['nullable', 'string', 'max:100'],
            'is_active' => ['sometimes', 'boolean'],
            'is_demo' => ['sometimes', 'boolean'],
            'demo_expires_at' => ['nullable', 'date'],
            'subscription_status' => ['sometimes', 'string', Rule::in(['trialing', 'active', 'grace_period', 'suspended', 'cancelled'])],
            'subscription_expires_at' => ['nullable', 'date'],
            'grace_period_expires_at' => ['nullable', 'date'],
            'theme_settings' => ['nullable', 'array'],
        ]);

        if (array_key_exists('plan_id', $validated) && !array_key_exists('subscription_plan', $validated)) {
            $plan = $validated['plan_id'] ? SubscriptionPlan::find($validated['plan_id']) : null;
            if ($plan) {
                $hasSlugColumn = Schema::hasColumn('subscription_plans', 'slug');
                $validated['subscription_plan'] = ($hasSlugColumn ? $plan->slug : null) ?? $plan->name;
            }
        }

        $attempts = 0;
        while (true) {
            $attempts++;
            try {
                [$tenant, $previous] = DB::transaction(function () use ($id, $validated): array {
                    $tenant = Tenant::lockForUpdate()->findOrFail($id);

                    $payload = $validated;
                    if (
                        array_key_exists('domain', $payload)
                        && $payload['domain'] !== $tenant->domain
                        && Schema::hasColumn('tenants', 'domain_verified_at')
                    ) {
                        $payload['domain_verified_at'] = null;
                    }

                    // ADR-0034 Rev 2.2.2 (ADR34-V221-003): evaluate effective post-update values AFTER lock.
                    $effectiveIsActive = array_key_exists('is_active', $payload)
                        ? (bool) $payload['is_active']
                        : (bool) $tenant->is_active;
                    $effectiveStatus = array_key_exists('subscription_status', $payload)
                        ? (string) $payload['subscription_status']
                        : (string) $tenant->subscription_status;

                    if (! $effectiveIsActive || in_array($effectiveStatus, ['suspended', 'cancelled'], true)) {
                        $payload['is_active'] = false;
                        $payload['grace_period_expires_at'] = null;
                        if (Schema::hasColumn('tenants', 'suspended_reason')) {
                            $payload['suspended_reason'] = 'admin_manual';
                        }
                    } elseif (
                        $effectiveIsActive
                        && $effectiveStatus === 'active'
                        && (! $tenant->is_active || in_array($tenant->subscription_status, ['suspended', 'cancelled'], true))
                    ) {
                        $payload['grace_period_expires_at'] = null;
                        if (Schema::hasColumn('tenants', 'suspended_reason')) {
                            $payload['suspended_reason'] = null;
                        }
                    }

                    $previous = [
                        'is_active' => $tenant->is_active,
                        'plan_id' => $tenant->plan_id,
                        'subscription_status' => $tenant->subscription_status,
                        'domain' => $tenant->domain,
                    ];

                    $tenant->update($payload);

                    return [$tenant->fresh()->load('plan'), $previous];
                });
                break;
            } catch (\Illuminate\Database\QueryException $e) {
                $sqlState = $e->errorInfo[0] ?? '';
                if (in_array($sqlState, ['40001', '40P01'], true) && $attempts < 3) {
                    usleep($attempts * 50_000);
                    continue;
                }
                throw $e;
            }
        }

        $this->auditLogService->record(
            action: 'tenant.updated',
            actor: $request->user(),
            targetType: 'tenant',
            targetId: $tenant->id,
            tenantId: $tenant->id,
            metadata: [
                'previous' => $previous,
                'updated_fields' => array_keys($validated),
            ],
            request: $request,
        );

        return response()->json($tenant);
    }

    public function destroy(Request $request, int|string $id): JsonResponse
    {
        $tenant = Tenant::findOrFail($id);
        $tenantId = $tenant->id;

        $hasBillingRecords = (Schema::hasTable('platform_invoices') && DB::table('platform_invoices')->where('tenant_id', $tenantId)->exists())
            || (Schema::hasTable('pending_platform_checkouts') && DB::table('pending_platform_checkouts')->where('tenant_id', $tenantId)->exists());

        if ($hasBillingRecords) {
            return response()->json([
                'message' => 'لا يمكن حذف متجر مرتبط بسجلات فوترة أو مدفوعات.',
                'code' => 'TENANT_HAS_BILLING_RECORDS',
            ], 409);
        }
        $metadata = [
            'name' => $tenant->name,
            'slug' => $tenant->slug,
            'email' => $tenant->email,
        ];

        $userIds = User::where('tenant_id', $tenantId)->pluck('id');
        if ($userIds->isNotEmpty()) {
            PersonalAccessToken::where('tokenable_type', User::class)
                ->whereIn('tokenable_id', $userIds)
                ->delete();
        }

        $impersonationTokenIds = ImpersonationSession::where('tenant_id', $tenantId)
            ->whereNotNull('token_id')
            ->pluck('token_id');
        if ($impersonationTokenIds->isNotEmpty()) {
            PersonalAccessToken::whereIn('id', $impersonationTokenIds)->delete();
        }

        $tenant->delete();

        $this->auditLogService->record(
            action: 'tenant.deleted',
            actor: $request->user(),
            targetType: 'tenant',
            targetId: $tenantId,
            tenantId: null,
            metadata: $metadata,
            request: $request,
        );

        return response()->json(null, 204);
    }
}
