<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\PasswordSetupToken;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

/**
 * Atomic single-use post-payment onboarding password setup controller
 * (ADR-0034 Rev 2.2.2 — ADR34-V21-006, ADR34-V22-002).
 */
class PasswordSetupController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'token' => ['required', 'string', 'min:32', 'max:128'],
            'email' => ['required', 'email', 'max:255'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ]);

        $tokenHash = hash('sha256', trim($validated['token']));
        $emailLower = strtolower(trim($validated['email']));
        $nowUtc = CarbonImmutable::now('UTC');

        $consumed = DB::transaction(function () use ($tokenHash, $emailLower, $validated, $nowUtc): bool {
            $token = PasswordSetupToken::query()
                ->where('token_hash', $tokenHash)
                ->where('email_lower', $emailLower)
                ->first();

            if (! $token) {
                return false;
            }

            $affected = DB::table('password_setup_tokens')
                ->where('id', $token->id)
                ->where('token_hash', $tokenHash)
                ->where('email_lower', $emailLower)
                ->whereNull('used_at')
                ->where('expires_at', '>', $nowUtc->toDateTimeString())
                ->update([
                    'used_at' => $nowUtc->toDateTimeString(),
                ]);

            if ($affected !== 1) {
                return false;
            }

            User::query()
                ->whereKey($token->user_id)
                ->where('tenant_id', $token->tenant_id)
                ->update([
                    'password' => Hash::make($validated['password']),
                ]);

            return true;
        });

        if (! $consumed) {
            return response()->json([
                'message' => 'رابط إعداد كلمة المرور غير صالح أو منتهي الصلاحية.',
                'code' => 'INVALID_OR_EXPIRED_SETUP_TOKEN',
            ], 422);
        }

        return response()->json([
            'status' => 'success',
            'message' => 'تم إعداد كلمة المرور بنجاح. يمكنك الآن تسجيل الدخول.',
        ]);
    }
}
