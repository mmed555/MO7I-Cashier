<?php

declare(strict_types=1);

use App\Http\Controllers\Api\SuperAdmin\CatalogModerationController;
use Illuminate\Support\Facades\Route;

Route::prefix('catalog')->group(function () {
    Route::middleware('super_admin:owner,support')->group(function () {
        Route::get('stats', [CatalogModerationController::class, 'stats']);
        Route::get('tenant-products', [CatalogModerationController::class, 'tenantProductsPreview']);
        Route::post('pull-tenant-product', [CatalogModerationController::class, 'pullFromTenantProduct']);
        Route::post('upload-image', [CatalogModerationController::class, 'uploadImage']);

        Route::get('/', [CatalogModerationController::class, 'index']);
        Route::post('/', [CatalogModerationController::class, 'store']);
        Route::get('{id}', [CatalogModerationController::class, 'show'])->whereNumber('id');
        Route::put('{id}', [CatalogModerationController::class, 'update'])->whereNumber('id');
        Route::post('{id}/approve', [CatalogModerationController::class, 'approve'])->whereNumber('id');
        Route::post('{id}/reject', [CatalogModerationController::class, 'reject'])->whereNumber('id');
    });

    Route::middleware('super_admin:owner')->group(function () {
        Route::post('import-image-url', [CatalogModerationController::class, 'importImageUrl']);
        Route::delete('{id}', [CatalogModerationController::class, 'destroy'])->whereNumber('id');
    });
});
