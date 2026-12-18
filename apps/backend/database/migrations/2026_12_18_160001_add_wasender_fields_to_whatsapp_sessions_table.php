<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('whatsapp_sessions', function (Blueprint $table) {
            $table->string('external_session_id')->nullable()->after('provider');
            $table->json('provider_meta')->nullable()->after('external_session_id');

            $table->index('external_session_id');
        });
    }

    public function down(): void
    {
        Schema::table('whatsapp_sessions', function (Blueprint $table) {
            $table->dropIndex(['external_session_id']);
            $table->dropColumn(['external_session_id', 'provider_meta']);
        });
    }
};
