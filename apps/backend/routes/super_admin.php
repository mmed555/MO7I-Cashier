<?php

use App\Http\Controllers\AnalyticsController;
use App\Http\Controllers\Api\SuperAdmin\AuditLogController;
use App\Http\Controllers\Api\SuperAdmin\PlatformStaffController;
use App\Http\Controllers\FeedbackController;
use App\Http\Controllers\PageSectionController;
use App\Http\Controllers\PlanController;
use App\Http\Controllers\SystemHealthController;
use App\Http\Controllers\SystemPageController;
use App\Http\Controllers\SystemSettingController;
use App\Http\Controllers\TenantController;
use App\Http\Controllers\ThemeController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth:sanctum', 'super_admin'])->group(function () {
    Route::prefix('super-admin')->group(function () {
        Route::middleware('super_admin:owner')->group(function () {
            Route::apiResource('staff', PlatformStaffController::class);
        });

        Route::get('audit-logs', [AuditLogController::class, 'index']);

        foreach (glob(__DIR__ . '/super_admin_*.php') ?: [] as $subRouteFile) {
            require $subRouteFile;
        }
    });

    // Legacy central SuperAdmin routes
    Route::apiResource('tenants', TenantController::class);
    Route::apiResource('plans', PlanController::class);
    Route::apiResource('feedbacks', FeedbackController::class)->except(['index', 'show']);
    Route::apiResource('system-pages', SystemPageController::class)->except(['index', 'show']);
    Route::apiResource('page-sections', PageSectionController::class)->except(['index', 'show']);
    Route::apiResource('themes', ThemeController::class)->except(['index', 'show']);
    Route::get('analytics', [AnalyticsController::class, 'index']);
    Route::get('system-health', [SystemHealthController::class, 'index']);
    Route::get('settings', [SystemSettingController::class, 'index']);
    Route::post('settings', [SystemSettingController::class, 'update']);
});
