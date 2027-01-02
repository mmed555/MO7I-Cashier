<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('notification_reads')) {
            return;
        }

        Schema::create('notification_reads', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('tenant_id')->nullable()->index();
            $table->unsignedBigInteger('notification_id')->index();
            $table->unsignedBigInteger('user_id')->index();
            $table->timestamp('read_at')->useCurrent();
            $table->timestamps();

            $table->unique(['notification_id', 'user_id'], 'notif_reads_notif_user_unique');
            $table->index(['tenant_id', 'user_id'], 'notif_reads_tenant_user_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('notification_reads');
    }
};
