<?php

declare(strict_types=1);

use App\Http\Controllers\Api\SuperAdmin\CustomDomainController;
use App\Http\Controllers\Api\SuperAdmin\RegisteredDeviceController;
use App\Http\Controllers\Api\SuperAdmin\TenantOverrideController;
use App\Http\Controllers\PlanController;
use Illuminate\Support\Facades\Route;

Route::middleware('super_admin:owner,billing')->group(function (): void {
    Route::apiResource('plans', PlanController::class)
        ->only(['index', 'show'])
        ->names('super-admin.plans');
});

Route::middleware('super_admin:owner')->group(function (): void {
    Route::apiResource('plans', PlanController::class)
        ->only(['store', 'update', 'destroy'])
        ->names('super-admin.plans');

    Route::prefix('tenants/{tenantId}')->group(function (): void {
        Route::get('overrides', [TenantOverrideController::class, 'index']);
        Route::post('overrides', [TenantOverrideController::class, 'store']);
        Route::delete('overrides/{overrideId}', [TenantOverrideController::class, 'destroy']);
    });
});

Route::middleware('super_admin:owner,support')->prefix('tenants/{tenantId}')->group(function (): void {
    Route::get('devices', [RegisteredDeviceController::class, 'index']);
    Route::post('devices/{deviceId}/approve', [RegisteredDeviceController::class, 'approve']);
    Route::post('devices/{deviceId}/revoke', [RegisteredDeviceController::class, 'revoke']);
    Route::delete('devices/{deviceId}', [RegisteredDeviceController::class, 'destroy']);

    Route::put('domain', [CustomDomainController::class, 'update']);
    Route::post('domain/verify', [CustomDomainController::class, 'verify']);
});
