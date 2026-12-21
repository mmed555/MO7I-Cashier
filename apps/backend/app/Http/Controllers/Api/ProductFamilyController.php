<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ProductFamily;
use App\Services\Catalog\ProductFamilyService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ProductFamilyController extends Controller
{
    public function __construct(
        private readonly ProductFamilyService $familyService,
    ) {
    }

    private function resolveTenantId(): ?int
    {
        $tenantId = app()->bound('current_tenant_id')
            ? (int) app('current_tenant_id')
            : (auth()->user()?->tenant_id ? (int) auth()->user()->tenant_id : null);

        return $tenantId ?: null;
    }

    public function index(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId();
        if (!$tenantId) {
            return response()->json([
                'status' => 'success',
                'data' => [
                    'data' => [],
                    'total' => 0,
                    'current_page' => 1,
                    'per_page' => 20,
                    'last_page' => 1,
                ],
            ]);
        }

        $query = ProductFamily::query()
            ->where('tenant_id', $tenantId)
            ->with([
                'brand',
                'category',
                'attributes.values',
                'products.images',
                'products.units.images',
            ]);

        if ($request->filled('brand_id')) {
            $query->where('brand_id', (int) $request->query('brand_id'));
        }

        if ($request->filled('category_id')) {
            $query->where('category_id', (int) $request->query('category_id'));
        }

        if ($request->filled('is_active')) {
            $isActive = filter_var($request->query('is_active'), FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
            if ($isActive !== null) {
                $query->where('is_active', $isActive);
            }
        }

        if ($request->filled('search')) {
            $term = mb_strtolower(trim((string) $request->query('search')), 'UTF-8');
            $query->where(function ($q) use ($term) {
                $q->whereRaw('LOWER(COALESCE(name, \'\')) LIKE ?', ["%{$term}%"])
                    ->orWhereRaw('LOWER(COALESCE(name_en, \'\')) LIKE ?', ["%{$term}%"])
                    ->orWhereRaw('LOWER(COALESCE(slug, \'\')) LIKE ?', ["%{$term}%"]);
            });
        }

        $perPage = max(1, min(100, (int) $request->query('per_page', 20)));
        $paginator = $query->orderByDesc('id')->paginate($perPage);

        $items = $paginator->getCollection()
            ->map(fn (ProductFamily $family) => $this->familyService->formatFamily($family))
            ->values()
            ->all();

        return response()->json([
            'status' => 'success',
            'data' => [
                'data' => $items,
                'total' => $paginator->total(),
                'current_page' => $paginator->currentPage(),
                'per_page' => $paginator->perPage(),
                'last_page' => $paginator->lastPage(),
            ],
        ]);
    }

    public function show(int $id): JsonResponse
    {
        $tenantId = $this->resolveTenantId();
        if (!$tenantId) {
            return response()->json(['status' => 'error', 'message' => 'تعذر تحديد المتجر.'], 422);
        }

        $family = ProductFamily::query()
            ->where('tenant_id', $tenantId)
            ->with([
                'brand',
                'category',
                'attributes.values',
                'products.images',
                'products.units.images',
            ])
            ->findOrFail($id);

        return response()->json([
            'status' => 'success',
            'data' => $this->familyService->formatFamily($family),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId();
        if (!$tenantId) {
            return response()->json(['status' => 'error', 'message' => 'تعذر تحديد المتجر.'], 422);
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:200'],
            'name_en' => ['nullable', 'string', 'max:200'],
            'slug' => ['nullable', 'string', 'max:220'],
            'description' => ['nullable', 'string'],
            'category_id' => ['nullable', 'integer'],
            'brand_id' => ['nullable', 'integer'],
            'primary_image_url' => ['nullable', 'string', 'max:1000'],
            'images' => ['nullable', 'array'],
            'images.*.url' => ['required', 'string', 'max:1000'],
            'images.*.thumbnail_url' => ['nullable', 'string', 'max:1000'],
            'images.*.path' => ['nullable', 'string', 'max:500'],
            'images.*.thumbnail_path' => ['nullable', 'string', 'max:500'],
            'images.*.disk' => ['nullable', 'string', 'max:32'],
            'images.*.alt_text' => ['nullable', 'string', 'max:255'],
            'images.*.mime_type' => ['nullable', 'string', 'max:100'],
            'images.*.size_bytes' => ['nullable', 'integer', 'min:0'],
            'images.*.is_primary' => ['nullable', 'boolean'],
            'images.*.sort_order' => ['nullable', 'integer'],
            'images_json' => ['nullable', 'array'],
            'is_taxable' => ['nullable', 'boolean'],
            'show_in_store' => ['nullable', 'boolean'],
            'allow_online_order' => ['nullable', 'boolean'],
            'product_type' => ['nullable', 'string', 'in:standard,weighted,expiry,weighted_expiry,service'],
            'is_scale_item' => ['nullable', 'boolean'],
            'default_min_stock_level' => ['nullable', 'numeric', 'min:0'],
            'reorder_quantity' => ['nullable', 'numeric', 'min:0'],
            'expiry_date' => ['nullable', 'date'],
            'is_active' => ['nullable', 'boolean'],
            'attribute_ids' => ['nullable', 'array'],
            'attribute_ids.*' => ['integer'],
            'skus' => ['nullable', 'array'],
            'variants' => ['nullable', 'array'],
        ]);

        $family = $this->familyService->createFamilyWithSkus($tenantId, array_merge(
            $validated,
            [
                'skus' => $request->input('skus', $request->input('variants', [])),
            ]
        ));

        return response()->json([
            'status' => 'success',
            'data' => $this->familyService->formatFamily($family),
        ], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $tenantId = $this->resolveTenantId();
        if (!$tenantId) {
            return response()->json(['status' => 'error', 'message' => 'تعذر تحديد المتجر.'], 422);
        }

        $family = ProductFamily::query()
            ->where('tenant_id', $tenantId)
            ->findOrFail($id);

        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:200'],
            'name_en' => ['nullable', 'string', 'max:200'],
            'slug' => ['nullable', 'string', 'max:220'],
            'description' => ['nullable', 'string'],
            'category_id' => ['nullable', 'integer'],
            'brand_id' => ['nullable', 'integer'],
            'primary_image_url' => ['nullable', 'string', 'max:1000'],
            'images' => ['nullable', 'array'],
            'images.*.url' => ['required', 'string', 'max:1000'],
            'images.*.thumbnail_url' => ['nullable', 'string', 'max:1000'],
            'images.*.path' => ['nullable', 'string', 'max:500'],
            'images.*.thumbnail_path' => ['nullable', 'string', 'max:500'],
            'images.*.disk' => ['nullable', 'string', 'max:32'],
            'images.*.alt_text' => ['nullable', 'string', 'max:255'],
            'images.*.mime_type' => ['nullable', 'string', 'max:100'],
            'images.*.size_bytes' => ['nullable', 'integer', 'min:0'],
            'images.*.is_primary' => ['nullable', 'boolean'],
            'images.*.sort_order' => ['nullable', 'integer'],
            'images_json' => ['nullable', 'array'],
            'is_taxable' => ['nullable', 'boolean'],
            'show_in_store' => ['nullable', 'boolean'],
            'allow_online_order' => ['nullable', 'boolean'],
            'product_type' => ['nullable', 'string', 'in:standard,weighted,expiry,weighted_expiry,service'],
            'is_scale_item' => ['nullable', 'boolean'],
            'default_min_stock_level' => ['nullable', 'numeric', 'min:0'],
            'reorder_quantity' => ['nullable', 'numeric', 'min:0'],
            'expiry_date' => ['nullable', 'date'],
            'is_active' => ['nullable', 'boolean'],
            'attribute_ids' => ['nullable', 'array'],
            'attribute_ids.*' => ['integer'],
            'skus' => ['nullable', 'array'],
            'variants' => ['nullable', 'array'],
        ]);

        $payload = $validated;
        if ($request->has('skus')) {
            $payload['skus'] = $request->input('skus');
        } elseif ($request->has('variants')) {
            $payload['variants'] = $request->input('variants');
        }

        $updated = $this->familyService->updateFamilyWithSkus($tenantId, $family, $payload);

        return response()->json([
            'status' => 'success',
            'data' => $this->familyService->formatFamily($updated),
        ]);
    }

    public function bulkPrice(Request $request, int $id): JsonResponse
    {
        $tenantId = $this->resolveTenantId();
        if (!$tenantId) {
            return response()->json(['status' => 'error', 'message' => 'تعذر تحديد المتجر.'], 422);
        }

        $family = ProductFamily::query()
            ->where('tenant_id', $tenantId)
            ->findOrFail($id);

        $validated = $request->validate([
            'attribute_value_id' => ['required', 'integer'],
            'rules' => ['required', 'array', 'min:1'],
            'rules.*.unit_type_or_name' => ['nullable', 'string', 'max:100'],
            'rules.*.unit_type' => ['nullable', 'string', 'max:50'],
            'rules.*.name' => ['nullable', 'string', 'max:100'],
            'rules.*.selling_price' => ['nullable', 'numeric', 'min:0'],
            'rules.*.purchase_price' => ['nullable', 'numeric', 'min:0'],
            'rules.*.half_wholesale_price' => ['nullable', 'numeric', 'min:0'],
            'rules.*.wholesale_price' => ['nullable', 'numeric', 'min:0'],
            'rules.*.min_price' => ['nullable', 'numeric', 'min:0'],
            'rules.*.factor' => ['nullable', 'numeric', 'min:0.0001'],
        ]);

        $result = $this->familyService->bulkUpdatePricesByAttributeValue(
            $tenantId,
            $family,
            (int) $validated['attribute_value_id'],
            $validated['rules']
        );

        return response()->json([
            'status' => 'success',
            'data' => $result,
        ]);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $tenantId = $this->resolveTenantId();
        if (!$tenantId) {
            return response()->json(['status' => 'error', 'message' => 'تعذر تحديد المتجر.'], 422);
        }

        $family = ProductFamily::query()
            ->where('tenant_id', $tenantId)
            ->findOrFail($id);

        $unlink = filter_var($request->query('unlink', false), FILTER_VALIDATE_BOOLEAN);
        $this->familyService->deactivateFamily($tenantId, $family, $unlink);

        return response()->json([
            'status' => 'success',
            'message' => $unlink
                ? 'تم تعطيل العائلة وفصل الأصناف المرتبطة بنجاح.'
                : 'تم تعطيل العائلة والأصناف المرتبطة بنجاح.',
        ]);
    }
}
