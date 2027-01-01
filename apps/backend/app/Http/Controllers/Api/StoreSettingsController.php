<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\PlatformInvoice;
use App\Models\SubscriptionPlan;
use App\Models\SystemSetting;
use App\Models\Tenant;
use App\Models\TenantStoreProfile;
use App\Services\MediaSearch\ImageSearchPlanGate;
use App\Services\MediaSearch\MediaSearchSettingsService;
use App\Services\Nova\NovaTenantSettingsService;
use App\Support\CurrencyHelper;
use App\Support\VatCalculator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class StoreSettingsController extends Controller
{
    public function __construct(
        private readonly NovaTenantSettingsService $novaTenantSettings,
        private readonly MediaSearchSettingsService $mediaSearchSettings,
        private readonly ImageSearchPlanGate $imageSearchPlanGate,
    ) {}

    private const ALLOWED_CURRENCIES = ['SAR', 'EGP', 'USD', 'AED', 'KWD', 'BHD', 'OMR', 'QAR'];
    private const ALLOWED_VAT_MODES = ['inclusive', 'exclusive'];
    private const ALLOWED_QR_MODES = ['auto', 'zatca_tlv', 'public_url', 'none'];

    public function show(Request $request): JsonResponse
    {
        $user = $request->user();
        if (!$user?->tenant_id) {
            return response()->json([
                'message' => 'سياق المتجر غير متوفر.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        $tenant = Tenant::with(['plan', 'storeProfile'])->find($user->tenant_id);

        return response()->json([
            'status' => 'success',
            'data' => $this->payload($tenant),
        ]);
    }

    public function update(Request $request): JsonResponse
    {
        $user = $request->user();
        if (!$user?->tenant_id) {
            return response()->json([
                'message' => 'سياق المتجر غير متوفر.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        $validated = $request->validate([
            'currency' => ['nullable', 'string', 'max:10', Rule::in(self::ALLOWED_CURRENCIES)],
            'vat_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'vat_mode' => ['nullable', 'string', Rule::in(self::ALLOWED_VAT_MODES)],
            'store_name' => ['nullable', 'string', 'max:255'],
            'business_type' => ['nullable', 'string', 'max:64'],
            'phone' => ['nullable', 'string', 'max:50'],
            'address' => ['nullable', 'string', 'max:500'],
            'tax_number' => ['nullable', 'string', 'max:50'],
            'commercial_register' => ['nullable', 'string', 'max:50'],
            'receipt_footer' => ['nullable', 'string', 'max:500'],
            'nova_base_url' => ['nullable', 'string', 'max:500'],
            'nova_model' => ['nullable', 'string', 'max:128'],
            'nova_api_key' => ['nullable', 'string', 'max:500'],
            'clear_nova_provider' => ['nullable', 'boolean'],
            'serper_api_key' => ['nullable', 'string', 'max:500'],
            'clear_serper_key' => ['nullable', 'boolean'],
            'store_profile' => ['nullable', 'array'],
            'store_profile.store_name_en' => ['nullable', 'string', 'max:255'],
            'store_profile.tagline' => ['nullable', 'string', 'max:255'],
            'store_profile.about_us' => ['nullable', 'string', 'max:20000'],
            'store_profile.primary_color' => ['nullable', 'string', 'max:20', 'regex:/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/'],
            'store_profile.secondary_color' => ['nullable', 'string', 'max:20', 'regex:/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/'],
            'store_profile.logos' => ['nullable', 'array'],
            'store_profile.logos.logo_primary' => ['nullable', 'string', 'max:2048'],
            'store_profile.logos.logo_dark' => ['nullable', 'string', 'max:2048'],
            'store_profile.logos.logo_thermal' => ['nullable', 'string', 'max:2048'],
            'store_profile.logos.favicon' => ['nullable', 'string', 'max:2048'],
            'store_profile.logos.official_stamp' => ['nullable', 'string', 'max:2048'],
            'store_profile.logos.signature_image' => ['nullable', 'string', 'max:2048'],
            'store_profile.logos.storefront_cover' => ['nullable', 'string', 'max:2048'],
            'store_profile.contact' => ['nullable', 'array'],
            'store_profile.contact.support_email' => ['nullable', 'email', 'max:255'],
            'store_profile.contact.whatsapp_number' => ['nullable', 'string', 'max:50'],
            'store_profile.contact.secondary_phone' => ['nullable', 'string', 'max:50'],
            'store_profile.contact.city' => ['nullable', 'string', 'max:120'],
            'store_profile.contact.postal_code' => ['nullable', 'string', 'max:32'],
            'store_profile.contact.map_url' => ['nullable', 'string', 'max:2048'],
            'store_profile.contact.working_hours' => ['nullable', 'string', 'max:1000'],
            'store_profile.contact.social' => ['nullable', 'array'],
            'store_profile.contact.social.instagram' => ['nullable', 'string', 'max:500'],
            'store_profile.contact.social.tiktok' => ['nullable', 'string', 'max:500'],
            'store_profile.contact.social.x' => ['nullable', 'string', 'max:500'],
            'store_profile.contact.social.facebook' => ['nullable', 'string', 'max:500'],
            'store_profile.contact.social.snapchat' => ['nullable', 'string', 'max:500'],
            'store_profile.contact.social.youtube' => ['nullable', 'string', 'max:500'],
            'store_profile.policies' => ['nullable', 'array'],
            'store_profile.policies.privacy_policy' => ['nullable', 'string', 'max:50000'],
            'store_profile.policies.terms_conditions' => ['nullable', 'string', 'max:50000'],
            'store_profile.policies.return_policy' => ['nullable', 'string', 'max:50000'],
            'store_profile.policies.return_policy_summary' => ['nullable', 'string', 'max:2000'],
            'store_profile.policies.shipping_policy' => ['nullable', 'string', 'max:50000'],
            'store_profile.policies.warranty_policy' => ['nullable', 'string', 'max:50000'],
            'store_profile.invoice_prefs' => ['nullable', 'array'],
            'store_profile.invoice_prefs.invoice_prefix' => ['nullable', 'string', 'max:20'],
            'store_profile.invoice_prefs.quotation_prefix' => ['nullable', 'string', 'max:20'],
            'store_profile.invoice_prefs.return_prefix' => ['nullable', 'string', 'max:20'],
            'store_profile.invoice_prefs.default_qr_mode' => ['nullable', 'string', Rule::in(self::ALLOWED_QR_MODES)],
            'store_profile.invoice_prefs.auto_open_pdf_after_pos_sale' => ['nullable', 'boolean'],
            'store_profile.invoice_prefs.default_copies' => ['nullable', 'integer', 'min:1', 'max:10'],
        ]);

        $tenant = Tenant::with(['plan', 'storeProfile'])->findOrFail($user->tenant_id);
        $currency = !empty($validated['currency'])
            ? strtoupper((string) $validated['currency'])
            : strtoupper((string) ($tenant->currency ?: 'SAR'));
        $defaults = VatCalculator::defaultsForCurrency($currency);

        $tenant->currency = $currency;
        $tenant->vat_rate = array_key_exists('vat_rate', $validated) && $validated['vat_rate'] !== null
            ? round((float) $validated['vat_rate'], 2)
            : (float) ($tenant->vat_rate ?? $defaults['vat_rate']);
        $tenant->vat_mode = !empty($validated['vat_mode'])
            ? strtolower((string) $validated['vat_mode'])
            : (string) ($tenant->vat_mode ?: $defaults['vat_mode']);

        if (array_key_exists('store_name', $validated) && filled($validated['store_name'])) {
            $tenant->name = trim((string) $validated['store_name']);
        }
        if (array_key_exists('business_type', $validated)) {
            $tenant->business_type = $validated['business_type'];
        }
        if (array_key_exists('phone', $validated)) {
            $tenant->phone = $validated['phone'];
        }

        $theme = is_array($tenant->theme_settings) ? $tenant->theme_settings : [];
        foreach (['address', 'tax_number', 'commercial_register', 'receipt_footer'] as $profileKey) {
            if (array_key_exists($profileKey, $validated)) {
                $theme[$profileKey] = $validated[$profileKey];
            }
        }

        if (array_key_exists('store_profile', $validated) && is_array($validated['store_profile'])) {
            $profileInput = $validated['store_profile'];
            $existingProfile = $tenant->storeProfile;
            $profileData = [];

            foreach (['store_name_en', 'tagline', 'about_us'] as $textKey) {
                if (array_key_exists($textKey, $profileInput)) {
                    $profileData[$textKey] = $profileInput[$textKey];
                }
            }
            if (array_key_exists('primary_color', $profileInput) && filled($profileInput['primary_color'])) {
                $profileData['primary_color'] = (string) $profileInput['primary_color'];
                $theme['primary_color'] = (string) $profileInput['primary_color'];
            }
            if (array_key_exists('secondary_color', $profileInput) && filled($profileInput['secondary_color'])) {
                $profileData['secondary_color'] = (string) $profileInput['secondary_color'];
            }
            if (array_key_exists('logos', $profileInput) && is_array($profileInput['logos'])) {
                $mergedLogos = TenantStoreProfile::mergeLogos($existingProfile?->logos_json, $profileInput['logos']);
                $profileData['logos_json'] = $mergedLogos;
                if (array_key_exists('logo_primary', $profileInput['logos'])) {
                    $theme['logo_url'] = $mergedLogos['logo_primary'];
                }
            }
            if (array_key_exists('contact', $profileInput) && is_array($profileInput['contact'])) {
                $profileData['contact_json'] = TenantStoreProfile::mergeContact($existingProfile?->contact_json, $profileInput['contact']);
            }
            if (array_key_exists('policies', $profileInput) && is_array($profileInput['policies'])) {
                $profileData['policies_json'] = TenantStoreProfile::mergePolicies($existingProfile?->policies_json, $profileInput['policies']);
            }
            if (array_key_exists('invoice_prefs', $profileInput) && is_array($profileInput['invoice_prefs'])) {
                $profileData['invoice_prefs_json'] = TenantStoreProfile::mergeInvoicePrefs($existingProfile?->invoice_prefs_json, $profileInput['invoice_prefs']);
            }

            if ($profileData !== []) {
                TenantStoreProfile::updateOrCreate(
                    ['tenant_id' => $tenant->id],
                    $profileData,
                );
            }
        }

        $tenant->theme_settings = $theme;

        $novaInput = array_filter([
            'base_url' => $validated['nova_base_url'] ?? null,
            'model' => $validated['nova_model'] ?? null,
            'api_key' => $validated['nova_api_key'] ?? null,
            'clear_nova_provider' => $validated['clear_nova_provider'] ?? null,
        ], static fn ($v) => $v !== null);

        if ($novaInput !== []) {
            $tenant->nova_settings = $this->novaTenantSettings->mergeUpdate(
                is_array($tenant->nova_settings) ? $tenant->nova_settings : null,
                [
                    'base_url' => $novaInput['base_url'] ?? null,
                    'model' => $novaInput['model'] ?? null,
                    'api_key' => $novaInput['api_key'] ?? null,
                    'clear_nova_provider' => (bool) ($novaInput['clear_nova_provider'] ?? false),
                ],
            );
        }

        if (array_key_exists('serper_api_key', $validated) || !empty($validated['clear_serper_key'])) {
            $mediaSearchInput = [
                'clear_serper_key' => (bool) ($validated['clear_serper_key'] ?? false),
            ];
            if (array_key_exists('serper_api_key', $validated)) {
                $mediaSearchInput['serper_api_key'] = $validated['serper_api_key'];
            }
            $tenant->media_search_settings = $this->mediaSearchSettings->mergeUpdate(
                is_array($tenant->media_search_settings) ? $tenant->media_search_settings : null,
                $mediaSearchInput,
            );
        }

        $tenant->save();
        $tenant->load(['plan', 'storeProfile']);

        return response()->json([
            'status' => 'success',
            'message' => 'تم تحديث إعدادات المتجر بنجاح.',
            'data' => $this->payload($tenant),
        ]);
    }

    public function changePlan(Request $request): JsonResponse
    {
        $user = $request->user();
        if (!$user?->tenant_id) {
            return response()->json([
                'message' => 'سياق المتجر غير متوفر.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        if (
            app()->bound('current_tenant_id')
            && (int) app('current_tenant_id') !== (int) $user->tenant_id
            && !$user->isSuperAdmin()
        ) {
            return response()->json([
                'message' => 'غير مصرح بتغيير باقة متجر آخر.',
                'code' => 'TENANT_MISMATCH',
            ], 403);
        }

        $validated = $request->validate([
            'plan_id' => ['nullable', 'integer', 'exists:subscription_plans,id'],
            'plan_slug' => ['nullable', 'string', 'max:64'],
            'billing_cycle' => ['nullable', 'string', 'in:monthly,yearly'],
        ]);

        if (empty($validated['plan_id']) && empty($validated['plan_slug'])) {
            return response()->json([
                'status' => 'error',
                'message' => 'يرجى اختيار الباقة المطلوبة.',
            ], 422);
        }

        $planQuery = SubscriptionPlan::query()->where('is_active', true);
        if (!empty($validated['plan_id'])) {
            $planQuery->whereKey((int) $validated['plan_id']);
        }
        if (!empty($validated['plan_slug'])) {
            $planQuery->where('slug', (string) $validated['plan_slug']);
        }
        $plan = $planQuery->first();

        if (!$plan) {
            return response()->json([
                'status' => 'error',
                'message' => 'الباقة المختارة غير متاحة أو غير نشطة.',
            ], 422);
        }

        $billingCycle = (string) ($validated['billing_cycle'] ?? 'monthly');
        $monthlyPrice = round((float) ($plan->monthly_price ?? 0.0), 2);
        $yearlyPrice = round((float) ($plan->yearly_price ?? 0.0), 2);
        $isFreePlan = $monthlyPrice <= 0.0 && $yearlyPrice <= 0.0;

        $requiredAmount = $billingCycle === 'yearly'
            ? ($yearlyPrice > 0.0 ? $yearlyPrice : round($monthlyPrice * 12, 2))
            : ($monthlyPrice > 0.0 ? $monthlyPrice : $yearlyPrice);
        $requiredAmount = round(max(0.0, $requiredAmount), 2);
        $expectedCurrency = strtoupper(trim((string) ($plan->currency ?: 'SAR')));

        $outcome = DB::transaction(function () use ($user, $plan, $isFreePlan, $requiredAmount, $expectedCurrency, $billingCycle): array {
            $tenant = Tenant::whereKey($user->tenant_id)->lockForUpdate()->firstOrFail();

            if ((int) $tenant->plan_id === (int) $plan->id) {
                return ['status' => 'unchanged', 'tenant' => $tenant];
            }

            if (!$isFreePlan) {
                $fallbackWindowDays = $billingCycle === 'yearly' ? 365 : 31;
                $hasVerifiedPayment = PlatformInvoice::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('plan_id', $plan->id)
                    ->where('status', 'paid')
                    ->where('has_open_dispute', false)
                    ->where('refunded_amount_cents', 0)
                    ->where('amount', '>=', round(max(0.01, $requiredAmount - 0.01), 2))
                    ->whereRaw('UPPER(currency) = ?', [$expectedCurrency])
                    ->whereNotNull('paid_at')
                    ->where(function ($q) use ($fallbackWindowDays): void {
                        $q->where('period_end', '>', now())
                            ->orWhere(function ($manualQ) use ($fallbackWindowDays): void {
                                $manualQ->whereNull('period_end')
                                    ->where('paid_at', '>=', now()->subDays($fallbackWindowDays));
                            });
                    })
                    ->exists();

                if (!$hasVerifiedPayment) {
                    return ['status' => 'payment_required', 'tenant' => $tenant];
                }
            }

            $tenant->plan_id = $plan->id;
            $tenant->subscription_plan = $plan->slug ?: $plan->name;
            $tenant->save();

            return ['status' => 'updated', 'tenant' => $tenant];
        });

        if ($outcome['status'] === 'payment_required') {
            return response()->json([
                'status' => 'error',
                'code' => 'PAYMENT_REQUIRED',
                'message' => 'تتطلب الترقية إلى هذه الباقة المدفوعة إتمام الدفع وتأكيده أولاً عبر بوابة الدفع المعتمدة.',
                'data' => [
                    'required_amount' => $requiredAmount,
                    'currency' => $expectedCurrency,
                    'billing_cycle' => $billingCycle,
                    'plan_id' => $plan->id,
                    'plan_slug' => $plan->slug,
                ],
            ], 402);
        }

        /** @var Tenant $tenant */
        $tenant = $outcome['tenant'];
        $tenant->load(['plan', 'storeProfile']);

        return response()->json([
            'status' => 'success',
            'message' => "تم تغيير باقة الاشتراك إلى ({$plan->name}) بنجاح.",
            'data' => $this->payload($tenant),
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function payload(?Tenant $tenant): array
    {
        $currency = strtoupper((string) ($tenant?->currency ?: 'SAR'));
        $defaults = VatCalculator::defaultsForCurrency($currency);
        $vatRate = $tenant?->vat_rate !== null ? (float) $tenant->vat_rate : $defaults['vat_rate'];
        $vatMode = in_array($tenant?->vat_mode, self::ALLOWED_VAT_MODES, true)
            ? (string) $tenant->vat_mode
            : $defaults['vat_mode'];
        $theme = is_array($tenant?->theme_settings) ? $tenant->theme_settings : [];
        $plan = $tenant?->plan;

        $availablePlans = SubscriptionPlan::query()
            ->where('is_active', true)
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get()
            ->map(static function (SubscriptionPlan $p): array {
                return [
                    'id' => $p->id,
                    'slug' => $p->slug,
                    'name' => $p->name,
                    'description' => $p->description,
                    'monthly_price' => $p->monthly_price,
                    'yearly_price' => $p->yearly_price,
                    'currency' => $p->currency ?? 'SAR',
                    'trial_days' => $p->trial_days,
                    'features' => $p->features_json ?? [],
                    'limits' => [
                        'max_employees' => $p->max_employees,
                        'max_branches' => $p->max_branches,
                        'max_products' => $p->max_products,
                        'max_warehouses' => $p->max_warehouses,
                        'max_invoices' => $p->max_invoices,
                        'max_devices' => $p->max_devices,
                    ],
                ];
            })
            ->values();

        $platformSerperKey = trim((string) (SystemSetting::getDecrypted('serper_api_key', config('services.serper.api_key')) ?? ''));

        return [
            'currency' => $currency,
            'currency_symbol' => CurrencyHelper::symbol($currency),
            'vat_rate' => $vatRate,
            'vat_mode' => $vatMode,
            'store_name' => $tenant?->name,
            'slug' => $tenant?->slug,
            'subdomain' => $tenant?->subdomain,
            'business_type' => $tenant?->business_type,
            'phone' => $tenant?->phone,
            'address' => $theme['address'] ?? null,
            'tax_number' => $theme['tax_number'] ?? null,
            'commercial_register' => $theme['commercial_register'] ?? null,
            'receipt_footer' => $theme['receipt_footer'] ?? null,
            'store_profile' => TenantStoreProfile::formatPayload($tenant?->storeProfile, $tenant),
            'is_demo' => (bool) ($tenant?->is_demo ?? false),
            'plan_id' => $tenant?->plan_id,
            'plan_name' => $plan?->name ?? $tenant?->subscription_plan,
            'plan_slug' => $plan?->slug ?? $tenant?->subscription_plan,
            'subscription_status' => $tenant?->subscription_status,
            'subscription_expires_at' => $tenant?->subscription_expires_at?->toIso8601String(),
            'demo_expires_at' => $tenant?->demo_expires_at?->toIso8601String(),
            'limits' => $plan ? [
                'max_employees' => $plan->max_employees,
                'max_branches' => $plan->max_branches,
                'max_products' => $plan->max_products,
                'max_warehouses' => $plan->max_warehouses,
                'max_invoices' => $plan->max_invoices,
                'max_devices' => $plan->max_devices,
            ] : null,
            'available_plans' => $availablePlans,
            'nova_provider' => $this->novaTenantSettings->publicPayload(
                is_array($tenant?->nova_settings) ? $tenant->nova_settings : null,
            ),
            'media_search' => array_merge(
                $this->mediaSearchSettings->publicPayload(
                    is_array($tenant?->media_search_settings) ? $tenant->media_search_settings : null,
                ),
                [
                    'platform_configured' => $platformSerperKey !== '',
                    'quota' => $tenant ? $this->imageSearchPlanGate->platformQuotaStatus($tenant->id) : null,
                ],
            ),
        ];
    }
}
