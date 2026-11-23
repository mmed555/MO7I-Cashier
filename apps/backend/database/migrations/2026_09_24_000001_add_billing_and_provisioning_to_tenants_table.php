<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations for automated subscription billing and tenant provisioning.
     */
    public function up(): void
    {
        Schema::table('tenants', function (Blueprint $table) {
            if (!Schema::hasColumn('tenants', 'slug')) {
                $table->string('slug')->nullable()->unique()->after('name');
            }
            if (!Schema::hasColumn('tenants', 'domain')) {
                $table->string('domain')->nullable()->unique()->after('subdomain');
            }
            if (!Schema::hasColumn('tenants', 'owner_name')) {
                $table->string('owner_name')->nullable()->after('domain');
            }
            if (!Schema::hasColumn('tenants', 'email')) {
                $table->string('email')->nullable()->after('owner_name');
            }
            if (!Schema::hasColumn('tenants', 'phone')) {
                $table->string('phone')->nullable()->after('email');
            }
            if (!Schema::hasColumn('tenants', 'currency')) {
                $table->string('currency', 10)->default('SAR')->after('phone');
            }
            if (!Schema::hasColumn('tenants', 'plan_id')) {
                $table->unsignedBigInteger('plan_id')->nullable()->after('currency');
            }
            if (!Schema::hasColumn('tenants', 'subscription_status')) {
                $table->enum('subscription_status', ['trialing', 'active', 'grace_period', 'suspended', 'cancelled'])->default('trialing')->after('is_active');
            }
            if (!Schema::hasColumn('tenants', 'subscription_expires_at')) {
                $table->timestamp('subscription_expires_at')->nullable()->after('subscription_status');
            }
            if (!Schema::hasColumn('tenants', 'grace_period_expires_at')) {
                $table->timestamp('grace_period_expires_at')->nullable()->after('subscription_expires_at');
            }
            if (!Schema::hasColumn('tenants', 'stripe_customer_id')) {
                $table->string('stripe_customer_id')->nullable()->after('grace_period_expires_at');
            }
            if (!Schema::hasColumn('tenants', 'stripe_subscription_id')) {
                $table->string('stripe_subscription_id')->nullable()->after('stripe_customer_id');
            }
            if (!Schema::hasColumn('tenants', 'paymob_order_id')) {
                $table->string('paymob_order_id')->nullable()->after('stripe_subscription_id');
            }
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('tenants', function (Blueprint $table) {
            $table->dropColumn([
                'slug', 'domain', 'owner_name', 'email', 'phone', 'currency', 'plan_id',
                'subscription_status', 'subscription_expires_at', 'grace_period_expires_at',
                'stripe_customer_id', 'stripe_subscription_id', 'paymob_order_id'
            ]);
        });
    }
};
