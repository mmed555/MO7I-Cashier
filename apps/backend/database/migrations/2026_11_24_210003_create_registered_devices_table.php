<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('registered_devices')) {
            return;
        }

        Schema::create('registered_devices', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('device_name', 150);
            $table->string('device_fingerprint', 255);
            $table->string('platform', 64)->nullable();
            $table->string('app_version', 64)->nullable();
            $table->string('status', 32)->default('approved');
            $table->boolean('is_approved')->default(true);
            $table->boolean('is_revoked')->default(false);
            $table->timestamp('last_seen_at')->nullable();
            $table->timestamps();

            $table->unique(['tenant_id', 'device_fingerprint'], 'registered_devices_tenant_fingerprint_unique');
            $table->index(['tenant_id', 'is_revoked']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('registered_devices');
    }
};
