<?php

declare(strict_types=1);

namespace App\Services\Billing\Webhooks;

use Carbon\CarbonImmutable;

final readonly class NormalizedWebhookEvent
{
    /**
     * @param array<string, mixed> $payload
     */
    public function __construct(
        public string $gateway,
        public string $providerEventId,
        public string $eventType,
        public ?string $providerObjectId,
        public ?string $businessKey,
        public string $payloadSha256,
        public ?CarbonImmutable $providerCreatedAt,
        public ?CarbonImmutable $periodEndAt,
        public array $payload,
        public string $classification = 'processable',
    ) {}
}
