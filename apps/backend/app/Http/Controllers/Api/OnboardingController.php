<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\Tenant;
use App\Models\User;
use App\Models\UserOnboardingState;
use App\Models\Warehouse;
use App\Support\VatCalculator;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class OnboardingController extends Controller
{
    private const ALLOWED_CURRENCIES = ['SAR', 'EGP', 'USD', 'AED', 'KWD', 'BHD', 'OMR', 'QAR'];
    private const ALLOWED_VAT_MODES = ['inclusive', 'exclusive'];
    private const ALLOWED_BUSINESS_TYPES = ['supermarket', 'restaurant', 'electronics', 'clothing', 'pharmacy', 'general'];

    public function status(Request $request): JsonResponse
    {
        $tenant = $this->resolveTenant($request);
        if (! $tenant) {
            return response()->json([
                'message' => 'سياق المتجر غير متوفر.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        /** @var User $user */
        $user = $request->user();
        $state = $this->findOnboardingState($user);

        return response()->json($this->buildStatusPayload($tenant, $user, $state));
    }

    public function update(Request $request): JsonResponse
    {
        $tenant = $this->resolveTenant($request);
        if (! $tenant) {
            return response()->json([
                'message' => 'سياق المتجر غير متوفر.',
                'code' => 'TENANT_REQUIRED',
            ], 403);
        }

        $messages = [
            'store_name.min' => 'اسم المتجر يجب أن يكون حرفين على الأقل.',
            'subdomain.unique' => 'هذا النطاق الفرعي مستخدم من متجر آخر.',
            'subdomain.regex' => 'النطاق الفرعي يجب أن يحتوي على حروف إنجليزية صغيرة وأرقام وشرطة فقط.',
            'slug.unique' => 'هذا المعرف مستخدم من متجر آخر.',
            'currency.in' => 'العملة المختارة غير مدعومة.',
            'vat_mode.in' => 'وضع الضريبة غير صالح.',
            'warehouse_name.min' => 'اسم المخزن يجب أن يكون حرفين على الأقل.',
        ];

        try {
            $validated = $request->validate([
                'store_name' => ['sometimes', 'string', 'min:2', 'max:255'],
                'name' => ['sometimes', 'string', 'min:2', 'max:255'],
                'business_type' => ['nullable', 'string', 'max:64', Rule::in(self::ALLOWED_BUSINESS_TYPES)],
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
                'warehouse_name' => ['sometimes', 'nullable', 'string', 'min:2', 'max:120'],
                'current_step' => ['sometimes', 'integer', 'min:0', 'max:5'],
                'draft_payload' => ['sometimes', 'nullable', 'array'],
                'defer' => ['sometimes', 'boolean'],
                'resume' => ['sometimes', 'boolean'],
                'complete' => ['sometimes', 'boolean'],
            ], $messages);
        } catch (ValidationException $e) {
            return response()->json([
                'status' => 'error',
                'message' => 'يرجى تصحيح البيانات المدخلة.',
                'errors' => $e->errors(),
            ], 422);
        }

        /** @var User $user */
        $user = $request->user();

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
            if (! array_key_exists('vat_rate', $validated)) {
                $tenant->vat_rate = $tenant->vat_rate ?? $defaults['vat_rate'];
            }
            if (! array_key_exists('vat_mode', $validated)) {
                $tenant->vat_mode = $tenant->vat_mode ?: $defaults['vat_mode'];
            }
        }

        if (array_key_exists('vat_rate', $validated) && $validated['vat_rate'] !== null) {
            $tenant->vat_rate = round((float) $validated['vat_rate'], 2);
        }

        if (! empty($validated['vat_mode'])) {
            $tenant->vat_mode = strtolower((string) $validated['vat_mode']);
        }

        if (! empty($validated['complete'])) {
            $tenant->onboarding_completed_at = Carbon::now();
        }

        $tenant->save();

        if (! empty($validated['warehouse_name'])) {
            $this->upsertPrimaryWarehouse($tenant, $user, trim((string) $validated['warehouse_name']));
        }

        $state = $this->updateOnboardingState($user, $tenant, $validated);

        $message = match (true) {
            ! empty($validated['complete']) => 'تم إكمال إعداد المتجر بنجاح.',
            ! empty($validated['defer']) => 'تم حفظ تقدمك ويمكنك استكمال الإعداد في أي وقت من لوحة التحكم.',
            default => 'تم حفظ خطوة الإعداد.',
        };

        return response()->json(array_merge(
            [
                'status' => 'success',
                'message' => $message,
            ],
            $this->buildStatusPayload($tenant, $user, $state)
        ));
    }

    private function resolveTenant(Request $request): ?Tenant
    {
        $user = $request->user();
        if (! $user?->tenant_id) {
            return null;
        }

        return Tenant::find($user->tenant_id);
    }

    private function findOnboardingState(User $user): ?UserOnboardingState
    {
        if (! Schema::hasTable('user_onboarding_states')) {
            return null;
        }

        return UserOnboardingState::query()
            ->where('user_id', $user->id)
            ->first();
    }

    /**
     * @param array<string, mixed> $validated
     */
    private function updateOnboardingState(User $user, Tenant $tenant, array $validated): ?UserOnboardingState
    {
        if (! Schema::hasTable('user_onboarding_states')) {
            return null;
        }

        $now = Carbon::now();
        $state = UserOnboardingState::query()->firstOrNew(['user_id' => $user->id]);
        $state->tenant_id = $tenant->id;

        if (! $state->started_at) {
            $state->started_at = $now;
        }

        if (array_key_exists('current_step', $validated)) {
            $state->current_step = (int) $validated['current_step'];
        }

        if (array_key_exists('draft_payload', $validated)) {
            $existing = is_array($state->draft_payload) ? $state->draft_payload : [];
            $incoming = is_array($validated['draft_payload']) ? $validated['draft_payload'] : [];
            $state->draft_payload = array_merge($existing, $incoming);
        }

        if (! empty($validated['complete']) || $tenant->onboarding_completed_at !== null) {
            $state->status = UserOnboardingState::STATUS_COMPLETED;
            $state->current_step = 5;
            $state->completed_at = $state->completed_at ?? $now;
            $state->deferred_at = null;
        } elseif (! empty($validated['defer'])) {
            $state->status = UserOnboardingState::STATUS_DEFERRED;
            $state->deferred_at = $now;
        } elseif (! empty($validated['resume'])) {
            $state->status = UserOnboardingState::STATUS_IN_PROGRESS;
            $state->deferred_at = null;
        } elseif ($state->status !== UserOnboardingState::STATUS_DEFERRED || array_key_exists('current_step', $validated)) {
            $state->status = UserOnboardingState::STATUS_IN_PROGRESS;
            $state->deferred_at = null;
        }

        $state->save();

        return $state->fresh();
    }

    private function findPrimaryWarehouse(Tenant $tenant): ?Warehouse
    {
        if (! Schema::hasTable('warehouses')) {
            return null;
        }

        return Warehouse::query()
            ->where('tenant_id', $tenant->id)
            ->orderByRaw("CASE WHEN code LIKE 'WH-MAIN-%' THEN 0 ELSE 1 END")
            ->orderBy('id')
            ->first();
    }

    private function upsertPrimaryWarehouse(Tenant $tenant, User $user, string $name): ?Warehouse
    {
        if (! Schema::hasTable('warehouses')) {
            return null;
        }

        $warehouse = $this->findPrimaryWarehouse($tenant);
        if ($warehouse) {
            $warehouse->name = $name;
            $warehouse->save();

            return $warehouse->fresh();
        }

        return Warehouse::create([
            'tenant_id' => $tenant->id,
            'code' => 'WH-MAIN-' . $tenant->id,
            'name' => $name,
            'keeper_id' => $user->id,
            'status' => 'active',
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function buildStatusPayload(Tenant $tenant, User $user, ?UserOnboardingState $state): array
    {
        $currency = strtoupper((string) ($tenant->currency ?: 'SAR'));
        $defaults = VatCalculator::defaultsForCurrency($currency);
        $vatRate = $tenant->vat_rate !== null ? (float) $tenant->vat_rate : $defaults['vat_rate'];
        $vatMode = in_array($tenant->vat_mode, self::ALLOWED_VAT_MODES, true)
            ? (string) $tenant->vat_mode
            : $defaults['vat_mode'];

        $completed = $tenant->onboarding_completed_at !== null;
        $currentStep = $completed ? 5 : (int) ($state?->current_step ?? 0);
        $completionPercent = $completed
            ? 100
            : min(95, (int) round((max(0, min(4, $currentStep)) / 4) * 100));

        $warehouse = $this->findPrimaryWarehouse($tenant);
        $productsCount = Schema::hasTable('products')
            ? Product::query()->where('tenant_id', $tenant->id)->count()
            : 0;

        return [
            'completed' => $completed,
            'store_name' => $tenant->name,
            'owner_name' => $user->name,
            'subdomain' => $tenant->subdomain,
            'slug' => $tenant->slug,
            'business_type' => $tenant->business_type,
            'currency' => $currency,
            'vat_rate' => $vatRate,
            'vat_mode' => $vatMode,
            'subscription_status' => $tenant->subscription_status,
            'subscription_expires_at' => $tenant->subscription_expires_at?->toIso8601String(),
            'is_demo' => (bool) $tenant->is_demo,
            'onboarding_completed_at' => $tenant->onboarding_completed_at?->toIso8601String(),
            'warehouse' => $warehouse ? [
                'id' => $warehouse->id,
                'code' => $warehouse->code,
                'name' => $warehouse->name,
                'status' => $warehouse->status,
            ] : null,
            'products_count' => $productsCount,
            'state' => [
                'status' => $completed
                    ? UserOnboardingState::STATUS_COMPLETED
                    : ($state?->status ?? UserOnboardingState::STATUS_NOT_STARTED),
                'current_step' => $currentStep,
                'deferred' => ! $completed && $state?->status === UserOnboardingState::STATUS_DEFERRED,
                'deferred_at' => $state?->deferred_at?->toIso8601String(),
                'completion_percent' => $completionPercent,
                'draft_payload' => $state?->draft_payload ?? [],
                'welcome_tour_seen' => $state?->welcome_tour_seen_at !== null,
            ],
        ];
    }
}