<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\SuperAdmin;

use App\Http\Controllers\Controller;
use App\Models\ImpersonationSession;
use App\Models\Tenant;
use App\Services\AuditLogService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Laravel\Sanctum\PersonalAccessToken;

class ImpersonationController extends Controller
{
    public const IMPERSONATION_TTL_MINUTES = 30;

    /** @var list<string> */
    public const IMPERSONATION_ABILITIES = ['impersonation', 'tenant:impersonate'];

    public function __construct(
        private readonly AuditLogService $auditLogService,
    ) {
    }

    public function start(Request $request, int|string $id): JsonResponse
    {
        $actor = $request->user();
        if ($this->isImpersonationToken($request, $actor)) {
            return response()->json([
                'message' => 'غير مصرح ببدء جلسة انتحال جديدة من داخل جلسة انتحال نشطة.',
                'code' => 'IMPERSONATION_SUPER_ADMIN_FORBIDDEN',
            ], 403);
        }

        $tenant = Tenant::with('plan')->findOrFail($id);

        $startedAt = Carbon::now();
        $expiresAt = $startedAt->copy()->addMinutes(self::IMPERSONATION_TTL_MINUTES);

        $newToken = $actor->createToken(
            'impersonation:tenant:' . $tenant->id,
            self::IMPERSONATION_ABILITIES,
            $expiresAt,
        );

        $session = ImpersonationSession::create([
            'actor_id' => $actor->id,
            'tenant_id' => $tenant->id,
            'token_id' => $newToken->accessToken->id,
            'started_at' => $startedAt,
            'expires_at' => $expiresAt,
            'ended_at' => null,
            'ip_address' => $request->ip(),
        ]);

        $this->auditLogService->record(
            action: 'impersonation.started',
            actor: $actor,
            targetType: 'tenant',
            targetId: $tenant->id,
            tenantId: $tenant->id,
            metadata: [
                'session_id' => $session->id,
                'token_id' => $newToken->accessToken->id,
                'tenant_slug' => $tenant->slug,
                'expires_at' => $expiresAt->toIso8601String(),
            ],
            request: $request,
        );

        return response()->json([
            'token' => $newToken->plainTextToken,
            'user' => $actor,
            'tenant' => $tenant,
            'impersonation' => [
                'session_id' => $session->id,
                'id' => $session->id,
                'tenant_id' => $tenant->id,
                'tenant_name' => $tenant->name,
                'actor_id' => $actor->id,
                'actor_name' => $actor->name,
                'started_at' => $startedAt->toIso8601String(),
                'expires_at' => $expiresAt->toIso8601String(),
            ],
        ]);
    }

    public function end(Request $request): JsonResponse
    {
        $actor = $request->user();
        $sessionId = $request->input('session_id');
        $currentToken = $actor?->currentAccessToken();

        $session = null;

        if ($this->isImpersonationToken($request, $actor)) {
            /** @var ImpersonationSession|null $ownSession */
            $ownSession = $request->attributes->get('impersonation_session');
            if (!$ownSession && $currentToken && isset($currentToken->id)) {
                $ownSession = ImpersonationSession::where('token_id', $currentToken->id)->first();
            }

            if (!$ownSession) {
                return response()->json([
                    'message' => 'غير مصرح بإنهاء جلسة انتحال أخرى.',
                    'code' => 'IMPERSONATION_FORBIDDEN',
                ], 403);
            }

            if ($sessionId !== null && $sessionId !== '' && (!is_scalar($sessionId) || (string) $sessionId !== (string) $ownSession->id)) {
                return response()->json([
                    'message' => 'غير مصرح بإنهاء جلسة انتحال أخرى باستخدام توكن الانتحال الحالي.',
                    'code' => 'IMPERSONATION_FORBIDDEN',
                ], 403);
            }

            $session = $ownSession;
        } elseif ($sessionId !== null && $sessionId !== '') {
            $session = ImpersonationSession::find($sessionId);
            if ($session && $actor && $session->actor_id !== $actor->id && $actor->platform_role !== 'owner') {
                return response()->json([
                    'message' => 'غير مصرح بإنهاء جلسة انتحال لموظف آخر.',
                    'code' => 'IMPERSONATION_FORBIDDEN',
                ], 403);
            }
        } elseif ($request->attributes->has('impersonation_session')) {
            /** @var ImpersonationSession|null $attrSession */
            $attrSession = $request->attributes->get('impersonation_session');
            $session = $attrSession;
        } elseif ($currentToken && isset($currentToken->id)) {
            $session = ImpersonationSession::where('token_id', $currentToken->id)->first();
        } else {
            $session = ImpersonationSession::where('actor_id', $actor->id)
                ->whereNull('ended_at')
                ->latest('id')
                ->first();
        }

        if (!$session) {
            return response()->json([
                'message' => 'جلسة الانتحال غير موجودة.',
                'code' => 'IMPERSONATION_NOT_FOUND',
            ], 404);
        }

        if ($session->ended_at === null) {
            $session->update(['ended_at' => Carbon::now()]);
        }

        if ($session->token_id) {
            PersonalAccessToken::where('id', $session->token_id)->delete();
        }

        $this->auditLogService->record(
            action: 'impersonation.ended',
            actor: $actor,
            targetType: 'tenant',
            targetId: $session->tenant_id,
            tenantId: $session->tenant_id,
            metadata: [
                'session_id' => $session->id,
                'token_id' => $session->token_id,
            ],
            request: $request,
        );

        return response()->json([
            'message' => 'تم إنهاء جلسة الانتحال بنجاح',
        ]);
    }

    private function isImpersonationToken(Request $request, ?object $actor): bool
    {
        if ($request->attributes->has('impersonation_session')) {
            return true;
        }

        $token = $actor && method_exists($actor, 'currentAccessToken')
            ? $actor->currentAccessToken()
            : null;
        if (!$token) {
            return false;
        }

        $abilities = is_array($token->abilities ?? null) ? $token->abilities : [];
        if (
            in_array('impersonation', $abilities, true)
            || in_array('tenant:impersonate', $abilities, true)
        ) {
            return true;
        }

        if (is_string($token->name ?? null) && str_starts_with($token->name, 'impersonation:')) {
            return true;
        }

        $tokenId = $token->id ?? null;

        return $tokenId !== null && ImpersonationSession::where('token_id', $tokenId)->exists();
    }
}

