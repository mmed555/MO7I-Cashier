<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            if (!Schema::hasColumn('users', 'platform_role')) {
                $table->string('platform_role', 32)->nullable()->after('user_type');
                $table->index(['user_type', 'platform_role'], 'users_user_type_platform_role_index');
            }
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            if (Schema::hasColumn('users', 'platform_role')) {
                $table->dropIndex('users_user_type_platform_role_index');
                $table->dropColumn('platform_role');
            }
        });
    }
};
