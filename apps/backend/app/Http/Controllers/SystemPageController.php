<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Models\SystemPage;
use App\Models\Tenant;
use App\Services\AuditLogService;
use App\Services\QuotaGuardService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SystemPageController extends Controller
{
    public function __construct(
        private readonly QuotaGuardService $quotaGuard,
        private readonly AuditLogService $auditLogService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        if ($request->has('page_key')) {
            $page = SystemPage::where('page_key', (string) $request->query('page_key'))
                ->with(['actions', 'section'])
                ->first();

            if ($page) {
                $this->attachFeatureAccess($page, $request);
            }

            return response()->json($page ? [$page] : []);
        }

        if ($request->query('tree') === 'true') {
            $pages = SystemPage::whereNull('parent_id')
                ->with(['children.children', 'actions', 'section'])
                ->orderBy('sort_order', 'asc')
                ->get();

            $pages->each(fn (SystemPage $page) => $this->attachFeatureAccess($page, $request));

            return response()->json($pages);
        }

        $pages = SystemPage::with(['actions', 'section'])
            ->orderBy('sort_order', 'asc')
            ->get();

        $pages->each(fn (SystemPage $page) => $this->attachFeatureAccess($page, $request));

        return response()->json($pages);
    }

    public function manifest(Request $request): JsonResponse
    {
        $tenant = app()->bound('current_tenant') ? app('current_tenant') : null;
        $pages = SystemPage::with(['actions', 'section'])
            ->orderBy('sort_order', 'asc')
            ->get();

        $pages->each(fn (SystemPage $page) => $this->attachFeatureAccess($page, $request));

        return response()->json([
            'tenant_id' => $tenant instanceof Tenant ? $tenant->id : null,
            'pages' => $pages,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'parent_id' => ['nullable', 'integer', 'exists:system_pages,id'],
            'section_id' => ['nullable', 'integer', 'exists:page_sections,id'],
            'page_key' => ['required', 'string', 'max:255', 'unique:system_pages,page_key'],
            'name_ar' => ['required', 'string', 'max:255'],
            'name_en' => ['required', 'string', 'max:255'],
            'route_path' => ['nullable', 'string', 'max:255'],
            'icon_class' => ['nullable', 'string', 'max:255'],
            'sort_order' => ['nullable', 'integer'],
            'is_menu_item' => ['boolean'],
            'is_active' => ['boolean'],
            'status' => ['nullable', 'string', 'in:active,maintenance,disabled,coming_soon'],
            'status_message' => ['nullable', 'string'],
            'required_feature' => ['nullable', 'string', 'max:100'],
            'actions' => ['sometimes', 'array'],
            'actions.*.action_key' => ['required_with:actions', 'string', 'max:255'],
            'actions.*.name_ar' => ['required_with:actions', 'string', 'max:255'],
            'actions.*.name_en' => ['required_with:actions', 'string', 'max:255'],
        ]);

        $actions = $data['actions'] ?? [];
        unset($data['actions']);

        $data['status'] = $data['status'] ?? 'active';

        $page = SystemPage::create($data);

        foreach ($actions as $action) {
            $page->actions()->create([
                'action_key' => $action['action_key'],
                'name_ar' => $action['name_ar'],
                'name_en' => $action['name_en'],
            ]);
        }

        if ($request->user()) {
            $this->auditLogService->record(
                action: 'system_page.created',
                actor: $request->user(),
                targetType: 'system_page',
                targetId: $page->id,
                metadata: [
                    'page_key' => $page->page_key,
                    'status' => $page->status,
                    'required_feature' => $page->required_feature,
                ],
                request: $request,
            );
        }

        $page->load(['actions', 'section']);
        $this->attachFeatureAccess($page, $request);

        return response()->json($page, 201);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $page = SystemPage::with(['actions', 'section'])->findOrFail($id);
        $this->attachFeatureAccess($page, $request);

        return response()->json($page);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $page = SystemPage::findOrFail($id);

        $data = $request->validate([
            'parent_id' => ['nullable', 'integer', 'exists:system_pages,id'],
            'section_id' => ['nullable', 'integer', 'exists:page_sections,id'],
            'page_key' => ['sometimes', 'required', 'string', 'max:255', 'unique:system_pages,page_key,'.$id],
            'name_ar' => ['sometimes', 'required', 'string', 'max:255'],
            'name_en' => ['sometimes', 'required', 'string', 'max:255'],
            'route_path' => ['nullable', 'string', 'max:255'],
            'icon_class' => ['nullable', 'string', 'max:255'],
            'sort_order' => ['nullable', 'integer'],
            'is_menu_item' => ['boolean'],
            'is_active' => ['boolean'],
            'status' => ['nullable', 'string', 'in:active,maintenance,disabled,coming_soon'],
            'status_message' => ['nullable', 'string'],
            'required_feature' => ['nullable', 'string', 'max:100'],
            'actions' => ['sometimes', 'array'],
            'actions.*.action_key' => ['required_with:actions', 'string', 'max:255'],
            'actions.*.name_ar' => ['required_with:actions', 'string', 'max:255'],
            'actions.*.name_en' => ['required_with:actions', 'string', 'max:255'],
        ]);

        $hasActions = array_key_exists('actions', $data);
        $actions = $data['actions'] ?? [];
        unset($data['actions']);

        $page->update($data);

        if ($hasActions) {
            $page->actions()->delete();
            foreach ($actions as $action) {
                $page->actions()->create([
                    'action_key' => $action['action_key'],
                    'name_ar' => $action['name_ar'],
                    'name_en' => $action['name_en'],
                ]);
            }
        }

        if ($request->user()) {
            $this->auditLogService->record(
                action: 'system_page.updated',
                actor: $request->user(),
                targetType: 'system_page',
                targetId: $page->id,
                metadata: [
                    'page_key' => $page->page_key,
                    'status' => $page->status,
                    'required_feature' => $page->required_feature,
                ],
                request: $request,
            );
        }

        $page->load(['actions', 'section']);
        $this->attachFeatureAccess($page, $request);

        return response()->json($page);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $page = SystemPage::findOrFail($id);
        $snapshot = [
            'id' => $page->id,
            'page_key' => $page->page_key,
        ];

        $page->delete();

        if ($request->user()) {
            $this->auditLogService->record(
                action: 'system_page.deleted',
                actor: $request->user(),
                targetType: 'system_page',
                targetId: $snapshot['id'],
                metadata: $snapshot,
                request: $request,
            );
        }

        return response()->json(null, 204);
    }

    private function attachFeatureAccess(SystemPage $page, Request $request): void
    {
        $page->setAttribute('feature_allowed', $this->evaluateFeatureAllowed($page, $request));

        if ($page->relationLoaded('children')) {
            $page->children->each(fn (SystemPage $child) => $this->attachFeatureAccess($child, $request));
        }
    }

    private function evaluateFeatureAllowed(SystemPage $page, Request $request): bool
    {
        $requiredFeature = trim((string) ($page->required_feature ?? ''));
        if ($requiredFeature === '') {
            return true;
        }

        $user = $request->user('sanctum') ?? $request->user();
        $isSuperAdmin = $user && $user->user_type === 'super_admin' && $user->is_active;
        $impersonationSession = $request->attributes->get('impersonation_session');

        if ($isSuperAdmin && ! $impersonationSession) {
            return true;
        }

        $tenant = app()->bound('current_tenant') ? app('current_tenant') : null;
        if (! $tenant instanceof Tenant) {
            return false;
        }

        return $this->quotaGuard->hasFeature($tenant, $requiredFeature);
    }
}
