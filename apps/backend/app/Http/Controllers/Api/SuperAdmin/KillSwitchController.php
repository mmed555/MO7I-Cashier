<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\SuperAdmin;

use App\Http\Controllers\Controller;
use App\Models\ImpersonationSession;
use App\Models\KillSwitch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\AuditLogService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\PersonalAccessToken;

class KillSwitchController extends Controller
{
    public function __construct(
        private readonly AuditLogService $auditLogService,
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $query = KillSwitch::query()
            ->with([
                'tenant:id,name,slug',
                'user:id,name,email',
                'activatedBy:id,name,email',
            ])
            ->orderByDesc('is_active')
            ->orderByDesc('id');

        if ($request->filled('scope')) {
            $query->where('scope', (string) $request->input('scope'));
        }

        if ($request->has('is_active') && $request->input('is_active') !== '') {
            $query->where('is_active', $request->boolean('is_active'));
        }

        return response()->json($query->get());
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'scope' => ['required', 'string', Rule::in(KillSwitch::SCOPES)],
            'target_id' => ['nullable', 'max:191'],
            'tenant_id' => ['nullable', 'integer'],
            'user_id' => ['nullable', 'integer'],
            'device_id' => ['nullable', 'integer'],
            'reason' => ['required', 'string', 'max:1000'],
        ]);

        $scope = (string) $validated['scope'];
        $rawTarget = isset($validated['target_id']) ? (string) $validated['target_id'] : null;

        $tenantId = isset($validated['tenant_id']) ? (int) $validated['tenant_id'] : null;
        $userId = isset($validated['user_id']) ? (int) $validated['user_id'] : null;
        $deviceId = isset($validated['device_id']) ? (int) $validated['device_id'] : null;

        if ($scope === 'tenant') {
            $tenantId = $tenantId ?? (is_numeric($rawTarget) ? (int) $rawTarget : null);
            if (!$tenantId || !Tenant::whereKey($tenantId)->exists()) {
                throw ValidationException::withMessages([
                    'tenant_id' => ['A valid tenant_id or numeric target_id is required for tenant scope.'],
                ]);
            }
            $rawTarget = $rawTarget ?? (string) $tenantId;
        } elseif ($scope === 'user') {
            $userId = $userId ?? (is_numeric($rawTarget) ? (int) $rawTarget : null);
            if (!$userId || !User::whereKey($userId)->exists()) {
                throw ValidationException::withMessages([
                    'user_id' => ['A valid user_id or numeric target_id is required for user scope.'],
                ]);
            }
            $rawTarget = $rawTarget ?? (string) $userId;
        } elseif ($scope === 'device') {
            $deviceId = $deviceId ?? (is_numeric($rawTarget) ? (int) $rawTarget : null);
            $rawTarget = $rawTarget ?? ($deviceId ? (string) $deviceId : null);
            if (!$deviceId && ($rawTarget === null || $rawTarget === '')) {
                throw ValidationException::withMessages([
                    'device_id' => ['A valid device_id or target_id (fingerprint) is required for device scope.'],
                ]);
            }
        }

        $actor = $request->user();
        $now = Carbon::now();

        [$killSwitch, $revokedTokensCount] = DB::transaction(function () use (
            $scope,
            $rawTarget,
            $tenantId,
            $userId,
            $deviceId,
            $validated,
            $actor,
            $now,
        ): array {
            $killSwitch = KillSwitch::create([
                'scope' => $scope,
                'target_id' => $rawTarget,
                'tenant_id' => $tenantId,
                'user_id' => $userId,
                'device_id' => $deviceId,
                'reason' => (string) $validated['reason'],
                'is_active' => true,
                'activated_by' => $actor?->id,
                'activated_at' => $now,
                'deactivated_at' => null,
            ]);

            $revokedCount = $this->revokeMatchingTokens($killSwitch, $now);

            return [$killSwitch, $revokedCount];
        });

        $this->auditLogService->record(
            action: 'kill_switch.activated',
            actor: $actor,
            targetType: 'kill_switch',
            targetId: $killSwitch->id,
            tenantId: $killSwitch->tenant_id,
            metadata: [
                'scope' => $killSwitch->scope,
                'target_id' => $killSwitch->target_id,
                'tenant_id' => $killSwitch->tenant_id,
                'user_id' => $killSwitch->user_id,
                'device_id' => $killSwitch->device_id,
                'reason' => $killSwitch->reason,
                'revoked_tokens_count' => $revokedTokensCount,
            ],
            request: $request,
        );

        return response()->json($killSwitch, 201);
    }

    public function deactivate(Request $request, int|string $id): JsonResponse
    {
        $killSwitch = KillSwitch::findOrFail($id);

        if ($killSwitch->is_active) {
            $killSwitch->update([
                'is_active' => false,
                'deactivated_at' => Carbon::now(),
            ]);
        }

        $this->auditLogService->record(
            action: 'kill_switch.deactivated',
            actor: $request->user(),
            targetType: 'kill_switch',
            targetId: $killSwitch->id,
            tenantId: $killSwitch->tenant_id,
            metadata: [
                'scope' => $killSwitch->scope,
                'target_id' => $killSwitch->target_id,
                'reason' => $killSwitch->reason,
            ],
            request: $request,
        );

        return response()->json($killSwitch->fresh());
    }

    private function revokeMatchingTokens(KillSwitch $killSwitch, Carbon $now): int
    {
        $revokedCount = 0;

        if ($killSwitch->scope === 'global') {
            $nonSuperAdminIds = User::where('user_type', '!=', 'super_admin')->pluck('id');
            if ($nonSuperAdminIds->isNotEmpty()) {
                $revokedCount += PersonalAccessToken::where('tokenable_type', User::class)
                    ->whereIn('tokenable_id', $nonSuperAdminIds)
                    ->delete();
            }

            $revokedCount += $this->endImpersonationSessions(
                ImpersonationSession::whereNull('ended_at')->get(),
                $now,
            );

            return $revokedCount;
        }

        if ($killSwitch->scope === 'tenant' && $killSwitch->tenant_id) {
            $tenantUserIds = User::where('tenant_id', $killSwitch->tenant_id)->pluck('id');
            if ($tenantUserIds->isNotEmpty()) {
                $revokedCount += PersonalAccessToken::where('tokenable_type', User::class)
                    ->whereIn('tokenable_id', $tenantUserIds)
                    ->delete();
            }

            $revokedCount += $this->endImpersonationSessions(
                ImpersonationSession::where('tenant_id', $killSwitch->tenant_id)
                    ->whereNull('ended_at')
                    ->get(),
                $now,
            );

            return $revokedCount;
        }

        if ($killSwitch->scope === 'user' && $killSwitch->user_id) {
            $revokedCount += PersonalAccessToken::where('tokenable_type', User::class)
                ->where('tokenable_id', $killSwitch->user_id)
                ->delete();

            $revokedCount += $this->endImpersonationSessions(
                ImpersonationSession::where('actor_id', $killSwitch->user_id)
                    ->whereNull('ended_at')
                    ->get(),
                $now,
            );

            return $revokedCount;
        }

        if ($killSwitch->scope === 'device') {
            if (Schema::hasTable('registered_devices')) {
                $deviceQuery = DB::table('registered_devices');
                $deviceQuery->where(function ($query) use ($killSwitch) {
                    if ($killSwitch->device_id) {
                        $query->where('id', $killSwitch->device_id);
                    }
                    if ($killSwitch->target_id) {
                        $method = $killSwitch->device_id ? 'orWhere' : 'where';
                        $query->{$method}('device_fingerprint', $killSwitch->target_id);
                    }
                });

                $devices = $deviceQuery->get();
                foreach ($devices as $device) {
                    if (property_exists($device, 'token_id') && $device->token_id) {
                        $revokedCount += PersonalAccessToken::where('id', $device->token_id)->delete();
                    }

                    if (property_exists($device, 'user_id') && $device->user_id) {
                        $names = array_values(array_filter([
                            $device->device_name ?? null,
                            $device->device_fingerprint ?? null,
                        ]));
                        if (!empty($names)) {
                            $revokedCount += PersonalAccessToken::where('tokenable_type', User::class)
                                ->where('tokenable_id', $device->user_id)
                                ->whereIn('name', $names)
                                ->delete();
                        }
                    }
                }
            }

            if ($killSwitch->target_id) {
                $revokedCount += PersonalAccessToken::where('name', $killSwitch->target_id)->delete();
            }
        }

        return $revokedCount;
    }

    /**
     * @param  \Illuminate\Support\Collection<int, ImpersonationSession>  $sessions
     */
    private function endImpersonationSessions($sessions, Carbon $now): int
    {
        if ($sessions->isEmpty()) {
            return 0;
        }

        $tokenIds = $sessions->pluck('token_id')->filter()->values();
        $deleted = 0;

        if ($tokenIds->isNotEmpty()) {
            $deleted = PersonalAccessToken::whereIn('id', $tokenIds)->delete();
        }

        ImpersonationSession::whereIn('id', $sessions->pluck('id'))
            ->whereNull('ended_at')
            ->update(['ended_at' => $now]);

        return $deleted;
    }
}
