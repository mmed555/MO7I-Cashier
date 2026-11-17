<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\SystemPage;

class SystemPageController extends Controller
{
    public function index(Request $request)
    {
        // Single page lookup by key (used by PageGuard on the frontend)
        if ($request->has('page_key')) {
            $page = SystemPage::where('page_key', $request->query('page_key'))
                ->with(['actions', 'section'])
                ->first();
            return response()->json($page ? [$page] : []);
        }

        if ($request->query('tree') == 'true') {
            return response()->json(
                SystemPage::whereNull('parent_id')
                    ->with(['children.children', 'actions', 'section'])
                    ->orderBy('sort_order', 'asc')
                    ->get()
            );
        }

        return response()->json(
            SystemPage::with(['actions', 'section'])->orderBy('sort_order', 'asc')->get()
        );
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'parent_id'      => 'nullable|exists:system_pages,id',
            'section_id'     => 'nullable|exists:page_sections,id',
            'page_key'       => 'required|string|unique:system_pages,page_key',
            'name_ar'        => 'required|string',
            'name_en'        => 'required|string',
            'route_path'     => 'nullable|string',
            'icon_class'     => 'nullable|string',
            'sort_order'     => 'nullable|integer',
            'is_menu_item'   => 'boolean',
            'is_active'      => 'boolean',
            'status'         => 'nullable|string|in:active,maintenance,disabled,coming_soon',
            'status_message' => 'nullable|string',
            'actions'        => 'array',
        ]);

        $actions = $data['actions'] ?? [];
        unset($data['actions']);

        $data['status'] = $data['status'] ?? 'active';

        $page = SystemPage::create($data);

        foreach ($actions as $action) {
            $page->actions()->create([
                'action_key' => $action['action_key'],
                'name_ar'    => $action['name_ar'],
                'name_en'    => $action['name_en'],
            ]);
        }

        return response()->json($page->load(['actions', 'section']), 201);
    }

    public function show($id)
    {
        return response()->json(SystemPage::with(['actions', 'section'])->findOrFail($id));
    }

    public function update(Request $request, $id)
    {
        $page = SystemPage::findOrFail($id);

        $data = $request->validate([
            'parent_id'      => 'nullable|exists:system_pages,id',
            'section_id'     => 'nullable|exists:page_sections,id',
            'page_key'       => 'required|string|unique:system_pages,page_key,' . $id,
            'name_ar'        => 'required|string',
            'name_en'        => 'required|string',
            'route_path'     => 'nullable|string',
            'icon_class'     => 'nullable|string',
            'sort_order'     => 'nullable|integer',
            'is_menu_item'   => 'boolean',
            'is_active'      => 'boolean',
            'status'         => 'nullable|string|in:active,maintenance,disabled,coming_soon',
            'status_message' => 'nullable|string',
            'actions'        => 'array',
        ]);

        $actions = $data['actions'] ?? [];
        unset($data['actions']);

        $page->update($data);

        // Sync actions
        $page->actions()->delete();
        foreach ($actions as $action) {
            $page->actions()->create([
                'action_key' => $action['action_key'],
                'name_ar'    => $action['name_ar'],
                'name_en'    => $action['name_en'],
            ]);
        }

        return response()->json($page->load(['actions', 'section']));
    }

    public function destroy($id)
    {
        $page = SystemPage::findOrFail($id);
        $page->delete();
        return response()->json(null, 204);
    }
}
