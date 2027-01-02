<?php

declare(strict_types=1);

use App\Http\Controllers\Api\SuperAdmin\CatalogThemeController;
use Illuminate\Support\Facades\Route;

/**
 * Storefront Theme Marketplace catalog admin (replaces legacy ThemeEngine SA UX).
 * Legacy ThemeController CRUD remains under themes for archive until T9 retirement.
 */
Route::middleware('super_admin:owner')->group(function (): void {
    Route::get('catalog-themes', [CatalogThemeController::class, 'index']);
    Route::get('catalog-themes/{id}', [CatalogThemeController::class, 'show'])->whereNumber('id');
    Route::post('catalog-themes/publish', [CatalogThemeController::class, 'publish']);
    Route::post('catalog-themes/publish-reference', [CatalogThemeController::class, 'publishReference']);
});
