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
        if (! Schema::hasTable('saqr_voice_sessions')) {
            Schema::create('saqr_voice_sessions', function (Blueprint $table): void {
                $table->id();
                $table->unsignedBigInteger('tenant_id')->index();
                $table->unsignedBigInteger('user_id')->nullable()->index();
                $table->string('provider', 40)->index(); // gpt_live | eleven_realtime | gemini_live
                $table->string('model', 120)->nullable();
                $table->string('dialect', 24)->default('ar-EG');
                $table->string('status', 24)->default('active')->index(); // active | completed | failed
                $table->timestamp('started_at')->useCurrent()->index();
                $table->timestamp('ended_at')->nullable();
                $table->unsignedInteger('duration_seconds')->default(0);
                $table->json('metadata')->nullable();
                $table->timestamps();

                $table->index(['tenant_id', 'started_at'], 'saqr_voice_tenant_started_idx');
            });
        }

        // Idempotently backfill default Saqr Live Voice feature flags onto existing plans
        if (Schema::hasTable('subscription_plans')) {
            $defaults = [
                'starter' => ['saqr_live_voice' => false, 'saqr_live_voice_monthly_minutes' => 0],
                'growth' => ['saqr_live_voice' => true, 'saqr_live_voice_monthly_minutes' => 30],
                'enterprise' => ['saqr_live_voice' => true, 'saqr_live_voice_monthly_minutes' => 300],
            ];

            $plans = DB::table('subscription_plans')->select('id', 'slug', 'features_json')->get();
            foreach ($plans as $plan) {
                $features = json_decode((string) ($plan->features_json ?? '{}'), true);
                if (! is_array($features)) {
                    $features = [];
                }

                $slug = strtolower((string) ($plan->slug ?? ''));
                $tierDefault = $defaults[$slug] ?? ['saqr_live_voice' => false, 'saqr_live_voice_monthly_minutes' => 0];
                $changed = false;

                if (! array_key_exists('saqr_live_voice', $features)) {
                    $features['saqr_live_voice'] = $tierDefault['saqr_live_voice'];
                    $changed = true;
                }
                if (! array_key_exists('saqr_live_voice_monthly_minutes', $features)) {
                    $features['saqr_live_voice_monthly_minutes'] = $tierDefault['saqr_live_voice_monthly_minutes'];
                    $changed = true;
                }

                if ($changed) {
                    DB::table('subscription_plans')
                        ->where('id', $plan->id)
                        ->update(['features_json' => json_encode($features, JSON_UNESCAPED_UNICODE)]);
                }
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('saqr_voice_sessions');
    }
};
