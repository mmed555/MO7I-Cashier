<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Services\AuditLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class PlanController extends Controller
{
    public function __construct(
        private readonly AuditLogService $auditLogService,
    ) {
    }

    public function index(): JsonResponse
    {
        $plans = SubscriptionPlan::withCount('tenants')
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();

        return response()->json($plans);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'slug' => ['nullable', 'string', 'max:100', 'unique:subscription_plans,slug'],
            'description' => ['nullable', 'string', 'max:1000'],
            'monthly_price' => ['required', 'numeric', 'min:0'],
            'yearly_price' => ['nullable', 'numeric', 'min:0'],
            'currency' => ['nullable', 'string', 'max:10'],
            'trial_days' => ['nullable', 'integer', 'min:0'],
            'max_employees' => ['nullable', 'integer', 'min:0'],
            'max_branches' => ['nullable', 'integer', 'min:0'],
            'max_products' => ['nullable', 'integer', 'min:0'],
            'max_warehouses' => ['nullable', 'integer', 'min:0'],
            'max_invoices' => ['nullable', 'integer', 'min:0'],
            'max_devices' => ['nullable', 'integer', 'min:0'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
            'is_active' => ['nullable', 'boolean'],
            'features_json' => ['nullable', 'array'],
        ]);

        if (empty($validated['slug'])) {
            $validated['slug'] = $this->generateUniqueSlug($validated['name']);
        }

        $plan = SubscriptionPlan::create([
            'name' => $validated['name'],
            'slug' => $validated['slug'],
            'description' => $validated['description'] ?? null,
            'monthly_price' => $validated['monthly_price'],
            'yearly_price' => $validated['yearly_price'] ?? null,
            'currency' => $validated['currency'] ?? 'SAR',
            'trial_days' => $validated['trial_days'] ?? 14,
            'max_employees' => $validated['max_employees'] ?? null,
            'max_branches' => $validated['max_branches'] ?? null,
            'max_products' => $validated['max_products'] ?? null,
            'max_warehouses' => $validated['max_warehouses'] ?? null,
            'max_invoices' => $validated['max_invoices'] ?? null,
            'max_devices' => $validated['max_devices'] ?? null,
            'sort_order' => $validated['sort_order'] ?? 0,
            'is_active' => $validated['is_active'] ?? true,
            'features_json' => $validated['features_json'] ?? [],
        ]);

        $this->auditLogService->record(
            action: 'plan.created',
            targetType: 'subscription_plan',
            targetId: $plan->id,
            metadata: [
                'name' => $plan->name,
                'slug' => $plan->slug,
                'monthly_price' => $plan->monthly_price,
            ],
            request: $request,
        );

        return response()->json($plan->loadCount('tenants'), 201);
    }

    public function show(int|string $id): JsonResponse
    {
        $plan = SubscriptionPlan::withCount('tenants')->findOrFail($id);

        return response()->json($plan);
    }

    public function update(Request $request, int|string $id): JsonResponse
    {
        $plan = SubscriptionPlan::findOrFail($id);

        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:255'],
            'slug' => ['sometimes', 'nullable', 'string', 'max:100', Rule::unique('subscription_plans', 'slug')->ignore($plan->id)],
            'description' => ['nullable', 'string', 'max:1000'],
            'monthly_price' => ['sometimes', 'required', 'numeric', 'min:0'],
            'yearly_price' => ['nullable', 'numeric', 'min:0'],
            'currency' => ['nullable', 'string', 'max:10'],
            'trial_days' => ['nullable', 'integer', 'min:0'],
            'max_employees' => ['nullable', 'integer', 'min:0'],
            'max_branches' => ['nullable', 'integer', 'min:0'],
            'max_products' => ['nullable', 'integer', 'min:0'],
            'max_warehouses' => ['nullable', 'integer', 'min:0'],
            'max_invoices' => ['nullable', 'integer', 'min:0'],
            'max_devices' => ['nullable', 'integer', 'min:0'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
            'is_active' => ['nullable', 'boolean'],
            'features_json' => ['nullable', 'array'],
        ]);

        $plan->update($validated);

        $this->auditLogService->record(
            action: 'plan.updated',
            targetType: 'subscription_plan',
            targetId: $plan->id,
            metadata: [
                'updated_fields' => array_keys($validated),
                'slug' => $plan->slug,
            ],
            request: $request,
        );

        return response()->json($plan->fresh()->loadCount('tenants'));
    }

    public function destroy(Request $request, int|string $id): JsonResponse
    {
        $plan = SubscriptionPlan::findOrFail($id);

        if (Tenant::where('plan_id', $plan->id)->where('is_active', true)->exists()) {
            return response()->json([
                'message' => 'لا يمكن حذف الباقة لوجود متاجر نشطة مشتركة فيها.',
                'code' => 'PLAN_IN_USE',
            ], 422);
        }

        $planSnapshot = [
            'id' => $plan->id,
            'name' => $plan->name,
            'slug' => $plan->slug,
        ];

        $plan->delete();

        $this->auditLogService->record(
            action: 'plan.deleted',
            targetType: 'subscription_plan',
            targetId: $planSnapshot['id'],
            metadata: $planSnapshot,
            request: $request,
        );

        return response()->json(null, 204);
    }

    private function generateUniqueSlug(string $name): string
    {
        $base = Str::slug($name);
        if ($base === '') {
            $base = 'plan';
        }

        $candidate = $base;
        $suffix = 2;
        while (SubscriptionPlan::where('slug', $candidate)->exists()) {
            $candidate = "{$base}-{$suffix}";
            $suffix++;
        }

        return $candidate;
    }
}
