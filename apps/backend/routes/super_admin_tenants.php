<?php

declare(strict_types=1);

use App\Http\Controllers\Api\SuperAdmin\ImpersonationController;
use App\Http\Controllers\Api\SuperAdmin\KillSwitchController;
use App\Http\Controllers\TenantController;
use Illuminate\Support\Facades\Route;

// Read-only tenant directory for all platform roles
Route::middleware('super_admin:owner,support,billing')->group(function (): void {
    Route::apiResource('tenants', TenantController::class)
        ->only(['index', 'show'])
        ->names('super-admin.tenants');
});

// Tenant lifecycle mutations & emergency KillSwitches (owner only)
Route::middleware('super_admin:owner')->group(function (): void {
    // Demo provisioning must be registered before tenants/{tenant} mutations
    Route::post('tenants/demo', [TenantController::class, 'storeDemo']);
    Route::apiResource('tenants', TenantController::class)
        ->only(['store', 'update', 'destroy'])
        ->names('super-admin.tenants');

    Route::get('kill-switches', [KillSwitchController::class, 'index']);
    Route::post('kill-switches', [KillSwitchController::class, 'store']);
    Route::post('kill-switches/{id}/deactivate', [KillSwitchController::class, 'deactivate']);
});

// Scoped support impersonation sessions (owner & support only; never billing)
Route::middleware('super_admin:owner,support')->group(function (): void {
    Route::post('tenants/{id}/impersonate', [ImpersonationController::class, 'start']);
    Route::post('impersonation/end', [ImpersonationController::class, 'end']);
});
