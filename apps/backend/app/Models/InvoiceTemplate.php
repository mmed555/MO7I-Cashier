<?php

declare(strict_types=1);

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class InvoiceTemplate extends Model
{
    use HasFactory;

    public const DOCUMENT_TYPES = [
        'pos_receipt',
        'sales_invoice',
        'sales_return',
        'purchase_invoice',
        'purchase_return',
        'quotation',
        'maintenance_receipt',
        'z_report',
        'financial_report',
    ];

    public const PAPER_SIZES = [
        '58mm',
        '80mm',
        'A5',
        'A4',
    ];

    public const ORIENTATIONS = [
        'portrait',
        'landscape',
    ];

    public const LAYOUT_KEYS = [
        'classic',
        'modern',
        'compact',
        'zatca_standard',
        'custom_html',
    ];

    public const LANGUAGE_MODES = [
        'ar',
        'en',
        'bilingual',
    ];

    protected $fillable = [
        'tenant_id',
        'document_type',
        'name',
        'description',
        'paper_size',
        'orientation',
        'layout_key',
        'language_mode',
        'config_json',
        'custom_html',
        'custom_css',
        'is_system_preset',
        'is_default',
        'is_active',
        'created_by',
    ];

    protected $casts = [
        'config_json' => 'array',
        'is_system_preset' => 'boolean',
        'is_default' => 'boolean',
        'is_active' => 'boolean',
        'tenant_id' => 'integer',
        'created_by' => 'integer',
    ];

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function scopeSystemPresets(Builder $query): Builder
    {
        return $query
            ->where('is_system_preset', true)
            ->whereNull('tenant_id');
    }

    public function scopeForTenant(Builder $query, int $tenantId): Builder
    {
        return $query
            ->where('is_system_preset', false)
            ->where('tenant_id', $tenantId);
    }

    public function scopeForTenantAndPresets(Builder $query, ?int $tenantId): Builder
    {
        return $query->where(function (Builder $inner) use ($tenantId): void {
            $inner->where(function (Builder $presetQuery): void {
                $presetQuery->where('is_system_preset', true)->whereNull('tenant_id');
            });

            if ($tenantId !== null && $tenantId > 0) {
                $inner->orWhere('tenant_id', $tenantId);
            }
        });
    }
}
