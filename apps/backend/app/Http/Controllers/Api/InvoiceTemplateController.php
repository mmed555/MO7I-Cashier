<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\InvoiceTemplate;
use App\Services\Printing\Contracts\PdfRendererInterface;
use App\Services\Printing\CustomHtmlSanitizer;
use App\Services\Printing\DocumentDataBuilder;
use App\Services\Printing\InvoiceTemplateRenderer;
use App\Services\Printing\InvoiceTemplateService;
use App\Services\Printing\PdfRendererManager;
use App\Services\Printing\TemplateConfigSchema;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;

class InvoiceTemplateController extends Controller
{
    public function __construct(
        private readonly InvoiceTemplateService $templates,
        private readonly InvoiceTemplateRenderer $renderer,
        private readonly DocumentDataBuilder $dataBuilder,
        private readonly PdfRendererInterface $pdfRenderer,
        private readonly CustomHtmlSanitizer $sanitizer,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return $this->tenantRequiredResponse();
        }

        $docType = $request->query('document_type');
        $docType = is_string($docType) && in_array($docType, InvoiceTemplate::DOCUMENT_TYPES, true)
            ? $docType
            : null;

        $items = $this->templates->listForTenant($tenantId, $docType);

        return response()->json([
            'status' => 'success',
            'data' => $items,
            'meta' => [
                'document_types' => InvoiceTemplate::DOCUMENT_TYPES,
                'paper_sizes' => InvoiceTemplate::PAPER_SIZES,
                'layout_keys' => InvoiceTemplate::LAYOUT_KEYS,
                'language_modes' => InvoiceTemplate::LANGUAGE_MODES,
                'pdf_driver_configured' => (string) config('printing.driver', 'auto'),
            ],
        ]);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return $this->tenantRequiredResponse();
        }

        $template = InvoiceTemplate::query()
            ->forTenantAndPresets($tenantId)
            ->where('id', $id)
            ->first();

        if (!$template) {
            return response()->json([
                'status' => 'error',
                'message' => 'القالب غير موجود.',
            ], 404);
        }

        return response()->json([
            'status' => 'success',
            'data' => $template,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return $this->tenantRequiredResponse();
        }

        $rules = array_merge([
            'document_type' => ['required', 'string', Rule::in(InvoiceTemplate::DOCUMENT_TYPES)],
            'name' => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:255'],
            'paper_size' => ['nullable', 'string', Rule::in(InvoiceTemplate::PAPER_SIZES)],
            'orientation' => ['nullable', 'string', Rule::in(InvoiceTemplate::ORIENTATIONS)],
            'layout_key' => ['nullable', 'string', Rule::in(InvoiceTemplate::LAYOUT_KEYS)],
            'language_mode' => ['nullable', 'string', Rule::in(InvoiceTemplate::LANGUAGE_MODES)],
            'custom_html' => ['nullable', 'string', 'max:100000'],
            'custom_css' => ['nullable', 'string', 'max:50000'],
            'is_default' => ['nullable', 'boolean'],
            'is_active' => ['nullable', 'boolean'],
        ], TemplateConfigSchema::validationRules());

        $validated = $request->validate($rules);

        $docType = (string) $validated['document_type'];
        $paperSize = (string) ($validated['paper_size'] ?? ($docType === 'pos_receipt' ? '80mm' : 'A4'));
        $mergedConfig = TemplateConfigSchema::merge(
            is_array($validated['config_json'] ?? null) ? $validated['config_json'] : null,
            $docType,
            $paperSize
        );

        $customHtml = isset($validated['custom_html']) ? $this->sanitizer->sanitizeHtml((string) $validated['custom_html']) : null;
        $customCss = isset($validated['custom_css']) ? $this->sanitizer->sanitizeCss((string) $validated['custom_css']) : null;

        $template = InvoiceTemplate::create([
            'tenant_id' => $tenantId,
            'document_type' => $docType,
            'name' => trim((string) $validated['name']),
            'description' => isset($validated['description']) ? trim((string) $validated['description']) : null,
            'paper_size' => $paperSize,
            'orientation' => (string) ($validated['orientation'] ?? 'portrait'),
            'layout_key' => (string) ($validated['layout_key'] ?? ($docType === 'pos_receipt' ? 'classic' : 'modern')),
            'language_mode' => (string) ($validated['language_mode'] ?? 'ar'),
            'config_json' => $mergedConfig,
            'custom_html' => $customHtml,
            'custom_css' => $customCss,
            'is_system_preset' => false,
            'is_default' => false,
            'is_active' => (bool) ($validated['is_active'] ?? true),
            'created_by' => $request->user()?->id,
        ]);

        if (!empty($validated['is_default'])) {
            $template = $this->templates->setDefault($template, $tenantId);
        }

        return response()->json([
            'status' => 'success',
            'message' => 'تم إنشاء قالب الطباعة بنجاح.',
            'data' => $template,
        ], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return $this->tenantRequiredResponse();
        }

        $template = InvoiceTemplate::query()
            ->where(function ($q) use ($tenantId): void {
                $q->where('tenant_id', $tenantId)
                    ->orWhere('is_system_preset', true);
            })
            ->where('id', $id)
            ->first();

        if (!$template) {
            return response()->json([
                'status' => 'error',
                'message' => 'القالب غير موجود أو غير مصرح بتعديله.',
            ], 404);
        }

        if ($template->is_system_preset) {
            return response()->json([
                'status' => 'error',
                'message' => 'لا يمكن تعديل القوالب الافتراضية للنظام مباشرة. يرجى نسخ القالب أولاً.',
                'code' => 'SYSTEM_PRESET_IMMUTABLE',
            ], 403);
        }

        $rules = array_merge([
            'name' => ['sometimes', 'string', 'max:120'],
            'description' => ['nullable', 'string', 'max:255'],
            'paper_size' => ['sometimes', 'string', Rule::in(InvoiceTemplate::PAPER_SIZES)],
            'orientation' => ['sometimes', 'string', Rule::in(InvoiceTemplate::ORIENTATIONS)],
            'layout_key' => ['sometimes', 'string', Rule::in(InvoiceTemplate::LAYOUT_KEYS)],
            'language_mode' => ['sometimes', 'string', Rule::in(InvoiceTemplate::LANGUAGE_MODES)],
            'custom_html' => ['nullable', 'string', 'max:100000'],
            'custom_css' => ['nullable', 'string', 'max:50000'],
            'is_default' => ['nullable', 'boolean'],
            'is_active' => ['nullable', 'boolean'],
        ], TemplateConfigSchema::validationRules());

        $validated = $request->validate($rules);

        foreach (['name', 'description', 'paper_size', 'orientation', 'layout_key', 'language_mode', 'is_active'] as $field) {
            if (array_key_exists($field, $validated)) {
                $template->{$field} = $validated[$field];
            }
        }

        if (array_key_exists('config_json', $validated) && is_array($validated['config_json'])) {
            $base = TemplateConfigSchema::merge($template->config_json, $template->document_type, $template->paper_size);
            foreach ($validated['config_json'] as $section => $values) {
                if (isset($base[$section]) && is_array($base[$section]) && is_array($values)) {
                    $base[$section] = array_merge($base[$section], $values);
                }
            }
            $template->config_json = TemplateConfigSchema::merge($base, $template->document_type, $template->paper_size);
        }

        if (array_key_exists('custom_html', $validated)) {
            $template->custom_html = $validated['custom_html'] !== null
                ? $this->sanitizer->sanitizeHtml((string) $validated['custom_html'])
                : null;
        }

        if (array_key_exists('custom_css', $validated)) {
            $template->custom_css = $validated['custom_css'] !== null
                ? $this->sanitizer->sanitizeCss((string) $validated['custom_css'])
                : null;
        }

        $template->save();

        \App\Services\Notifications\NotificationEventRegistry::recordRevision(
            $tenantId,
            null,
            'invoice_template',
            (string) $template->id,
            [
                'name' => (string) $template->name,
                'description' => $template->description,
                'paper_size' => (string) $template->paper_size,
                'orientation' => (string) $template->orientation,
                'layout_key' => (string) $template->layout_key,
                'language_mode' => (string) $template->language_mode,
                'config_json' => $template->config_json,
                'custom_html' => $template->custom_html,
                'custom_css' => $template->custom_css,
                'is_active' => (bool) $template->is_active,
            ],
            'تعديل قالب الطباعة',
            $request->user()?->id ? (int) $request->user()->id : null,
        );

        if (!empty($validated['is_default'])) {
            $template = $this->templates->setDefault($template, $tenantId);
        }

        return response()->json([
            'status' => 'success',
            'message' => 'تم تحديث القالب بنجاح.',
            'data' => $template->fresh(),
        ]);
    }

    public function clone(Request $request, int $id): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return $this->tenantRequiredResponse();
        }

        $source = InvoiceTemplate::query()
            ->forTenantAndPresets($tenantId)
            ->where('id', $id)
            ->first();

        if (!$source) {
            return response()->json([
                'status' => 'error',
                'message' => 'القالب المطلوب غير موجود.',
            ], 404);
        }

        $validated = $request->validate([
            'name' => ['nullable', 'string', 'max:120'],
            'make_default' => ['nullable', 'boolean'],
        ]);

        $cloned = $this->templates->cloneTemplate(
            $source,
            $tenantId,
            $request->user()?->id,
            $validated['name'] ?? null,
            (bool) ($validated['make_default'] ?? false),
        );

        return response()->json([
            'status' => 'success',
            'message' => 'تم نسخ القالب إلى متجرك بنجاح.',
            'data' => $cloned,
        ], 201);
    }

    public function setDefault(Request $request, int $id): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return $this->tenantRequiredResponse();
        }

        $template = InvoiceTemplate::query()
            ->forTenantAndPresets($tenantId)
            ->where('id', $id)
            ->first();

        if (!$template) {
            return response()->json([
                'status' => 'error',
                'message' => 'القالب غير موجود.',
            ], 404);
        }

        if ($template->is_system_preset) {
            $cloned = $this->templates->cloneTemplate(
                $template,
                $tenantId,
                $request->user()?->id,
                $template->name . ' (افتراضي)',
                true,
            );

            return response()->json([
                'status' => 'success',
                'message' => 'تم نسخ القالب الافتراضي واعتماده كقالب متجرك الأساسي.',
                'data' => $cloned,
            ]);
        }

        $updated = $this->templates->setDefault($template, $tenantId);

        return response()->json([
            'status' => 'success',
            'message' => 'تم تعيين القالب كافتراضي بنجاح.',
            'data' => $updated,
        ]);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return $this->tenantRequiredResponse();
        }

        $template = InvoiceTemplate::query()
            ->where(function ($q) use ($tenantId): void {
                $q->where('tenant_id', $tenantId)
                    ->orWhere('is_system_preset', true);
            })
            ->where('id', $id)
            ->first();

        if (!$template) {
            return response()->json([
                'status' => 'error',
                'message' => 'القالب غير موجود أو غير مصرح بحذفه.',
            ], 404);
        }

        if ($template->is_system_preset) {
            return response()->json([
                'status' => 'error',
                'message' => 'لا يمكن حذف القوالب الافتراضية للنظام.',
                'code' => 'SYSTEM_PRESET_IMMUTABLE',
            ], 403);
        }

        $template->delete();

        return response()->json([
            'status' => 'success',
            'message' => 'تم حذف القالب بنجاح.',
        ]);
    }

    public function previewHtml(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return $this->tenantRequiredResponse();
        }

        [$template, $data] = $this->resolvePreviewPayload($request, $tenantId);
        $html = $this->renderer->renderHtml($template, $data);

        return response()->json([
            'status' => 'success',
            'data' => [
                'html' => $html,
                'document_type' => is_array($template) ? $template['document_type'] : $template->document_type,
                'paper_size' => is_array($template) ? $template['paper_size'] : $template->paper_size,
            ],
        ]);
    }

    public function previewPdf(Request $request): Response|JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        if (!$tenantId) {
            return $this->tenantRequiredResponse();
        }

        [$template, $data] = $this->resolvePreviewPayload($request, $tenantId);
        $html = $this->renderer->renderHtml($template, $data);
        $options = $this->renderer->renderOptions($template, $data);
        $pdfBytes = $this->pdfRenderer->render($html, $options);
        $driver = $this->pdfRenderer instanceof PdfRendererManager
            ? $this->pdfRenderer->activeDriver()
            : $this->pdfRenderer->name();

        $docType = is_array($template) ? $template['document_type'] : $template->document_type;
        $disposition = $request->boolean('download') ? 'attachment' : 'inline';

        return response($pdfBytes, 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => "{$disposition}; filename=\"preview-{$docType}.pdf\"",
            'X-PDF-Driver' => $driver,
            'Cache-Control' => 'no-store, private',
        ]);
    }

    /**
     * @return array{0: InvoiceTemplate|array<string, mixed>, 1: array<string, mixed>}
     */
    private function resolvePreviewPayload(Request $request, int $tenantId): array
    {
        $validated = $request->validate(array_merge([
            'template_id' => ['nullable', 'integer'],
            'document_type' => ['nullable', 'string', Rule::in(InvoiceTemplate::DOCUMENT_TYPES)],
            'document_id' => ['nullable', 'integer'],
            'name' => ['nullable', 'string', 'max:120'],
            'paper_size' => ['nullable', 'string', Rule::in(InvoiceTemplate::PAPER_SIZES)],
            'orientation' => ['nullable', 'string', Rule::in(InvoiceTemplate::ORIENTATIONS)],
            'layout_key' => ['nullable', 'string', Rule::in(InvoiceTemplate::LAYOUT_KEYS)],
            'language_mode' => ['nullable', 'string', Rule::in(InvoiceTemplate::LANGUAGE_MODES)],
            'custom_html' => ['nullable', 'string', 'max:100000'],
            'custom_css' => ['nullable', 'string', 'max:50000'],
        ], TemplateConfigSchema::validationRules()));

        $docType = (string) ($validated['document_type'] ?? 'sales_invoice');

        if (!empty($validated['template_id']) && !isset($validated['config_json']) && !isset($validated['layout_key'])) {
            $template = $this->templates->resolveTemplate($tenantId, $docType, (int) $validated['template_id']);
        } else {
            $template = $this->templates->makeTransientTemplate($validated);
        }

        $tplConfig = is_array($template)
            ? ($template['config_json'] ?? [])
            : (is_array($template->config_json) ? $template->config_json : []);
        $effectiveDocType = is_array($template) ? (string) $template['document_type'] : $template->document_type;

        if (!empty($validated['document_id']) && $effectiveDocType !== 'financial_report') {
            try {
                $data = $this->dataBuilder->build($effectiveDocType, (int) $validated['document_id'], $tenantId, $tplConfig);
            } catch (\Throwable) {
                $data = $this->dataBuilder->buildSample($effectiveDocType, $tenantId, $tplConfig);
            }
        } else {
            $data = $this->dataBuilder->buildSample($effectiveDocType, $tenantId, $tplConfig);
        }

        return [$template, $data];
    }

    private function resolveTenantId(Request $request): ?int
    {
        $user = $request->user();
        if ($user?->tenant_id) {
            return (int) $user->tenant_id;
        }
        if (app()->bound('current_tenant_id') && app('current_tenant_id')) {
            return (int) app('current_tenant_id');
        }

        return null;
    }

    private function tenantRequiredResponse(): JsonResponse
    {
        return response()->json([
            'status' => 'error',
            'message' => 'سياق المتجر غير متوفر.',
            'code' => 'TENANT_REQUIRED',
        ], 403);
    }
}
