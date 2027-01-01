<?php

declare(strict_types=1);

namespace App\Jobs;

use App\Models\PushSubscription;
use App\Services\WebPushService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Schema;

class SendWebPushNotificationJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;

    /** @var array<int, int> */
    public array $backoff = [10, 30];

    /**
     * @param  array<string, mixed>  $payload
     */
    public function __construct(
        public readonly ?int $tenantId,
        public readonly ?int $userId,
        public readonly array $payload,
    ) {
        $this->afterCommit();
    }

    public function handle(WebPushService $webPush): void
    {
        if (! $webPush->isConfigured() || ! Schema::hasTable('push_subscriptions')) {
            return;
        }

        $hadTenant = app()->bound('current_tenant_id');
        $previousTenant = $hadTenant ? app('current_tenant_id') : null;

        try {
            if ($this->tenantId !== null) {
                app()->instance('current_tenant_id', $this->tenantId);
                $subsQuery = PushSubscription::query()->active()->where('tenant_id', $this->tenantId);
            } else {
                app()->forgetInstance('current_tenant_id');
                $subsQuery = PushSubscription::withoutGlobalScopes()->active()->whereNull('tenant_id');
            }

            if ($this->userId !== null) {
                $subsQuery->where('user_id', $this->userId);
            }

            $subscriptions = $subsQuery->get();
            if ($subscriptions->isEmpty()) {
                return;
            }

            $webPush->sendToMany($subscriptions, $this->payload);
        } finally {
            if ($hadTenant) {
                app()->instance('current_tenant_id', $previousTenant);
            } else {
                app()->forgetInstance('current_tenant_id');
            }
        }
    }
}
