<?php

declare(strict_types=1);

namespace Tests\Feature\Security;

use App\Models\Role;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

final class AuthRbacHardeningTest extends TestCase
{
    use RefreshDatabase;
    public function test_tenant_role_named_store_admin_does_not_get_wildcard_permission(): void
    {
        $role = new Role([
            'tenant_id' => 10,
            'name_en' => 'Store Admin',
            'name_ar' => 'مدير المتجر',
        ]);

        $this->assertFalse($role->hasActionPermission('settings_manage_roles'));
    }

    public function test_sanctum_expiration_is_finite(): void
    {
        $expiration = config('sanctum.expiration');
        $this->assertIsInt($expiration);
        $this->assertGreaterThan(0, $expiration);
    }

    public function test_auth_and_override_routes_have_throttle_middleware(): void
    {
        $routes = collect(app('router')->getRoutes()->getRoutes());

        foreach ([
            'api/auth/login',
            'api/auth/verify-otp',
            'api/auth/forgot-password',
            'api/auth/reset-password',
            'api/employees/verify-pin',
            'api/rbac/supervisor-overrides/authorize',
            'api/permissions/supervisor-override',
        ] as $uri) {
            $route = $routes->first(fn ($r) => $r->uri() === $uri);
            $this->assertNotNull($route, "Route {$uri} not found");
            $hasThrottle = collect($route->gatherMiddleware())->contains(fn ($m) => str_starts_with((string) $m, 'throttle'));
            $this->assertTrue($hasThrottle, "Route {$uri} must have throttle middleware");
        }
    }
}
