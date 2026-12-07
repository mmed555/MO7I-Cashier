<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\SubscriptionPlan;
use App\Models\User;
use App\Services\TenantProvisioningService;
use App\Support\VatCalculator;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class SignupController extends Controller
{
    private const ALLOWED_CURRENCIES = ['SAR', 'EGP', 'USD', 'AED', 'KWD', 'BHD', 'OMR', 'QAR'];

    public function __construct(
        private readonly TenantProvisioningService $provisioningService,
    ) {
    }

    public function signupTrial(Request $request): JsonResponse
    {
        $messages = [
            'owner_name.required' => 'اسم المالك مطلوب.',
            'email.required' => 'البريد الإلكتروني مطلوب.',
            'email.email' => 'يرجى إدخال بريد إلكتروني صالح.',
            'email.unique' => 'هذا البريد الإلكتروني مسجّل مسبقاً.',
            'password.required' => 'كلمة المرور مطلوبة.',
            'password.min' => 'كلمة المرور يجب أن تكون 8 أحرف على الأقل.',
            'password.confirmed' => 'تأكيد كلمة المرور غير متطابق.',
            'store_name.required' => 'اسم المتجر مطلوب.',
            'store_name.min' => 'اسم المتجر يجب أن يكون حرفين على الأقل.',
            'plan_slug.required' => 'يجب اختيار باقة الاشتراك.',
            'currency.in' => 'العملة المختارة غير مدعومة.',
        ];

        try {
            $validated = $request->validate([
                'owner_name' => ['required', 'string', 'max:255'],
                'email' => ['required', 'email', 'max:255', 'unique:users,email'],
                'password' => ['required', 'string', 'min:8', 'confirmed'],
                'phone' => ['nullable', 'string', 'max:32'],
                'store_name' => ['required', 'string', 'min:2', 'max:255'],
                'business_type' => ['nullable', 'string', 'max:64'],
                'plan_slug' => ['required_without:plan_id', 'string', 'max:64'],
                'plan_id' => ['nullable', 'integer', 'exists:subscription_plans,id'],
                'currency' => ['nullable', 'string', Rule::in(self::ALLOWED_CURRENCIES)],
            ], $messages);
        } catch (ValidationException $e) {
            return response()->json([
                'status' => 'error',
                'message' => 'يرجى تصحيح البيانات المدخلة.',
                'errors' => $e->errors(),
            ], 422);
        }

        $plan = $this->resolveActivePlan($validated);
        if (!$plan) {
            return response()->json([
                'status' => 'error',
                'message' => 'باقة الاشتراك غير متوفرة أو غير نشطة.',
            ], 422);
        }

        $currency = strtoupper((string) ($validated['currency'] ?? 'SAR'));
        $trialDays = max(1, (int) ($plan->trial_days ?? 14));
        $trialEndsAt = Carbon::now()->addDays($trialDays);

        $tenant = $this->provisioningService->provision([
            'name' => $validated['store_name'],
            'owner_name' => $validated['owner_name'],
            'owner_email' => $validated['email'],
            'owner_password' => $validated['password'],
            'owner_phone' => $validated['phone'] ?? null,
            'business_type' => $validated['business_type'] ?? null,
            'plan_id' => $plan->id,
            'currency' => $currency,
            'subscription_status' => 'trialing',
            'subscription_expires_at' => $trialEndsAt,
            'is_demo' => false,
            'is_active' => true,
        ]);

        if (Schema::hasColumn('tenants', 'vat_rate') || Schema::hasColumn('tenants', 'vat_mode')) {
            $defaults = VatCalculator::defaultsForCurrency($currency);
            if (Schema::hasColumn('tenants', 'vat_rate')) {
                $tenant->vat_rate = $defaults['vat_rate'];
            }
            if (Schema::hasColumn('tenants', 'vat_mode')) {
                $tenant->vat_mode = $defaults['vat_mode'];
            }
            $tenant->save();
        }

        $tenant->refresh();

        $owner = User::where('email', $validated['email'])->firstOrFail();
        $token = $owner->createToken('signup-trial', ['*'])->plainTextToken;
        $owner->load('tenant');

        return response()->json([
            'status' => 'success',
            'message' => 'تم إنشاء حساب التجربة بنجاح. مرحباً بك في مُقْتَرِن!',
            'token' => $token,
            'user' => $owner,
            'tenant' => [
                'id' => $tenant->id,
                'name' => $tenant->name,
                'slug' => $tenant->slug,
                'subdomain' => $tenant->subdomain,
                'business_type' => $tenant->business_type,
                'currency' => $tenant->currency,
                'subscription_status' => $tenant->subscription_status,
                'subscription_expires_at' => $tenant->subscription_expires_at,
                'onboarding_completed_at' => $tenant->onboarding_completed_at,
            ],
            'trial_ends_at' => $trialEndsAt->toIso8601String(),
            'onboarding_required' => true,
        ], 201);
    }

    /**
     * @param array<string, mixed> $validated
     */
    private function resolveActivePlan(array $validated): ?SubscriptionPlan
    {
        if (!empty($validated['plan_id'])) {
            $plan = SubscriptionPlan::find((int) $validated['plan_id']);

            return $plan && $plan->is_active ? $plan : null;
        }

        $slug = (string) $validated['plan_slug'];

        return SubscriptionPlan::query()
            ->where('slug', $slug)
            ->where('is_active', true)
            ->first();
    }
}