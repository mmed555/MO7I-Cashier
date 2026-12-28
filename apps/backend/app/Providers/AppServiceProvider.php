<?php

namespace App\Providers;

use App\Services\Printing\Contracts\PdfRendererInterface;
use App\Services\Printing\PdfRendererManager;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->singleton(PdfRendererInterface::class, PdfRendererManager::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        //
    }
}
