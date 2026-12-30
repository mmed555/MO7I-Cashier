<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\InvoiceTemplate;
use App\Models\NotificationEventRule;
use App\Models\TemplateRevision;
use App\Models\WhatsAppTemplate;
use App\Services\Notifications\NotificationEventRegistry;
use App\Services\Printing\CustomHtmlSanitizer;
use App\Services\Printing\TemplateConfigSchema;
use App\Services\WhatsApp\WhatsAppMessageComposer;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;

class TemplateCenterController extends Controller
{
    public function __construct(
        private readonly NotificationEventRegistry $registry,
        private readonly CustomHtmlSanitizer $sanitizer,
    ) {}

    private function resolveTenantId(Request $request): ?int
    {
        if (app()->bound('current_tenant_id') && app('current_tenant_id') !== null) {
            return (int) app('current_tenant_id');
        }

        return $request->user()?->tenant_id ? (int) $request->user()->tenant_id : null;
    }

    private function resolveValidatedBranchId(?int $tenantId, mixed $rawBranchId): int|false|null
    {
        if ($rawBranchId === null || $rawBranchId === '' || $rawBranchId === 'all') {
            return null;
        }
        $branchId = (int) $rawBranchId;
        if ($branchId <= 0 || ! Schema::hasTable('branches')) {
            return false;
        }

        $query = Branch::withoutGlobalScopes()->where('id', $branchId);
        if ($tenantId !== null) {
            $query->where('tenant_id', $tenantId);
        } else {
            return false;
        }

        return $query->exists() ? $branchId : false;
    }

    /**
     * @return array<int, array{id: int, name: string, is_main: bool}>
     */
    public static function activeBranchesForTenant(?int $tenantId): array
    {
        if ($tenantId === null || ! Schema::hasTable('branches')) {
            return [];
        }

        return Branch::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('is_active', true)
            ->orderByDesc('is_main')
            ->orderBy('name')
            ->get(['id', 'name', 'is_main'])
            ->map(fn (Branch $b): array => [
                'id' => (int) $b->id,
                'name' => (string) $b->name,
                'is_main' => (bool) $b->is_main,
            ])
            ->values()
            ->all();
    }

    /**
     * Unified metadata for the Templates Center (single source of truth for variables, branches, links).
     */
    public function meta(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);

        return response()->json([
            'status' => 'success',
            'data' => [
                'categories' => NotificationEventRegistry::CATEGORIES,
                'variables_catalog' => NotificationEventRegistry::variableCatalog(),
                'branches' => self::activeBranchesForTenant($tenantId),
                'canonical_whatsapp_templates' => WhatsAppMessageComposer::defaultTemplates(),
                'event_links' => NotificationEventRegistry::whatsappEventLinks(),
                'revisions_table_ready' => Schema::hasTable('template_revisions'),
                'branch_overrides_ready' => Schema::hasTable('notification_event_rules')
                    && Schema::hasColumn('notification_event_rules', 'branch_id'),
            ],
        ]);
    }

    /**
     * Build live preview sample variables from the tenant's latest real records.
     */
    public function previewSample(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId($request);
        $branchId = $this->resolveValidatedBranchId($tenantId, $request->query('branch_id'));
        if ($branchId === false) {
            return response()->json([
                'status' => 'error',
                'message' => 'الفرع المحدد غير موجود أو لا ينتمي لهذا المتجر.',
            ], 404);
        }

        return response()->json([
            'status' => 'success',
            'data' => $this->registry->buildPreviewSample($tenantId, $branchId),
        ]);
    }

    /**
     * List the latest 25 version revisions for a template (notification event, WhatsApp template, or invoice template).
     */
    public function revisions(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'type' => ['required', 'string', 'in:notification_event,whatsapp_template,invoice_template'],
            'key' => ['required', 'string', 'max:120'],
            'branch_id' => ['nullable', 'integer'],
        ]);

        $tenantId = $this->resolveTenantId($request);
        $type = (string) $validated['type'];
        $key = trim((string) $validated['key']);
        $branchId = null;

        if ($type === 'notification_event') {
            $resolvedBranch = $this->resolveValidatedBranchId($tenantId, $validated['branch_id'] ?? null);
            if ($resolvedBranch === false) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'الفرع المحدد غير موجود أو لا ينتمي لهذا المتجر.',
                ], 404);
            }
            $branchId = $resolvedBranch;
        }

        if (! Schema::hasTable('template_revisions')) {
            return response()->json([
                'status' => 'success',
                'data' => [],
                'revisions_table_ready' => false,
            ]);
        }

        $query = TemplateRevision::query()
            ->with('creator:id,name')
            ->where('template_type', $type)
            ->where('template_key', $key);

        if ($tenantId !== null) {
            $query->where('tenant_id', $tenantId);
        } else {
            $query->whereNull('tenant_id');
        }

        if ($type === 'notification_event') {
            if ($branchId !== null) {
                $query->where('branch_id', $branchId);
            } else {
                $query->whereNull('branch_id');
            }
        }

        $items = $query
            ->orderByDesc('version')
            ->limit(25)
            ->get()
            ->map(fn (TemplateRevision $rev): array => [
                'id' => (int) $rev->id,
                'template_type' => (string) $rev->template_type,
                'template_key' => (string) $rev->template_key,
                'branch_id' => $rev->branch_id !== null ? (int) $rev->branch_id : null,
                'version' => (int) $rev->version,
                'snapshot_json' => $rev->snapshot_json ?? [],
                'change_summary' => $rev->change_summary,
                'created_by' => $rev->created_by !== null ? (int) $rev->created_by : null,
                'author_name' => $rev->creator?->name ?: 'النظام',
                'created_at' => $rev->created_at?->toIso8601String(),
            ])
            ->values();

        return response()->json([
            'status' => 'success',
            'data' => $items,
            'revisions_table_ready' => true,
        ]);
    }

    /**
     * Restore a saved revision snapshot with 1-click rollback, recording a new audit revision.
     */
    public function restoreRevision(Request $request, int $id): JsonResponse
    {
        if (! Schema::hasTable('template_revisions')) {
            return response()->json([
                'status' => 'error',
                'message' => 'جدول سجل نسخ القوالب غير مفعّل بعد.',
            ], 503);
        }

        $tenantId = $this->resolveTenantId($request);
        $userId = $request->user()?->id ? (int) $request->user()->id : null;

        $revQuery = TemplateRevision::query()->where('id', $id);
        if ($tenantId !== null) {
            $revQuery->where('tenant_id', $tenantId);
        } else {
            $revQuery->whereNull('tenant_id');
        }
        $rev = $revQuery->first();

        if (! $rev) {
            return response()->json([
                'status' => 'error',
                'message' => 'النسخة المطلوبة غير موجودة.',
            ], 404);
        }

        $snapshot = is_array($rev->snapshot_json) ? $rev->snapshot_json : [];
        $summary = "استعادة النسخة v{$rev->version}";

        if ($rev->template_type === 'notification_event') {
            $eventCode = (string) $rev->template_key;
            $def = NotificationEventRegistry::find($eventCode);
            if (! $def) {
                return response()->json(['status' => 'error', 'message' => 'الحدث المرتبط بهذه النسخة غير موجود.'], 404);
            }
            if (! Schema::hasTable('notification_event_rules')) {
                return response()->json(['status' => 'error', 'message' => 'جدول قواعد الإشعارات غير مفعّل بعد.'], 503);
            }

            $branchId = $rev->branch_id !== null ? (int) $rev->branch_id : null;
            $hasBranchColumn = Schema::hasColumn('notification_event_rules', 'branch_id');
            $hasPdfColumn = Schema::hasColumn('notification_event_rules', 'whatsapp_attach_pdf');

            $ruleQuery = NotificationEventRule::query()->where('event_code', $eventCode);
            if ($tenantId !== null) {
                $ruleQuery->where('tenant_id', $tenantId);
            } else {
                $ruleQuery->whereNull('tenant_id');
            }
            if ($hasBranchColumn) {
                if ($branchId !== null) {
                    $ruleQuery->where('branch_id', $branchId);
                } else {
                    $ruleQuery->whereNull('branch_id');
                }
            }

            $rule = $ruleQuery->first() ?? new NotificationEventRule([
                'tenant_id' => $tenantId,
                'event_code' => $eventCode,
                ...($hasBranchColumn ? ['branch_id' => $branchId] : []),
            ]);

            $defaults = $def['default_channels'];
            $rule->is_active = (bool) ($snapshot['is_active'] ?? true);
            $rule->in_app_enabled = (bool) ($snapshot['in_app_enabled'] ?? ($defaults['in_app'] ?? false));
            $rule->device_enabled = (bool) ($snapshot['device_enabled'] ?? ($defaults['device'] ?? false));
            $rule->whatsapp_enabled = (bool) ($snapshot['whatsapp_enabled'] ?? ($defaults['whatsapp'] ?? false));
            if ($hasPdfColumn) {
                $rule->whatsapp_attach_pdf = (bool) ($snapshot['whatsapp_attach_pdf'] ?? NotificationEventRegistry::defaultAttachPdfFor($eventCode));
            }
            $rule->severity = isset($snapshot['severity']) && in_array($snapshot['severity'], ['info', 'warning', 'critical'], true)
                ? (string) $snapshot['severity']
                : null;
            $rule->title_template = isset($snapshot['title_template']) && $snapshot['title_template'] !== ''
                ? (string) $snapshot['title_template']
                : null;
            $rule->body_template = isset($snapshot['body_template']) && $snapshot['body_template'] !== ''
                ? (string) $snapshot['body_template']
                : null;
            $rule->whatsapp_template = isset($snapshot['whatsapp_template']) && $snapshot['whatsapp_template'] !== ''
                ? (string) $snapshot['whatsapp_template']
                : null;
            $rule->updated_by = $userId;
            $rule->save();

            if ($branchId === null && $rule->whatsapp_template !== null && trim($rule->whatsapp_template) !== '') {
                $this->registry->syncLinkedWhatsAppTemplate($tenantId, $eventCode, $rule->whatsapp_template);
            }

            NotificationEventRegistry::recordRevision(
                $tenantId,
                $branchId,
                'notification_event',
                $eventCode,
                [
                    'is_active' => (bool) $rule->is_active,
                    'in_app_enabled' => (bool) $rule->in_app_enabled,
                    'device_enabled' => (bool) $rule->device_enabled,
                    'whatsapp_enabled' => (bool) $rule->whatsapp_enabled,
                    'whatsapp_attach_pdf' => $hasPdfColumn ? (bool) $rule->whatsapp_attach_pdf : false,
                    'severity' => $rule->severity,
                    'title_template' => $rule->title_template,
                    'body_template' => $rule->body_template,
                    'whatsapp_template' => $rule->whatsapp_template,
                ],
                $summary,
                $userId,
            );

            return response()->json([
                'status' => 'success',
                'message' => "تمت {$summary} بنجاح.",
                'data' => $this->registry->resolve($tenantId, $eventCode, $branchId),
            ]);
        }

        if ($rev->template_type === 'whatsapp_template') {
            $templateQuery = WhatsAppTemplate::withoutGlobalScopes()->where('id', (int) $rev->template_key);
            if ($tenantId !== null) {
                $templateQuery->where('tenant_id', $tenantId);
            } else {
                $templateQuery->whereNull('tenant_id');
            }
            $template = $templateQuery->first();
            if (! $template) {
                return response()->json(['status' => 'error', 'message' => 'قالب واتساب غير موجود.'], 404);
            }

            $template->fill([
                'name' => (string) ($snapshot['name'] ?? $template->name),
                'code' => (string) ($snapshot['code'] ?? $template->code),
                'category' => (string) ($snapshot['category'] ?? $template->category),
                'media_type' => (string) ($snapshot['media_type'] ?? $template->media_type),
                'message_body' => (string) ($snapshot['message_body'] ?? $template->message_body),
                'is_active' => (bool) ($snapshot['is_active'] ?? $template->is_active),
            ]);
            $template->save();

            NotificationEventRegistry::syncEventRulesFromWhatsAppTemplate(
                $tenantId,
                (string) $template->code,
                (string) $template->message_body,
            );

            NotificationEventRegistry::recordRevision(
                $tenantId,
                null,
                'whatsapp_template',
                (string) $template->id,
                [
                    'name' => (string) $template->name,
                    'code' => (string) $template->code,
                    'category' => (string) $template->category,
                    'media_type' => (string) $template->media_type,
                    'message_body' => (string) $template->message_body,
                    'is_active' => (bool) $template->is_active,
                ],
                $summary,
                $userId,
            );

            return response()->json([
                'status' => 'success',
                'message' => "تمت {$summary} ومزامنتها مع الأحداث المرتبطة.",
                'data' => $template->fresh(),
            ]);
        }

        // invoice_template
        $tplQuery = InvoiceTemplate::query()->where('id', (int) $rev->template_key);
        if ($tenantId !== null) {
            $tplQuery->where('tenant_id', $tenantId);
        } else {
            return response()->json(['status' => 'error', 'message' => 'سياق المتجر غير متوفر.'], 403);
        }
        $invoiceTpl = $tplQuery->first();
        if (! $invoiceTpl) {
            return response()->json(['status' => 'error', 'message' => 'قالب الفاتورة غير موجود.'], 404);
        }
        if ($invoiceTpl->is_system_preset) {
            return response()->json([
                'status' => 'error',
                'message' => 'لا يمكن تعديل القوالب الافتراضية للنظام مباشرة.',
                'code' => 'SYSTEM_PRESET_IMMUTABLE',
            ], 403);
        }

        $paperSize = (string) ($snapshot['paper_size'] ?? $invoiceTpl->paper_size);
        $config = is_array($snapshot['config_json'] ?? null)
            ? TemplateConfigSchema::merge($snapshot['config_json'], $invoiceTpl->document_type, $paperSize)
            : $invoiceTpl->config_json;

        $invoiceTpl->fill([
            'name' => (string) ($snapshot['name'] ?? $invoiceTpl->name),
            'description' => array_key_exists('description', $snapshot) ? $snapshot['description'] : $invoiceTpl->description,
            'paper_size' => $paperSize,
            'orientation' => (string) ($snapshot['orientation'] ?? $invoiceTpl->orientation),
            'layout_key' => (string) ($snapshot['layout_key'] ?? $invoiceTpl->layout_key),
            'language_mode' => (string) ($snapshot['language_mode'] ?? $invoiceTpl->language_mode),
            'config_json' => $config,
            'custom_html' => isset($snapshot['custom_html']) && $snapshot['custom_html'] !== null
                ? $this->sanitizer->sanitizeHtml((string) $snapshot['custom_html'])
                : null,
            'custom_css' => isset($snapshot['custom_css']) && $snapshot['custom_css'] !== null
                ? $this->sanitizer->sanitizeCss((string) $snapshot['custom_css'])
                : null,
            'is_active' => (bool) ($snapshot['is_active'] ?? $invoiceTpl->is_active),
        ]);
        $invoiceTpl->save();

        NotificationEventRegistry::recordRevision(
            $tenantId,
            null,
            'invoice_template',
            (string) $invoiceTpl->id,
            [
                'name' => (string) $invoiceTpl->name,
                'description' => $invoiceTpl->description,
                'paper_size' => (string) $invoiceTpl->paper_size,
                'orientation' => (string) $invoiceTpl->orientation,
                'layout_key' => (string) $invoiceTpl->layout_key,
                'language_mode' => (string) $invoiceTpl->language_mode,
                'config_json' => $invoiceTpl->config_json,
                'custom_html' => $invoiceTpl->custom_html,
                'custom_css' => $invoiceTpl->custom_css,
                'is_active' => (bool) $invoiceTpl->is_active,
            ],
            $summary,
            $userId,
        );

        return response()->json([
            'status' => 'success',
            'message' => "تمت {$summary} لقالب الطباعة بنجاح.",
            'data' => $invoiceTpl->fresh(),
        ]);
    }
}
