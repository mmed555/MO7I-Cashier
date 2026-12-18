<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\GlobalCatalogProduct;
use App\Models\Product;
use App\Services\Catalog\GlobalCatalogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class GlobalCatalogController extends Controller
{
    public function __construct(
        private readonly GlobalCatalogService $catalogService,
    ) {}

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

    public function search(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json([
                'message' => 'Tenant context is required to search the global catalog.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        $validated = $request->validate([
            'q' => ['nullable', 'string', 'max:200'],
            'barcode' => ['nullable', 'string', 'max:100'],
            'category' => ['nullable', 'string', 'max:150'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:60'],
        ]);

        $paginator = $this->catalogService->searchApproved(
            tenantId: $tenantId,
            query: $validated['q'] ?? null,
            barcode: $validated['barcode'] ?? null,
            category: $validated['category'] ?? null,
            perPage: (int) ($validated['per_page'] ?? 24),
        );

        return response()->json([
            'status' => 'success',
            'data' => [
                'data' => $paginator->items(),
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ]);
    }

    public function categories(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json([
                'message' => 'Tenant context is required.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        $categories = GlobalCatalogProduct::query()
            ->where('status', GlobalCatalogProduct::STATUS_APPROVED)
            ->whereNotNull('category_name')
            ->where('category_name', '!=', '')
            ->selectRaw('category_name, COUNT(*) as products_count')
            ->groupBy('category_name')
            ->orderByDesc('products_count')
            ->get()
            ->map(fn ($row) => [
                'name' => $row->category_name,
                'products_count' => (int) $row->products_count,
            ])
            ->values();

        return response()->json([
            'status' => 'success',
            'data' => $categories,
        ]);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json([
                'message' => 'Tenant context is required.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        $item = GlobalCatalogProduct::query()
            ->where('status', GlobalCatalogProduct::STATUS_APPROVED)
            ->find($id);

        if (!$item) {
            return response()->json([
                'message' => 'المنتج غير متاح في الكتالوج المعتمد.',
                'code' => 'CATALOG_PRODUCT_NOT_FOUND',
            ], 404);
        }

        return response()->json([
            'status' => 'success',
            'data' => $this->catalogService->formatCatalogItem($item),
        ]);
    }

    public function import(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json([
                'message' => 'Tenant context is required to import catalog products.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        $validated = $request->validate([
            'catalog_product_id' => ['required', 'integer', 'exists:global_catalog_products,id'],
            'selling_price' => ['nullable', 'numeric', 'min:0'],
            'purchase_price' => ['nullable', 'numeric', 'min:0'],
            'stock_quantity' => ['nullable', 'numeric', 'min:0'],
            'category_id' => ['nullable', 'integer'],
            'category' => ['nullable', 'string', 'max:150'],
        ]);

        $catalogItem = GlobalCatalogProduct::findOrFail((int) $validated['catalog_product_id']);

        $product = $this->catalogService->importToTenant(
            catalogItem: $catalogItem,
            tenantId: $tenantId,
            userId: $request->user()?->id,
            overrides: $validated,
        );

        return response()->json([
            'status' => 'success',
            'message' => 'تم استيراد الصنف المعتمد إلى متجرك بنجاح.',
            'data' => [
                'id' => $product->id,
                'name' => $product->name,
                'name_en' => $product->name_en,
                'sku' => $product->sku,
                'barcode' => $product->barcode,
                'global_catalog_product_id' => $product->global_catalog_product_id,
                'selling_price' => (float) $product->selling_price,
                'purchase_price' => (float) $product->purchase_price,
                'stock_quantity' => (float) $product->stock_quantity,
            ],
        ], 201);
    }

    public function bulkImport(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json([
                'message' => 'Tenant context is required.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        $validated = $request->validate([
            'items' => ['required', 'array', 'min:1', 'max:50'],
            'items.*.catalog_product_id' => ['required', 'integer'],
            'items.*.selling_price' => ['nullable', 'numeric', 'min:0'],
            'items.*.purchase_price' => ['nullable', 'numeric', 'min:0'],
            'items.*.stock_quantity' => ['nullable', 'numeric', 'min:0'],
            'items.*.category_id' => ['nullable', 'integer'],
            'items.*.category' => ['nullable', 'string', 'max:150'],
        ]);

        $summary = $this->catalogService->bulkImportToTenant(
            tenantId: $tenantId,
            userId: $request->user()?->id,
            itemsInput: $validated['items'],
        );

        return response()->json([
            'status' => 'success',
            'message' => $summary['imported_count'] > 0
                ? "تم استيراد {$summary['imported_count']} صنف إلى متجرك بنجاح."
                : 'لم يتم استيراد أي أصناف جديدة.',
            'data' => $summary,
        ]);
    }

    public function nominate(Request $request, int $id): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json([
                'message' => 'Tenant context is required.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        $product = Product::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->findOrFail($id);

        $submission = $this->catalogService->nominateFromTenantProduct(
            product: $product,
            tenantId: $tenantId,
            userId: (int) $request->user()->id,
        );

        return response()->json([
            'status' => 'success',
            'message' => 'تم ترشيح المنتج للكتالوج الموحّد بنجاح، وسيظهر للتجار بعد مراجعته واعتماده من الإدارة.',
            'data' => $this->catalogService->formatCatalogItem($submission),
        ], 201);
    }
}
