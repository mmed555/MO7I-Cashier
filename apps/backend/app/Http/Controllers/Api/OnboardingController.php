<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Tenant;
use App\Support\VatCalculator;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class OnboardingController extends Controller
{
    private const ALLOWED_CURRENCIES = ['SAR', 'EGP', 'USD', 'AED', 'KWD', 'BHD', 'OMR', 'QAR'];
    private const ALLOWED_VAT_MODES = ['inclusive', 'exclusive'];

    public function status(Request $request): JsonResponse
    {
        $tenant = $this->resolveTenant($request);
        if (!$tenant) {
            return response()->json([
                'message' => 'سياق المتجر غير متوفر.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        $currency = strtoupper((string) ($tenant->currency ?: 'SAR'));
        $defaults = VatCalculator::defaultsForCurrency($currency);
        $vatRate = $tenant->vat_rate !== null ? (float) $tenant->vat_rate : $defaults['vat_rate'];
        $vatMode = in_array($tenant->vat_mode, self::ALLOWED_VAT_MODES, true)
            ? (string) $tenant->vat_mode
            : $defaults['vat_mode'];

        return response()->json([
            'completed' => $tenant->onboarding_completed_at !== null,
            'store_name' => $tenant->name,
            'subdomain' => $tenant->subdomain,
            'business_type' => $tenant->business_type,
            'currency' => $currency,
            'vat_rate' => $vatRate,
            'vat_mode' => $vatMode,
        ]);
    }

    public function update(Request $request): JsonResponse
    {
        $tenant = $this->resolveTenant($request);
        if (!$tenant) {
            return response()->json([
                'message' => 'سياق المتجر غير متوفر.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        $messages = [
            'store_name.min' => 'اسم المتجر يجب أن يكون حرفين على الأقل.',
            'subdomain.unique' => 'هذا النطاق الفرعي مستخدم من متجر آخر.',
            'slug.unique' => 'هذا المعرف مستخدم من متجر آخر.',
            'currency.in' => 'العملة المختارة غير مدعومة.',
            'vat_mode.in' => 'وضع الضريبة غير صالح.',
        ];

        try {
            $validated = $request->validate([
                'store_name' => ['sometimes', 'string', 'min:2', 'max:255'],
                'name' => ['sometimes', 'string', 'min:2', 'max:255'],
                'business_type' => ['nullable', 'string', 'max:64'],
                'subdomain' => [
                    'sometimes',
                    'string',
                    'max:63',
                    'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/',
                    Rule::unique('tenants', 'subdomain')->ignore($tenant->id),
                ],
                'slug' => [
                    'sometimes',
                    'string',
                    'max:63',
                    'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/',
                    Rule::unique('tenants', 'slug')->ignore($tenant->id),
                ],
                'currency' => ['sometimes', 'string', Rule::in(self::ALLOWED_CURRENCIES)],
                'vat_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
                'vat_mode' => ['nullable', 'string', Rule::in(self::ALLOWED_VAT_MODES)],
                'complete' => ['sometimes', 'boolean'],
            ], $messages);
        } catch (ValidationException $e) {
            return response()->json([
                'status' => 'error',
                'message' => 'يرجى تصحيح البيانات المدخلة.',
                'errors' => $e->errors(),
            ], 422);
        }

        $storeName = $validated['store_name'] ?? $validated['name'] ?? null;
        if ($storeName !== null) {
            $tenant->name = $storeName;
        }

        if (array_key_exists('business_type', $validated)) {
            $tenant->business_type = $validated['business_type'];
        }

        if (array_key_exists('subdomain', $validated)) {
            $tenant->subdomain = Str::slug($validated['subdomain']);
        }

        if (array_key_exists('slug', $validated)) {
            $tenant->slug = Str::slug($validated['slug']);
        } elseif (array_key_exists('subdomain', $validated)) {
            $tenant->slug = $tenant->subdomain;
        }

        if (array_key_exists('currency', $validated)) {
            $currency = strtoupper($validated['currency']);
            $tenant->currency = $currency;
            $defaults = VatCalculator::defaultsForCurrency($currency);
            if (!array_key_exists('vat_rate', $validated)) {
                $tenant->vat_rate = $tenant->vat_rate ?? $defaults['vat_rate'];
            }
            if (!array_key_exists('vat_mode', $validated)) {
                $tenant->vat_mode = $tenant->vat_mode ?: $defaults['vat_mode'];
            }
        }

        if (array_key_exists('vat_rate', $validated) && $validated['vat_rate'] !== null) {
            $tenant->vat_rate = round((float) $validated['vat_rate'], 2);
        }

        if (!empty($validated['vat_mode'])) {
            $tenant->vat_mode = strtolower((string) $validated['vat_mode']);
        }

        if (!empty($validated['complete'])) {
            $tenant->onboarding_completed_at = Carbon::now();
        }

        $tenant->save();

        $currency = strtoupper((string) ($tenant->currency ?: 'SAR'));
        $defaults = VatCalculator::defaultsForCurrency($currency);
        $vatRate = $tenant->vat_rate !== null ? (float) $tenant->vat_rate : $defaults['vat_rate'];
        $vatMode = in_array($tenant->vat_mode, self::ALLOWED_VAT_MODES, true)
            ? (string) $tenant->vat_mode
            : $defaults['vat_mode'];

        return response()->json([
            'status' => 'success',
            'message' => !empty($validated['complete'])
                ? 'تم إكمال إعداد المتجر بنجاح.'
                : 'تم حفظ خطوة الإعداد.',
            'completed' => $tenant->onboarding_completed_at !== null,
            'store_name' => $tenant->name,
            'subdomain' => $tenant->subdomain,
            'slug' => $tenant->slug,
            'business_type' => $tenant->business_type,
            'currency' => $currency,
            'vat_rate' => $vatRate,
            'vat_mode' => $vatMode,
            'onboarding_completed_at' => $tenant->onboarding_completed_at,
        ]);
    }

    private function resolveTenant(Request $request): ?Tenant
    {
        $user = $request->user();
        if (!$user?->tenant_id) {
            return null;
        }

        return Tenant::find($user->tenant_id);
    }
}