<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('system_settings', function (Blueprint $table): void {
            if (!Schema::hasColumn('system_settings', 'group')) {
                $table->string('group', 64)->default('general')->index()->after('category');
            }
            if (!Schema::hasColumn('system_settings', 'is_secret')) {
                $table->boolean('is_secret')->default(false)->after('group');
            }
        });
    }

    public function down(): void
    {
        Schema::table('system_settings', function (Blueprint $table): void {
            if (Schema::hasColumn('system_settings', 'is_secret')) {
                $table->dropColumn('is_secret');
            }
            if (Schema::hasColumn('system_settings', 'group')) {
                $table->dropIndex(['group']);
                $table->dropColumn('group');
            }
        });
    }
};
