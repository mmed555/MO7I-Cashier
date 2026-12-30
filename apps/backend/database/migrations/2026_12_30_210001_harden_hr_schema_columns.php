<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('employees') && Schema::hasColumn('employees', 'national_id')) {
            Schema::table('employees', function (Blueprint $table) {
                $table->string('national_id', 30)->nullable()->change();
            });
        }

        if (Schema::hasTable('employee_advances') && Schema::hasColumn('employee_advances', 'safe_id')) {
            $hasSafeFk = collect(Schema::getForeignKeys('employee_advances'))
                ->contains(fn (array $fk) => in_array('safe_id', $fk['columns'] ?? [], true));

            if ($hasSafeFk) {
                Schema::table('employee_advances', function (Blueprint $table) {
                    $table->dropForeign(['safe_id']);
                });
            }

            Schema::table('employee_advances', function (Blueprint $table) {
                $table->unsignedBigInteger('safe_id')->nullable()->change();
                $table->foreign('safe_id')->references('id')->on('safes')->nullOnDelete();
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('employees') && Schema::hasColumn('employees', 'national_id')) {
            Schema::table('employees', function (Blueprint $table) {
                $table->string('national_id', 14)->nullable()->change();
            });
        }

        if (Schema::hasTable('employee_advances') && Schema::hasColumn('employee_advances', 'safe_id')) {
            $hasSafeFk = collect(Schema::getForeignKeys('employee_advances'))
                ->contains(fn (array $fk) => in_array('safe_id', $fk['columns'] ?? [], true));

            if ($hasSafeFk) {
                Schema::table('employee_advances', function (Blueprint $table) {
                    $table->dropForeign(['safe_id']);
                });
            }

            Schema::table('employee_advances', function (Blueprint $table) {
                $table->foreign('safe_id')->references('id')->on('safes')->nullOnDelete();
            });
        }
    }
};
