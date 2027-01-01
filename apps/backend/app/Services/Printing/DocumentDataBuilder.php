<?php

declare(strict_types=1);

namespace App\Services\Printing;

use App\Models\CashierShift;
use App\Models\Customer;
use App\Models\MaintenanceTicket;
use App\Models\PriceQuotation;
use App\Models\PurchaseInvoice;
use App\Models\PurchaseReturn;
use App\Models\SalesInvoice;
use App\Models\SalesReturnsInvoice;
use App\Models\Tenant;
use App\Support\CurrencyHelper;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;

final class DocumentDataBuilder
{
    public function __construct(
        private readonly ZatcaQrService $zatcaQrService,
        private readonly BarcodeService $barcodeService,
    ) {}

    /**
     * Build a complete printable document payload strictly scoped to $tenantId.
     *
     * @param  array<string, mixed>|null  $templateConfig
     * @return array<string, mixed>
     */
    public function build(string $documentType, int $id, int $tenantId, ?array $templateConfig = null): array
    {
        $tenant = Tenant::findOrFail($tenantId);
        $store = $this->buildStoreInfo($tenant);

        $data = match ($documentType) {
            'pos_receipt', 'sales_invoice' => $this->buildSalesInvoiceData($documentType, $id, $tenant, $store),
            'sales_return' => $this->buildSalesReturnData($id, $tenant, $store),
            'purchase_invoice' => $this->buildPurchaseInvoiceData($id, $tenant, $store),
            'purchase_return' => $this->buildPurchaseReturnData($id, $tenant, $store),
            'quotation' => $this->buildQuotationData($id, $tenant, $store),
            'maintenance_receipt' => $this->buildMaintenanceData($id, $tenant, $store),
            'z_report' => $this->buildShiftZReportData($id, $tenant, $store),
            default => throw new ModelNotFoundException("Unsupported document type: {$documentType}"),
        };

        return $this->attachCodes($data, $templateConfig);
    }

    /**
     * Build normalized report payload (z_report or financial_report).
     *
     * @param  array<string, mixed>  $payload
     * @param  array<string, mixed>|null  $templateConfig
     * @return array<string, mixed>
     */
    public function buildReport(array $payload, int $tenantId, ?array $templateConfig = null): array
    {
        $tenant = Tenant::findOrFail($tenantId);
        $store = $this->buildStoreInfo($tenant);
        $documentType = (string) ($payload['document_type'] ?? 'financial_report');

        $kpis = [];
        foreach (($payload['kpis'] ?? []) as $kpi) {
            if (!is_array($kpi)) {
                continue;
            }
            $kpis[] = [
                'label' => (string) ($kpi['label'] ?? ''),
                'value' => (string) ($kpi['value'] ?? ''),
                'hint' => (string) ($kpi['hint'] ?? ''),
                'tone' => (string) ($kpi['tone'] ?? 'neutral'),
            ];
        }

        $columns = [];
        foreach (($payload['columns'] ?? []) as $col) {
            if (is_array($col)) {
                $columns[] = [
                    'key' => (string) ($col['key'] ?? ''),
                    'label' => (string) ($col['label'] ?? ($col['key'] ?? '')),
                    'align' => (string) ($col['align'] ?? 'right'),
                ];
            } elseif (is_string($col)) {
                $columns[] = ['key' => $col, 'label' => $col, 'align' => 'right'];
            }
        }

        $rows = [];
        foreach (($payload['rows'] ?? []) as $row) {
            if (!is_array($row)) {
                continue;
            }
            $rows[] = $row;
        }

        $sections = [];
        foreach (($payload['sections'] ?? []) as $section) {
            if (!is_array($section)) {
                continue;
            }
            $sections[] = [
                'title' => (string) ($section['title'] ?? ''),
                'columns' => is_array($section['columns'] ?? null) ? $section['columns'] : [],
                'rows' => is_array($section['rows'] ?? null) ? $section['rows'] : [],
            ];
        }

        $now = Carbon::now();
        $data = [
            'document_type' => $documentType,
            'is_report' => true,
            'store' => $store,
            'document' => [
                'number' => (string) ($payload['report_number'] ?? ('RPT-' . $now->format('Ymd-Hi'))),
                'title_ar' => (string) ($payload['title'] ?? ($documentType === 'z_report' ? 'تقرير إغلاق الوردية (Z-Report)' : 'تقرير مالي وإداري')),
                'title_en' => (string) ($payload['title_en'] ?? ($documentType === 'z_report' ? 'Shift Z-Report' : 'Financial Report')),
                'subtitle' => (string) ($payload['subtitle'] ?? ''),
                'period' => (string) ($payload['period'] ?? ''),
                'date' => $now->format('Y-m-d'),
                'time' => $now->format('H:i'),
                'timestamp_iso' => $now->toIso8601String(),
                'status' => (string) ($payload['status'] ?? 'generated'),
                'status_label' => 'تقرير معتمد',
                'cashier' => (string) ($payload['generated_by'] ?? auth()->user()?->name ?? 'النظام'),
                'branch' => (string) ($payload['branch'] ?? 'الفرع الرئيسي'),
                'shift' => (string) ($payload['shift_number'] ?? ''),
                'payment_method_label' => '',
                'reference_number' => '',
                'notes' => (string) ($payload['notes'] ?? ''),
                'terms' => '',
                'public_url' => '',
            ],
            'party' => [
                'label' => '',
                'name' => '',
                'phone' => '',
                'address' => '',
                'tax_number' => '',
            ],
            'items' => [],
            'kpis' => $kpis,
            'report_columns' => $columns,
            'report_rows' => $rows,
            'report_sections' => $sections,
            'totals' => [
                'currency' => $store['currency'],
                'currency_symbol' => $store['currency_symbol'],
                'subtotal' => 0.0,
                'discount' => 0.0,
                'tax' => 0.0,
                'delivery_fee' => 0.0,
                'grand_total' => 0.0,
                'paid' => 0.0,
                'change' => 0.0,
                'remaining' => 0.0,
                'subtotal_fmt' => '0.00',
                'discount_fmt' => '0.00',
                'tax_fmt' => '0.00',
                'delivery_fee_fmt' => '0.00',
                'grand_total_fmt' => '0.00',
                'paid_fmt' => '0.00',
                'change_fmt' => '0.00',
                'remaining_fmt' => '0.00',
                'amount_in_words' => '',
            ],
            'codes' => [
                'qr_data_uri' => '',
                'qr_payload' => '',
                'barcode_value' => '',
                'barcode_data_uri' => '',
            ],
        ];

        return $this->attachCodes($data, $templateConfig);
    }

    /**
     * Build rich Arabic sample payload for template studio live preview and test PDFs.
     *
     * @param  array<string, mixed>|null  $templateConfig
     * @return array<string, mixed>
     */
    public function buildSample(string $documentType, ?int $tenantId = null, ?array $templateConfig = null): array
    {
        $tenant = $tenantId ? Tenant::find($tenantId) : null;
        $store = $tenant ? $this->buildStoreInfo($tenant) : [
            'name' => 'متجر مقترن التجريبي',
            'name_en' => 'Muqtaren Demo Store',
            'tagline' => 'أفضل المنتجات بأعلى جودة وخدمة مميزة',
            'address' => 'الرياض - طريق الملك فهد - حي العليا',
            'phone' => '0551234567',
            'whatsapp' => '966551234567',
            'email' => 'info@muqtaren.com',
            'website' => 'https://muqtaren.com',
            'tax_number' => '310123456700003',
            'commercial_register' => '1010456789',
            'receipt_header' => 'أهلاً وسهلاً بكم في متجر مقترن',
            'receipt_footer' => 'الاسترجاع والاستبدال خلال 14 يوماً بإحضار الفاتورة الأصلية.',
            'default_terms' => 'الأسعار شاملة ضريبة القيمة المضافة. تخضع الفاتورة لشروط الاستبدال والاسترجاع المعلنة داخل المتجر.',
            'currency' => 'SAR',
            'currency_symbol' => 'ر.س',
            'vat_rate' => 15.0,
            'vat_mode' => 'inclusive',
            'logo_data_uri' => '',
            'stamp_data_uri' => '',
            'signature_data_uri' => '',
            'primary_color' => '#0f766e',
        ];

        $now = Carbon::now();
        $isReport = in_array($documentType, ['z_report', 'financial_report'], true);

        if ($isReport) {
            return $this->buildSampleReport($documentType, $store, $now, $templateConfig);
        }

        $items = [
            [
                'index' => 1,
                'name' => 'قهوة عربية فاخرة محمصة 500 جم',
                'sku' => 'COF-500',
                'barcode' => '6281000010012',
                'unit' => 'عبوة',
                'qty' => 2.0,
                'qty_fmt' => '2',
                'unit_price' => 45.00,
                'unit_price_fmt' => '45.00',
                'discount' => 0.00,
                'discount_fmt' => '0.00',
                'tax' => 13.50,
                'tax_fmt' => '13.50',
                'total' => 103.50,
                'total_fmt' => '103.50',
                'notes' => '',
            ],
            [
                'index' => 2,
                'name' => 'تمر سكري ملكي فاخر 1 كجم',
                'sku' => 'DAT-1KG',
                'barcode' => '6281000010029',
                'unit' => 'كرتون',
                'qty' => 1.0,
                'qty_fmt' => '1',
                'unit_price' => 60.00,
                'unit_price_fmt' => '60.00',
                'discount' => 5.00,
                'discount_fmt' => '5.00',
                'tax' => 8.25,
                'tax_fmt' => '8.25',
                'total' => 63.25,
                'total_fmt' => '63.25',
                'notes' => '',
            ],
            [
                'index' => 3,
                'name' => 'شاي أسود سيلاني أصلي 100 كيس',
                'sku' => 'TEA-100',
                'barcode' => '6281000010036',
                'unit' => 'علبة',
                'qty' => 3.0,
                'qty_fmt' => '3',
                'unit_price' => 18.00,
                'unit_price_fmt' => '18.00',
                'discount' => 0.00,
                'discount_fmt' => '0.00',
                'tax' => 8.10,
                'tax_fmt' => '8.10',
                'total' => 62.10,
                'total_fmt' => '62.10',
                'notes' => '',
            ],
        ];

        $subtotal = 204.00;
        $discount = 5.00;
        $tax = 29.85;
        $grand = 228.85;
        $paid = $documentType === 'sales_invoice' ? 228.85 : 250.00;
        $change = max(0.0, $paid - $grand);

        $docNumbers = [
            'pos_receipt' => 'POS-2026-00482',
            'sales_invoice' => 'INV-2026-00125',
            'sales_return' => 'RET-2026-00018',
            'purchase_invoice' => 'PUR-2026-00074',
            'purchase_return' => 'PRET-2026-00009',
            'quotation' => 'QT-2026-00031',
            'maintenance_receipt' => 'MT-20261228-0012',
        ];

        $titles = [
            'pos_receipt' => ['إيصال مبيعات ضريبي مبسط', 'Simplified Tax Receipt'],
            'sales_invoice' => ['فاتورة ضريبية', 'Tax Invoice'],
            'sales_return' => ['إشعار دائن / مرتجع مبيعات', 'Sales Return / Credit Note'],
            'purchase_invoice' => ['فاتورة مشتريات', 'Purchase Invoice'],
            'purchase_return' => ['مرتجع مشتريات', 'Purchase Return'],
            'quotation' => ['عرض سعر', 'Price Quotation'],
            'maintenance_receipt' => ['إيصال استلام صيانة', 'Maintenance Intake Receipt'],
        ];
        $titlePair = $titles[$documentType] ?? ['مستند طباعة', 'Document'];

        $partyLabel = in_array($documentType, ['purchase_invoice', 'purchase_return'], true)
            ? 'المورد'
            : 'العميل';

        $maintenanceMeta = null;
        if ($documentType === 'maintenance_receipt') {
            $maintenanceMeta = [
                'device' => 'Apple iPhone 15 Pro Max',
                'serial' => 'IMEI: 356789104567891',
                'color' => 'تيتانيوم طبيعي',
                'accessories' => ['كابل شحن أصلي', 'حافظة حماية'],
                'reported_fault' => 'كسر في الشاشة الخارجية وضعف في أداء البطارية',
                'diagnosis' => 'تحتاج استبدال شاشة أصلية وبطارية جديدة',
                'technician' => 'أحمد العتيبي',
                'warranty_days' => 90,
            ];
            $items = [
                [
                    'index' => 1,
                    'name' => 'شاشة iPhone 15 Pro Max أصلية',
                    'sku' => 'PART-SCR-15PM',
                    'barcode' => '',
                    'unit' => 'قطعة',
                    'qty' => 1.0,
                    'qty_fmt' => '1',
                    'unit_price' => 850.00,
                    'unit_price_fmt' => '850.00',
                    'discount' => 0.00,
                    'discount_fmt' => '0.00',
                    'tax' => 0.00,
                    'tax_fmt' => '0.00',
                    'total' => 850.00,
                    'total_fmt' => '850.00',
                    'notes' => '',
                ],
                [
                    'index' => 2,
                    'name' => 'أجور فحص وتركيب وصيانة',
                    'sku' => 'LABOR',
                    'barcode' => '',
                    'unit' => 'خدمة',
                    'qty' => 1.0,
                    'qty_fmt' => '1',
                    'unit_price' => 150.00,
                    'unit_price_fmt' => '150.00',
                    'discount' => 0.00,
                    'discount_fmt' => '0.00',
                    'tax' => 0.00,
                    'tax_fmt' => '0.00',
                    'total' => 150.00,
                    'total_fmt' => '150.00',
                    'notes' => '',
                ],
            ];
            $subtotal = 1000.00;
            $discount = 0.00;
            $tax = 0.00;
            $grand = 1000.00;
            $paid = 300.00;
            $change = 0.00;
        }

        $docNo = $docNumbers[$documentType] ?? 'DOC-2026-00001';

        $data = [
            'document_type' => $documentType,
            'is_report' => false,
            'store' => $store,
            'document' => [
                'number' => $docNo,
                'title_ar' => $titlePair[0],
                'title_en' => $titlePair[1],
                'subtitle' => '',
                'period' => $documentType === 'quotation' ? ('صالح حتى: ' . $now->copy()->addDays(14)->format('Y-m-d')) : '',
                'date' => $now->format('Y-m-d'),
                'time' => $now->format('H:i'),
                'timestamp_iso' => $now->toIso8601String(),
                'status' => 'completed',
                'status_label' => 'مكتمل',
                'cashier' => 'محمد السعيد',
                'branch' => 'الفرع الرئيسي - العليا',
                'shift' => 'SH-20261228-01',
                'payment_method_label' => 'نقدي / مدى',
                'reference_number' => in_array($documentType, ['sales_return', 'purchase_return'], true) ? 'INV-2026-00118' : '',
                'notes' => 'تم الفحص والتأكد من جودة الأصناف عند التسليم.',
                'terms' => $store['default_terms'],
                'public_url' => url('/api/public/invoices/sample-preview.pdf'),
            ],
            'party' => [
                'label' => $partyLabel,
                'name' => $partyLabel === 'المورد' ? 'شركة التوريدات المتحدة للتجارة' : 'مؤسسة النخبة للتجارة الحديثة',
                'phone' => '0509876543',
                'address' => 'جدة - طريق المدينة المنورة',
                'tax_number' => '300987654300003',
            ],
            'maintenance' => $maintenanceMeta,
            'items' => $items,
            'kpis' => [],
            'report_columns' => [],
            'report_rows' => [],
            'report_sections' => [],
            'totals' => [
                'currency' => $store['currency'],
                'currency_symbol' => $store['currency_symbol'],
                'subtotal' => $subtotal,
                'discount' => $discount,
                'tax' => $tax,
                'delivery_fee' => 0.0,
                'grand_total' => $grand,
                'paid' => $paid,
                'change' => $change,
                'remaining' => max(0.0, $grand - $paid),
                'subtotal_fmt' => number_format($subtotal, 2),
                'discount_fmt' => number_format($discount, 2),
                'tax_fmt' => number_format($tax, 2),
                'delivery_fee_fmt' => '0.00',
                'grand_total_fmt' => number_format($grand, 2),
                'paid_fmt' => number_format($paid, 2),
                'change_fmt' => number_format($change, 2),
                'remaining_fmt' => number_format(max(0.0, $grand - $paid), 2),
                'amount_in_words' => $this->amountInWordsArabic($grand, $store['currency']),
            ],
            'codes' => [
                'qr_data_uri' => '',
                'qr_payload' => '',
                'barcode_value' => $docNo,
                'barcode_data_uri' => '',
            ],
        ];

        return $this->attachCodes($data, $templateConfig);
    }

    /**
     * @param  array<string, mixed>  $store
     * @param  array<string, mixed>|null  $templateConfig
     * @return array<string, mixed>
     */
    private function buildSampleReport(string $documentType, array $store, Carbon $now, ?array $templateConfig): array
    {
        $isZ = $documentType === 'z_report';
        $sym = $store['currency_symbol'];

        $data = [
            'document_type' => $documentType,
            'is_report' => true,
            'store' => $store,
            'document' => [
                'number' => $isZ ? 'SH-20261228-01' : 'RPT-202612-01',
                'title_ar' => $isZ ? 'تقرير إغلاق الوردية (Z-Report)' : 'التقرير المالي الشامل للأداء',
                'title_en' => $isZ ? 'Shift Z-Report' : 'Comprehensive Financial Report',
                'subtitle' => $isZ ? 'ملخص النقدية والمبيعات والمرتجعات للوردية' : 'ملخص الإيرادات والمصروفات وصافي الربح',
                'period' => $isZ
                    ? ($now->copy()->subHours(8)->format('Y-m-d H:i') . ' إلى ' . $now->format('Y-m-d H:i'))
                    : ('من ' . $now->copy()->startOfMonth()->format('Y-m-d') . ' إلى ' . $now->format('Y-m-d')),
                'date' => $now->format('Y-m-d'),
                'time' => $now->format('H:i'),
                'timestamp_iso' => $now->toIso8601String(),
                'status' => $isZ ? 'closed' : 'generated',
                'status_label' => $isZ ? 'مغلقة ومطابقة' : 'تقرير رسمي',
                'cashier' => 'محمد السعيد',
                'branch' => 'الفرع الرئيسي - العليا',
                'shift' => $isZ ? 'SH-20261228-01' : '',
                'payment_method_label' => '',
                'reference_number' => '',
                'notes' => 'تمت مطابقة العهدة النقدية بنجاح دون فروقات جوهرية.',
                'terms' => '',
                'public_url' => '',
            ],
            'party' => ['label' => '', 'name' => '', 'phone' => '', 'address' => '', 'tax_number' => ''],
            'items' => [],
            'kpis' => $isZ ? [
                ['label' => 'الرصيد الافتتاحي', 'value' => "500.00 {$sym}", 'hint' => 'بداية الوردية', 'tone' => 'neutral'],
                ['label' => 'إجمالي المبيعات', 'value' => "6,420.50 {$sym}", 'hint' => '42 فاتورة', 'tone' => 'success'],
                ['label' => 'إجمالي المرتجعات', 'value' => "180.00 {$sym}", 'hint' => '2 مرتجع', 'tone' => 'danger'],
                ['label' => 'النقدي المتوقع بالدرج', 'value' => "3,890.50 {$sym}", 'hint' => 'فرق: 0.00', 'tone' => 'primary'],
            ] : [
                ['label' => 'صافي المبيعات', 'value' => "148,520.00 {$sym}", 'hint' => '+14% عن الشهر السابق', 'tone' => 'success'],
                ['label' => 'تكلفة البضاعة', 'value' => "96,430.00 {$sym}", 'hint' => 'هامش مجمل 35%', 'tone' => 'neutral'],
                ['label' => 'المصروفات التشغيلية', 'value' => "18,250.00 {$sym}", 'hint' => 'رواتب وإيجار', 'tone' => 'danger'],
                ['label' => 'صافي الربح', 'value' => "33,840.00 {$sym}", 'hint' => '22.8% من الإيراد', 'tone' => 'primary'],
            ],
            'report_columns' => $isZ ? [
                ['key' => 'method', 'label' => 'طريقة الدفع', 'align' => 'right'],
                ['key' => 'count', 'label' => 'عدد العمليات', 'align' => 'center'],
                ['key' => 'amount', 'label' => 'الإجمالي', 'align' => 'left'],
            ] : [
                ['key' => 'item', 'label' => 'البند المالي', 'align' => 'right'],
                ['key' => 'count', 'label' => 'العدد / النسبة', 'align' => 'center'],
                ['key' => 'amount', 'label' => 'القيمة', 'align' => 'left'],
            ],
            'report_rows' => $isZ ? [
                ['method' => 'نقدي (Cash)', 'count' => '24', 'amount' => "3,570.50 {$sym}"],
                ['method' => 'مدى / بطاقة (Card)', 'count' => '15', 'amount' => "2,450.00 {$sym}"],
                ['method' => 'تحويل بنكي / محفظة', 'count' => '3', 'amount' => "400.00 {$sym}"],
                ['method' => 'المرتجعات النقدية', 'count' => '2', 'amount' => "-180.00 {$sym}"],
            ] : [
                ['item' => 'مبيعات نقاط البيع (POS)', 'count' => '68%', 'amount' => "101,000.00 {$sym}"],
                ['item' => 'مبيعات الجملة والفواتير الضريبية', 'count' => '24%', 'amount' => "35,640.00 {$sym}"],
                ['item' => 'مبيعات المتجر الإلكتروني', 'count' => '8%', 'amount' => "11,880.00 {$sym}"],
                ['item' => 'المصروفات الإدارية والرواتب', 'count' => '12.3%', 'amount' => "-18,250.00 {$sym}"],
            ],
            'report_sections' => [],
            'totals' => [
                'currency' => $store['currency'],
                'currency_symbol' => $sym,
                'subtotal' => 0.0,
                'discount' => 0.0,
                'tax' => 0.0,
                'delivery_fee' => 0.0,
                'grand_total' => 0.0,
                'paid' => 0.0,
                'change' => 0.0,
                'remaining' => 0.0,
                'subtotal_fmt' => '0.00',
                'discount_fmt' => '0.00',
                'tax_fmt' => '0.00',
                'delivery_fee_fmt' => '0.00',
                'grand_total_fmt' => '0.00',
                'paid_fmt' => '0.00',
                'change_fmt' => '0.00',
                'remaining_fmt' => '0.00',
                'amount_in_words' => '',
            ],
            'codes' => [
                'qr_data_uri' => '',
                'qr_payload' => '',
                'barcode_value' => $isZ ? 'SH-20261228-01' : '',
                'barcode_data_uri' => '',
            ],
        ];

        return $this->attachCodes($data, $templateConfig);
    }

    /**
     * @param  array<string, mixed>  $store
     * @return array<string, mixed>
     */
    private function buildSalesInvoiceData(string $documentType, int $id, Tenant $tenant, array $store): array
    {
        $invoice = SalesInvoice::withoutGlobalScopes()
            ->with(['items', 'cashier', 'shift'])
            ->where('tenant_id', $tenant->id)
            ->findOrFail($id);

        $customer = null;
        if (!empty($invoice->customer_id)) {
            $customer = Customer::withoutGlobalScopes()
                ->where('tenant_id', $tenant->id)
                ->find($invoice->customer_id);
        }

        $items = [];
        $idx = 1;
        foreach ($invoice->items as $item) {
            $items[] = [
                'index' => $idx++,
                'name' => (string) $item->product_name,
                'sku' => (string) ($item->sku ?? ''),
                'barcode' => (string) ($item->barcode ?? ''),
                'unit' => (string) ($item->unit_name ?? 'قطعة'),
                'qty' => (float) $item->quantity,
                'qty_fmt' => $this->formatQty((float) $item->quantity),
                'unit_price' => (float) $item->unit_price,
                'unit_price_fmt' => number_format((float) $item->unit_price, 2),
                'discount' => (float) ($item->discount_amount ?? 0),
                'discount_fmt' => number_format((float) ($item->discount_amount ?? 0), 2),
                'tax' => (float) ($item->tax_amount ?? 0),
                'tax_fmt' => number_format((float) ($item->tax_amount ?? 0), 2),
                'total' => (float) ($item->total_price ?? 0),
                'total_fmt' => number_format((float) ($item->total_price ?? 0), 2),
                'notes' => '',
            ];
        }

        $createdAt = $invoice->created_at ? Carbon::parse($invoice->created_at) : Carbon::now();
        $grand = (float) ($invoice->total_net ?? 0);
        $tax = (float) ($invoice->tax_amount ?? 0);
        $publicUrl = '';
        if (method_exists($invoice, 'ensurePublicToken')) {
            try {
                $token = (string) $invoice->ensurePublicToken();
                if ($token !== '') {
                    $publicUrl = url('/api/public/invoices/' . $token . '.pdf');
                }
            } catch (\Throwable) {
                $publicUrl = '';
            }
        } elseif (!empty($invoice->public_token)) {
            $publicUrl = url('/api/public/invoices/' . $invoice->public_token . '.pdf');
        }

        return [
            'document_type' => $documentType,
            'is_report' => false,
            'store' => $store,
            'document' => [
                'number' => (string) $invoice->invoice_no,
                'title_ar' => $documentType === 'pos_receipt' ? 'إيصال مبيعات ضريبي مبسط' : 'فاتورة ضريبية',
                'title_en' => $documentType === 'pos_receipt' ? 'Simplified Tax Receipt' : 'Tax Invoice',
                'subtitle' => '',
                'period' => '',
                'date' => $createdAt->format('Y-m-d'),
                'time' => $createdAt->format('H:i'),
                'timestamp_iso' => $createdAt->toIso8601String(),
                'status' => (string) ($invoice->status ?? 'completed'),
                'status_label' => $this->statusLabel((string) ($invoice->status ?? 'completed')),
                'cashier' => (string) ($invoice->cashier?->name ?? 'كاشير'),
                'branch' => (string) ($invoice->branch_name ?? 'الفرع الرئيسي'),
                'shift' => (string) ($invoice->shift?->shift_number ?? ''),
                'payment_method_label' => $this->paymentMethodLabel((string) ($invoice->payment_method ?? 'cash')),
                'reference_number' => '',
                'notes' => (string) ($invoice->notes ?? ''),
                'terms' => $store['default_terms'],
                'public_url' => $publicUrl,
            ],
            'party' => [
                'label' => 'العميل',
                'name' => (string) ($invoice->client_name ?: ($customer?->name ?? 'عميل نقدي يومي')),
                'phone' => (string) ($invoice->client_phone ?: ($customer?->phone_1 ?? '')),
                'address' => (string) ($customer?->address ?? ''),
                'tax_number' => (string) ($customer?->national_id ?? ''),
            ],
            'maintenance' => null,
            'items' => $items,
            'kpis' => [],
            'report_columns' => [],
            'report_rows' => [],
            'report_sections' => [],
            'totals' => [
                'currency' => $store['currency'],
                'currency_symbol' => $store['currency_symbol'],
                'subtotal' => (float) ($invoice->subtotal ?? 0),
                'discount' => (float) ($invoice->discount_amount ?? 0),
                'tax' => $tax,
                'delivery_fee' => (float) ($invoice->delivery_fee ?? 0),
                'grand_total' => $grand,
                'paid' => (float) ($invoice->paid_amount ?? 0),
                'change' => (float) ($invoice->change_amount ?? 0),
                'remaining' => (float) ($invoice->remaining_amount ?? 0),
                'subtotal_fmt' => number_format((float) ($invoice->subtotal ?? 0), 2),
                'discount_fmt' => number_format((float) ($invoice->discount_amount ?? 0), 2),
                'tax_fmt' => number_format($tax, 2),
                'delivery_fee_fmt' => number_format((float) ($invoice->delivery_fee ?? 0), 2),
                'grand_total_fmt' => number_format($grand, 2),
                'paid_fmt' => number_format((float) ($invoice->paid_amount ?? 0), 2),
                'change_fmt' => number_format((float) ($invoice->change_amount ?? 0), 2),
                'remaining_fmt' => number_format((float) ($invoice->remaining_amount ?? 0), 2),
                'amount_in_words' => $this->amountInWordsArabic($grand, $store['currency']),
            ],
            'codes' => [
                'qr_data_uri' => '',
                'qr_payload' => '',
                'barcode_value' => (string) $invoice->invoice_no,
                'barcode_data_uri' => '',
            ],
        ];
    }

    /**
     * @param  array<string, mixed>  $store
     * @return array<string, mixed>
     */
    private function buildSalesReturnData(int $id, Tenant $tenant, array $store): array
    {
        $ret = SalesReturnsInvoice::withoutGlobalScopes()
            ->with(['items', 'cashier', 'shift', 'originalInvoice'])
            ->where('tenant_id', $tenant->id)
            ->findOrFail($id);

        $items = [];
        $idx = 1;
        foreach ($ret->items as $item) {
            $items[] = [
                'index' => $idx++,
                'name' => (string) $item->product_name,
                'sku' => '',
                'barcode' => '',
                'unit' => (string) ($item->unit_name ?? 'قطعة'),
                'qty' => (float) $item->quantity,
                'qty_fmt' => $this->formatQty((float) $item->quantity),
                'unit_price' => (float) $item->unit_price,
                'unit_price_fmt' => number_format((float) $item->unit_price, 2),
                'discount' => 0.0,
                'discount_fmt' => '0.00',
                'tax' => 0.0,
                'tax_fmt' => '0.00',
                'total' => (float) ($item->refund_amount ?? 0),
                'total_fmt' => number_format((float) ($item->refund_amount ?? 0), 2),
                'notes' => (string) ($item->condition === 'damaged' ? 'تالف' : ''),
            ];
        }

        $createdAt = $ret->created_at ? Carbon::parse($ret->created_at) : Carbon::now();
        $grand = (float) ($ret->net_refund ?? 0);

        return [
            'document_type' => 'sales_return',
            'is_report' => false,
            'store' => $store,
            'document' => [
                'number' => (string) $ret->return_no,
                'title_ar' => 'إشعار دائن / مرتجع مبيعات',
                'title_en' => 'Sales Return / Credit Note',
                'subtitle' => '',
                'period' => '',
                'date' => $createdAt->format('Y-m-d'),
                'time' => $createdAt->format('H:i'),
                'timestamp_iso' => $createdAt->toIso8601String(),
                'status' => (string) ($ret->status ?? 'completed'),
                'status_label' => $this->statusLabel((string) ($ret->status ?? 'completed')),
                'cashier' => (string) ($ret->cashier?->name ?? 'كاشير'),
                'branch' => (string) ($ret->warehouse_name ?? 'الفرع الرئيسي'),
                'shift' => (string) ($ret->shift?->shift_number ?? ''),
                'payment_method_label' => $this->paymentMethodLabel((string) ($ret->refund_method ?? 'cash')),
                'reference_number' => (string) ($ret->original_invoice_no ?? $ret->originalInvoice?->invoice_no ?? ''),
                'notes' => (string) ($ret->reason ?? ''),
                'terms' => $store['default_terms'],
                'public_url' => '',
            ],
            'party' => [
                'label' => 'العميل',
                'name' => (string) ($ret->client_name ?: 'عميل نقدي'),
                'phone' => '',
                'address' => '',
                'tax_number' => '',
            ],
            'maintenance' => null,
            'items' => $items,
            'kpis' => [],
            'report_columns' => [],
            'report_rows' => [],
            'report_sections' => [],
            'totals' => [
                'currency' => $store['currency'],
                'currency_symbol' => $store['currency_symbol'],
                'subtotal' => (float) ($ret->subtotal ?? 0),
                'discount' => (float) ($ret->discount_reverted ?? 0),
                'tax' => (float) ($ret->tax_reverted ?? 0),
                'delivery_fee' => 0.0,
                'grand_total' => $grand,
                'paid' => $grand,
                'change' => 0.0,
                'remaining' => 0.0,
                'subtotal_fmt' => number_format((float) ($ret->subtotal ?? 0), 2),
                'discount_fmt' => number_format((float) ($ret->discount_reverted ?? 0), 2),
                'tax_fmt' => number_format((float) ($ret->tax_reverted ?? 0), 2),
                'delivery_fee_fmt' => '0.00',
                'grand_total_fmt' => number_format($grand, 2),
                'paid_fmt' => number_format($grand, 2),
                'change_fmt' => '0.00',
                'remaining_fmt' => '0.00',
                'amount_in_words' => $this->amountInWordsArabic($grand, $store['currency']),
            ],
            'codes' => [
                'qr_data_uri' => '',
                'qr_payload' => '',
                'barcode_value' => (string) $ret->return_no,
                'barcode_data_uri' => '',
            ],
        ];
    }

    /**
     * @param  array<string, mixed>  $store
     * @return array<string, mixed>
     */
    private function buildPurchaseInvoiceData(int $id, Tenant $tenant, array $store): array
    {
        $purchase = PurchaseInvoice::withoutGlobalScopes()
            ->with(['items.product', 'supplier', 'warehouse', 'creator'])
            ->where('tenant_id', $tenant->id)
            ->findOrFail($id);

        $items = [];
        $idx = 1;
        foreach ($purchase->items as $item) {
            $items[] = [
                'index' => $idx++,
                'name' => (string) ($item->product?->name ?? 'صنف #' . $item->product_id),
                'sku' => (string) ($item->product?->sku ?? ''),
                'barcode' => (string) ($item->product?->barcode ?? ''),
                'unit' => (string) ($item->unit_name ?? 'قطعة'),
                'qty' => (float) $item->quantity,
                'qty_fmt' => $this->formatQty((float) $item->quantity),
                'unit_price' => (float) $item->unit_price,
                'unit_price_fmt' => number_format((float) $item->unit_price, 2),
                'discount' => 0.0,
                'discount_fmt' => '0.00',
                'tax' => 0.0,
                'tax_fmt' => '0.00',
                'total' => (float) $item->subtotal,
                'total_fmt' => number_format((float) $item->subtotal, 2),
                'notes' => $item->batch_number ? ('تشغيلة: ' . $item->batch_number) : '',
            ];
        }

        $date = $purchase->invoice_date ? Carbon::parse($purchase->invoice_date) : ($purchase->created_at ? Carbon::parse($purchase->created_at) : Carbon::now());
        $grand = (float) $purchase->total_amount;

        return [
            'document_type' => 'purchase_invoice',
            'is_report' => false,
            'store' => $store,
            'document' => [
                'number' => (string) $purchase->invoice_number,
                'title_ar' => 'فاتورة مشتريات',
                'title_en' => 'Purchase Invoice',
                'subtitle' => '',
                'period' => '',
                'date' => $date->format('Y-m-d'),
                'time' => $purchase->created_at ? Carbon::parse($purchase->created_at)->format('H:i') : '',
                'timestamp_iso' => $date->toIso8601String(),
                'status' => (string) ($purchase->payment_status ?? 'credit'),
                'status_label' => $this->statusLabel((string) ($purchase->payment_status ?? 'credit')),
                'cashier' => (string) ($purchase->creator?->name ?? ''),
                'branch' => (string) ($purchase->warehouse?->name ?? 'المخزن الرئيسي'),
                'shift' => '',
                'payment_method_label' => $this->paymentMethodLabel((string) ($purchase->payment_method ?? $purchase->payment_status ?? 'credit')),
                'reference_number' => '',
                'notes' => (string) ($purchase->notes ?? ''),
                'terms' => $store['default_terms'],
                'public_url' => '',
            ],
            'party' => [
                'label' => 'المورد',
                'name' => (string) ($purchase->supplier?->name ?? 'مورد عام'),
                'phone' => (string) ($purchase->supplier?->phone ?? ''),
                'address' => (string) ($purchase->supplier?->address ?? ''),
                'tax_number' => (string) ($purchase->supplier?->tax_number ?? ''),
            ],
            'maintenance' => null,
            'items' => $items,
            'kpis' => [],
            'report_columns' => [],
            'report_rows' => [],
            'report_sections' => [],
            'totals' => [
                'currency' => $store['currency'],
                'currency_symbol' => $store['currency_symbol'],
                'subtotal' => (float) $purchase->subtotal,
                'discount' => (float) $purchase->discount_amount,
                'tax' => (float) $purchase->tax_amount,
                'delivery_fee' => (float) $purchase->shipping_cost,
                'grand_total' => $grand,
                'paid' => (float) $purchase->paid_amount,
                'change' => 0.0,
                'remaining' => (float) $purchase->remaining_amount,
                'subtotal_fmt' => number_format((float) $purchase->subtotal, 2),
                'discount_fmt' => number_format((float) $purchase->discount_amount, 2),
                'tax_fmt' => number_format((float) $purchase->tax_amount, 2),
                'delivery_fee_fmt' => number_format((float) $purchase->shipping_cost, 2),
                'grand_total_fmt' => number_format($grand, 2),
                'paid_fmt' => number_format((float) $purchase->paid_amount, 2),
                'change_fmt' => '0.00',
                'remaining_fmt' => number_format((float) $purchase->remaining_amount, 2),
                'amount_in_words' => $this->amountInWordsArabic($grand, $store['currency']),
            ],
            'codes' => [
                'qr_data_uri' => '',
                'qr_payload' => '',
                'barcode_value' => (string) $purchase->invoice_number,
                'barcode_data_uri' => '',
            ],
        ];
    }

    /**
     * @param  array<string, mixed>  $store
     * @return array<string, mixed>
     */
    private function buildPurchaseReturnData(int $id, Tenant $tenant, array $store): array
    {
        $ret = PurchaseReturn::withoutGlobalScopes()
            ->with(['items.product', 'supplier', 'warehouse', 'invoice', 'creator'])
            ->where('tenant_id', $tenant->id)
            ->findOrFail($id);

        $items = [];
        $idx = 1;
        foreach ($ret->items as $item) {
            $items[] = [
                'index' => $idx++,
                'name' => (string) ($item->product?->name ?? 'صنف #' . $item->product_id),
                'sku' => (string) ($item->product?->sku ?? ''),
                'barcode' => (string) ($item->product?->barcode ?? ''),
                'unit' => (string) ($item->unit_name ?? 'قطعة'),
                'qty' => (float) $item->quantity,
                'qty_fmt' => $this->formatQty((float) $item->quantity),
                'unit_price' => (float) $item->unit_price,
                'unit_price_fmt' => number_format((float) $item->unit_price, 2),
                'discount' => 0.0,
                'discount_fmt' => '0.00',
                'tax' => 0.0,
                'tax_fmt' => '0.00',
                'total' => (float) $item->subtotal,
                'total_fmt' => number_format((float) $item->subtotal, 2),
                'notes' => '',
            ];
        }

        $date = $ret->return_date ? Carbon::parse($ret->return_date) : Carbon::now();
        $grand = (float) $ret->total_amount;

        return [
            'document_type' => 'purchase_return',
            'is_report' => false,
            'store' => $store,
            'document' => [
                'number' => (string) $ret->return_number,
                'title_ar' => 'مرتجع مشتريات',
                'title_en' => 'Purchase Return',
                'subtitle' => '',
                'period' => '',
                'date' => $date->format('Y-m-d'),
                'time' => $ret->created_at ? Carbon::parse($ret->created_at)->format('H:i') : '',
                'timestamp_iso' => $date->toIso8601String(),
                'status' => (string) ($ret->refund_status ?? 'completed'),
                'status_label' => $this->statusLabel((string) ($ret->refund_status ?? 'completed')),
                'cashier' => (string) ($ret->creator?->name ?? ''),
                'branch' => (string) ($ret->warehouse?->name ?? 'المخزن الرئيسي'),
                'shift' => '',
                'payment_method_label' => $this->paymentMethodLabel((string) ($ret->refund_method ?? 'credit_balance')),
                'reference_number' => (string) ($ret->invoice?->invoice_number ?? ''),
                'notes' => (string) ($ret->notes ?? ''),
                'terms' => $store['default_terms'],
                'public_url' => '',
            ],
            'party' => [
                'label' => 'المورد',
                'name' => (string) ($ret->supplier?->name ?? 'مورد عام'),
                'phone' => (string) ($ret->supplier?->phone ?? ''),
                'address' => (string) ($ret->supplier?->address ?? ''),
                'tax_number' => (string) ($ret->supplier?->tax_number ?? ''),
            ],
            'maintenance' => null,
            'items' => $items,
            'kpis' => [],
            'report_columns' => [],
            'report_rows' => [],
            'report_sections' => [],
            'totals' => [
                'currency' => $store['currency'],
                'currency_symbol' => $store['currency_symbol'],
                'subtotal' => $grand,
                'discount' => 0.0,
                'tax' => 0.0,
                'delivery_fee' => 0.0,
                'grand_total' => $grand,
                'paid' => $grand,
                'change' => 0.0,
                'remaining' => 0.0,
                'subtotal_fmt' => number_format($grand, 2),
                'discount_fmt' => '0.00',
                'tax_fmt' => '0.00',
                'delivery_fee_fmt' => '0.00',
                'grand_total_fmt' => number_format($grand, 2),
                'paid_fmt' => number_format($grand, 2),
                'change_fmt' => '0.00',
                'remaining_fmt' => '0.00',
                'amount_in_words' => $this->amountInWordsArabic($grand, $store['currency']),
            ],
            'codes' => [
                'qr_data_uri' => '',
                'qr_payload' => '',
                'barcode_value' => (string) $ret->return_number,
                'barcode_data_uri' => '',
            ],
        ];
    }

    /**
     * @param  array<string, mixed>  $store
     * @return array<string, mixed>
     */
    private function buildQuotationData(int $id, Tenant $tenant, array $store): array
    {
        $quote = PriceQuotation::withoutGlobalScopes()
            ->with(['items.product', 'customer', 'creator'])
            ->where('tenant_id', $tenant->id)
            ->findOrFail($id);

        $items = [];
        $idx = 1;
        foreach ($quote->items as $item) {
            $items[] = [
                'index' => $idx++,
                'name' => (string) $item->product_name,
                'sku' => (string) ($item->product?->sku ?? ''),
                'barcode' => (string) ($item->product?->barcode ?? ''),
                'unit' => (string) ($item->unit_name ?? 'قطعة'),
                'qty' => (float) $item->quantity,
                'qty_fmt' => $this->formatQty((float) $item->quantity),
                'unit_price' => (float) $item->unit_price,
                'unit_price_fmt' => number_format((float) $item->unit_price, 2),
                'discount' => (float) $item->discount_amount,
                'discount_fmt' => number_format((float) $item->discount_amount, 2),
                'tax' => (float) $item->tax_amount,
                'tax_fmt' => number_format((float) $item->tax_amount, 2),
                'total' => (float) $item->total_amount,
                'total_fmt' => number_format((float) $item->total_amount, 2),
                'notes' => (string) ($item->notes ?? ''),
            ];
        }

        $date = $quote->issue_date ? Carbon::parse($quote->issue_date) : ($quote->created_at ? Carbon::parse($quote->created_at) : Carbon::now());
        $grand = (float) $quote->total_amount;

        return [
            'document_type' => 'quotation',
            'is_report' => false,
            'store' => $store,
            'document' => [
                'number' => (string) $quote->quote_number,
                'title_ar' => 'عرض سعر',
                'title_en' => 'Price Quotation',
                'subtitle' => '',
                'period' => $quote->valid_until ? ('صالح حتى: ' . Carbon::parse($quote->valid_until)->format('Y-m-d')) : '',
                'date' => $date->format('Y-m-d'),
                'time' => $quote->created_at ? Carbon::parse($quote->created_at)->format('H:i') : '',
                'timestamp_iso' => $date->toIso8601String(),
                'status' => (string) ($quote->status ?? 'draft'),
                'status_label' => $this->statusLabel((string) ($quote->status ?? 'draft')),
                'cashier' => (string) ($quote->creator?->name ?? ''),
                'branch' => 'الإدارة العامة',
                'shift' => '',
                'payment_method_label' => '',
                'reference_number' => '',
                'notes' => (string) ($quote->notes ?? ''),
                'terms' => (string) ($quote->terms_conditions ?: $store['default_terms']),
                'public_url' => '',
            ],
            'party' => [
                'label' => 'العميل',
                'name' => (string) ($quote->customer_name ?: ($quote->customer?->name ?? 'عميل')),
                'phone' => (string) ($quote->customer_phone ?: ($quote->customer?->phone_1 ?? '')),
                'address' => (string) ($quote->customer?->address ?? ''),
                'tax_number' => '',
            ],
            'maintenance' => null,
            'items' => $items,
            'kpis' => [],
            'report_columns' => [],
            'report_rows' => [],
            'report_sections' => [],
            'totals' => [
                'currency' => $store['currency'],
                'currency_symbol' => $store['currency_symbol'],
                'subtotal' => (float) $quote->subtotal,
                'discount' => (float) $quote->discount_amount,
                'tax' => (float) $quote->tax_amount,
                'delivery_fee' => 0.0,
                'grand_total' => $grand,
                'paid' => 0.0,
                'change' => 0.0,
                'remaining' => 0.0,
                'subtotal_fmt' => number_format((float) $quote->subtotal, 2),
                'discount_fmt' => number_format((float) $quote->discount_amount, 2),
                'tax_fmt' => number_format((float) $quote->tax_amount, 2),
                'delivery_fee_fmt' => '0.00',
                'grand_total_fmt' => number_format($grand, 2),
                'paid_fmt' => '0.00',
                'change_fmt' => '0.00',
                'remaining_fmt' => '0.00',
                'amount_in_words' => $this->amountInWordsArabic($grand, $store['currency']),
            ],
            'codes' => [
                'qr_data_uri' => '',
                'qr_payload' => '',
                'barcode_value' => (string) $quote->quote_number,
                'barcode_data_uri' => '',
            ],
        ];
    }

    /**
     * @param  array<string, mixed>  $store
     * @return array<string, mixed>
     */
    private function buildMaintenanceData(int $id, Tenant $tenant, array $store): array
    {
        $ticket = MaintenanceTicket::withoutGlobalScopes()
            ->with(['partsUsed', 'customer', 'technician', 'creator'])
            ->where('tenant_id', $tenant->id)
            ->findOrFail($id);

        $items = [];
        $idx = 1;
        foreach ($ticket->partsUsed as $part) {
            $items[] = [
                'index' => $idx++,
                'name' => (string) $part->part_name,
                'sku' => (string) ($part->part_number ?? ''),
                'barcode' => '',
                'unit' => 'قطعة',
                'qty' => (float) $part->quantity,
                'qty_fmt' => $this->formatQty((float) $part->quantity),
                'unit_price' => (float) $part->unit_price,
                'unit_price_fmt' => number_format((float) $part->unit_price, 2),
                'discount' => 0.0,
                'discount_fmt' => '0.00',
                'tax' => 0.0,
                'tax_fmt' => '0.00',
                'total' => (float) $part->subtotal_price,
                'total_fmt' => number_format((float) $part->subtotal_price, 2),
                'notes' => (string) ($part->notes ?? ''),
            ];
        }

        if ((float) $ticket->labor_cost > 0) {
            $items[] = [
                'index' => $idx++,
                'name' => 'أجور الفحص والصيانة والعمل اليدوي',
                'sku' => 'LABOR',
                'barcode' => '',
                'unit' => 'خدمة',
                'qty' => 1.0,
                'qty_fmt' => '1',
                'unit_price' => (float) $ticket->labor_cost,
                'unit_price_fmt' => number_format((float) $ticket->labor_cost, 2),
                'discount' => 0.0,
                'discount_fmt' => '0.00',
                'tax' => 0.0,
                'tax_fmt' => '0.00',
                'total' => (float) $ticket->labor_cost,
                'total_fmt' => number_format((float) $ticket->labor_cost, 2),
                'notes' => '',
            ];
        }

        $createdAt = $ticket->created_at ? Carbon::parse($ticket->created_at) : Carbon::now();
        $grand = (float) ($ticket->total_price > 0 ? $ticket->total_price : $ticket->cost_estimate);
        $paid = (float) $ticket->paid_amount;

        return [
            'document_type' => 'maintenance_receipt',
            'is_report' => false,
            'store' => $store,
            'document' => [
                'number' => (string) $ticket->ticket_number,
                'title_ar' => 'إيصال استلام صيانة',
                'title_en' => 'Maintenance Intake Receipt',
                'subtitle' => '',
                'period' => $ticket->warranty_duration_days > 0 ? ("ضمان الصيانة: {$ticket->warranty_duration_days} يوماً") : '',
                'date' => $createdAt->format('Y-m-d'),
                'time' => $createdAt->format('H:i'),
                'timestamp_iso' => $createdAt->toIso8601String(),
                'status' => (string) $ticket->status,
                'status_label' => $this->statusLabel((string) $ticket->status),
                'cashier' => (string) ($ticket->creator?->name ?? ''),
                'branch' => 'قسم الصيانة',
                'shift' => '',
                'payment_method_label' => '',
                'reference_number' => (string) ($ticket->serial_number ?? ''),
                'notes' => (string) ($ticket->notes ?? $ticket->physical_condition_notes ?? ''),
                'terms' => $store['default_terms'] ?: 'المركز غير مسؤول عن الأجهزة التي لم تُستلم خلال 30 يوماً من تاريخ الإشعار بالجاهزية.',
                'public_url' => '',
            ],
            'party' => [
                'label' => 'العميل',
                'name' => (string) $ticket->customer_name,
                'phone' => (string) $ticket->customer_phone,
                'address' => (string) ($ticket->customer?->address ?? ''),
                'tax_number' => '',
            ],
            'maintenance' => [
                'device' => trim("{$ticket->brand} {$ticket->model}"),
                'serial' => (string) ($ticket->serial_number ?? ''),
                'color' => (string) ($ticket->color ?? ''),
                'accessories' => is_array($ticket->accessories_received) ? $ticket->accessories_received : [],
                'reported_fault' => (string) $ticket->reported_fault,
                'diagnosis' => (string) ($ticket->diagnosis_notes ?? ''),
                'technician' => (string) ($ticket->technician_name ?: ($ticket->technician?->name ?? '')),
                'warranty_days' => (int) $ticket->warranty_duration_days,
            ],
            'items' => $items,
            'kpis' => [],
            'report_columns' => [],
            'report_rows' => [],
            'report_sections' => [],
            'totals' => [
                'currency' => $store['currency'],
                'currency_symbol' => $store['currency_symbol'],
                'subtotal' => $grand,
                'discount' => 0.0,
                'tax' => 0.0,
                'delivery_fee' => 0.0,
                'grand_total' => $grand,
                'paid' => $paid,
                'change' => 0.0,
                'remaining' => max(0.0, $grand - $paid),
                'subtotal_fmt' => number_format($grand, 2),
                'discount_fmt' => '0.00',
                'tax_fmt' => '0.00',
                'delivery_fee_fmt' => '0.00',
                'grand_total_fmt' => number_format($grand, 2),
                'paid_fmt' => number_format($paid, 2),
                'change_fmt' => '0.00',
                'remaining_fmt' => number_format(max(0.0, $grand - $paid), 2),
                'amount_in_words' => $this->amountInWordsArabic($grand, $store['currency']),
            ],
            'codes' => [
                'qr_data_uri' => '',
                'qr_payload' => '',
                'barcode_value' => (string) $ticket->ticket_number,
                'barcode_data_uri' => '',
            ],
        ];
    }

    /**
     * @param  array<string, mixed>  $store
     * @return array<string, mixed>
     */
    private function buildShiftZReportData(int $id, Tenant $tenant, array $store): array
    {
        $shift = CashierShift::withoutGlobalScopes()
            ->with(['invoices', 'returnInvoices', 'user'])
            ->where('tenant_id', $tenant->id)
            ->findOrFail($id);

        $sym = $store['currency_symbol'];
        $invoices = $shift->invoices->where('status', '!=', 'voided');
        $returns = $shift->returnInvoices;

        $totalSales = (float) $invoices->sum('total_net');
        $totalReturns = (float) $returns->sum('net_refund');
        $opening = (float) $shift->opening_balance;
        $closing = (float) ($shift->closing_balance ?? ($opening + $totalSales - $totalReturns));
        $variance = (float) ($shift->cash_variance ?? 0);

        $byMethod = $invoices->groupBy(fn ($inv) => (string) ($inv->payment_method ?: 'cash'));
        $rows = [];
        foreach ($byMethod as $method => $group) {
            $rows[] = [
                'method' => $this->paymentMethodLabel($method),
                'count' => (string) $group->count(),
                'amount' => number_format((float) $group->sum('total_net'), 2) . ' ' . $sym,
            ];
        }
        if ($totalReturns > 0) {
            $rows[] = [
                'method' => 'مرتجعات المبيعات',
                'count' => (string) $returns->count(),
                'amount' => '-' . number_format($totalReturns, 2) . ' ' . $sym,
            ];
        }

        $opened = $shift->opened_at ? Carbon::parse($shift->opened_at) : Carbon::now();
        $closed = $shift->closed_at ? Carbon::parse($shift->closed_at) : Carbon::now();

        return [
            'document_type' => 'z_report',
            'is_report' => true,
            'store' => $store,
            'document' => [
                'number' => (string) $shift->shift_number,
                'title_ar' => 'تقرير إغلاق الوردية (Z-Report)',
                'title_en' => 'Shift Z-Report',
                'subtitle' => 'كشف ملخص الوردية ومطابقة الصندوق',
                'period' => $opened->format('Y-m-d H:i') . ' ← ' . $closed->format('Y-m-d H:i'),
                'date' => $closed->format('Y-m-d'),
                'time' => $closed->format('H:i'),
                'timestamp_iso' => $closed->toIso8601String(),
                'status' => (string) $shift->status,
                'status_label' => $this->statusLabel((string) $shift->status),
                'cashier' => (string) ($shift->cashier_name ?: ($shift->user?->name ?? 'كاشير')),
                'branch' => (string) ($shift->branch_name ?? 'الفرع الرئيسي'),
                'shift' => (string) $shift->shift_number,
                'payment_method_label' => '',
                'reference_number' => '',
                'notes' => (string) ($shift->notes ?? ''),
                'terms' => '',
                'public_url' => '',
            ],
            'party' => ['label' => '', 'name' => '', 'phone' => '', 'address' => '', 'tax_number' => ''],
            'items' => [],
            'kpis' => [
                ['label' => 'الرصيد الافتتاحي', 'value' => number_format($opening, 2) . ' ' . $sym, 'hint' => 'بداية الوردية', 'tone' => 'neutral'],
                ['label' => 'إجمالي المبيعات', 'value' => number_format($totalSales, 2) . ' ' . $sym, 'hint' => $invoices->count() . ' فاتورة', 'tone' => 'success'],
                ['label' => 'إجمالي المرتجعات', 'value' => number_format($totalReturns, 2) . ' ' . $sym, 'hint' => $returns->count() . ' مرتجع', 'tone' => 'danger'],
                ['label' => 'الرصيد المتوقع / الفعلي', 'value' => number_format($closing, 2) . ' ' . $sym, 'hint' => 'الفرق: ' . number_format($variance, 2), 'tone' => 'primary'],
            ],
            'report_columns' => [
                ['key' => 'method', 'label' => 'طريقة الدفع', 'align' => 'right'],
                ['key' => 'count', 'label' => 'عدد العمليات', 'align' => 'center'],
                ['key' => 'amount', 'label' => 'الإجمالي', 'align' => 'left'],
            ],
            'report_rows' => $rows,
            'report_sections' => [],
            'totals' => [
                'currency' => $store['currency'],
                'currency_symbol' => $sym,
                'subtotal' => $totalSales,
                'discount' => 0.0,
                'tax' => (float) $invoices->sum('tax_amount'),
                'delivery_fee' => 0.0,
                'grand_total' => $closing,
                'paid' => (float) ($shift->actual_cash_counted ?? $closing),
                'change' => 0.0,
                'remaining' => $variance,
                'subtotal_fmt' => number_format($totalSales, 2),
                'discount_fmt' => '0.00',
                'tax_fmt' => number_format((float) $invoices->sum('tax_amount'), 2),
                'delivery_fee_fmt' => '0.00',
                'grand_total_fmt' => number_format($closing, 2),
                'paid_fmt' => number_format((float) ($shift->actual_cash_counted ?? $closing), 2),
                'change_fmt' => '0.00',
                'remaining_fmt' => number_format($variance, 2),
                'amount_in_words' => '',
            ],
            'codes' => [
                'qr_data_uri' => '',
                'qr_payload' => '',
                'barcode_value' => (string) $shift->shift_number,
                'barcode_data_uri' => '',
            ],
        ];
    }

    /**
     * Build store identity strictly from Tenant + optional TenantStoreProfile with local-only image data URIs.
     *
     * @return array<string, mixed>
     */
    private function buildStoreInfo(Tenant $tenant): array
    {
        $theme = is_array($tenant->theme_settings) ? $tenant->theme_settings : [];
        $profile = null;
        if (Schema::hasTable('tenant_store_profiles')) {
            $profile = DB::table('tenant_store_profiles')->where('tenant_id', $tenant->id)->first();
        }

        $decodeJson = static function (mixed $raw): array {
            if (is_array($raw)) {
                return $raw;
            }
            if (is_string($raw) && $raw !== '') {
                $decoded = json_decode($raw, true);
                if (is_array($decoded)) {
                    return $decoded;
                }
            }

            return [];
        };

        $logos = $profile ? $decodeJson($profile->logos_json ?? null) : [];
        $contact = $profile ? $decodeJson($profile->contact_json ?? null) : [];
        $policies = $profile ? $decodeJson($profile->policies_json ?? null) : [];

        $currency = CurrencyHelper::resolveCode($tenant);
        $currencySymbol = CurrencyHelper::symbol($currency);

        $logoPath = trim((string) (
            $logos['logo_primary']
            ?? $logos['logo_thermal']
            ?? $tenant->logo
            ?? $theme['logo_path']
            ?? $theme['logoUrl']
            ?? $theme['logo_url']
            ?? ''
        ));
        $logoThermalPath = trim((string) ($logos['logo_thermal'] ?? $logoPath));
        $stampPath = trim((string) ($logos['official_stamp'] ?? $theme['stamp_path'] ?? ''));
        $signaturePath = trim((string) ($logos['signature_image'] ?? $theme['signature_path'] ?? ''));

        $city = trim((string) ($contact['city'] ?? ''));
        $baseAddress = trim((string) ($theme['address'] ?? ''));
        $address = $baseAddress !== '' && $city !== '' && !str_contains($baseAddress, $city)
            ? "{$baseAddress} - {$city}"
            : ($baseAddress !== '' ? $baseAddress : $city);

        $logoPrimaryUri = $this->localImageToDataUri($logoPath, (int) $tenant->id);
        $logoThermalUri = $logoThermalPath !== $logoPath
            ? ($this->localImageToDataUri($logoThermalPath, (int) $tenant->id) ?: $logoPrimaryUri)
            : $logoPrimaryUri;

        return [
            'name' => trim((string) ($tenant->name ?: ($theme['systemNameAr'] ?? 'المتجر'))),
            'name_en' => trim((string) ($profile?->store_name_en ?: ($theme['systemNameEn'] ?? $tenant->name ?? ''))),
            'tagline' => trim((string) ($profile?->tagline ?: ($theme['tagline'] ?? ''))),
            'address' => $address,
            'phone' => trim((string) ($tenant->phone ?: ($contact['secondary_phone'] ?? ''))),
            'whatsapp' => trim((string) ($contact['whatsapp_number'] ?? $tenant->phone ?? '')),
            'email' => trim((string) ($contact['support_email'] ?? '')),
            'website' => trim((string) ($theme['website'] ?? '')),
            'tax_number' => trim((string) ($theme['tax_number'] ?? '')),
            'commercial_register' => trim((string) ($theme['commercial_register'] ?? '')),
            'receipt_header' => '',
            'receipt_footer' => trim((string) ($theme['receipt_footer'] ?? $policies['return_policy_summary'] ?? '')),
            'default_terms' => trim((string) ($policies['terms_conditions'] ?? $policies['return_policy_summary'] ?? $policies['return_policy'] ?? '')),
            'currency' => $currency,
            'currency_symbol' => $currencySymbol,
            'vat_rate' => (float) ($tenant->vat_rate ?? 15.0),
            'vat_mode' => (string) ($tenant->vat_mode ?? 'inclusive'),
            'logo_data_uri' => $logoPrimaryUri,
            'logo_thermal_data_uri' => $logoThermalUri,
            'stamp_data_uri' => $this->localImageToDataUri($stampPath, (int) $tenant->id),
            'signature_data_uri' => $this->localImageToDataUri($signaturePath, (int) $tenant->id),
            'primary_color' => trim((string) ($profile?->primary_color ?: ($theme['primaryColor'] ?? $theme['primary_color'] ?? '#0f766e'))),
        ];
    }

    /**
     * Convert a local public storage path to a base64 data URI. Never fetches remote URLs (SSRF-safe).
     */
    private function localImageToDataUri(string $path, ?int $tenantId = null): string
    {
        $path = trim($path);
        if ($path === '') {
            return '';
        }

        if (preg_match('/^data:image\/(?:png|jpeg|jpg|gif|webp|svg\+xml);base64,/i', $path)) {
            return $path;
        }

        // Reject any remote URL scheme to avoid SSRF
        if (preg_match('/^[a-zA-Z][a-zA-Z0-9+\-.]*:\/\//', $path)) {
            // Allow extracting local /api/media/ or /storage/ path only when host matches local app
            $parsed = parse_url($path);
            $localPath = (string) ($parsed['path'] ?? '');
            if (str_contains($localPath, '/api/media/')) {
                $path = substr($localPath, strpos($localPath, '/api/media/') + strlen('/api/media/'));
            } elseif (str_contains($localPath, '/storage/')) {
                $path = substr($localPath, strpos($localPath, '/storage/') + strlen('/storage/'));
            } else {
                return '';
            }
        }

        $relative = ltrim($path, '/');
        if (str_starts_with($relative, 'api/media/')) {
            $relative = substr($relative, strlen('api/media/'));
        } elseif (str_starts_with($relative, 'storage/')) {
            $relative = substr($relative, strlen('storage/'));
        }

        // Block directory traversal
        if ($relative === '' || str_contains($relative, '..') || str_contains($relative, "\0")) {
            return '';
        }

        // Enforce strict tenant storage prefix scoping (MO7I-SEC-014)
        $isAllowedSharedCatalog = str_starts_with($relative, 'catalog/');
        $isAllowedTenantPath = $tenantId !== null && str_starts_with($relative, "tenants/{$tenantId}/");
        if (! $isAllowedSharedCatalog && ! $isAllowedTenantPath) {
            return '';
        }

        $disk = Storage::disk('public');
        if (!$disk->exists($relative)) {
            return '';
        }

        $contents = $disk->get($relative);
        if (!is_string($contents) || $contents === '') {
            return '';
        }

        $ext = strtolower(pathinfo($relative, PATHINFO_EXTENSION));
        $mime = match ($ext) {
            'jpg', 'jpeg' => 'image/jpeg',
            'gif' => 'image/gif',
            'webp' => 'image/webp',
            'svg' => 'image/svg+xml',
            default => 'image/png',
        };

        return 'data:' . $mime . ';base64,' . base64_encode($contents);
    }

    /**
     * Populate QR code and Code128 barcode SVG data URIs according to template codes config.
     *
     * @param  array<string, mixed>  $data
     * @param  array<string, mixed>|null  $templateConfig
     * @return array<string, mixed>
     */
    private function attachCodes(array $data, ?array $templateConfig): array
    {
        $codesConfig = $templateConfig['codes'] ?? [];
        $showQr = (bool) ($codesConfig['show_qr'] ?? !($data['is_report'] ?? false));
        $qrMode = (string) ($codesConfig['qr_mode'] ?? 'auto');
        $qrSize = (int) ($codesConfig['qr_size_px'] ?? 104);
        $showBarcode = (bool) ($codesConfig['show_barcode'] ?? false);

        $qrPayload = '';
        if ($showQr && $qrMode !== 'none') {
            $docType = (string) ($data['document_type'] ?? '');
            $isTaxDoc = in_array($docType, ['pos_receipt', 'sales_invoice', 'sales_return'], true);

            if ($qrMode === 'zatca_tlv' || ($qrMode === 'auto' && $isTaxDoc)) {
                $qrPayload = $this->zatcaQrService->encodeTlv(
                    sellerName: (string) ($data['store']['name'] ?? 'Store'),
                    vatNumber: (string) ($data['store']['tax_number'] ?? ''),
                    timestampIso: (string) ($data['document']['timestamp_iso'] ?? Carbon::now()->toIso8601String()),
                    totalWithVat: number_format((float) ($data['totals']['grand_total'] ?? 0), 2, '.', ''),
                    vatAmount: number_format((float) ($data['totals']['tax'] ?? 0), 2, '.', ''),
                );
            } elseif ($qrMode === 'public_url' && !empty($data['document']['public_url'])) {
                $qrPayload = (string) $data['document']['public_url'];
            } else {
                $qrPayload = (string) ($data['document']['public_url'] ?: ($data['document']['number'] ?? ''));
            }
        }

        $data['codes']['qr_payload'] = $qrPayload;
        $data['codes']['qr_data_uri'] = $qrPayload !== '' ? $this->zatcaQrService->qrSvgDataUri($qrPayload, $qrSize) : '';

        $barcodeVal = (string) ($data['codes']['barcode_value'] ?? ($data['document']['number'] ?? ''));
        $data['codes']['barcode_value'] = $barcodeVal;
        $data['codes']['barcode_data_uri'] = ($showBarcode && $barcodeVal !== '')
            ? $this->barcodeService->code128SvgDataUri($barcodeVal)
            : '';

        return $data;
    }

    private function formatQty(float $qty): string
    {
        return floor($qty) === $qty ? number_format($qty, 0) : rtrim(rtrim(number_format($qty, 3), '0'), '.');
    }

    private function paymentMethodLabel(string $method): string
    {
        return match (strtolower($method)) {
            'cash' => 'نقدي',
            'card', 'visa', 'mada' => 'بطاقة / مدى',
            'mixed' => 'مختلط',
            'credit', 'credit_balance' => 'آجل / رصيد',
            'vodafone_cash', 'wallet' => 'محفظة إلكترونية',
            'instapay', 'bank_transfer' => 'تحويل بنكي',
            'points' => 'نقاط ولاء',
            'client_credit' => 'رصيد عميل',
            'voucher' => 'قسيمة',
            default => $method,
        };
    }

    private function statusLabel(string $status): string
    {
        return match (strtolower($status)) {
            'completed', 'paid' => 'مكتمل',
            'draft' => 'مسودة',
            'suspended' => 'معلق',
            'voided', 'cancelled' => 'ملغي',
            'partially_returned' => 'مرتجع جزئي',
            'fully_returned' => 'مرتجع بالكامل',
            'partial' => 'مدفوع جزئياً',
            'credit', 'unpaid' => 'آجل',
            'sent' => 'مرسل',
            'accepted', 'approved' => 'معتمد',
            'rejected' => 'مرفوض',
            'converted' => 'محول لفاتورة',
            'received' => 'تم الاستلام',
            'diagnosing' => 'قيد الفحص',
            'in_progress' => 'قيد الإصلاح',
            'ready_for_pickup' => 'جاهز للتسليم',
            'delivered' => 'تم التسليم',
            'active' => 'نشط',
            'closed' => 'مغلق',
            'audited' => 'مراجع',
            default => $status,
        };
    }

    private function amountInWordsArabic(float $amount, string $currencyCode): string
    {
        $meta = CurrencyHelper::meta($currencyCode);
        $rounded = round(abs($amount), 2);
        $whole = (int) floor($rounded);
        $fraction = (int) round(($rounded - $whole) * 100);

        $parts = ['فقط ' . number_format($whole) . ' ' . $meta['major_ar']];
        if ($fraction > 0) {
            $parts[] = 'و ' . $fraction . ' ' . $meta['minor_ar'];
        }
        $parts[] = 'لا غير';

        return implode(' ', $parts);
    }
}
