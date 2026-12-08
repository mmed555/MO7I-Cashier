<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\ProductCategory;
use App\Models\Promotion;
use App\Models\SalesInvoice;
use App\Models\SalesInvoiceItem;
use App\Models\Tenant;
use App\Support\CurrencyHelper;
use App\Support\VatCalculator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PublicStorefrontController extends Controller
{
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

        $categories = ProductCategory::query()
            ->where('tenant_id', $tenant->id)
            ->where('is_active', true)
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get(['id', 'name', 'name_en', 'slug']);

        $productsQuery = Product::query()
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

        if ($request->filled('search')) {
            $term = mb_strtolower(trim((string) $request->query('search')), 'UTF-8');
            $productsQuery->where(function ($q) use ($term) {
                $q->whereRaw('LOWER(name) LIKE ?', ["%{$term}%"])
                    ->orWhereRaw('LOWER(COALESCE(barcode, \'\')) LIKE ?', ["%{$term}%"])
                    ->orWhereRaw('LOWER(COALESCE(sku, \'\')) LIKE ?', ["%{$term}%"]);
            });
        }

        $products = $productsQuery
            ->orderBy('id', 'asc')
            ->limit(200)
            ->get()
            ->map(function (Product $p): array {
                $salePrice = (float) ($p->selling_price ?? $p->price ?? 0);

                return [
                    'id' => $p->id,
                    'name' => $p->name,
                    'sku' => $p->sku ?: ('PRD-' . str_pad((string) $p->id, 4, '0', STR_PAD_LEFT)),
                    'barcode' => $p->barcode,
                    'category' => $p->category ?? 'عام',
                    'category_id' => $p->category_id,
                    'price' => $salePrice,
                    'sale_price' => $salePrice,
                    'selling_price' => $salePrice,
                    'stock_quantity' => (float) ($p->stock_quantity ?? 0),
                    'unit' => $p->unit ?? 'قطعة',
                    'brand' => $p->brand,
                    'description' => $p->description,
                    'image_url' => $p->image_url ?? $p->image ?? null,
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

        $promotions = Promotion::query()
            ->where('tenant_id', $tenant->id)
            ->active()
            ->limit(10)
            ->get(['id', 'name', 'type', 'rules_payload', 'start_date', 'end_date', 'description']);

        return response()->json([
            'status' => 'success',
            'data' => [
                'store' => [
                    'id' => $tenant->id,
                    'name' => $tenant->name,
                    'slug' => $tenant->slug,
                    'subdomain' => $tenant->subdomain,
                    'business_type' => $tenant->business_type,
                    'phone' => $tenant->phone,
                    'address' => $theme['address'] ?? null,
                    'logo_url' => $tenant->logo ?? ($theme['logo_url'] ?? null),
                    'currency' => $currency,
                    'currency_symbol' => $currencySymbol,
                    'vat_rate' => $vatRate,
                    'vat_mode' => $vatMode,
                    'primary_color' => $theme['primary_color'] ?? '#2563EB',
                ],
                'categories' => $categories,
                'products' => $products,
                'promotions' => $promotions,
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

        $validated = $request->validate([
            'customer_name' => ['required', 'string', 'max:255'],
            'customer_phone' => ['required', 'string', 'max:50'],
            'customer_address' => ['nullable', 'string', 'max:500'],
            'payment_method' => ['nullable', 'string', 'in:cash,card,cod,bank_transfer'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.product_id' => ['required', 'integer'],
            'items.*.quantity' => ['required', 'numeric', 'min:0.01'],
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
                    ->where('tenant_id', $tenant->id)
                    ->whereKey((int) $entry['product_id'])
                    ->firstOrFail();

                $qty = (float) $entry['quantity'];
                $unitPrice = (float) ($product->selling_price ?? $product->price ?? 0);
                $costPrice = (float) ($product->purchase_price ?? $product->cost_price ?? 0);
                $lineTotal = round($qty * $unitPrice, 2);

                $subtotal += $lineTotal;
                $totalCost += round($qty * $costPrice, 2);

                $resolvedItems[] = [
                    'product' => $product,
                    'qty' => $qty,
                    'unit_price' => $unitPrice,
                    'cost_price' => $costPrice,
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
                'status' => 'completed',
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

            foreach ($resolvedItems as $row) {
                $p = $row['product'];
                SalesInvoiceItem::create([
                    'tenant_id' => $tenant->id,
                    'invoice_id' => $invoice->id,
                    'product_id' => $p->id,
                    'product_name' => $p->name,
                    'sku' => $p->sku ?: ('PRD-' . str_pad((string) $p->id, 4, '0', STR_PAD_LEFT)),
                    'barcode' => $p->barcode,
                    'unit_name' => $p->unit ?? 'قطعة',
                    'quantity' => $row['qty'],
                    'unit_price' => $row['unit_price'],
                    'cost_price' => $row['cost_price'],
                    'total_price' => $row['line_total'],
                    'profit_amount' => round($row['line_total'] - ($row['qty'] * $row['cost_price']), 2),
                ]);

                $p->decrement('stock_quantity', $row['qty']);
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
        if (app()->bound('current_tenant') && app('current_tenant') instanceof Tenant) {
            return app('current_tenant');
        }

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

        return null;
    }
}
