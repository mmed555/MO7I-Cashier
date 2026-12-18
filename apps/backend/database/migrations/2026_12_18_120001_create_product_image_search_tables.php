<?php

declare(strict_types=1);

use App\Models\SubscriptionPlan;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('tenants', 'media_search_settings')) {
            Schema::table('tenants', function (Blueprint $table): void {
                $table->json('media_search_settings')->nullable()->after('nova_settings');
            });
        }

        if (! Schema::hasTable('shared_product_media')) {
            Schema::create('shared_product_media', function (Blueprint $table): void {
                $table->id();
                $table->string('barcode', 100)->nullable()->index();
                $table->string('normalized_name', 255)->index();
                $table->string('title', 255);
                $table->string('unit_name', 100)->nullable();
                $table->string('image_url', 1024);
                $table->string('thumbnail_url', 1024)->nullable();
                $table->unsignedInteger('width')->nullable();
                $table->unsignedInteger('height')->nullable();
                $table->string('source', 50)->default('shared_catalog');
                $table->string('source_hash', 64)->unique();
                $table->unsignedInteger('usage_count')->default(1);
                $table->timestamp('last_used_at')->nullable();
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('image_search_logs')) {
            Schema::create('image_search_logs', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('tenant_id')->constrained('tenants')->cascadeOnDelete();
                $table->unsignedBigInteger('user_id')->nullable();
                $table->string('query', 255);
                $table->string('unit_name', 100)->nullable();
                $table->string('provider', 50);
                $table->string('key_source', 20)->default('free');
                $table->boolean('cache_hit')->default(false);
                $table->unsignedInteger('results_count')->default(0);
                $table->timestamp('created_at')->useCurrent();

                $table->index(['tenant_id', 'provider', 'key_source', 'created_at'], 'img_search_quota_idx');
            });
        }

        if (Schema::hasTable('subscription_plans')) {
            $defaults = [
                'starter' => 30,
                'growth' => 200,
                'enterprise' => 1000,
            ];

            foreach ($defaults as $slug => $quota) {
                $plan = SubscriptionPlan::where('slug', $slug)->first();
                if ($plan) {
                    $features = is_array($plan->features_json) ? $plan->features_json : [];
                    if (! array_key_exists('image_search_monthly_requests', $features)) {
                        $features['image_search_monthly_requests'] = $quota;
                        $plan->features_json = $features;
                        $plan->save();
                    }
                }
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('image_search_logs');
        Schema::dropIfExists('shared_product_media');

        if (Schema::hasColumn('tenants', 'media_search_settings')) {
            Schema::table('tenants', function (Blueprint $table): void {
                $table->dropColumn('media_search_settings');
            });
        }
    }
};
