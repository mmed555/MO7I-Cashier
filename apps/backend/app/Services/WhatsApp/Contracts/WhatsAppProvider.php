<?php

declare(strict_types=1);

namespace App\Services\WhatsApp\Contracts;

use App\Models\WhatsAppSession;

interface WhatsAppProvider
{
    /**
     * Provision the remote session (if the provider needs one) and persist
     * external identifiers / encrypted credentials on the local model.
     */
    public function provision(WhatsAppSession $session): WhatsAppSession;

    /**
     * Start linking and return a QR payload string for the merchant to scan.
     *
     * @return array{qr_code: string, status: string, expires_in_seconds: int}
     */
    public function generateQr(WhatsAppSession $session): array;

    public function disconnect(WhatsAppSession $session): WhatsAppSession;

    public function destroyRemote(WhatsAppSession $session): void;

    /**
     * Check and sync the remote session status.
     *
     * @return array{status: string, remote_status: ?string}
     */
    public function checkStatus(WhatsAppSession $session): array;

    /**
     * Send a text (optionally with a document/image URL) through the provider.
     *
     * @return array{external_message_id: string, status: string}
     */
    public function sendText(
        WhatsAppSession $session,
        string $to,
        string $text,
        ?string $mediaUrl = null,
    ): array;
}
