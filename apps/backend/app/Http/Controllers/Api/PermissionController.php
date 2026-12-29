<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ActionPermission;
use App\Models\Employee;
use App\Models\FraudAlert;
use App\Models\Role;
use App\Models\SupervisorOverride;
use App\Models\User;
use App\Services\EnsureTenantDefaultsService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class PermissionController extends Controller
{
    /**
     * Canonical list of action definitions with metadata
     */
    public static array $actionDefinitions = [
        [
            'code' => 'void_item_after_print',
            'name_ar' => 'إلغاء صنف بعد الطباعة',
            'name_en' => 'Void Line Item After Print',
            'category' => 'pos',
            'category_ar' => 'نقطة البيع',
            'description' => 'إلغاء بند أو صنف من الفاتورة بعد إرسالها للطباعة أو تجهيزها',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Supervisor', 'مشرف الوردية'],
        ],
        [
            'code' => 'reprint_receipt',
            'name_ar' => 'إعادة طباعة إيصال بيع',
            'name_en' => 'Reprint Receipt',
            'category' => 'pos',
            'category_ar' => 'نقطة البيع',
            'description' => 'إعادة طباعة نسخة طبق الأصل من فاتورة مبيعات سابقة',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Supervisor', 'مشرف الوردية'],
        ],
        [
            'code' => 'open_cash_drawer_manual',
            'name_ar' => 'فتح درج النقدية يدوياً',
            'name_en' => 'Open Cash Drawer Manually',
            'category' => 'pos',
            'category_ar' => 'نقطة البيع',
            'description' => 'فتح درج النقود دون تسجيل عملية بيع نقدية',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Supervisor', 'مشرف الوردية'],
        ],
        [
            'code' => 'apply_custom_discount',
            'name_ar' => 'تطبيق خصم يدوي مخصص',
            'name_en' => 'Apply Custom Discount',
            'category' => 'pos',
            'category_ar' => 'نقطة البيع',
            'description' => 'تطبيق نسبة أو مبلغ خصم يدوي استثنائي على الفاتورة',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Supervisor', 'مشرف الوردية'],
        ],
        [
            'code' => 'view_cost_price',
            'name_ar' => 'معاينة سعر التكلفة والأرباح',
            'name_en' => 'View Cost Price and Margins',
            'category' => 'inventory',
            'category_ar' => 'المخزون والتسعير',
            'description' => 'إظهار أسعار الشراء وهوامش ربح المنتجات في الشاشات ونقاط البيع',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Accountant', 'محاسب مالي'],
        ],
        [
            'code' => 'edit_completed_invoice',
            'name_ar' => 'تعديل فاتورة مكتملة ومغلقة',
            'name_en' => 'Edit Completed Invoice',
            'category' => 'sales',
            'category_ar' => 'المبيعات والفواتير',
            'description' => 'تعديل أصناف أو مبالغ فاتورة مبيعات تم إغلاقها وترحيلها',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر'],
        ],
        [
            'code' => 'override_credit_limit',
            'name_ar' => 'تجاوز الحد الائتماني للعميل',
            'name_en' => 'Override Customer Credit Limit',
            'category' => 'customers',
            'category_ar' => 'العملاء وحسابات الآجل',
            'description' => 'إتمام عملية بيع بالآجل لعميل تخطى الحد الأقصى للمديونية المسموحة',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Supervisor', 'مشرف الوردية'],
        ],
        [
            'code' => 'delete_transaction',
            'name_ar' => 'حذف حركة مالية أو معاملة',
            'name_en' => 'Delete Transaction',
            'category' => 'treasury',
            'category_ar' => 'الخزينة والمالية',
            'description' => 'حذف قيد أو سند قبض/صرف مالي من سجلات الخزينة',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر'],
        ],
        [
            'code' => 'change_sale_price',
            'name_ar' => 'تغيير سعر بيع الصنف',
            'name_en' => 'Change Unit Sale Price',
            'category' => 'pos',
            'category_ar' => 'نقطة البيع',
            'description' => 'تعديل السعر الافتراضي المحدد للمنتج أثناء جلسة البيع',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Supervisor'],
        ],
        [
            'code' => 'void_invoice',
            'name_ar' => 'إلغاء فاتورة مبيعات بالكامل',
            'name_en' => 'Void Entire Sales Invoice',
            'category' => 'sales',
            'category_ar' => 'المبيعات والفواتير',
            'description' => 'إلغاء فاتورة مبيعات نشطة ورد الكميات للمخزن',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Supervisor'],
        ],
        [
            'code' => 'inventory_create_transfer',
            'name_ar' => 'إنشاء طلب تحويل مخزني',
            'name_en' => 'Create Stock Transfer',
            'category' => 'inventory',
            'category_ar' => 'المخزون والمستودعات',
            'description' => 'إنشاء طلبات تحويل الأصناف بين المستودعات والفروع دون صلاحية الاعتماد المالي',
            'requires_supervisor_override' => false,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Supervisor', 'مشرف الوردية', 'Accountant', 'محاسب مالي'],
        ],
        [
            'code' => 'inventory_approve_transfer',
            'name_ar' => 'اعتماد واستلام ورفض التحويلات المخزنية',
            'name_en' => 'Approve/Receive/Reject Stock Transfer',
            'category' => 'inventory',
            'category_ar' => 'المخزون والمستودعات',
            'description' => 'الموافقة النهائية على أذون التحويل وترحيل الأرصدة بين المستودعات أو رفضها',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Supervisor', 'مشرف الوردية'],
        ],
        [
            'code' => 'inventory_create_audit',
            'name_ar' => 'بدء جلسة جرد وتحديث العدّ',
            'name_en' => 'Create & Count Stock Audit',
            'category' => 'inventory',
            'category_ar' => 'المخزون والمستودعات',
            'description' => 'إنشاء جلسات الجرد الفعلي وإدخال أو مسح الكميات المعدودة ميدانياً',
            'requires_supervisor_override' => false,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Supervisor', 'مشرف الوردية', 'Accountant', 'محاسب مالي'],
        ],
        [
            'code' => 'inventory_approve_audit',
            'name_ar' => 'اعتماد وتسوية الجرد مالياً',
            'name_en' => 'Approve & Reconcile Stock Audit',
            'category' => 'inventory',
            'category_ar' => 'المخزون والمستودعات',
            'description' => 'اعتماد الفروقات وتعديل أرصدة المخزن وترحيل القيود المحاسبية للجرد',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Accountant', 'محاسب مالي'],
        ],
        [
            'code' => 'inventory_zero_audit',
            'name_ar' => 'تصفير الأصناف غير المجرودة أثناء الجرد',
            'name_en' => 'Zero Uncounted Audit Items',
            'category' => 'inventory',
            'category_ar' => 'المخزون والمستودعات',
            'description' => 'السماح بتصفير أرصدة الأصناف التي لم يتم عدّها عند إغلاق جلسة الجرد',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر'],
        ],
        [
            'code' => 'inventory_record_waste',
            'name_ar' => 'تسجيل واعتماد وعكس الهالك والتالف',
            'name_en' => 'Record/Approve/Reverse Waste',
            'category' => 'inventory',
            'category_ar' => 'المخزون والمستودعات',
            'description' => 'إنشاء سندات الهالك أو اعتمادها وخصمها من المخزون أو عكسها',
            'requires_supervisor_override' => true,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Supervisor', 'مشرف الوردية'],
        ],
        [
            'code' => 'inventory_manage_batches',
            'name_ar' => 'إدارة الدُفعات وتواريخ الصلاحية والجرد الدوري',
            'name_en' => 'Manage Batches & Cycle Counts',
            'category' => 'inventory',
            'category_ar' => 'المخزون والمستودعات',
            'description' => 'إضافة وتعديل دفعات التشغيل وتواريخ الصلاحية وجداول الجرد الدوري ABC',
            'requires_supervisor_override' => false,
            'default_roles' => ['Super Admin', 'Store Admin', 'مدير المتجر', 'Supervisor', 'مشرف الوردية', 'Accountant', 'محاسب مالي'],
        ],
    ];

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
     * List all roles with permission stats
     */
    public function roles(): JsonResponse
    {
        EnsureTenantDefaultsService::ensureForCurrentTenant();

        $tenantId = $this->resolveTenantId();

        $rolesQuery = Role::with('actionPermissions')->where('is_active', true);
        if ($tenantId) {
            // Prefer tenant-scoped roles; fall back to global templates only when
            // this tenant has not been provisioned with its own copies yet.
            $tenantRoles = (clone $rolesQuery)->where('tenant_id', $tenantId)->get();
            $roles = $tenantRoles->isNotEmpty()
                ? $tenantRoles
                : $rolesQuery->whereNull('tenant_id')->where('name_en', '!=', 'Super Admin')->get();
        } else {
            $roles = $rolesQuery->whereNull('tenant_id')->get();
        }

        // Deduplicate by English name (keeps first = tenant-scoped preferred).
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
                ];
            });

        return response()->json([
            'success' => true,
            'data' => $mapped,
        ]);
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

        $role->update($validated);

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

        $defMap = collect(self::$actionDefinitions)->keyBy('code');

        foreach ($validated['permissions'] as $item) {
            $def = $defMap->get($item['action_code']);

            ActionPermission::updateOrCreate(
                [
                    'tenant_id' => $tenantId,
                    'role_id' => $roleId,
                    'action_code' => $item['action_code'],
                ],
                [
                    'page_identifier' => $def['category'] ?? 'pos',
                    'action_name_ar' => $def['name_ar'] ?? $item['action_code'],
                    'action_name_en' => $def['name_en'] ?? $item['action_code'],
                    'is_allowed' => $item['is_allowed'],
                    'requires_supervisor_override' => $item['requires_supervisor_override'] ?? true,
                ]
            );
        }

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
        $def = collect(self::$actionDefinitions)->firstWhere('code', $validated['action_code']);

        $permission = ActionPermission::updateOrCreate(
            [
                'tenant_id' => $tenantId,
                'role_id' => $roleId,
                'action_code' => $validated['action_code'],
            ],
            [
                'page_identifier' => $def['category'] ?? 'pos',
                'action_name_ar' => $def['name_ar'] ?? $validated['action_code'],
                'action_name_en' => $def['name_en'] ?? $validated['action_code'],
                'is_allowed' => $validated['is_allowed'],
                'requires_supervisor_override' => $def['requires_supervisor_override'] ?? true,
            ]
        );

        return response()->json([
            'success' => true,
            'message' => 'تم تعديل الصلاحية بنجاح',
            'data' => $permission,
        ]);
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
        $actionCode = $validated['action_code'] ?? $validated['action_name'] ?? 'void_item_after_print';
        $def = collect(self::$actionDefinitions)->firstWhere('code', $actionCode);
        $actionName = $def['name_ar'] ?? $validated['action_name'] ?? $actionCode;

        // 1. Authenticate Supervisor (Employee or User within current tenant)
        $supervisor = null;
        $supervisorType = 'employee';

        // Check if cashier shift is locked out due to fraud guard
        if (!empty($validated['cashier_id'])) {
            $activeLock = FraudAlert::where('cashier_id', $validated['cashier_id'])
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

                $isSupervisor = in_array($roleName, ['Super Admin', 'Store Admin', 'Supervisor']) ||
                                in_array($roleNameAr, ['المدير الخارق', 'مدير المتجر', 'مشرف الوردية']) ||
                                str_contains($jobTitle, 'supervisor') ||
                                str_contains($jobTitle, 'manager') ||
                                str_contains($jobTitle, 'مشرف') ||
                                str_contains($jobTitle, 'مدير');

                if ($isSupervisor || count($candidates) === 1 || !empty($validated['supervisor_id'])) {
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
                    if (in_array($u->user_type, ['super_admin', 'admin', 'manager']) || in_array($u->role, ['super_admin', 'tenant_owner', 'manager'])) {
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

        // 2. Resolve Cashier
        $cashierName = null;
        if (!empty($validated['cashier_id'])) {
            $cashier = Employee::find($validated['cashier_id']) ?? User::find($validated['cashier_id']);
            $cashierName = $cashier?->name;
        }

        // 3. Shift Lockout & Fraud Guard Analysis
        $now = Carbon::now();
        $recentWindow = $now->copy()->subMinutes(15);
        $hourWindow = $now->copy()->subHour();

        $cashierId = $validated['cashier_id'] ?? null;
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
            'cashier_type' => 'employee',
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
        $alert->update([
            'is_resolved' => true,
            'shift_locked' => false,
            'resolved_at' => now(),
            'resolved_by' => $request->input('resolved_by', 'مدير المتجر'),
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
            'unlocked_by' => 'nullable|string',
        ]);

        FraudAlert::where('cashier_id', $validated['cashier_id'])
            ->where('shift_locked', true)
            ->update([
                'shift_locked' => false,
                'is_resolved' => true,
                'resolved_at' => now(),
                'resolved_by' => $validated['unlocked_by'] ?? 'مدير النظام',
            ]);

        return response()->json([
            'success' => true,
            'message' => 'تم إلغاء قفل الوردية بنجاح للكاشير',
        ]);
    }
}
