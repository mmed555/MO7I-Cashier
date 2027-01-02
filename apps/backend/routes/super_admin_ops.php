<?php

declare(strict_types=1);

use App\Http\Controllers\Api\SuperAdmin\BackupController;
use App\Http\Controllers\Api\SuperAdmin\ErrorLogController;
use App\Http\Controllers\Api\SuperAdmin\QueueManagementController;
use App\Http\Controllers\SystemHealthController;
use Illuminate\Support\Facades\Route;

Route::middleware('super_admin:owner,support')->group(function (): void {
    Route::get('system-health', [SystemHealthController::class, 'index']);
});

Route::middleware('super_admin:owner')->group(function (): void {
    Route::prefix('queue')->group(function (): void {
        Route::get('failed-jobs', [QueueManagementController::class, 'index']);
        Route::post('failed-jobs/retry-all', [QueueManagementController::class, 'retryAll']);
        Route::post('failed-jobs/{id}/retry', [QueueManagementController::class, 'retry']);
        Route::delete('failed-jobs', [QueueManagementController::class, 'flush']);
    });

    Route::get('error-logs', [ErrorLogController::class, 'index']);

    Route::prefix('backups')->group(function (): void {
        Route::get('/', [BackupController::class, 'index']);
        Route::post('/', [BackupController::class, 'store']);
        Route::get('{filename}/download', [BackupController::class, 'download'])
            ->name('super-admin.backups.download');
    });
});
