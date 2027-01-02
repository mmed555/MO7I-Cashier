<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ActionPermission;
use App\Models\Employee;
use App\Models\FraudAlert;
use App\Models\RaciAssignment;
use App\Models\Role;
use App\Models\SupervisorOverride;
use App\Models\User;
use App\Services\EnsureTenantDefaultsService;
use App\Support\PermissionCatalog;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

class PermissionController extends Controller
{
    /**
     * Canonical list of action definitions sourced from PermissionCatalog.
     */
    public static array $actionDefinitions = PermissionCatalog::DEFINITIONS;

    /**
     * Get list of system action definitions
     */
    public function actions(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => self::$actionDefinitions,
        ]);
    }

    /**
     * List all roles with permission and member assignment counts
     */
    public function roles(): JsonResponse
    {
        EnsureTenantDefaultsService::ensureForCurrentTenant();

        $tenantId = $this->resolveTenantId();

        $rolesQuery = Role::with('actionPermissions')
            ->withCount([
                'employees' => fn ($q) => $tenantId ? $q->where('tenant_id', $tenantId) : $q,
                'users' => fn ($q) => $tenantId ? $q->where('tenant_id', $tenantId) : $q,
            ])
            ->where('is_active', true);

        if ($tenantId) {
            $tenantRoles = (clone $rolesQuery)->where('tenant_id', $tenantId)->get();
            $roles = $tenantRoles->isNotEmpty()
                ? $tenantRoles
                : $rolesQuery->whereNull('tenant_id')->where('name_en', '!=', 'Super Admin')->get();
        } else {
            $roles = $rolesQuery->whereNull('tenant_id')->get();
        }

        $mapped = $roles
            ->unique(fn ($role) => strtolower((string) $role->name_en))
            ->values()
            ->map(function ($role) {
                $allowedCount = $role->actionPermissions->where('is_allowed', true)->count();
                return [
                    'id' => $role->id,
                    'name_ar' => $role->name_ar,
                    'name_en' => $role->name_en,
                    'description' => $role->description,
                    'is_active' => (bool) $role->is_active,
                    'is_system' => is_null($role->tenant_id),
                    'permissions_count' => $allowedCount,
                    'total_actions' => count(self::$actionDefinitions),
                    'employees_count' => (int) ($role->employees_count ?? 0),
                    'users_count' => (int) ($role->users_count ?? 0),
                ];
            });

        return response()->json([
            'success' => true,
            'data' => $mapped,
        ]);
    }

    /**
     * Authenticated user's effective permission set for frontend UI gating.
     */
    public function myPermissions(Request $request): JsonResponse
    {
        $user = $request->user();
        $isFullAdmin = false;
        $roleInfo = null;
        $allowed = [];

        if ($user) {
            if ($user->isSuperAdmin()) {
                $isFullAdmin = true;
            } elseif (!empty($user->role_id)) {
                $role = Role::with('actionPermissions')->find($user->role_id);
                $userTenantId = $user->tenant_id ? (int) $user->tenant_id : null;
                $roleMatchesTenant = $role && ($role->tenant_id === null || !$userTenantId || (int) $role->tenant_id === $userTenantId);
                if ($role && $role->is_active && $roleMatchesTenant) {
                    $roleInfo = [
                        'id' => $role->id,
                        'name_ar' => $role->name_ar,
                        'name_en' => $role->name_en,
                    ];
                    if (in_array($role->name_en, ['Super Admin', 'Store Admin'], true)) {
                        $isFullAdmin = true;
                    } else {
                        foreach (self::$actionDefinitions as $def) {
                            $code = $def['code'];
                            $perm = $role->actionPermissions->firstWhere('action_code', $code);
                            $allowed[$code] = $perm ? (bool) $perm->is_allowed : false;
                        }
                    }
                }
            } elseif (in_array($user->user_type, ['admin', 'owner', 'tenant_admin'], true)) {
                $isFullAdmin = true;
            }
        }

        if ($isFullAdmin) {
            foreach (self::$actionDefinitions as $def) {
                $allowed[$def['code']] = true;
            }
        } else {
            foreach (self::$actionDefinitions as $def) {
                $allowed[$def['code']] = $allowed[$def['code']] ?? false;
            }
        }

        return response()->json([
            'success' => true,
            'data' => [
                'is_full_admin' => $isFullAdmin,
                'role' => $roleInfo,
                'permissions' => $allowed,
            ],
        ]);
    }

    /**
     * Native RACI governance matrix combining persisted overrides with derived defaults.
     */
    public function raci(): JsonResponse
    {
        EnsureTenantDefaultsService::ensureForCurrentTenant();

        $tenantId = $this->resolveTenantId();
        $roles = $this->resolveActiveRolesForRaci($tenantId);
        $hasNativeTable = Schema::hasTable('raci_assignments');

        $overrides = [];
        if ($hasNativeTable) {
            $query = RaciAssignment::query();
            if ($tenantId) {
                $query->where('tenant_id', $tenantId);
            }
            foreach ($query->get() as $row) {
                $overrides["{$row->action_code}:{$row->role_id}"] = $row->raci_role === '-' ? '—' : $row->raci_role;
            }
        }

        $rows = array_map(function ($def) use ($roles, $overrides) {
            $code = $def['code'];
            $cells = [];
            $accountableCount = 0;

            foreach ($roles as $role) {
                $derived = $this->deriveRaciLetter($role, $def);
                $overrideKey = "{$code}:{$role->id}";
                $hasOverride = array_key_exists($overrideKey, $overrides);
                $letter = $hasOverride ? $overrides[$overrideKey] : $derived['letter'];

                if ($letter === 'A') {
                    $accountableCount++;
                }

                $cells[(string) $role->id] = [
                    'role_id' => $role->id,
                    'role_name' => $role->name_ar,
                    'raci' => $letter,
                    'derived_raci' => $derived['letter'],
                    'is_override' => $hasOverride,
                    'is_allowed' => $derived['is_allowed'],
                ];
            }

            return [
                'action_code' => $code,
                'action_name_ar' => $def['name_ar'],
                'action_name_en' => $def['name_en'],
                'category' => $def['category'],
                'category_ar' => $def['category_ar'],
                'requires_supervisor_override' => (bool) ($def['requires_supervisor_override'] ?? false),
                'enforcement' => PermissionCatalog::enforcement($code),
                'has_accountable' => $accountableCount > 0,
                'assignments' => $cells,
            ];
        }, self::$actionDefinitions);

        return response()->json([
            'success' => true,
            'data' => [
                'has_native_raci_table' => $hasNativeTable,
                'note_ar' => $hasNativeTable
                    ? 'مصفوفة RACI محفوظة في جدول raci_assignments ويمكن تعديلها مباشرة. القيم غير المعدّلة تُشتق تلقائياً من الأدوار وصلاحيات الإجراءات الفعلية (A: المساءَل، R: المنفّذ، C: المستشار، I: المُطلَع).'
                    : 'مصفوفة RACI مُشتقة ديناميكياً من الأدوار وصلاحيات الإجراءات الفعلية.',
                'roles' => $roles->map(fn ($r) => [
                    'id' => $r->id,
                    'name_ar' => $r->name_ar,
                    'name_en' => $r->name_en,
                    'is_system' => is_null($r->tenant_id),
                ])->values(),
                'rows' => $rows,
            ],
        ]);
    }

    /**
     * Save native RACI assignments with governance rule: every action must retain at least one Accountable (A) role.
     */
    public function updateRaci(Request $request): JsonResponse
    {
        if (!Schema::hasTable('raci_assignments')) {
            return response()->json([
                'success' => false,
                'message' => 'جدول raci_assignments غير متوفر بعد. يرجى تشغيل migrations أولاً.',
            ], 503);
        }

        $tenantId = $this->resolveTenantId();
        $validated = $request->validate([
            'assignments' => 'required|array|min:1',
            'assignments.*.action_code' => 'required|string|max:100',
            'assignments.*.role_id' => 'required|integer',
            'assignments.*.raci' => 'required|string|in:R,A,C,I,—,-',
        ]);

        $validCodes = array_flip(PermissionCatalog::codes());
        $roles = $this->resolveActiveRolesForRaci($tenantId);
        $validRoleIds = $roles->pluck('id')->all();

        $existing = [];
        $existingQuery = RaciAssignment::query();
        if ($tenantId) {
            $existingQuery->where('tenant_id', $tenantId);
        }
        foreach ($existingQuery->get() as $row) {
            $existing["{$row->action_code}:{$row->role_id}"] = $row->raci_role === '-' ? '—' : $row->raci_role;
        }

        $updates = [];
        foreach ($validated['assignments'] as $item) {
            $code = (string) $item['action_code'];
            $roleId = (int) $item['role_id'];
            $letter = $item['raci'] === '-' ? '—' : (string) $item['raci'];

            if (!isset($validCodes[$code]) || !in_array($roleId, $validRoleIds, true)) {
                return response()->json([
                    'success' => false,
                    'message' => "بيانات غير صالحة لإجراء ({$code}) أو دور ({$roleId}).",
                ], 422);
            }

            $updates["{$code}:{$roleId}"] = [
                'action_code' => $code,
                'role_id' => $roleId,
                'letter' => $letter,
            ];
            $existing["{$code}:{$roleId}"] = $letter;
        }

        // Governance check: every action affected must have at least one Accountable (A) role.
        $touchedCodes = array_unique(array_column($updates, 'action_code'));
        $missingAccountable = [];
        foreach ($touchedCodes as $code) {
            $def = PermissionCatalog::find($code);
            if (!$def) {
                continue;
            }
            $hasA = false;
            foreach ($roles as $role) {
                $key = "{$code}:{$role->id}";
                $effective = array_key_exists($key, $existing)
                    ? $existing[$key]
                    : $this->deriveRaciLetter($role, $def)['letter'];
                if ($effective === 'A') {
                    $hasA = true;
                    break;
                }
            }
            if (!$hasA) {
                $missingAccountable[] = $def['name_ar'];
            }
        }

        if (!empty($missingAccountable)) {
            $list = implode('، ', array_slice($missingAccountable, 0, 5));
            return response()->json([
                'success' => false,
                'code' => 'RACI_ACCOUNTABLE_REQUIRED',
                'message' => "قاعدة الحوكمة: يجب تعيين دور واحد على الأقل بصلاحية المساءَل (A) لكل إجراء. الإجراءات المتأثرة: {$list}",
                'missing_actions' => $missingAccountable,
            ], 422);
        }

        $userId = auth()->id();
        DB::transaction(function () use ($updates, $tenantId, $userId) {
            foreach ($updates as $item) {
                RaciAssignment::updateOrCreate(
                    [
                        'tenant_id' => $tenantId,
                        'role_id' => $item['role_id'],
                        'action_code' => $item['action_code'],
                    ],
                    [
                        'raci_role' => $item['letter'] === '—' ? '-' : $item['letter'],
                        'updated_by' => $userId,
                    ]
                );
            }
        });

        return $this->raci();
    }

    /**
     * Reset all tenant RACI overrides back to values derived from ActionPermissions.
     */
    public function resetRaci(): JsonResponse
    {
        if (Schema::hasTable('raci_assignments')) {
            $tenantId = $this->resolveTenantId();
            $query = RaciAssignment::query();
            if ($tenantId) {
                $query->where('tenant_id', $tenantId);
            }
            $query->delete();
        }

        return $this->raci();
    }

    /**
     * @return \Illuminate\Support\Collection<int, Role>
     */
    private function resolveActiveRolesForRaci(?int $tenantId)
    {
        $rolesQuery = Role::with('actionPermissions')->where('is_active', true);
        if ($tenantId) {
            $tenantRoles = (clone $rolesQuery)->where('tenant_id', $tenantId)->get();
            $roles = $tenantRoles->isNotEmpty()
                ? $tenantRoles
                : $rolesQuery->whereNull('tenant_id')->where('name_en', '!=', 'Super Admin')->get();
        } else {
            $roles = $rolesQuery->whereNull('tenant_id')->get();
        }

        return $roles->unique(fn ($r) => strtolower((string) $r->name_en))->values();
    }

    /**
     * @param  array<string, mixed>  $def
     * @return array{letter: string, is_allowed: bool}
     */
    private function deriveRaciLetter(Role $role, array $def): array
    {
        $code = (string) $def['code'];
        $nameEn = (string) $role->name_en;
        $nameLower = strtolower($nameEn);
        $perm = $role->actionPermissions->firstWhere('action_code', $code);
        $isFullAdmin = in_array($nameEn, ['Super Admin', 'Store Admin'], true);
        $isAllowed = $perm ? (bool) $perm->is_allowed : ($isFullAdmin || in_array($nameEn, $def['default_roles'] ?? [], true));

        $letter = 'I';
        if ($isFullAdmin) {
            $letter = 'A';
        } elseif ($isAllowed) {
            $letter = 'R';
        } elseif (str_contains($nameLower, 'accountant') && in_array($def['category'], ['sales', 'treasury', 'inventory', 'hr', 'reports'], true)) {
            $letter = 'C';
        } elseif (str_contains($nameLower, 'supervisor') && in_array($def['category'], ['pos', 'sales', 'inventory', 'hr'], true)) {
            $letter = 'C';
        } elseif ($code === 'reports_view_financial' || str_contains($nameLower, 'cashier')) {
            $letter = in_array($def['category'], ['pos', 'customers'], true) ? 'I' : '—';
        }

        return ['letter' => $letter, 'is_allowed' => $isAllowed];
    }

    private function resolveTenantId(): ?int
    {
        $tenantId = app()->bound('current_tenant_id')
            ? app('current_tenant_id')
            : config('tenant.current_id');

        if (!$tenantId && auth()->user()?->tenant_id) {
            $tenantId = auth()->user()->tenant_id;
        }

        return $tenantId ? (int) $tenantId : null;
    }

    /**
     * Create custom role
     */
    public function storeRole(Request $request): JsonResponse
    {
        $tenantId = $this->resolveTenantId();
        $validated = $request->validate([
            'name_ar' => 'required|string|max:100',
            'name_en' => 'required|string|max:100',
            'description' => 'nullable|string|max:255',
            'is_active' => 'nullable|boolean',
        ]);

        if (in_array(strtolower(trim($validated['name_en'])), ['super admin', 'store admin'], true)) {
            return response()->json([
                'success' => false,
                'message' => 'لا يمكن استخدام أسماء الأدوار النظامية المحجوزة.',
            ], 422);
        }

        $role = Role::create([
            'tenant_id' => $tenantId,
            'name_ar' => $validated['name_ar'],
            'name_en' => $validated['name_en'],
            'description' => $validated['description'] ?? null,
            'is_active' => $validated['is_active'] ?? true,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'تم إنشاء الدور بنجاح',
            'data' => $role,
        ], 201);
    }

    /**
     * Update role
     */
    public function updateRole(Request $request, int $id): JsonResponse
    {
        $tenantId = $this->resolveTenantId();
        $role = Role::findOrFail($id);

        if ($tenantId && (is_null($role->tenant_id) || (int) $role->tenant_id !== $tenantId)) {
            return response()->json([
                'success' => false,
                'message' => 'لا يمكن تعديل أدوار النظام الأساسية.',
            ], 403);
        }

        $validated = $request->validate([
            'name_ar' => 'sometimes|required|string|max:100',
            'name_en' => 'sometimes|required|string|max:100',
            'description' => 'nullable|string|max:255',
            'is_active' => 'nullable|boolean',
        ]);

        if (isset($validated['name_en']) && in_array(strtolower(trim($validated['name_en'])), ['super admin', 'store admin'], true)) {
            return response()->json([
                'success' => false,
                'message' => 'لا يمكن استخدام أسماء الأدوار النظامية المحجوزة.',
            ], 422);
        }

        $wasActive = (bool) $role->is_active;
        $before = $role->only(['name_ar', 'name_en', 'description', 'is_active']);

        $role->update($validated);

        $deactivated = $wasActive && !(bool) $role->is_active;
        $tokensRevoked = 0;

        if ($deactivated) {
            $tokensRevoked = $this->revokeRoleUsersTokens($role, $tenantId, $request->user());
            app(\App\Services\AuditLogService::class)->record(
                action: 'rbac.role_deactivated',
                actor: $request->user(),
                targetType: 'role',
                targetId: $role->id,
                tenantId: $tenantId,
                metadata: [
                    'role_name_en' => $role->name_en,
                    'role_name_ar' => $role->name_ar,
                    'before' => $before,
                    'after' => $role->only(['name_ar', 'name_en', 'description', 'is_active']),
                    'tokens_revoked' => $tokensRevoked,
                ],
                request: $request,
            );
        } elseif ($role->wasChanged()) {
            app(\App\Services\AuditLogService::class)->record(
                action: 'rbac.role_updated',
                actor: $request->user(),
                targetType: 'role',
                targetId: $role->id,
                tenantId: $tenantId,
                metadata: [
                    'role_name_en' => $role->name_en,
                    'role_name_ar' => $role->name_ar,
                    'before' => $before,
                    'after' => $role->only(['name_ar', 'name_en', 'description', 'is_active']),
                ],
                request: $request,
            );
        }

        return response()->json([
            'success' => true,
            'message' => 'تم تحديث الدور بنجاح',
            'data' => $role,
        ]);
    }

    /**
     * Delete custom role
     */
    public function destroyRole(int $id): JsonResponse
    {
        $tenantId = $this->resolveTenantId();
        $role = Role::findOrFail($id);

        if (is_null($role->tenant_id) && ($tenantId || $role->id <= 4)) {
            return response()->json([
                'success' => false,
                'message' => 'لا يمكن حذف الأدوار الافتراضية للنظام',
            ], 422);
        }

        if ($tenantId && (int) $role->tenant_id !== $tenantId) {
            return response()->json([
                'success' => false,
                'message' => 'غير مصرح بحذف هذا الدور.',
            ], 403);
        }

        $assignedEmployees = Employee::where('role_id', $role->id)->count();
        $assignedUsers = User::where('role_id', $role->id)
            ->when($tenantId, fn ($q) => $q->where('tenant_id', $tenantId))
            ->count();

        if ($assignedEmployees > 0 || $assignedUsers > 0) {
            return response()->json([
                'success' => false,
                'message' => "لا يمكن حذف هذا الدور لأنه مرتبط بـ {$assignedEmployees} موظف و {$assignedUsers} مستخدم. أعد تعيينهم لدور آخر أولاً.",
            ], 422);
        }

        $role->delete();

        return response()->json([
            'success' => true,
            'message' => 'تم حذف الدور بنجاح',
        ]);
    }

    /**
     * Get complete action permissions matrix for a role
     */
    public function getRolePermissions(int $roleId): JsonResponse
    {
        EnsureTenantDefaultsService::ensureForCurrentTenant();

        $tenantId = $this->resolveTenantId();
        $role = Role::findOrFail($roleId);

        if ($tenantId && !is_null($role->tenant_id) && (int) $role->tenant_id !== $tenantId) {
            return response()->json([
                'success' => false,
                'message' => 'غير مصرح بعرض صلاحيات هذا الدور.',
            ], 403);
        }

        $permQuery = ActionPermission::where('role_id', $role->id);
        if ($tenantId) {
            $permQuery->where('tenant_id', $tenantId);
        }
        $existing = $permQuery->get()->keyBy('action_code');

        $isFullAdmin = in_array($role->name_en, ['Super Admin', 'Store Admin']);

        $matrix = array_map(function ($def) use ($existing, $isFullAdmin, $role) {
            $code = $def['code'];
            $perm = $existing->get($code);

            $defaultAllowed = $isFullAdmin || in_array($role->name_en, $def['default_roles'] ?? []);

            return [
                'action_code' => $code,
                'action_name_ar' => $def['name_ar'],
                'action_name_en' => $def['name_en'],
                'category' => $def['category'],
                'category_ar' => $def['category_ar'],
                'description' => $def['description'],
                'is_allowed' => $perm ? (bool)$perm->is_allowed : $defaultAllowed,
                'requires_supervisor_override' => $perm ? (bool)$perm->requires_supervisor_override : ($def['requires_supervisor_override'] ?? true),
            ];
        }, self::$actionDefinitions);

        return response()->json([
            'success' => true,
            'role' => $role,
            'data' => $matrix,
        ]);
    }

    /**
     * Bulk update matrix for a role
     */
    public function updateMatrix(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'role_id' => 'required|integer',
            'permissions' => 'required|array',
            'permissions.*.action_code' => 'required|string',
            'permissions.*.is_allowed' => 'required|boolean',
            'permissions.*.requires_supervisor_override' => 'nullable|boolean',
        ]);

        $tenantId = $this->resolveTenantId();
        $role = Role::findOrFail((int) $validated['role_id']);

        if ($tenantId && (is_null($role->tenant_id) || (int) $role->tenant_id !== $tenantId)) {
            return response()->json([
                'success' => false,
                'message' => 'غير مصرح بتعديل صلاحيات هذا الدور.',
            ], 403);
        }

        $roleId = $role->id;
        $isFullAdmin = in_array($role->name_en, ['Super Admin', 'Store Admin'], true);
        $defMap = collect(self::$actionDefinitions)->keyBy('code');

        $existing = ActionPermission::where('role_id', $roleId)
            ->when($tenantId, fn ($q) => $q->where('tenant_id', $tenantId))
            ->get()
            ->keyBy('action_code');

        $granted = [];
        $revoked = [];

        foreach ($validated['permissions'] as $item) {
            $code = $item['action_code'];
            $def = $defMap->get($code);
            $prev = $existing->get($code);
            $wasAllowed = $prev
                ? (bool) $prev->is_allowed
                : ($isFullAdmin || in_array($role->name_en, $def['default_roles'] ?? [], true));
            $nowAllowed = (bool) $item['is_allowed'];

            if (!$wasAllowed && $nowAllowed) {
                $granted[] = $code;
            } elseif ($wasAllowed && !$nowAllowed) {
                $revoked[] = $code;
            }

            ActionPermission::updateOrCreate(
                [
                    'tenant_id' => $tenantId,
                    'role_id' => $roleId,
                    'action_code' => $code,
                ],
                [
                    'page_identifier' => $def['category'] ?? 'pos',
                    'action_name_ar' => $def['name_ar'] ?? $code,
                    'action_name_en' => $def['name_en'] ?? $code,
                    'is_allowed' => $nowAllowed,
                    'requires_supervisor_override' => $item['requires_supervisor_override'] ?? true,
                ]
            );
        }

        $tokensRevoked = !empty($revoked)
            ? $this->revokeRoleUsersTokens($role, $tenantId, $request->user())
            : 0;

        app(\App\Services\AuditLogService::class)->record(
            action: 'rbac.role_permissions_updated',
            actor: $request->user(),
            targetType: 'role',
            targetId: $role->id,
            tenantId: $tenantId,
            metadata: [
                'role_name_en' => $role->name_en,
                'role_name_ar' => $role->name_ar,
                'granted' => $granted,
                'revoked' => $revoked,
                'tokens_revoked' => $tokensRevoked,
            ],
            request: $request,
        );

        return response()->json([
            'success' => true,
            'message' => 'تم حفظ مصفوفة الصلاحيات بنجاح',
        ]);
    }

    /**
     * Quick toggle a single action permission
     */
    public function togglePermission(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'role_id' => 'required|integer',
            'action_code' => 'required|string',
            'is_allowed' => 'required|boolean',
        ]);

        $tenantId = $this->resolveTenantId();
        $role = Role::findOrFail((int) $validated['role_id']);

        if ($tenantId && (is_null($role->tenant_id) || (int) $role->tenant_id !== $tenantId)) {
            return response()->json([
                'success' => false,
                'message' => 'غير مصرح بتعديل صلاحيات هذا الدور.',
            ], 403);
        }

        $roleId = $role->id;
        $code = $validated['action_code'];
        $def = collect(self::$actionDefinitions)->firstWhere('code', $code);
        $isFullAdmin = in_array($role->name_en, ['Super Admin', 'Store Admin'], true);

        $existing = ActionPermission::where('role_id', $roleId)
            ->when($tenantId, fn ($q) => $q->where('tenant_id', $tenantId))
            ->where('action_code', $code)
            ->first();

        $wasAllowed = $existing
            ? (bool) $existing->is_allowed
            : ($isFullAdmin || in_array($role->name_en, $def['default_roles'] ?? [], true));
        $nowAllowed = (bool) $validated['is_allowed'];

        $permission = ActionPermission::updateOrCreate(
            [
                'tenant_id' => $tenantId,
                'role_id' => $roleId,
                'action_code' => $code,
            ],
            [
                'page_identifier' => $def['category'] ?? 'pos',
                'action_name_ar' => $def['name_ar'] ?? $code,
                'action_name_en' => $def['name_en'] ?? $code,
                'is_allowed' => $nowAllowed,
                'requires_supervisor_override' => $def['requires_supervisor_override'] ?? true,
            ]
        );

        $tokensRevoked = ($wasAllowed && !$nowAllowed)
            ? $this->revokeRoleUsersTokens($role, $tenantId, $request->user())
            : 0;

        app(\App\Services\AuditLogService::class)->record(
            action: 'rbac.role_permission_toggled',
            actor: $request->user(),
            targetType: 'role',
            targetId: $role->id,
            tenantId: $tenantId,
            metadata: [
                'role_name_en' => $role->name_en,
                'role_name_ar' => $role->name_ar,
                'action_code' => $code,
                'before_allowed' => $wasAllowed,
                'after_allowed' => $nowAllowed,
                'tokens_revoked' => $tokensRevoked,
            ],
            request: $request,
        );

        return response()->json([
            'success' => true,
            'message' => 'تم تعديل الصلاحية بنجاح',
            'data' => $permission,
        ]);
    }

    /**
     * Revoke Sanctum tokens for all tenant users assigned to a role, excluding the actor's current token.
     */
    private function revokeRoleUsersTokens(Role $role, ?int $tenantId, ?User $actor): int
    {
        $users = User::where('role_id', $role->id)
            ->when($tenantId, fn ($q) => $q->where('tenant_id', $tenantId))
            ->get();

        $actorToken = $actor?->currentAccessToken();
        $actorTokenId = $actorToken instanceof \Laravel\Sanctum\PersonalAccessToken ? $actorToken->id : null;
        $revoked = 0;

        foreach ($users as $user) {
            $query = $user->tokens();
            if ($actor && (int) $actor->id === (int) $user->id && $actorTokenId !== null) {
                $query->where('id', '!=', $actorTokenId);
            }
            $revoked += $query->delete();
        }

        return $revoked;
    }

    /**
     * Check action permission for role or employee
     */
    public function checkPermission(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'action_code' => 'required|string',
            'role_id' => 'nullable|integer',
            'employee_id' => 'nullable|integer',
        ]);

        $actionCode = $validated['action_code'];
        $isAllowed = false;
        $role = null;

        if (!empty($validated['employee_id'])) {
            $employee = Employee::with('role')->find($validated['employee_id']);
            if ($employee) {
                $isAllowed = $employee->hasActionPermission($actionCode);
                $role = $employee->role;
            }
        } elseif (!empty($validated['role_id'])) {
            $role = Role::find($validated['role_id']);
            if ($role) {
                $isAllowed = $role->hasActionPermission($actionCode);
            }
        }

        $def = collect(self::$actionDefinitions)->firstWhere('code', $actionCode);

        return response()->json([
            'success' => true,
            'data' => [
                'action_code' => $actionCode,
                'is_allowed' => $isAllowed,
                'requires_supervisor_override' => $def['requires_supervisor_override'] ?? true,
                'action' => $def,
                'role' => $role,
            ],
        ]);
    }

    /**
     * Authorize Supervisor PIN or Password Override with Fraud Guard
     */
    public function authorizeSupervisorOverride(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'pin_code' => 'nullable|string',
            'password' => 'nullable|string',
            'supervisor_id' => 'nullable|integer',
            'cashier_id' => 'nullable|integer',
            'action_name' => 'nullable|string',
            'action_code' => 'nullable|string',
            'reason' => 'nullable|string|max:500',
            'metadata' => 'nullable|array',
        ]);

        if (empty($validated['pin_code']) && empty($validated['password'])) {
            return response()->json([
                'success' => false,
                'message' => 'يرجى إدخال رمز الـ PIN أو كلمة مرور المشرف',
            ], 422);
        }

        $tenantId = $this->resolveTenantId();
        $authenticatedCashierId = $request->user()?->id;
        $actionCode = $validated['action_code'] ?? $validated['action_name'] ?? 'void_item_after_print';
        $def = collect(self::$actionDefinitions)->firstWhere('code', $actionCode);
        $actionName = $def['name_ar'] ?? $validated['action_name'] ?? $actionCode;

        // 1. Authenticate Supervisor (Employee or User within current tenant)
        $supervisor = null;
        $supervisorType = 'employee';

        // Check if cashier shift is locked out due to fraud guard (always derive from auth()->id())
        if ($authenticatedCashierId) {
            $activeLock = FraudAlert::where('cashier_id', $authenticatedCashierId)
                ->where('shift_locked', true)
                ->where('is_resolved', false)
                ->first();

            if ($activeLock) {
                return response()->json([
                    'success' => false,
                    'message' => 'تم قفل وردية هذا الكاشير بسبب تكرار عمليات التجاوز المشبوهة. يلزم تدخل مدير المتجر لفك القفل.',
                    'code' => 'SHIFT_LOCKED',
                ], 423);
            }
        }

        // Try Employee with PIN or Password
        $empQuery = Employee::where('status', 'active')->with('role');
        if ($tenantId) {
            $empQuery->where('tenant_id', $tenantId);
        }
        if (!empty($validated['supervisor_id'])) {
            $empQuery->where('id', $validated['supervisor_id']);
        }
        $candidates = $empQuery->get();

        foreach ($candidates as $cand) {
            $matched = false;
            if (!empty($validated['pin_code']) && $cand->verifyPin($validated['pin_code'])) {
                $matched = true;
            } elseif (!empty($validated['password']) && !empty($cand->password_hash) && Hash::check($validated['password'], $cand->password_hash)) {
                $matched = true;
            }

            if ($matched) {
                // Check if role is supervisor or admin
                $roleName = $cand->role?->name_en ?? '';
                $roleNameAr = $cand->role?->name_ar ?? '';
                $jobTitle = strtolower($cand->job_title ?? '');

                $isSupervisor = in_array($roleName, ['Super Admin', 'Store Admin', 'Supervisor'], true) ||
                                in_array($roleNameAr, ['المدير الخارق', 'مدير المتجر', 'مشرف الوردية'], true) ||
                                str_contains($jobTitle, 'supervisor') ||
                                str_contains($jobTitle, 'manager') ||
                                str_contains($jobTitle, 'مشرف') ||
                                str_contains($jobTitle, 'مدير');

                $hasExplicitAction = $cand->hasActionPermission($actionCode);

                if ($isSupervisor || $hasExplicitAction) {
                    $supervisor = $cand;
                    $supervisorType = 'employee';
                    break;
                }
            }
        }

        // Try User if not found in Employee (strictly scoped to current tenant)
        if (!$supervisor) {
            $userQuery = User::where('is_active', true);
            if ($tenantId) {
                $userQuery->where('tenant_id', $tenantId);
            }
            if (!empty($validated['supervisor_id'])) {
                $userQuery->where('id', $validated['supervisor_id']);
            }
            $userCandidates = $userQuery->get();

            foreach ($userCandidates as $u) {
                $matched = false;
                $isPinMatch = !empty($validated['pin_code']) && !empty($u->pin_code)
                    && (password_verify((string)$validated['pin_code'], (string)$u->pin_code) || hash_equals((string)$u->pin_code, (string)$validated['pin_code']));
                if ($isPinMatch) {
                    $matched = true;
                } elseif (!empty($validated['password']) && !empty($u->password) && Hash::check($validated['password'], $u->password)) {
                    $matched = true;
                }

                if ($matched) {
                    if (in_array($u->user_type, ['super_admin', 'admin', 'manager', 'owner'], true) || in_array($u->role, ['super_admin', 'tenant_owner', 'manager'], true)) {
                        $supervisor = $u;
                        $supervisorType = 'user';
                        break;
                    }
                }
            }
        }

        if (!$supervisor) {
            return response()->json([
                'success' => false,
                'message' => 'رمز الـ PIN أو كلمة المرور غير صحيحة أو ليس لديك صلاحية المشرف',
            ], 401);
        }

        // 2. Resolve Cashier (strictly tenant-scoped)
        $cashierName = null;
        $cashierType = 'employee';
        if (!empty($validated['cashier_id'])) {
            $cashierEmployee = Employee::find($validated['cashier_id']);
            if ($cashierEmployee) {
                $cashierName = $cashierEmployee->name;
                $cashierType = 'employee';
            } else {
                $cashierUser = User::query()
                    ->when($tenantId, fn ($q) => $q->where('tenant_id', $tenantId))
                    ->find($validated['cashier_id']);
                if ($cashierUser) {
                    $cashierName = $cashierUser->name;
                    $cashierType = 'user';
                }
            }
        }

        // 3. Shift Lockout & Fraud Guard Analysis
        $now = Carbon::now();
        $recentWindow = $now->copy()->subMinutes(15);
        $hourWindow = $now->copy()->subHour();

        $cashierId = $request->user()?->id;
        $recentCount = 0;
        $isSuspicious = false;
        $suspicionReason = null;
        $shiftLocked = false;
        $fraudAlert = null;

        if ($cashierId) {
            $recentCount = SupervisorOverride::where('cashier_id', $cashierId)
                ->where('created_at', '>=', $recentWindow)
                ->count() + 1; // including current

            $hourCount = SupervisorOverride::where('cashier_id', $cashierId)
                ->where('created_at', '>=', $hourWindow)
                ->count() + 1;

            // Fraud guard conditions
            if ($recentCount >= 3) {
                $isSuspicious = true;
                $suspicionReason = "تكرار مريب: {$recentCount} عمليات تجاوز وموافقة خلال 15 دقيقة لنفس الكاشير";
            } elseif ($hourCount >= 5) {
                $isSuspicious = true;
                $suspicionReason = "تكرار مرتفع: {$hourCount} عمليات تجاوز وموافقة خلال آخر ساعة لنفس الكاشير";
            }

            // Lockout threshold: 5 overrides in 15 minutes or 8 in an hour
            if ($recentCount >= 5 || $hourCount >= 8) {
                $shiftLocked = true;
                $suspicionReason .= " - تم إيقاف وردية الكاشير مؤقتاً لحين مراجعة الإدارة";
            }

            if ($isSuspicious) {
                $fraudAlert = FraudAlert::create([
                    'cashier_id' => $cashierId,
                    'cashier_name' => $cashierName,
                    'alert_type' => $actionCode === 'open_cash_drawer_manual' ? 'drawer_abuse' : 'excessive_overrides',
                    'severity' => $shiftLocked ? 'critical' : 'warning',
                    'message' => $suspicionReason,
                    'frequency_count' => $recentCount,
                    'time_window_minutes' => 15,
                    'shift_locked' => $shiftLocked,
                    'is_resolved' => false,
                ]);
            }
        }

        // 4. Record Audit Log in supervisor_overrides
        $overrideToken = Str::random(32);

        $override = SupervisorOverride::create([
            'supervisor_id' => $supervisor->id,
            'supervisor_type' => $supervisorType,
            'supervisor_name' => $supervisor->name,
            'cashier_id' => $cashierId,
            'cashier_type' => $cashierType,
            'cashier_name' => $cashierName,
            'action_name' => $actionName,
            'action_code' => $actionCode,
            'reason' => $validated['reason'] ?? null,
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'metadata' => $validated['metadata'] ?? null,
            'override_token' => $overrideToken,
            'status' => $isSuspicious ? 'flagged' : 'approved',
            'is_suspicious' => $isSuspicious,
            'suspicion_reason' => $suspicionReason,
            'authorized_at' => $now,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'تم منح موافقة وتفويض المشرف بنجاح',
            'data' => [
                'override' => $override,
                'override_token' => $overrideToken,
                'fraud_guard' => [
                    'is_suspicious' => $isSuspicious,
                    'suspicion_reason' => $suspicionReason,
                    'recent_count' => $recentCount,
                    'shift_locked' => $shiftLocked,
                    'alert' => $fraudAlert,
                ],
            ],
        ]);
    }

    /**
     * List supervisor override audit trail
     */
    public function supervisorOverrides(Request $request): JsonResponse
    {
        $query = SupervisorOverride::query()->latest('id');

        if ($request->filled('cashier_id')) {
            $query->where('cashier_id', $request->cashier_id);
        }

        if ($request->filled('supervisor_id')) {
            $query->where('supervisor_id', $request->supervisor_id);
        }

        if ($request->filled('action_code')) {
            $query->where('action_code', $request->action_code);
        }

        if ($request->has('is_suspicious')) {
            $query->where('is_suspicious', filter_var($request->is_suspicious, FILTER_VALIDATE_BOOLEAN));
        }

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        if ($request->filled('date_from')) {
            $query->whereDate('authorized_at', '>=', $request->date_from);
        }

        if ($request->filled('date_to')) {
            $query->whereDate('authorized_at', '<=', $request->date_to);
        }

        $perPage = (int)$request->input('per_page', 20);
        $logs = $query->paginate($perPage);

        return response()->json([
            'success' => true,
            'data' => $logs->items(),
            'meta' => [
                'current_page' => $logs->currentPage(),
                'last_page' => $logs->lastPage(),
                'total' => $logs->total(),
            ],
        ]);
    }

    /**
     * List active and resolved fraud alerts
     */
    public function fraudAlerts(Request $request): JsonResponse
    {
        $query = FraudAlert::query()->latest('id');

        if ($request->has('resolved')) {
            $query->where('is_resolved', filter_var($request->resolved, FILTER_VALIDATE_BOOLEAN));
        }

        if ($request->filled('cashier_id')) {
            $query->where('cashier_id', $request->cashier_id);
        }

        $alerts = $query->limit(50)->get();

        return response()->json([
            'success' => true,
            'data' => $alerts,
        ]);
    }

    /**
     * Resolve/Acknowledge a fraud alert
     */
    public function resolveFraudAlert(Request $request, int $id): JsonResponse
    {
        $alert = FraudAlert::findOrFail($id);
        $actorName = $request->user()?->name ?: 'مدير المتجر';
        $alert->update([
            'is_resolved' => true,
            'shift_locked' => false,
            'resolved_at' => now(),
            'resolved_by' => $actorName,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'تم تسوية وتأكيد الإشعار بنجاح',
            'data' => $alert,
        ]);
    }

    /**
     * Unlock a locked cashier shift
     */
    public function unlockShift(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'cashier_id' => 'required|integer',
        ]);

        $actorName = $request->user()?->name ?: 'مدير المتجر';

        FraudAlert::where('cashier_id', $validated['cashier_id'])
            ->where('shift_locked', true)
            ->update([
                'shift_locked' => false,
                'is_resolved' => true,
                'resolved_at' => now(),
                'resolved_by' => $actorName,
            ]);

        return response()->json([
            'success' => true,
            'message' => 'تم إلغاء قفل الوردية بنجاح للكاشير',
        ]);
    }
}
