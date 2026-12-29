<?php

namespace App\Http\Middleware;

use App\Models\Role;
use App\Models\SupervisorOverride;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class ActionPermissionMiddleware
{
    /**
     * Handle an incoming request.
     *
     * @param  \Closure(\Illuminate\Http\Request): (\Symfony\Component\HttpFoundation\Response)  $next
     */
    public function handle(Request $request, Closure $next, string $actionCode): Response
    {
        $user = $request->user();
        $tenantId = app()->bound('current_tenant_id')
            ? (int) app('current_tenant_id')
            : ($user?->tenant_id ? (int) $user->tenant_id : null);

        // 1. Check if supervisor override token is present, valid, tenant-scoped, and unused (consumed atomically once)
        $overrideToken = $request->header('X-Supervisor-Override-Token')
            ?? $request->input('override_token')
            ?? $request->input('supervisor_override_token');

        if ($overrideToken) {
            $override = SupervisorOverride::consumeToken(
                token: is_string($overrideToken) ? $overrideToken : null,
                allowedActions: $actionCode,
                tenantId: $tenantId,
                consumedByUserId: $user?->id,
                consumedAction: $actionCode,
            );

            if ($override) {
                $request->attributes->set('supervisor_override', $override);
                return $next($request);
            }
        }

        // 2. Identify the active authenticated actor (User)
        if ($user) {
            if (in_array($user->user_type, ['super_admin'], true) || in_array($user->role, ['super_admin'], true)) {
                return $next($request);
            }

            // Tenant store owners/admins may manage storefront themes without granular POS action matrix.
            if ($actionCode === 'storefront.themes' && in_array($user->user_type, ['admin', 'owner'], true)) {
                return $next($request);
            }

            if (!empty($user->role_id)) {
                $role = Role::find($user->role_id);
                if ($role && $role->hasActionPermission($actionCode)) {
                    return $next($request);
                }
            }
        }

        // 3. Explicit Role actor via header is restricted strictly to automated tests
        if (app()->environment('testing')) {
            $roleId = $request->header('X-Role-ID') ?? $request->input('role_id');
            if ($roleId) {
                $role = Role::find($roleId);
                if ($role && $role->hasActionPermission($actionCode)) {
                    return $next($request);
                }
            }
        }

        // 5. Look up human-readable Arabic action name
        $actionNames = [
            'void_item_after_print' => 'إلغاء صنف بعد الطباعة',
            'reprint_receipt' => 'إعادة طباعة إيصال',
            'open_cash_drawer_manual' => 'فتح درج النقدية يدوياً',
            'apply_custom_discount' => 'تطبيق خصم يدوي مخصص',
            'view_cost_price' => 'معاينة سعر التكلفة والأرباح',
            'edit_completed_invoice' => 'تعديل فاتورة مكتملة',
            'override_credit_limit' => 'تجاوز الحد الائتماني للعميل',
            'delete_transaction' => 'حذف حركة مالية',
            'change_sale_price' => 'تغيير سعر البيع',
            'void_invoice' => 'إلغاء فاتورة مبيعات',
            'inventory_create_transfer' => 'إنشاء طلب تحويل مخزني',
            'inventory_approve_transfer' => 'اعتماد واستلام ورفض التحويلات المخزنية',
            'inventory_create_audit' => 'بدء جلسة جرد وتحديث العدّ',
            'inventory_approve_audit' => 'اعتماد وتسوية الجرد مالياً',
            'inventory_zero_audit' => 'تصفير الأصناف غير المجرودة أثناء الجرد',
            'inventory_record_waste' => 'تسجيل واعتماد وعكس الهالك والتالف',
            'inventory_manage_batches' => 'إدارة الدُفعات وتواريخ الصلاحية والجرد الدوري',
        ];

        $nameAr = $actionNames[$actionCode] ?? $actionCode;

        return response()->json([
            'success' => false,
            'message' => "غير مصرح لك بتنفيذ هذا الإجراء ({$nameAr}). يتطلب موافقة المشرف.",
            'code' => 'ACTION_PERMISSION_DENIED',
            'action_code' => $actionCode,
            'action_name' => $nameAr,
            'requires_supervisor_override' => true,
        ], 403);
    }
}
