<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Create page_sections table
        Schema::create('page_sections', function (Blueprint $table) {
            $table->id();
            $table->string('section_key')->unique();
            $table->string('name_ar');
            $table->string('name_en');
            $table->string('icon_class')->nullable();
            $table->string('color')->nullable()->default('#6b7280'); // hex color for section badge
            $table->integer('sort_order')->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        // 2. Extend system_pages table
        Schema::table('system_pages', function (Blueprint $table) {
            // Section FK (nullable - pages can be without section)
            $table->unsignedBigInteger('section_id')->nullable()->after('parent_id');
            $table->foreign('section_id')
                ->references('id')
                ->on('page_sections')
                ->onDelete('set null');

            // Page status system
            // active | maintenance | disabled | coming_soon
            $table->string('status')->default('active')->after('is_active');
            $table->text('status_message')->nullable()->after('status');
        });
    }

    public function down(): void
    {
        Schema::table('system_pages', function (Blueprint $table) {
            $table->dropForeign(['section_id']);
            $table->dropColumn(['section_id', 'status', 'status_message']);
        });
        Schema::dropIfExists('page_sections');
    }
};
