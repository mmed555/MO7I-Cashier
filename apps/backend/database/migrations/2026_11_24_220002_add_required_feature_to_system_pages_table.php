<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('system_pages', function (Blueprint $table): void {
            if (!Schema::hasColumn('system_pages', 'required_feature')) {
                $table->string('required_feature', 100)->nullable()->after('status_message');
            }
        });
    }

    public function down(): void
    {
        Schema::table('system_pages', function (Blueprint $table): void {
            if (Schema::hasColumn('system_pages', 'required_feature')) {
                $table->dropColumn('required_feature');
            }
        });
    }
};
