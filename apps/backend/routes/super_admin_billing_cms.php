<?php

declare(strict_types=1);

use App\Http\Controllers\AnalyticsController;
use App\Http\Controllers\Api\SuperAdmin\PlatformInvoiceController;
use App\Http\Controllers\Api\SuperAdmin\SaqrSettingsTestController;
use App\Http\Controllers\FeedbackController;
use App\Http\Controllers\PageSectionController;
use App\Http\Controllers\SystemPageController;
use App\Http\Controllers\SystemSettingController;
use App\Http\Controllers\ThemeController;
use Illuminate\Support\Facades\Route;

// PlatformInvoice Ledger & Manual Payments (owner & billing roles only)
Route::middleware('super_admin:owner,billing')->group(function (): void {
    Route::post('invoices/manual-payment', [PlatformInvoiceController::class, 'recordManualPayment']);
    Route::get('invoices', [PlatformInvoiceController::class, 'index']);
    Route::post('invoices', [PlatformInvoiceController::class, 'store']);
    Route::get('invoices/{id}', [PlatformInvoiceController::class, 'show']);
    Route::put('invoices/{id}', [PlatformInvoiceController::class, 'update']);
});

// SaaS Analytics & Telemetry
Route::get('analytics', [AnalyticsController::class, 'index']);

// CMS: System Pages & Page Sections
Route::get('system-pages/manifest', [SystemPageController::class, 'manifest']);
Route::apiResource('system-pages', SystemPageController::class)->names('super-admin.system-pages');
Route::apiResource('page-sections', PageSectionController::class)->names('super-admin.page-sections');

// Cross-tenant ProductFeedback Management
Route::apiResource('feedbacks', FeedbackController::class)->only(['index', 'show', 'update', 'destroy'])->names('super-admin.feedbacks');
Route::post('feedbacks/{id}/updates', [FeedbackController::class, 'storeUpdate'])->whereNumber('id')->name('super-admin.feedbacks.updates.store');
Route::post('feedbacks/{id}/resend-webhook', [FeedbackController::class, 'resendWebhook'])
    ->whereNumber('id')
    ->middleware('throttle:feedback-resend-webhook')
    ->name('super-admin.feedbacks.resend-webhook');

// Grouped System Settings & Secret Masking
Route::get('settings', [SystemSettingController::class, 'index']);
Route::post('settings', [SystemSettingController::class, 'update']);
Route::post('settings/nova/test-voice', [SaqrSettingsTestController::class, 'testVoice']);
Route::post('settings/nova/test-text', [SaqrSettingsTestController::class, 'testText']);
Route::post('settings/nova/sync-elevenlabs', [SaqrSettingsTestController::class, 'syncElevenLabs']);

// Isolated Theme Engine CRUD
Route::apiResource('themes', ThemeController::class)->names('super-admin.themes');
