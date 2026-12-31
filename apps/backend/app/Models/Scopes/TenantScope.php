<?php

namespace App\Models\Scopes;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Scope;

class TenantScope implements Scope
{
    /**
     * Apply the scope to a given Eloquent query builder.
     */
    public function apply(Builder $builder, Model $model): void
    {
        $tenantId = app()->bound('current_tenant_id')
            ? app('current_tenant_id')
            : config('tenant.current_id');
        
        if ($tenantId) {
            $builder->where($model->getTable() . '.tenant_id', $tenantId);
            return;
        }

        // Explicit opt-out for trusted internal operations
        if (app()->bound('bypass_tenant_scope') && app('bypass_tenant_scope') === true) {
            return;
        }

        // Keep artisan commands, migrations, seeders, and queue workers functional unless explicitly unit testing
        if (app()->runningInConsole() && !app()->runningUnitTests()) {
            return;
        }

        $request = app()->bound('request') ? app('request') : null;
        if (!$request || !$request->is('api/*')) {
            return;
        }

        // Allow intentionally cross-tenant or pre-tenant-resolution routes
        if ($request->is(
            'api/super-admin/*',
            'api/auth/*',
            'api/webhooks/*',
            'api/public/*',
            'api/theme/*',
            'api/themes',
            'api/themes/*',
            'api/system-pages',
            'api/system-pages/*',
            'api/page-sections',
            'api/page-sections/*',
            'api/feedbacks',
            'api/feedbacks/*',
            'api/media/*',
            'api/mobile-audit/*'
        )) {
            return;
        }

        // Avoid recursive user lookup: only inspect an already-resolved active, non-impersonating super_admin user
        if (
            auth()->hasUser()
            && (auth()->user()?->user_type ?? null) === 'super_admin'
            && (bool) (auth()->user()?->is_active ?? false)
            && !$request->attributes->has('impersonation_session')
        ) {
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

        // Fail closed: prevent cross-tenant data leakage when tenant context is missing
        $builder->whereRaw('1 = 0');
    }
}
