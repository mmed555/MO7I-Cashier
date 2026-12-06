<?php

namespace App\Http\Controllers;

use App\Models\StockTransaction;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use App\Services\QuotaGuardService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ProductController extends Controller
{
    public function __construct(
        private readonly QuotaGuardService $quotaGuard,
    ) {
    }

    public function index(Request $request)
    {
        $tenantId = app()->bound('current_tenant_id')
            ? app('current_tenant_id')
            : config('tenant.current_id');

        if (!$tenantId && $request->user()?->tenant_id) {
            $tenantId = (int) $request->user()->tenant_id;
        }

        if (!$tenantId) {
            return response()->json([
                'status' => 'success',
                'data' => [
                    'data' => [],
                    'total' => 0,
                ],
            ]);
        }

        $query = \App\Models\Product::query();
        
        if ($request->has('category') && $request->category !== 'الكل') {
            $query->where('category', $request->category);
        }
        
        if ($request->has('search') && !empty($request->search)) {
            $s = $request->search;
            $query->where(function($q) use ($s) {
                $q->where('name', 'ilike', "%{$s}%")
                  ->orWhere('barcode', 'like', "%{$s}%");
            });
        }
        
        $products = $query->orderBy('id', 'asc')->get()->map(function (\App\Models\Product $product) {
            $salePrice = $product->selling_price ?? $product->price ?? 0;

            return array_merge($product->toArray(), [
                'sale_price' => (float) $salePrice,
                'price' => (float) ($product->price ?? $salePrice),
                'selling_price' => (float) ($product->selling_price ?? $salePrice),
            ]);
        });
        
        return response()->json([
            'status' => 'success',
            'data' => [
                'data' => $products,
                'total' => $products->count()
            ]
        ]);
    }

    public function store(Request $request)
    {
        $tenantId = app()->bound('current_tenant_id')
            ? (int) app('current_tenant_id')
            : ($request->user()?->tenant_id ? (int) $request->user()->tenant_id : null);

        if (!$tenantId) {
            return response()->json([
                'message' => 'Tenant context is required to create products.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'price' => ['nullable', 'numeric', 'min:0'],
            'selling_price' => ['nullable', 'numeric', 'min:0'],
            'purchase_price' => ['nullable', 'numeric', 'min:0'],
            'barcode' => ['nullable', 'string', 'max:100'],
            'category' => ['nullable', 'string', 'max:100'],
            'description' => ['nullable', 'string'],
            'stock_quantity' => ['nullable', 'numeric'],
            'min_stock_level' => ['nullable', 'numeric', 'min:0'],
            'unit' => ['nullable', 'string', 'max:50'],
            'is_taxable' => ['nullable', 'boolean'],
        ]);

        $this->quotaGuard->ensureWithinLimit($tenantId, 'products');

        $product = DB::transaction(function () use ($validated, $tenantId, $request) {
            $product = \App\Models\Product::create(array_merge($validated, [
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
            'data' => $product,
        ], 201);
    }
}
