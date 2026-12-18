<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Models\CatalogTheme;
use App\Services\StorefrontThemes\ThemeMarketplaceService;
use Illuminate\Console\Command;
use Throwable;

/**
 * Ensures the MUQTAREN Classic free catalog theme is published (idempotent).
 */
class PublishReferenceStorefrontThemeCommand extends Command
{
    protected $signature = 'storefront-themes:publish-reference
                            {--force : Re-publish even if a platform default already exists}';

    protected $description = 'Publish the in-repo MUQTAREN Classic Storefront Theme Package as the free platform default';

    public function handle(ThemeMarketplaceService $marketplace): int
    {
        $existing = CatalogTheme::query()
            ->where('is_platform_default', true)
            ->where('status', CatalogTheme::STATUS_PUBLISHED)
            ->first();

        if ($existing && ! $this->option('force')) {
            $this->info("Platform default catalog theme already published: {$existing->handle} (#{$existing->id})");

            return self::SUCCESS;
        }

        try {
            $catalog = $marketplace->publishReferenceFreeTheme();
        } catch (Throwable $e) {
            $this->error('Failed to publish reference theme: '.$e->getMessage());

            return self::FAILURE;
        }

        $this->info("Published catalog theme {$catalog->handle} (#{$catalog->id}) as free platform default.");

        return self::SUCCESS;
    }
}
