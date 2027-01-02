<?php

declare(strict_types=1);

namespace Tests\Feature\Billing;

use App\Models\PasswordSetupToken;
use App\Models\Tenant;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class PasswordSetupControllerTest extends TestCase
{
    use RefreshDatabase;

    private function createUserWithToken(string $rawToken, ?CarbonImmutable $expiresAt = null, ?CarbonImmutable $usedAt = null): array
    {
        $tenant = Tenant::create([
            'name' => 'Setup Store',
            'slug' => 'setup-store-'.substr(hash('sha256', $rawToken), 0, 8),
            'subdomain' => 'setup-'.substr(hash('sha256', $rawToken), 0, 8),
            'is_active' => true,
            'subscription_status' => 'active',
        ]);

        $user = User::factory()->create([
            'tenant_id' => $tenant->id,
            'email' => 'owner-'.substr(hash('sha256', $rawToken), 0, 8).'@example.test',
            'password' => Hash::make('old-temp-password-123'),
        ]);

        $token = PasswordSetupToken::create([
            'tenant_id' => $tenant->id,
            'user_id' => $user->id,
            'email_lower' => strtolower($user->email),
            'token_hash' => hash('sha256', $rawToken),
            'expires_at' => $expiresAt ?? CarbonImmutable::now('UTC')->addHours(72),
            'used_at' => $usedAt,
        ]);

        return [$tenant, $user, $token];
    }

    public function test_valid_token_sets_password_and_cannot_be_reused(): void
    {
        $raw = bin2hex(random_bytes(32));
        [, $user, $token] = $this->createUserWithToken($raw);

        $this->postJson('/api/auth/setup-password', [
            'token' => $raw,
            'email' => strtoupper($user->email),
            'password' => 'NewStrongPass#2027',
            'password_confirmation' => 'NewStrongPass#2027',
        ])->assertStatus(200)->assertJsonPath('status', 'success');

        $this->assertTrue(Hash::check('NewStrongPass#2027', $user->fresh()->password));
        $this->assertNotNull($token->fresh()->used_at);

        // Reuse MUST fail with 422
        $this->postJson('/api/auth/setup-password', [
            'token' => $raw,
            'email' => $user->email,
            'password' => 'AnotherPass#2027',
            'password_confirmation' => 'AnotherPass#2027',
        ])->assertStatus(422)->assertJsonPath('code', 'INVALID_OR_EXPIRED_SETUP_TOKEN');

        $this->assertTrue(Hash::check('NewStrongPass#2027', $user->fresh()->password));
    }

    public function test_expired_token_and_mismatched_email_fail_without_changing_password(): void
    {
        $expiredRaw = bin2hex(random_bytes(32));
        [, $expiredUser] = $this->createUserWithToken($expiredRaw, CarbonImmutable::now('UTC')->subMinute());

        $this->postJson('/api/auth/setup-password', [
            'token' => $expiredRaw,
            'email' => $expiredUser->email,
            'password' => 'ShouldNotWork#2027',
            'password_confirmation' => 'ShouldNotWork#2027',
        ])->assertStatus(422)->assertJsonPath('code', 'INVALID_OR_EXPIRED_SETUP_TOKEN');

        $this->assertTrue(Hash::check('old-temp-password-123', $expiredUser->fresh()->password));

        $validRaw = bin2hex(random_bytes(32));
        [, $validUser] = $this->createUserWithToken($validRaw);

        $this->postJson('/api/auth/setup-password', [
            'token' => $validRaw,
            'email' => 'wrong@example.test',
            'password' => 'ShouldNotWork#2027',
            'password_confirmation' => 'ShouldNotWork#2027',
        ])->assertStatus(422)->assertJsonPath('code', 'INVALID_OR_EXPIRED_SETUP_TOKEN');

        $this->assertTrue(Hash::check('old-temp-password-123', $validUser->fresh()->password));
    }

    public function test_invalid_token_returns_422_without_leaking_secrets(): void
    {
        $this->postJson('/api/auth/setup-password', [
            'token' => str_repeat('a', 64),
            'email' => 'nobody@example.test',
            'password' => 'ValidPass#2027',
            'password_confirmation' => 'ValidPass#2027',
        ])->assertStatus(422)
          ->assertJsonPath('code', 'INVALID_OR_EXPIRED_SETUP_TOKEN')
          ->assertJsonMissing(['token_hash']);
    }
}
