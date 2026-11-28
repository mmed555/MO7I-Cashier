<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Http\Controllers\Api\SuperAdmin\ErrorLogController;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

class ErrorLogRedactionTest extends TestCase
{
    #[Test]
    public function redact_secrets_replaces_sensitive_filesystem_paths(): void
    {
        $sample = implode("\n", [
            'Failed in /var/www/MO7I-Cashier/apps/backend/vendor/laravel/framework/src/Container.php:123',
            'Storage write at C:\\project\\storage\\logs\\laravel.log failed',
            'password=secret123 remains redacted elsewhere',
        ]);

        $redacted = ErrorLogController::redactSecrets($sample);

        $this->assertStringContainsString('[REDACTED_PATH]', $redacted);
        $this->assertStringNotContainsString('/var/www/MO7I-Cashier/apps/', $redacted);
        $this->assertStringNotContainsString('storage\\logs', $redacted);
        $this->assertStringNotContainsString('vendor/laravel', $redacted);
    }
}