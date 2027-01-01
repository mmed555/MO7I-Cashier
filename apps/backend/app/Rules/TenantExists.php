<?php

declare(strict_types=1);

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Support\Facades\DB;

/**
 * Defense-in-depth validation rule ensuring a referenced foreign key exists
 * strictly within the active tenant boundary (prevents cross-tenant ID probing).
 */
class TenantExists implements ValidationRule
{
    public function __construct(
        private readonly string $table,
        private readonly string $column = 'id',
        private readonly string $tenantColumn = 'tenant_id',
        private readonly bool $withoutSoftDeletes = false,
        private readonly ?int $tenantId = null,
        private readonly ?Closure $modifyQuery = null,
    ) {}

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if ($value === null || $value === '') {
            return;
        }

        $tenantId = $this->resolveTenantId();
        if ($tenantId === null || $tenantId <= 0) {
            $fail('سياق المتجر مطلوب للتحقق من القيمة المحددة.');

            return;
        }

        $query = DB::table($this->table)
            ->where($this->column, $value)
            ->where($this->tenantColumn, $tenantId);

        if ($this->withoutSoftDeletes) {
            $query->whereNull('deleted_at');
        }

        if ($this->modifyQuery !== null) {
            ($this->modifyQuery)($query, $tenantId);
        }

        if (! $query->exists()) {
            $fail('القيمة المحددة غير صالحة أو غير تابعة لهذا المتجر.');
        }
    }

    public function resolveTenantId(): ?int
    {
        if ($this->tenantId !== null) {
            return $this->tenantId > 0 ? $this->tenantId : null;
        }

        if (app()->bound('current_tenant_id') && app('current_tenant_id')) {
            return (int) app('current_tenant_id');
        }

        $configTenantId = config('tenant.current_id');
        if ($configTenantId) {
            return (int) $configTenantId;
        }

        $user = auth()->user();
        if ($user && $user->tenant_id) {
            return (int) $user->tenant_id;
        }

        return null;
    }
}
