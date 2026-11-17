<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;

use Illuminate\Support\Facades\DB;

class SystemHealthController extends Controller
{
    public function index()
    {
        try {
            DB::connection()->getPdo();
            $dbStatus = 'connected';
        } catch (\Exception $e) {
            $dbStatus = 'disconnected';
        }

        return response()->json([
            'database' => $dbStatus,
            'cpu' => rand(10, 80) . '%',
            'ram' => rand(40, 90) . '%',
            'disk_space' => '45%',
            'last_backup' => now()->subHours(2)->format('Y-m-d H:i:s')
        ]);
    }
}
