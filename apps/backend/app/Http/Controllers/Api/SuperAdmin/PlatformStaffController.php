<?php

namespace App\Http\Controllers\Api\SuperAdmin;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\AuditLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PlatformStaffController extends Controller
{
    public function __construct(
        private readonly AuditLogService $auditLogService,
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $query = User::where('user_type', 'super_admin')->orderBy('id');

        if ($request->filled('platform_role')) {
            $query->where('platform_role', $request->input('platform_role'));
        }

        if ($request->has('is_active') && $request->input('is_active') !== '') {
            $query->where('is_active', $request->boolean('is_active'));
        }

        if ($request->filled('search')) {
            $search = strtolower(trim((string) $request->input('search')));
            $query->where(function ($q) use ($search) {
                $q->whereRaw('LOWER(name) LIKE ?', ["%{$search}%"])
                    ->orWhereRaw('LOWER(email) LIKE ?', ["%{$search}%"])
                    ->orWhereRaw('LOWER(COALESCE(phone, \'\')) LIKE ?', ["%{$search}%"]);
            });
        }

        $perPage = max(1, min(100, $request->integer('per_page', 50)));

        return response()->json($query->paginate($perPage));
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'password' => ['required', 'string', 'min:8'],
            'platform_role' => ['required', 'string', Rule::in(User::PLATFORM_ROLES)],
            'phone' => ['nullable', 'string', 'max:50'],
            'whatsapp_number' => ['nullable', 'string', 'max:50', 'unique:users,whatsapp_number'],
            'is_active' => ['nullable', 'boolean'],
            'two_factor_enabled' => ['nullable', 'boolean'],
            'two_factor_type' => ['nullable', 'string', Rule::in(['none', 'email', 'whatsapp', 'both'])],
        ]);

        $staff = User::create([
            'name' => $validated['name'],
            'email' => $validated['email'],
            'password' => $validated['password'],
            'user_type' => 'super_admin',
            'platform_role' => $validated['platform_role'],
            'tenant_id' => null,
            'phone' => $validated['phone'] ?? null,
            'whatsapp_number' => $validated['whatsapp_number'] ?? null,
            'is_active' => $validated['is_active'] ?? true,
            'two_factor_enabled' => $validated['two_factor_enabled'] ?? false,
            'two_factor_type' => $validated['two_factor_type'] ?? 'none',
        ]);

        $this->auditLogService->record(
            action: 'platform_staff.created',
            actor: $request->user(),
            targetType: 'user',
            targetId: $staff->id,
            tenantId: null,
            metadata: [
                'email' => $staff->email,
                'platform_role' => $staff->platform_role,
                'is_active' => $staff->is_active,
            ],
            request: $request,
        );

        return response()->json(['data' => $staff], 201);
    }

    public function show(int|string $id): JsonResponse
    {
        $staff = User::where('user_type', 'super_admin')->findOrFail($id);

        return response()->json(['data' => $staff]);
    }

    public function update(Request $request, int|string $id): JsonResponse
    {
        $staff = User::where('user_type', 'super_admin')->findOrFail($id);

        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:255'],
            'email' => ['sometimes', 'required', 'email', 'max:255', Rule::unique('users', 'email')->ignore($staff->id)],
            'password' => ['nullable', 'string', 'min:8'],
            'platform_role' => ['sometimes', 'required', 'string', Rule::in(User::PLATFORM_ROLES)],
            'phone' => ['nullable', 'string', 'max:50'],
            'whatsapp_number' => ['nullable', 'string', 'max:50', Rule::unique('users', 'whatsapp_number')->ignore($staff->id)],
            'is_active' => ['sometimes', 'boolean'],
            'two_factor_enabled' => ['sometimes', 'boolean'],
            'two_factor_type' => ['sometimes', 'string', Rule::in(['none', 'email', 'whatsapp', 'both'])],
        ]);

        $actor = $request->user();
        $nextRole = $validated['platform_role'] ?? $staff->platform_role;
        $nextActive = array_key_exists('is_active', $validated)
            ? (bool) $validated['is_active']
            : (bool) $staff->is_active;

        if ($actor && $actor->id === $staff->id && !$nextActive) {
            return response()->json([
                'message' => 'لا يمكنك تعطيل حسابك الخاص.',
                'code' => 'CANNOT_DEACTIVATE_SELF',
            ], 422);
        }

        if ($staff->platform_role === 'owner' && ($nextRole !== 'owner' || !$nextActive)) {
            $otherActiveOwners = User::where('user_type', 'super_admin')
                ->where('platform_role', 'owner')
                ->where('is_active', true)
                ->where('id', '!=', $staff->id)
                ->count();

            if ($otherActiveOwners === 0) {
                return response()->json([
                    'message' => 'لا يمكن إزالة أو تعطيل آخر مالك نشط للمنصة.',
                    'code' => 'LAST_ACTIVE_OWNER',
                ], 422);
            }
        }

        $previous = [
            'platform_role' => $staff->platform_role,
            'is_active' => $staff->is_active,
        ];

        $updates = collect($validated)
            ->reject(fn ($value, $key) => $key === 'password' && empty($value))
            ->all();

        $staff->update($updates);

        if (!$staff->is_active) {
            $staff->tokens()->delete();
        }

        $this->auditLogService->record(
            action: 'platform_staff.updated',
            actor: $actor,
            targetType: 'user',
            targetId: $staff->id,
            tenantId: null,
            metadata: [
                'email' => $staff->email,
                'previous' => $previous,
                'updated_fields' => array_values(array_diff(array_keys($updates), ['password'])),
                'platform_role' => $staff->platform_role,
                'is_active' => $staff->is_active,
            ],
            request: $request,
        );

        return response()->json(['data' => $staff->fresh()]);
    }

    public function destroy(Request $request, int|string $id): JsonResponse
    {
        $staff = User::where('user_type', 'super_admin')->findOrFail($id);
        $actor = $request->user();

        if ($actor && $actor->id === $staff->id) {
            return response()->json([
                'message' => 'لا يمكنك حذف حسابك الخاص.',
                'code' => 'CANNOT_DELETE_SELF',
            ], 422);
        }

        if ($staff->platform_role === 'owner' && $staff->is_active) {
            $otherActiveOwners = User::where('user_type', 'super_admin')
                ->where('platform_role', 'owner')
                ->where('is_active', true)
                ->where('id', '!=', $staff->id)
                ->count();

            if ($otherActiveOwners === 0) {
                return response()->json([
                    'message' => 'لا يمكن حذف آخر مالك نشط للمنصة.',
                    'code' => 'LAST_ACTIVE_OWNER',
                ], 422);
            }
        }

        $deletedMetadata = [
            'email' => $staff->email,
            'platform_role' => $staff->platform_role,
        ];
        $staffId = $staff->id;

        $staff->tokens()->delete();
        $staff->delete();

        $this->auditLogService->record(
            action: 'platform_staff.deleted',
            actor: $actor,
            targetType: 'user',
            targetId: $staffId,
            tenantId: null,
            metadata: $deletedMetadata,
            request: $request,
        );

        return response()->json(null, 204);
    }
}
