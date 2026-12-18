<?php

declare(strict_types=1);

namespace App\Services\MediaSearch;

use App\Models\ImageSearchLog;
use App\Models\SharedProductMedia;
use App\Models\SystemSetting;
use App\Models\Tenant;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

final class ProductImageSearchService
{
    private const MIN_FREE_RESULTS_BEFORE_PAID_FALLBACK = 6;
    private const SERPER_CACHE_HOURS = 24;

    public function __construct(
        private readonly MediaSearchSettingsService $tenantSettings,
        private readonly ImageSearchPlanGate $planGate,
    ) {}

    /**
     * Execute Waterfall product image search:
     * 1. Shared Muqtarin Catalog (`shared_product_media`) — instant & free
     * 2. Open Food Facts — free grocery/cosmetics database
     * 3. Serper Google Images — 24h cached, tenant BYOK or plan-quota platform key
     *
     * @return array<string, mixed>
     */
    public function search(
        int $tenantId,
        ?int $userId,
        string $query,
        ?string $unit = null,
        ?string $barcode = null,
        bool $packshot = true,
        bool $forceWeb = false,
    ): array {
        $cleanQuery = trim($query);
        $cleanUnit = $unit !== null && trim($unit) !== '' ? trim($unit) : null;
        $cleanBarcode = $barcode !== null && trim($barcode) !== '' ? trim($barcode) : null;

        $searchPhrase = $cleanQuery;
        if ($cleanUnit !== null && ! str_contains(mb_strtolower($cleanQuery), mb_strtolower($cleanUnit))) {
            $searchPhrase = trim($cleanQuery . ' ' . $cleanUnit);
        }

        $results = [];
        $seenUrls = [];
        $sourcesUsed = [];

        // Tier 1: Shared Muqtarin Media Library
        $sharedResults = $this->searchSharedLibrary($cleanQuery, $cleanUnit, $cleanBarcode);
        foreach ($sharedResults as $item) {
            $this->appendUniqueResult($results, $seenUrls, $item);
        }
        if ($sharedResults !== []) {
            $sourcesUsed[] = 'shared_library';
            $this->logSearch($tenantId, $userId, $searchPhrase, $cleanUnit, 'shared_library', 'free', false, count($sharedResults));
        }

        // Tier 2: Open Food Facts (free)
        $offResults = $this->searchOpenFoodFacts($cleanQuery, $cleanBarcode);
        foreach ($offResults as $item) {
            $this->appendUniqueResult($results, $seenUrls, $item);
        }
        if ($offResults !== []) {
            $sourcesUsed[] = 'open_food_facts';
            $this->logSearch($tenantId, $userId, $searchPhrase, $cleanUnit, 'open_food_facts', 'free', false, count($offResults));
        }

        // Tier 3: Serper Google Images fallback (or forced web search)
        $tenant = Tenant::find($tenantId);
        $tenantSerperKey = $this->tenantSettings->decryptedTenantSerperKey($tenant);
        $platformSerperKey = trim((string) (SystemSetting::getDecrypted('serper_api_key', config('services.serper.api_key')) ?? ''));

        $activeKeySource = $tenantSerperKey !== null
            ? 'tenant'
            : ($platformSerperKey !== '' ? 'platform' : 'none');

        $activeKey = $tenantSerperKey ?? ($platformSerperKey !== '' ? $platformSerperKey : null);
        $quotaStatus = $this->planGate->platformQuotaStatus($tenantId);
        $webSearchSkippedReason = null;

        $needsFallback = $forceWeb || count($results) < self::MIN_FREE_RESULTS_BEFORE_PAID_FALLBACK;
        if ($needsFallback && $searchPhrase !== '') {
            if ($activeKey === null) {
                $webSearchSkippedReason = 'NO_PROVIDER_KEY';
            } else {
                $serperQuery = $this->buildSerperQuery($searchPhrase, $packshot);
                $cacheKey = 'media_search:serper:' . sha1(mb_strtolower($serperQuery));
                $cachedPayload = Cache::get($cacheKey);

                if (is_array($cachedPayload)) {
                    $serperResults = $cachedPayload;
                    foreach ($serperResults as $item) {
                        $this->appendUniqueResult($results, $seenUrls, $item);
                    }
                    if ($serperResults !== []) {
                        $sourcesUsed[] = 'serper';
                    }
                    $this->logSearch($tenantId, $userId, $searchPhrase, $cleanUnit, 'serper', $activeKeySource, true, count($serperResults));
                } elseif ($activeKeySource === 'platform' && $quotaStatus['limit_reached']) {
                    $webSearchSkippedReason = 'QUOTA_EXCEEDED';
                } else {
                    $serperResults = $this->searchSerperImages($activeKey, $serperQuery);
                    if ($serperResults !== null) {
                        Cache::put($cacheKey, $serperResults, now()->addHours(self::SERPER_CACHE_HOURS));
                        foreach ($serperResults as $item) {
                            $this->appendUniqueResult($results, $seenUrls, $item);
                        }
                        if ($serperResults !== []) {
                            $sourcesUsed[] = 'serper';
                        }
                        $this->logSearch($tenantId, $userId, $searchPhrase, $cleanUnit, 'serper', $activeKeySource, false, count($serperResults));
                        if ($activeKeySource === 'platform') {
                            $quotaStatus = $this->planGate->platformQuotaStatus($tenantId);
                        }
                    } else {
                        $webSearchSkippedReason = 'PROVIDER_UNAVAILABLE';
                    }
                }
            }
        }

        // Prioritize crisp product images >= 300px over tiny thumbnails while keeping source priority
        usort($results, static function (array $a, array $b): int {
            if ($a['is_low_res'] !== $b['is_low_res']) {
                return $a['is_low_res'] ? 1 : -1;
            }

            return 0;
        });

        return [
            'query' => $searchPhrase,
            'packshot' => $packshot,
            'results' => array_slice($results, 0, 24),
            'sources_used' => array_values(array_unique($sourcesUsed)),
            'web_search_skipped_reason' => $webSearchSkippedReason,
            'quota' => [
                'key_source' => $activeKeySource,
                'tenant_configured' => $tenantSerperKey !== null,
                'platform_configured' => $platformSerperKey !== '',
                'used' => $quotaStatus['used'],
                'limit' => $activeKeySource === 'tenant' ? null : $quotaStatus['limit'],
                'remaining' => $activeKeySource === 'tenant' ? null : $quotaStatus['remaining'],
                'limit_reached' => $activeKeySource === 'tenant' ? false : $quotaStatus['limit_reached'],
            ],
        ];
    }

    public function recordSharedSelection(
        string $productName,
        ?string $unitName,
        ?string $barcode,
        string $imageUrl,
        ?string $thumbnailUrl,
        ?int $width,
        ?int $height,
        string $source = 'shared_catalog',
    ): void {
        $cleanTitle = trim($productName);
        if ($cleanTitle === '' && ($barcode === null || trim($barcode) === '')) {
            return;
        }

        $normalized = self::normalizeSearchText($cleanTitle);
        $cleanUnit = $unitName !== null && trim($unitName) !== '' ? trim($unitName) : null;
        $cleanBarcode = $barcode !== null && trim($barcode) !== '' ? trim($barcode) : null;
        $hash = hash('sha256', trim($imageUrl) . '|' . ($cleanBarcode ?? '') . '|' . $normalized);

        $existing = SharedProductMedia::where('source_hash', $hash)->first();
        if ($existing) {
            $existing->increment('usage_count');
            $existing->last_used_at = now();
            if ($width && ! $existing->width) {
                $existing->width = $width;
            }
            if ($height && ! $existing->height) {
                $existing->height = $height;
            }
            $existing->save();

            return;
        }

        SharedProductMedia::create([
            'barcode' => $cleanBarcode,
            'normalized_name' => $normalized !== '' ? $normalized : ($cleanBarcode ?? 'product'),
            'title' => $cleanTitle !== '' ? mb_substr($cleanTitle, 0, 250) : ($cleanBarcode ?? 'Product'),
            'unit_name' => $cleanUnit,
            'image_url' => mb_substr($imageUrl, 0, 1024),
            'thumbnail_url' => $thumbnailUrl ? mb_substr($thumbnailUrl, 0, 1024) : null,
            'width' => $width,
            'height' => $height,
            'source' => mb_substr($source, 0, 50),
            'source_hash' => $hash,
            'usage_count' => 1,
            'last_used_at' => now(),
        ]);
    }

    public static function normalizeSearchText(string $text): string
    {
        $clean = mb_strtolower(trim($text));
        // Strip Arabic tashkeel / diacritics
        $clean = preg_replace('/[\x{064B}-\x{065F}\x{0670}\x{0640}]/u', '', $clean) ?? $clean;
        // Normalize Arabic letter variants
        $clean = str_replace(['أ', 'إ', 'آ', 'ٱ'], 'ا', $clean);
        $clean = str_replace('ة', 'ه', $clean);
        $clean = str_replace('ى', 'ي', $clean);
        $clean = preg_replace('/[^\p{L}\p{N}\s]+/u', ' ', $clean) ?? $clean;
        $clean = preg_replace('/\s+/u', ' ', $clean) ?? $clean;

        return trim($clean);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function searchSharedLibrary(string $query, ?string $unit, ?string $barcode): array
    {
        $items = collect();

        if ($barcode !== null) {
            $barcodeMatches = SharedProductMedia::where('barcode', $barcode)
                ->orderByDesc('usage_count')
                ->limit(6)
                ->get();
            $items = $items->merge($barcodeMatches);
        }

        $normalized = self::normalizeSearchText($query);
        $tokens = array_values(array_filter(
            explode(' ', $normalized),
            static fn (string $t): bool => mb_strlen($t) >= 2,
        ));

        if ($tokens !== []) {
            $tokenQuery = SharedProductMedia::query();
            foreach (array_slice($tokens, 0, 4) as $token) {
                $tokenQuery->where('normalized_name', 'like', '%' . $token . '%');
            }
            $nameMatches = $tokenQuery->orderByDesc('usage_count')->limit(8)->get();
            $items = $items->merge($nameMatches);
        }

        return $items
            ->unique('id')
            ->sortByDesc(function (SharedProductMedia $row) use ($unit, $barcode): int {
                $score = (int) $row->usage_count;
                if ($barcode !== null && $row->barcode === $barcode) {
                    $score += 10000;
                }
                if ($unit !== null && $row->unit_name !== null && mb_strtolower($row->unit_name) === mb_strtolower($unit)) {
                    $score += 1000;
                }

                return $score;
            })
            ->take(8)
            ->map(function (SharedProductMedia $row): array {
                return $this->formatCandidate(
                    url: $row->image_url,
                    thumbnailUrl: $row->thumbnail_url ?: $row->image_url,
                    title: $row->title,
                    width: $row->width,
                    height: $row->height,
                    source: 'shared_library',
                    sourceLabelAr: 'مكتبة مقترن',
                    sourceDomain: 'مكتبة مقترن المشتركة',
                );
            })
            ->values()
            ->all();
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function searchOpenFoodFacts(string $query, ?string $barcode): array
    {
        $candidates = [];

        if ($barcode !== null && preg_match('/^\d{6,14}$/', $barcode) === 1) {
            try {
                $res = Http::timeout(4)
                    ->connectTimeout(2)
                    ->withHeaders(['User-Agent' => 'MuqtarinCashier/1.0 (support@muqtaren.com)'])
                    ->get("https://world.openfoodfacts.org/api/v2/product/{$barcode}.json", [
                        'fields' => 'product_name,product_name_ar,image_front_url,image_url,image_front_small_url',
                    ]);
                if ($res->successful()) {
                    $product = $res->json('product');
                    if (is_array($product)) {
                        $img = $product['image_front_url'] ?? $product['image_url'] ?? null;
                        if (is_string($img) && $img !== '') {
                            $candidates[] = $this->formatCandidate(
                                url: $img,
                                thumbnailUrl: is_string($product['image_front_small_url'] ?? null) ? $product['image_front_small_url'] : $img,
                                title: (string) ($product['product_name_ar'] ?? $product['product_name'] ?? $barcode),
                                width: null,
                                height: null,
                                source: 'open_food_facts',
                                sourceLabelAr: 'Open Food Facts',
                                sourceDomain: 'world.openfoodfacts.org',
                            );
                        }
                    }
                }
            } catch (\Throwable) {
                // Fail-open so upstream outages do not block local or Serper results
            }
        }

        if ($query !== '') {
            try {
                $res = Http::timeout(5)
                    ->connectTimeout(2)
                    ->withHeaders(['User-Agent' => 'MuqtarinCashier/1.0 (support@muqtaren.com)'])
                    ->get('https://world.openfoodfacts.org/cgi/search.pl', [
                        'search_terms' => $query,
                        'search_simple' => 1,
                        'action' => 'process',
                        'json' => 1,
                        'page_size' => 8,
                        'fields' => 'product_name,product_name_ar,image_front_url,image_url,image_front_small_url',
                    ]);
                if ($res->successful()) {
                    $products = $res->json('products');
                    if (is_array($products)) {
                        foreach ($products as $product) {
                            if (! is_array($product)) {
                                continue;
                            }
                            $img = $product['image_front_url'] ?? $product['image_url'] ?? null;
                            if (! is_string($img) || $img === '') {
                                continue;
                            }
                            $candidates[] = $this->formatCandidate(
                                url: $img,
                                thumbnailUrl: is_string($product['image_front_small_url'] ?? null) ? $product['image_front_small_url'] : $img,
                                title: (string) ($product['product_name_ar'] ?? $product['product_name'] ?? $query),
                                width: null,
                                height: null,
                                source: 'open_food_facts',
                                sourceLabelAr: 'Open Food Facts',
                                sourceDomain: 'world.openfoodfacts.org',
                            );
                        }
                    }
                }
            } catch (\Throwable) {
                // Fail-open
            }
        }

        return $candidates;
    }

    /**
     * @return array<int, array<string, mixed>>|null
     */
    private function searchSerperImages(string $apiKey, string $serperQuery): ?array
    {
        $baseUrl = rtrim((string) config('services.serper.base_url', 'https://google.serper.dev'), '/');

        try {
            $res = Http::timeout(8)
                ->connectTimeout(3)
                ->withHeaders([
                    'X-API-KEY' => $apiKey,
                    'Content-Type' => 'application/json',
                ])
                ->post($baseUrl . '/images', [
                    'q' => $serperQuery,
                    'num' => 12,
                    'hl' => 'ar',
                    'safe' => 'active',
                ]);

            if (! $res->successful()) {
                return null;
            }

            $images = $res->json('images');
            if (! is_array($images)) {
                return [];
            }

            $results = [];
            foreach ($images as $img) {
                if (! is_array($img)) {
                    continue;
                }
                $imageUrl = (string) ($img['imageUrl'] ?? '');
                if ($imageUrl === '' || ! preg_match('#^https?://#i', $imageUrl)) {
                    continue;
                }
                $thumbUrl = (string) ($img['thumbnailUrl'] ?? $imageUrl);
                $width = isset($img['imageWidth']) && is_numeric($img['imageWidth']) ? (int) $img['imageWidth'] : null;
                $height = isset($img['imageHeight']) && is_numeric($img['imageHeight']) ? (int) $img['imageHeight'] : null;

                $results[] = $this->formatCandidate(
                    url: $imageUrl,
                    thumbnailUrl: $thumbUrl !== '' ? $thumbUrl : $imageUrl,
                    title: (string) ($img['title'] ?? $serperQuery),
                    width: $width,
                    height: $height,
                    source: 'serper',
                    sourceLabelAr: 'بحث الويب',
                    sourceDomain: (string) ($img['domain'] ?? (parse_url($imageUrl, PHP_URL_HOST) ?: 'web')),
                );
            }

            return $results;
        } catch (\Throwable) {
            return null;
        }
    }

    private function buildSerperQuery(string $phrase, bool $packshot): string
    {
        if (! $packshot) {
            return $phrase;
        }

        // If query is mainly Arabic, append Arabic packshot hint; otherwise English packshot hint
        $hasArabic = preg_match('/\p{Arabic}/u', $phrase) === 1;

        return $hasArabic ? "{$phrase} منتج عبوة خلفية بيضاء" : "{$phrase} product packshot white background";
    }

    /**
     * @return array<string, mixed>
     */
    private function formatCandidate(
        string $url,
        string $thumbnailUrl,
        string $title,
        ?int $width,
        ?int $height,
        string $source,
        string $sourceLabelAr,
        string $sourceDomain,
    ): array {
        $isLowRes = ($width !== null && $width > 0 && $width < 300)
            || ($height !== null && $height > 0 && $height < 300);

        return [
            'url' => $url,
            'thumbnail_url' => $thumbnailUrl,
            'title' => $title,
            'width' => $width,
            'height' => $height,
            'is_low_res' => $isLowRes,
            'source' => $source,
            'source_label_ar' => $sourceLabelAr,
            'source_domain' => $sourceDomain,
        ];
    }

    /**
     * @param  array<int, array<string, mixed>>  $results
     * @param  array<string, bool>  $seenUrls
     * @param  array<string, mixed>  $item
     */
    private function appendUniqueResult(array &$results, array &$seenUrls, array $item): void
    {
        $key = trim((string) ($item['url'] ?? ''));
        if ($key === '' || isset($seenUrls[$key])) {
            return;
        }

        $seenUrls[$key] = true;
        $results[] = $item;
    }

    private function logSearch(
        int $tenantId,
        ?int $userId,
        string $query,
        ?string $unitName,
        string $provider,
        string $keySource,
        bool $cacheHit,
        int $resultsCount,
    ): void {
        ImageSearchLog::create([
            'tenant_id' => $tenantId,
            'user_id' => $userId,
            'query' => mb_substr($query, 0, 250),
            'unit_name' => $unitName !== null ? mb_substr($unitName, 0, 95) : null,
            'provider' => $provider,
            'key_source' => $keySource,
            'cache_hit' => $cacheHit,
            'results_count' => $resultsCount,
            'created_at' => now(),
        ]);
    }
}
