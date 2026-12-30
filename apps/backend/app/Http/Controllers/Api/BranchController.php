<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\Warehouse;
use App\Services\QuotaGuardService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;

class BranchController extends Controller
{
    public function __construct(
        private readonly QuotaGuardService $quotaGuard,
    ) {
    }

    private function resolveTenantId(Request $request): ?int
    {
        if (app()->bound('current_tenant_id') && app('current_tenant_id') !== null) {
            return (int) app('current_tenant_id');
        }

        return $request->user()?->tenant_id ? (int) $request->user()->tenant_id : null;
    }

    private function generateNextCode(int $tenantId): string
    {
        $codes = Branch::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->pluck('code');

        $maxNumber = 0;
        foreach ($codes as $code) {
            if (preg_match('/^BR-(\d+)$/i', (string) $code, $matches)) {
                $num = (int) $matches[1];
                if ($num > $maxNumber) {
                    $maxNumber = $num;
                }
            }
        }

        return sprintf('BR-%03d', $maxNumber + 1);
    }

    public function index(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json([
                'status' => 'success',
                'data' => [],
                'meta' => ['limit' => null, 'current' => 0],
            ]);
        }

        if (!Schema::hasTable('branches')) {
            return response()->json([
                'status' => 'success',
                'data' => [],
                'meta' => ['limit' => null, 'current' => 0],
            ]);
        }

        $branches = Branch::query()
            ->where('tenant_id', $tenantId)
            ->withCount('warehouses')
            ->orderByDesc('is_main')
            ->orderBy('id')
            ->get();

        $quota = $this->quotaGuard->checkLimit($tenantId, 'branches');

        return response()->json([
            'status' => 'success',
            'data' => $branches,
            'meta' => [
                'limit' => $quota['limit'],
                'current' => $quota['current'],
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json([
                'status' => 'error',
                'message' => 'تعذّر تحديد المنشأة الحالية.',
            ], 422);
        }

        if (!Schema::hasTable('branches')) {
            return response()->json([
                'status' => 'error',
                'message' => 'جدول الفروع غير مفعّل بعد. يرجى تشغيل الترحيلات.',
            ], 503);
        }

        $quota = $this->quotaGuard->checkLimit($tenantId, 'branches');
        if (!$quota['allowed']) {
            return response()->json([
                'status' => 'error',
                'code' => 'BRANCH_LIMIT_REACHED',
                'message' => 'وصلت إلى الحد الأقصى للفروع المسموح بها في باقتك الحالية.',
                'meta' => $quota,
            ], 403);
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'code' => [
                'nullable',
                'string',
                'max:40',
                Rule::unique('branches', 'code')->where(fn ($q) => $q->where('tenant_id', $tenantId)),
            ],
            'address' => ['nullable', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:40'],
            'is_main' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $branch = DB::transaction(function () use ($tenantId, $validated) {
            $hasAny = Branch::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->exists();

            $isMain = (bool) ($validated['is_main'] ?? !$hasAny);
            if ($isMain) {
                Branch::withoutGlobalScopes()
                    ->where('tenant_id', $tenantId)
                    ->where('is_main', true)
                    ->update(['is_main' => false]);
            }

            return Branch::create([
                'tenant_id' => $tenantId,
                'name' => trim($validated['name']),
                'code' => isset($validated['code']) && trim($validated['code']) !== ''
                    ? strtoupper(trim($validated['code']))
                    : $this->generateNextCode($tenantId),
                'address' => $validated['address'] ?? null,
                'phone' => $validated['phone'] ?? null,
                'is_main' => $isMain,
                'is_active' => (bool) ($validated['is_active'] ?? true),
            ]);
        });

        return response()->json([
            'status' => 'success',
            'message' => 'تم إضافة الفرع بنجاح.',
            'data' => $branch->loadCount('warehouses'),
        ], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json([
                'status' => 'error',
                'message' => 'تعذّر تحديد المنشأة الحالية.',
            ], 422);
        }

        $branch = Branch::query()
            ->where('tenant_id', $tenantId)
            ->findOrFail($id);

        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:150'],
            'code' => [
                'sometimes',
                'nullable',
                'string',
                'max:40',
                Rule::unique('branches', 'code')
                    ->where(fn ($q) => $q->where('tenant_id', $tenantId))
                    ->ignore($branch->id),
            ],
            'address' => ['sometimes', 'nullable', 'string', 'max:255'],
            'phone' => ['sometimes', 'nullable', 'string', 'max:40'],
            'is_main' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        if (array_key_exists('is_active', $validated) && !$validated['is_active'] && $branch->is_main) {
            return response()->json([
                'status' => 'error',
                'message' => 'لا يمكن تعطيل الفرع الرئيسي. عيّن فرعاً آخر كفرع رئيسي أولاً.',
            ], 422);
        }

        DB::transaction(function () use ($tenantId, $branch, $validated) {
            if (!empty($validated['is_main'])) {
                Branch::withoutGlobalScopes()
                    ->where('tenant_id', $tenantId)
                    ->where('id', '!=', $branch->id)
                    ->where('is_main', true)
                    ->update(['is_main' => false]);
            }

            if (array_key_exists('code', $validated) && $validated['code'] !== null) {
                $validated['code'] = strtoupper(trim($validated['code']));
            }

            if (array_key_exists('name', $validated)) {
                $validated['name'] = trim($validated['name']);
            }

            $branch->update($validated);
        });

        return response()->json([
            'status' => 'success',
            'message' => 'تم تحديث بيانات الفرع بنجاح.',
            'data' => $branch->fresh()->loadCount('warehouses'),
        ]);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json([
                'status' => 'error',
                'message' => 'تعذّر تحديد المنشأة الحالية.',
            ], 422);
        }

        $branch = Branch::query()
            ->where('tenant_id', $tenantId)
            ->findOrFail($id);

        if ($branch->is_main) {
            return response()->json([
                'status' => 'error',
                'message' => 'لا يمكن حذف الفرع الرئيسي. عيّن فرعاً آخر كفرع رئيسي أولاً.',
            ], 422);
        }

        $hasWarehouses = Warehouse::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('branch_id', $branch->id)
            ->exists();

        if ($hasWarehouses) {
            return response()->json([
                'status' => 'error',
                'message' => 'لا يمكن حذف هذا الفرع لأنه مرتبط بمخازن فعّالة.',
            ], 422);
        }

        $branch->delete();

        return response()->json([
            'status' => 'success',
            'message' => 'تم حذف الفرع بنجاح.',
        ]);
    }
}
