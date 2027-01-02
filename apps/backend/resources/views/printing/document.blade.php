@php
    $branding = $config['branding'] ?? [];
    $page = $config['page'] ?? [];
    $header = $config['header'] ?? [];
    $meta = $config['meta'] ?? [];
    $tableCfg = $config['items_table'] ?? [];
    $totalsCfg = $config['totals'] ?? [];
    $codesCfg = $config['codes'] ?? [];
    $footerCfg = $config['footer'] ?? [];

    $store = $data['store'] ?? [];
    $doc = $data['document'] ?? [];
    $party = $data['party'] ?? [];
    $items = $data['items'] ?? [];
    $totals = $data['totals'] ?? [];
    $codes = $data['codes'] ?? [];
    $maintenance = $data['maintenance'] ?? null;
    $isReport = (bool) ($data['is_report'] ?? false);

    $layoutKey = $template['layout_key'] ?? 'classic';
    $languageMode = $template['language_mode'] ?? 'ar';
    $isBilingual = $languageMode === 'bilingual';
    $isEnglishOnly = $languageMode === 'en';
    $dir = $isRtl ? 'rtl' : 'ltr';
    $lang = $isRtl ? 'ar' : 'en';
    $alignStart = $isRtl ? 'right' : 'left';
    $alignEnd = $isRtl ? 'left' : 'right';

    $rawPaperSize = (string) ($template['paper_size'] ?? 'A4');
    $paperSize = in_array($rawPaperSize, ['A4', 'A5', '58mm', '80mm', 'Letter'], true) ? $rawPaperSize : 'A4';
    $orientation = strtolower((string) ($template['orientation'] ?? 'portrait')) === 'landscape' ? 'landscape' : 'portrait';
    $pageSizeRule = $isThermal ? "{$paperSize} auto" : "{$paperSize} {$orientation}";

    $safeHex = static fn (mixed $val, string $fallback): string => (is_string($val) && preg_match('/^#[0-9a-fA-F]{3,8}$/', trim($val))) ? trim($val) : $fallback;
    $primaryColor = $safeHex($branding['primary_color'] ?? ($store['primary_color'] ?? null), '#0f766e');
    $accentColor = $safeHex($branding['accent_color'] ?? null, '#14b8a6');
    $textColor = $safeHex($branding['text_color'] ?? null, '#0f172a');
    $mutedColor = $safeHex($branding['muted_color'] ?? null, '#64748b');
    $headerBg = $safeHex($tableCfg['header_bg'] ?? null, $primaryColor);
    $headerTextColor = $safeHex($tableCfg['header_text_color'] ?? null, '#ffffff');
    $fontSizeBase = max(7, min(24, (int) ($branding['font_size_base'] ?? ($isThermal ? 10 : 11))));
    $logoHeightPx = max(20, min(180, (int) ($branding['logo_height_px'] ?? ($isThermal ? 42 : 60))));
    $logoPosition = in_array($branding['logo_position'] ?? '', ['right', 'center', 'left'], true)
        ? $branding['logo_position']
        : ($isThermal ? 'center' : 'right');
    $rawBorderStyle = (string) ($branding['border_style'] ?? 'solid');
    $borderStyle = in_array($rawBorderStyle, ['solid', 'dashed', 'none'], true) ? $rawBorderStyle : 'solid';

    $mt = max(0.0, min(40.0, (float) ($page['margin_top_mm'] ?? ($isThermal ? 2.5 : 10))));
    $mr = max(0.0, min(40.0, (float) ($page['margin_right_mm'] ?? ($isThermal ? 2.5 : 10))));
    $mb = max(0.0, min(40.0, (float) ($page['margin_bottom_mm'] ?? ($isThermal ? 2.5 : 10))));
    $ml = max(0.0, min(40.0, (float) ($page['margin_left_mm'] ?? ($isThermal ? 2.5 : 10))));

    $safeAlign = static fn (mixed $val): string => is_string($val) && in_array(strtolower(trim($val)), ['left', 'right', 'center', 'justify'], true)
        ? strtolower(trim($val))
        : $alignStart;

    $titleAr = ($header['custom_title_ar'] ?? '') !== '' ? $header['custom_title_ar'] : ($doc['title_ar'] ?? '');
    $titleEn = ($header['custom_title_en'] ?? '') !== '' ? $header['custom_title_en'] : ($doc['title_en'] ?? '');
    $mainTitle = $isEnglishOnly ? ($titleEn ?: $titleAr) : $titleAr;
    $subTitle = $isBilingual && $titleEn !== '' ? $titleEn : '';

    $currencySymbol = $totals['currency_symbol'] ?? ($store['currency_symbol'] ?? 'ر.س');
    $watermark = trim((string) ($page['watermark_text'] ?? ''));
    $showPageBorder = !empty($page['show_page_border']);
    $showLogo = !empty($branding['show_logo']) && !empty($store['logo_data_uri']);
    $showQr = !empty($codesCfg['show_qr']) && !empty($codes['qr_data_uri']);
    $showBarcode = !empty($codesCfg['show_barcode']) && !empty($codes['barcode_data_uri']);
    $qrSize = max(48, min(220, (int) ($codesCfg['qr_size_px'] ?? ($isThermal ? 92 : 104))));
    $barcodePosition = $codesCfg['barcode_position'] ?? 'footer';
@endphp
<!DOCTYPE html>
<html lang="{{ $lang }}" dir="{{ $dir }}">
<head>
    <meta charset="UTF-8">
    <title>{{ $doc['number'] ?? $mainTitle }}</title>
    <style>
        @page {
            size: {{ $pageSizeRule }};
            margin: {{ $mt }}mm {{ $mr }}mm {{ $mb }}mm {{ $ml }}mm;
        }
        * {
            box-sizing: border-box;
        }
        html, body {
            margin: 0;
            padding: 0;
            direction: {{ $dir }};
            font-family: "Cairo", "Tajawal", "DejaVu Sans", Arial, sans-serif;
            font-size: {{ $fontSizeBase }}px;
            color: {{ $textColor }};
            background: #ffffff;
            line-height: 1.45;
        }
        .sheet {
            position: relative;
            width: 100%;
            @if($showPageBorder)
            border: 1.5px {{ $borderStyle === 'none' ? 'solid' : $borderStyle }} {{ $primaryColor }};
            padding: {{ $isThermal ? '2mm' : '5mm' }};
            @endif
        }
        .watermark {
            position: fixed;
            top: 42%;
            left: 12%;
            right: 12%;
            text-align: center;
            font-size: {{ $isThermal ? '22px' : '48px' }};
            font-weight: 800;
            color: rgba(15, 23, 42, 0.06);
            transform: rotate(-28deg);
            z-index: 0;
            pointer-events: none;
        }
        table {
            width: 100%;
            border-collapse: collapse;
        }
        th, td {
            vertical-align: top;
        }
        .accent-bar {
            height: 4px;
            background: {{ $primaryColor }};
            margin-bottom: 10px;
            border-radius: 2px;
        }
        .zatca-banner {
            background: {{ $primaryColor }};
            color: #ffffff;
            padding: 8px 12px;
            margin-bottom: 10px;
            border-radius: 4px;
        }
        .store-name {
            font-size: {{ $isThermal ? ($paperSize === '58mm' ? '12px' : '14px') : '17px' }};
            font-weight: 800;
            color: {{ $textColor }};
            margin: 0;
        }
        .doc-title {
            font-size: {{ $isThermal ? '11px' : '16px' }};
            font-weight: 800;
            color: {{ $primaryColor }};
            margin: 0;
        }
        .doc-subtitle {
            font-size: {{ $isThermal ? '9px' : '11px' }};
            color: {{ $mutedColor }};
            margin: 2px 0 0 0;
        }
        .muted {
            color: {{ $mutedColor }};
            font-size: {{ max(8, $fontSizeBase - 1) }}px;
        }
        .mono {
            font-family: "DejaVu Sans Mono", ui-monospace, SFMono-Regular, monospace;
            font-size: {{ max(8, $fontSizeBase - 1) }}px;
            direction: ltr;
            unicode-bidi: embed;
        }
        .divider {
            border: 0;
            border-top: 1px {{ $isThermal ? 'dashed' : ($borderStyle === 'none' ? 'solid' : $borderStyle) }} #cbd5e1;
            margin: {{ $isThermal ? '6px 0' : '10px 0' }};
        }
        .divider-strong {
            border: 0;
            border-top: 2px solid {{ $primaryColor }};
            margin: {{ $isThermal ? '6px 0' : '10px 0' }};
        }
        .info-box {
            border: 1px solid #e2e8f0;
            background: #f8fafc;
            border-radius: 6px;
            padding: 7px 10px;
        }
        .badge {
            display: inline-block;
            padding: 2px 8px;
            font-size: 9px;
            font-weight: 700;
            border-radius: 999px;
            background: #e2e8f0;
            color: #0f172a;
        }
        .badge-primary {
            background: {{ $primaryColor }};
            color: #ffffff;
        }
        .section-title {
            font-size: {{ $isThermal ? '10px' : '12px' }};
            font-weight: 800;
            color: {{ $primaryColor }};
            border-bottom: 1.5px solid #e2e8f0;
            padding-bottom: 4px;
            margin: 10px 0 6px 0;
        }
        .items-table {
            width: 100%;
            margin-top: 6px;
            border-collapse: collapse;
        }
        .items-table th {
            background: {{ $headerBg }};
            color: {{ $headerTextColor }};
            font-weight: 700;
            font-size: {{ $isThermal ? '8.5px' : '10px' }};
            padding: {{ $isThermal ? '4px 3px' : '6px 6px' }};
            border: 0.5px solid {{ $headerBg }};
            text-align: {{ $alignStart }};
        }
        .items-table td {
            padding: {{ $isThermal ? '4px 3px' : '6px 6px' }};
            border-bottom: 0.75px {{ $isThermal ? 'dashed' : 'solid' }} #e2e8f0;
            font-size: {{ $isThermal ? '8.5px' : '10px' }};
            vertical-align: top;
        }
        @if(!$isThermal)
        .items-table td {
            border-left: 0.5px solid #e2e8f0;
            border-right: 0.5px solid #e2e8f0;
        }
        @endif
        .striped tr:nth-child(even) td {
            background: #f8fafc;
        }
        .totals-table td {
            padding: {{ $isThermal ? '2.5px 2px' : '4px 8px' }};
            font-size: {{ $isThermal ? '9.5px' : '10.5px' }};
            border-bottom: 0.5px solid #e2e8f0;
        }
        .grand-total td {
            background: #f0fdfa;
            color: {{ $primaryColor }};
            font-weight: 800;
            font-size: {{ $isThermal ? '11.5px' : '13px' }};
            border-top: 1.5px solid {{ $primaryColor }};
            border-bottom: 1.5px solid {{ $primaryColor }};
            padding: {{ $isThermal ? '5px 3px' : '7px 8px' }};
        }
        .kpi-cell {
            border: 1px solid #e2e8f0;
            background: #f8fafc;
            border-radius: 6px;
            padding: 7px 6px;
            text-align: center;
        }
        .kpi-value {
            font-size: {{ $isThermal ? '11px' : '13px' }};
            font-weight: 800;
            color: {{ $primaryColor }};
            margin: 3px 0;
        }
        .amount-words {
            margin-top: 8px;
            padding: 6px 10px;
            background: #f8fafc;
            border-right: {{ $isRtl ? "3px solid {$primaryColor}" : 'none' }};
            border-left: {{ !$isRtl ? "3px solid {$primaryColor}" : 'none' }};
            font-size: 10px;
            font-weight: 600;
        }
        .sig-box {
            border-top: 1px dashed #94a3b8;
            padding-top: 5px;
            margin-top: 28px;
            text-align: center;
            font-size: 9.5px;
            color: {{ $mutedColor }};
        }
        .text-center { text-align: center; }
        .text-start { text-align: {{ $alignStart }}; }
        .text-end { text-align: {{ $alignEnd }}; }
        .fw-bold { font-weight: 700; }
        .nowrap { white-space: nowrap; }
        {!! app(\App\Services\Printing\CustomHtmlSanitizer::class)->sanitizeCss(is_string($customCss ?? null) ? $customCss : '') !!}
    </style>
</head>
<body>
<div class="sheet">
    @if($watermark !== '')
        <div class="watermark">{{ $watermark }}</div>
    @endif

    @if($isThermal)
        {{-- ===================== THERMAL RECEIPT LAYOUT (58mm / 80mm) ===================== --}}
        <div class="text-center" style="margin-bottom: 6px;">
            @php $thermalLogo = $store['logo_thermal_data_uri'] ?? $store['logo_data_uri'] ?? ''; @endphp
            @if(!empty($branding['show_logo']) && $thermalLogo !== '')
                <div style="margin-bottom: 4px;">
                    <img src="{{ $thermalLogo }}" alt="logo" style="max-height: {{ $logoHeightPx }}px; width: auto;" />
                </div>
            @endif
            @if(!empty($header['show_store_name']))
                <p class="store-name">{{ $store['name'] }}</p>
            @endif
            @if(!empty($header['show_tagline']) && !empty($store['tagline']))
                <div class="muted">{{ $store['tagline'] }}</div>
            @endif
            @if(!empty($header['show_address']) && !empty($store['address']))
                <div class="muted">{{ $store['address'] }}</div>
            @endif
            @if(!empty($header['show_phone']) && !empty($store['phone']))
                <div class="muted">{{ $isEnglishOnly ? 'Tel:' : 'هاتف:' }} <span class="mono">{{ $store['phone'] }}</span></div>
            @endif
            @if(!empty($header['show_tax_number']) && !empty($store['tax_number']))
                <div class="muted">{{ $isEnglishOnly ? 'VAT:' : 'الرقم الضريبي:' }} <span class="mono">{{ $store['tax_number'] }}</span></div>
            @endif
            @if(!empty($header['show_commercial_register']) && !empty($store['commercial_register']))
                <div class="muted">{{ $isEnglishOnly ? 'CR:' : 'س.ت:' }} <span class="mono">{{ $store['commercial_register'] }}</span></div>
            @endif
            @if(!empty($header['custom_header_note']))
                <div style="margin-top: 3px; font-size: 9px;">{{ $header['custom_header_note'] }}</div>
            @endif
        </div>

        <hr class="divider-strong" />

        <div class="text-center" style="margin-bottom: 5px;">
            <div class="doc-title">{{ $mainTitle }}</div>
            @if($subTitle !== '')
                <div class="doc-subtitle">{{ $subTitle }}</div>
            @endif
            @if(!empty($doc['period']))
                <div class="muted" style="margin-top: 2px;">{{ $doc['period'] }}</div>
            @endif
        </div>

        @if($showBarcode && $barcodePosition === 'header')
            <div class="text-center" style="margin: 4px 0;">
                <img src="{{ $codes['barcode_data_uri'] }}" alt="barcode" style="max-width: 92%; height: 28px;" />
            </div>
        @endif

        <hr class="divider" />

        <table style="font-size: 9px; margin-bottom: 4px;">
            @if(!empty($meta['show_document_number']))
                <tr>
                    <td class="muted">{{ $isEnglishOnly ? 'No:' : 'الرقم:' }}</td>
                    <td class="text-end fw-bold mono">{{ $doc['number'] ?? '' }}</td>
                </tr>
            @endif
            @if(!empty($meta['show_date']) || !empty($meta['show_time']))
                <tr>
                    <td class="muted">{{ $isEnglishOnly ? 'Date:' : 'التاريخ:' }}</td>
                    <td class="text-end mono">{{ trim(($meta['show_date'] ? ($doc['date'] ?? '') : '') . ' ' . ($meta['show_time'] ? ($doc['time'] ?? '') : '')) }}</td>
                </tr>
            @endif
            @if(!empty($meta['show_cashier']) && !empty($doc['cashier']))
                <tr>
                    <td class="muted">{{ $isEnglishOnly ? 'Cashier:' : 'الكاشير:' }}</td>
                    <td class="text-end">{{ $doc['cashier'] }}</td>
                </tr>
            @endif
            @if(!empty($meta['show_shift']) && !empty($doc['shift']))
                <tr>
                    <td class="muted">{{ $isEnglishOnly ? 'Shift:' : 'الوردية:' }}</td>
                    <td class="text-end mono">{{ $doc['shift'] }}</td>
                </tr>
            @endif
            @if(!empty($meta['show_payment_method']) && !empty($doc['payment_method_label']))
                <tr>
                    <td class="muted">{{ $isEnglishOnly ? 'Payment:' : 'الدفع:' }}</td>
                    <td class="text-end fw-bold">{{ $doc['payment_method_label'] }}</td>
                </tr>
            @endif
            @if(!empty($meta['show_reference_number']) && !empty($doc['reference_number']))
                <tr>
                    <td class="muted">{{ $isEnglishOnly ? 'Ref:' : 'المرجع:' }}</td>
                    <td class="text-end mono">{{ $doc['reference_number'] }}</td>
                </tr>
            @endif
            @if(!$isReport && !empty($meta['show_customer_box']) && !empty($party['name']))
                <tr>
                    <td class="muted">{{ $party['label'] ?: ($isEnglishOnly ? 'Client:' : 'العميل:') }}</td>
                    <td class="text-end">{{ $party['name'] }}</td>
                </tr>
            @endif
            @if(!$isReport && !empty($meta['show_customer_phone']) && !empty($party['phone']))
                <tr>
                    <td class="muted">{{ $isEnglishOnly ? 'Phone:' : 'جوال:' }}</td>
                    <td class="text-end mono">{{ $party['phone'] }}</td>
                </tr>
            @endif
        </table>

        @if($isReport)
            {{-- Report KPIs & Table (Thermal Z-Report) --}}
            @if(!empty($data['kpis']))
                <hr class="divider" />
                <table style="margin-bottom: 6px;">
                    @foreach(array_chunk($data['kpis'], 2) as $kpiRow)
                        <tr>
                            @foreach($kpiRow as $kpi)
                                <td class="kpi-cell" style="width: 50%; padding: 4px;">
                                    <div class="muted">{{ $kpi['label'] }}</div>
                                    <div class="kpi-value">{{ $kpi['value'] }}</div>
                                    @if(!empty($kpi['hint']))
                                        <div style="font-size: 7.5px; color: {{ $mutedColor }};">{{ $kpi['hint'] }}</div>
                                    @endif
                                </td>
                            @endforeach
                        </tr>
                    @endforeach
                </table>
            @endif

            @if(!empty($data['report_columns']) && !empty($data['report_rows']))
                <table class="items-table">
                    <thead>
                        <tr>
                            @foreach($data['report_columns'] as $col)
                                <th style="text-align: {{ $safeAlign($col['align'] ?? null) }};">{{ $col['label'] }}</th>
                            @endforeach
                        </tr>
                    </thead>
                    <tbody>
                        @foreach($data['report_rows'] as $row)
                            <tr>
                                @foreach($data['report_columns'] as $col)
                                    <td style="text-align: {{ $safeAlign($col['align'] ?? null) }};">{{ $row[$col['key']] ?? '' }}</td>
                                @endforeach
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            @endif
        @else
            {{-- Receipt Items Table --}}
            <table class="items-table">
                <thead>
                    <tr>
                        <th>{{ $isEnglishOnly ? 'Item' : 'الصنف' }}</th>
                        @if(!empty($tableCfg['show_qty']))
                            <th class="text-center nowrap">{{ $isEnglishOnly ? 'Qty' : 'ك' }}</th>
                        @endif
                        @if(!empty($tableCfg['show_unit_price']))
                            <th class="text-end nowrap">{{ $isEnglishOnly ? 'Price' : 'سعر' }}</th>
                        @endif
                        @if(!empty($tableCfg['show_total']))
                            <th class="text-end nowrap">{{ $isEnglishOnly ? 'Total' : 'إجمالي' }}</th>
                        @endif
                    </tr>
                </thead>
                <tbody>
                    @foreach($items as $item)
                        <tr>
                            <td>
                                <div class="fw-bold">{{ $item['name'] }}</div>
                                @if(!empty($tableCfg['show_sku']) && !empty($item['sku']))
                                    <div class="muted mono">{{ $item['sku'] }}</div>
                                @endif
                            </td>
                            @if(!empty($tableCfg['show_qty']))
                                <td class="text-center nowrap">{{ $item['qty_fmt'] }}</td>
                            @endif
                            @if(!empty($tableCfg['show_unit_price']))
                                <td class="text-end nowrap">{{ $item['unit_price_fmt'] }}</td>
                            @endif
                            @if(!empty($tableCfg['show_total']))
                                <td class="text-end fw-bold nowrap">{{ $item['total_fmt'] }}</td>
                            @endif
                        </tr>
                    @endforeach
                </tbody>
            </table>

            <table class="totals-table" style="margin-top: 6px;">
                @if(!empty($totalsCfg['show_subtotal']))
                    <tr>
                        <td>{{ $isEnglishOnly ? 'Subtotal' : 'المجموع الفرعي' }}</td>
                        <td class="text-end nowrap">{{ $totals['subtotal_fmt'] }} {{ $currencySymbol }}</td>
                    </tr>
                @endif
                @if(!empty($totalsCfg['show_discount']) && (float) ($totals['discount'] ?? 0) > 0)
                    <tr>
                        <td>{{ $isEnglishOnly ? 'Discount' : 'الخصم' }}</td>
                        <td class="text-end nowrap">-{{ $totals['discount_fmt'] }} {{ $currencySymbol }}</td>
                    </tr>
                @endif
                @if(!empty($totalsCfg['show_tax_breakdown']))
                    <tr>
                        <td>{{ $isEnglishOnly ? 'VAT' : 'ضريبة القيمة المضافة' }}</td>
                        <td class="text-end nowrap">{{ $totals['tax_fmt'] }} {{ $currencySymbol }}</td>
                    </tr>
                @endif
                @if(!empty($totalsCfg['show_delivery_fee']) && (float) ($totals['delivery_fee'] ?? 0) > 0)
                    <tr>
                        <td>{{ $isEnglishOnly ? 'Delivery' : 'التوصيل' }}</td>
                        <td class="text-end nowrap">{{ $totals['delivery_fee_fmt'] }} {{ $currencySymbol }}</td>
                    </tr>
                @endif
                @if(!empty($totalsCfg['show_grand_total']))
                    <tr class="grand-total">
                        <td>{{ $isEnglishOnly ? 'Total' : 'الإجمالي النهائي' }}</td>
                        <td class="text-end nowrap">{{ $totals['grand_total_fmt'] }} {{ $currencySymbol }}</td>
                    </tr>
                @endif
                @if(!empty($totalsCfg['show_paid']))
                    <tr>
                        <td>{{ $isEnglishOnly ? 'Paid' : 'المدفوع' }}</td>
                        <td class="text-end nowrap">{{ $totals['paid_fmt'] }} {{ $currencySymbol }}</td>
                    </tr>
                @endif
                @if(!empty($totalsCfg['show_change']) && (float) ($totals['change'] ?? 0) > 0)
                    <tr>
                        <td>{{ $isEnglishOnly ? 'Change' : 'الباقي' }}</td>
                        <td class="text-end nowrap">{{ $totals['change_fmt'] }} {{ $currencySymbol }}</td>
                    </tr>
                @endif
                @if(!empty($totalsCfg['show_remaining']) && (float) ($totals['remaining'] ?? 0) > 0)
                    <tr>
                        <td>{{ $isEnglishOnly ? 'Remaining' : 'المتبقي' }}</td>
                        <td class="text-end fw-bold nowrap">{{ $totals['remaining_fmt'] }} {{ $currencySymbol }}</td>
                    </tr>
                @endif
            </table>
        @endif

        @if(!empty($footerCfg['show_notes']) && !empty($doc['notes']))
            <hr class="divider" />
            <div style="font-size: 8.5px;"><strong>{{ $isEnglishOnly ? 'Note:' : 'ملاحظات:' }}</strong> {{ $doc['notes'] }}</div>
        @endif

        @if($showQr)
            <div class="text-center" style="margin-top: 8px;">
                <img src="{{ $codes['qr_data_uri'] }}" alt="QR" width="{{ $qrSize }}" height="{{ $qrSize }}" style="width: {{ $qrSize }}px; height: {{ $qrSize }}px;" />
                @if(!empty($codesCfg['qr_label']))
                    <div class="muted" style="margin-top: 2px;">{{ $codesCfg['qr_label'] }}</div>
                @endif
            </div>
        @endif

        @if($showBarcode && $barcodePosition === 'footer')
            <div class="text-center" style="margin-top: 6px;">
                <img src="{{ $codes['barcode_data_uri'] }}" alt="barcode" style="max-width: 92%; height: 28px;" />
                <div class="mono muted">{{ $codes['barcode_value'] }}</div>
            </div>
        @endif

        <hr class="divider" />
        <div class="text-center">
            @if(!empty($footerCfg['show_thank_you']))
                <div class="fw-bold" style="font-size: 10px;">{{ $footerCfg['thank_you_text'] ?? 'شكراً لتعاملكم معنا' }}</div>
            @endif
            @if(!empty($footerCfg['custom_footer_text']))
                <div class="muted" style="margin-top: 2px;">{{ $footerCfg['custom_footer_text'] }}</div>
            @elseif(!empty($store['receipt_footer']))
                <div class="muted" style="margin-top: 2px;">{{ $store['receipt_footer'] }}</div>
            @endif
            @if(!empty($footerCfg['show_powered_by']))
                <div style="font-size: 7.5px; color: #94a3b8; margin-top: 4px;">تم بواسطة مقترن كاشير | MUQTAREN Cashier</div>
            @endif
        </div>

    @else
        {{-- ===================== FORMAL SHEET LAYOUT (A4 / A5) ===================== --}}
        @if($layoutKey === 'modern')
            <div class="accent-bar"></div>
        @elseif($layoutKey === 'zatca_standard')
            <div class="zatca-banner">
                <table>
                    <tr>
                        <td class="text-start">
                            <div style="font-size: 15px; font-weight: 800;">{{ $mainTitle }}</div>
                            @if($subTitle !== '')
                                <div style="font-size: 10px; opacity: 0.9;">{{ $subTitle }}</div>
                            @endif
                        </td>
                        <td class="text-end" style="vertical-align: middle;">
                            <div class="mono" style="font-size: 12px; font-weight: 700;">{{ $doc['number'] ?? '' }}</div>
                            @if(!empty($doc['date']))
                                <div style="font-size: 9px; opacity: 0.9;">{{ $doc['date'] }} {{ $doc['time'] ?? '' }}</div>
                            @endif
                        </td>
                    </tr>
                </table>
            </div>
        @endif

        {{-- Header Table --}}
        <table style="margin-bottom: 10px;">
            <tr>
                @if($logoPosition === 'right' && $isRtl && $showLogo)
                    <td style="width: 18%; vertical-align: middle;">
                        <img src="{{ $store['logo_data_uri'] }}" alt="logo" style="max-height: {{ $logoHeightPx }}px; width: auto;" />
                    </td>
                @elseif($logoPosition === 'left' && !$isRtl && $showLogo)
                    <td style="width: 18%; vertical-align: middle;">
                        <img src="{{ $store['logo_data_uri'] }}" alt="logo" style="max-height: {{ $logoHeightPx }}px; width: auto;" />
                    </td>
                @endif

                <td style="width: 52%; vertical-align: top;">
                    @if($logoPosition === 'center' && $showLogo)
                        <div style="margin-bottom: 4px;">
                            <img src="{{ $store['logo_data_uri'] }}" alt="logo" style="max-height: {{ $logoHeightPx }}px; width: auto;" />
                        </div>
                    @endif
                    @if(!empty($header['show_store_name']))
                        <p class="store-name">{{ $store['name'] }}</p>
                        @if($isBilingual && !empty($store['name_en']) && $store['name_en'] !== $store['name'])
                            <div class="muted">{{ $store['name_en'] }}</div>
                        @endif
                    @endif
                    @if(!empty($header['show_tagline']) && !empty($store['tagline']))
                        <div class="muted" style="margin-top: 2px;">{{ $store['tagline'] }}</div>
                    @endif
                    <div class="muted" style="margin-top: 4px; line-height: 1.55;">
                        @if(!empty($header['show_address']) && !empty($store['address']))
                            <div>{{ $store['address'] }}</div>
                        @endif
                        <div>
                            @if(!empty($header['show_phone']) && !empty($store['phone']))
                                <span>{{ $isEnglishOnly ? 'Tel:' : 'هاتف:' }} <span class="mono">{{ $store['phone'] }}</span></span>
                            @endif
                            @if(!empty($header['show_whatsapp']) && !empty($store['whatsapp']))
                                <span> &nbsp;|&nbsp; {{ $isEnglishOnly ? 'WhatsApp:' : 'واتساب:' }} <span class="mono">{{ $store['whatsapp'] }}</span></span>
                            @endif
                            @if(!empty($header['show_email']) && !empty($store['email']))
                                <span> &nbsp;|&nbsp; <span class="mono">{{ $store['email'] }}</span></span>
                            @endif
                        </div>
                        @if(!empty($header['show_website']) && !empty($store['website']))
                            <div class="mono">{{ $store['website'] }}</div>
                        @endif
                        <div>
                            @if(!empty($header['show_tax_number']) && !empty($store['tax_number']))
                                <span><strong>{{ $isEnglishOnly ? 'VAT No:' : 'الرقم الضريبي:' }}</strong> <span class="mono">{{ $store['tax_number'] }}</span></span>
                            @endif
                            @if(!empty($header['show_commercial_register']) && !empty($store['commercial_register']))
                                <span> &nbsp;|&nbsp; <strong>{{ $isEnglishOnly ? 'CR:' : 'السجل التجاري:' }}</strong> <span class="mono">{{ $store['commercial_register'] }}</span></span>
                            @endif
                        </div>
                    </div>
                </td>

                <td class="text-end" style="width: 30%; vertical-align: top;">
                    @if($logoPosition === 'left' && $isRtl && $showLogo)
                        <div style="margin-bottom: 6px;">
                            <img src="{{ $store['logo_data_uri'] }}" alt="logo" style="max-height: {{ $logoHeightPx }}px; width: auto;" />
                        </div>
                    @elseif($logoPosition === 'right' && !$isRtl && $showLogo)
                        <div style="margin-bottom: 6px;">
                            <img src="{{ $store['logo_data_uri'] }}" alt="logo" style="max-height: {{ $logoHeightPx }}px; width: auto;" />
                        </div>
                    @endif
                    @if($layoutKey !== 'zatca_standard')
                        <div class="doc-title">{{ $mainTitle }}</div>
                        @if($subTitle !== '')
                            <div class="doc-subtitle">{{ $subTitle }}</div>
                        @endif
                        @if(!empty($doc['subtitle']))
                            <div class="muted" style="margin-top: 2px;">{{ $doc['subtitle'] }}</div>
                        @endif
                        @if(!empty($meta['show_document_number']))
                            <div style="margin-top: 5px; font-weight: 700;" class="mono"># {{ $doc['number'] ?? '' }}</div>
                        @endif
                    @endif
                    @if(!empty($meta['show_status_badge']) && !empty($doc['status_label']))
                        <div style="margin-top: 5px;">
                            <span class="badge badge-primary">{{ $doc['status_label'] }}</span>
                        </div>
                    @endif
                    @if(!empty($doc['period']))
                        <div class="muted" style="margin-top: 4px;">{{ $doc['period'] }}</div>
                    @endif
                </td>
            </tr>
        </table>

        @if(!empty($header['custom_header_note']))
            <div class="info-box" style="margin-bottom: 8px; font-size: 10px;">
                {{ $header['custom_header_note'] }}
            </div>
        @endif

        <hr class="divider-strong" />

        @if($showBarcode && $barcodePosition === 'header')
            <div class="text-center" style="margin-bottom: 8px;">
                <img src="{{ $codes['barcode_data_uri'] }}" alt="barcode" style="height: 32px; width: auto;" />
            </div>
        @endif

        {{-- Meta + Party Boxes --}}
        <table style="margin-bottom: 10px;">
            <tr>
                @if(!$isReport && !empty($meta['show_customer_box']))
                    <td style="width: 50%; padding-{{ $isRtl ? 'left' : 'right' }}: 6px;">
                        <div class="info-box">
                            <div style="font-weight: 800; color: {{ $primaryColor }}; margin-bottom: 3px; font-size: 10.5px;">
                                {{ $isEnglishOnly ? 'Party Details' : ('بيانات ' . ($party['label'] ?: 'العميل')) }}
                            </div>
                            <div class="fw-bold">{{ $party['name'] ?: '—' }}</div>
                            @if(!empty($meta['show_customer_phone']) && !empty($party['phone']))
                                <div class="muted">{{ $isEnglishOnly ? 'Phone:' : 'الهاتف:' }} <span class="mono">{{ $party['phone'] }}</span></div>
                            @endif
                            @if(!empty($meta['show_customer_address']) && !empty($party['address']))
                                <div class="muted">{{ $isEnglishOnly ? 'Address:' : 'العنوان:' }} {{ $party['address'] }}</div>
                            @endif
                            @if(!empty($meta['show_customer_tax_number']) && !empty($party['tax_number']))
                                <div class="muted">{{ $isEnglishOnly ? 'Tax / ID:' : 'الرقم الضريبي / الهوية:' }} <span class="mono">{{ $party['tax_number'] }}</span></div>
                            @endif
                        </div>
                    </td>
                @endif
                <td style="width: {{ (!$isReport && !empty($meta['show_customer_box'])) ? '50%' : '100%' }};">
                    <div class="info-box">
                        <div style="font-weight: 800; color: {{ $primaryColor }}; margin-bottom: 3px; font-size: 10.5px;">
                            {{ $isEnglishOnly ? 'Document Details' : 'بيانات المستند' }}
                        </div>
                        <table style="font-size: 9.8px;">
                            @if(!empty($meta['show_date']))
                                <tr>
                                    <td class="muted" style="width: 38%;">{{ $isEnglishOnly ? 'Date:' : 'التاريخ:' }}</td>
                                    <td class="mono fw-bold">{{ $doc['date'] ?? '' }} @if(!empty($meta['show_time']) && !empty($doc['time'])) {{ $doc['time'] }} @endif</td>
                                </tr>
                            @endif
                            @if(!empty($meta['show_branch']) && !empty($doc['branch']))
                                <tr>
                                    <td class="muted">{{ $isEnglishOnly ? 'Branch:' : 'الفرع / المخزن:' }}</td>
                                    <td>{{ $doc['branch'] }}</td>
                                </tr>
                            @endif
                            @if(!empty($meta['show_cashier']) && !empty($doc['cashier']))
                                <tr>
                                    <td class="muted">{{ $isEnglishOnly ? 'Issued By:' : 'المسؤول:' }}</td>
                                    <td>{{ $doc['cashier'] }}</td>
                                </tr>
                            @endif
                            @if(!empty($meta['show_payment_method']) && !empty($doc['payment_method_label']))
                                <tr>
                                    <td class="muted">{{ $isEnglishOnly ? 'Payment:' : 'طريقة الدفع:' }}</td>
                                    <td class="fw-bold">{{ $doc['payment_method_label'] }}</td>
                                </tr>
                            @endif
                            @if(!empty($meta['show_reference_number']) && !empty($doc['reference_number']))
                                <tr>
                                    <td class="muted">{{ $isEnglishOnly ? 'Reference:' : 'المرجع:' }}</td>
                                    <td class="mono fw-bold">{{ $doc['reference_number'] }}</td>
                                </tr>
                            @endif
                        </table>
                    </div>
                </td>
            </tr>
        </table>

        {{-- Maintenance Device Intake Box --}}
        @if(!empty($maintenance))
            <div class="info-box" style="margin-bottom: 10px;">
                <div style="font-weight: 800; color: {{ $primaryColor }}; margin-bottom: 4px; font-size: 10.5px;">
                    {{ $isEnglishOnly ? 'Device & Fault Information' : 'بيانات الجهاز والعطل المبلّغ' }}
                </div>
                <table style="font-size: 9.8px;">
                    <tr>
                        <td style="width: 50%;"><strong>{{ $isEnglishOnly ? 'Device:' : 'الجهاز:' }}</strong> {{ $maintenance['device'] ?? '' }}</td>
                        <td style="width: 50%;"><strong>{{ $isEnglishOnly ? 'Serial/IMEI:' : 'السيريال / IMEI:' }}</strong> <span class="mono">{{ $maintenance['serial'] ?? '—' }}</span></td>
                    </tr>
                    <tr>
                        <td><strong>{{ $isEnglishOnly ? 'Color:' : 'اللون:' }}</strong> {{ $maintenance['color'] ?: '—' }}</td>
                        <td><strong>{{ $isEnglishOnly ? 'Technician:' : 'الفني:' }}</strong> {{ $maintenance['technician'] ?: '—' }}</td>
                    </tr>
                    @if(!empty($maintenance['accessories']))
                        <tr>
                            <td colspan="2"><strong>{{ $isEnglishOnly ? 'Accessories:' : 'الملحقات المستلمة:' }}</strong> {{ implode('، ', $maintenance['accessories']) }}</td>
                        </tr>
                    @endif
                    <tr>
                        <td colspan="2"><strong>{{ $isEnglishOnly ? 'Reported Fault:' : 'العطل المبلّغ:' }}</strong> {{ $maintenance['reported_fault'] ?? '' }}</td>
                    </tr>
                    @if(!empty($maintenance['diagnosis']))
                        <tr>
                            <td colspan="2"><strong>{{ $isEnglishOnly ? 'Diagnosis:' : 'التشخيص:' }}</strong> {{ $maintenance['diagnosis'] }}</td>
                        </tr>
                    @endif
                </table>
            </div>
        @endif

        @if($isReport)
            {{-- Report KPIs --}}
            @if(!empty($data['kpis']))
                <table style="margin-bottom: 10px; border-spacing: 6px; border-collapse: separate;">
                    <tr>
                        @foreach($data['kpis'] as $kpi)
                            <td class="kpi-cell" style="width: {{ round(100 / max(1, count($data['kpis'])), 2) }}%;">
                                <div class="muted">{{ $kpi['label'] }}</div>
                                <div class="kpi-value">{{ $kpi['value'] }}</div>
                                @if(!empty($kpi['hint']))
                                    <div style="font-size: 8.5px; color: {{ $mutedColor }};">{{ $kpi['hint'] }}</div>
                                @endif
                            </td>
                        @endforeach
                    </tr>
                </table>
            @endif

            {{-- Primary Report Table --}}
            @if(!empty($data['report_columns']) && !empty($data['report_rows']))
                <table class="items-table {{ !empty($tableCfg['striped']) ? 'striped' : '' }}">
                    <thead>
                        <tr>
                            @foreach($data['report_columns'] as $col)
                                <th style="text-align: {{ $safeAlign($col['align'] ?? null) }};">{{ $col['label'] }}</th>
                            @endforeach
                        </tr>
                    </thead>
                    <tbody>
                        @foreach($data['report_rows'] as $row)
                            <tr>
                                @foreach($data['report_columns'] as $col)
                                    <td style="text-align: {{ $safeAlign($col['align'] ?? null) }};">{{ $row[$col['key']] ?? '' }}</td>
                                @endforeach
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            @endif

            {{-- Extra Report Sections --}}
            @foreach(($data['report_sections'] ?? []) as $section)
                @if(!empty($section['title']))
                    <div class="section-title">{{ $section['title'] }}</div>
                @endif
                @if(!empty($section['columns']) && !empty($section['rows']))
                    <table class="items-table {{ !empty($tableCfg['striped']) ? 'striped' : '' }}">
                        <thead>
                            <tr>
                                @foreach($section['columns'] as $col)
                                    <th style="text-align: {{ $safeAlign(is_array($col) ? ($col['align'] ?? null) : null) }};">
                                        {{ is_array($col) ? ($col['label'] ?? $col['key'] ?? '') : $col }}
                                    </th>
                                @endforeach
                            </tr>
                        </thead>
                        <tbody>
                            @foreach($section['rows'] as $row)
                                <tr>
                                    @foreach($section['columns'] as $col)
                                        @php $key = is_array($col) ? ($col['key'] ?? '') : $col; @endphp
                                        <td style="text-align: {{ $safeAlign(is_array($col) ? ($col['align'] ?? null) : null) }};">
                                            {{ is_array($row) ? ($row[$key] ?? '') : '' }}
                                        </td>
                                    @endforeach
                                </tr>
                            @endforeach
                        </tbody>
                    </table>
                @endif
            @endforeach
        @else
            {{-- Line Items Table --}}
            <table class="items-table {{ !empty($tableCfg['striped']) ? 'striped' : '' }}">
                <thead>
                    <tr>
                        @if(!empty($tableCfg['show_index']))
                            <th class="text-center" style="width: 30px;">#</th>
                        @endif
                        <th>{{ $isEnglishOnly ? 'Description' : 'الصنف / الوصف' }}@if($isBilingual) <span style="font-weight:400; font-size:8.5px;"> / Item</span>@endif</th>
                        @if(!empty($tableCfg['show_sku']))
                            <th class="text-center nowrap">{{ $isEnglishOnly ? 'SKU' : 'الرمز' }}</th>
                        @endif
                        @if(!empty($tableCfg['show_unit']))
                            <th class="text-center nowrap">{{ $isEnglishOnly ? 'Unit' : 'الوحدة' }}</th>
                        @endif
                        @if(!empty($tableCfg['show_qty']))
                            <th class="text-center nowrap">{{ $isEnglishOnly ? 'Qty' : 'الكمية' }}</th>
                        @endif
                        @if(!empty($tableCfg['show_unit_price']))
                            <th class="text-end nowrap">{{ $isEnglishOnly ? 'Price' : 'السعر' }}</th>
                        @endif
                        @if(!empty($tableCfg['show_discount']))
                            <th class="text-end nowrap">{{ $isEnglishOnly ? 'Disc.' : 'الخصم' }}</th>
                        @endif
                        @if(!empty($tableCfg['show_tax']))
                            <th class="text-end nowrap">{{ $isEnglishOnly ? 'VAT' : 'الضريبة' }}</th>
                        @endif
                        @if(!empty($tableCfg['show_total']))
                            <th class="text-end nowrap">{{ $isEnglishOnly ? 'Total' : 'الإجمالي' }}</th>
                        @endif
                    </tr>
                </thead>
                <tbody>
                    @foreach($items as $item)
                        <tr>
                            @if(!empty($tableCfg['show_index']))
                                <td class="text-center muted">{{ $item['index'] }}</td>
                            @endif
                            <td>
                                <div class="fw-bold">{{ $item['name'] }}</div>
                                @if(!empty($tableCfg['show_barcode']) && !empty($item['barcode']))
                                    <div class="muted mono">{{ $item['barcode'] }}</div>
                                @endif
                                @if(!empty($item['notes']))
                                    <div class="muted">{{ $item['notes'] }}</div>
                                @endif
                            </td>
                            @if(!empty($tableCfg['show_sku']))
                                <td class="text-center mono">{{ $item['sku'] ?: '—' }}</td>
                            @endif
                            @if(!empty($tableCfg['show_unit']))
                                <td class="text-center">{{ $item['unit'] }}</td>
                            @endif
                            @if(!empty($tableCfg['show_qty']))
                                <td class="text-center nowrap">{{ $item['qty_fmt'] }}</td>
                            @endif
                            @if(!empty($tableCfg['show_unit_price']))
                                <td class="text-end nowrap">{{ $item['unit_price_fmt'] }}</td>
                            @endif
                            @if(!empty($tableCfg['show_discount']))
                                <td class="text-end nowrap">{{ $item['discount_fmt'] }}</td>
                            @endif
                            @if(!empty($tableCfg['show_tax']))
                                <td class="text-end nowrap">{{ $item['tax_fmt'] }}</td>
                            @endif
                            @if(!empty($tableCfg['show_total']))
                                <td class="text-end fw-bold nowrap">{{ $item['total_fmt'] }}</td>
                            @endif
                        </tr>
                    @endforeach
                </tbody>
            </table>

            {{-- Totals + QR Side by Side --}}
            <table style="margin-top: 10px;">
                <tr>
                    <td style="width: 48%; vertical-align: top;">
                        @if($showQr)
                            <div style="display: inline-block; padding: 6px; border: 1px solid #e2e8f0; border-radius: 6px; text-align: center;">
                                <img src="{{ $codes['qr_data_uri'] }}" alt="QR" width="{{ $qrSize }}" height="{{ $qrSize }}" style="width: {{ $qrSize }}px; height: {{ $qrSize }}px;" />
                                @if(!empty($codesCfg['qr_label']))
                                    <div class="muted" style="margin-top: 3px; font-size: 8.5px;">{{ $codesCfg['qr_label'] }}</div>
                                @endif
                            </div>
                        @endif
                        @if($showBarcode && $barcodePosition === 'footer')
                            <div style="margin-top: 8px;">
                                <img src="{{ $codes['barcode_data_uri'] }}" alt="barcode" style="height: 30px; width: auto; max-width: 210px;" />
                                <div class="mono muted">{{ $codes['barcode_value'] }}</div>
                            </div>
                        @endif
                    </td>
                    <td style="width: 52%; vertical-align: top;">
                        <table class="totals-table">
                            @if(!empty($totalsCfg['show_subtotal']))
                                <tr>
                                    <td>{{ $isEnglishOnly ? 'Subtotal' : 'المجموع قبل الضريبة' }}@if($isBilingual) <span class="muted"> / Subtotal</span>@endif</td>
                                    <td class="text-end nowrap">{{ $totals['subtotal_fmt'] }} {{ $currencySymbol }}</td>
                                </tr>
                            @endif
                            @if(!empty($totalsCfg['show_discount']) && (float) ($totals['discount'] ?? 0) > 0)
                                <tr>
                                    <td>{{ $isEnglishOnly ? 'Discount' : 'إجمالي الخصم' }}@if($isBilingual) <span class="muted"> / Discount</span>@endif</td>
                                    <td class="text-end nowrap">-{{ $totals['discount_fmt'] }} {{ $currencySymbol }}</td>
                                </tr>
                            @endif
                            @if(!empty($totalsCfg['show_tax_breakdown']))
                                <tr>
                                    <td>{{ $isEnglishOnly ? 'VAT' : 'ضريبة القيمة المضافة' }} ({{ rtrim(rtrim(number_format((float) ($store['vat_rate'] ?? 15), 2), '0'), '.') }}%)</td>
                                    <td class="text-end nowrap">{{ $totals['tax_fmt'] }} {{ $currencySymbol }}</td>
                                </tr>
                            @endif
                            @if(!empty($totalsCfg['show_delivery_fee']) && (float) ($totals['delivery_fee'] ?? 0) > 0)
                                <tr>
                                    <td>{{ $isEnglishOnly ? 'Delivery Fee' : 'رسوم التوصيل / الشحن' }}</td>
                                    <td class="text-end nowrap">{{ $totals['delivery_fee_fmt'] }} {{ $currencySymbol }}</td>
                                </tr>
                            @endif
                            @if(!empty($totalsCfg['show_grand_total']))
                                <tr class="grand-total">
                                    <td>{{ $isEnglishOnly ? 'Grand Total' : 'الإجمالي المستحق' }}@if($isBilingual) <span style="font-weight:400; font-size:9px;"> / Total</span>@endif</td>
                                    <td class="text-end nowrap">{{ $totals['grand_total_fmt'] }} {{ $currencySymbol }}</td>
                                </tr>
                            @endif
                            @if(!empty($totalsCfg['show_paid']))
                                <tr>
                                    <td>{{ $isEnglishOnly ? 'Paid Amount' : 'المدفوع' }}</td>
                                    <td class="text-end nowrap">{{ $totals['paid_fmt'] }} {{ $currencySymbol }}</td>
                                </tr>
                            @endif
                            @if(!empty($totalsCfg['show_remaining']) && (float) ($totals['remaining'] ?? 0) > 0)
                                <tr>
                                    <td>{{ $isEnglishOnly ? 'Balance Due' : 'المتبقي' }}</td>
                                    <td class="text-end fw-bold nowrap">{{ $totals['remaining_fmt'] }} {{ $currencySymbol }}</td>
                                </tr>
                            @endif
                        </table>
                    </td>
                </tr>
            </table>

            @if(!empty($totalsCfg['show_amount_in_words']) && !empty($totals['amount_in_words']))
                <div class="amount-words">
                    {{ $totals['amount_in_words'] }}
                </div>
            @endif
        @endif

        {{-- Notes & Terms --}}
        @if((!empty($footerCfg['show_notes']) && !empty($doc['notes'])) || (!empty($footerCfg['show_terms']) && !empty($doc['terms'])))
            <div style="margin-top: 10px; font-size: 9.5px; line-height: 1.55;">
                @if(!empty($footerCfg['show_notes']) && !empty($doc['notes']))
                    <div><strong>{{ $isEnglishOnly ? 'Notes:' : 'ملاحظات:' }}</strong> {{ $doc['notes'] }}</div>
                @endif
                @if(!empty($footerCfg['show_terms']) && !empty($doc['terms']))
                    <div class="muted" style="margin-top: 3px;"><strong>{{ $isEnglishOnly ? 'Terms:' : 'الشروط والأحكام:' }}</strong> {{ $doc['terms'] }}</div>
                @endif
            </div>
        @endif

        {{-- Signatures & Stamp --}}
        @if(!empty($footerCfg['show_signature_boxes']) || (!empty($footerCfg['show_stamp']) && (!empty($store['stamp_data_uri']) || !empty($store['signature_data_uri']))))
            <table style="margin-top: 18px;">
                <tr>
                    <td style="width: 35%; text-align: center; vertical-align: bottom;">
                        <div class="sig-box">{{ $footerCfg['signature_left_label'] ?? ($isEnglishOnly ? 'Customer Signature' : 'توقيع العميل') }}</div>
                    </td>
                    <td style="width: 30%; text-align: center; vertical-align: bottom;">
                        @if(!empty($footerCfg['show_stamp']) && !empty($store['stamp_data_uri']))
                            <img src="{{ $store['stamp_data_uri'] }}" alt="stamp" style="max-height: 68px; width: auto;" />
                        @endif
                    </td>
                    <td style="width: 35%; text-align: center; vertical-align: bottom;">
                        @if(!empty($footerCfg['show_stamp']) && !empty($store['signature_data_uri']))
                            <div style="margin-bottom: -22px;">
                                <img src="{{ $store['signature_data_uri'] }}" alt="signature" style="max-height: 46px; width: auto;" />
                            </div>
                        @endif
                        <div class="sig-box">{{ $footerCfg['signature_right_label'] ?? ($isEnglishOnly ? 'Authorized Stamp & Signature' : 'الختم والتوقيع المعتمد') }}</div>
                    </td>
                </tr>
            </table>
        @endif

        {{-- Footer --}}
        <hr class="divider" style="margin-top: 14px;" />
        <table style="font-size: 9px;">
            <tr>
                <td class="text-start muted">
                    @if(!empty($footerCfg['show_thank_you']))
                        <strong style="color: {{ $primaryColor }};">{{ $footerCfg['thank_you_text'] ?? 'شكراً لتعاملكم معنا' }}</strong> &nbsp;
                    @endif
                    @if(!empty($footerCfg['custom_footer_text']))
                        {{ $footerCfg['custom_footer_text'] }}
                    @elseif(!empty($store['receipt_footer']))
                        {{ $store['receipt_footer'] }}
                    @endif
                </td>
                <td class="text-end muted nowrap">
                    @if(!empty($footerCfg['show_powered_by']))
                        تم بواسطة مقترن كاشير | MUQTAREN Cashier
                    @endif
                </td>
            </tr>
        </table>
    @endif
</div>
</body>
</html>
