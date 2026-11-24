<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() === 'pgsql') {
            DB::statement('ALTER TABLE customer_feedbacks DROP CONSTRAINT IF EXISTS customer_feedbacks_type_check');
            DB::statement('ALTER TABLE customer_feedbacks DROP CONSTRAINT IF EXISTS customer_feedbacks_status_check');
        }

        Schema::table('customer_feedbacks', function (Blueprint $table): void {
            if (!Schema::hasColumn('customer_feedbacks', 'user_id')) {
                $table->foreignId('user_id')->nullable()->after('tenant_id')->constrained('users')->nullOnDelete();
            }
            if (!Schema::hasColumn('customer_feedbacks', 'admin_reply')) {
                $table->text('admin_reply')->nullable()->after('status');
            }
            if (!Schema::hasColumn('customer_feedbacks', 'replied_at')) {
                $table->timestamp('replied_at')->nullable()->after('admin_reply');
            }
            if (!Schema::hasColumn('customer_feedbacks', 'votes_count')) {
                $table->integer('votes_count')->default(0)->after('replied_at');
            }
        });

        if (!Schema::hasTable('feedback_votes')) {
            Schema::create('feedback_votes', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('feedback_id')->constrained('customer_feedbacks')->cascadeOnDelete();
                $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
                $table->timestamps();

                $table->unique(['feedback_id', 'user_id']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('feedback_votes');

        Schema::table('customer_feedbacks', function (Blueprint $table): void {
            if (Schema::hasColumn('customer_feedbacks', 'user_id')) {
                $table->dropForeign(['user_id']);
                $table->dropColumn('user_id');
            }

            $columns = array_values(array_filter([
                'admin_reply',
                'replied_at',
                'votes_count',
            ], fn (string $column): bool => Schema::hasColumn('customer_feedbacks', $column)));

            if (!empty($columns)) {
                $table->dropColumn($columns);
            }
        });
    }
};
