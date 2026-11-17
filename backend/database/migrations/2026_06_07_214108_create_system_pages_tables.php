<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('system_pages', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('parent_id')->nullable();
            $table->string('page_key')->unique();
            $table->string('name_ar');
            $table->string('name_en');
            $table->string('route_path')->nullable();
            $table->string('icon_class')->nullable();
            $table->integer('sort_order')->default(0);
            $table->boolean('is_menu_item')->default(true);
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->foreign('parent_id')
                ->references('id')
                ->on('system_pages')
                ->onDelete('cascade');
        });

        Schema::create('page_actions_meta', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('page_id');
            $table->string('action_key');
            $table->string('name_ar');
            $table->string('name_en');
            $table->timestamps();

            $table->foreign('page_id')
                ->references('id')
                ->on('system_pages')
                ->onDelete('cascade');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('page_actions_meta');
        Schema::dropIfExists('system_pages');
    }
};
