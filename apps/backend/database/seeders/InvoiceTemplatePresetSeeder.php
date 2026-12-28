<?php

declare(strict_types=1);

namespace Database\Seeders;

use App\Models\InvoiceTemplate;
use App\Services\Printing\TemplateConfigSchema;
use Illuminate\Database\Seeder;

class InvoiceTemplatePresetSeeder extends Seeder
{
    public function run(): void
    {
        $presets = [
            // 1. POS Receipt (80mm default + 58mm compact)
            [
                'document_type' => 'pos_receipt',
                'name' => 'إيصال حراري 80مم كلاسيكي',
                'description' => 'قالب كاشير حراري قياسي بعرض 80مم مع رمز ZATCA QR وباركود الفاتورة.',
                'paper_size' => '80mm',
                'orientation' => 'portrait',
                'layout_key' => 'classic',
                'language_mode' => 'ar',
                'is_default' => true,
                'overrides' => [
                    'branding' => ['primary_color' => '#0f766e', 'font_size_base' => 10],
                    'codes' => ['show_qr' => true, 'qr_mode' => 'zatca_tlv', 'show_barcode' => true],
                ],
            ],
            [
                'document_type' => 'pos_receipt',
                'name' => 'إيصال حراري 58مم مدمج',
                'description' => 'قالب اقتصادي مدمج لطابعات الإيصالات الصغيرة بعرض 58مم.',
                'paper_size' => '58mm',
                'orientation' => 'portrait',
                'layout_key' => 'compact',
                'language_mode' => 'ar',
                'is_default' => false,
                'overrides' => [
                    'branding' => ['primary_color' => '#0f172a', 'font_size_base' => 9, 'logo_height_px' => 34],
                    'codes' => ['show_qr' => true, 'qr_mode' => 'zatca_tlv', 'qr_size_px' => 84, 'show_barcode' => false],
                    'footer' => ['show_powered_by' => false],
                ],
            ],

            // 2. Sales Invoice (A4 modern default + A4 ZATCA standard)
            [
                'document_type' => 'sales_invoice',
                'name' => 'فاتورة ضريبية A4 عصرية',
                'description' => 'تصميم عصري نظيف للفواتير الضريبية A4 مع تفصيل الضريبة والتفقيط.',
                'paper_size' => 'A4',
                'orientation' => 'portrait',
                'layout_key' => 'modern',
                'language_mode' => 'bilingual',
                'is_default' => true,
                'overrides' => [
                    'branding' => ['primary_color' => '#0f766e', 'accent_color' => '#14b8a6'],
                    'items_table' => ['header_bg' => '#0f766e', 'striped' => true],
                    'codes' => ['show_qr' => true, 'qr_mode' => 'zatca_tlv', 'show_barcode' => true],
                    'totals' => ['show_amount_in_words' => true],
                ],
            ],
            [
                'document_type' => 'sales_invoice',
                'name' => 'فاتورة ZATCA قياسية ثنائية اللغة',
                'description' => 'قالب رسمي متوافق مع متطلبات الفوترة الإلكترونية ZATCA باللغتين العربية والإنجليزية.',
                'paper_size' => 'A4',
                'orientation' => 'portrait',
                'layout_key' => 'zatca_standard',
                'language_mode' => 'bilingual',
                'is_default' => false,
                'overrides' => [
                    'branding' => ['primary_color' => '#1e293b', 'accent_color' => '#0f766e'],
                    'items_table' => ['header_bg' => '#1e293b', 'striped' => true, 'show_sku' => true],
                    'codes' => ['show_qr' => true, 'qr_mode' => 'zatca_tlv', 'qr_size_px' => 112, 'show_barcode' => true],
                    'page' => ['show_page_border' => true],
                ],
            ],

            // 3. Sales Return
            [
                'document_type' => 'sales_return',
                'name' => 'إشعار دائن / مرتجع مبيعات A4',
                'description' => 'قالب رسمي لإشعارات المرتجع الدائنة مرتبط برقم الفاتورة الأصلية.',
                'paper_size' => 'A4',
                'orientation' => 'portrait',
                'layout_key' => 'classic',
                'language_mode' => 'ar',
                'is_default' => true,
                'overrides' => [
                    'branding' => ['primary_color' => '#b91c1c', 'accent_color' => '#ef4444'],
                    'items_table' => ['header_bg' => '#b91c1c'],
                    'meta' => ['show_reference_number' => true],
                    'codes' => ['show_qr' => true, 'qr_mode' => 'zatca_tlv'],
                ],
            ],

            // 4. Purchase Invoice
            [
                'document_type' => 'purchase_invoice',
                'name' => 'فاتورة مشتريات A4 قياسية',
                'description' => 'قالب احترافي لتوثيق فواتير المشتريات واستلام البضائع من الموردين.',
                'paper_size' => 'A4',
                'orientation' => 'portrait',
                'layout_key' => 'modern',
                'language_mode' => 'ar',
                'is_default' => true,
                'overrides' => [
                    'branding' => ['primary_color' => '#1d4ed8', 'accent_color' => '#3b82f6'],
                    'items_table' => ['header_bg' => '#1d4ed8', 'show_unit' => true],
                    'footer' => ['show_signature_boxes' => true, 'signature_left_label' => 'توقيع المورد', 'signature_right_label' => 'أمين المستودع'],
                ],
            ],

            // 5. Purchase Return
            [
                'document_type' => 'purchase_return',
                'name' => 'مستند مرتجع مشتريات A4',
                'description' => 'قالب رسمي لمرتجعات الموردين مع إشارة الفاتورة الأصلية والتوقيعات.',
                'paper_size' => 'A4',
                'orientation' => 'portrait',
                'layout_key' => 'classic',
                'language_mode' => 'ar',
                'is_default' => true,
                'overrides' => [
                    'branding' => ['primary_color' => '#b45309', 'accent_color' => '#f59e0b'],
                    'items_table' => ['header_bg' => '#b45309'],
                    'meta' => ['show_reference_number' => true],
                    'footer' => ['show_signature_boxes' => true, 'signature_left_label' => 'توقيع المورد', 'signature_right_label' => 'مسؤول المشتريات'],
                ],
            ],

            // 6. Quotation
            [
                'document_type' => 'quotation',
                'name' => 'عرض سعر تجاري A4 عصري',
                'description' => 'قالب أنيق لعروض الأسعار الرسمية مع الشروط والأحكام ومدة الصلاحية.',
                'paper_size' => 'A4',
                'orientation' => 'portrait',
                'layout_key' => 'modern',
                'language_mode' => 'bilingual',
                'is_default' => true,
                'overrides' => [
                    'branding' => ['primary_color' => '#4f46e5', 'accent_color' => '#6366f1'],
                    'items_table' => ['header_bg' => '#4f46e5'],
                    'totals' => ['show_paid' => false, 'show_remaining' => false, 'show_amount_in_words' => true],
                    'footer' => ['show_terms' => true, 'show_signature_boxes' => true],
                ],
            ],

            // 7. Maintenance Receipt
            [
                'document_type' => 'maintenance_receipt',
                'name' => 'إيصال استلام جهاز صيانة A5',
                'description' => 'قالب عملي مقاس A5 لورش الصيانة يتضمن بيانات الجهاز والعطل والضمان والباركود.',
                'paper_size' => 'A5',
                'orientation' => 'portrait',
                'layout_key' => 'classic',
                'language_mode' => 'ar',
                'is_default' => true,
                'overrides' => [
                    'branding' => ['primary_color' => '#0369a1', 'accent_color' => '#0ea5e9'],
                    'items_table' => ['header_bg' => '#0369a1'],
                    'codes' => ['show_qr' => true, 'qr_mode' => 'auto', 'show_barcode' => true],
                    'footer' => ['show_signature_boxes' => true, 'signature_left_label' => 'توقيع العميل', 'signature_right_label' => 'الفني المستلم'],
                ],
            ],

            // 8. Z-Report
            [
                'document_type' => 'z_report',
                'name' => 'تقرير إغلاق الوردية (Z-Report) 80مم',
                'description' => 'قالب حراري بعرض 80مم لطباعة ملخص الوردية ومطابقة الصندوق.',
                'paper_size' => '80mm',
                'orientation' => 'portrait',
                'layout_key' => 'compact',
                'language_mode' => 'ar',
                'is_default' => true,
                'overrides' => [
                    'branding' => ['primary_color' => '#0f172a', 'font_size_base' => 9],
                    'codes' => ['show_qr' => false, 'qr_mode' => 'none', 'show_barcode' => true],
                    'footer' => ['show_thank_you' => false, 'show_stamp' => false, 'show_signature_boxes' => false],
                ],
            ],

            // 9. Financial Report
            [
                'document_type' => 'financial_report',
                'name' => 'تقرير مالي وإداري A4',
                'description' => 'قالب رسمي للتقارير المالية والإدارية بمؤشرات KPI وجداول تفصيلية.',
                'paper_size' => 'A4',
                'orientation' => 'portrait',
                'layout_key' => 'modern',
                'language_mode' => 'ar',
                'is_default' => true,
                'overrides' => [
                    'branding' => ['primary_color' => '#0f766e', 'accent_color' => '#0284c7'],
                    'items_table' => ['header_bg' => '#0f766e', 'striped' => true],
                    'codes' => ['show_qr' => false, 'qr_mode' => 'none', 'show_barcode' => false],
                    'footer' => ['show_signature_boxes' => true, 'signature_left_label' => 'إعداد المحاسب', 'signature_right_label' => 'اعتماد المدير'],
                ],
            ],
        ];

        foreach ($presets as $preset) {
            $base = TemplateConfigSchema::defaultsFor($preset['document_type'], $preset['paper_size']);
            $merged = TemplateConfigSchema::merge($preset['overrides'] ?? [], $preset['document_type'], $preset['paper_size']);
            // Preserve base defaults while merging overrides
            foreach ($base as $section => $vals) {
                if (isset($merged[$section]) && is_array($merged[$section])) {
                    $base[$section] = array_merge($vals, $merged[$section]);
                }
            }

            InvoiceTemplate::updateOrCreate(
                [
                    'is_system_preset' => true,
                    'tenant_id' => null,
                    'document_type' => $preset['document_type'],
                    'name' => $preset['name'],
                ],
                [
                    'description' => $preset['description'],
                    'paper_size' => $preset['paper_size'],
                    'orientation' => $preset['orientation'],
                    'layout_key' => $preset['layout_key'],
                    'language_mode' => $preset['language_mode'],
                    'config_json' => $base,
                    'custom_html' => null,
                    'custom_css' => null,
                    'is_default' => $preset['is_default'],
                    'is_active' => true,
                    'created_by' => null,
                ]
            );
        }
    }
}
