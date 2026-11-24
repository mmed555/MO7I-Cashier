<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Models\PageSection;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PageSectionController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json(
            PageSection::orderBy('sort_order', 'asc')->get()
        );
    }

    public function show(int $id): JsonResponse
    {
        return response()->json(PageSection::findOrFail($id));
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'section_key' => ['required', 'string', 'max:255', 'unique:page_sections,section_key'],
            'name_ar' => ['required', 'string', 'max:255'],
            'name_en' => ['required', 'string', 'max:255'],
            'icon_class' => ['nullable', 'string', 'max:255'],
            'color' => ['nullable', 'string', 'max:50'],
            'sort_order' => ['nullable', 'integer'],
            'is_active' => ['boolean'],
        ]);

        $section = PageSection::create($data);

        return response()->json($section, 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $section = PageSection::findOrFail($id);

        $data = $request->validate([
            'section_key' => ['sometimes', 'required', 'string', 'max:255', 'unique:page_sections,section_key,'.$id],
            'name_ar' => ['sometimes', 'required', 'string', 'max:255'],
            'name_en' => ['sometimes', 'required', 'string', 'max:255'],
            'icon_class' => ['nullable', 'string', 'max:255'],
            'color' => ['nullable', 'string', 'max:50'],
            'sort_order' => ['nullable', 'integer'],
            'is_active' => ['boolean'],
        ]);

        $section->update($data);

        return response()->json($section);
    }

    public function destroy(int $id): JsonResponse
    {
        PageSection::findOrFail($id)->delete();

        return response()->json(null, 204);
    }
}
