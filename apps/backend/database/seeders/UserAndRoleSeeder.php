<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use App\Models\User;
use App\Models\Tenant;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use RuntimeException;

class UserAndRoleSeeder extends Seeder
{
    public function run(): void
    {
        if (app()->isProduction()) {
            throw new RuntimeException('UserAndRoleSeeder cannot run in production environment.');
        }

        // 1. Roles
        $roles = [
            ['id' => 1, 'name_ar' => 'المدير الخارق', 'name_en' => 'Super Admin', 'is_active' => true],
            ['id' => 2, 'name_ar' => 'مدير المتجر', 'name_en' => 'Store Admin', 'is_active' => true],
            ['id' => 3, 'name_ar' => 'كاشير مبيعات', 'name_en' => 'Cashier', 'is_active' => true],
            ['id' => 4, 'name_ar' => 'محاسب مالي', 'name_en' => 'Accountant', 'is_active' => true],
        ];

        foreach ($roles as $role) {
            DB::table('roles')->updateOrInsert(
                ['id' => $role['id']],
                array_merge($role, ['created_at' => now(), 'updated_at' => now()])
            );
        }

        // 2. Tenants (Ensure Tenant 1 exists)
        $tenant = Tenant::first();
        if (!$tenant) {
            $tenant = Tenant::create([
                'name' => 'متجر الكاشير الأول',
                'subdomain' => 'store',
                'subscription_plan' => 'premium',
                'is_active' => true,
            ]);
        }

        $adminPassword = (string) (env('SEED_ADMIN_PASSWORD') ?: Str::password(20));
        $managerPassword = (string) (env('SEED_MANAGER_PASSWORD') ?: Str::password(20));
        $cashierPassword = (string) (env('SEED_CASHIER_PASSWORD') ?: Str::password(20));
        $cashierPin = (string) (env('SEED_CASHIER_PIN') ?: str_pad((string) random_int(1000, 9999), 4, '0', STR_PAD_LEFT));

        // 3. Users
        // A) Super Admin
        User::updateOrCreate(
            ['email' => 'admin@casher.app'],
            [
                'name' => 'المدير الخارق',
                'password' => Hash::make($adminPassword),
                'user_type' => 'super_admin',
                'is_active' => true,
                'two_factor_enabled' => true,
                'phone' => '01000000000',
            ]
        );

        // B) Merchant Admin
        User::updateOrCreate(
            ['email' => 'manager@casher.app'],
            [
                'name' => 'مدير المتجر',
                'password' => Hash::make($managerPassword),
                'user_type' => 'admin',
                'tenant_id' => $tenant->id,
                'is_active' => true,
                'two_factor_enabled' => false,
                'phone' => '01111111111',
            ]
        );

        // C) Cashier
        User::updateOrCreate(
            ['email' => 'cashier@casher.app'],
            [
                'name' => 'كاشير الصباح',
                'password' => Hash::make($cashierPassword),
                'pin_code' => $cashierPin,
                'user_type' => 'cashier',
                'tenant_id' => $tenant->id,
                'is_active' => true,
                'two_factor_enabled' => false,
                'phone' => '01222222222',
            ]
        );
    }
}
