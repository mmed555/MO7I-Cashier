<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ProductBarcode;
use App\Models\ProductUnit;
use App\Services\Catalog\ProductBarcodeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;

class BarcodeController extends Controller
{
    public function __construct(
        private readonly ProductBarcodeService $barcodeService,
    ) {
    }

    private function resolveTenantId(Request $request): ?int
    {
        $tenantId = app()->bound('current_tenant_id')
            ? app('current_tenant_id')
            : config('tenant.current_id');

        if (!$tenantId && $request->user()?->tenant_id) {
            $tenantId = (int) $request->user()->tenant_id;
        }

        return $tenantId ? (int) $tenantId : null;
    }

    /**
     * GET /api/barcodes/check?barcode=...&ignore_unit_id=...&ignore_barcode_id=...
     */
    public function check(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json([
                'message' => 'Tenant context is required.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        $validated = $request->validate([
            'barcode' => ['required', 'string', 'max:100'],
            'ignore_unit_id' => ['nullable', 'integer'],
            'ignore_barcode_id' => ['nullable', 'integer'],
        ]);

        $result = $this->barcodeService->isAvailable(
            tenantId: $tenantId,
            barcode: (string) $validated['barcode'],
            ignoreBarcodeId: isset($validated['ignore_barcode_id']) ? (int) $validated['ignore_barcode_id'] : null,
            ignoreUnitId: isset($validated['ignore_unit_id']) ? (int) $validated['ignore_unit_id'] : null,
        );

        return response()->json([
            'status' => 'success',
            'available' => $result['available'],
            'conflict' => $result['conflict'],
        ]);
    }

    /**
     * POST /api/products/{id}/units/{unitId}/barcodes
     */
    public function store(Request $request, int $id, int $unitId): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json([
                'message' => 'Tenant context is required.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        $unit = ProductUnit::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('product_id', $id)
            ->findOrFail($unitId);

        $validated = $request->validate([
            'barcode' => ['required', 'string', 'max:100'],
            'type' => ['nullable', 'string', Rule::in(ProductBarcode::ALLOWED_TYPES)],
            'is_primary' => ['nullable', 'boolean'],
        ]);

        $defaultType = ($unit->unit_type === 'large' && (float) ($unit->factor ?? 1) > 1.0)
            ? ProductBarcode::TYPE_CARTON
            : ProductBarcode::TYPE_MANUFACTURER;

        $created = $this->barcodeService->attachBarcode(
            tenantId: $tenantId,
            unit: $unit,
            barcode: (string) $validated['barcode'],
            type: (string) ($validated['type'] ?? $defaultType),
            isPrimary: (bool) ($validated['is_primary'] ?? false),
        );

        return response()->json([
            'status' => 'success',
            'message' => 'تم إضافة الباركود بنجاح.',
            'data' => $created,
        ], 201);
    }

    /**
     * DELETE /api/barcodes/{id}
     */
    public function destroy(Request $request, int $id): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json([
                'message' => 'Tenant context is required.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        $this->barcodeService->detachBarcode($tenantId, $id);

        return response()->json([
            'status' => 'success',
            'message' => 'تم حذف الباركود بنجاح.',
        ]);
    }

    /**
     * GET /api/barcodes/conflicts
     */
    public function conflicts(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json([
                'message' => 'Tenant context is required.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        if (!Schema::hasTable('barcode_backfill_conflicts')) {
            return response()->json([
                'status' => 'success',
                'data' => [],
            ]);
        }

        $conflicts = DB::table('barcode_backfill_conflicts as c')
            ->leftJoin('products as p', 'p.id', '=', 'c.product_id')
            ->leftJoin('product_units as u', 'u.id', '=', 'c.product_unit_id')
            ->select([
                'c.id',
                'c.tenant_id',
                'c.product_id',
                'p.name as product_name',
                'c.product_unit_id',
                'u.name as unit_name',
                'c.barcode',
                'c.reason',
                'c.resolved_at',
                'c.created_at',
            ])
            ->where('c.tenant_id', $tenantId)
            ->whereNull('c.resolved_at')
            ->orderByDesc('c.id')
            ->get();

        return response()->json([
            'status' => 'success',
            'data' => $conflicts,
        ]);
    }
}
