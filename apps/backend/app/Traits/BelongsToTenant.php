<?php

namespace App\Traits;

use App\Models\Scopes\TenantScope;
use App\Models\Tenant;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

trait BelongsToTenant
{
    /**
     * Boot the BelongsToTenant trait.
     */
    protected static function bootBelongsToTenant(): void
    {
        static::addGlobalScope(new TenantScope);

        static::creating(function ($model) {
            $currentTenantId = app()->bound('current_tenant_id')
                ? app('current_tenant_id')
                : config('tenant.current_id');

            if (!$currentTenantId) {
                return;
            }

            if (empty($model->tenant_id)) {
                $model->tenant_id = (int) $currentTenantId;

                return;
            }

            if ((int) $model->tenant_id !== (int) $currentTenantId) {
                if (app()->bound('bypass_tenant_scope') && app('bypass_tenant_scope') === true) {
                    return;
                }

                $request = app()->bound('request') ? app('request') : null;
                $isDirectSuperAdmin = auth()->hasUser()
                    && (auth()->user()?->user_type ?? null) === 'super_admin'
                    && (bool) (auth()->user()?->is_active ?? false)
                    && !($request?->attributes?->has('impersonation_session') ?? false);

                if ($isDirectSuperAdmin) {
                    $user = auth()->user();
                    $token = $user && method_exists($user, 'currentAccessToken') ? $user->currentAccessToken() : null;
                    $abilities = is_array($token?->abilities ?? null) ? $token->abilities : [];
                    $isImpersonationToken = in_array('impersonation', $abilities, true)
                        || in_array('tenant:impersonate', $abilities, true)
                        || (is_string($token?->name ?? null) && str_starts_with($token->name, 'impersonation:'));

                    if (!$isImpersonationToken) {
                        return;
                    }
                }

                throw new \RuntimeException(
                    "Cross-tenant write rejected on " . $model::class . ": tenant_id ({$model->tenant_id}) does not match active tenant ({$currentTenantId})."
                );
            }
        });
    }

    /**
     * Get the tenant that owns the model.
     */
    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class);
    }
}
