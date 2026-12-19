<?php

use App\Http\Controllers\Api\SuperAdmin\GuidedTourController;
use Illuminate\Support\Facades\Route;

// Read access for platform owner & support; write mutations strictly for owner
Route::middleware('super_admin:owner,support')->group(function () {
    Route::get('tours', [GuidedTourController::class, 'index']);
    Route::get('tours/{id}', [GuidedTourController::class, 'show'])->whereNumber('id');
});

Route::middleware('super_admin:owner')->group(function () {
    Route::post('tours', [GuidedTourController::class, 'store']);
    Route::put('tours/{id}', [GuidedTourController::class, 'update'])->whereNumber('id');
    Route::patch('tours/{id}', [GuidedTourController::class, 'update'])->whereNumber('id');
    Route::post('tours/{id}/toggle', [GuidedTourController::class, 'toggleActive'])->whereNumber('id');
    Route::post('tours/{id}/bump-version', [GuidedTourController::class, 'bumpVersion'])->whereNumber('id');
    Route::delete('tours/{id}', [GuidedTourController::class, 'destroy'])->whereNumber('id');
});
