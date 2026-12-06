<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Tenant;
use App\Support\VatCalculator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class StoreSettingsController extends Controller
{
    private const ALLOWED_CURRENCIES = ['SAR', 'EGP', 'USD', 'AED', 'KWD', 'BHD', 'OMR', 'QAR'];
    private const ALLOWED_VAT_MODES = ['inclusive', 'exclusive'];

    public function show(Request $request): JsonResponse
    {
        $user = $request->user();
        if (!$user?->tenant_id) {
            return response()->json([
                'message' => 'سياق المتجر غير متوفر.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        $tenant = Tenant::find($user->tenant_id);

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
            'currency' => ['required', 'string', 'max:10', Rule::in(self::ALLOWED_CURRENCIES)],
            'vat_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'vat_mode' => ['nullable', 'string', Rule::in(self::ALLOWED_VAT_MODES)],
            'store_name' => ['nullable', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:50'],
            'address' => ['nullable', 'string', 'max:500'],
            'tax_number' => ['nullable', 'string', 'max:50'],
            'commercial_register' => ['nullable', 'string', 'max:50'],
            'receipt_footer' => ['nullable', 'string', 'max:500'],
        ]);

        $tenant = Tenant::findOrFail($user->tenant_id);
        $currency = strtoupper($validated['currency']);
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
        if (array_key_exists('phone', $validated)) {
            $tenant->phone = $validated['phone'];
        }

        $theme = is_array($tenant->theme_settings) ? $tenant->theme_settings : [];
        foreach (['address', 'tax_number', 'commercial_register', 'receipt_footer'] as $profileKey) {
            if (array_key_exists($profileKey, $validated)) {
                $theme[$profileKey] = $validated[$profileKey];
            }
        }
        $tenant->theme_settings = $theme;
        $tenant->save();

        return response()->json([
            'status' => 'success',
            'message' => 'تم تحديث إعدادات المتجر بنجاح.',
            'data' => $this->payload($tenant),
        ]);
    }

    /**
     * @return array{
     *   currency: string,
     *   vat_rate: float,
     *   vat_mode: string,
     *   store_name: ?string,
     *   phone: ?string,
     *   address: ?string,
     *   tax_number: ?string,
     *   commercial_register: ?string,
     *   receipt_footer: ?string
     * }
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

        return [
            'currency' => $currency,
            'vat_rate' => $vatRate,
            'vat_mode' => $vatMode,
            'store_name' => $tenant?->name,
            'phone' => $tenant?->phone,
            'address' => $theme['address'] ?? null,
            'tax_number' => $theme['tax_number'] ?? null,
            'commercial_register' => $theme['commercial_register'] ?? null,
            'receipt_footer' => $theme['receipt_footer'] ?? null,
            'is_demo' => (bool) ($tenant?->is_demo ?? false),
            'subscription_expires_at' => $tenant?->subscription_expires_at?->toIso8601String(),
            'demo_expires_at' => $tenant?->demo_expires_at?->toIso8601String(),
        ];
    }
}
