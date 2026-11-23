<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;

class SystemSettingController extends Controller
{
    public function index()
    {
        $settings = \App\Models\SystemSetting::all()->pluck('setting_value', 'setting_key');
        return response()->json($settings);
    }

    public function update(Request $request)
    {
        $data = $request->all();
        foreach ($data as $key => $value) {
            \App\Models\SystemSetting::updateOrCreate(
                ['setting_key' => $key],
                ['setting_value' => is_array($value) ? json_encode($value) : $value]
            );
        }
        return response()->json(['message' => 'Settings updated successfully']);
    }
}
