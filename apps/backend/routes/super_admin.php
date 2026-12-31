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

Route::middleware(['auth:sanctum'])->group(function () {
    Route::prefix('super-admin')->group(function () {
        Route::middleware('super_admin:owner')->group(function () {
            Route::apiResource('staff', PlatformStaffController::class);
            Route::get('audit-logs', [AuditLogController::class, 'index']);
        });

        foreach (glob(__DIR__ . '/super_admin_*.php') ?: [] as $subRouteFile) {
            require $subRouteFile;
        }
    });

    // Legacy central SuperAdmin routes — strictly role-scoped to match canonical matrix
    Route::middleware('super_admin:owner,support,billing')->group(function () {
        Route::get('tenants', [TenantController::class, 'index'])->name('tenants.index');
        Route::get('tenants/{tenant}', [TenantController::class, 'show'])->name('tenants.show');
        Route::get('analytics', [AnalyticsController::class, 'index']);
    });

    Route::middleware('super_admin:owner,billing')->group(function () {
        Route::get('plans', [PlanController::class, 'index'])->name('plans.index');
        Route::get('plans/{plan}', [PlanController::class, 'show'])->name('plans.show');
    });

    Route::middleware('super_admin:owner,support')->group(function () {
        Route::get('system-health', [SystemHealthController::class, 'index']);
        Route::apiResource('feedbacks', FeedbackController::class)->except(['index', 'show']);
    });

    Route::middleware('super_admin:owner')->group(function () {
        Route::apiResource('tenants', TenantController::class)->only(['store', 'update', 'destroy']);
        Route::apiResource('plans', PlanController::class)->only(['store', 'update', 'destroy']);
        Route::apiResource('system-pages', SystemPageController::class)->except(['index', 'show']);
        Route::apiResource('page-sections', PageSectionController::class)->except(['index', 'show']);
        Route::apiResource('themes', ThemeController::class)->except(['index', 'show']);
        Route::get('settings', [SystemSettingController::class, 'index']);
        Route::post('settings', [SystemSettingController::class, 'update']);
    });
});
