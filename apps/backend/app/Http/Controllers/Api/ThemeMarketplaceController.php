<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CatalogTheme;
use App\Models\ThemeEntitlement;
use App\Models\ThemeInstance;
use App\Services\StorefrontThemes\ThemeMarketplaceService;
use App\Services\StorefrontThemes\ThemePackageRejectedException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Throwable;

class ThemeMarketplaceController extends Controller
{
    public function __construct(
        private readonly ThemeMarketplaceService $marketplace,
    ) {}

    public function catalog(): JsonResponse
    {
        $themes = CatalogTheme::query()
            ->with('currentPackageVersion')
            ->where('status', CatalogTheme::STATUS_PUBLISHED)
            ->orderByDesc('id')
            ->get(['id', 'handle', 'name', 'description', 'pricing_model', 'cover_path', 'author_label', 'is_platform_default', 'current_package_version_id', 'published_at']);

        return response()->json(['data' => $themes]);
    }

    public function installFree(Request $request, int $catalogThemeId): JsonResponse
    {
        $tenantId = $this->tenantIdOrFail($request);
        $catalog = CatalogTheme::query()->findOrFail($catalogThemeId);

        try {
            $instance = $this->marketplace->installFree($tenantId, $catalog);
        } catch (Throwable $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }

        return response()->json(['data' => $instance], 201);
    }

    public function customUpload(Request $request): JsonResponse
    {
        $tenantId = $this->tenantIdOrFail($request);
        $validated = $request->validate([
            'package' => ['required', 'file', 'mimes:zip', 'max:25600'],
            'name' => ['nullable', 'string', 'max:255'],
        ]);

        $tmp = $request->file('package')->getRealPath();
        if ($tmp === false) {
            return response()->json(['message' => 'Unable to read uploaded package.'], 422);
        }

        try {
            $instance = $this->marketplace->installCustomUpload($tenantId, $tmp, $validated['name'] ?? null);
        } catch (ThemePackageRejectedException $e) {
            return response()->json([
                'message' => 'Package rejected.',
                'errors' => $e->result->toArray()['errors'],
            ], 422);
        } catch (Throwable $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }

        return response()->json(['data' => $instance], 201);
    }

    public function instances(Request $request): JsonResponse
    {
        $tenantId = $this->tenantIdOrFail($request);
        $rows = ThemeInstance::query()
            ->withoutGlobalScopes()
            ->with(['entitlement', 'packageVersion'])
            ->where('tenant_id', $tenantId)
            ->orderByDesc('id')
            ->get();

        return response()->json(['data' => $rows]);
    }

    public function activate(Request $request, int $instanceId): JsonResponse
    {
        $tenantId = $this->tenantIdOrFail($request);
        $instance = ThemeInstance::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->findOrFail($instanceId);

        $entitlement = ThemeEntitlement::query()->withoutGlobalScopes()->find($instance->entitlement_id);
        if (! $entitlement || ! $entitlement->isUsable()) {
            return response()->json(['message' => 'Theme entitlement is not usable.'], 422);
        }

        return response()->json(['data' => $instance->activate()]);
    }

    public function updateDraft(Request $request, int $instanceId): JsonResponse
    {
        $tenantId = $this->tenantIdOrFail($request);
        $validated = $request->validate([
            'draft_overrides' => ['required', 'array'],
        ]);

        $instance = ThemeInstance::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->findOrFail($instanceId);

        $instance->forceFill([
            'draft_overrides' => $validated['draft_overrides'],
        ])->save();

        return response()->json(['data' => $instance->refresh()]);
    }

    public function publish(Request $request, int $instanceId): JsonResponse
    {
        $tenantId = $this->tenantIdOrFail($request);
        $instance = ThemeInstance::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->findOrFail($instanceId);

        return response()->json(['data' => $instance->publishDraft()]);
    }

    public function previewToken(Request $request, int $instanceId): JsonResponse
    {
        $tenantId = $this->tenantIdOrFail($request);
        $instance = ThemeInstance::query()
            ->withoutGlobalScopes()
            ->where('tenant_id', $tenantId)
            ->findOrFail($instanceId);

        $ttl = (int) config('storefront_themes.preview_token_ttl', 900);
        $token = $this->marketplace->issuePreviewToken($instance, $ttl);

        return response()->json([
            'data' => [
                'token' => $token,
                'expires_in' => $ttl,
                'instance_id' => $instance->id,
            ],
        ]);
    }

    public function entitlements(Request $request): JsonResponse
    {
        $tenantId = $this->tenantIdOrFail($request);
        $rows = ThemeEntitlement::query()
            ->withoutGlobalScopes()
            ->with('catalogTheme')
            ->where('tenant_id', $tenantId)
            ->orderByDesc('id')
            ->get();

        return response()->json(['data' => $rows]);
    }

    private function tenantIdOrFail(Request $request): int
    {
        // IdentifyTenant runs before Sanctum, so prefer container/header first, then auth user.
        $attrTenant = $request->attributes->get('tenant');
        $candidates = [
            app()->bound('current_tenant_id') ? app('current_tenant_id') : null,
            config('tenant.current_id'),
            is_object($attrTenant) && isset($attrTenant->id) ? $attrTenant->id : null,
            $request->header('X-Tenant-ID'),
            $request->user()?->tenant_id,
            auth()->user()?->tenant_id,
        ];

        foreach ($candidates as $candidate) {
            $tenantId = (int) $candidate;
            if ($tenantId <= 0) {
                continue;
            }

            if (! app()->bound('current_tenant_id') || (int) app('current_tenant_id') !== $tenantId) {
                app()->instance('current_tenant_id', $tenantId);
                config(['tenant.current_id' => $tenantId]);
            }

            return $tenantId;
        }

        abort(403, 'Tenant context required.');
    }
}
