<?php

declare(strict_types=1);

namespace App\Services\StorefrontThemes;

use App\Models\CatalogTheme;
use App\Models\ThemeEntitlement;
use App\Models\ThemeInstance;
use App\Models\ThemePackageVersion;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use InvalidArgumentException;
use RuntimeException;

final class ThemeMarketplaceService
{
    public function __construct(
        private readonly StorefrontThemePackageStorage $storage = new StorefrontThemePackageStorage,
        private readonly StorefrontThemePackageZipper $zipper = new StorefrontThemePackageZipper,
    ) {}

    /**
     * Publish a free catalog theme from an uploaded zip (SA).
     *
     * @param  array{handle?: string, name?: string, description?: string|null, pricing_model?: string, author_label?: string, is_platform_default?: bool}  $meta
     */
    public function publishCatalogFromZip(string $zipPath, array $meta = []): CatalogTheme
    {
        $pricing = $meta['pricing_model'] ?? CatalogTheme::PRICING_FREE;
        if (! in_array($pricing, [
            CatalogTheme::PRICING_FREE,
            CatalogTheme::PRICING_ONE_TIME,
            CatalogTheme::PRICING_SUBSCRIPTION,
        ], true)) {
            throw new InvalidArgumentException('Invalid pricing_model.');
        }

        return DB::transaction(function () use ($zipPath, $meta, $pricing): CatalogTheme {
            $probe = (new StorefrontThemePackageValidator)->validate($zipPath, ['require_preview_cover' => true]);
            if (! $probe->ok) {
                throw new ThemePackageRejectedException($probe);
            }

            $manifest = $probe->manifest ?? [];
            $handle = (string) ($meta['handle'] ?? $manifest['handle'] ?? '');
            $name = (string) ($meta['name'] ?? $manifest['name'] ?? $handle);
            if ($handle === '') {
                throw new InvalidArgumentException('Theme handle is required.');
            }

            $catalog = CatalogTheme::query()->firstOrNew(['handle' => $handle]);
            $catalog->fill([
                'name' => $name,
                'description' => $meta['description'] ?? ($catalog->description ?? null),
                'pricing_model' => $pricing,
                'status' => CatalogTheme::STATUS_DRAFT,
                'author_label' => $meta['author_label'] ?? 'MUQTAREN',
                'is_platform_default' => (bool) ($meta['is_platform_default'] ?? $catalog->is_platform_default),
            ]);
            $catalog->save();

            $stored = $this->storage->storeCatalogPackage($catalog, $zipPath, ['require_preview_cover' => true]);
            if (! isset($stored['version'])) {
                throw new ThemePackageRejectedException($stored['validation']);
            }

            /** @var ThemePackageVersion $version */
            $version = $stored['version'];

            if (! filled($catalog->cover_path)) {
                throw new InvalidArgumentException('Catalog publish requires preview/cover art.');
            }

            $catalog->forceFill([
                'status' => CatalogTheme::STATUS_PUBLISHED,
                'current_package_version_id' => $version->id,
                'published_at' => now(),
            ])->save();

            if ($catalog->is_platform_default) {
                CatalogTheme::query()
                    ->whereKeyNot($catalog->id)
                    ->where('is_platform_default', true)
                    ->update(['is_platform_default' => false]);
            }

            return $catalog->fresh(['currentPackageVersion']);
        });
    }

    public function publishReferenceFreeTheme(): CatalogTheme
    {
        $zipPath = $this->zipper->zipReferencePackage();

        try {
            return $this->publishCatalogFromZip($zipPath, [
                'pricing_model' => CatalogTheme::PRICING_FREE,
                'is_platform_default' => true,
                'author_label' => 'MUQTAREN',
            ]);
        } finally {
            if (is_file($zipPath)) {
                @unlink($zipPath);
            }
        }
    }

    public function installFree(int $tenantId, CatalogTheme $catalog): ThemeInstance
    {
        if ($catalog->status !== CatalogTheme::STATUS_PUBLISHED) {
            throw new InvalidArgumentException('Catalog theme is not published.');
        }
        if ($catalog->pricing_model !== CatalogTheme::PRICING_FREE) {
            throw new InvalidArgumentException('Only free catalog themes can use free install.');
        }

        $packageId = $catalog->current_package_version_id;
        if (! $packageId) {
            throw new InvalidArgumentException('Catalog theme has no package version.');
        }

        return DB::transaction(function () use ($tenantId, $catalog, $packageId): ThemeInstance {
            app()->instance('current_tenant_id', $tenantId);
            config(['tenant.current_id' => $tenantId]);

            $entitlement = ThemeEntitlement::query()
                ->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('catalog_theme_id', $catalog->id)
                ->where('source', ThemeEntitlement::SOURCE_FREE_INSTALL)
                ->first();

            if (! $entitlement) {
                $entitlement = ThemeEntitlement::query()->withoutGlobalScopes()->create([
                    'tenant_id' => $tenantId,
                    'catalog_theme_id' => $catalog->id,
                    'package_version_id' => $packageId,
                    'source' => ThemeEntitlement::SOURCE_FREE_INSTALL,
                    'pricing_model' => ThemeEntitlement::PRICING_FREE,
                    'status' => ThemeEntitlement::STATUS_ACTIVE,
                ]);
            }

            $instance = ThemeInstance::query()->withoutGlobalScopes()->create([
                'tenant_id' => $tenantId,
                'entitlement_id' => $entitlement->id,
                'package_version_id' => $packageId,
                'name' => $catalog->name,
                'is_active' => false,
                'draft_overrides' => [],
                'published_overrides' => [],
            ]);

            if (! ThemeInstance::activeForTenant($tenantId)) {
                $instance->activate();
            }

            return $instance->fresh(['entitlement', 'packageVersion']);
        });
    }

    public function installCustomUpload(int $tenantId, string $zipPath, ?string $instanceName = null): ThemeInstance
    {
        return DB::transaction(function () use ($tenantId, $zipPath, $instanceName): ThemeInstance {
            app()->instance('current_tenant_id', $tenantId);
            config(['tenant.current_id' => $tenantId]);

            $stored = $this->storage->storeCustomPackage($tenantId, $zipPath, ['require_preview_cover' => false]);
            if (! isset($stored['version'])) {
                throw new ThemePackageRejectedException($stored['validation']);
            }

            /** @var ThemePackageVersion $version */
            $version = $stored['version'];
            $manifest = $version->manifest_json ?? [];

            $entitlement = ThemeEntitlement::query()->withoutGlobalScopes()->create([
                'tenant_id' => $tenantId,
                'catalog_theme_id' => null,
                'package_version_id' => $version->id,
                'source' => ThemeEntitlement::SOURCE_CUSTOM_UPLOAD,
                'pricing_model' => ThemeEntitlement::PRICING_CUSTOM,
                'status' => ThemeEntitlement::STATUS_ACTIVE,
            ]);

            $instance = ThemeInstance::query()->withoutGlobalScopes()->create([
                'tenant_id' => $tenantId,
                'entitlement_id' => $entitlement->id,
                'package_version_id' => $version->id,
                'name' => $instanceName ?: (string) ($manifest['name'] ?? 'Custom Theme'),
                'is_active' => false,
                'draft_overrides' => [],
                'published_overrides' => [],
            ]);

            if (! ThemeInstance::activeForTenant($tenantId)) {
                $instance->activate();
            }

            return $instance->fresh(['entitlement', 'packageVersion']);
        });
    }

    /**
     * Grant paid entitlement from webhook (idempotent by external reference on entitlement row).
     */
    public function grantPaidEntitlement(
        int $tenantId,
        CatalogTheme $catalog,
        string $source,
        string $pricingModel,
        ?string $externalSubscriptionId = null,
        ?\DateTimeInterface $periodEnd = null,
    ): ThemeEntitlement {
        if (! in_array($pricingModel, [ThemeEntitlement::PRICING_ONE_TIME, ThemeEntitlement::PRICING_SUBSCRIPTION], true)) {
            throw new InvalidArgumentException('Paid grant requires one_time or subscription pricing.');
        }

        return DB::transaction(function () use ($tenantId, $catalog, $source, $pricingModel, $externalSubscriptionId, $periodEnd): ThemeEntitlement {
            $query = ThemeEntitlement::query()->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('catalog_theme_id', $catalog->id)
                ->where('pricing_model', $pricingModel);

            if ($externalSubscriptionId) {
                $existing = (clone $query)->where('external_subscription_id', $externalSubscriptionId)->first();
                if ($existing) {
                    return $existing;
                }
            }

            $entitlement = $query->first();
            if ($entitlement) {
                $entitlement->forceFill([
                    'status' => ThemeEntitlement::STATUS_ACTIVE,
                    'package_version_id' => $catalog->current_package_version_id,
                    'external_subscription_id' => $externalSubscriptionId ?? $entitlement->external_subscription_id,
                    'current_period_start' => now(),
                    'current_period_end' => $periodEnd,
                    'grace_period_expires_at' => null,
                ])->save();

                return $entitlement->refresh();
            }

            return ThemeEntitlement::query()->withoutGlobalScopes()->create([
                'tenant_id' => $tenantId,
                'catalog_theme_id' => $catalog->id,
                'package_version_id' => $catalog->current_package_version_id,
                'source' => $source,
                'pricing_model' => $pricingModel,
                'status' => ThemeEntitlement::STATUS_ACTIVE,
                'external_subscription_id' => $externalSubscriptionId,
                'current_period_start' => now(),
                'current_period_end' => $periodEnd,
            ]);
        });
    }

    /**
     * After grace: deactivate lapsed active Instance and activate newest free/default entitled Instance.
     * Does NOT suspend Tenant SaaS.
     */
    public function fallbackAfterThemeLapse(int $tenantId, ThemeEntitlement $lapsed): ?ThemeInstance
    {
        return DB::transaction(function () use ($tenantId, $lapsed): ?ThemeInstance {
            $lapsed->forceFill(['status' => ThemeEntitlement::STATUS_EXPIRED])->save();

            $active = ThemeInstance::activeForTenant($tenantId);
            if ($active && (int) $active->entitlement_id === (int) $lapsed->id) {
                $active->deactivate();
            }

            $fallbackEntitlement = ThemeEntitlement::query()->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->whereIn('pricing_model', [ThemeEntitlement::PRICING_FREE, ThemeEntitlement::PRICING_CUSTOM])
                ->where('status', ThemeEntitlement::STATUS_ACTIVE)
                ->orderByDesc('id')
                ->first();

            if (! $fallbackEntitlement) {
                $defaultCatalog = CatalogTheme::query()
                    ->where('is_platform_default', true)
                    ->where('status', CatalogTheme::STATUS_PUBLISHED)
                    ->first();
                if ($defaultCatalog) {
                    return $this->installFree($tenantId, $defaultCatalog);
                }

                return null;
            }

            $instance = ThemeInstance::query()->withoutGlobalScopes()
                ->where('tenant_id', $tenantId)
                ->where('entitlement_id', $fallbackEntitlement->id)
                ->orderByDesc('id')
                ->first();

            if (! $instance) {
                $instance = ThemeInstance::query()->withoutGlobalScopes()->create([
                    'tenant_id' => $tenantId,
                    'entitlement_id' => $fallbackEntitlement->id,
                    'package_version_id' => $fallbackEntitlement->package_version_id,
                    'name' => 'Fallback Theme',
                    'is_active' => false,
                    'draft_overrides' => [],
                    'published_overrides' => [],
                ]);
            }

            return $instance->activate();
        });
    }

    public function issuePreviewToken(ThemeInstance $instance, int $ttlSeconds = 900): string
    {
        $token = Str::random(48);
        Cache::put($this->previewCacheKey($token), [
            'tenant_id' => (int) $instance->tenant_id,
            'instance_id' => (int) $instance->id,
        ], $ttlSeconds);

        return $token;
    }

    public function resolvePreviewInstance(?string $token): ?ThemeInstance
    {
        if (! $token) {
            return null;
        }
        $payload = Cache::get($this->previewCacheKey($token));
        if (! is_array($payload)) {
            return null;
        }

        return ThemeInstance::query()->withoutGlobalScopes()->find($payload['instance_id'] ?? null);
    }

    /**
     * @return array{instance: ThemeInstance|null, mode: string, package: array<string, mixed>|null, overrides: array<string, mixed>, index: array<string, mixed>|null}
     */
    public function resolveStorefrontTheme(int $tenantId, ?string $previewToken = null): array
    {
        $previewInstance = $this->resolvePreviewInstance($previewToken);
        if ($previewInstance && (int) $previewInstance->tenant_id === $tenantId) {
            return $this->buildThemePayload($previewInstance, 'draft');
        }

        $active = ThemeInstance::activeForTenant($tenantId);
        if (! $active) {
            return [
                'instance' => null,
                'mode' => 'none',
                'package' => null,
                'overrides' => [],
                'index' => null,
            ];
        }

        return $this->buildThemePayload($active, 'published');
    }

    /**
     * @return array{instance: ThemeInstance, mode: string, package: array<string, mixed>|null, overrides: array<string, mixed>, index: array<string, mixed>|null}
     */
    private function buildThemePayload(ThemeInstance $instance, string $mode): array
    {
        $package = ThemePackageVersion::query()->withoutGlobalScopes()->find($instance->package_version_id);
        $overrides = $mode === 'draft'
            ? ($instance->draft_overrides ?? [])
            : ($instance->published_overrides ?? []);

        $index = null;
        if ($package) {
            $index = $this->storage->readPackageJson($package->storage_path, 'templates/index.json');
        }

        return [
            'instance' => $instance,
            'mode' => $mode,
            'package' => $package?->manifest_json,
            'overrides' => is_array($overrides) ? $overrides : [],
            'index' => $index,
            'storage_path' => $package?->storage_path,
            'package_version_id' => $package?->id,
        ];
    }

    private function previewCacheKey(string $token): string
    {
        return 'storefront_theme_preview:'.$token;
    }
}
