<?php

use App\Http\Controllers\Api\SuperAdmin\WhatsAppController;
use Illuminate\Support\Facades\Route;

Route::prefix('whatsapp')->group(function () {
    Route::middleware('super_admin:owner,support')->group(function () {
        Route::get('overview', [WhatsAppController::class, 'overview']);
        // Tenant kill switch / override toggle (owner & support)
        Route::post('tenants/{tenantId}/toggle', [WhatsAppController::class, 'toggleTenantAccess'])->whereNumber('tenantId');
    });

    // Dynamic platform provider settings & live test
    Route::middleware('super_admin:owner')->group(function () {
        Route::get('settings', [WhatsAppController::class, 'getSettings']);
        Route::post('settings', [WhatsAppController::class, 'updateSettings']);
        Route::post('settings/test', [WhatsAppController::class, 'testSettings']);

        // Central platform sessions (tenant_id = null) for 2FA/OTP & SaaS alerts
        Route::get('sessions', [WhatsAppController::class, 'listCentralSessions']);
        Route::post('sessions', [WhatsAppController::class, 'storeCentralSession']);
        Route::post('sessions/{id}/qr', [WhatsAppController::class, 'generateCentralQr'])->whereNumber('id');
        Route::post('sessions/{id}/sync-status', [WhatsAppController::class, 'syncCentralSessionStatus'])->whereNumber('id');
        Route::post('sessions/{id}/disconnect', [WhatsAppController::class, 'disconnectCentralSession'])->whereNumber('id');
        Route::get('sessions/{id}/webhook-info', [WhatsAppController::class, 'centralSessionWebhookInfo'])->whereNumber('id');
        Route::post('sessions/{id}/webhook-secret', [WhatsAppController::class, 'updateCentralSessionWebhookSecret'])->whereNumber('id');
        Route::delete('sessions/{id}', [WhatsAppController::class, 'destroyCentralSession'])->whereNumber('id');
        Route::post('test-send', [WhatsAppController::class, 'testCentralSend']);
    });
});
