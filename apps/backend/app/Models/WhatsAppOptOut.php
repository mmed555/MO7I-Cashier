<?php

declare(strict_types=1);

namespace App\Models;

use App\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class WhatsAppOptOut extends Model
{
    use HasFactory, BelongsToTenant;

    protected $table = 'whatsapp_opt_outs';

    protected $guarded = [];

    public static function isOptedOut(?int $tenantId, string $normalizedPhone): bool
    {
        if ($normalizedPhone === '') {
            return false;
        }

        return static::withoutGlobalScopes()
            ->where(function ($q) use ($tenantId) {
                if ($tenantId) {
                    $q->where('tenant_id', $tenantId);
                } else {
                    $q->whereNull('tenant_id');
                }
            })
            ->where('phone', $normalizedPhone)
            ->exists();
    }
}
