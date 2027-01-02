<?php

declare(strict_types=1);

namespace App\Services\Saqr;

use App\Models\Product;
use App\Models\SalesInvoice;
use App\Models\SalesReturnsInvoice;
use App\Services\Nova\NovaOperationalInsights;
use App\Support\CurrencyHelper;
use Carbon\Carbon;

/**
 * Executes real-time tenant-scoped store queries invoked by Saqr Live Voice AI client tools
 * (ElevenLabs Realtime, OpenAI Realtime, and Google Gemini Live).
 */
final class SaqrVoiceToolService
{
    public const VALID_ACTIONS = [
        'low_stock',
        'sales_summary',
        'top_products',
        'treasury_balance',
        'dead_stock',
        'customer_debts',
        'anomalies',
        'search_product',
    ];

    /**
     * Required RBAC action permission for each Saqr voice tool action (MO7I-SEC-013).
     *
     * @var array<string, string>
     */
    public const ACTION_PERMISSIONS = [
        'low_stock' => 'reports_view_financial',
        'sales_summary' => 'reports_view_financial',
        'top_products' => 'reports_view_financial',
        'treasury_balance' => 'treasury_manage',
        'dead_stock' => 'reports_view_financial',
        'customer_debts' => 'customers_manage',
        'anomalies' => 'reports_view_financial',
        'search_product' => 'sales_create_invoice',
    ];

    public static function requiredPermission(string $action): ?string
    {
        return self::ACTION_PERMISSIONS[$action] ?? null;
    }

    public function __construct(
        private readonly NovaOperationalInsights $insights,
    ) {}

    /**
     * @param array<string, mixed> $params
     * @return array{action: string, summary: string, data: array<string, mixed>, suggested_route: string|null}
     */
    public function execute(int $tenantId, string $action, array $params = []): array
    {
        $limit = max(1, min(15, (int) ($params['limit'] ?? 6)));

        return match ($action) {
            'low_stock' => $this->lowStock($tenantId, $limit),
            'sales_summary' => $this->salesSummary($tenantId, (string) ($params['period'] ?? 'today')),
            'top_products' => $this->topProducts($tenantId, $limit),
            'treasury_balance' => $this->treasuryBalance($tenantId),
            'dead_stock' => $this->deadStock($tenantId, $limit),
            'customer_debts' => $this->customerDebts($tenantId, $limit),
            'anomalies' => $this->anomalies($tenantId),
            'search_product' => $this->searchProduct($tenantId, (string) ($params['query'] ?? ''), $limit),
            default => [
                'action' => $action,
                'summary' => 'الأداة المطلوبة غير مدعومة حالياً.',
                'data' => [],
                'suggested_route' => null,
            ],
        };
    }

    /**
     * @return array{action: string, summary: string, data: array<string, mixed>, suggested_route: string}
     */
    private function lowStock(int $tenantId, int $limit): array
    {
        $data = $this->insights->lowStock($tenantId, $limit);
        $items = $data['low_stock_products'] ?? [];

        if ($items === []) {
            return [
                'action' => 'low_stock',
                'summary' => 'الحمد لله لا توجد أصناف ناقصة أو قريبة من النفاد في المخزن حالياً.',
                'data' => $data,
                'suggested_route' => '/admin/inventory',
            ];
        }

        $parts = [];
        foreach ($items as $item) {
            $name = (string) ($item['name'] ?? 'صنف');
            $qty = $this->formatQty((float) ($item['stock_quantity'] ?? 0));
            $min = $this->formatQty((float) ($item['min_stock_level'] ?? 5));
            $parts[] = "{$name} متبقي منه {$qty} والحد الأدنى {$min}";
        }

        $count = count($items);

        return [
            'action' => 'low_stock',
            'summary' => "يوجد {$count} أصناف منخفضة المخزون حالياً: " . implode('، ', $parts) . '.',
            'data' => $data,
            'suggested_route' => '/admin/inventory',
        ];
    }

    /**
     * @return array{action: string, summary: string, data: array<string, mixed>, suggested_route: string}
     */
    private function salesSummary(int $tenantId, string $period): array
    {
        $normalized = in_array($period, ['today', 'yesterday', 'week', 'month'], true)
            ? $period
            : 'today';

        if ($normalized === 'today') {
            $data = $this->insights->salesSummary($tenantId);
            $data['period'] = 'today';
            $sym = $data['currency_symbol'] ?? 'جنيه';
            $summary = "مبيعات اليوم: عدد الفواتير {$data['order_count']}، صافي المبيعات "
                . $this->formatMoney((float) $data['net_sales']) . " {$sym}، والمرتجعات "
                . $this->formatMoney((float) $data['total_returns']) . " {$sym}، والربح التقديري "
                . $this->formatMoney((float) $data['estimated_profit']) . " {$sym}.";

            return [
                'action' => 'sales_summary',
                'summary' => $summary,
                'data' => $data,
                'suggested_route' => '/admin/reports/sales',
            ];
        }

        [$start, $end, $label] = match ($normalized) {
            'yesterday' => [Carbon::yesterday()->startOfDay(), Carbon::yesterday()->endOfDay(), 'أمس'],
            'week' => [Carbon::now()->subDays(6)->startOfDay(), Carbon::now()->endOfDay(), 'آخر 7 أيام'],
            'month' => [Carbon::now()->startOfMonth(), Carbon::now()->endOfDay(), 'هذا الشهر'],
        };

        $sym = CurrencyHelper::symbol($tenantId);

        $invoices = SalesInvoice::where('tenant_id', $tenantId)
            ->whereBetween('created_at', [$start, $end])
            ->whereNotIn('status', ['voided'])
            ->get(['id', 'total_net', 'paid_amount', 'total_profit', 'total_cost']);

        $returns = SalesReturnsInvoice::where('tenant_id', $tenantId)
            ->whereBetween('created_at', [$start, $end])
            ->where(function ($q): void {
                $q->whereNull('status')->orWhere('status', '!=', 'voided');
            })
            ->get(['id', 'net_refund']);

        $orderCount = $invoices->count();
        $totalGross = round((float) $invoices->sum('total_net'), 2);
        $totalReturns = round((float) $returns->sum('net_refund'), 2);
        $netSales = round(max(0.0, $totalGross - $totalReturns), 2);
        $estimatedProfit = round(max(0.0, (float) $invoices->sum('total_profit')), 2);

        $data = [
            'period' => $normalized,
            'from' => $start->format('Y-m-d'),
            'to' => $end->format('Y-m-d'),
            'currency_symbol' => $sym,
            'order_count' => $orderCount,
            'total_gross' => $totalGross,
            'total_returns' => $totalReturns,
            'net_sales' => $netSales,
            'estimated_profit' => $estimatedProfit,
        ];

        $summary = "مبيعات {$label}: عدد الفواتير {$orderCount}، صافي المبيعات "
            . $this->formatMoney($netSales) . " {$sym}، والمرتجعات "
            . $this->formatMoney($totalReturns) . " {$sym}، والربح التقديري "
            . $this->formatMoney($estimatedProfit) . " {$sym}.";

        return [
            'action' => 'sales_summary',
            'summary' => $summary,
            'data' => $data,
            'suggested_route' => '/admin/reports/sales',
        ];
    }

    /**
     * @return array{action: string, summary: string, data: array<string, mixed>, suggested_route: string}
     */
    private function topProducts(int $tenantId, int $limit): array
    {
        $data = $this->insights->topProducts($tenantId, $limit);
        $products = $data['products'] ?? [];
        $sym = $data['currency_symbol'] ?? 'جنيه';

        if ($products === []) {
            return [
                'action' => 'top_products',
                'summary' => 'لا توجد بيانات مبيعات أصناف مسجلة حتى الآن.',
                'data' => $data,
                'suggested_route' => '/admin/reports/sales',
            ];
        }

        $parts = [];
        foreach ($products as $p) {
            $qty = $this->formatQty((float) ($p['total_qty'] ?? 0));
            $rev = $this->formatMoney((float) ($p['total_revenue'] ?? 0));
            $parts[] = "{$p['product_name']} بكمية {$qty} وإيراد {$rev} {$sym}";
        }

        return [
            'action' => 'top_products',
            'summary' => 'أكثر الأصناف مبيعاً: ' . implode('، ', $parts) . '.',
            'data' => $data,
            'suggested_route' => '/admin/reports/sales',
        ];
    }

    /**
     * @return array{action: string, summary: string, data: array<string, mixed>, suggested_route: string}
     */
    private function treasuryBalance(int $tenantId): array
    {
        $data = $this->insights->treasuryBalance($tenantId);
        $safes = $data['safes'] ?? [];
        $sym = $data['currency_symbol'] ?? 'جنيه';
        $total = $this->formatMoney((float) ($data['total_cash'] ?? 0));

        if ($safes === []) {
            return [
                'action' => 'treasury_balance',
                'summary' => 'لا توجد خزائن مضافة في المتجر حالياً.',
                'data' => $data,
                'suggested_route' => '/admin/treasury',
            ];
        }

        $parts = [];
        foreach ($safes as $s) {
            $bal = $this->formatMoney((float) ($s['balance'] ?? 0));
            $safeSym = (string) ($s['currency_symbol'] ?? $sym);
            $parts[] = "{$s['name']} رصيدها {$bal} {$safeSym}";
        }

        return [
            'action' => 'treasury_balance',
            'summary' => "إجمالي النقدية في الخزائن {$total} {$sym}. التفاصيل: " . implode('، ', $parts) . '.',
            'data' => $data,
            'suggested_route' => '/admin/treasury',
        ];
    }

    /**
     * @return array{action: string, summary: string, data: array<string, mixed>, suggested_route: string}
     */
    private function deadStock(int $tenantId, int $limit): array
    {
        $data = $this->insights->deadStock($tenantId, $limit);
        $items = $data['dead_products'] ?? [];
        $sym = $data['currency_symbol'] ?? 'جنيه';

        if ($items === []) {
            return [
                'action' => 'dead_stock',
                'summary' => 'ممتاز، لا توجد بضائع راكدة خلال آخر ثلاثين يوماً.',
                'data' => $data,
                'suggested_route' => '/admin/reports/inventory',
            ];
        }

        $parts = [];
        foreach ($items as $p) {
            $qty = $this->formatQty((float) ($p['stock_quantity'] ?? 0));
            $parts[] = "{$p['name']} بكمية {$qty}";
        }
        $tied = $this->formatMoney((float) ($data['total_tied_capital'] ?? 0));

        return [
            'action' => 'dead_stock',
            'summary' => "توجد أصناف راكدة بقيمة تقريبية {$tied} {$sym}: " . implode('، ', $parts) . '.',
            'data' => $data,
            'suggested_route' => '/admin/reports/inventory',
        ];
    }

    /**
     * @return array{action: string, summary: string, data: array<string, mixed>, suggested_route: string}
     */
    private function customerDebts(int $tenantId, int $limit): array
    {
        $data = $this->insights->customerDebts($tenantId, $limit);
        $debtors = $data['debtors'] ?? [];
        $sym = $data['currency_symbol'] ?? 'جنيه';

        if ($debtors === []) {
            return [
                'action' => 'customer_debts',
                'summary' => 'لا توجد مديونيات مستحقة على العملاء حالياً.',
                'data' => $data,
                'suggested_route' => '/admin/customers',
            ];
        }

        $parts = [];
        foreach ($debtors as $c) {
            $bal = $this->formatMoney((float) ($c['balance'] ?? 0));
            $parts[] = "{$c['name']} عليه {$bal} {$sym}";
        }
        $total = $this->formatMoney((float) ($data['total_debt'] ?? 0));

        return [
            'action' => 'customer_debts',
            'summary' => "إجمالي مديونيات العملاء {$total} {$sym}. أبرزهم: " . implode('، ', $parts) . '.',
            'data' => $data,
            'suggested_route' => '/admin/customers',
        ];
    }

    /**
     * @return array{action: string, summary: string, data: array<string, mixed>, suggested_route: string}
     */
    private function anomalies(int $tenantId): array
    {
        $list = $this->insights->detectAnomalies($tenantId);

        if ($list === []) {
            return [
                'action' => 'anomalies',
                'summary' => 'كل العمليات التشغيلية سليمة حالياً ولا توجد تنبيهات أو مخالفات.',
                'data' => ['anomalies' => []],
                'suggested_route' => '/admin/nova',
            ];
        }

        $parts = [];
        foreach (array_slice($list, 0, 4) as $a) {
            $parts[] = (string) ($a['title'] ?? '') . ': ' . (string) ($a['description'] ?? '');
        }

        return [
            'action' => 'anomalies',
            'summary' => 'التنبيهات التشغيلية الحالية: ' . implode(' — ', $parts),
            'data' => ['anomalies' => $list],
            'suggested_route' => '/admin/nova',
        ];
    }

    /**
     * @return array{action: string, summary: string, data: array<string, mixed>, suggested_route: string}
     */
    private function searchProduct(int $tenantId, string $query, int $limit): array
    {
        $term = trim($query);
        $sym = CurrencyHelper::symbol($tenantId);

        if ($term === '') {
            return [
                'action' => 'search_product',
                'summary' => 'من فضلك حدد اسم الصنف أو الباركود للبحث عنه.',
                'data' => ['products' => []],
                'suggested_route' => '/admin/products',
            ];
        }

        $like = '%' . mb_strtolower($term) . '%';
        $products = Product::where('tenant_id', $tenantId)
            ->where(function ($q) use ($like): void {
                $q->whereRaw('LOWER(name) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(COALESCE(name_en, \'\')) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(COALESCE(sku, \'\')) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(COALESCE(barcode, \'\')) LIKE ?', [$like]);
            })
            ->limit($limit)
            ->get()
            ->map(fn ($p) => [
                'id' => $p->id,
                'name' => $p->name ?: $p->name_en,
                'sku' => $p->sku,
                'barcode' => $p->barcode,
                'price' => round((float) ($p->price ?? 0), 2),
                'stock_quantity' => (float) ($p->stock_quantity ?? 0),
                'min_stock_level' => (float) ($p->min_stock_level ?? 0),
            ])
            ->values()
            ->all();

        if ($products === []) {
            return [
                'action' => 'search_product',
                'summary' => "لم يتم العثور على صنف باسم {$term} في المتجر.",
                'data' => ['query' => $term, 'products' => []],
                'suggested_route' => '/admin/products',
            ];
        }

        $parts = [];
        foreach ($products as $p) {
            $price = $this->formatMoney((float) $p['price']);
            $qty = $this->formatQty((float) $p['stock_quantity']);
            $parts[] = "{$p['name']} سعره {$price} {$sym} ومتوفر منه {$qty}";
        }

        return [
            'action' => 'search_product',
            'summary' => 'نتائج البحث: ' . implode('، ', $parts) . '.',
            'data' => ['query' => $term, 'currency_symbol' => $sym, 'products' => $products],
            'suggested_route' => '/admin/products',
        ];
    }

    private function formatMoney(float $amount): string
    {
        return fmod($amount, 1.0) === 0.0
            ? number_format($amount, 0, '.', '')
            : number_format($amount, 2, '.', '');
    }

    private function formatQty(float $qty): string
    {
        return fmod($qty, 1.0) === 0.0
            ? (string) (int) $qty
            : rtrim(rtrim(number_format($qty, 2, '.', ''), '0'), '.');
    }
}
