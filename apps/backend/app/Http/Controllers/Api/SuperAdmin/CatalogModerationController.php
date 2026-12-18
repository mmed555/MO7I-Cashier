<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\SuperAdmin;

use App\Http\Controllers\Controller;
use App\Models\GlobalCatalogProduct;
use App\Models\Product;
use App\Services\AuditLogService;
use App\Services\Catalog\CatalogMediaService;
use App\Services\Catalog\GlobalCatalogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use RuntimeException;

class CatalogModerationController extends Controller
{
    public function __construct(
        private readonly GlobalCatalogService $catalogService,
        private readonly CatalogMediaService $mediaService,
        private readonly AuditLogService $auditLogService,
    ) {}

    public function stats(): JsonResponse
    {
        $counts = GlobalCatalogProduct::query()
            ->selectRaw('status, COUNT(*) as cnt')
            ->groupBy('status')
            ->pluck('cnt', 'status');

        return response()->json([
            'status' => 'success',
            'data' => [
                'pending_review' => (int) ($counts[GlobalCatalogProduct::STATUS_PENDING_REVIEW] ?? 0),
                'approved' => (int) ($counts[GlobalCatalogProduct::STATUS_APPROVED] ?? 0),
                'rejected' => (int) ($counts[GlobalCatalogProduct::STATUS_REJECTED] ?? 0),
                'archived' => (int) ($counts[GlobalCatalogProduct::STATUS_ARCHIVED] ?? 0),
                'total_imports' => (int) GlobalCatalogProduct::sum('imports_count'),
            ],
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'status' => ['nullable', 'string', Rule::in([
                'all',
                GlobalCatalogProduct::STATUS_PENDING_REVIEW,
                GlobalCatalogProduct::STATUS_APPROVED,
                GlobalCatalogProduct::STATUS_REJECTED,
                GlobalCatalogProduct::STATUS_ARCHIVED,
            ])],
            'source_type' => ['nullable', 'string', Rule::in(['all', 'admin', 'merchant_submission'])],
            'q' => ['nullable', 'string', 'max:200'],
            'category' => ['nullable', 'string', 'max:150'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $query = GlobalCatalogProduct::query()
            ->with(['sourceTenant:id,name', 'verifiedBy:id,name', 'submittedBy:id,name']);

        $statusFilter = $validated['status'] ?? 'all';
        if ($statusFilter !== 'all') {
            $query->where('status', $statusFilter);
        }

        $sourceFilter = $validated['source_type'] ?? 'all';
        if ($sourceFilter !== 'all') {
            $query->where('source_type', $sourceFilter);
        }

        if (!empty($validated['category'])) {
            $query->where('category_name', trim($validated['category']));
        }

        if (!empty($validated['q'])) {
            $term = trim($validated['q']);
            $normalized = $this->catalogService->buildNormalizedSearchText($term);
            $query->where(function ($q) use ($term, $normalized): void {
                $q->where('name', 'like', "%{$term}%")
                    ->orWhere('name_en', 'like', "%{$term}%")
                    ->orWhere('normalized_name', 'like', "%{$normalized}%")
                    ->orWhere('barcode', 'like', "%{$term}%")
                    ->orWhere('brand', 'like', "%{$term}%");
            });
        }

        // Put pending_review first when listing all
        if ($statusFilter === 'all') {
            $query->orderByRaw("CASE status WHEN 'pending_review' THEN 0 WHEN 'approved' THEN 1 WHEN 'rejected' THEN 2 ELSE 3 END");
        }

        $paginator = $query
            ->orderByDesc('id')
            ->paginate((int) ($validated['per_page'] ?? 25));

        $paginator->setCollection(
            $paginator->getCollection()->map(
                fn (GlobalCatalogProduct $item) => $this->catalogService->formatCatalogItem($item)
            )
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

    public function show(int $id): JsonResponse
    {
        $item = GlobalCatalogProduct::with(['sourceTenant:id,name', 'verifiedBy:id,name', 'submittedBy:id,name'])
            ->findOrFail($id);

        return response()->json([
            'status' => 'success',
            'data' => $this->catalogService->formatCatalogItem($item),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $this->validateCatalogPayload($request, false);
        $record = $this->catalogService->createAdminItem($request->user(), $validated);

        $this->auditLogService->record(
            action: 'global_catalog.created',
            targetType: 'global_catalog_product',
            targetId: $record->id,
            metadata: [
                'name' => $record->name,
                'barcode' => $record->barcode,
                'status' => $record->status,
            ],
            request: $request,
        );

        return response()->json([
            'status' => 'success',
            'message' => $record->status === GlobalCatalogProduct::STATUS_APPROVED
                ? 'تمت إضافة الصنف واعتماده في الكتالوج العام بنجاح.'
                : 'تمت إضافة الصنف كمسودة قيد المراجعة.',
            'data' => $this->catalogService->formatCatalogItem($record->load(['sourceTenant:id,name', 'verifiedBy:id,name'])),
        ], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $item = GlobalCatalogProduct::findOrFail($id);
        $validated = $this->validateCatalogPayload($request, true);

        $updated = $this->catalogService->updateAndOptionallyApprove(
            item: $item,
            reviewer: $request->user(),
            edits: $validated,
            approve: false,
        );

        $this->auditLogService->record(
            action: 'global_catalog.updated',
            targetType: 'global_catalog_product',
            targetId: $updated->id,
            metadata: [
                'name' => $updated->name,
                'status' => $updated->status,
            ],
            request: $request,
        );

        return response()->json([
            'status' => 'success',
            'message' => 'تم تحديث بيانات الصنف بنجاح.',
            'data' => $this->catalogService->formatCatalogItem($updated),
        ]);
    }

    public function approve(Request $request, int $id): JsonResponse
    {
        $item = GlobalCatalogProduct::findOrFail($id);
        $validated = $this->validateCatalogPayload($request, true);

        $approved = $this->catalogService->updateAndOptionallyApprove(
            item: $item,
            reviewer: $request->user(),
            edits: $validated,
            approve: true,
        );

        $this->auditLogService->record(
            action: 'global_catalog.approved',
            targetType: 'global_catalog_product',
            targetId: $approved->id,
            tenantId: $approved->source_tenant_id,
            metadata: [
                'name' => $approved->name,
                'barcode' => $approved->barcode,
                'source_type' => $approved->source_type,
            ],
            request: $request,
        );

        return response()->json([
            'status' => 'success',
            'message' => 'تمت مراجعة الصنف واعتماده بنجاح، وأصبح متاحاً للاستيراد لدى جميع التجار.',
            'data' => $this->catalogService->formatCatalogItem($approved),
        ]);
    }

    public function reject(Request $request, int $id): JsonResponse
    {
        $item = GlobalCatalogProduct::findOrFail($id);
        $validated = $request->validate([
            'rejection_reason' => ['required', 'string', 'min:3', 'max:1000'],
        ]);

        $rejected = $this->catalogService->rejectItem(
            item: $item,
            reviewer: $request->user(),
            reason: (string) $validated['rejection_reason'],
        );

        $this->auditLogService->record(
            action: 'global_catalog.rejected',
            targetType: 'global_catalog_product',
            targetId: $rejected->id,
            tenantId: $rejected->source_tenant_id,
            metadata: [
                'name' => $rejected->name,
                'rejection_reason' => $rejected->rejection_reason,
            ],
            request: $request,
        );

        return response()->json([
            'status' => 'success',
            'message' => 'تم رفض الطلب وتوثيق السبب.',
            'data' => $this->catalogService->formatCatalogItem($rejected),
        ]);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $item = GlobalCatalogProduct::findOrFail($id);
        $name = $item->name;
        $item->delete();

        $this->auditLogService->record(
            action: 'global_catalog.deleted',
            targetType: 'global_catalog_product',
            targetId: $id,
            metadata: ['name' => $name],
            request: $request,
        );

        return response()->json([
            'status' => 'success',
            'message' => 'تم حذف الصنف من الكتالوج العام.',
        ]);
    }

    public function uploadImage(Request $request): JsonResponse
    {
        $request->validate([
            'file' => ['required', 'file', 'image', 'mimes:jpeg,jpg,png,webp,gif,avif', 'max:8192'],
            'thumbnail' => ['nullable', 'file', 'image', 'mimes:jpeg,jpg,png,webp,gif,avif', 'max:2048'],
        ]);

        $stored = $this->mediaService->storeUploadedFile(
            file: $request->file('file'),
            targetPrefix: 'catalog/products',
            thumbnail: $request->file('thumbnail'),
        );

        return response()->json([
            'status' => 'success',
            'data' => $stored,
        ], 201);
    }

    public function importImageUrl(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'url' => ['required', 'string', 'max:2048'],
            'alt_text' => ['nullable', 'string', 'max:255'],
        ]);

        try {
            $stored = $this->mediaService->copyOrImportImage(
                rawUrlOrPath: (string) $validated['url'],
                targetPrefix: 'catalog/products',
                altText: $validated['alt_text'] ?? null,
                isPrimary: true,
                sortOrder: 0,
            );
        } catch (RuntimeException $e) {
            return response()->json([
                'status' => 'error',
                'message' => $e->getMessage(),
                'code' => 'CATALOG_IMAGE_IMPORT_FAILED',
            ], 422);
        }

        return response()->json([
            'status' => 'success',
            'data' => $stored,
        ], 201);
    }

    public function tenantProductsPreview(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'q' => ['nullable', 'string', 'max:200'],
            'tenant_id' => ['nullable', 'integer'],
        ]);

        $query = Product::withoutGlobalScopes()
            ->with(['images', 'units.images'])
            ->join('tenants', 'tenants.id', '=', 'products.tenant_id')
            ->select('products.*', 'tenants.name as tenant_name');

        if (!empty($validated['tenant_id'])) {
            $query->where('products.tenant_id', (int) $validated['tenant_id']);
        }

        if (!empty($validated['q'])) {
            $term = trim($validated['q']);
            $query->where(function ($q) use ($term): void {
                $q->where('products.name', 'like', "%{$term}%")
                    ->orWhere('products.barcode', 'like', "%{$term}%")
                    ->orWhere('products.brand', 'like', "%{$term}%");
            });
        }

        $products = $query->orderByDesc('products.id')->limit(25)->get();

        $existingMap = GlobalCatalogProduct::query()
            ->whereNotNull('source_product_id')
            ->get(['id', 'source_tenant_id', 'source_product_id', 'status'])
            ->keyBy(fn ($r) => $r->source_tenant_id . ':' . $r->source_product_id);

        $rows = $products->map(function (Product $p) use ($existingMap): array {
            $primaryImg = $p->images->firstWhere('is_primary', true) ?? $p->images->first();
            $key = $p->tenant_id . ':' . $p->id;
            $catalogEntry = $existingMap->get($key);

            return [
                'id' => $p->id,
                'tenant_id' => $p->tenant_id,
                'tenant_name' => $p->getAttribute('tenant_name'),
                'name' => $p->name,
                'name_en' => $p->name_en,
                'brand' => $p->brand,
                'category' => $p->category,
                'barcode' => $p->barcode,
                'unit' => $p->unit ?: 'قطعة',
                'selling_price' => (float) ($p->selling_price ?? $p->price ?? 0),
                'image_url' => $primaryImg?->url ?? ($p->image ?: null),
                'units_count' => $p->units->count(),
                'catalog_status' => $catalogEntry?->status,
                'catalog_id' => $catalogEntry?->id,
            ];
        })->values();

        return response()->json([
            'status' => 'success',
            'data' => $rows,
        ]);
    }

    public function pullFromTenantProduct(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'product_id' => ['required', 'integer'],
            'tenant_id' => ['required', 'integer'],
        ]);

        $product = Product::withoutGlobalScopes()
            ->where('tenant_id', (int) $validated['tenant_id'])
            ->findOrFail((int) $validated['product_id']);

        $queued = $this->catalogService->nominateFromTenantProduct(
            product: $product,
            tenantId: (int) $validated['tenant_id'],
            userId: (int) $request->user()->id,
        );

        $this->auditLogService->record(
            action: 'global_catalog.pulled_from_tenant',
            targetType: 'global_catalog_product',
            targetId: $queued->id,
            tenantId: (int) $validated['tenant_id'],
            metadata: [
                'source_product_id' => $product->id,
                'name' => $queued->name,
            ],
            request: $request,
        );

        return response()->json([
            'status' => 'success',
            'message' => 'تم سحب نسخة من المنتج إلى طابور المراجعة لتفحص البيانات والصورة قبل الاعتماد.',
            'data' => $this->catalogService->formatCatalogItem($queued->load(['sourceTenant:id,name'])),
        ], 201);
    }

    /**
     * @return array<string, mixed>
     */
    private function validateCatalogPayload(Request $request, bool $isUpdate): array
    {
        return $request->validate([
            'name' => $isUpdate ? ['sometimes', 'required', 'string', 'max:255'] : ['required', 'string', 'max:255'],
            'name_en' => ['nullable', 'string', 'max:255'],
            'brand' => ['nullable', 'string', 'max:120'],
            'category_name' => ['nullable', 'string', 'max:150'],
            'description' => ['nullable', 'string'],
            'barcode' => ['nullable', 'string', 'max:100'],
            'unit' => ['nullable', 'string', 'max:50'],
            'is_scale_item' => ['nullable', 'boolean'],
            'suggested_retail_price' => ['nullable', 'numeric', 'min:0'],
            'status' => ['nullable', 'string', Rule::in([
                GlobalCatalogProduct::STATUS_APPROVED,
                GlobalCatalogProduct::STATUS_PENDING_REVIEW,
                GlobalCatalogProduct::STATUS_REJECTED,
                GlobalCatalogProduct::STATUS_ARCHIVED,
            ])],
            'images_json' => ['nullable', 'array'],
            'images_json.*.url' => ['required', 'string', 'max:2048'],
            'images_json.*.thumbnail_url' => ['nullable', 'string', 'max:2048'],
            'images_json.*.path' => ['nullable', 'string', 'max:500'],
            'images_json.*.thumbnail_path' => ['nullable', 'string', 'max:500'],
            'images_json.*.disk' => ['nullable', 'string', 'max:32'],
            'images_json.*.alt_text' => ['nullable', 'string', 'max:255'],
            'images_json.*.is_primary' => ['nullable', 'boolean'],
            'images_json.*.sort_order' => ['nullable', 'integer'],
            'units_json' => ['nullable', 'array'],
            'units_json.*.name' => ['required', 'string', 'max:100'],
            'units_json.*.unit_type' => ['nullable', 'string', 'in:base,large'],
            'units_json.*.parent_unit_name' => ['nullable', 'string', 'max:100'],
            'units_json.*.factor' => ['nullable', 'numeric', 'min:0.0001'],
            'units_json.*.barcode' => ['nullable', 'string', 'max:100'],
            'units_json.*.is_default_sale' => ['nullable', 'boolean'],
            'units_json.*.is_default_purchase' => ['nullable', 'boolean'],
            'units_json.*.show_in_store' => ['nullable', 'boolean'],
            'units_json.*.suggested_selling_price' => ['nullable', 'numeric', 'min:0'],
            'units_json.*.image_url' => ['nullable', 'string', 'max:2048'],
            'units_json.*.images' => ['nullable', 'array'],
        ]);
    }
}
