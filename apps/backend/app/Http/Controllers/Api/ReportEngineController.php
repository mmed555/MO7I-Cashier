<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AttendanceLog;
use App\Models\CashierShift;
use App\Models\Coupon;
use App\Models\Customer;
use App\Models\DeliveryAgent;
use App\Models\DeliveryOrder;
use App\Models\Employee;
use App\Models\EmployeeAdvance;
use App\Models\Expense;
use App\Models\LoyaltyPoint;
use App\Models\PayrollRecord;
use App\Models\PriceQuotation;
use App\Models\Product;
use App\Models\Promotion;
use App\Models\PurchaseInvoice;
use App\Models\Safe;
use App\Models\SafeTransaction;
use App\Models\SalesInvoice;
use App\Models\SalesInvoiceItem;
use App\Models\SalesReturnsInvoice;
use App\Models\Supplier;
use App\Models\SupplierPayment;
use App\Models\Warehouse;
use App\Models\WarehouseInventory;
use App\Support\CurrencyHelper;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ReportEngineController extends Controller
{
    // ==========================================
    // 0. MERCHANT DASHBOARD SUMMARY (TODAY)
    // ==========================================
    public function dashboardSummary(): JsonResponse
    {
        $today = Carbon::today()->toDateString();

        $todayInvoicesQuery = SalesInvoice::query()
            ->whereDate('created_at', $today)
            ->whereNotIn('status', ['voided']);

        $todaySalesTotal = round((float) (clone $todayInvoicesQuery)->sum('total_net'), 2);
        $todayInvoicesCount = (int) (clone $todayInvoicesQuery)->count();

        $treasuryBalance = round((float) Safe::query()->sum('current_balance'), 2);

        $products = Product::query()->get();
        $lowStockItems = [];
        foreach ($products as $product) {
            $stock = (float) ($product->stock_quantity ?? 0);
            $minLevel = (float) ($product->min_stock_level ?? $product->min_stock_alert ?? 5);
            $isLow = $stock > 0 && $stock <= $minLevel;
            $isOut = $stock <= 0;
            if (! $isLow && ! $isOut) {
                continue;
            }
            $lowStockItems[] = [
                'id' => $product->id,
                'name' => $product->name,
                'stock_quantity' => $stock,
                'min_stock_level' => $minLevel,
                '_sort_key' => $stock,
            ];
        }

        usort($lowStockItems, fn ($a, $b) => $a['_sort_key'] <=> $b['_sort_key']);
        $lowStockCount = count($lowStockItems);
        $lowStockItems = array_map(function ($item) {
            unset($item['_sort_key']);

            return $item;
        }, array_slice($lowStockItems, 0, 10));

        $recentInvoices = SalesInvoice::query()
            ->with('cashier:id,name')
            ->whereNotIn('status', ['voided'])
            ->orderByDesc('created_at')
            ->limit(10)
            ->get()
            ->map(function (SalesInvoice $invoice) {
                $row = [
                    'id' => $invoice->id,
                    'invoice_number' => $invoice->invoice_no,
                    'total_amount' => round((float) $invoice->total_net, 2),
                    'created_at' => $invoice->created_at?->toIso8601String(),
                ];
                if ($invoice->cashier?->name) {
                    $row['cashier_name'] = $invoice->cashier->name;
                }

                return $row;
            })
            ->values();

        return response()->json([
            'status' => 'success',
            'data' => [
                'today_sales_total' => $todaySalesTotal,
                'today_invoices_count' => $todayInvoicesCount,
                'treasury_balance' => $treasuryBalance,
                'low_stock_count' => $lowStockCount,
                'recent_invoices' => $recentInvoices,
                'low_stock_items' => $lowStockItems,
            ],
        ]);
    }

    // ==========================================
    // 1. SALES REPORT SUITE
    // ==========================================
    public function sales(Request $request): JsonResponse
    {
        $fromDate = $request->query('from_date', Carbon::now()->startOfMonth()->toDateString());
        $toDate = $request->query('to_date', Carbon::now()->toDateString());
        $from = Carbon::parse($fromDate)->startOfDay();
        $to = Carbon::parse($toDate)->endOfDay();
        $cashierId = $request->query('cashier_id');
        $branchName = $request->query('branch_name');
        $paymentMethod = $request->query('payment_method');

        $query = SalesInvoice::query()
            ->whereBetween('created_at', [$from, $to])
            ->whereNotIn('status', ['voided']);

        if ($cashierId) {
            $query->where('cashier_id', $cashierId);
        }
        if ($branchName) {
            $query->where('branch_name', $branchName);
        }
        if ($paymentMethod) {
            $query->where('payment_method', $paymentMethod);
        }

        $totalCogs = round((float) (clone $query)->sum('total_cost'), 2);
        $invoiceCount = (int) (clone $query)->count();
        if ($invoiceCount > 0 && $totalCogs <= 0) {
            $fallbackIds = (clone $query)->pluck('id');
            $itemCogs = round((float) SalesInvoiceItem::whereIn('invoice_id', $fallbackIds)->selectRaw('SUM(quantity * cost_price) as c')->value('c'), 2);
            if ($itemCogs > 0) {
                $totalCogs = $itemCogs;
            }
        }

        // Sales returns inside the period (same filters, resolved through the original invoice)
        [$vatMode, $vatRate] = $this->vatContext();
        $returnImpacts = $this->returnImpacts($from, $to, $vatMode, $vatRate, [
            'cashier_id' => $cashierId,
            'branch_name' => $branchName,
            'payment_method' => $paymentMethod,
        ]);
        $returnedRefund = round((float) $returnImpacts->sum('refund'), 2);
        $returnedNetRevenue = round((float) $returnImpacts->sum('net_revenue'), 2);
        $returnedTax = round((float) $returnImpacts->sum('tax'), 2);
        $returnedCogs = round((float) $returnImpacts->sum('cogs'), 2);
        $returnedProfit = round((float) $returnImpacts->sum('profit'), 2);

        $summary = [
            'total_invoices_count' => $invoiceCount,
            'total_gross_sales' => round(max(0.0, (float) (clone $query)->sum('subtotal') - ($vatMode === 'inclusive' ? $returnedRefund : $returnedNetRevenue)), 2),
            'total_discounts' => round((float) (clone $query)->sum('discount_amount'), 2),
            'total_tax' => round(max(0.0, (float) (clone $query)->sum('tax_amount') - $returnedTax), 2),
            'total_delivery_fees' => round((float) (clone $query)->sum('delivery_fee'), 2),
            'total_net_sales' => round(max(0.0, (float) (clone $query)->sum('total_net') - $returnedRefund), 2),
            'total_cogs' => round(max(0.0, $totalCogs - $returnedCogs), 2),
            'total_gross_profit' => round((float) (clone $query)->sum('total_profit') - $returnedProfit, 2),
        ];

        $summary['gross_profit_margin_percent'] = $summary['total_net_sales'] > 0
            ? round(($summary['total_gross_profit'] / $summary['total_net_sales']) * 100, 2)
            : 0;

        $summary['average_invoice_value'] = $summary['total_invoices_count'] > 0
            ? round($summary['total_net_sales'] / $summary['total_invoices_count'], 2)
            : 0;

        $returnedByMethod = $returnImpacts
            ->groupBy(fn (array $r) => $r['payment_method'] ?: 'cash')
            ->map(fn ($rows) => (float) $rows->sum('refund'));
        $returnedByCashier = $returnImpacts
            ->groupBy(fn (array $r) => (int) ($r['cashier_id'] ?? 0))
            ->map(fn ($rows) => (float) $rows->sum('refund'));

        // Payment Methods Breakdown
        $paymentMethods = (clone $query)
            ->select('payment_method', DB::raw('count(*) as count'), DB::raw('sum(total_net) as total'))
            ->groupBy('payment_method')
            ->get()
            ->map(function ($row) use ($returnedByMethod) {
                $method = $row->payment_method ?? 'cash';
                return [
                    'method' => $method,
                    'count' => (int) $row->count,
                    'total' => round(max(0.0, (float) $row->total - (float) ($returnedByMethod->get($method) ?? 0.0)), 2),
                ];
            });

        // Cashier Performance
        $cashiers = (clone $query)
            ->select('cashier_id', DB::raw('count(*) as invoices_count'), DB::raw('sum(total_net) as total_sales'))
            ->with('cashier:id,name')
            ->groupBy('cashier_id')
            ->get()
            ->map(function ($row) use ($returnedByCashier) {
                return [
                    'cashier_id' => $row->cashier_id ?? 0,
                    'cashier_name' => $row->cashier?->name ?? 'كاشير عام',
                    'invoices_count' => (int) $row->invoices_count,
                    'total_sales' => round(max(0.0, (float) $row->total_sales - (float) ($returnedByCashier->get((int) ($row->cashier_id ?? 0)) ?? 0.0)), 2),
                ];
            });

        // Top Sold Products (aligned with summary Net-of-VAT total_profit basis)
        $invoiceIds = (clone $query)->pluck('id');
        $invoicesById = SalesInvoice::whereIn('id', $invoiceIds)
            ->with('items')
            ->get()
            ->keyBy('id');

        $productAggregates = [];
        foreach ($invoicesById as $inv) {
            $invItems = $inv->items;
            if ($invItems->isEmpty()) {
                continue;
            }

            $itemsTotalPrice = (float) $invItems->sum('total_price');
            $hasExplicitProfit = $inv->total_profit !== null
                && ((float) $inv->total_profit != 0.0 || (float) $inv->total_cost > 0.0);
            $invNetRevenue = $hasExplicitProfit
                ? ((float) $inv->total_profit + (float) $inv->total_cost)
                : $itemsTotalPrice;

            foreach ($invItems as $item) {
                $key = ($item->product_id ?? 0) . '|' . ($item->product_name ?? '') . '|' . ($item->sku ?? '');
                if (!isset($productAggregates[$key])) {
                    $productAggregates[$key] = [
                        'product_id' => $item->product_id ?? 0,
                        'product_name' => $item->product_name,
                        'sku' => $item->sku,
                        'quantity_sold' => 0.0,
                        'revenue' => 0.0,
                        'profit' => 0.0,
                    ];
                }

                $qty = (float) $item->quantity;
                $lineRev = (float) $item->total_price;
                if ($hasExplicitProfit && $itemsTotalPrice > 0) {
                    $allocatedNetRev = ($lineRev / $itemsTotalPrice) * $invNetRevenue;
                    $lineCost = $qty * (float) $item->cost_price;
                    $lineProfit = $allocatedNetRev - $lineCost;
                } else {
                    $lineProfit = (float) $item->profit_amount;
                }

                $productAggregates[$key]['quantity_sold'] += $qty;
                $productAggregates[$key]['revenue'] += $lineRev;
                $productAggregates[$key]['profit'] += $lineProfit;
            }
        }

        foreach ($returnImpacts as $impact) {
            foreach ($impact['products'] as $line) {
                $key = $line['key'];
                if (!isset($productAggregates[$key])) {
                    continue;
                }
                $productAggregates[$key]['quantity_sold'] -= $line['quantity'];
                $productAggregates[$key]['revenue'] -= $line['revenue'];
                $productAggregates[$key]['profit'] -= $line['profit'];
            }
        }

        $topProducts = collect(array_values($productAggregates))
            ->filter(fn (array $row) => round($row['quantity_sold'], 2) > 0 || round($row['revenue'], 2) > 0)
            ->sortByDesc('revenue')
            ->take(10)
            ->values()
            ->map(function (array $row) {
                return [
                    'product_id' => $row['product_id'],
                    'product_name' => $row['product_name'],
                    'sku' => $row['sku'],
                    'quantity_sold' => round($row['quantity_sold'], 2),
                    'revenue' => round($row['revenue'], 2),
                    'profit' => round($row['profit'], 2),
                ];
            });

        // Hourly Trend
        $hourlyRaw = (clone $query)
            ->select(DB::raw('EXTRACT(HOUR FROM created_at) as hour'), DB::raw('count(*) as count'), DB::raw('sum(total_net) as total'))
            ->groupBy(DB::raw('EXTRACT(HOUR FROM created_at)'))
            ->get()
            ->keyBy('hour');

        $returnedByHour = $returnImpacts
            ->groupBy(fn (array $r) => (int) $r['created_at']->format('G'))
            ->map(fn ($rows) => (float) $rows->sum('refund'));

        $hourlyTrend = [];
        for ($h = 0; $h < 24; $h++) {
            $row = $hourlyRaw->get($h);
            $hourTotal = $row ? (float) $row->total : 0.0;
            $hourTotal = max(0.0, $hourTotal - (float) ($returnedByHour->get($h) ?? 0.0));
            $hourlyTrend[] = [
                'hour' => $h,
                'hour_label' => sprintf('%02d:00', $h),
                'count' => $row ? (int) $row->count : 0,
                'total' => round($hourTotal, 2),
            ];
        }

        return response()->json([
            'success' => true,
            'data' => [
                'summary' => $summary,
                'payment_methods_breakdown' => $paymentMethods,
                'cashier_performance' => $cashiers,
                'hourly_trend' => $hourlyTrend,
                'top_products' => $topProducts,
            ],
        ]);
    }

    /**
     * @return array{0: string, 1: float} [vat_mode, vat_rate] for the current tenant.
     */
    private function vatContext(): array
    {
        $tenantId = app()->bound('current_tenant_id') ? app('current_tenant_id') : auth()->user()?->tenant_id;
        $tenant = $tenantId ? \App\Models\Tenant::find($tenantId) : null;
        $defaults = \App\Support\VatCalculator::defaultsForCurrency((string) ($tenant?->currency ?: 'SAR'));

        $vatMode = $tenant?->vat_mode ?: $defaults['vat_mode'];
        $vatRate = $tenant?->vat_rate !== null ? (float) $tenant->vat_rate : (float) $defaults['vat_rate'];

        return [$vatMode, $vatRate];
    }

    /**
     * What every non-voided sales return in [from, to] takes out of the books.
     *
     * Filters (cashier_id, branch_name, payment_method) are resolved through the original invoice so
     * a filtered report only nets the returns of the sales it shows.
     * COGS and profit are reversed only for items returned in "good" condition (they go back to stock),
     * mirroring SalesController::storeReturn.
     *
     * @param  array{cashier_id?: mixed, branch_name?: mixed, payment_method?: mixed}  $filters
     * @return \Illuminate\Support\Collection<int, array<string, mixed>>
     */
    private function returnImpacts(Carbon $from, Carbon $to, string $vatMode, float $vatRate, array $filters = [])
    {
        $returns = SalesReturnsInvoice::query()
            ->whereBetween('created_at', [$from, $to])
            ->where(function ($q) {
                $q->whereNull('status')->orWhere('status', '!=', 'voided');
            })
            ->with(['items', 'originalInvoice.items'])
            ->get();

        $impacts = collect();
        foreach ($returns as $ret) {
            $orig = $ret->originalInvoice;

            if (!empty($filters['branch_name']) && (!$orig || $orig->branch_name !== $filters['branch_name'])) {
                continue;
            }
            if (!empty($filters['payment_method']) && (!$orig || $orig->payment_method !== $filters['payment_method'])) {
                continue;
            }
            if (!empty($filters['cashier_id']) && (!$orig || (string) $orig->cashier_id !== (string) $filters['cashier_id'])) {
                continue;
            }

            $refund = (float) ($ret->net_refund ?? 0);
            $reverted = (float) ($ret->tax_reverted ?? 0);
            if ($reverted > 0) {
                $netRevenue = max(0.0, $refund - $reverted);
                $tax = $reverted;
            } elseif ($vatMode === 'inclusive' && $vatRate > 0) {
                $netRevenue = (float) \App\Support\VatCalculator::breakdown($refund, $vatRate, 'inclusive')['net'];
                $tax = max(0.0, $refund - $netRevenue);
            } else {
                $netRevenue = $refund;
                $tax = 0.0;
            }

            $cogs = 0.0;
            $products = [];
            $retItems = $ret->items;
            $refundBase = (float) $retItems->sum('refund_amount');
            if ($refundBase <= 0) {
                $refundBase = (float) $retItems->sum(fn ($i) => (float) $i->quantity * (float) ($i->unit_price ?? 0));
            }

            if ($orig && $retItems->isNotEmpty() && $orig->items->isNotEmpty()) {
                foreach ($retItems as $retItem) {
                    $origItem = $orig->items->firstWhere('product_id', $retItem->product_id);
                    if (!$origItem) {
                        continue;
                    }
                    $retQty = (float) $retItem->quantity;
                    $lineRefund = (float) ($retItem->refund_amount ?? 0);
                    if ($lineRefund <= 0 && $refundBase > 0) {
                        $lineRefund = $retQty * (float) ($retItem->unit_price ?? 0);
                    }
                    $share = $refundBase > 0 ? $lineRefund / $refundBase : 0.0;
                    $lineNetRevenue = $netRevenue * $share;
                    $lineCogs = ($retItem->condition ?? 'good') === 'good'
                        ? $retQty * (float) $origItem->cost_price
                        : 0.0;

                    $cogs += $lineCogs;
                    $products[] = [
                        'key' => ($origItem->product_id ?? 0) . '|' . ($origItem->product_name ?? '') . '|' . ($origItem->sku ?? ''),
                        'quantity' => $retQty,
                        'revenue' => $lineRefund,
                        'profit' => $lineNetRevenue - $lineCogs,
                    ];
                }
            } elseif ($orig && (float) $orig->total_net > 0) {
                $ratio = min(1.0, $refund / (float) $orig->total_net);
                $cogs = (float) $orig->total_cost * $ratio;
            }

            $impacts->push([
                'refund' => $refund,
                'net_revenue' => $netRevenue,
                'tax' => $tax,
                'cogs' => $cogs,
                'profit' => $netRevenue - $cogs,
                'created_at' => $ret->created_at,
                'payment_method' => $orig?->payment_method,
                'cashier_id' => $orig?->cashier_id ?? $ret->cashier_id,
                'products' => $products,
            ]);
        }

        return $impacts;
    }

    // ==========================================
    // 2. PURCHASES REPORT SUITE
    // ==========================================
    public function purchases(Request $request): JsonResponse
    {
        $fromDate = $request->query('from_date', Carbon::now()->startOfMonth()->toDateString());
        $toDate = $request->query('to_date', Carbon::now()->endOfDay()->toDateString());
        $supplierId = $request->query('supplier_id');
        $warehouseId = $request->query('warehouse_id');
        $paymentStatus = $request->query('payment_status');

        $query = PurchaseInvoice::query()
            ->whereDate('invoice_date', '>=', $fromDate)
            ->whereDate('invoice_date', '<=', $toDate);

        if ($supplierId) {
            $query->where('supplier_id', $supplierId);
        }
        if ($warehouseId) {
            $query->where('warehouse_id', $warehouseId);
        }
        if ($paymentStatus) {
            $query->where('payment_status', $paymentStatus);
        }

        $summary = [
            'total_purchase_invoices' => (int) (clone $query)->count(),
            'total_purchase_amount' => round((float) (clone $query)->sum('total_amount'), 2),
            'total_paid_amount' => round((float) (clone $query)->sum('paid_amount'), 2),
            'total_remaining_amount' => round((float) (clone $query)->sum('remaining_amount'), 2),
            'total_discount_amount' => round((float) (clone $query)->sum('discount_amount'), 2),
            'total_tax_amount' => round((float) (clone $query)->sum('tax_amount'), 2),
        ];

        $paymentStatusBreakdown = (clone $query)
            ->select('payment_status', DB::raw('count(*) as count'), DB::raw('sum(total_amount) as total'))
            ->groupBy('payment_status')
            ->get()
            ->map(function ($row) {
                return [
                    'status' => $row->payment_status,
                    'count' => (int) $row->count,
                    'total' => round((float) $row->total, 2),
                ];
            });

        $topSuppliers = (clone $query)
            ->select(
                'supplier_id',
                DB::raw('count(*) as invoices_count'),
                DB::raw('sum(total_amount) as total_amount'),
                DB::raw('sum(paid_amount) as total_paid'),
                DB::raw('sum(remaining_amount) as total_remaining')
            )
            ->with('supplier:id,name')
            ->groupBy('supplier_id')
            ->orderByDesc('total_amount')
            ->limit(10)
            ->get()
            ->map(function ($row) {
                return [
                    'supplier_id' => $row->supplier_id,
                    'supplier_name' => $row->supplier?->name ?? 'مورد عام',
                    'invoices_count' => (int) $row->invoices_count,
                    'total_amount' => round((float) $row->total_amount, 2),
                    'total_paid' => round((float) $row->total_paid, 2),
                    'total_remaining' => round((float) $row->total_remaining, 2),
                ];
            });

        $recentInvoices = (clone $query)
            ->with('supplier:id,name')
            ->orderByDesc('invoice_date')
            ->limit(10)
            ->get()
            ->map(function ($inv) {
                return [
                    'id' => $inv->id,
                    'invoice_number' => $inv->invoice_number,
                    'supplier_name' => $inv->supplier?->name ?? '-',
                    'invoice_date' => $inv->invoice_date->toDateString(),
                    'total_amount' => round((float) $inv->total_amount, 2),
                    'paid_amount' => round((float) $inv->paid_amount, 2),
                    'payment_status' => $inv->payment_status,
                ];
            });

        return response()->json([
            'success' => true,
            'data' => [
                'summary' => $summary,
                'payment_status_breakdown' => $paymentStatusBreakdown,
                'top_suppliers' => $topSuppliers,
                'recent_invoices' => $recentInvoices,
            ],
        ]);
    }

    // ==========================================
    // 3. INVENTORY & ABC VELOCITY REPORT
    // ==========================================
    public function inventory(Request $request): JsonResponse
    {
        $warehouseId = $request->query('warehouse_id');
        $categoryId = $request->query('category_id');

        $productsQuery = Product::query();
        if ($categoryId) {
            $productsQuery->where('category_id', $categoryId);
        }

        $products = $productsQuery->get();

        // Calculate sales volume and revenue per product (last 90 days)
        $cutoffDate = Carbon::now()->subDays(90)->startOfDay();
        $salesStats = SalesInvoiceItem::query()
            ->where('created_at', '>=', $cutoffDate)
            ->whereIn('invoice_id', SalesInvoice::query()->whereNotIn('status', ['voided'])->select('id'))
            ->select('product_id', DB::raw('sum(quantity) as units_sold'), DB::raw('sum(total_price) as revenue'))
            ->groupBy('product_id')
            ->get()
            ->keyBy('product_id');

        $totalRevenueAllProducts = $salesStats->sum('revenue');

        // Precompute product inventory value and revenue
        $items = [];
        foreach ($products as $p) {
            $stock = (float) ($p->stock_quantity ?? 0);
            $cost = (float) ($p->purchase_price ?? $p->cost_price ?? 0);
            $price = (float) ($p->selling_price ?? $p->price ?? 0);
            $minAlert = (float) ($p->min_stock_level ?? $p->min_stock_alert ?? 5);
            $stat = $salesStats->get($p->id);
            $unitsSold = $stat ? (float) $stat->units_sold : 0;
            $revenue = $stat ? (float) $stat->revenue : 0;

            $items[] = [
                'product_id' => $p->id,
                'product_name' => $p->name,
                'barcode' => $p->barcode,
                'sku' => $p->sku ?? $p->barcode,
                'category_name' => $p->category ?? $p->category_name ?? 'عام',
                'current_stock' => $stock,
                'min_stock_alert' => $minAlert,
                'cost_price' => $cost,
                'selling_price' => $price,
                'total_inventory_cost' => round($stock * $cost, 2),
                'total_inventory_retail' => round($stock * $price, 2),
                'units_sold' => $unitsSold,
                'revenue' => $revenue,
                'cumulative_revenue_percent' => 0,
                'abc_class' => 'C',
                'stock_status' => $stock <= 0 ? 'out_of_stock' : ($stock <= $minAlert ? 'low_stock' : 'in_stock'),
            ];
        }

        // Sort by revenue descending for Pareto / ABC classification
        usort($items, function ($a, $b) {
            return $b['revenue'] <=> $a['revenue'];
        });

        $runningRevenue = 0;
        $classACount = 0;
        $classBCount = 0;
        $classCCount = 0;

        foreach ($items as &$item) {
            $prevPct = $totalRevenueAllProducts > 0 ? (($runningRevenue) / $totalRevenueAllProducts) * 100 : 0;
            $runningRevenue += $item['revenue'];
            $pct = $totalRevenueAllProducts > 0 ? ($runningRevenue / $totalRevenueAllProducts) * 100 : 0;
            $item['cumulative_revenue_percent'] = round($pct, 2);

            if ($item['revenue'] > 0 && $prevPct < 80) {
                $item['abc_class'] = 'A';
                $classACount++;
            } elseif ($item['revenue'] > 0 && $prevPct < 95) {
                $item['abc_class'] = 'B';
                $classBCount++;
            } else {
                $item['abc_class'] = 'C';
                $classCCount++;
            }
        }
        unset($item);

        // Warehouses breakdown
        $warehouses = Warehouse::withCount('inventory')->get()->map(function ($wh) {
            $inv = WarehouseInventory::with('product')->where('warehouse_id', $wh->id)->get();
            $totalQty = $inv->sum('quantity');
            return [
                'warehouse_id' => $wh->id,
                'warehouse_name' => $wh->name_ar ?? $wh->name ?? 'مخزن',
                'products_count' => $wh->inventory_count,
                'total_quantity' => round((float) $totalQty, 2),
                'total_cost_value' => round((float) $inv->sum(function ($i) {
                    return $i->quantity * ($i->product?->purchase_price ?? $i->product?->cost_price ?? 0);
                }), 2),
            ];
        });

        $totalCostVal = array_sum(array_column($items, 'total_inventory_cost'));
        $totalRetailVal = array_sum(array_column($items, 'total_inventory_retail'));
        $lowStockCount = count(array_filter($items, fn($i) => $i['stock_status'] === 'low_stock'));
        $outOfStockCount = count(array_filter($items, fn($i) => $i['stock_status'] === 'out_of_stock'));

        return response()->json([
            'success' => true,
            'data' => [
                'summary' => [
                    'total_products_count' => count($items),
                    'total_inventory_cost_value' => round($totalCostVal, 2),
                    'total_inventory_retail_value' => round($totalRetailVal, 2),
                    'potential_profit_value' => round($totalRetailVal - $totalCostVal, 2),
                    'low_stock_count' => $lowStockCount,
                    'out_of_stock_count' => $outOfStockCount,
                    'class_a_count' => $classACount,
                    'class_b_count' => $classBCount,
                    'class_c_count' => $classCCount,
                ],
                'warehouse_breakdown' => $warehouses,
                'items' => array_slice($items, 0, 100),
            ],
        ]);
    }

    // ==========================================
    // 4. TREASURY REPORT SUITE
    // ==========================================
    public function treasury(Request $request): JsonResponse
    {
        $fromDate = $request->query('from_date', Carbon::now()->startOfMonth()->toDateString());
        $toDate = $request->query('to_date', Carbon::now()->toDateString());
        $from = Carbon::parse($fromDate)->startOfDay();
        $to = Carbon::parse($toDate)->endOfDay();
        $safeId = $request->query('safe_id');

        $safes = Safe::query()->get();
        $totalSafesBalance = round((float) $safes->sum('current_balance'), 2);

        $txQuery = SafeTransaction::query()
            ->whereBetween('created_at', [$from, $to]);

        if ($safeId) {
            $txQuery->where('safe_id', $safeId);
        }

        $totalInflows = round((float) (clone $txQuery)->where('type', 'debit')->sum('amount'), 2);
        $totalOutflows = round((float) (clone $txQuery)->where('type', 'credit')->sum('amount'), 2);

        $expensesQuery = Expense::query()
            ->whereBetween('created_at', [$from, $to]);

        $totalExpenses = round((float) (clone $expensesQuery)->sum('total_amount'), 2);

        $expensesByCategory = (clone $expensesQuery)
            ->select('category_id', DB::raw('sum(total_amount) as total_amount'), DB::raw('count(*) as count'))
            ->with('category:id,name_ar')
            ->groupBy('category_id')
            ->get()
            ->map(function ($row) {
                return [
                    'category_id' => $row->category_id,
                    'category_name' => $row->category?->name_ar ?? 'مصروفات تشغيلية عامة',
                    'total_amount' => round((float) $row->total_amount, 2),
                    'count' => (int) $row->count,
                ];
            });

        $shiftVariances = CashierShift::query()
            ->whereBetween('opened_at', [$from, $to])
            ->whereNotNull('cash_variance')
            ->where('cash_variance', '!=', 0)
            ->orderByDesc('opened_at')
            ->limit(10)
            ->get()
            ->map(function ($s) {
                return [
                    'shift_id' => $s->id,
                    'shift_number' => $s->shift_number,
                    'cashier_name' => $s->cashier_name,
                    'closing_balance' => round((float) $s->closing_balance, 2),
                    'actual_cash_counted' => round((float) $s->actual_cash_counted, 2),
                    'variance' => round((float) $s->cash_variance, 2),
                    'status' => $s->status,
                ];
            });

        return response()->json([
            'success' => true,
            'data' => [
                'summary' => [
                    'total_safes_balance' => $totalSafesBalance,
                    'total_inflows' => $totalInflows,
                    'total_outflows' => $totalOutflows,
                    'net_cash_flow' => round($totalInflows - $totalOutflows, 2),
                    'total_expenses' => $totalExpenses,
                    'active_safes_count' => $safes->where('status', 'active')->count(),
                ],
                'safes_list' => $safes->map(function ($s) {
                    return [
                        'id' => $s->id,
                        'code' => $s->code,
                        'name_ar' => $s->name_ar,
                        'type' => $s->type,
                        'current_balance' => round((float) $s->current_balance, 2),
                        'branch_name' => $s->branch_name,
                        'status' => $s->status,
                    ];
                }),
                'expenses_by_category' => $expensesByCategory,
                'cashier_shifts_variances' => $shiftVariances,
            ],
        ]);
    }

    // ==========================================
    // 5. CUSTOMERS REPORT SUITE
    // ==========================================
    public function customers(Request $request): JsonResponse
    {
        $customers = Customer::all();
        $totalReceivables = round((float) $customers->where('current_balance', '>', 0)->sum('current_balance'), 2);
        $totalLimits = round((float) $customers->sum('credit_limit'), 2);
        $totalLoyalty = (int) $customers->sum('loyalty_points');

        // Debt Aging Buckets
        $current0to30 = 0;
        $aging31to60 = 0;
        $aging61to90 = 0;
        $over90 = 0;

        foreach ($customers as $c) {
            $balance = (float) $c->current_balance;
            if ($balance <= 0) continue;

            $days = $c->updated_at ? Carbon::now()->diffInDays($c->updated_at) : 0;
            if ($days <= 30) {
                $current0to30 += $balance;
            } elseif ($days <= 60) {
                $aging31to60 += $balance;
            } elseif ($days <= 90) {
                $aging61to90 += $balance;
            } else {
                $over90 += $balance;
            }
        }

        $topDebtors = $customers->where('current_balance', '>', 0)
            ->sortByDesc('current_balance')
            ->take(10)
            ->values()
            ->map(function ($c) {
                return [
                    'id' => $c->id,
                    'name' => $c->name,
                    'phone' => $c->phone_1 ?? $c->phone_2 ?? '-',
                    'current_balance' => round((float) $c->current_balance, 2),
                    'credit_limit' => round((float) $c->credit_limit, 2),
                    'last_payment_date' => $c->updated_at?->toDateString(),
                ];
            });

        // Top Spenders based on sales invoices
        $topSpenders = SalesInvoice::query()
            ->whereNotNull('client_phone')
            ->select('client_name as name', 'client_phone as phone', DB::raw('count(*) as invoices_count'), DB::raw('sum(total_net) as total_spent'))
            ->groupBy('client_name', 'client_phone')
            ->orderByDesc('total_spent')
            ->limit(10)
            ->get()
            ->map(function ($row, $i) {
                return [
                    'id' => $i + 1,
                    'name' => $row->name,
                    'phone' => $row->phone ?? '-',
                    'invoices_count' => (int) $row->invoices_count,
                    'total_spent' => round((float) $row->total_spent, 2),
                    'loyalty_points' => (int) ($row->total_spent / 10),
                ];
            });

        return response()->json([
            'success' => true,
            'data' => [
                'summary' => [
                    'total_customers_count' => $customers->count(),
                    'active_customers_count' => $customers->where('is_active', true)->count(),
                    'total_receivables_balance' => $totalReceivables,
                    'total_credit_limits' => $totalLimits,
                    'total_loyalty_points_balance' => $totalLoyalty,
                ],
                'aging_analysis' => [
                    'current_0_30' => round($current0to30, 2),
                    'aging_31_60' => round($aging31to60, 2),
                    'aging_61_90' => round($aging61to90, 2),
                    'over_90' => round($over90, 2),
                ],
                'top_debtors' => $topDebtors,
                'top_spenders' => $topSpenders,
            ],
        ]);
    }

    // ==========================================
    // 6. SUPPLIERS REPORT SUITE
    // ==========================================
    public function suppliers(Request $request): JsonResponse
    {
        $suppliers = Supplier::all();
        $totalPayables = round((float) $suppliers->sum('current_balance'), 2);
        $totalPurchases = round((float) PurchaseInvoice::sum('total_amount'), 2);
        $totalPayments = round((float) SupplierPayment::sum('amount'), 2);

        $topPayables = $suppliers->sortByDesc('current_balance')
            ->take(10)
            ->values()
            ->map(function ($s) {
                return [
                    'id' => $s->id,
                    'code' => $s->code,
                    'name' => $s->name,
                    'phone' => $s->phone ?? '-',
                    'current_balance' => round((float) $s->current_balance, 2),
                    'total_purchases' => round((float) $s->purchaseInvoices()->sum('total_amount'), 2),
                ];
            });

        return response()->json([
            'success' => true,
            'data' => [
                'summary' => [
                    'total_suppliers_count' => $suppliers->count(),
                    'active_suppliers_count' => $suppliers->where('status', 'active')->count(),
                    'total_payables_balance' => $totalPayables,
                    'total_purchases_recorded' => $totalPurchases,
                    'total_payments_made' => $totalPayments,
                ],
                'top_payables' => $topPayables,
            ],
        ]);
    }

    // ==========================================
    // 7. EMPLOYEES & HR REPORT SUITE
    // ==========================================
    public function employees(Request $request): JsonResponse
    {
        $employees = Employee::all();
        $totalEmployees = $employees->count();
        $activeEmployees = $employees->where('status', 'active')->count();

        $fromDate = $request->query('from_date', Carbon::now()->startOfMonth()->toDateString());
        $toDate = $request->query('to_date', Carbon::now()->endOfDay()->toDateString());

        $attendanceLogs = AttendanceLog::whereDate('attendance_date', '>=', $fromDate)
            ->whereDate('attendance_date', '<=', $toDate)
            ->get();

        $attendanceStats = [
            'present_count' => $attendanceLogs->where('status', 'present')->count(),
            'absent_count' => $attendanceLogs->where('status', 'absent')->count(),
            'late_count' => $attendanceLogs->where('status', 'late')->count(),
            'excused_count' => $attendanceLogs->where('status', 'excused')->count(),
        ];

        $totalLateMinutes = (int) $attendanceLogs->sum('late_minutes');
        $advancesBalance = round((float) EmployeeAdvance::where('status', 'approved')->sum('remaining_amount'), 2);
        $payrollRecords = PayrollRecord::all();
        $totalNetPayroll = round((float) $payrollRecords->sum('net_salary'), 2);

        $payrollBreakdown = $employees->take(10)->map(function ($emp) {
            $base = (float) $emp->base_salary;
            $allowances = 0;
            $deductions = 0;
            return [
                'employee_id' => $emp->id,
                'employee_name' => $emp->full_name,
                'job_title' => $emp->job_title ?? 'موظف',
                'department' => $emp->department ?? 'العمليات',
                'base_salary' => round($base, 2),
                'total_allowances' => round($allowances, 2),
                'total_deductions' => round($deductions, 2),
                'net_salary' => round($base + $allowances - $deductions, 2),
            ];
        });

        return response()->json([
            'success' => true,
            'data' => [
                'summary' => [
                    'total_employees' => $totalEmployees,
                    'active_employees' => $activeEmployees,
                    'total_attendance_days' => $attendanceLogs->count(),
                    'total_late_minutes' => $totalLateMinutes,
                    'total_advances_balance' => $advancesBalance,
                    'total_net_payroll' => $totalNetPayroll,
                ],
                'attendance_stats' => $attendanceStats,
                'payroll_breakdown' => $payrollBreakdown,
            ],
        ]);
    }

    // ==========================================
    // 8. COURIERS & LOGISTICS REPORT SUITE
    // ==========================================
    public function couriers(Request $request): JsonResponse
    {
        $fromDate = $request->query('from_date', Carbon::now()->startOfMonth()->toDateString());
        $toDate = $request->query('to_date', Carbon::now()->toDateString());
        $from = Carbon::parse($fromDate)->startOfDay();
        $to = Carbon::parse($toDate)->endOfDay();

        $ordersQuery = DeliveryOrder::query()
            ->whereBetween('created_at', [$from, $to]);

        $totalOrders = (int) (clone $ordersQuery)->count();
        $totalCod = round((float) (clone $ordersQuery)->where('status', 'delivered')->sum('cash_to_collect'), 2);
        $totalFees = round((float) (clone $ordersQuery)->where('status', 'delivered')->sum('delivery_fee'), 2);

        $statuses = (clone $ordersQuery)
            ->select('status', DB::raw('count(*) as count'))
            ->groupBy('status')
            ->get()
            ->map(function ($row) use ($totalOrders) {
                return [
                    'status' => $row->status,
                    'count' => (int) $row->count,
                    'percentage' => $totalOrders > 0 ? round(($row->count / $totalOrders) * 100, 1) : 0,
                ];
            });

        $deliveredOrders = (clone $ordersQuery)->where('status', 'delivered')->count();
        $successRate = $totalOrders > 0 ? round(($deliveredOrders / $totalOrders) * 100, 1) : 0;

        $agents = DeliveryAgent::all()->map(function ($agent) use ($from, $to) {
            $assigned = $agent->orders()->whereBetween('created_at', [$from, $to])->count();
            $delivered = $agent->orders()->whereBetween('created_at', [$from, $to])->where('status', 'delivered')->count();
            $returned = $agent->orders()->whereBetween('created_at', [$from, $to])->where('status', 'returned')->count();
            $cash = $agent->orders()->whereBetween('created_at', [$from, $to])->where('status', 'delivered')->sum('cash_to_collect');

            return [
                'agent_id' => $agent->id,
                'name' => $agent->name,
                'phone' => $agent->phone ?? '-',
                'orders_assigned' => $assigned,
                'orders_delivered' => $delivered,
                'orders_returned' => $returned,
                'success_rate' => $assigned > 0 ? round(($delivered / $assigned) * 100, 1) : 0,
                'total_cash_collected' => round((float) $cash, 2),
                'pending_settlement_balance' => round((float) ($agent->current_safe_balance ?? 0), 2),
            ];
        });

        $pendingSettlement = round((float) DeliveryAgent::sum('current_safe_balance'), 2);

        return response()->json([
            'success' => true,
            'data' => [
                'summary' => [
                    'total_delivery_orders' => $totalOrders,
                    'total_cod_collected' => $totalCod,
                    'total_delivery_fees' => $totalFees,
                    'pending_safe_settlement' => $pendingSettlement,
                    'delivery_success_rate' => $successRate,
                ],
                'status_breakdown' => $statuses,
                'couriers_performance' => $agents,
            ],
        ]);
    }

    // ==========================================
    // 9. PROMOTIONS & LOYALTY REPORT SUITE
    // ==========================================
    public function promotions(Request $request): JsonResponse
    {
        $activePromos = Promotion::where('is_active', true)->count();
        $activeCoupons = Coupon::where('is_active', true)->count();
        $totalCouponsUsed = (int) Coupon::sum('used_count');
        $totalDiscounts = round((float) SalesInvoice::sum('discount_amount'), 2);

        $loyaltyPointsEarned = (int) LoyaltyPoint::where('type', 'earned')->sum('points');
        $loyaltyPointsRedeemed = (int) LoyaltyPoint::where('type', 'redeemed')->sum('points');

        $quotationsTotal = PriceQuotation::count();
        $quotationsConverted = PriceQuotation::where('status', 'converted')->count();
        $quotationsConversionRate = $quotationsTotal > 0 ? round(($quotationsConverted / $quotationsTotal) * 100, 1) : 0;

        $topPromotions = Promotion::take(5)->get()->map(function ($p) {
            return [
                'id' => $p->id,
                'name_ar' => $p->name ?? $p->name_ar,
                'type' => $p->type,
                'times_applied' => (int) ($p->usage_count ?? 0),
                'total_discount_amount' => round((float) ($p->discount_value ?? 0), 2),
            ];
        });

        $topCoupons = Coupon::take(5)->get()->map(function ($c) {
            return [
                'id' => $c->id,
                'code' => $c->code,
                'discount_type' => $c->discount_type,
                'discount_value' => round((float) $c->discount_value, 2),
                'usage_count' => (int) $c->used_count,
                'total_savings' => round((float) ($c->used_count * $c->discount_value), 2),
            ];
        });

        return response()->json([
            'success' => true,
            'data' => [
                'summary' => [
                    'active_promotions_count' => $activePromos,
                    'active_coupons_count' => $activeCoupons,
                    'total_coupons_redeemed' => $totalCouponsUsed,
                    'total_discounts_granted' => $totalDiscounts,
                    'loyalty_points_earned' => $loyaltyPointsEarned,
                    'loyalty_points_redeemed' => $loyaltyPointsRedeemed,
                    'quotations_total_count' => $quotationsTotal,
                    'quotations_converted_count' => $quotationsConverted,
                    'quotations_conversion_rate' => $quotationsConversionRate,
                ],
                'top_applied_promotions' => $topPromotions,
                'top_coupons' => $topCoupons,
            ],
        ]);
    }

    // ==========================================
    // 10. PROFIT & LOSS (P&L) STATEMENT & FAST ENGINE
    // ==========================================
    public function pnl(Request $request): JsonResponse
    {
        $fromDate = $request->query('from_date', Carbon::now()->startOfMonth()->toDateString());
        $toDate = $request->query('to_date', Carbon::now()->toDateString());
        $from = Carbon::parse($fromDate)->startOfDay();
        $to = Carbon::parse($toDate)->endOfDay();
        $branchName = $request->query('branch_name');

        $salesQuery = SalesInvoice::query()
            ->whereBetween('created_at', [$from, $to])
            ->whereNotIn('status', ['voided']);

        if ($branchName) {
            $salesQuery->where('branch_name', $branchName);
        }

        $tenantId = app()->bound('current_tenant_id') ? app('current_tenant_id') : auth()->user()?->tenant_id;
        $tenant = $tenantId ? \App\Models\Tenant::find($tenantId) : null;
        $vatMode = $tenant?->vat_mode
            ?: \App\Support\VatCalculator::defaultsForCurrency((string) ($tenant?->currency ?: 'SAR'))['vat_mode'];

        $rawSubtotal = round((float) (clone $salesQuery)->sum('subtotal'), 2);
        $taxesCollected = round((float) (clone $salesQuery)->sum('tax_amount'), 2);
        $grossSales = $vatMode === 'inclusive'
            ? round(max(0, $rawSubtotal - $taxesCollected), 2)
            : $rawSubtotal;
        $deliveryRev = round((float) (clone $salesQuery)->sum('delivery_fee'), 2);

        $vatRate = $tenant?->vat_rate !== null
            ? (float) $tenant->vat_rate
            : \App\Support\VatCalculator::defaultsForCurrency((string) ($tenant?->currency ?: 'SAR'))['vat_rate'];

        $returnImpacts = $this->returnImpacts($from, $to, $vatMode, $vatRate, ['branch_name' => $branchName]);
        $returnsAmount = round((float) $returnImpacts->sum('net_revenue'), 2);
        $returnedCogs = round((float) $returnImpacts->sum('cogs'), 2);

        $netSales = round($grossSales - $returnsAmount, 2);
        $totalCogs = round((float) (clone $salesQuery)->sum('total_cost'), 2);
        $salesCount = (int) (clone $salesQuery)->count();
        if ($salesCount > 0 && $totalCogs <= 0) {
            $fallbackIds = (clone $salesQuery)->pluck('id');
            $itemCogs = round((float) SalesInvoiceItem::whereIn('invoice_id', $fallbackIds)->selectRaw('SUM(quantity * cost_price) as c')->value('c'), 2);
            if ($itemCogs > 0) {
                $totalCogs = $itemCogs;
            }
        }
        // Goods that came back into stock no longer cost anything.
        $totalCogs = round(max(0.0, $totalCogs - $returnedCogs), 2);
        $grossProfit = round($netSales - $totalCogs, 2);
        $grossMargin = $netSales > 0 ? round(($grossProfit / $netSales) * 100, 2) : 0;

        // Operating Expenses Breakdown (real categories, no invented split)
        $expenseRows = Expense::query()
            ->with('category:id,name_ar')
            ->whereBetween('created_at', [$from, $to])
            ->get(['id', 'category_id', 'total_amount']);

        $totalExpensesFromDb = round((float) $expenseRows->sum('total_amount'), 2);
        $expenseCategories = $expenseRows
            ->groupBy(fn ($e) => $e->category_id ?? 0)
            ->map(fn ($rows, $categoryId) => [
                'category_id' => (int) $categoryId,
                'name' => $rows->first()->category?->name_ar ?? 'غير مصنف',
                'amount' => round((float) $rows->sum('total_amount'), 2),
            ])
            ->sortByDesc('amount')
            ->values()
            ->all();

        $payrollQuery = PayrollRecord::query()
            ->whereBetween('created_at', [$from, $to]);
        $salariesExpenses = round((float) $payrollQuery->sum('net_salary'), 2);

        $courierCosts = round((float) DeliveryOrder::query()
            ->whereBetween('created_at', [$from, $to])
            ->where('status', 'delivered')
            ->sum('delivery_fee'), 2);

        $totalOperatingExpenses = round($totalExpensesFromDb + $salariesExpenses + $courierCosts, 2);
        $operatingIncomeEbit = round($grossProfit - $totalOperatingExpenses, 2);
        $operatingMargin = $netSales > 0 ? round(($operatingIncomeEbit / $netSales) * 100, 2) : 0;

        // Drawer count variance is reported for audit only; it is not P&L income or expense.
        $safeDiscrepancies = round((float) CashierShift::query()
            ->whereBetween('opened_at', [$from, $to])
            ->sum('cash_variance'), 2);

        $otherIncome = 0; // Digital services commission, etc.
        $netProfit = round($operatingIncomeEbit + $otherIncome, 2);
        $netMargin = $netSales > 0 ? round(($netProfit / $netSales) * 100, 2) : 0;

        // Monthly Trend (Last 6 months)
        $monthlyTrend = [];
        for ($i = 5; $i >= 0; $i--) {
            $mStart = Carbon::now()->subMonths($i)->startOfMonth();
            $mEnd = Carbon::now()->subMonths($i)->endOfMonth();

            $mSalesQuery = SalesInvoice::whereBetween('created_at', [$mStart, $mEnd])
                ->whereNotIn('status', ['voided']);
            if ($branchName) {
                $mSalesQuery->where('branch_name', $branchName);
            }

            $mRawSubtotal = (float) (clone $mSalesQuery)->sum('subtotal');
            $mTaxes = (float) (clone $mSalesQuery)->sum('tax_amount');
            $mGross = $vatMode === 'inclusive'
                ? max(0.0, $mRawSubtotal - $mTaxes)
                : $mRawSubtotal;
            $mImpacts = $this->returnImpacts($mStart, $mEnd, $vatMode, $vatRate, ['branch_name' => $branchName]);
            $mReturns = (float) $mImpacts->sum('net_revenue');
            $mRev = round($mGross - $mReturns, 2);

            $mCogs = max(0.0, (float) (clone $mSalesQuery)->sum('total_cost') - (float) $mImpacts->sum('cogs'));
            $mExp = (float) Expense::whereBetween('created_at', [$mStart, $mEnd])->sum('total_amount')
                + (float) PayrollRecord::query()->whereBetween('created_at', [$mStart, $mEnd])->sum('net_salary')
                + (float) DeliveryOrder::query()
                    ->whereBetween('created_at', [$mStart, $mEnd])
                    ->where('status', 'delivered')
                    ->sum('delivery_fee');
            $mNet = $mRev - $mCogs - $mExp;

            $monthlyTrend[] = [
                'month' => $mStart->translatedFormat('F Y'),
                'revenue' => round($mRev, 2),
                'cogs' => round($mCogs, 2),
                'expenses' => round($mExp, 2),
                'net_profit' => round($mNet, 2),
            ];
        }

        return response()->json([
            'success' => true,
            'data' => [
                'period' => [
                    'from_date' => $fromDate,
                    'to_date' => $toDate,
                    'branch_name' => $branchName ?? 'كافة الفروع',
                ],
                'revenues' => [
                    'gross_sales' => $grossSales,
                    'sales_returns' => $returnsAmount,
                    'net_sales' => $netSales,
                    'delivery_revenue' => $deliveryRev,
                    'other_operating_income' => $otherIncome,
                    'total_revenues' => round($netSales + $deliveryRev + $otherIncome, 2),
                ],
                'cogs' => [
                    'opening_inventory' => 0,
                    'net_purchases' => round((float) PurchaseInvoice::whereBetween('invoice_date', [$fromDate, $toDate])->sum('total_amount'), 2),
                    'closing_inventory' => 0,
                    'cogs_amount' => $totalCogs,
                ],
                'gross_profit' => [
                    'amount' => $grossProfit,
                    'margin_percent' => $grossMargin,
                ],
                'operating_expenses' => [
                    'expense_categories' => $expenseCategories,
                    'general_expenses_total' => $totalExpensesFromDb,
                    'salaries_and_payroll' => $salariesExpenses,
                    'courier_delivery_costs' => $courierCosts,
                    'depreciation_and_maintenance' => 0,
                    'total_operating_expenses' => $totalOperatingExpenses,
                ],
                'operating_income_ebit' => [
                    'amount' => $operatingIncomeEbit,
                    'margin_percent' => $operatingMargin,
                ],
                'taxes_and_adjustments' => [
                    'sales_tax_collected' => $taxesCollected,
                    'safe_discrepancies' => $safeDiscrepancies,
                ],
                'net_profit' => [
                    'amount' => $netProfit,
                    'margin_percent' => $netMargin,
                ],
                'monthly_trend' => $monthlyTrend,
            ],
        ]);
    }

    // ==========================================
    // 11. UNIVERSAL EXPORT (Excel / CSV)
    // ==========================================
    public function export(Request $request): StreamedResponse|JsonResponse
    {
        $rawSuite = $request->query('suite', 'sales');
        $suite = is_string($rawSuite) ? $rawSuite : 'sales';
        $filename = $this->sanitizeExportFilename($suite);

        $headers = [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
            'X-Content-Type-Options' => 'nosniff',
            'Pragma' => 'no-cache',
            'Cache-Control' => 'must-revalidate, post-check=0, pre-check=0',
            'Expires' => '0',
        ];

        $callback = function () use ($suite, $request) {
            $output = fopen('php://output', 'w');
            // Write UTF-8 BOM so Microsoft Excel renders Arabic correctly without corruption
            fprintf($output, chr(0xEF) . chr(0xBB) . chr(0xBF));

            switch ($suite) {
                case 'sales':
                    $this->writeCsvRow($output, ['رقم الفاتورة', 'النوع', 'الحالة', 'الكاشير', 'طريقة الدفع', 'الإجمالي', 'الخصم', 'الضريبة', 'الصافي', 'الربح', 'التاريخ']);
                    $invoices = SalesInvoice::with('cashier:id,name')->orderByDesc('id')->limit(500)->get();
                    foreach ($invoices as $inv) {
                        $this->writeCsvRow($output, [
                            $inv->invoice_no,
                            $inv->invoice_type,
                            $inv->status,
                            $inv->cashier?->name ?? 'عام',
                            $inv->payment_method,
                            $inv->subtotal,
                            $inv->discount_amount,
                            $inv->tax_amount,
                            $inv->total_net,
                            $inv->total_profit,
                            $inv->created_at?->toDateTimeString(),
                        ]);
                    }
                    break;

                case 'inventory':
                    $this->writeCsvRow($output, ['كود الصنف', 'اسم الصنف', 'الباركود', 'المخزون الحالي', 'الحد الأدنى', 'سعر التكلفة', 'سعر البيع', 'قيمة التكلفة', 'قيمة البيع', 'تصنيف ABC']);
                    $products = Product::all();
                    foreach ($products as $p) {
                        $stock = (float) ($p->stock_quantity ?? 0);
                        $cost = (float) ($p->purchase_price ?? $p->cost_price ?? 0);
                        $price = (float) ($p->selling_price ?? $p->price ?? 0);
                        $minAlert = (float) ($p->min_stock_level ?? $p->min_stock_alert ?? 5);
                        $this->writeCsvRow($output, [
                            $p->sku ?? $p->barcode ?? '-',
                            $p->name,
                            $p->barcode ?? '-',
                            $stock,
                            $minAlert,
                            $cost,
                            $price,
                            $stock * $cost,
                            $stock * $price,
                            $stock > 50 ? 'A' : ($stock > 10 ? 'B' : 'C'),
                        ]);
                    }
                    break;

                case 'purchases':
                    $this->writeCsvRow($output, ['رقم الفاتورة', 'المورد', 'تاريخ الفاتورة', 'الإجمالي', 'المدفوع', 'المتبقي', 'حالة الدفع']);
                    $purchases = PurchaseInvoice::with('supplier:id,name')->orderByDesc('id')->limit(500)->get();
                    foreach ($purchases as $p) {
                        $this->writeCsvRow($output, [
                            $p->invoice_number,
                            $p->supplier?->name ?? '-',
                            $p->invoice_date?->toDateString(),
                            $p->total_amount,
                            $p->paid_amount,
                            $p->remaining_amount,
                            $p->payment_status,
                        ]);
                    }
                    break;

                case 'customers':
                    $this->writeCsvRow($output, ['العميل', 'الهاتف 1', 'الهاتف 2', 'الرصيد الحالي', 'الحد الائتماني', 'نقاط الولاء', 'الحالة']);
                    $customers = Customer::all();
                    foreach ($customers as $c) {
                        $this->writeCsvRow($output, [
                            $c->name,
                            $c->phone_1 ?? '-',
                            $c->phone_2 ?? '-',
                            $c->current_balance,
                            $c->credit_limit,
                            $c->loyalty_points,
                            $c->is_active ? 'نشط' : 'معطل',
                        ]);
                    }
                    break;

                case 'pnl':
                    $sym = CurrencyHelper::symbol();
                    $this->writeCsvRow($output, ['البند المالي', "المبلغ ({$sym})"]);
                    $pnlResponse = $this->pnl($request)->getData(true)['data'];
                    $this->writeCsvRow($output, ['إجمالي المبيعات (Gross Sales)', $pnlResponse['revenues']['gross_sales']]);
                    $this->writeCsvRow($output, ['مردودات المبيعات (Returns)', $pnlResponse['revenues']['sales_returns']]);
                    $this->writeCsvRow($output, ['صافي المبيعات (Net Sales)', $pnlResponse['revenues']['net_sales']]);
                    $this->writeCsvRow($output, ['تكلفة البضاعة المباعة (COGS)', $pnlResponse['cogs']['cogs_amount']]);
                    $this->writeCsvRow($output, ['مجمل الربح (Gross Profit)', $pnlResponse['gross_profit']['amount']]);
                    $this->writeCsvRow($output, ['المصروفات الإدارية والتشغيلية', $pnlResponse['operating_expenses']['administrative_expenses']]);
                    $this->writeCsvRow($output, ['مصروفات الرواتب والأجور', $pnlResponse['operating_expenses']['salaries_and_payroll']]);
                    $this->writeCsvRow($output, ['إجمالي المصروفات التشغيلية', $pnlResponse['operating_expenses']['total_operating_expenses']]);
                    $this->writeCsvRow($output, ['صافي أرباح الفترة (Net Profit)', $pnlResponse['net_profit']['amount']]);
                    break;

                default:
                    $this->writeCsvRow($output, ['تقرير عام', 'تاريخ الإنشاء', date('Y-m-d H:i:s')]);
                    break;
            }

            fclose($output);
        };

        return response()->stream($callback, 200, $headers);
    }

    /**
     * Sanitize Content-Disposition CSV export filename strictly to [A-Za-z0-9._-].
     */
    private function sanitizeExportFilename(string $rawSuite): string
    {
        $safeSuite = preg_replace('/[^A-Za-z0-9._-]/', '_', $rawSuite) ?? 'report';
        $safeSuite = preg_replace('/\.{2,}/', '_', $safeSuite) ?? 'report';
        $safeSuite = trim($safeSuite, '._-');
        if ($safeSuite === '') {
            $safeSuite = 'report';
        }
        $safeSuite = substr($safeSuite, 0, 64);

        $filename = "report_{$safeSuite}_" . date('Y_m_d_His') . '.csv';

        return preg_replace('/[^A-Za-z0-9._-]/', '_', $filename) ?? 'report.csv';
    }

    /**
     * Write a CSV row after neutralizing spreadsheet formula-injection prefixes (CWE-1236).
     *
     * @param  resource  $output
     * @param  array<int, mixed>  $row
     */
    private function writeCsvRow($output, array $row): void
    {
        $safeRow = array_map(fn (mixed $cell): mixed => $this->neutralizeCsvCell($cell), $row);
        fputcsv($output, $safeRow, ',', '"', '\\');
    }

    /**
     * Prefix string values that start with CSV formula triggers (=, +, -, @, \t, \r)
     * or leading whitespace followed by (=, +, -, @) with a single quote.
     * Genuine negative numbers (e.g. "-42.50") and native numeric types are preserved.
     */
    private function neutralizeCsvCell(mixed $value): mixed
    {
        if ($value === null || is_int($value) || is_float($value) || is_bool($value)) {
            return $value;
        }

        $str = (string) $value;
        if ($str === '') {
            return $str;
        }

        // Preserve genuine negative decimal/integer strings (e.g. "-100", "-42.50").
        if (preg_match('/^-\d+(?:\.\d+)?$/', $str) === 1) {
            return $str;
        }

        $first = $str[0];
        if (in_array($first, ['=', '+', '-', '@', "\t", "\r"], true)) {
            return "'" . $str;
        }

        // Also neutralize cells starting with whitespace followed by a formula trigger.
        $trimmedLeft = ltrim($str, " \t\r\n");
        if ($trimmedLeft !== '' && $trimmedLeft !== $str) {
            if (in_array($trimmedLeft[0], ['=', '+', '-', '@'], true)) {
                return "'" . $str;
            }
        }

        return $str;
    }
}
