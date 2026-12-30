<?php

declare(strict_types=1);

namespace App\Jobs;

use App\Services\WhatsApp\WhatsAppAutomationService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;

class SendUnifiedWhatsAppJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;

    /** @var array<int, int> */
    public array $backoff = [15, 45];

    public function __construct(
        public readonly int $tenantId,
        public readonly string $phone,
        public readonly ?string $recipientName,
        public readonly string $message,
        public readonly string $messageType,
        public readonly ?string $mediaUrl = null,
    ) {
        $this->afterCommit();
    }

    public function handle(WhatsAppAutomationService $whatsapp): void
    {
        app()->instance('current_tenant_id', $this->tenantId);

        $whatsapp->sendFormattedMessage(
            $this->tenantId,
            $this->phone,
            $this->recipientName,
            $this->message,
            $this->messageType,
            $this->mediaUrl,
        );
    }
}
