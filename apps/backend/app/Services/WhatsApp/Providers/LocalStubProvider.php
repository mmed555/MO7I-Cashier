<?php

declare(strict_types=1);

namespace App\Services\WhatsApp\Providers;

use App\Models\WhatsAppSession;
use App\Services\WhatsApp\Contracts\WhatsAppProvider;
use Carbon\Carbon;
use Illuminate\Support\Str;

/**
 * Local simulation for baileys / evolution / meta_cloud until those adapters ship.
 */
class LocalStubProvider implements WhatsAppProvider
{
    public function provision(WhatsAppSession $session): WhatsAppSession
    {
        return $session;
    }

    public function generateQr(WhatsAppSession $session): array
    {
        $qrData = '2@'.Str::random(32).','.Str::random(24).','.Str::random(16);

        $session->update([
            'status' => 'qr_ready',
            'qr_code' => $qrData,
            'last_active_at' => Carbon::now(),
        ]);

        return [
            'qr_code' => $qrData,
            'status' => 'qr_ready',
            'expires_in_seconds' => 60,
        ];
    }

    public function disconnect(WhatsAppSession $session): WhatsAppSession
    {
        $session->update([
            'status' => 'disconnected',
            'qr_code' => null,
            'battery_level' => null,
        ]);

        return $session->fresh();
    }

    public function destroyRemote(WhatsAppSession $session): void
    {
        // No remote resource for stub providers.
    }

    public function checkStatus(WhatsAppSession $session): array
    {
        return [
            'status' => $session->status,
            'remote_status' => $session->status,
        ];
    }

    public function sendText(
        WhatsAppSession $session,
        string $to,
        string $text,
        ?string $mediaUrl = null,
    ): array {
        return [
            'external_message_id' => 'WAM-'.strtoupper(Str::random(12)),
            'status' => 'sent',
        ];
    }
}
