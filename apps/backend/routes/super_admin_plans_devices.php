<?php

declare(strict_types=1);

use App\Http\Controllers\Api\SuperAdmin\CustomDomainController;
use App\Http\Controllers\Api\SuperAdmin\RegisteredDeviceController;
use App\Http\Controllers\Api\SuperAdmin\TenantOverrideController;
use App\Http\Controllers\PlanController;
use Illuminate\Support\Facades\Route;

Route::apiResource('plans', PlanController::class)->names('super-admin.plans');

Route::prefix('tenants/{tenantId}')->group(function (): void {
    Route::get('overrides', [TenantOverrideController::class, 'index']);
    Route::post('overrides', [TenantOverrideController::class, 'store']);
    Route::delete('overrides/{overrideId}', [TenantOverrideController::class, 'destroy']);

    Route::get('devices', [RegisteredDeviceController::class, 'index']);
    Route::post('devices/{deviceId}/approve', [RegisteredDeviceController::class, 'approve']);
    Route::post('devices/{deviceId}/revoke', [RegisteredDeviceController::class, 'revoke']);
    Route::delete('devices/{deviceId}', [RegisteredDeviceController::class, 'destroy']);

    Route::put('domain', [CustomDomainController::class, 'update']);
    Route::post('domain/verify', [CustomDomainController::class, 'verify']);
});
