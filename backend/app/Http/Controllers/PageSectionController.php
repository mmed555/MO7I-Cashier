<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\PageSection;

class PageSectionController extends Controller
{
    public function index()
    {
        return response()->json(
            PageSection::orderBy('sort_order', 'asc')->get()
        );
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'section_key' => 'required|string|unique:page_sections,section_key',
            'name_ar'     => 'required|string',
            'name_en'     => 'required|string',
            'icon_class'  => 'nullable|string',
            'color'       => 'nullable|string',
            'sort_order'  => 'nullable|integer',
            'is_active'   => 'boolean',
        ]);

        $section = PageSection::create($data);
        return response()->json($section, 201);
    }

    public function update(Request $request, $id)
    {
        $section = PageSection::findOrFail($id);

        $data = $request->validate([
            'section_key' => 'required|string|unique:page_sections,section_key,' . $id,
            'name_ar'     => 'required|string',
            'name_en'     => 'required|string',
            'icon_class'  => 'nullable|string',
            'color'       => 'nullable|string',
            'sort_order'  => 'nullable|integer',
            'is_active'   => 'boolean',
        ]);

        $section->update($data);
        return response()->json($section);
    }

    public function destroy($id)
    {
        PageSection::findOrFail($id)->delete();
        return response()->json(null, 204);
    }
}
