<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Services\WebPushService;
use Illuminate\Console\Command;

class GenerateVapidKeysCommand extends Command
{
    protected $signature = 'notifications:generate-vapid';

    protected $description = 'Generate VAPID P-256 keys for Web Push device notifications';

    public function handle(): int
    {
        $keys = WebPushService::generateVapidKeys();

        $this->info('Generated VAPID keys. Add these to apps/backend/.env:');
        $this->newLine();
        $this->line('VAPID_PUBLIC_KEY=' . $keys['public_key']);
        $this->line('VAPID_PRIVATE_KEY=' . $keys['private_key']);
        $this->line('VAPID_SUBJECT=mailto:support@muqtaren.com');
        $this->newLine();

        return self::SUCCESS;
    }
}
