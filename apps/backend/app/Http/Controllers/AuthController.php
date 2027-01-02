<?php

namespace App\Http\Controllers;

use App\Models\ImpersonationSession;
use App\Models\OtpVerification;
use App\Models\RegisteredDevice;
use App\Models\SystemSetting;
use App\Models\User;
use App\Services\AuditLogService;
use App\Services\OtpDispatcher;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class AuthController extends Controller
{
    public function __construct(
        private readonly OtpDispatcher $otpDispatcher,
        private readonly AuditLogService $auditLogService,
    ) {
    }

    public function login(Request $request)
    {
        $request->validate([
            'email' => 'required|email',
            'password' => 'required',
            'device_name' => 'nullable|string|max:100',
            'device_fingerprint' => 'nullable|string|max:255',
            'platform' => 'nullable|string|max:64',
            'app_version' => 'nullable|string|max:64',
        ]);

        $user = User::where('email', $request->email)->first();

        if (!$user || !Hash::check($request->password, $user->password)) {
            $this->auditLogService->record(
                action: 'auth.login_failed',
                actor: $user,
                targetType: 'user',
                targetId: $user?->id,
                tenantId: $user?->tenant_id,
                metadata: [
                    'email' => $request->email,
                    'reason' => 'invalid_credentials',
                ],
                request: $request,
            );

            return response()->json(['message' => 'بيانات الدخول غير صحيحة'], 401);
        }

        if (!$user->is_active) {
            $this->auditLogService->record(
                action: 'auth.login_blocked_inactive',
                actor: $user,
                targetType: 'user',
                targetId: $user->id,
                tenantId: $user->tenant_id,
                metadata: ['email' => $user->email],
                request: $request,
            );

            return response()->json(['message' => 'الحساب موقوف أو بانتظار التفعيل'], 403);
        }

        $deviceName = $request->input('device_name', 'default_client');
        $rawFingerprint = $request->input('device_fingerprint') ?? $request->header('X-Device-Fingerprint');
        $deviceFingerprint = is_string($rawFingerprint) && trim($rawFingerprint) !== '' ? trim($rawFingerprint) : null;

        $requires2fa = (bool) $user->two_factor_enabled
            || ($user->isSuperAdmin() && $user->platform_role === 'owner' && $this->shouldEnforceOwner2fa());

        if ($user->tenant_id && $deviceFingerprint !== null) {
            if ($requires2fa) {
                RegisteredDevice::assertCanAuthenticate((int) $user->tenant_id, $deviceFingerprint);
            } else {
                RegisteredDevice::bindOrTouch(
                    tenantId: (int) $user->tenant_id,
                    fingerprint: $deviceFingerprint,
                    userId: $user->id,
                    deviceName: $deviceName,
                    platform: $request->input('platform') ?? $request->header('X-Device-Platform'),
                    appVersion: $request->input('app_version') ?? $request->header('X-App-Version'),
                );
            }
        }

        if ($requires2fa) {
            $dispatchResult = $this->otpDispatcher->createAndDispatch($user, '2fa_login');

            $this->auditLogService->record(
                action: 'auth.otp_dispatched',
                actor: $user,
                targetType: 'user',
                targetId: $user->id,
                tenantId: $user->tenant_id,
                metadata: [
                    'channel' => $dispatchResult['channel'],
                    'channels' => $dispatchResult['channels'],
                ],
                request: $request,
            );

            return response()->json([
                'message' => 'تم إرسال رمز التحقق',
                'requires_otp' => true,
                'channel' => $dispatchResult['channel'],
            ]);
        }

        $abilities = $deviceFingerprint !== null ? ['*', 'device:' . $deviceFingerprint] : ['*'];
        $token = $user->createToken($deviceName, $abilities)->plainTextToken;
        $user->load(['tenant', 'role:id,name_ar,name_en,is_active']);

        $this->auditLogService->record(
            action: 'auth.login_success',
            actor: $user,
            targetType: 'user',
            targetId: $user->id,
            tenantId: $user->tenant_id,
            metadata: ['device_name' => $deviceName],
            request: $request,
        );

        return response()->json([
            'token' => $token,
            'user' => $user,
            'tenant' => $user->tenant,
        ]);
    }

    public function verifyOtp(Request $request)
    {
        $request->validate([
            'email' => 'required|email',
            'otp' => 'required|digits:6',
            'device_name' => 'nullable|string|max:100',
            'device_fingerprint' => 'nullable|string|max:255',
            'platform' => 'nullable|string|max:64',
            'app_version' => 'nullable|string|max:64',
        ]);

        $user = User::where('email', $request->email)->first();

        if (!$user || !$user->is_active) {
            return response()->json(['message' => 'الرمز غير صحيح أو منتهي الصلاحية'], 401);
        }

        $otpRecord = OtpVerification::where('user_id', $user->id)
            ->where('purpose', '2fa_login')
            ->where('otp_code', $request->otp)
            ->where('is_used', false)
            ->where('attempts_count', '<', 5)
            ->where('expires_at', '>', Carbon::now())
            ->first();

        if (!$otpRecord) {
            OtpVerification::where('user_id', $user->id)
                ->where('purpose', '2fa_login')
                ->where('is_used', false)
                ->where('expires_at', '>', Carbon::now())
                ->increment('attempts_count');

            $this->auditLogService->record(
                action: 'auth.otp_failed',
                actor: $user,
                targetType: 'user',
                targetId: $user->id,
                tenantId: $user->tenant_id,
                metadata: ['email' => $user->email],
                request: $request,
            );

            return response()->json(['message' => 'الرمز غير صحيح أو منتهي الصلاحية'], 401);
        }

        $deviceName = $request->input('device_name', 'default_client');
        $rawFingerprint = $request->input('device_fingerprint') ?? $request->header('X-Device-Fingerprint');
        $deviceFingerprint = is_string($rawFingerprint) && trim($rawFingerprint) !== '' ? trim($rawFingerprint) : null;

        if ($user->tenant_id && $deviceFingerprint !== null) {
            RegisteredDevice::bindOrTouch(
                tenantId: (int) $user->tenant_id,
                fingerprint: $deviceFingerprint,
                userId: $user->id,
                deviceName: $deviceName,
                platform: $request->input('platform') ?? $request->header('X-Device-Platform'),
                appVersion: $request->input('app_version') ?? $request->header('X-App-Version'),
            );
        }

        // Mark all matching active OTP records for this code/purpose as used (covers 'both' channel).
        OtpVerification::where('user_id', $user->id)
            ->where('purpose', '2fa_login')
            ->where('otp_code', $request->otp)
            ->where('is_used', false)
            ->update(['is_used' => true]);

        $abilities = $deviceFingerprint !== null ? ['*', 'device:' . $deviceFingerprint] : ['*'];
        $token = $user->createToken($deviceName, $abilities)->plainTextToken;
        $user->load(['tenant', 'role:id,name_ar,name_en,is_active']);

        $this->auditLogService->record(
            action: 'auth.otp_verified',
            actor: $user,
            targetType: 'user',
            targetId: $user->id,
            tenantId: $user->tenant_id,
            metadata: ['device_name' => $deviceName],
            request: $request,
        );

        return response()->json([
            'token' => $token,
            'user' => $user,
            'tenant' => $user->tenant,
        ]);
    }

    public function me(Request $request)
    {
        $user = $request->user()->load(['tenant', 'role:id,name_ar,name_en,is_active']);
        $impersonationSession = $request->attributes->get('impersonation_session');

        if (!$impersonationSession) {
            $token = $user->currentAccessToken();
            if ($token && isset($token->id)) {
                $impersonationSession = ImpersonationSession::with('tenant')
                    ->where('token_id', $token->id)
                    ->whereNull('ended_at')
                    ->where('expires_at', '>', Carbon::now())
                    ->first();
            }
        }

        $tenant = $impersonationSession?->tenant ?? $user->tenant;
        $impersonationPayload = null;

        if ($impersonationSession) {
            $impersonationPayload = [
                'session_id' => $impersonationSession->id,
                'id' => $impersonationSession->id,
                'tenant_id' => $impersonationSession->tenant_id,
                'tenant_name' => $tenant?->name,
                'actor_id' => $impersonationSession->actor_id,
                'actor_name' => $user->name,
                'started_at' => $impersonationSession->started_at?->toIso8601String(),
                'expires_at' => $impersonationSession->expires_at?->toIso8601String(),
            ];
        }

        return response()->json([
            'user' => $user,
            'tenant' => $tenant,
            'impersonation' => $impersonationPayload,
        ]);
    }

    public function logout(Request $request)
    {
        $user = $request->user();

        if ($user) {
            $token = $user->currentAccessToken();
            if ($token && method_exists($token, 'delete')) {
                $token->delete();
            }

            $this->auditLogService->record(
                action: 'auth.logout',
                actor: $user,
                targetType: 'user',
                targetId: $user->id,
                tenantId: $user->tenant_id,
                request: $request,
            );
        }

        return response()->json(['message' => 'تم تسجيل الخروج بنجاح']);
    }

    private function shouldEnforceOwner2fa(): bool
    {
        $value = SystemSetting::where('setting_key', 'enforce_super_admin_2fa')->value('setting_value');
        if ($value === null) {
            return app()->isProduction();
        }

        return in_array(strtolower(trim((string) $value)), ['1', 'true', 'yes', 'on'], true);
    }
}
