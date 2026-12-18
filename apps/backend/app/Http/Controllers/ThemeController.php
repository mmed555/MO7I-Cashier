<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Models\SystemSetting;
use App\Models\Theme;
use App\Services\AuditLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ThemeController extends Controller
{
    public function __construct(
        private readonly AuditLogService $auditLogService,
    ) {}

    public function index(): JsonResponse
    {
        return response()->json(Theme::orderBy('id')->get());
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'is_default' => ['sometimes', 'boolean'],
            'properties' => ['required', 'array'],
        ]);

        $theme = DB::transaction(function () use ($validated): Theme {
            $isDefault = (bool) ($validated['is_default'] ?? false);
            if ($isDefault) {
                Theme::where('is_default', true)->update(['is_default' => false]);
            }

            return Theme::create([
                'name' => $validated['name'],
                'is_default' => $isDefault,
                'properties' => $validated['properties'],
            ]);
        });

        if ($request->user()) {
            $this->auditLogService->record(
                action: 'theme.created',
                actor: $request->user(),
                targetType: 'theme',
                targetId: $theme->id,
                metadata: [
                    'name' => $theme->name,
                    'is_default' => (bool) $theme->is_default,
                ],
                request: $request,
            );
        }

        return response()->json($theme, 201);
    }

    public function show(int $id): JsonResponse
    {
        return response()->json(Theme::findOrFail($id));
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $theme = Theme::findOrFail($id);

        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:255'],
            'is_default' => ['sometimes', 'boolean'],
            'properties' => ['sometimes', 'required', 'array'],
        ]);

        DB::transaction(function () use ($theme, $validated): void {
            if (! empty($validated['is_default'])) {
                Theme::where('id', '!=', $theme->id)
                    ->where('is_default', true)
                    ->update(['is_default' => false]);
            }

            $theme->update($validated);
        });

        if ($request->user()) {
            $this->auditLogService->record(
                action: 'theme.updated',
                actor: $request->user(),
                targetType: 'theme',
                targetId: $theme->id,
                metadata: [
                    'name' => $theme->name,
                    'is_default' => (bool) $theme->is_default,
                ],
                request: $request,
            );
        }

        return response()->json($theme->fresh());
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $theme = Theme::findOrFail($id);
        $snapshot = [
            'id' => $theme->id,
            'name' => $theme->name,
        ];

        $theme->delete();

        if ($request->user()) {
            $this->auditLogService->record(
                action: 'theme.deleted',
                actor: $request->user(),
                targetType: 'theme',
                targetId: $snapshot['id'],
                metadata: $snapshot,
                request: $request,
            );
        }

        return response()->json(null, 204);
    }

    /**
     * Legacy ThemeEngine active theme.
     *
     * Deprecated for Admin/POS/SA chrome theming (ADR 0024 / issue #107).
     * Web ThemeProvider no longer applies this response to document CSS.
     * Kept for SuperAdmin themes CRUD / callers until Marketplace (#115) retires the stub.
     */
    public function active(): JsonResponse
    {
        $activeThemeId = SystemSetting::where('setting_key', 'active_theme_id')->value('setting_value');
        if ($activeThemeId && is_numeric($activeThemeId)) {
            $theme = Theme::find((int) $activeThemeId);
            if ($theme) {
                return response()->json($theme);
            }
        }

        $defaultTheme = Theme::where('is_default', true)->first() ?? Theme::orderBy('id')->first();

        return response()->json($defaultTheme);
    }
}
