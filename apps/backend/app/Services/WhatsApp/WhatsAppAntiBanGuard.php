<?php

declare(strict_types=1);

namespace App\Services\WhatsApp;

use App\Models\Tenant;
use App\Models\WhatsAppMessageLog;
use App\Models\WhatsAppSession;
use Carbon\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Schema;

/**
 * Anti-ban guardrails inspired by real-world WhatsApp deliverability practices:
 * - Hourly & daily caps per unofficial session (with 7-day warmup ramp)
 * - Randomized inter-message delays for campaigns (exempting OTP & Meta Cloud API)
 * - Role-based session selection & load-balancing across connected sessions
 * - Per-phone OTP cooldown guard
 */
class WhatsAppAntiBanGuard
{
    public const VALID_ROLES = ['general', 'otp', 'marketing'];

    /**
     * Evaluate whether a session may send right now without exceeding anti-ban caps.
     * Official Meta Cloud API sessions and OTP messages are exempt from hard blocking.
     *
     * @return array{
     *   allowed: bool,
     *   reason: ?string,
     *   sent_last_hour: int,
     *   sent_today: int,
     *   hourly_limit: int,
     *   daily_limit: int,
     *   is_warmup: bool,
     *   warmup_day: int,
     *   is_official: bool
     * }
     */
    public function checkRateLimit(WhatsAppSession $session, ?int $tenantId, bool $isOtp = false): array
    {
        $settings = $this->settings($tenantId);
        $isOfficial = $session->provider === 'meta_cloud';
        $usage = $this->sessionUsage($session->id);

        $baseHourly = max(5, (int) ($settings['hourly_limit_per_session'] ?? 40));
        $baseDaily = max(10, (int) ($settings['daily_limit_per_session'] ?? 250));

        $warmupDay = $this->warmupDay($session);
        $isWarmup = ! $isOfficial && ! empty($settings['warmup_enabled']) && $warmupDay < 7;

        $multiplier = $isWarmup ? $this->warmupMultiplier($warmupDay) : 1.0;
        $effectiveHourly = $isOfficial ? 0 : max(5, (int) round($baseHourly * $multiplier));
        $effectiveDaily = $isOfficial ? 0 : max(10, (int) round($baseDaily * $multiplier));

        $allowed = true;
        $reason = null;

        if (! $isOfficial && ! $isOtp && ! empty($settings['anti_ban_enabled'])) {
            if ($usage['sent_today'] >= $effectiveDaily) {
                $allowed = false;
                $reason = $isWarmup
                    ? "تم بلوغ الحد اليومي المؤقت لفترة تسخين الرقم الجديد (اليوم {$warmupDay}: {$effectiveDaily} رسالة)."
                    : "تم بلوغ الحد اليومي لحماية الرقم ({$effectiveDaily} رسالة). حاول غداً أو اربط رقماً إضافياً.";
            } elseif ($usage['sent_last_hour'] >= $effectiveHourly) {
                $allowed = false;
                $reason = "تم بلوغ الحد الساعي لحماية الرقم ({$effectiveHourly} رسالة/ساعة). انتظر قليلاً قبل المتابعة.";
            }
        }

        return [
            'allowed' => $allowed,
            'reason' => $reason,
            'sent_last_hour' => $usage['sent_last_hour'],
            'sent_today' => $usage['sent_today'],
            'hourly_limit' => $effectiveHourly,
            'daily_limit' => $effectiveDaily,
            'is_warmup' => $isWarmup,
            'warmup_day' => $warmupDay,
            'is_official' => $isOfficial,
        ];
    }

    /**
     * Randomized pacing delay between messages (seconds).
     * Returns 0 for OTPs or official Meta Cloud API sessions.
     */
    public function recommendedDelaySeconds(WhatsAppSession $session, ?int $tenantId, bool $isOtp = false): int
    {
        if ($isOtp || $session->provider === 'meta_cloud') {
            return 0;
        }

        $settings = $this->settings($tenantId);
        if (empty($settings['anti_ban_enabled'])) {
            return 0;
        }

        $min = max(0, (int) ($settings['min_delay_seconds'] ?? 5));
        $max = max($min, (int) ($settings['max_delay_seconds'] ?? 15));

        return $max > $min ? random_int($min, $max) : $min;
    }

    /**
     * Pick the best connected session for a purpose ('general', 'otp', 'marketing')
     * with role priority and load-balancing by lowest daily send count.
     */
    public function pickSessionForPurpose(
        ?int $tenantId,
        string $purpose = 'general',
        ?int $preferredSessionId = null,
    ): ?WhatsAppSession {
        $baseQuery = WhatsAppSession::withoutGlobalScopes()->where('status', 'connected');

        if ($preferredSessionId !== null) {
            $explicit = (clone $baseQuery)
                ->when($tenantId !== null, fn ($q) => $q->where('tenant_id', $tenantId))
                ->find($preferredSessionId);
            if ($explicit) {
                return $explicit;
            }
        }

        $candidates = (clone $baseQuery)
            ->when(
                $tenantId !== null,
                fn ($q) => $q->where('tenant_id', $tenantId),
                fn ($q) => $q->whereNull('tenant_id'),
            )
            ->get();

        // For OTP, fall back to central platform session if tenant has no connected session.
        if ($candidates->isEmpty() && $purpose === 'otp' && $tenantId !== null) {
            $candidates = (clone $baseQuery)->whereNull('tenant_id')->get();
        }

        if ($candidates->isEmpty()) {
            return null;
        }

        if ($candidates->count() === 1) {
            return $candidates->first();
        }

        $usageById = [];
        foreach ($candidates as $s) {
            $usageById[$s->id] = $this->sessionUsage($s->id)['sent_today'];
        }

        $sorted = $candidates->sortBy(function (WhatsAppSession $s) use ($purpose, $usageById): array {
            $role = self::roleOf($s);
            $roleScore = match ($purpose) {
                'otp' => ($s->provider === 'meta_cloud' ? 0 : 1) * 10 + ($role === 'otp' ? 0 : ($role === 'general' ? 1 : 2)),
                'marketing' => $role === 'marketing' ? 0 : ($role === 'general' ? 1 : 2),
                default => $role === 'general' ? 0 : ($s->is_default ? 1 : 2),
            };

            return [$roleScore, $usageById[$s->id] ?? 0, -((int) $s->is_default)];
        });

        return $sorted->first();
    }

    /**
     * Enforce a cooldown window (e.g. 60 seconds for OTP per recipient).
     * Returns true if allowed (lock acquired), false if still cooling down.
     */
    public function acquireCooldown(string $key, int $seconds): bool
    {
        if ($seconds <= 0) {
            return true;
        }

        return Cache::add("wa_cooldown:{$key}", 1, now()->addSeconds($seconds));
    }

    public static function roleOf(WhatsAppSession $session): string
    {
        $meta = is_array($session->provider_meta) ? $session->provider_meta : [];
        $role = strtolower(trim((string) ($meta['role'] ?? 'general')));

        return in_array($role, self::VALID_ROLES, true) ? $role : 'general';
    }

    /**
     * @return array{sent_last_hour: int, sent_today: int}
     */
    private function sessionUsage(int $sessionId): array
    {
        if (! Schema::hasTable('whatsapp_message_logs')) {
            return ['sent_last_hour' => 0, 'sent_today' => 0];
        }

        $now = Carbon::now();
        $todayCount = WhatsAppMessageLog::withoutGlobalScopes()
            ->where('session_id', $sessionId)
            ->where('status', '!=', 'failed')
            ->where('created_at', '>=', $now->copy()->startOfDay())
            ->count();

        $hourCount = WhatsAppMessageLog::withoutGlobalScopes()
            ->where('session_id', $sessionId)
            ->where('status', '!=', 'failed')
            ->where('created_at', '>=', $now->copy()->subHour())
            ->count();

        return [
            'sent_last_hour' => $hourCount,
            'sent_today' => $todayCount,
        ];
    }

    private function warmupDay(WhatsAppSession $session): int
    {
        $created = $session->created_at ? Carbon::parse($session->created_at) : Carbon::now();

        return max(1, (int) $created->diffInDays(Carbon::now()) + 1);
    }

    private function warmupMultiplier(int $day): float
    {
        return match (true) {
            $day <= 1 => 0.30,
            $day === 2 => 0.45,
            $day === 3 => 0.60,
            $day === 4 => 0.75,
            $day <= 6 => 0.90,
            default => 1.0,
        };
    }

    /**
     * @return array<string, mixed>
     */
    private function settings(?int $tenantId): array
    {
        $defaults = WhatsAppAutomationService::DEFAULT_TENANT_SETTINGS;
        if (! $tenantId) {
            return $defaults;
        }

        $tenant = Tenant::find($tenantId);
        $saved = $tenant && is_array($tenant->whatsapp_settings ?? null) ? $tenant->whatsapp_settings : [];

        return array_merge($defaults, $saved);
    }
}
