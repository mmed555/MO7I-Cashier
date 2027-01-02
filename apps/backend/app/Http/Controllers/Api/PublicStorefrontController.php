<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Brand;
use App\Models\Product;
use App\Models\ProductCategory;
use App\Models\ProductFamily;
use App\Models\ProductImage;
use App\Models\ProductUnit;
use App\Models\Promotion;
use App\Services\Catalog\ProductFamilyService;
use App\Models\SalesInvoice;
use App\Models\SalesInvoiceItem;
use App\Models\Tenant;
use App\Models\TenantStoreProfile;
use App\Models\Warehouse;
use App\Services\Inventory\InventoryLedgerService;
use App\Services\StorefrontThemes\ThemeMarketplaceService;
use App\Support\CurrencyHelper;
use App\Support\VatCalculator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PublicStorefrontController extends Controller
{
    public function __construct(
        protected InventoryLedgerService $inventoryLedger,
    ) {
    }

    public function show(Request $request): JsonResponse
    {
        $tenant = $this->resolvePublicTenant($request);
        if (!$tenant) {
            return response()->json([
                'status' => 'not_configured',
                'message' => 'يرجى تحديد معرف المتجر لعرض واجهة المتجر الإلكتروني.',
                'data' => [
                    'store' => null,
                    'categories' => [],
                    'products' => [],
                    'promotions' => [],
                ],
            ], 404);
        }

        if (!$tenant->is_active) {
            return response()->json([
                'status' => 'inactive',
                'message' => 'هذا المتجر متوقف مؤقتاً.',
            ], 403);
        }

        app()->instance('current_tenant', $tenant);
        app()->instance('current_tenant_id', $tenant->id);
        config(['tenant.current_id' => $tenant->id]);

        $currency = CurrencyHelper::resolveCode($tenant);
        $currencySymbol = CurrencyHelper::symbol($currency);
        $vatDefaults = VatCalculator::defaultsForCurrency($currency);
        $vatRate = $tenant->vat_rate !== null ? (float) $tenant->vat_rate : $vatDefaults['vat_rate'];
        $vatMode = in_array($tenant->vat_mode, ['inclusive', 'exclusive'], true)
            ? (string) $tenant->vat_mode
            : $vatDefaults['vat_mode'];
        $theme = is_array($tenant->theme_settings) ? $tenant->theme_settings : [];
        $storefrontTheme = app(ThemeMarketplaceService::class)->resolveStorefrontTheme(
            (int) $tenant->id,
            $request->query('theme_preview') ? (string) $request->query('theme_preview') : null,
        );

        $categories = ProductCategory::query()
            ->where('tenant_id', $tenant->id)
            ->where('is_active', true)
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get(['id', 'name', 'name_en', 'slug']);

        $productsQuery = Product::query()
            ->with(['images', 'units.images'])
            ->where('tenant_id', $tenant->id)
            ->where('is_active', true)
            ->where('show_in_store', true);

        if ($request->filled('category')) {
            $categoryParam = trim((string) $request->query('category'));
            if ($categoryParam !== '' && $categoryParam !== 'الكل') {
                if (is_numeric($categoryParam)) {
                    $productsQuery->where('category_id', (int) $categoryParam);
                } else {
                    $productsQuery->where('category', $categoryParam);
                }
            }
        }

        if ($request->filled('brand_id')) {
            $productsQuery->where('brand_id', (int) $request->query('brand_id'));
        } elseif ($request->filled('brand')) {
            $brandParam = trim((string) $request->query('brand'));
            if ($brandParam !== '' && $brandParam !== 'الكل') {
                $productsQuery->where('brand', $brandParam);
            }
        }

        if ($request->filled('search')) {
            $term = mb_strtolower(trim((string) $request->query('search')), 'UTF-8');
            $productsQuery->where(function ($q) use ($term) {
                $q->whereRaw('LOWER(name) LIKE ?', ["%{$term}%"])
                    ->orWhereRaw('LOWER(COALESCE(barcode, \'\')) LIKE ?', ["%{$term}%"])
                    ->orWhereRaw('LOWER(COALESCE(sku, \'\')) LIKE ?', ["%{$term}%"])
                    ->orWhereHas('units', function ($uq) use ($term) {
                        $uq->whereRaw('LOWER(COALESCE(barcode, \'\')) LIKE ?', ["%{$term}%"]);
                    });
            });
        }

        $formatImage = static fn (ProductImage $img): array => [
            'id' => $img->id,
            'product_id' => $img->product_id,
            'product_unit_id' => $img->product_unit_id,
            'url' => $img->url,
            'thumbnail_url' => $img->thumbnail_url ?: $img->url,
            'alt_text' => $img->alt_text,
            'is_primary' => (bool) $img->is_primary,
            'sort_order' => (int) $img->sort_order,
        ];

        $products = $productsQuery
            ->orderBy('id', 'asc')
            ->limit(200)
            ->get()
            ->map(function (Product $p) use ($formatImage): array {
                $baseSalePrice = (float) ($p->selling_price ?? $p->price ?? 0);
                $stockQty = (float) ($p->stock_quantity ?? 0);

                $productImages = $p->images
                    ->map($formatImage)
                    ->values()
                    ->all();

                $storeUnits = $p->units->filter(fn (ProductUnit $u) => (bool) $u->show_in_store)->values();
                if ($storeUnits->isEmpty() && $p->units->isNotEmpty()) {
                    $fallbackUnit = $p->units->firstWhere('is_default_sale', true) ?? $p->units->first();
                    $storeUnits = $fallbackUnit ? collect([$fallbackUnit]) : collect();
                }

                $formattedUnits = $storeUnits->map(function (ProductUnit $u) use ($stockQty, $formatImage): array {
                    $factor = max(0.0001, (float) ($u->factor ?? 1));
                    $unitImages = $u->images->map($formatImage)->values()->all();
                    $primaryUnitImg = $u->images->firstWhere('is_primary', true) ?? $u->images->first();
                    $unitUrl = $primaryUnitImg?->url ?? ($u->image ?: null);
                    $unitThumb = $primaryUnitImg?->thumbnail_url ?? $unitUrl;
                    $unitStock = round($stockQty / $factor, 3);

                    return [
                        'id' => $u->id,
                        'product_id' => $u->product_id,
                        'name' => $u->name,
                        'unit_type' => $u->unit_type ?: 'base',
                        'factor' => (float) ($u->factor ?? 1),
                        'barcode' => $u->barcode,
                        'is_default_sale' => (bool) $u->is_default_sale,
                        'show_in_store' => (bool) $u->show_in_store,
                        'price' => (float) $u->selling_price,
                        'selling_price' => (float) $u->selling_price,
                        'available_stock' => $unitStock,
                        'stock_in_unit' => $unitStock,
                        'image_url' => $unitUrl,
                        'thumbnail_url' => $unitThumb,
                        'images' => $unitImages,
                    ];
                })->values()->all();

                if ($formattedUnits === []) {
                    $formattedUnits = [[
                        'id' => null,
                        'product_id' => $p->id,
                        'name' => $p->unit ?? 'قطعة',
                        'unit_type' => 'base',
                        'factor' => 1.0,
                        'barcode' => $p->barcode,
                        'is_default_sale' => true,
                        'show_in_store' => true,
                        'price' => $baseSalePrice,
                        'selling_price' => $baseSalePrice,
                        'available_stock' => round($stockQty, 3),
                        'stock_in_unit' => round($stockQty, 3),
                        'image_url' => $p->image_url ?? $p->image ?? null,
                        'thumbnail_url' => $p->image_url ?? $p->image ?? null,
                        'images' => [],
                    ]];
                }

                $defaultUnit = collect($formattedUnits)->firstWhere('is_default_sale', true) ?? $formattedUnits[0];
                $primaryProductImg = $p->images->firstWhere('is_primary', true) ?? $p->images->first();
                $resolvedImage = $primaryProductImg?->url
                    ?? ($p->image_url ?? $p->image ?? null)
                    ?? ($defaultUnit['image_url'] ?? null)
                    ?? collect($formattedUnits)->pluck('image_url')->filter()->first();
                $resolvedThumb = $primaryProductImg?->thumbnail_url
                    ?? $primaryProductImg?->url
                    ?? ($defaultUnit['thumbnail_url'] ?? null)
                    ?? $resolvedImage;

                $salePrice = (float) ($defaultUnit['selling_price'] ?? $baseSalePrice);

                return [
                    'id' => $p->id,
                    'name' => $p->name,
                    'sku' => $p->sku ?: ('PRD-' . str_pad((string) $p->id, 4, '0', STR_PAD_LEFT)),
                    'barcode' => $defaultUnit['barcode'] ?? $p->barcode,
                    'category' => $p->category ?? 'عام',
                    'category_id' => $p->category_id,
                    'price' => $salePrice,
                    'sale_price' => $salePrice,
                    'selling_price' => $salePrice,
                    'stock_quantity' => $stockQty,
                    'unit' => $defaultUnit['name'] ?? ($p->unit ?? 'قطعة'),
                    'brand_id' => $p->brand_id,
                    'brand' => $p->brand,
                    'product_family_id' => $p->product_family_id,
                    'description' => $p->description,
                    'image_url' => $resolvedImage,
                    'thumbnail_url' => $resolvedThumb,
                    'images' => $productImages,
                    'units' => $formattedUnits,
                ];
            })
            ->values();

        // Derive category list from products if product_categories table is still empty for this tenant
        if ($categories->isEmpty()) {
            $categories = $products
                ->pluck('category')
                ->filter(fn ($c) => is_string($c) && trim($c) !== '')
                ->unique()
                ->values()
                ->map(fn ($name, $idx) => [
                    'id' => $idx + 1,
                    'name' => $name,
                    'name_en' => null,
                    'slug' => null,
                ]);
        }

        $brands = Brand::query()
            ->where('tenant_id', $tenant->id)
            ->where('is_active', true)
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get(['id', 'name', 'name_en', 'slug', 'logo_url']);

        $familyIds = $products->pluck('product_family_id')->filter()->unique()->values()->all();
        $productFamilies = [];
        if ($familyIds !== []) {
            $familyService = app(ProductFamilyService::class);
            $productFamilies = ProductFamily::query()
                ->where('tenant_id', $tenant->id)
                ->where('is_active', true)
                ->where('show_in_store', true)
                ->whereIn('id', $familyIds)
                ->with(['brand', 'category', 'attributes.values'])
                ->get()
                ->map(fn (ProductFamily $family) => $familyService->formatFamily($family))
                ->values()
                ->all();
        }

        $promotions = Promotion::query()
            ->where('tenant_id', $tenant->id)
            ->active()
            ->limit(10)
            ->get(['id', 'name', 'type', 'rules_payload', 'start_date', 'end_date', 'description']);

        $tenant->loadMissing('storeProfile');
        $storeProfile = TenantStoreProfile::formatPayload($tenant->storeProfile, $tenant);
        $publicLogos = array_diff_key($storeProfile['logos'], array_flip(['official_stamp', 'signature_image']));

        return response()->json([
            'status' => 'success',
            'data' => [
                'store' => [
                    'id' => $tenant->id,
                    'name' => $tenant->name,
                    'store_name_en' => $storeProfile['store_name_en'],
                    'tagline' => $storeProfile['tagline'],
                    'about_us' => $storeProfile['about_us'],
                    'slug' => $tenant->slug,
                    'subdomain' => $tenant->subdomain,
                    'business_type' => $tenant->business_type,
                    'phone' => $tenant->phone,
                    'address' => $theme['address'] ?? null,
                    'logo_url' => $storeProfile['logos']['logo_primary'] ?? $tenant->logo ?? ($theme['logo_url'] ?? null),
                    'currency' => $currency,
                    'currency_symbol' => $currencySymbol,
                    'vat_rate' => $vatRate,
                    'vat_mode' => $vatMode,
                    'primary_color' => $tenant->storeProfile?->primary_color ?: ($theme['primary_color'] ?? '#2563EB'),
                    'secondary_color' => $storeProfile['secondary_color'],
                    'logos' => $publicLogos,
                    'contact' => $storeProfile['contact'],
                    'policies' => $storeProfile['policies'],
                ],
                'categories' => $categories,
                'brands' => $brands,
                'product_families' => $productFamilies,
                'products' => $products,
                'promotions' => $promotions,
                'storefront_theme' => [
                    'mode' => $storefrontTheme['mode'],
                    'instance_id' => $storefrontTheme['instance']?->id,
                    'package' => $storefrontTheme['package'],
                    'overrides' => $storefrontTheme['overrides'],
                    'index' => $storefrontTheme['index'],
                    'package_version_id' => $storefrontTheme['package_version_id'] ?? null,
                    'storage_path' => $storefrontTheme['storage_path'] ?? null,
                ],
            ],
        ]);
    }

    public function storeOrder(Request $request): JsonResponse
    {
        $tenant = $this->resolvePublicTenant($request);
        if (!$tenant) {
            return response()->json([
                'status' => 'error',
                'message' => 'سياق المتجر مطلوب لإتمام الطلب.',
            ], 404);
        }

        if (!$tenant->is_active) {
            return response()->json([
                'status' => 'error',
                'message' => 'هذا المتجر غير نشط حالياً.',
            ], 403);
        }

        $validated = $request->validate([
            'customer_name' => ['required', 'string', 'max:255'],
            'customer_phone' => ['required', 'string', 'max:50'],
            'customer_address' => ['nullable', 'string', 'max:500'],
            'payment_method' => ['nullable', 'string', 'in:cash,card,cod,bank_transfer'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'items' => ['required', 'array', 'min:1', 'max:50'],
            'items.*.product_id' => ['required', 'integer'],
            'items.*.product_unit_id' => ['nullable', 'integer'],
            'items.*.unit_name' => ['nullable', 'string', 'max:50'],
            'items.*.quantity' => ['required', 'numeric', 'min:0.01', 'max:100'],
        ]);

        app()->instance('current_tenant', $tenant);
        app()->instance('current_tenant_id', $tenant->id);
        config(['tenant.current_id' => $tenant->id]);

        $invoice = DB::transaction(function () use ($tenant, $validated): SalesInvoice {
            $subtotal = 0.0;
            $totalCost = 0.0;
            $resolvedItems = [];

            foreach ($validated['items'] as $entry) {
                $product = Product::query()
                    ->with('units')
                    ->where('tenant_id', $tenant->id)
                    ->where('is_active', true)
                    ->where('show_in_store', true)
                    ->whereKey((int) $entry['product_id'])
                    ->firstOrFail();

                $matchedUnit = null;
                if (!empty($entry['product_unit_id'])) {
                    $matchedUnit = $product->units->firstWhere('id', (int) $entry['product_unit_id']);
                    if (!$matchedUnit) {
                        throw ValidationException::withMessages([
                            'items' => ['وحدة المنتج المحددة غير صالحة أو لا تنتمي لهذا المنتج.'],
                        ]);
                    }
                } elseif (!empty($entry['unit_name'])) {
                    $matchedUnit = $product->units->firstWhere('name', (string) $entry['unit_name']);
                }

                if (!$matchedUnit && $product->units->isNotEmpty()) {
                    $matchedUnit = $product->units->firstWhere('is_default_sale', true) ?? $product->units->first();
                }

                $qty = (float) $entry['quantity'];
                $factor = $matchedUnit ? max(0.0001, (float) $matchedUnit->factor) : 1.0;
                $unitPrice = $matchedUnit
                    ? (float) $matchedUnit->selling_price
                    : (float) ($product->selling_price ?? $product->price ?? 0);

                $baseUnit = $product->units->firstWhere('unit_type', 'base') ?? $product->units->first();
                $baseCost = $baseUnit && (float) $baseUnit->purchase_price > 0
                    ? ((float) $baseUnit->purchase_price / max(0.0001, (float) $baseUnit->factor))
                    : (float) ($product->purchase_price ?? $product->cost_price ?? 0);

                $unitCost = $matchedUnit && (float) $matchedUnit->purchase_price > 0
                    ? (float) $matchedUnit->purchase_price
                    : round($baseCost * $factor, 4);

                $baseQty = $this->inventoryLedger->calculateBaseQuantity($qty, $factor);
                $lineTotal = round($qty * $unitPrice, 2);
                $lineCost = round($qty * $unitCost, 2);

                $subtotal += $lineTotal;
                $totalCost += $lineCost;

                $resolvedItems[] = [
                    'product' => $product,
                    'unit' => $matchedUnit,
                    'unit_name' => $matchedUnit?->name ?? ($product->unit ?? 'قطعة'),
                    'barcode' => $matchedUnit?->barcode ?: $product->barcode,
                    'factor' => $factor,
                    'qty' => $qty,
                    'base_qty' => $baseQty,
                    'unit_price' => $unitPrice,
                    'base_cost' => round($baseCost, 2),
                    'line_cost' => $lineCost,
                    'line_total' => $lineTotal,
                ];
            }

            $currency = CurrencyHelper::resolveCode($tenant);
            $vatDefaults = VatCalculator::defaultsForCurrency($currency);
            $vatRate = $tenant->vat_rate !== null ? (float) $tenant->vat_rate : $vatDefaults['vat_rate'];
            $vatMode = in_array($tenant->vat_mode, ['inclusive', 'exclusive'], true)
                ? (string) $tenant->vat_mode
                : $vatDefaults['vat_mode'];
            $breakdown = VatCalculator::breakdown($subtotal, $vatRate, $vatMode);

            $invoiceNo = 'WEB-' . date('Ymd') . '-' . strtoupper(substr(uniqid(), -4));
            $invoice = SalesInvoice::create([
                'tenant_id' => $tenant->id,
                'invoice_no' => $invoiceNo,
                'invoice_type' => 'delivery',
                'status' => 'suspended',
                'source' => 'Website',
                'payment_method' => $validated['payment_method'] ?? 'cash',
                'client_name' => $validated['customer_name'],
                'client_phone' => $validated['customer_phone'],
                'subtotal' => round($subtotal, 2),
                'discount_amount' => 0.00,
                'tax_amount' => $breakdown['tax'],
                'delivery_fee' => 0.00,
                'total_net' => round($breakdown['gross'], 2),
                'paid_amount' => 0.00,
                'remaining_amount' => round($breakdown['gross'], 2),
                'change_amount' => 0.00,
                'total_cost' => round($totalCost, 2),
                'total_profit' => round($breakdown['net'] - $totalCost, 2),
                'notes' => trim(implode(' | ', array_filter([
                    $validated['customer_address'] ?? null,
                    $validated['notes'] ?? null,
                ]))),
            ]);

            $warehouse = Warehouse::where('tenant_id', $tenant->id)
                ->where('status', 'active')
                ->orderBy('id')
                ->first();

            foreach ($resolvedItems as $row) {
                $p = $row['product'];
                SalesInvoiceItem::create([
                    'tenant_id' => $tenant->id,
                    'invoice_id' => $invoice->id,
                    'product_id' => $p->id,
                    'product_unit_id' => $row['unit']?->id,
                    'product_name' => $p->name,
                    'sku' => $p->sku ?: ('PRD-' . str_pad((string) $p->id, 4, '0', STR_PAD_LEFT)),
                    'barcode' => $row['barcode'],
                    'unit_name' => $row['unit_name'],
                    'conversion_factor' => $row['factor'],
                    'base_quantity' => $row['base_qty'],
                    'quantity' => $row['qty'],
                    'unit_price' => $row['unit_price'],
                    'cost_price' => $row['base_cost'],
                    'total_price' => $row['line_total'],
                    'profit_amount' => round($row['line_total'] - $row['line_cost'], 2),
                ]);

                $this->inventoryLedger->applyMovement(
                    tenantId: (int) $tenant->id,
                    productId: (int) $p->id,
                    warehouse: $warehouse,
                    quantity: (float) $row['qty'],
                    conversionFactor: (float) $row['factor'],
                    direction: 'out',
                    referenceType: 'storefront_order',
                    referenceId: (int) $invoice->id,
                    notes: "صرف طلب متجر إلكتروني [{$invoice->invoice_no}]",
                    userId: null,
                    allowNegative: false,
                );
            }

            return $invoice;
        });

        return response()->json([
            'status' => 'success',
            'message' => 'تم استلام طلبك بنجاح.',
            'data' => [
                'invoice_id' => $invoice->id,
                'invoice_no' => $invoice->invoice_no,
                'total_net' => (float) $invoice->total_net,
                'tax_amount' => (float) $invoice->tax_amount,
            ],
        ], 201);
    }

    private function resolvePublicTenant(Request $request): ?Tenant
    {
        $identifier = $request->query('tenant')
            ?? $request->query('slug')
            ?? $request->header('X-Tenant-Slug')
            ?? $request->header('X-Tenant-ID');

        if ($identifier !== null && trim((string) $identifier) !== '') {
            $val = trim((string) $identifier);
            if (is_numeric($val)) {
                return Tenant::find((int) $val);
            }

            return Tenant::where('slug', $val)
                ->orWhere('subdomain', $val)
                ->first();
        }

        if (app()->bound('current_tenant') && app('current_tenant') instanceof Tenant) {
            return app('current_tenant');
        }

        return null;
    }
}
