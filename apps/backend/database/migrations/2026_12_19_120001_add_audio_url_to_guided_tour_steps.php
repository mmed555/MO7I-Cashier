<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('guided_tour_steps') && ! Schema::hasColumn('guided_tour_steps', 'audio_url')) {
            Schema::table('guided_tour_steps', function (Blueprint $table): void {
                $table->string('audio_url', 255)->nullable()->after('mobile_container_hint');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('guided_tour_steps') && Schema::hasColumn('guided_tour_steps', 'audio_url')) {
            Schema::table('guided_tour_steps', function (Blueprint $table): void {
                $table->dropColumn('audio_url');
            });
        }
    }
};
