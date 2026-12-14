<?php

namespace App\Http\Controllers;

use App\Models\Product;
use App\Models\ProductCategory;
use App\Models\StockTransaction;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use App\Services\QuotaGuardService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class ProductController extends Controller
{
    public function __construct(
        private readonly QuotaGuardService $quotaGuard,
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

    private function resolveTenantProductSequence(Product $product): int
    {
        if (!$product->tenant_id) {
            return (int) $product->id;
        }

        return (int) Product::withoutGlobalScopes()
            ->where('tenant_id', (int) $product->tenant_id)
            ->where('id', '<=', (int) $product->id)
            ->count();
    }

    private function generateNextTenantSku(int $tenantId): string
    {
        $existingSkus = Product::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->whereNotNull('sku')
            ->pluck('sku');

        $maxNumber = 0;
        foreach ($existingSkus as $existingSku) {
            if (preg_match('/^PRD-(\d+)$/i', (string) $existingSku, $matches)) {
                $num = (int) $matches[1];
                if ($num > $maxNumber) {
                    $maxNumber = $num;
                }
            }
        }

        $count = (int) Product::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->count();
        $nextNumber = max($maxNumber + 1, $count);

        do {
            $candidate = 'PRD-' . str_pad((string) $nextNumber, 4, '0', STR_PAD_LEFT);
            $exists = Product::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('sku', $candidate)
                ->exists();
            if ($exists) {
                $nextNumber++;
            }
        } while ($exists);

        return $candidate;
    }

    private function formatProduct(Product $product): array
    {
        $salePrice = $product->selling_price ?? $product->sale_price ?? $product->price ?? 0;
        $sku = !empty($product->sku)
            ? $product->sku
            : ('PRD-' . str_pad((string) $this->resolveTenantProductSequence($product), 4, '0', STR_PAD_LEFT));

        return array_merge($product->toArray(), [
            'sku' => $sku,
            'sale_price' => (float) $salePrice,
            'price' => (float) ($product->price ?? $salePrice),
            'selling_price' => (float) ($product->selling_price ?? $salePrice),
            'purchase_price' => (float) ($product->purchase_price ?? 0),
            'wholesale_price' => $product->wholesale_price !== null ? (float) $product->wholesale_price : null,
            'half_wholesale_price' => $product->half_wholesale_price !== null ? (float) $product->half_wholesale_price : null,
            'min_price' => $product->min_price !== null ? (float) $product->min_price : null,
            'stock_quantity' => (float) ($product->stock_quantity ?? 0),
            'min_stock_level' => (float) ($product->min_stock_level ?? 0),
            'category_name' => $product->category ?? 'عام',
        ]);
    }

    public function index(Request $request)
    {
        $tenantId = $this->resolveTenantId($request);

        if (!$tenantId) {
            return response()->json([
                'status' => 'success',
                'data' => [
                    'data' => [],
                    'total' => 0,
                ],
            ]);
        }

        $query = Product::query();

        if ($request->filled('category_id')) {
            $query->where('category_id', (int) $request->query('category_id'));
        } elseif ($request->filled('category') && $request->category !== 'الكل') {
            $query->where('category', $request->category);
        }

        if ($request->filled('search')) {
            $term = mb_strtolower(trim((string) $request->search), 'UTF-8');
            $query->where(function ($q) use ($term) {
                $q->whereRaw('LOWER(COALESCE(name, \'\')) LIKE ?', ["%{$term}%"])
                    ->orWhereRaw('LOWER(COALESCE(barcode, \'\')) LIKE ?', ["%{$term}%"])
                    ->orWhereRaw('LOWER(COALESCE(sku, \'\')) LIKE ?', ["%{$term}%"]);
            });
        }

        $products = $query->orderBy('id', 'asc')->get()->map(fn (Product $product) => $this->formatProduct($product));

        return response()->json([
            'status' => 'success',
            'data' => [
                'data' => $products,
                'total' => $products->count(),
            ],
        ]);
    }

    public function show(Request $request, int $id)
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json(['message' => 'Tenant context is required.', 'code' => 'TENANT_REQUIRED'], 403);
        }

        $product = Product::findOrFail($id);

        return response()->json([
            'status' => 'success',
            'data' => $this->formatProduct($product),
        ]);
    }

    public function store(Request $request)
    {
        $tenantId = $this->resolveTenantId($request);

        if (!$tenantId) {
            return response()->json([
                'message' => 'Tenant context is required to create products.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'price' => ['nullable', 'numeric', 'min:0'],
            'sale_price' => ['nullable', 'numeric', 'min:0'],
            'selling_price' => ['nullable', 'numeric', 'min:0'],
            'purchase_price' => ['nullable', 'numeric', 'min:0'],
            'wholesale_price' => ['nullable', 'numeric', 'min:0'],
            'half_wholesale_price' => ['nullable', 'numeric', 'min:0'],
            'min_price' => ['nullable', 'numeric', 'min:0'],
            'barcode' => ['nullable', 'string', 'max:100'],
            'sku' => ['nullable', 'string', 'max:100'],
            'category' => ['nullable', 'string', 'max:100'],
            'category_id' => [
                'nullable',
                'integer',
                Rule::exists('product_categories', 'id')->where(fn ($q) => $q->where('tenant_id', $tenantId)),
            ],
            'description' => ['nullable', 'string'],
            'stock_quantity' => ['nullable', 'numeric'],
            'min_stock_level' => ['nullable', 'numeric', 'min:0'],
            'unit' => ['nullable', 'string', 'max:50'],
            'brand' => ['nullable', 'string', 'max:120'],
            'expiry_date' => ['nullable', 'date'],
            'is_taxable' => ['nullable', 'boolean'],
            'is_scale_item' => ['nullable', 'boolean'],
            'show_in_store' => ['nullable', 'boolean'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        if (!empty($validated['category_id']) && empty($validated['category'])) {
            $cat = ProductCategory::where('tenant_id', $tenantId)->find($validated['category_id']);
            if ($cat) {
                $validated['category'] = $cat->name;
            }
        }

        $resolvedPrice = $validated['selling_price'] ?? $validated['sale_price'] ?? $validated['price'] ?? 0;
        $validated['price'] = $validated['price'] ?? $resolvedPrice;
        $validated['selling_price'] = $validated['selling_price'] ?? $resolvedPrice;
        $validated['sale_price'] = $validated['sale_price'] ?? $resolvedPrice;

        $this->quotaGuard->ensureWithinLimit($tenantId, 'products');

        $product = DB::transaction(function () use ($validated, $tenantId, $request) {
            if (empty($validated['sku'])) {
                $validated['sku'] = $this->generateNextTenantSku((int) $tenantId);
            }

            $product = Product::create(array_merge($validated, [
                'tenant_id' => $tenantId,
            ]));

            $openingStock = round((float) ($product->stock_quantity ?? 0), 3);
            if ($openingStock > 0) {
                $warehouse = Warehouse::withoutGlobalScopes()
                    ->where('tenant_id', $tenantId)
                    ->where('status', 'active')
                    ->orderBy('id')
                    ->first()
                    ?? Warehouse::withoutGlobalScopes()
                        ->where('tenant_id', $tenantId)
                        ->orderBy('id')
                        ->first();

                if (!$warehouse) {
                    $warehouse = Warehouse::create([
                        'tenant_id' => $tenantId,
                        'code' => 'WH-MAIN-' . $tenantId,
                        'name' => 'المستودع الرئيسي',
                        'keeper_id' => $request->user()?->id,
                        'status' => 'active',
                    ]);
                }

                $inventory = WarehouseInventory::firstOrNew([
                    'warehouse_id' => $warehouse->id,
                    'product_id' => $product->id,
                ]);
                $inventory->tenant_id = $tenantId;
                $inventory->quantity = $openingStock;
                $inventory->reserved_quantity = (float) ($inventory->reserved_quantity ?? 0);
                $inventory->save();

                StockTransaction::create([
                    'tenant_id' => $tenantId,
                    'warehouse_id' => $warehouse->id,
                    'product_id' => $product->id,
                    'type' => 'in',
                    'quantity' => $openingStock,
                    'balance_after' => $inventory->quantity,
                    'reference_type' => 'opening_stock',
                    'reference_id' => $product->id,
                    'notes' => 'رصيد افتتاحي عند إنشاء الصنف',
                    'created_by' => $request->user()?->id,
                ]);
            }

            return $product;
        });

        return response()->json([
            'status' => 'success',
            'data' => $this->formatProduct($product),
        ], 201);
    }

    public function update(Request $request, int $id)
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json(['message' => 'Tenant context is required.', 'code' => 'TENANT_REQUIRED'], 403);
        }

        $product = Product::findOrFail($id);

        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:255'],
            'price' => ['nullable', 'numeric', 'min:0'],
            'sale_price' => ['nullable', 'numeric', 'min:0'],
            'selling_price' => ['nullable', 'numeric', 'min:0'],
            'purchase_price' => ['nullable', 'numeric', 'min:0'],
            'wholesale_price' => ['nullable', 'numeric', 'min:0'],
            'half_wholesale_price' => ['nullable', 'numeric', 'min:0'],
            'min_price' => ['nullable', 'numeric', 'min:0'],
            'barcode' => ['nullable', 'string', 'max:100'],
            'sku' => ['nullable', 'string', 'max:100'],
            'category' => ['nullable', 'string', 'max:100'],
            'category_id' => [
                'nullable',
                'integer',
                Rule::exists('product_categories', 'id')->where(fn ($q) => $q->where('tenant_id', $tenantId)),
            ],
            'description' => ['nullable', 'string'],
            'stock_quantity' => ['nullable', 'numeric'],
            'min_stock_level' => ['nullable', 'numeric', 'min:0'],
            'unit' => ['nullable', 'string', 'max:50'],
            'brand' => ['nullable', 'string', 'max:120'],
            'expiry_date' => ['nullable', 'date'],
            'is_taxable' => ['nullable', 'boolean'],
            'is_scale_item' => ['nullable', 'boolean'],
            'show_in_store' => ['nullable', 'boolean'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        if (!empty($validated['category_id']) && !array_key_exists('category', $validated)) {
            $cat = ProductCategory::where('tenant_id', $tenantId)->find($validated['category_id']);
            if ($cat) {
                $validated['category'] = $cat->name;
            }
        }

        $resolvedPrice = $validated['selling_price'] ?? $validated['sale_price'] ?? $validated['price'] ?? null;
        if ($resolvedPrice !== null) {
            $validated['price'] = $validated['price'] ?? $resolvedPrice;
            $validated['selling_price'] = $validated['selling_price'] ?? $resolvedPrice;
            $validated['sale_price'] = $validated['sale_price'] ?? $resolvedPrice;
        }

        $product->update($validated);

        return response()->json([
            'status' => 'success',
            'message' => 'تم تحديث بيانات الصنف بنجاح.',
            'data' => $this->formatProduct($product->fresh()),
        ]);
    }

    public function destroy(Request $request, int $id)
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json(['message' => 'Tenant context is required.', 'code' => 'TENANT_REQUIRED'], 403);
        }

        $product = Product::findOrFail($id);
        $product->delete();

        return response()->json([
            'status' => 'success',
            'message' => 'تم حذف الصنف بنجاح.',
        ]);
    }

    public function movements(Request $request, int $id)
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json(['message' => 'Tenant context is required.', 'code' => 'TENANT_REQUIRED'], 403);
        }

        $product = Product::findOrFail($id);

        $transactions = StockTransaction::with(['warehouse:id,name,code', 'creator:id,name'])
            ->where('product_id', $product->id)
            ->orderByDesc('id')
            ->paginate((int) $request->input('per_page', 50));

        return response()->json([
            'status' => 'success',
            'product' => $this->formatProduct($product),
            'data' => $transactions,
        ]);
    }

    public function indexCategories(Request $request)
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json(['status' => 'success', 'data' => []]);
        }

        $categories = ProductCategory::query()
            ->withCount('products')
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();

        // Fallback: if product_categories has no rows yet, include distinct legacy product.category names
        if ($categories->isEmpty()) {
            $legacyNames = Product::query()
                ->whereNotNull('category')
                ->where('category', '!=', '')
                ->distinct()
                ->pluck('category');

            foreach ($legacyNames as $idx => $name) {
                $cat = ProductCategory::create([
                    'tenant_id' => $tenantId,
                    'name' => $name,
                    'slug' => Str::slug($name) ?: ('cat-' . ($idx + 1)),
                    'sort_order' => $idx,
                    'is_active' => true,
                ]);
                Product::where('category', $name)->whereNull('category_id')->update(['category_id' => $cat->id]);
            }

            $categories = ProductCategory::query()
                ->withCount('products')
                ->orderBy('sort_order')
                ->orderBy('id')
                ->get();
        }

        $this->backfillCategoryCodes($tenantId, $categories);

        return response()->json([
            'status' => 'success',
            'data' => $categories,
        ]);
    }

    /**
     * Next free "CAT-###" code, numbered per tenant (never from the global row id).
     */
    private function nextCategoryCode(int $tenantId): string
    {
        $used = ProductCategory::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->whereNotNull('code')
            ->pluck('code')
            ->all();

        $next = ProductCategory::withoutGlobalScopes()->where('tenant_id', $tenantId)->count() + 1;
        do {
            $code = 'CAT-' . str_pad((string) $next, 3, '0', STR_PAD_LEFT);
            $next++;
        } while (in_array($code, $used, true));

        return $code;
    }

    /**
     * Give legacy categories without a code a stable per-tenant code, in display order.
     *
     * @param  \Illuminate\Support\Collection<int, ProductCategory>  $categories
     */
    private function backfillCategoryCodes(int $tenantId, $categories): void
    {
        $used = $categories->pluck('code')->filter()->all();
        $counter = 1;

        foreach ($categories as $category) {
            if (filled($category->code)) {
                continue;
            }
            do {
                $code = 'CAT-' . str_pad((string) $counter, 3, '0', STR_PAD_LEFT);
                $counter++;
            } while (in_array($code, $used, true));

            $used[] = $code;
            ProductCategory::withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->whereKey($category->id)
                ->update(['code' => $code]);
            $category->code = $code;
        }
    }

    public function storeCategory(Request $request)
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json(['message' => 'Tenant context is required.', 'code' => 'TENANT_REQUIRED'], 403);
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'name_en' => ['nullable', 'string', 'max:150'],
            'parent_id' => [
                'nullable',
                'integer',
                Rule::exists('product_categories', 'id')->where(fn ($q) => $q->where('tenant_id', $tenantId)),
            ],
            'code' => ['nullable', 'string', 'max:60'],
            'sort_order' => ['nullable', 'integer'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $category = ProductCategory::create([
            'tenant_id' => $tenantId,
            'parent_id' => $validated['parent_id'] ?? null,
            'name' => trim($validated['name']),
            'name_en' => $validated['name_en'] ?? null,
            'slug' => Str::slug($validated['name']) ?: ('cat-' . Str::lower(Str::random(6))),
            'code' => filled($validated['code'] ?? null) ? $validated['code'] : $this->nextCategoryCode($tenantId),
            'sort_order' => $validated['sort_order'] ?? 0,
            'is_active' => $validated['is_active'] ?? true,
        ]);

        return response()->json([
            'status' => 'success',
            'message' => 'تم إنشاء التصنيف بنجاح.',
            'data' => $category->loadCount('products'),
        ], 201);
    }

    public function updateCategory(Request $request, int $id)
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json(['message' => 'Tenant context is required.', 'code' => 'TENANT_REQUIRED'], 403);
        }

        $category = ProductCategory::findOrFail($id);

        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:150'],
            'name_en' => ['nullable', 'string', 'max:150'],
            'parent_id' => [
                'nullable',
                'integer',
                Rule::exists('product_categories', 'id')->where(fn ($q) => $q->where('tenant_id', $tenantId)),
            ],
            'code' => ['nullable', 'string', 'max:60'],
            'sort_order' => ['nullable', 'integer'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $oldName = $category->name;
        $category->update($validated);

        if (isset($validated['name']) && $validated['name'] !== $oldName) {
            Product::where('category_id', $category->id)->update(['category' => $category->name]);
        }

        return response()->json([
            'status' => 'success',
            'message' => 'تم تحديث التصنيف بنجاح.',
            'data' => $category->fresh()->loadCount('products'),
        ]);
    }

    public function destroyCategory(Request $request, int $id)
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return response()->json(['message' => 'Tenant context is required.', 'code' => 'TENANT_REQUIRED'], 403);
        }

        $category = ProductCategory::findOrFail($id);
        Product::where('category_id', $category->id)->update(['category_id' => null]);
        $category->delete();

        return response()->json([
            'status' => 'success',
            'message' => 'تم حذف التصنيف بنجاح.',
        ]);
    }
}
