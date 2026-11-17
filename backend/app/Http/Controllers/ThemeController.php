<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;

class ThemeController extends Controller
{
    public function index()
    {
        return response()->json(\App\Models\Theme::all());
    }

    public function store(Request $request)
    {
        $theme = \App\Models\Theme::create($request->all());
        return response()->json($theme, 201);
    }

    public function show($id)
    {
        return response()->json(\App\Models\Theme::findOrFail($id));
    }

    public function update(Request $request, $id)
    {
        $theme = \App\Models\Theme::findOrFail($id);
        $theme->update($request->all());
        return response()->json($theme);
    }

    public function destroy($id)
    {
        \App\Models\Theme::findOrFail($id)->delete();
        return response()->json(null, 204);
    }

    public function active()
    {
        // Get active theme ID from system_settings
        $activeThemeId = \App\Models\SystemSetting::where('setting_key', 'active_theme_id')->value('setting_value');
        if ($activeThemeId) {
            $theme = \App\Models\Theme::find($activeThemeId);
            if ($theme) return response()->json($theme);
        }
        
        // Fallback to default
        $defaultTheme = \App\Models\Theme::where('is_default', true)->first();
        return response()->json($defaultTheme);
    }
}
