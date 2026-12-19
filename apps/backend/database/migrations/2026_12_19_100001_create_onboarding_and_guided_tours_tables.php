<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('guided_tours')) {
            Schema::create('guided_tours', function (Blueprint $table): void {
                $table->id();
                $table->string('tour_key', 100)->unique();
                $table->string('title');
                $table->text('description')->nullable();
                $table->string('route_pattern', 191);
                $table->unsignedInteger('version')->default(1);
                $table->boolean('is_active')->default(true);
                $table->boolean('auto_launch')->default(false);
                $table->json('target_roles')->nullable();
                $table->string('required_action', 100)->nullable();
                $table->unsignedInteger('sort_order')->default(0);
                $table->timestamps();

                $table->index(['is_active', 'sort_order'], 'guided_tours_active_sort_idx');
                $table->index('route_pattern', 'guided_tours_route_pattern_idx');
            });
        }

        if (! Schema::hasTable('guided_tour_steps')) {
            Schema::create('guided_tour_steps', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('guided_tour_id')
                    ->constrained('guided_tours')
                    ->cascadeOnDelete();
                $table->string('step_key', 100);
                $table->unsignedInteger('step_order')->default(1);
                $table->string('title');
                $table->text('description');
                $table->text('why_it_matters')->nullable();
                $table->string('action_hint')->nullable();
                $table->string('target_selector', 150);
                $table->string('placement', 24)->default('auto'); // auto | top | bottom | start | end | left | right
                $table->boolean('is_interactive')->default(false);
                $table->string('required_action', 100)->nullable();
                $table->string('mobile_container_hint', 64)->nullable(); // e.g. sidebar
                $table->timestamps();

                $table->unique(['guided_tour_id', 'step_key'], 'guided_tour_steps_tour_key_unique');
                $table->index(['guided_tour_id', 'step_order'], 'guided_tour_steps_tour_order_idx');
            });
        }

        if (! Schema::hasTable('user_onboarding_states')) {
            Schema::create('user_onboarding_states', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('user_id')
                    ->constrained('users')
                    ->cascadeOnDelete();
                $table->foreignId('tenant_id')
                    ->nullable()
                    ->constrained('tenants')
                    ->cascadeOnDelete();
                $table->string('status', 32)->default('not_started'); // not_started | in_progress | deferred | completed
                $table->unsignedSmallInteger('current_step')->default(0); // 0 = welcome, 1..4 = setup steps, 5 = completed
                $table->json('draft_payload')->nullable();
                $table->timestamp('started_at')->nullable();
                $table->timestamp('deferred_at')->nullable();
                $table->timestamp('completed_at')->nullable();
                $table->timestamp('welcome_tour_seen_at')->nullable();
                $table->timestamps();

                $table->unique('user_id', 'user_onboarding_states_user_unique');
                $table->index(['tenant_id', 'status'], 'user_onboarding_states_tenant_status_idx');
            });
        }

        if (! Schema::hasTable('user_tour_progress')) {
            Schema::create('user_tour_progress', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('user_id')
                    ->constrained('users')
                    ->cascadeOnDelete();
                $table->foreignId('tenant_id')
                    ->nullable()
                    ->constrained('tenants')
                    ->cascadeOnDelete();
                $table->string('tour_key', 100);
                $table->string('status', 32)->default('in_progress'); // in_progress | completed | skipped | dismissed
                $table->unsignedInteger('last_step_index')->default(0);
                $table->unsignedInteger('seen_version')->default(0);
                $table->unsignedInteger('views_count')->default(0);
                $table->unsignedInteger('replayed_count')->default(0);
                $table->timestamp('started_at')->nullable();
                $table->timestamp('completed_at')->nullable();
                $table->timestamp('skipped_at')->nullable();
                $table->timestamp('last_seen_at')->nullable();
                $table->timestamps();

                $table->unique(['user_id', 'tour_key'], 'user_tour_progress_user_tour_unique');
                $table->index(['tenant_id', 'tour_key'], 'user_tour_progress_tenant_tour_idx');
                $table->index(['tour_key', 'status'], 'user_tour_progress_tour_status_idx');
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('user_tour_progress');
        Schema::dropIfExists('user_onboarding_states');
        Schema::dropIfExists('guided_tour_steps');
        Schema::dropIfExists('guided_tours');
    }
};
