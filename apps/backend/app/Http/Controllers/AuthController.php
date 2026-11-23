<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\User;
use App\Models\OtpVerification;
use Illuminate\Support\Facades\Hash;
use Carbon\Carbon;

class AuthController extends Controller
{
    public function login(Request $request)
    {
        $request->validate([
            'email' => 'required|email',
            'password' => 'required',
            'device_name' => 'nullable|string|max:100',
        ]);

        $user = User::where('email', $request->email)->first();

        if (! $user || ! Hash::check($request->password, $user->password)) {
            return response()->json(['message' => 'بيانات الدخول غير صحيحة'], 401);
        }

        if (!$user->is_active) {
            return response()->json(['message' => 'الحساب موقوف أو بانتظار التفعيل'], 403);
        }

        if ($user->two_factor_enabled) {
            $otp = str_pad(rand(0, 999999), 6, '0', STR_PAD_LEFT);
            OtpVerification::create([
                'user_id' => $user->id,
                'otp_code' => $otp,
                'channel' => 'email',
                'purpose' => '2fa_login',
                'expires_at' => Carbon::now()->addMinutes(5),
            ]);
            
            return response()->json(['message' => 'تم إرسال رمز التحقق', 'requires_otp' => true]);
        }

        $deviceName = $request->input('device_name', 'default_client');
        $token = $user->createToken($deviceName)->plainTextToken;
        $user->load('tenant');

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
        ]);

        $user = User::where('email', $request->email)->firstOrFail();
        
        $otpRecord = OtpVerification::where('user_id', $user->id)
            ->where('otp_code', $request->otp)
            ->where('is_used', false)
            ->where('expires_at', '>', Carbon::now())
            ->first();

        if (!$otpRecord) {
            return response()->json(['message' => 'الرمز غير صحيح أو منتهي الصلاحية'], 401);
        }

        $otpRecord->update(['is_used' => true]);

        $deviceName = $request->input('device_name', 'default_client');
        $token = $user->createToken($deviceName)->plainTextToken;
        $user->load('tenant');

        return response()->json([
            'token' => $token,
            'user' => $user,
            'tenant' => $user->tenant,
        ]);
    }

    public function me(Request $request)
    {
        $user = $request->user()->load('tenant');
        return response()->json([
            'user' => $user,
            'tenant' => $user->tenant,
        ]);
    }

    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()->delete();
        return response()->json(['message' => 'تم تسجيل الخروج بنجاح']);
    }
}
