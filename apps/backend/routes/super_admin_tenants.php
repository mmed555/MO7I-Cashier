<?php

declare(strict_types=1);

use App\Http\Controllers\Api\SuperAdmin\ImpersonationController;
use App\Http\Controllers\Api\SuperAdmin\KillSwitchController;
use App\Http\Controllers\TenantController;
use Illuminate\Support\Facades\Route;

// Demo provisioning must be registered before apiResource('tenants', ...) so 'demo' does not match {tenant}
Route::post('tenants/demo', [TenantController::class, 'storeDemo']);
Route::apiResource('tenants', TenantController::class)->names('super-admin.tenants');

// Impersonation sessions
Route::post('tenants/{id}/impersonate', [ImpersonationController::class, 'start']);
Route::post('impersonation/end', [ImpersonationController::class, 'end']);

// Immediate multi-scope KillSwitches
Route::get('kill-switches', [KillSwitchController::class, 'index']);
Route::post('kill-switches', [KillSwitchController::class, 'store']);
Route::post('kill-switches/{id}/deactivate', [KillSwitchController::class, 'deactivate']);
