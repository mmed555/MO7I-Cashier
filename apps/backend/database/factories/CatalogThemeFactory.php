<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Models\CatalogTheme;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<CatalogTheme>
 */
class CatalogThemeFactory extends Factory
{
    protected $model = CatalogTheme::class;

    public function definition(): array
    {
        $name = fake()->unique()->words(3, true);

        return [
            'handle' => Str::slug($name).'-'.Str::lower(Str::random(4)),
            'name' => $name,
            'description' => fake()->sentence(),
            'pricing_model' => CatalogTheme::PRICING_FREE,
            'status' => CatalogTheme::STATUS_DRAFT,
            'cover_path' => 'storefront-themes/covers/'.Str::uuid().'.webp',
            'author_label' => 'MUQTAREN',
            'is_platform_default' => false,
            'current_package_version_id' => null,
            'published_at' => null,
        ];
    }

    public function published(): static
    {
        return $this->state(fn (): array => [
            'status' => CatalogTheme::STATUS_PUBLISHED,
            'published_at' => now(),
            'cover_path' => 'storefront-themes/covers/'.Str::uuid().'.webp',
        ]);
    }

    public function free(): static
    {
        return $this->state(fn (): array => [
            'pricing_model' => CatalogTheme::PRICING_FREE,
        ]);
    }

    public function subscription(): static
    {
        return $this->state(fn (): array => [
            'pricing_model' => CatalogTheme::PRICING_SUBSCRIPTION,
        ]);
    }
}
