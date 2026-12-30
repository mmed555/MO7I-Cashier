<?php

declare(strict_types=1);

namespace App\Services\WhatsApp;

use App\Models\SubscriptionPlan;
use App\Models\Tenant;
use App\Models\TenantOverride;
use App\Models\WhatsAppMessageLog;
use App\Models\WhatsAppSession;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Facades\Schema;

/**
 * Enforces WhatsApp SaaS feature gating, tenant overrides, global kill switch,
 * monthly outbound message quotas, and max session limits.
 * Mirrors NovaPlanGate conventions.
 */
final class WhatsAppPlanGate
{
    public function __construct(
        private readonly WhatsAppConfigService $config,
    ) {}

    /**
     * @return array{
     *   global_enabled: bool,
     *   enabled: bool,
     *   disabled_reason: string|null,
     *   monthly_message_limit: int|null,
     *   monthly_messages_used: int,
     *   max_sessions: int|null,
     *   sessions_count: int
     * }
     */
    public function status(int $tenantId, bool $ignoreSuperAdminBypass = false): array
    {
        $globalEnabled = $this->config->isGlobalEnabled();
        $used = $this->monthlyOutboundMessageCount($tenantId);
        $sessionsCount = $this->sessionsCount($tenantId);

        if (! $ignoreSuperAdminBypass && $this->isDirectSuperAdmin()) {
            return [
                'global_enabled' => $globalEnabled,
                'enabled' => true,
                'disabled_reason' => null,
                'monthly_message_limit' => null,
                'monthly_messages_used' => $used,
                'max_sessions' => null,
                'sessions_count' => $sessionsCount,
            ];
        }

        if (! $globalEnabled) {
            return [
                'global_enabled' => false,
                'enabled' => false,
                'disabled_reason' => 'global_kill_switch',
                'monthly_message_limit' => $this->monthlyMessageLimit($tenantId),
                'monthly_messages_used' => $used,
                'max_sessions' => $this->maxSessionsLimit($tenantId),
                'sessions_count' => $sessionsCount,
            ];
        }

        $enabled = $this->isEnabledForTenant($tenantId);

        return [
            'global_enabled' => true,
            'enabled' => $enabled,
            'disabled_reason' => $enabled ? null : 'plan_or_override',
            'monthly_message_limit' => $this->monthlyMessageLimit($tenantId),
            'monthly_messages_used' => $used,
            'max_sessions' => $this->maxSessionsLimit($tenantId),
            'sessions_count' => $sessionsCount,
        ];
    }

    public function assertEnabled(int $tenantId): void
    {
        if ($this->isDirectSuperAdmin()) {
            return;
        }

        if (! $this->config->isGlobalEnabled()) {
            throw new HttpResponseException(response()->json([
                'success' => false,
                'message' => 'خدمة الواتساب متوقفة مؤقتاً على مستوى المنصة من قبل الإدارة.',
                'code' => 'WHATSAPP_DISABLED_GLOBALLY',
            ], 503));
        }

        if (! $this->isEnabledForTenant($tenantId)) {
            throw new HttpResponseException(response()->json([
                'success' => false,
                'message' => 'ميزة الواتساب غير مفعّلة في باقة اشتراكك الحالية أو تم إيقافها إدارياً. يرجى الترقية أو التواصل مع الدعم.',
                'code' => 'WHATSAPP_PLAN_DISABLED',
            ], 403));
        }
    }

    public function assertCanCreateSession(int $tenantId): void
    {
        $this->assertEnabled($tenantId);

        if ($this->isDirectSuperAdmin()) {
            return;
        }

        $limit = $this->maxSessionsLimit($tenantId);
        if ($limit === null) {
            return;
        }

        $current = $this->sessionsCount($tenantId);
        if ($current >= $limit) {
            throw new HttpResponseException(response()->json([
                'success' => false,
                'message' => "وصلت للحد الأقصى لعدد جلسات الواتساب ({$limit}) في باقتك الحالية.",
                'code' => 'WHATSAPP_SESSION_LIMIT_REACHED',
                'limit' => $limit,
                'used' => $current,
            ], 429));
        }
    }

    public function assertCanSendMessage(int $tenantId, int $count = 1): void
    {
        $this->assertEnabled($tenantId);

        if ($this->isDirectSuperAdmin()) {
            return;
        }

        $limit = $this->monthlyMessageLimit($tenantId);
        if ($limit === null) {
            return;
        }

        $used = $this->monthlyOutboundMessageCount($tenantId);
        if (($used + max(1, $count)) > $limit) {
            throw new HttpResponseException(response()->json([
                'success' => false,
                'message' => "تم استنفاد حصة رسائل الواتساب الشهرية ({$limit} رسالة). يرجى الترقية أو طلب زيادة الحصة.",
                'code' => 'WHATSAPP_QUOTA_EXCEEDED',
                'limit' => $limit,
                'used' => $used,
            ], 429));
        }
    }

    /**
     * Non-throwing check for background jobs (campaigns).
     */
    public function canSendInBackground(?int $tenantId): bool
    {
        if (! $this->config->isGlobalEnabled()) {
            return false;
        }

        if (! $tenantId) {
            return true; // Central platform session
        }

        if (! $this->isEnabledForTenant($tenantId)) {
            return false;
        }

        $limit = $this->monthlyMessageLimit($tenantId);
        if ($limit === null) {
            return true;
        }

        return $this->monthlyOutboundMessageCount($tenantId) < $limit;
    }

    public function isEnabledForTenant(int $tenantId): bool
    {
        // Support both `whatsapp_enabled` (SuperAdmin tenants UI) and `whatsapp` override keys.
        $override = $this->latestActiveOverride($tenantId, ['whatsapp_enabled', 'whatsapp']);
        if ($override) {
            $raw = strtolower(trim((string) $override->getRawOriginal('value')));

            return in_array($raw, ['1', 'true', 'yes', 'on', 'enabled'], true);
        }

        $plan = $this->resolvePlan($tenantId);
        if (! $plan || ! is_array($plan->features_json)) {
            return false;
        }

        return (bool) ($plan->features_json['whatsapp'] ?? false);
    }

    public function monthlyMessageLimit(int $tenantId): ?int
    {
        $override = $this->latestActiveOverride($tenantId, ['whatsapp_monthly_messages']);
        if ($override) {
            return $this->parseLimitValue($override->getRawOriginal('value'));
        }

        $plan = $this->resolvePlan($tenantId);
        if (! $plan || ! is_array($plan->features_json)) {
            return null;
        }

        if (! array_key_exists('whatsapp_monthly_messages', $plan->features_json)) {
            return null;
        }

        return $this->parseLimitValue($plan->features_json['whatsapp_monthly_messages']);
    }

    public function maxSessionsLimit(int $tenantId): ?int
    {
        $override = $this->latestActiveOverride($tenantId, ['whatsapp_max_sessions']);
        if ($override) {
            return $this->parseLimitValue($override->getRawOriginal('value'));
        }

        $plan = $this->resolvePlan($tenantId);
        if (! $plan || ! is_array($plan->features_json)) {
            return null;
        }

        if (! array_key_exists('whatsapp_max_sessions', $plan->features_json)) {
            return null;
        }

        return $this->parseLimitValue($plan->features_json['whatsapp_max_sessions']);
    }

    public function monthlyOutboundMessageCount(int $tenantId): int
    {
        if (! Schema::hasTable('whatsapp_message_logs')) {
            return 0;
        }

        return WhatsAppMessageLog::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->whereIn('status', WhatsAppAntiBanGuard::SENT_STATUSES)
            ->where('created_at', '>=', now()->startOfMonth())
            ->count();
    }

    public function sessionsCount(int $tenantId): int
    {
        if (! Schema::hasTable('whatsapp_sessions')) {
            return 0;
        }

        return WhatsAppSession::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->count();
    }

    private function parseLimitValue(mixed $value): ?int
    {
        if ($value === null) {
            return null;
        }

        $raw = strtolower(trim((string) $value));
        if ($raw === '' || $raw === 'unlimited' || $raw === 'null' || $raw === '-1') {
            return null;
        }

        if (is_numeric($raw)) {
            return max(0, (int) $raw);
        }

        return null;
    }

    /**
     * @param  array<int, string>  $keys
     */
    private function latestActiveOverride(int $tenantId, array $keys): ?TenantOverride
    {
        if (! Schema::hasTable('tenant_overrides')) {
            return null;
        }

        return TenantOverride::withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->whereIn('key', $keys)
            ->where(function ($query): void {
                $query->whereNull('expires_at')
                    ->orWhere('expires_at', '>', now());
            })
            ->latest('id')
            ->first();
    }

    private function resolvePlan(int $tenantId): ?SubscriptionPlan
    {
        $tenant = Tenant::with('plan')->find($tenantId);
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

    private function isDirectSuperAdmin(): bool
    {
        $user = auth()->user();
        $request = request();

        return $user !== null
            && $user->user_type === 'super_admin'
            && (bool) $user->is_active
            && ! $request?->attributes?->get('impersonation_session');
    }
}
