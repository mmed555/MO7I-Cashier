<?php

declare(strict_types=1);

namespace App\Services\Nova;

use InvalidArgumentException;

final class NovaToolRegistry
{
    public function __construct(
        private readonly NovaOperationalInsights $insights,
    ) {}

    /**
     * @return array<int, array<string, mixed>>
     */
    public function openAiToolDefinitions(): array
    {
        return [
            $this->toolDef('sales_summary', 'ملخص مبيعات وأرباح يوم محدد (افتراضي اليوم) للمتجر.', []),
            $this->toolDef('top_products', 'أكثر الأصناف مبيعاً حسب كمية المبيعات المسجلة.', [
                'limit' => ['type' => 'integer', 'description' => 'عدد الأصناف (1-10)', ],
            ]),
            $this->toolDef('treasury', 'أرصدة الخزائن النقدية الحالية.', []),
            $this->toolDef('stock', 'أصناف منخفضة المخزون أو قريبة من النفاد.', [
                'limit' => ['type' => 'integer', 'description' => 'عدد الأصناف'],
            ]),
            $this->toolDef('dead_stock', 'بضائع راكدة لم تُبع خلال 30 يوماً.', []),
            $this->toolDef('anomalies', 'تنبيهات تشغيلية ومشبوهات (خصومات، مخزون سالب، ورديات...).', []),
            $this->toolDef('customer_debts', 'أعلى العملاء مديونية والمستحقات.', []),
        ];
    }

    /**
     * @param  array<string, mixed>  $arguments
     * @return array{query_type: string, data: array<string, mixed>, widget_data: array<string, mixed>|null, suggested_actions: array<int, array<string, string>>}
     */
    public function execute(int $tenantId, string $toolName, array $arguments = []): array
    {
        return match ($toolName) {
            'sales_summary' => $this->wrap(
                'sales_summary',
                $this->insights->salesSummary($tenantId),
                [
                    'net_sales' => fn (array $d) => $d['net_sales'] ?? null,
                    'orders_count' => fn (array $d) => $d['order_count'] ?? null,
                    'total_returns' => fn (array $d) => $d['total_returns'] ?? null,
                    'profit' => fn (array $d) => $d['estimated_profit'] ?? null,
                    'paid_amount' => fn (array $d) => $d['paid_amount'] ?? null,
                ],
                [
                    ['label' => 'تقرير قائمة الدخل والأرباح (P&L)', 'route' => '/admin/reports/pnl'],
                    ['label' => 'إغلاق وردية الكاشير', 'route' => '/admin/pos'],
                ],
            ),
            'top_products' => $this->wrap(
                'sales_top_products',
                $this->insights->topProducts($tenantId, min(10, max(1, (int) ($arguments['limit'] ?? 5)))),
                ['top_products' => fn (array $d) => $d['products'] ?? []],
                [
                    ['label' => 'عرض تقرير المبيعات المفصل', 'route' => '/admin/reports/sales'],
                    ['label' => 'فحص نواقص المخزون', 'route' => '/admin/nova?tab=replenishment'],
                ],
            ),
            'treasury' => $this->wrap(
                'treasury_balance',
                $this->insights->treasuryBalance($tenantId),
                [
                    'safes' => fn (array $d) => $d['safes'] ?? [],
                    'total_cash' => fn (array $d) => $d['total_cash'] ?? 0,
                ],
                [
                    ['label' => 'حركات الخزينة وسندات القبض/الصرف', 'route' => '/admin/reports/treasury'],
                    ['label' => 'تسوية العهد النقدية للمناديب', 'route' => '/admin/delivery/settlements'],
                ],
            ),
            'stock' => $this->wrap(
                'stock_replenishment',
                $this->insights->lowStock($tenantId, min(20, max(1, (int) ($arguments['limit'] ?? 6)))),
                ['low_stock_products' => fn (array $d) => $d['low_stock_products'] ?? []],
                [
                    ['label' => 'عرض مصفوفة أرصدة المستودعات', 'route' => '/admin/inventory/matrix'],
                    ['label' => 'عرض مقترحات التوريد الذكي', 'route' => '/admin/nova?tab=replenishment'],
                    ['label' => 'إنشاء فاتورة شراء جديدة', 'route' => '/admin/purchases/invoices/new'],
                ],
            ),
            'dead_stock' => $this->wrap(
                'dead_stock',
                $this->insights->deadStock($tenantId),
                ['dead_products' => fn (array $d) => $d['dead_products'] ?? []],
                [
                    ['label' => 'إنشاء عرض ترويجي لتصريف الراكد', 'route' => '/admin/promotions'],
                    ['label' => 'جدولة الجرد الدوري وتحليل ABC', 'route' => '/admin/inventory/cycle-counts'],
                    ['label' => 'تقرير تحليل ABC للمخزون', 'route' => '/admin/reports/inventory'],
                ],
            ),
            'anomalies' => $this->wrap(
                'anomalies',
                ['anomalies' => $this->insights->detectAnomalies($tenantId)],
                ['anomalies' => fn (array $d) => $d['anomalies'] ?? []],
                [
                    ['label' => 'مركز فحص العمليات غير الطبيعية', 'route' => '/admin/nova?tab=anomalies'],
                    ['label' => 'سجل موافقات المشرفين', 'route' => '/admin/settings/roles'],
                ],
            ),
            'customer_debts' => $this->wrap(
                'customer_debts',
                $this->insights->customerDebts($tenantId),
                [
                    'debtors' => fn (array $d) => $d['debtors'] ?? [],
                    'total_debt' => fn (array $d) => $d['total_debt'] ?? 0,
                ],
                [
                    ['label' => 'إرسال تذكيرات سداد بالواتساب', 'route' => '/admin/whatsapp/campaigns'],
                    ['label' => 'أعمار ديون العملاء', 'route' => '/admin/reports/customers'],
                ],
            ),
            default => throw new InvalidArgumentException("Unknown Nova tool: {$toolName}"),
        };
    }

    /**
     * @param  array<string, callable(array<string,mixed>): mixed>  $widgetMappers
     * @param  array<int, array<string, string>>  $suggestedActions
     * @param  array<string, mixed>  $data
     * @return array{query_type: string, data: array<string, mixed>, widget_data: array<string, mixed>, suggested_actions: array<int, array<string, string>>}
     */
    private function wrap(
        string $queryType,
        array $data,
        array $widgetMappers,
        array $suggestedActions,
    ): array {
        $widget = [];
        foreach ($widgetMappers as $key => $mapper) {
            $widget[$key] = $mapper($data);
        }

        return [
            'query_type' => $queryType,
            'data' => $data,
            'widget_data' => $widget,
            'suggested_actions' => $suggestedActions,
        ];
    }

    /**
     * @param  array<string, array<string, mixed>>  $properties
     * @return array<string, mixed>
     */
    private function toolDef(string $name, string $description, array $properties): array
    {
        return [
            'type' => 'function',
            'function' => [
                'name' => $name,
                'description' => $description,
                'parameters' => [
                    'type' => 'object',
                    'properties' => $properties === [] ? new \stdClass() : $properties,
                ],
            ],
        ];
    }
}