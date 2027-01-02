<?php

declare(strict_types=1);

namespace App\Services\Printing;

use App\Models\InvoiceTemplate;
use App\Services\Printing\DTO\PdfRenderOptions;
use Illuminate\Support\Facades\View;

final class InvoiceTemplateRenderer
{
    public function __construct(
        private readonly CustomHtmlSanitizer $sanitizer,
    ) {}

    /**
     * Render a template + document data array into a self-contained HTML5 document.
     *
     * @param  InvoiceTemplate|array<string, mixed>  $template
     * @param  array<string, mixed>  $data
     */
    public function renderHtml(InvoiceTemplate|array $template, array $data): string
    {
        $meta = $this->normalizeTemplate($template);
        $config = TemplateConfigSchema::merge($meta['config_json'], $meta['document_type'], $meta['paper_size']);
        $isRtl = $meta['language_mode'] !== 'en';

        if ($meta['layout_key'] === 'custom_html' && trim($meta['custom_html']) !== '') {
            $compiledBody = $this->sanitizer->compile($meta['custom_html'], $data);
            $safeCss = $this->sanitizer->sanitizeCss($meta['custom_css']);

            return $this->wrapCustomHtml($compiledBody, $safeCss, $meta, $config, $data, $isRtl);
        }

        $safeCustomCss = $this->sanitizer->sanitizeCss($meta['custom_css']);

        return View::make('printing.document', [
            'template' => $meta,
            'config' => $config,
            'data' => $data,
            'isRtl' => $isRtl,
            'isThermal' => in_array(strtolower($meta['paper_size']), ['58mm', '80mm'], true),
            'customCss' => $safeCustomCss,
        ])->render();
    }

    /**
     * Compute PdfRenderOptions from template metadata and document item count.
     *
     * @param  InvoiceTemplate|array<string, mixed>  $template
     * @param  array<string, mixed>  $data
     */
    public function renderOptions(InvoiceTemplate|array $template, array $data): PdfRenderOptions
    {
        $meta = $this->normalizeTemplate($template);
        $config = TemplateConfigSchema::merge($meta['config_json'], $meta['document_type'], $meta['paper_size']);
        $page = $config['page'] ?? [];

        $isThermal = in_array(strtolower($meta['paper_size']), ['58mm', '80mm'], true);
        $estimatedHeightMm = null;
        if ($isThermal) {
            $itemCount = count($data['items'] ?? []);
            $rowCount = count($data['report_rows'] ?? []);
            $hasQr = !empty($data['codes']['qr_data_uri']);
            $hasBarcode = !empty($data['codes']['barcode_data_uri']);
            $estimatedHeightMm = 115.0 + (($itemCount + $rowCount) * 8.5) + ($hasQr ? 32.0 : 0.0) + ($hasBarcode ? 18.0 : 0.0);
        }

        return new PdfRenderOptions(
            paperSize: $meta['paper_size'],
            orientation: $meta['orientation'],
            marginTopMm: (float) ($page['margin_top_mm'] ?? ($isThermal ? 2.5 : 10.0)),
            marginRightMm: (float) ($page['margin_right_mm'] ?? ($isThermal ? 2.5 : 10.0)),
            marginBottomMm: (float) ($page['margin_bottom_mm'] ?? ($isThermal ? 2.5 : 10.0)),
            marginLeftMm: (float) ($page['margin_left_mm'] ?? ($isThermal ? 2.5 : 10.0)),
            title: (string) ($data['document']['number'] ?? $meta['name']),
            estimatedHeightMm: $estimatedHeightMm,
            isRtl: $meta['language_mode'] !== 'en',
        );
    }

    /**
     * @param  InvoiceTemplate|array<string, mixed>  $template
     * @return array<string, mixed>
     */
    private function normalizeTemplate(InvoiceTemplate|array $template): array
    {
        if ($template instanceof InvoiceTemplate) {
            return [
                'id' => $template->id,
                'document_type' => $template->document_type,
                'name' => $template->name,
                'paper_size' => $template->paper_size ?: 'A4',
                'orientation' => $template->orientation ?: 'portrait',
                'layout_key' => $template->layout_key ?: 'classic',
                'language_mode' => $template->language_mode ?: 'ar',
                'config_json' => is_array($template->config_json) ? $template->config_json : [],
                'custom_html' => (string) ($template->custom_html ?? ''),
                'custom_css' => (string) ($template->custom_css ?? ''),
            ];
        }

        return [
            'id' => $template['id'] ?? null,
            'document_type' => (string) ($template['document_type'] ?? 'sales_invoice'),
            'name' => (string) ($template['name'] ?? 'Preview Template'),
            'paper_size' => (string) ($template['paper_size'] ?? 'A4'),
            'orientation' => (string) ($template['orientation'] ?? 'portrait'),
            'layout_key' => (string) ($template['layout_key'] ?? 'classic'),
            'language_mode' => (string) ($template['language_mode'] ?? 'ar'),
            'config_json' => is_array($template['config_json'] ?? null) ? $template['config_json'] : [],
            'custom_html' => (string) ($template['custom_html'] ?? ''),
            'custom_css' => (string) ($template['custom_css'] ?? ''),
        ];
    }

    /**
     * @param  array<string, mixed>  $meta
     * @param  array<string, mixed>  $config
     * @param  array<string, mixed>  $data
     */
    private function wrapCustomHtml(
        string $body,
        string $safeCss,
        array $meta,
        array $config,
        array $data,
        bool $isRtl,
    ): string {
        $dir = $isRtl ? 'rtl' : 'ltr';
        $lang = $isRtl ? 'ar' : 'en';
        $rawPaper = (string) ($meta['paper_size'] ?? 'A4');
        $paper = in_array($rawPaper, ['A4', 'A5', '58mm', '80mm', 'Letter'], true) ? $rawPaper : 'A4';
        $orientation = strtolower((string) ($meta['orientation'] ?? 'portrait')) === 'landscape' ? 'landscape' : 'portrait';
        $pageSizeRule = in_array(strtolower($paper), ['58mm', '80mm'], true)
            ? "{$paper} auto"
            : "{$paper} {$orientation}";

        $pageCfg = $config['page'] ?? [];
        $mt = max(0.0, min(40.0, (float) ($pageCfg['margin_top_mm'] ?? 8)));
        $mr = max(0.0, min(40.0, (float) ($pageCfg['margin_right_mm'] ?? 8)));
        $mb = max(0.0, min(40.0, (float) ($pageCfg['margin_bottom_mm'] ?? 8)));
        $ml = max(0.0, min(40.0, (float) ($pageCfg['margin_left_mm'] ?? 8)));
        $fontSize = max(7, min(24, (int) ($config['branding']['font_size_base'] ?? 11)));
        $rawTextColor = $config['branding']['text_color'] ?? '#0f172a';
        $textColor = (is_string($rawTextColor) && preg_match('/^#[0-9a-fA-F]{3,8}$/', trim($rawTextColor)))
            ? trim($rawTextColor)
            : '#0f172a';
        $safeCss = $this->sanitizer->sanitizeCss($safeCss);
        $title = e((string) ($data['document']['number'] ?? $meta['name']));

        return <<<HTML
<!DOCTYPE html>
<html lang="{$lang}" dir="{$dir}">
<head>
<meta charset="UTF-8">
<title>{$title}</title>
<style>
@page { size: {$pageSizeRule}; margin: {$mt}mm {$mr}mm {$mb}mm {$ml}mm; }
* { box-sizing: border-box; }
html, body {
    margin: 0;
    padding: 0;
    direction: {$dir};
    font-family: "Cairo", "Tajawal", "DejaVu Sans", sans-serif;
    font-size: {$fontSize}px;
    color: {$textColor};
    background: #ffffff;
    line-height: 1.5;
}
table { width: 100%; border-collapse: collapse; }
img { max-width: 100%; }
{$safeCss}
</style>
</head>
<body>
{$body}
</body>
</html>
HTML;
    }
}
