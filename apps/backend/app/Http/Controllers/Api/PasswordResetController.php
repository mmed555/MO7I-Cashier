<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

class PasswordResetController extends Controller
{
    public function forgotPassword(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'email', 'max:255'],
        ]);

        $email = strtolower(trim($validated['email']));
        $user = User::where('email', $email)->first();

        if ($user) {
            $plainToken = Str::random(64);
            DB::table('password_reset_tokens')->updateOrInsert(
                ['email' => $email],
                [
                    'token' => Hash::make($plainToken),
                    'created_at' => now(),
                ]
            );

            $frontendBase = rtrim((string) config('app.frontend_url', env('FRONTEND_URL', config('app.url', 'https://cashier.muqtaren.com'))), '/');
            $resetUrl = "{$frontendBase}/reset-password?token=" . urlencode($plainToken) . '&email=' . urlencode($email);

            try {
                if (config('mail.default') && config('mail.default') !== 'log') {
                    Mail::raw(
                        "مرحباً {$user->name}،\n\nتم طلب إعادة تعيين كلمة المرور لحسابك في مُقْتَرِن.\nاستخدم الرابط التالي لإتمام العملية خلال 60 دقيقة:\n{$resetUrl}\n\nإذا لم تطلب ذلك يمكنك تجاهل هذه الرسالة.",
                        static function ($message) use ($email): void {
                            $message->to($email)->subject('إعادة تعيين كلمة المرور - مُقْتَرِن');
                        }
                    );
                } else {
                    Log::info('Password reset requested', [
                        'email' => $email,
                        'reset_url' => $resetUrl,
                    ]);
                }
            } catch (\Throwable $e) {
                Log::warning('Failed to dispatch password reset email: ' . $e->getMessage());
            }
        }

        // Always return generic success message to prevent user enumeration
        return response()->json([
            'status' => 'success',
            'message' => 'إذا كان البريد الإلكتروني مسجلاً لدينا، فقد تم إرسال تعليمات إعادة تعيين كلمة المرور.',
        ]);
    }

    public function resetPassword(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'email', 'max:255'],
            'token' => ['required', 'string'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ], [
            'password.min' => 'كلمة المرور يجب أن تكون 8 أحرف على الأقل.',
            'password.confirmed' => 'تأكيد كلمة المرور غير متطابق.',
        ]);

        $email = strtolower(trim($validated['email']));
        $record = DB::table('password_reset_tokens')->where('email', $email)->first();

        if (!$record || !Hash::check($validated['token'], (string) $record->token)) {
            return response()->json([
                'status' => 'error',
                'message' => 'رابط أو رمز إعادة تعيين كلمة المرور غير صالح أو منتهي الصلاحية.',
            ], 422);
        }

        if ($record->created_at && now()->diffInMinutes($record->created_at) > 60) {
            DB::table('password_reset_tokens')->where('email', $email)->delete();

            return response()->json([
                'status' => 'error',
                'message' => 'انتهت صلاحية رابط إعادة تعيين كلمة المرور. يرجى طلب رابط جديد.',
            ], 422);
        }

        $user = User::where('email', $email)->first();
        if (!$user) {
            return response()->json([
                'status' => 'error',
                'message' => 'تعذر العثور على الحساب المرتبط بهذا البريد الإلكتروني.',
            ], 404);
        }

        $user->password = Hash::make($validated['password']);
        $user->save();

        DB::table('password_reset_tokens')->where('email', $email)->delete();

        return response()->json([
            'status' => 'success',
            'message' => 'تم تحديث كلمة المرور بنجاح. يمكنك تسجيل الدخول الآن.',
        ]);
    }
}
