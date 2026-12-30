<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Models\WhatsAppMessageLog;
use App\Services\WhatsApp\WhatsAppAntiBanGuard;
use App\Services\WhatsApp\WhatsAppAutomationService;
use Carbon\Carbon;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Schema;

class FlushQueuedWhatsAppMessagesCommand extends Command
{
    protected $signature = 'whatsapp:flush-queued {--limit=50 : Maximum number of queued messages to attempt per run}';

    protected $description = 'Retry queued automated WhatsApp messages whose anti-ban rate-limit window has opened.';

    public function handle(WhatsAppAutomationService $automation, WhatsAppAntiBanGuard $antiBan): int
    {
        if (! Schema::hasTable('whatsapp_message_logs')) {
            return self::SUCCESS;
        }

        $limit = max(1, min(500, (int) $this->option('limit')));
        $staleCutoff = config('queue.default') === 'sync'
            ? Carbon::now()
            : Carbon::now()->subMinutes(5);

        $queuedLogs = WhatsAppMessageLog::withoutGlobalScopes()
            ->where('status', 'queued')
            ->whereNotNull('tenant_id')
            ->whereNull('campaign_id')
            ->where('updated_at', '<=', $staleCutoff)
            ->orderBy('created_at', 'asc')
            ->limit($limit)
            ->get();

        $sent = 0;
        $stillQueued = 0;
        $skipped = 0;
        $failed = 0;

        /** @var array<int, bool> $blockedTenants */
        $blockedTenants = [];

        foreach ($queuedLogs as $log) {
            $tenantId = (int) $log->tenant_id;

            if (isset($blockedTenants[$tenantId])) {
                $stillQueued++;
                continue;
            }

            $session = $antiBan->pickSessionForPurpose($tenantId, $log->message_type === 'otp' ? 'otp' : 'general');
            if ($session) {
                $rate = $antiBan->checkRateLimit($session, $tenantId, $log->message_type === 'otp');
                if (! $rate['allowed']) {
                    $blockedTenants[$tenantId] = true;
                    $stillQueued++;
                    continue;
                }
            }

            $result = $automation->dispatchAutomatedMessage(
                tenantId: $tenantId,
                rawPhone: (string) $log->recipient_phone,
                recipientName: $log->recipient_name,
                body: (string) $log->message_body,
                messageType: (string) ($log->message_type ?: 'custom'),
                mediaUrl: $log->media_url,
                logId: (int) $log->id,
                deferViaJob: false,
                rethrowProviderFailure: false,
                alreadyDecorated: true,
            );

            match ($result['outcome']) {
                'sent' => $sent++,
                'queued' => $stillQueued++,
                'failed' => $failed++,
                default => $skipped++,
            };
        }

        $this->info("WhatsApp queued flush complete: {$sent} sent, {$stillQueued} still queued, {$failed} failed, {$skipped} skipped.");

        return self::SUCCESS;
    }
}
