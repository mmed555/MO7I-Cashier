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
            if (! Schema::hasColumn('customer_feedbacks', 'visibility')) {
                $table->string('visibility', 20)->default('private');
            }
            if (! Schema::hasColumn('customer_feedbacks', 'impact_area')) {
                $table->string('impact_area', 32)->default('other');
            }
            if (! Schema::hasColumn('customer_feedbacks', 'severity')) {
                $table->string('severity', 20)->nullable();
            }
            if (! Schema::hasColumn('customer_feedbacks', 'priority')) {
                $table->string('priority', 20)->default('medium');
            }
            if (! Schema::hasColumn('customer_feedbacks', 'effort')) {
                $table->string('effort', 10)->nullable();
            }
            if (! Schema::hasColumn('customer_feedbacks', 'priority_score')) {
                $table->decimal('priority_score', 10, 2)->default(0);
            }
            if (! Schema::hasColumn('customer_feedbacks', 'unique_tenants_count')) {
                $table->unsignedInteger('unique_tenants_count')->default(0);
            }
            if (! Schema::hasColumn('customer_feedbacks', 'context_json')) {
                $table->jsonb('context_json')->nullable();
            }
            if (! Schema::hasColumn('customer_feedbacks', 'duplicate_of_id')) {
                $table->foreignId('duplicate_of_id')->nullable()->constrained('customer_feedbacks')->nullOnDelete();
            }
            if (! Schema::hasColumn('customer_feedbacks', 'public_resolution_note')) {
                $table->text('public_resolution_note')->nullable();
            }
            if (! Schema::hasColumn('customer_feedbacks', 'external_ref')) {
                $table->string('external_ref', 500)->nullable();
            }
            if (! Schema::hasColumn('customer_feedbacks', 'status_updated_at')) {
                $table->timestamp('status_updated_at')->nullable();
            }
            if (! Schema::hasColumn('customer_feedbacks', 'status_updated_by_type')) {
                $table->string('status_updated_by_type', 20)->nullable();
            }
            if (! Schema::hasColumn('customer_feedbacks', 'webhook_status')) {
                $table->string('webhook_status', 20)->default('skipped');
            }
            if (! Schema::hasColumn('customer_feedbacks', 'webhook_attempts')) {
                $table->unsignedSmallInteger('webhook_attempts')->default(0);
            }
            if (! Schema::hasColumn('customer_feedbacks', 'webhook_last_error')) {
                $table->string('webhook_last_error', 500)->nullable();
            }
            if (! Schema::hasColumn('customer_feedbacks', 'webhook_last_sent_at')) {
                $table->timestamp('webhook_last_sent_at')->nullable();
            }
        });

        // Normalize legacy type and status values; keep all historical rows private.
        DB::table('customer_feedbacks')->whereIn('type', ['feature', 'suggestion'])->update(['type' => 'feature_request']);
        DB::table('customer_feedbacks')->where('type', 'general')->update(['type' => 'improvement']);
        DB::table('customer_feedbacks')->where('status', 'reviewed')->update(['status' => 'triaged']);
        DB::table('customer_feedbacks')->where('status', 'completed')->update(['status' => 'shipped']);
        DB::table('customer_feedbacks')->update([
            'visibility' => 'private',
            'priority_score' => DB::raw('1.00'),
        ]);

        // Backfill unique_tenants_count & initial priority_score from existing votes.
        if (Schema::hasTable('feedback_votes') && Schema::hasTable('users')) {
            $voteCounts = DB::table('feedback_votes')
                ->join('users', 'users.id', '=', 'feedback_votes.user_id')
                ->select('feedback_votes.feedback_id')
                ->selectRaw('COUNT(feedback_votes.id) as votes_count')
                ->selectRaw('COUNT(DISTINCT users.tenant_id) as unique_tenants_count')
                ->groupBy('feedback_votes.feedback_id')
                ->get();

            foreach ($voteCounts as $row) {
                $uniqueTenants = (int) $row->unique_tenants_count;
                $reach = max(1, $uniqueTenants);
                $score = round((2.0 * $reach) / 2.0, 2);

                DB::table('customer_feedbacks')
                    ->where('id', $row->feedback_id)
                    ->update([
                        'votes_count' => (int) $row->votes_count,
                        'unique_tenants_count' => $uniqueTenants,
                        'priority_score' => $score,
                    ]);
            }
        }

        // Add composite indexes for public listing, tenant inbox, and duplicate lookups.
        Schema::table('customer_feedbacks', function (Blueprint $table): void {
            $table->index(['visibility', 'status', 'priority_score'], 'cf_visibility_status_score_idx');
            $table->index(['tenant_id', 'status', 'id'], 'cf_tenant_status_id_idx');
            $table->index(['duplicate_of_id'], 'cf_duplicate_of_idx');
        });

        if (! Schema::hasTable('feedback_updates')) {
            Schema::create('feedback_updates', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('feedback_id')->constrained('customer_feedbacks')->cascadeOnDelete();
                $table->foreignId('author_id')->nullable()->constrained('users')->nullOnDelete();
                $table->string('author_type', 20);
                $table->string('visibility', 20)->default('internal_note');
                $table->text('body');
                $table->string('status_from', 32)->nullable();
                $table->string('status_to', 32)->nullable();
                $table->timestamp('created_at')->useCurrent();

                $table->index(['feedback_id', 'visibility', 'created_at'], 'fu_feedback_vis_created_idx');
            });

            // Migrate legacy admin_reply values into initial public feedback_updates rows.
            if (Schema::hasColumn('customer_feedbacks', 'admin_reply')) {
                $legacyReplies = DB::table('customer_feedbacks')
                    ->whereNotNull('admin_reply')
                    ->where('admin_reply', '!=', '')
                    ->select(['id', 'admin_reply', 'replied_at', 'updated_at', 'created_at'])
                    ->get();

                $now = now();
                $rows = [];
                foreach ($legacyReplies as $legacy) {
                    $body = trim((string) $legacy->admin_reply);
                    if ($body === '') {
                        continue;
                    }
                    $rows[] = [
                        'feedback_id' => $legacy->id,
                        'author_id' => null,
                        'author_type' => 'staff',
                        'visibility' => 'public',
                        'body' => $body,
                        'status_from' => null,
                        'status_to' => null,
                        'created_at' => $legacy->replied_at ?? $legacy->updated_at ?? $legacy->created_at ?? $now,
                    ];
                }

                if ($rows !== []) {
                    DB::table('feedback_updates')->insert($rows);
                }
            }
        }

        if (! Schema::hasTable('feedback_attachments')) {
            Schema::create('feedback_attachments', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('feedback_id')->constrained('customer_feedbacks')->cascadeOnDelete();
                $table->string('disk', 32)->default('local');
                $table->string('path', 255);
                $table->string('original_name', 255);
                $table->string('mime_type', 100);
                $table->unsignedBigInteger('size_bytes');
                $table->unsignedInteger('width')->nullable();
                $table->unsignedInteger('height')->nullable();
                $table->timestamp('created_at')->useCurrent();

                $table->index(['feedback_id'], 'fa_feedback_idx');
            });
        }

        if (! Schema::hasTable('feedback_webhook_events')) {
            Schema::create('feedback_webhook_events', function (Blueprint $table): void {
                $table->id();
                $table->string('direction', 16);
                $table->string('event_id', 128);
                $table->string('idempotency_key', 128);
                $table->foreignId('feedback_id')->nullable()->constrained('customer_feedbacks')->nullOnDelete();
                $table->string('payload_hash', 64);
                $table->string('status', 20)->default('processed');
                $table->timestamp('created_at')->useCurrent();

                $table->unique(['direction', 'event_id'], 'fwe_direction_event_uq');
                $table->unique(['direction', 'idempotency_key'], 'fwe_direction_idem_uq');
                $table->index(['feedback_id', 'created_at'], 'fwe_feedback_created_idx');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('feedback_webhook_events');
        Schema::dropIfExists('feedback_attachments');
        Schema::dropIfExists('feedback_updates');

        Schema::table('customer_feedbacks', function (Blueprint $table): void {
            $table->dropIndex('cf_visibility_status_score_idx');
            $table->dropIndex('cf_tenant_status_id_idx');
            $table->dropIndex('cf_duplicate_of_idx');

            if (Schema::hasColumn('customer_feedbacks', 'duplicate_of_id')) {
                $table->dropForeign(['duplicate_of_id']);
            }

            $columns = array_values(array_filter([
                'visibility',
                'impact_area',
                'severity',
                'priority',
                'effort',
                'priority_score',
                'unique_tenants_count',
                'context_json',
                'duplicate_of_id',
                'public_resolution_note',
                'external_ref',
                'status_updated_at',
                'status_updated_by_type',
                'webhook_status',
                'webhook_attempts',
                'webhook_last_error',
                'webhook_last_sent_at',
            ], static fn (string $column): bool => Schema::hasColumn('customer_feedbacks', $column)));

            if ($columns !== []) {
                $table->dropColumn($columns);
            }
        });
    }
};
