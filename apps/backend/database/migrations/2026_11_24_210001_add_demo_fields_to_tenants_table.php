<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tenants', function (Blueprint $table) {
            if (!Schema::hasColumn('tenants', 'is_demo')) {
                $table->boolean('is_demo')->default(false)->after('is_active');
            }
            if (!Schema::hasColumn('tenants', 'demo_expires_at')) {
                $table->timestamp('demo_expires_at')->nullable()->after('is_demo');
            }
        });
    }

    public function down(): void
    {
        Schema::table('tenants', function (Blueprint $table) {
            $columns = [];
            if (Schema::hasColumn('tenants', 'is_demo')) {
                $columns[] = 'is_demo';
            }
            if (Schema::hasColumn('tenants', 'demo_expires_at')) {
                $columns[] = 'demo_expires_at';
            }
            if (!empty($columns)) {
                $table->dropColumn($columns);
            }
        });
    }
};
