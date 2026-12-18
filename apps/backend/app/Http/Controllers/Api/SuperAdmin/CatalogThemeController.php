<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\SuperAdmin;

use App\Http\Controllers\Controller;
use App\Models\CatalogTheme;
use App\Services\StorefrontThemes\ThemeMarketplaceService;
use App\Services\StorefrontThemes\ThemePackageRejectedException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Throwable;

class CatalogThemeController extends Controller
{
    public function __construct(
        private readonly ThemeMarketplaceService $marketplace,
    ) {}

    public function index(): JsonResponse
    {
        $themes = CatalogTheme::query()
            ->with('currentPackageVersion')
            ->orderByDesc('id')
            ->get();

        return response()->json(['data' => $themes]);
    }

    public function show(int $id): JsonResponse
    {
        $theme = CatalogTheme::query()->with('currentPackageVersion', 'packageVersions')->findOrFail($id);

        return response()->json(['data' => $theme]);
    }

    public function publish(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'package' => ['required', 'file', 'mimes:zip', 'max:25600'],
            'handle' => ['nullable', 'string', 'max:100'],
            'name' => ['nullable', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'pricing_model' => ['nullable', Rule::in([
                CatalogTheme::PRICING_FREE,
                CatalogTheme::PRICING_ONE_TIME,
                CatalogTheme::PRICING_SUBSCRIPTION,
            ])],
            'is_platform_default' => ['nullable', 'boolean'],
            'author_label' => ['nullable', 'string', 'max:120'],
        ]);

        $uploaded = $request->file('package');
        $tmp = $uploaded->getRealPath();
        if ($tmp === false) {
            return response()->json(['message' => 'Unable to read uploaded package.'], 422);
        }

        try {
            $catalog = $this->marketplace->publishCatalogFromZip($tmp, [
                'handle' => $validated['handle'] ?? null,
                'name' => $validated['name'] ?? null,
                'description' => $validated['description'] ?? null,
                'pricing_model' => $validated['pricing_model'] ?? CatalogTheme::PRICING_FREE,
                'is_platform_default' => (bool) ($validated['is_platform_default'] ?? false),
                'author_label' => $validated['author_label'] ?? 'MUQTAREN',
            ]);
        } catch (ThemePackageRejectedException $e) {
            return response()->json([
                'message' => 'Package rejected.',
                'errors' => $e->result->toArray()['errors'],
            ], 422);
        } catch (Throwable $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }

        return response()->json(['data' => $catalog], 201);
    }

    public function publishReference(): JsonResponse
    {
        try {
            $catalog = $this->marketplace->publishReferenceFreeTheme();
        } catch (ThemePackageRejectedException $e) {
            return response()->json([
                'message' => 'Reference package rejected.',
                'errors' => $e->result->toArray()['errors'],
            ], 422);
        } catch (Throwable $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }

        return response()->json(['data' => $catalog], 201);
    }
}
