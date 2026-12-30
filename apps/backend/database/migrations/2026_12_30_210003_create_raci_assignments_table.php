<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('raci_assignments')) {
            return;
        }

        Schema::create('raci_assignments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tenant_id')->constrained()->cascadeOnDelete();
            $table->foreignId('role_id')->constrained('roles')->cascadeOnDelete();
            $table->string('action_code', 100);
            $table->string('raci_role', 4)->default('I'); // R, A, C, I, or -
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->unique(['tenant_id', 'role_id', 'action_code'], 'raci_tenant_role_action_unique');
            $table->index(['tenant_id', 'action_code'], 'raci_tenant_action_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('raci_assignments');
    }
};
