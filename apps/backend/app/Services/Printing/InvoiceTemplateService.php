<?php

declare(strict_types=1);

namespace App\Services\Printing;

use App\Models\InvoiceTemplate;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;

final class InvoiceTemplateService
{
    /**
     * @return Collection<int, InvoiceTemplate>
     */
    public function listForTenant(?int $tenantId, ?string $documentType = null): Collection
    {
        return InvoiceTemplate::query()
            ->forTenantAndPresets($tenantId)
            ->when($documentType, fn ($q) => $q->where('document_type', $documentType))
            ->where('is_active', true)
            ->orderByDesc('is_default')
            ->orderBy('is_system_preset')
            ->orderBy('document_type')
            ->orderBy('id')
            ->get();
    }

    /**
     * Resolve effective template for a tenant + document type:
     * 1. Explicit $templateId (if owned by tenant OR system preset matching document type)
     * 2. Tenant's default active template for $documentType
     * 3. System default preset for $documentType
     * 4. First system preset for $documentType
     * 5. Transient fallback array built from TemplateConfigSchema defaults
     *
     * @return InvoiceTemplate|array<string, mixed>
     */
    public function resolveTemplate(?int $tenantId, string $documentType, ?int $templateId = null): InvoiceTemplate|array
    {
        if ($templateId !== null && $templateId > 0) {
            $explicit = InvoiceTemplate::query()
                ->forTenantAndPresets($tenantId)
                ->where('id', $templateId)
                ->first();
            if ($explicit) {
                return $explicit;
            }
        }

        if ($tenantId !== null && $tenantId > 0) {
            $tenantDefault = InvoiceTemplate::query()
                ->forTenant($tenantId)
                ->where('document_type', $documentType)
                ->where('is_active', true)
                ->orderByDesc('is_default')
                ->orderByDesc('updated_at')
                ->first();
            if ($tenantDefault) {
                return $tenantDefault;
            }
        }

        $preset = InvoiceTemplate::query()
            ->systemPresets()
            ->where('document_type', $documentType)
            ->where('is_active', true)
            ->orderByDesc('is_default')
            ->orderBy('id')
            ->first();

        if ($preset) {
            return $preset;
        }

        $paperSize = $documentType === 'pos_receipt' ? '80mm' : 'A4';

        return $this->makeTransientTemplate([
            'document_type' => $documentType,
            'name' => 'قالب افتراضي',
            'paper_size' => $paperSize,
            'orientation' => 'portrait',
            'layout_key' => $documentType === 'pos_receipt' ? 'compact' : 'modern',
            'language_mode' => 'ar',
            'config_json' => TemplateConfigSchema::defaultsFor($documentType, $paperSize),
        ]);
    }

    public function cloneTemplate(
        InvoiceTemplate $source,
        int $tenantId,
        ?int $userId = null,
        ?string $newName = null,
        bool $makeDefault = false,
    ): InvoiceTemplate {
        return DB::transaction(function () use ($source, $tenantId, $userId, $newName, $makeDefault): InvoiceTemplate {
            if ($makeDefault) {
                InvoiceTemplate::query()
                    ->forTenant($tenantId)
                    ->where('document_type', $source->document_type)
                    ->update(['is_default' => false]);
            }

            return InvoiceTemplate::create([
                'tenant_id' => $tenantId,
                'document_type' => $source->document_type,
                'name' => $newName !== null && trim($newName) !== '' ? trim($newName) : ($source->name . ' - نسخة'),
                'description' => $source->description,
                'paper_size' => $source->paper_size,
                'orientation' => $source->orientation,
                'layout_key' => $source->layout_key,
                'language_mode' => $source->language_mode,
                'config_json' => TemplateConfigSchema::merge($source->config_json, $source->document_type, $source->paper_size),
                'custom_html' => $source->custom_html,
                'custom_css' => $source->custom_css,
                'is_system_preset' => false,
                'is_default' => $makeDefault,
                'is_active' => true,
                'created_by' => $userId,
            ]);
        });
    }

    public function setDefault(InvoiceTemplate $template, int $tenantId): InvoiceTemplate
    {
        return DB::transaction(function () use ($template, $tenantId): InvoiceTemplate {
            InvoiceTemplate::query()
                ->forTenant($tenantId)
                ->where('document_type', $template->document_type)
                ->update(['is_default' => false]);

            $template->is_default = true;
            $template->is_active = true;
            $template->save();

            return $template->fresh() ?? $template;
        });
    }

    /**
     * Build a non-persisted template array for live preview / fallback.
     *
     * @param  array<string, mixed>  $attributes
     * @return array<string, mixed>
     */
    public function makeTransientTemplate(array $attributes): array
    {
        $docType = (string) ($attributes['document_type'] ?? 'sales_invoice');
        $paperSize = (string) ($attributes['paper_size'] ?? ($docType === 'pos_receipt' ? '80mm' : 'A4'));

        return [
            'id' => null,
            'document_type' => $docType,
            'name' => (string) ($attributes['name'] ?? 'معاينة قالب'),
            'paper_size' => $paperSize,
            'orientation' => (string) ($attributes['orientation'] ?? 'portrait'),
            'layout_key' => (string) ($attributes['layout_key'] ?? 'modern'),
            'language_mode' => (string) ($attributes['language_mode'] ?? 'ar'),
            'config_json' => TemplateConfigSchema::merge(
                is_array($attributes['config_json'] ?? null) ? $attributes['config_json'] : null,
                $docType,
                $paperSize
            ),
            'custom_html' => (string) ($attributes['custom_html'] ?? ''),
            'custom_css' => (string) ($attributes['custom_css'] ?? ''),
        ];
    }
}
