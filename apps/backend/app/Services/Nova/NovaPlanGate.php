<?php

declare(strict_types=1);

namespace App\Services\Nova;

use App\Models\NovaAiLog;
use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\TenantOverride;
use App\Services\QuotaGuardService;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

final class NovaPlanGate
{
    private const int RESERVATION_TTL_SECONDS = 120;
    private const int LOCK_TTL_SECONDS = 10;
    private const int LOCK_WAIT_SECONDS = 5;
    private const string REQUEST_SLOTS_ATTRIBUTE = '_nova_quota_reserved_slots';

    public function __construct(
        private readonly QuotaGuardService $quotaGuard,
    ) {}

    /**
     * @return array{enabled: bool, monthlyRequestLimit: int|null}
     */
    public function status(int $tenantId): array
    {
        if ($this->isDirectSuperAdmin()) {
            return [
                'enabled' => true,
                'monthlyRequestLimit' => null,
            ];
        }

        return [
            'enabled' => $this->isAiEnabled($tenantId),
            'monthlyRequestLimit' => $this->monthlyRequestLimit($tenantId),
        ];
    }

    public function assertChatAllowed(int $tenantId): void
    {
        if ($this->isDirectSuperAdmin()) {
            return;
        }

        if (! $this->isAiEnabled($tenantId)) {
            throw new HttpResponseException(response()->json([
                'success' => false,
                'message' => 'ميزة نوفا الذكية غير متاحة في باقة اشتراكك الحالية. يرجى الترقية لتفعيل المساعد.',
                'code' => 'NOVA_PLAN_DISABLED',
            ], 403));
        }

        $limit = $this->monthlyRequestLimit($tenantId);
        if ($limit === null) {
            return;
        }

        // If this request already atomically reserved a slot, avoid double-counting it
        if ($this->requestHoldsSlot($tenantId)) {
            return;
        }

        $lockKey = $this->quotaLockKey($tenantId);
        Cache::lock($lockKey, self::LOCK_TTL_SECONDS)->block(self::LOCK_WAIT_SECONDS, function () use ($tenantId, $limit): void {
            $used = $this->monthlyChatRequestCount($tenantId) + $this->activeInFlightCount($tenantId);
            if ($used >= $limit) {
                $this->throwQuotaExceeded($limit, $used);
            }
        });
    }

    /**
     * Atomically check and reserve a single Nova chat quota slot for the duration of an LLM call.
     * Call releaseChatSlot($tenantId, $token) inside a finally block once the log row is persisted or the call fails.
     */
    public function acquireChatSlot(int $tenantId): string
    {
        if ($this->isDirectSuperAdmin()) {
            return '';
        }

        if (! $this->isAiEnabled($tenantId)) {
            throw new HttpResponseException(response()->json([
                'success' => false,
                'message' => 'ميزة نوفا الذكية غير متاحة في باقة اشتراكك الحالية. يرجى الترقية لتفعيل المساعد.',
                'code' => 'NOVA_PLAN_DISABLED',
            ], 403));
        }

        $limit = $this->monthlyRequestLimit($tenantId);
        if ($limit === null) {
            return '';
        }

        $token = (string) Str::uuid();
        $lockKey = $this->quotaLockKey($tenantId);
        $slotsKey = $this->inFlightSlotsKey($tenantId);

        Cache::lock($lockKey, self::LOCK_TTL_SECONDS)->block(self::LOCK_WAIT_SECONDS, function () use ($tenantId, $limit, $token, $slotsKey): void {
            $slots = $this->pruneExpiredSlots($slotsKey);
            $used = $this->monthlyChatRequestCount($tenantId) + count($slots);

            if ($used >= $limit) {
                $this->throwQuotaExceeded($limit, $used);
            }

            $slots[$token] = now()->timestamp + self::RESERVATION_TTL_SECONDS;
            Cache::put($slotsKey, $slots, self::RESERVATION_TTL_SECONDS + 30);
        });

        $this->markRequestSlot($tenantId, $token);

        return $token;
    }

    public function releaseChatSlot(int $tenantId, string $slotToken): void
    {
        if ($slotToken === '') {
            return;
        }

        $lockKey = $this->quotaLockKey($tenantId);
        $slotsKey = $this->inFlightSlotsKey($tenantId);

        try {
            Cache::lock($lockKey, self::LOCK_TTL_SECONDS)->block(self::LOCK_WAIT_SECONDS, function () use ($slotToken, $slotsKey): void {
                $slots = $this->pruneExpiredSlots($slotsKey);
                unset($slots[$slotToken]);
                if ($slots === []) {
                    Cache::forget($slotsKey);
                } else {
                    Cache::put($slotsKey, $slots, self::RESERVATION_TTL_SECONDS + 30);
                }
            });
        } catch (\Throwable $e) {
            report($e);
        } finally {
            $this->clearRequestSlot($tenantId, $slotToken);
        }
    }

    private function throwQuotaExceeded(int $limit, int $used): never
    {
        throw new HttpResponseException(response()->json([
            'success' => false,
            'message' => 'تم استنفاد حد طلبات نوفا الشهري لهذا المتجر. يرجى الانتظار حتى الدورة القادمة أو ترقية الباقة.',
            'code' => 'NOVA_QUOTA_EXCEEDED',
            'limit' => $limit,
            'used' => $used,
        ], 429));
    }

    private function quotaLockKey(int $tenantId): string
    {
        return 'nova_quota_lock:' . $tenantId . ':' . now()->format('Ym');
    }

    private function inFlightSlotsKey(int $tenantId): string
    {
        return 'nova_quota_inflight:' . $tenantId . ':' . now()->format('Ym');
    }

    /**
     * @return array<string, int>
     */
    private function pruneExpiredSlots(string $slotsKey): array
    {
        $raw = Cache::get($slotsKey, []);
        if (! is_array($raw)) {
            return [];
        }

        $now = now()->timestamp;
        $active = [];
        foreach ($raw as $key => $expiresAt) {
            if (is_string($key) && is_numeric($expiresAt) && (int) $expiresAt > $now) {
                $active[$key] = (int) $expiresAt;
            }
        }

        return $active;
    }

    private function activeInFlightCount(int $tenantId): int
    {
        return count($this->pruneExpiredSlots($this->inFlightSlotsKey($tenantId)));
    }

    private function requestHoldsSlot(int $tenantId): bool
    {
        $request = app()->bound('request') ? request() : null;
        if (! $request) {
            return false;
        }

        $held = $request->attributes->get(self::REQUEST_SLOTS_ATTRIBUTE, []);

        return is_array($held) && ! empty($held[$tenantId]);
    }

    private function markRequestSlot(int $tenantId, string $token): void
    {
        $request = app()->bound('request') ? request() : null;
        if (! $request) {
            return;
        }

        $held = $request->attributes->get(self::REQUEST_SLOTS_ATTRIBUTE, []);
        if (! is_array($held)) {
            $held = [];
        }
        $held[$tenantId] = $token;
        $request->attributes->set(self::REQUEST_SLOTS_ATTRIBUTE, $held);
    }

    private function clearRequestSlot(int $tenantId, string $token): void
    {
        $request = app()->bound('request') ? request() : null;
        if (! $request) {
            return;
        }

        $held = $request->attributes->get(self::REQUEST_SLOTS_ATTRIBUTE, []);
        if (is_array($held) && ($held[$tenantId] ?? null) === $token) {
            unset($held[$tenantId]);
            $request->attributes->set(self::REQUEST_SLOTS_ATTRIBUTE, $held);
        }
    }

    private function isDirectSuperAdmin(): bool
    {
        $user = auth()->user();
        $request = request();

        return $user !== null
            && $user->user_type === 'super_admin'
            && (bool) $user->is_active
            && ! $request?->attributes?->get('impersonation_session');
    }

    private function isAiEnabled(int $tenantId): bool
    {
        return $this->quotaGuard->hasFeature($tenantId, 'ai');
    }

    private function monthlyRequestLimit(int $tenantId): ?int
    {
        $override = TenantOverride::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('key', 'nova_monthly_requests')
            ->where(function ($query): void {
                $query->whereNull('expires_at')
                    ->orWhere('expires_at', '>', now());
            })
            ->latest('id')
            ->first();

        if ($override) {
            $raw = strtolower(trim((string) $override->getRawOriginal('value')));
            if ($raw === '' || $raw === 'unlimited' || $raw === 'null' || $raw === '-1') {
                return null;
            }
            if (is_numeric($raw)) {
                return max(0, (int) $raw);
            }
        }

        $tenant = Tenant::with('plan')->find($tenantId);
        $plan = $this->resolvePlan($tenant);
        if (! $plan || ! is_array($plan->features_json)) {
            return null;
        }

        $limit = $plan->features_json['nova_monthly_requests'] ?? null;

        return $limit === null ? null : max(0, (int) $limit);
    }

    private function monthlyChatRequestCount(int $tenantId): int
    {
        return NovaAiLog::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->where('created_at', '>=', now()->startOfMonth())
            ->where('query_type', '!=', 'voice_command')
            ->count();
    }

    private function resolvePlan(?Tenant $tenant): ?SubscriptionPlan
    {
        if (! $tenant) {
            return null;
        }

        if ($tenant->plan instanceof SubscriptionPlan) {
            return $tenant->plan;
        }

        if ($tenant->plan_id) {
            return SubscriptionPlan::find($tenant->plan_id);
        }

        return null;
    }
}