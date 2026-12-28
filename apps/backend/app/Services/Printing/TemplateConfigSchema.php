<?php

declare(strict_types=1);

namespace App\Services\Printing;

final class TemplateConfigSchema
{
    /**
     * Return complete default config_json for a document type and paper size.
     *
     * @return array<string, mixed>
     */
    public static function defaultsFor(string $documentType, string $paperSize = 'A4'): array
    {
        $isThermal = in_array(strtolower($paperSize), ['58mm', '80mm'], true);
        $isReport = in_array($documentType, ['z_report', 'financial_report'], true);
        $isPurchase = in_array($documentType, ['purchase_invoice', 'purchase_return'], true);
        $isMaintenance = $documentType === 'maintenance_receipt';

        $titles = [
            'pos_receipt' => ['ar' => 'إيصال مبيعات ضريبي مبسط', 'en' => 'Simplified Tax Receipt'],
            'sales_invoice' => ['ar' => 'فاتورة ضريبية', 'en' => 'Tax Invoice'],
            'sales_return' => ['ar' => 'إشعار دائن / مرتجع مبيعات', 'en' => 'Sales Return / Credit Note'],
            'purchase_invoice' => ['ar' => 'فاتورة مشتريات', 'en' => 'Purchase Invoice'],
            'purchase_return' => ['ar' => 'مرتجع مشتريات', 'en' => 'Purchase Return'],
            'quotation' => ['ar' => 'عرض سعر', 'en' => 'Price Quotation'],
            'maintenance_receipt' => ['ar' => 'إيصال استلام صيانة', 'en' => 'Maintenance Intake Receipt'],
            'z_report' => ['ar' => 'تقرير إغلاق الوردية (Z-Report)', 'en' => 'Shift Z-Report'],
            'financial_report' => ['ar' => 'تقرير مالي وإداري', 'en' => 'Financial Report'],
        ];

        $title = $titles[$documentType] ?? ['ar' => 'مستند طباعة', 'en' => 'Document'];
        $defaultMargin = $isThermal ? 2.5 : ($paperSize === 'A5' ? 8.0 : 10.0);

        return [
            'branding' => [
                'show_logo' => true,
                'logo_position' => $isThermal ? 'center' : 'right',
                'logo_height_px' => $isThermal ? 42 : 64,
                'primary_color' => '#0f766e',
                'accent_color' => '#14b8a6',
                'text_color' => '#0f172a',
                'muted_color' => '#64748b',
                'font_family' => 'Cairo',
                'font_size_base' => $isThermal ? (strtolower($paperSize) === '58mm' ? 9 : 10) : 11,
                'border_style' => 'solid',
            ],
            'page' => [
                'margin_top_mm' => $defaultMargin,
                'margin_right_mm' => $defaultMargin,
                'margin_bottom_mm' => $defaultMargin,
                'margin_left_mm' => $defaultMargin,
                'show_page_border' => false,
                'watermark_text' => '',
                'copies' => 1,
            ],
            'header' => [
                'show_store_name' => true,
                'show_tagline' => !$isThermal,
                'show_address' => true,
                'show_phone' => true,
                'show_whatsapp' => false,
                'show_email' => !$isThermal,
                'show_website' => !$isThermal,
                'show_tax_number' => true,
                'show_commercial_register' => !$isThermal,
                'custom_title_ar' => $title['ar'],
                'custom_title_en' => $title['en'],
                'custom_header_note' => '',
            ],
            'meta' => [
                'show_document_number' => true,
                'show_date' => true,
                'show_time' => true,
                'show_cashier' => !$isPurchase,
                'show_branch' => !$isThermal,
                'show_shift' => in_array($documentType, ['pos_receipt', 'z_report'], true),
                'show_payment_method' => !$isReport && !$isMaintenance,
                'show_status_badge' => !$isThermal,
                'show_customer_box' => !$isReport,
                'show_customer_phone' => !$isReport,
                'show_customer_address' => !$isThermal && !$isReport,
                'show_customer_tax_number' => !$isThermal && !$isReport,
                'show_reference_number' => in_array($documentType, ['sales_return', 'purchase_return', 'maintenance_receipt'], true),
            ],
            'items_table' => [
                'striped' => !$isThermal,
                'compact' => $isThermal,
                'show_index' => !$isThermal,
                'show_sku' => false,
                'show_barcode' => false,
                'show_unit' => !$isThermal,
                'show_qty' => true,
                'show_unit_price' => true,
                'show_discount' => !$isThermal && !$isPurchase,
                'show_tax' => !$isThermal && !$isPurchase,
                'show_total' => true,
                'header_bg' => '#0f766e',
                'header_text_color' => '#ffffff',
            ],
            'totals' => [
                'show_subtotal' => true,
                'show_discount' => !$isReport && !$isMaintenance,
                'show_tax_breakdown' => !$isReport && !$isMaintenance,
                'show_delivery_fee' => in_array($documentType, ['pos_receipt', 'sales_invoice'], true),
                'show_grand_total' => !$isReport,
                'show_paid' => !$isReport && $documentType !== 'quotation',
                'show_change' => $documentType === 'pos_receipt',
                'show_remaining' => !$isReport && $documentType !== 'quotation',
                'show_amount_in_words' => !$isThermal && !$isReport,
            ],
            'codes' => [
                'show_qr' => !$isReport,
                'qr_mode' => in_array($documentType, ['pos_receipt', 'sales_invoice', 'sales_return'], true)
                    ? 'zatca_tlv'
                    : ($isReport ? 'none' : 'auto'),
                'qr_size_px' => $isThermal ? 96 : 104,
                'qr_label' => $documentType === 'pos_receipt' ? 'امسح للتحقق من الفاتورة' : 'رمز التحقق QR',
                'show_barcode' => $isThermal || $isMaintenance || $documentType === 'sales_invoice',
                'barcode_position' => 'footer',
            ],
            'footer' => [
                'show_notes' => true,
                'show_terms' => !$isThermal && !$isReport,
                'custom_footer_text' => '',
                'show_thank_you' => !$isReport && !$isPurchase,
                'thank_you_text' => 'شكراً لتعاملكم معنا',
                'show_stamp' => !$isThermal && !$isReport,
                'show_signature_boxes' => !$isThermal && ($isReport || in_array($documentType, ['sales_invoice', 'purchase_invoice', 'purchase_return', 'quotation', 'maintenance_receipt'], true)),
                'signature_left_label' => $isPurchase ? 'توقيع المورد' : 'توقيع العميل',
                'signature_right_label' => 'الختم والتوقيع المعتمد',
                'show_powered_by' => true,
            ],
        ];
    }

    /**
     * Deep-merge incoming partial config_json onto document defaults.
     *
     * @param  array<string, mixed>|null  $config
     * @return array<string, mixed>
     */
    public static function merge(?array $config, string $documentType, string $paperSize = 'A4'): array
    {
        $defaults = self::defaultsFor($documentType, $paperSize);
        if (!$config) {
            return $defaults;
        }

        foreach ($defaults as $section => $sectionDefaults) {
            if (!isset($config[$section]) || !is_array($config[$section])) {
                continue;
            }
            if (!is_array($sectionDefaults)) {
                $defaults[$section] = $config[$section];
                continue;
            }
            foreach ($sectionDefaults as $key => $defaultVal) {
                if (array_key_exists($key, $config[$section])) {
                    $defaults[$section][$key] = $config[$section][$key];
                }
            }
        }

        return $defaults;
    }

    /**
     * Laravel validation rules for config_json keys.
     *
     * @return array<string, mixed>
     */
    public static function validationRules(): array
    {
        return [
            'config_json' => ['nullable', 'array'],
            'config_json.branding' => ['nullable', 'array'],
            'config_json.branding.show_logo' => ['nullable', 'boolean'],
            'config_json.branding.logo_position' => ['nullable', 'string', 'in:right,center,left'],
            'config_json.branding.logo_height_px' => ['nullable', 'numeric', 'min:20', 'max:160'],
            'config_json.branding.primary_color' => ['nullable', 'string', 'max:32', 'regex:/^#[0-9a-fA-F]{3,8}$/'],
            'config_json.branding.accent_color' => ['nullable', 'string', 'max:32', 'regex:/^#[0-9a-fA-F]{3,8}$/'],
            'config_json.branding.text_color' => ['nullable', 'string', 'max:32', 'regex:/^#[0-9a-fA-F]{3,8}$/'],
            'config_json.branding.muted_color' => ['nullable', 'string', 'max:32', 'regex:/^#[0-9a-fA-F]{3,8}$/'],
            'config_json.branding.font_family' => ['nullable', 'string', 'max:64'],
            'config_json.branding.font_size_base' => ['nullable', 'numeric', 'min:7', 'max:18'],
            'config_json.branding.border_style' => ['nullable', 'string', 'in:solid,dashed,none'],

            'config_json.page' => ['nullable', 'array'],
            'config_json.page.margin_top_mm' => ['nullable', 'numeric', 'min:0', 'max:40'],
            'config_json.page.margin_right_mm' => ['nullable', 'numeric', 'min:0', 'max:40'],
            'config_json.page.margin_bottom_mm' => ['nullable', 'numeric', 'min:0', 'max:40'],
            'config_json.page.margin_left_mm' => ['nullable', 'numeric', 'min:0', 'max:40'],
            'config_json.page.show_page_border' => ['nullable', 'boolean'],
            'config_json.page.watermark_text' => ['nullable', 'string', 'max:80'],
            'config_json.page.copies' => ['nullable', 'integer', 'min:1', 'max:5'],

            'config_json.header' => ['nullable', 'array'],
            'config_json.header.custom_title_ar' => ['nullable', 'string', 'max:120'],
            'config_json.header.custom_title_en' => ['nullable', 'string', 'max:120'],
            'config_json.header.custom_header_note' => ['nullable', 'string', 'max:300'],

            'config_json.meta' => ['nullable', 'array'],
            'config_json.items_table' => ['nullable', 'array'],
            'config_json.items_table.header_bg' => ['nullable', 'string', 'max:32', 'regex:/^#[0-9a-fA-F]{3,8}$/'],
            'config_json.items_table.header_text_color' => ['nullable', 'string', 'max:32', 'regex:/^#[0-9a-fA-F]{3,8}$/'],

            'config_json.totals' => ['nullable', 'array'],

            'config_json.codes' => ['nullable', 'array'],
            'config_json.codes.show_qr' => ['nullable', 'boolean'],
            'config_json.codes.qr_mode' => ['nullable', 'string', 'in:zatca_tlv,public_url,auto,none'],
            'config_json.codes.qr_size_px' => ['nullable', 'numeric', 'min:48', 'max:220'],
            'config_json.codes.qr_label' => ['nullable', 'string', 'max:100'],
            'config_json.codes.show_barcode' => ['nullable', 'boolean'],
            'config_json.codes.barcode_position' => ['nullable', 'string', 'in:header,footer'],

            'config_json.footer' => ['nullable', 'array'],
            'config_json.footer.custom_footer_text' => ['nullable', 'string', 'max:500'],
            'config_json.footer.thank_you_text' => ['nullable', 'string', 'max:150'],
            'config_json.footer.signature_left_label' => ['nullable', 'string', 'max:80'],
            'config_json.footer.signature_right_label' => ['nullable', 'string', 'max:80'],
        ];
    }
}
