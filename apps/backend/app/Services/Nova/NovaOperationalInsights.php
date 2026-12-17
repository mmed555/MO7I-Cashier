<?php

declare(strict_types=1);

namespace App\Services\Nova;

use App\Models\CashierShift;
use App\Models\Customer;
use App\Models\DeliveryOrder;
use App\Models\Product;
use App\Models\Safe;
use App\Models\SalesInvoice;
use App\Models\SalesInvoiceItem;
use App\Models\SalesReturnsInvoice;
use App\Support\CurrencyHelper;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

final class NovaOperationalInsights
{
    /**
     * @return array<string, mixed>
     */
    public function salesSummary(int $tenantId): array
    {
        $today = Carbon::today();
        $sym = CurrencyHelper::symbol($tenantId);

        $invoices = SalesInvoice::where('tenant_id', $tenantId)
            ->whereDate('created_at', $today)
            ->whereNotIn('status', ['voided'])
            ->with('items')
            ->get();
        $returns = SalesReturnsInvoice::where('tenant_id', $tenantId)
            ->whereDate('created_at', $today)
            ->where(function ($q): void {
                $q->whereNull('status')->orWhere('status', '!=', 'voided');
            })
            ->with(['items', 'originalInvoice.items'])
            ->get();

        $totalGross = (float) $invoices->sum('total_net');
        $totalReturns = (float) $returns->sum('net_refund');
        $netSales = max(0, $totalGross - $totalReturns);
        $orderCount = $invoices->count();
        $refundedCollected = (float) $returns
            ->filter(fn ($ret) => in_array((string) $ret->refund_method, ['cash', 'card'], true))
            ->sum('net_refund');
        $paidAmount = max(0.0, (float) $invoices->sum('paid_amount') - $refundedCollected);

        $grossProfit = 0.0;
        foreach ($invoices as $inv) {
            $hasExplicitProfit = $inv->total_profit !== null
                && ((float) $inv->total_profit != 0.0 || (float) $inv->total_cost > 0.0);
            $grossProfit += $hasExplicitProfit
                ? (float) $inv->total_profit
                : (float) $inv->items->sum('profit_amount');
        }

        $returnedProfit = 0.0;
        foreach ($returns as $ret) {
            $origInv = $ret->originalInvoice;
            if ($origInv && (float) $origInv->total_net > 0) {
                $origHasExplicitProfit = $origInv->total_profit !== null
                    && ((float) $origInv->total_profit != 0.0 || (float) $origInv->total_cost > 0.0);
                $origProfit = $origHasExplicitProfit
                    ? (float) $origInv->total_profit
                    : (float) $origInv->items->sum('profit_amount');

                if ($ret->items->isNotEmpty() && $origInv->items->isNotEmpty()) {
                    $origItemsTotal = (float) $origInv->items->sum('total_price');
                    $origNetRevenue = $origHasExplicitProfit
                        ? ($origProfit + (float) $origInv->total_cost)
                        : $origItemsTotal;

                    foreach ($ret->items as $retItem) {
                        $origItem = $origInv->items->firstWhere('product_id', $retItem->product_id);
                        if ($origItem && (float) $origItem->quantity > 0) {
                            $origQty = (float) $origItem->quantity;
                            $retQty = min((float) $retItem->quantity, $origQty);
                            if ($origHasExplicitProfit && $origItemsTotal > 0) {
                                $itemNetRev = ((float) $origItem->total_price / $origItemsTotal) * $origNetRevenue;
                                $itemProfit = $itemNetRev - ($origQty * (float) $origItem->cost_price);
                            } else {
                                $itemProfit = (float) $origItem->profit_amount;
                            }
                            $returnedProfit += ($retQty / $origQty) * $itemProfit;
                        }
                    }
                } else {
                    $ratio = min(1.0, (float) $ret->net_refund / (float) $origInv->total_net);
                    $returnedProfit += $origProfit * $ratio;
                }
            }
        }

        $itemsProfit = round(max(0.0, $grossProfit - $returnedProfit), 2);

        return [
            'date' => $today->format('Y-m-d'),
            'currency_symbol' => $sym,
            'order_count' => $orderCount,
            'total_gross' => round($totalGross, 2),
            'total_returns' => round($totalReturns, 2),
            'net_sales' => round($netSales, 2),
            'paid_amount' => round($paidAmount, 2),
            'estimated_profit' => $itemsProfit,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function topProducts(int $tenantId, int $limit = 5): array
    {
        $sym = CurrencyHelper::symbol($tenantId);

        $rows = SalesInvoiceItem::where('tenant_id', $tenantId)
            ->select(
                'product_id',
                'product_name',
                DB::raw('SUM(quantity) as total_qty'),
                DB::raw('SUM(total_price) as total_revenue'),
                DB::raw('SUM(profit_amount) as total_profit'),
            )
            ->groupBy('product_id', 'product_name')
            ->orderByDesc('total_qty')
            ->limit($limit)
            ->get()
            ->map(fn ($p) => [
                'product_id' => $p->product_id,
                'product_name' => $p->product_name,
                'total_qty' => (float) $p->total_qty,
                'total_revenue' => round((float) $p->total_revenue, 2),
                'total_profit' => round((float) $p->total_profit, 2),
            ])
            ->values()
            ->all();

        return [
            'currency_symbol' => $sym,
            'products' => $rows,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function treasuryBalance(int $tenantId): array
    {
        $sym = CurrencyHelper::symbol($tenantId);
        $safes = Safe::where('tenant_id', $tenantId)->get();
        $totalCash = 0.0;
        $lines = [];

        foreach ($safes as $safe) {
            $bal = (float) ($safe->current_balance ?? 0);
            $totalCash += $bal;
            $safeSym = CurrencyHelper::symbol($safe->currency_code ?: $tenantId);
            $lines[] = [
                'name' => $safe->name_ar,
                'branch' => $safe->branch_name ?? 'الرئيسي',
                'balance' => round($bal, 2),
                'currency_symbol' => $safeSym,
            ];
        }

        return [
            'currency_symbol' => $sym,
            'safes' => $lines,
            'total_cash' => round($totalCash, 2),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function lowStock(int $tenantId, int $limit = 6): array
    {
        $products = Product::where('tenant_id', $tenantId)
            ->where(function ($q): void {
                $q->whereColumn('stock_quantity', '<=', 'min_stock_level')
                    ->orWhere('stock_quantity', '<=', 5);
            })
            ->orderBy('stock_quantity', 'asc')
            ->limit($limit)
            ->get()
            ->map(fn ($p) => [
                'product_id' => $p->id,
                'name' => $p->name ?? $p->name_ar,
                'stock_quantity' => (float) ($p->stock_quantity ?? 0),
                'min_stock_level' => (float) ($p->min_stock_level ?? 5),
                'critical' => (float) ($p->stock_quantity ?? 0) <= 0,
            ])
            ->values()
            ->all();

        return ['low_stock_products' => $products];
    }

    /**
     * @return array<string, mixed>
     */
    public function deadStock(int $tenantId, int $limit = 5): array
    {
        $sym = CurrencyHelper::symbol($tenantId);
        $activeProductIds = SalesInvoiceItem::where('tenant_id', $tenantId)
            ->where('created_at', '>=', Carbon::now()->subDays(30))
            ->pluck('product_id')
            ->unique();

        $deadProducts = Product::where('tenant_id', $tenantId)
            ->where('stock_quantity', '>', 0)
            ->whereNotIn('id', $activeProductIds)
            ->orderByDesc('stock_quantity')
            ->limit($limit)
            ->get();

        $lines = [];
        $tiedCapital = 0.0;
        foreach ($deadProducts as $p) {
            $cost = (float) ($p->purchase_price ?? ($p->price * 0.75));
            $val = (float) $p->stock_quantity * $cost;
            $tiedCapital += $val;
            $lines[] = [
                'product_id' => $p->id,
                'name' => $p->name ?? $p->name_ar,
                'stock_quantity' => (float) $p->stock_quantity,
                'tied_capital' => round($val, 2),
            ];
        }

        return [
            'currency_symbol' => $sym,
            'dead_products' => $lines,
            'total_tied_capital' => round($tiedCapital, 2),
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function detectAnomalies(int $tenantId): array
    {
        $anomalies = [];
        $sym = CurrencyHelper::symbol($tenantId);

        $oldShifts = CashierShift::where('tenant_id', $tenantId)
            ->where('status', 'active')
            ->where('opened_at', '<', Carbon::now()->subHours(14))
            ->get();

        if ($oldShifts->isNotEmpty()) {
            $count = $oldShifts->count();
            $anomalies[] = [
                'id' => 'unclosed_shifts',
                'severity' => 'critical',
                'title' => 'ورديات كاشير مفتوحة لفترة طويلة',
                'description' => "يوجد {$count} ورديات كاشير ما زالت مفتوحة لأكثر من 14 ساعة دون تسوية وإغلاق رسمي.",
                'metric' => "{$count} ورديات",
                'action_label' => 'عرض شاشة الكاشير والتسوية',
                'action_route' => '/admin/pos',
            ];
        }

        $highDiscountInvoices = SalesInvoice::where('tenant_id', $tenantId)
            ->where('discount_amount', '>', 0)
            ->where('subtotal', '>', 0)
            ->whereRaw('(discount_amount / subtotal) > 0.25')
            ->where('created_at', '>=', Carbon::now()->subDays(7))
            ->get();

        if ($highDiscountInvoices->isNotEmpty()) {
            $count = $highDiscountInvoices->count();
            $totalDiscounts = $highDiscountInvoices->sum('discount_amount');
            $anomalies[] = [
                'id' => 'excessive_discounts',
                'severity' => 'warning',
                'title' => 'فواتير بخصومات تتجاوز 25%',
                'description' => "تم تسجيل {$count} فواتير خلال الأسبوع الأخير بنسبة خصم تتجاوز 25% (إجمالي الخصم: ".number_format((float) $totalDiscounts, 2)." {$sym}).",
                'metric' => number_format((float) $totalDiscounts, 2)." {$sym}",
                'action_label' => 'فحص تقرير المبيعات المفصل',
                'action_route' => '/admin/reports/sales',
            ];
        }

        $negativeProducts = Product::where('tenant_id', $tenantId)
            ->where('stock_quantity', '<', 0)
            ->get();

        if ($negativeProducts->isNotEmpty()) {
            $count = $negativeProducts->count();
            $anomalies[] = [
                'id' => 'negative_stock',
                'severity' => 'critical',
                'title' => 'أصناف برصيد مخزني سالب',
                'description' => "تم رصد {$count} أصناف برصيد سالب بالمخازن نتيجة البيع بدون فواتير استلام بضاعة أو أخطاء جرد.",
                'metric' => "{$count} أصناف",
                'action_label' => 'إجراء جرد مخزني وتسوية',
                'action_route' => '/admin/inventory/audits',
            ];
        }

        $overdueCouriers = DeliveryOrder::where('tenant_id', $tenantId)
            ->where('status', 'delivered')
            ->where('cod_collected', '>', 0)
            ->whereDoesntHave('salesInvoice', function ($q): void {
                $q->where('status', 'paid');
            })
            ->get();

        if ($overdueCouriers->isNotEmpty()) {
            $sumCod = $overdueCouriers->sum('cod_collected');
            $count = $overdueCouriers->count();
            $anomalies[] = [
                'id' => 'courier_unsettled_cod',
                'severity' => 'warning',
                'title' => 'مبالغ دفع عند الاستلام معلقة مع المناديب',
                'description' => "يوجد {$count} طلبات تم تسليمها للعملاء بإجمالي تحصيل ".number_format((float) $sumCod, 2)." {$sym} لم يتم توريدها للخزينة بعد.",
                'metric' => number_format((float) $sumCod, 2)." {$sym}",
                'action_label' => 'تسوية عهدة المناديب',
                'action_route' => '/admin/delivery/settlements',
            ];
        }

        $todayGross = (float) SalesInvoice::where('tenant_id', $tenantId)
            ->whereDate('created_at', Carbon::today())
            ->sum('total_net');
        $todayReturns = (float) SalesReturnsInvoice::where('tenant_id', $tenantId)
            ->whereDate('created_at', Carbon::today())
            ->sum('net_refund');

        if ($todayGross > 500 && ($todayReturns / $todayGross) > 0.30) {
            $ratio = round(($todayReturns / $todayGross) * 100, 1);
            $anomalies[] = [
                'id' => 'high_returns_ratio',
                'severity' => 'critical',
                'title' => 'ارتفاع حاد في نسبة المرتجعات اليوم',
                'description' => "نسبة المرتجعات اليوم وصلت إلى {$ratio}% من إجمالي المبيعات، مما قد يشير إلى خلل بجودة صنف أو خطأ في التسعير.",
                'metric' => "{$ratio}%",
                'action_label' => 'مراجعة فواتير المرتجع',
                'action_route' => '/admin/reports/sales',
            ];
        }

        return $anomalies;
    }

    /**
     * @return array<string, mixed>
     */
    public function customerDebts(int $tenantId, int $limit = 5): array
    {
        $sym = CurrencyHelper::symbol($tenantId);
        $debtors = Customer::where('tenant_id', $tenantId)
            ->where('current_balance', '>', 0)
            ->orderByDesc('current_balance')
            ->limit($limit)
            ->get()
            ->map(fn ($c) => [
                'customer_id' => $c->id,
                'name' => $c->name,
                'phone' => $c->phone_1,
                'balance' => round((float) $c->current_balance, 2),
            ])
            ->values()
            ->all();

        $totalDebts = (float) Customer::where('tenant_id', $tenantId)
            ->where('current_balance', '>', 0)
            ->sum('current_balance');

        return [
            'currency_symbol' => $sym,
            'debtors' => $debtors,
            'total_debt' => round($totalDebts, 2),
        ];
    }
}