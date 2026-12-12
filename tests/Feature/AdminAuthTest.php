<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\ShowroomSetting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class AdminAuthTest extends TestCase
{
    use RefreshDatabase;

    public function test_guest_is_redirected_to_admin_login_on_admin_routes(): void
    {
        $this->get('/admin')->assertRedirect('/admin/login');
        $this->post('/admin/logout')->assertRedirect('/admin/login');
        $this->put('/admin/password', [
            'current_password' => 'password',
            'password' => 'NewSecret123!',
            'password_confirmation' => 'NewSecret123!',
        ])->assertRedirect('/admin/login');

        $this->get('/admin/login')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('admin/AdminLoginPage')
                ->where('auth.user', null)
                ->where('settings.brandName', 'MOBILBAGUS')
            );
    }

    public function test_owner_login_sets_persistent_remember_cookie_and_redirects_to_admin(): void
    {
        ShowroomSetting::create(ShowroomSetting::defaults());

        $owner = User::factory()->create([
            'name' => 'Bang Putra',
            'email' => 'owner@mobilbaguspadang.com',
            'password' => 'Secret123!',
            'role' => UserRole::Owner,
            'is_active' => true,
            'remember_token' => null,
        ]);

        // Wrong password fails cleanly with Indonesian validation message on email.
        $this->post('/admin/login', [
            'email' => $owner->email,
            'password' => 'WrongPassword!',
        ])
            ->assertSessionHasErrors('email');
        $this->assertGuest();

        $response = $this->post('/admin/login', [
            'email' => $owner->email,
            'password' => 'Secret123!',
        ]);

        $response->assertRedirect('/admin');
        $response->assertCookie(Auth::guard('web')->getRecallerName());
        $this->assertAuthenticatedAs($owner);
        $this->assertNotNull($owner->fresh()->remember_token);

        // Authenticated user visiting /admin/login is redirected to /admin.
        $this->get('/admin/login')->assertRedirect('/admin');

        // Authenticated /admin renders cleanly and exposes safe auth.user + settings without secrets.
        $this->get('/admin')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('auth.user.id', (string) $owner->id)
                ->where('auth.user.name', 'Bang Putra')
                ->where('auth.user.email', 'owner@mobilbaguspadang.com')
                ->where('auth.user.role', 'owner')
                ->missing('auth.user.password')
                ->missing('auth.user.remember_token')
                ->where('settings.brandName', 'MOBILBAGUS')
                ->where('settings.whatsappNumber', '628126718086')
            );
    }

    public function test_inactive_user_cannot_login_or_access_admin(): void
    {
        $inactiveOwner = User::factory()->inactive()->create([
            'email' => 'inactive@mobilbaguspadang.com',
            'password' => 'Secret123!',
            'role' => UserRole::Owner,
        ]);

        $this->post('/admin/login', [
            'email' => $inactiveOwner->email,
            'password' => 'Secret123!',
        ])
            ->assertSessionHasErrors('email');
        $this->assertGuest();

        $activeOwner = User::factory()->create([
            'email' => 'active@mobilbaguspadang.com',
            'password' => 'Secret123!',
            'role' => UserRole::Owner,
            'is_active' => true,
        ]);

        $this->post('/admin/login', [
            'email' => $activeOwner->email,
            'password' => 'Secret123!',
        ])->assertRedirect('/admin');
        $this->assertAuthenticatedAs($activeOwner);

        // Deactivate user mid-session and clear cached guard user so the next request reloads from DB.
        $activeOwner->update(['is_active' => false]);
        Auth::forgetGuards();

        $this->get('/admin')
            ->assertRedirect('/admin/login')
            ->assertSessionHas('error', 'Akun Anda tidak aktif. Hubungi pemilik showroom.');
        $this->assertGuest();
    }

    public function test_owner_can_update_password_with_valid_current_password_and_fails_with_wrong_current(): void
    {
        $owner = User::factory()->create([
            'password' => 'OldSecret123!',
            'role' => UserRole::Owner,
            'is_active' => true,
        ]);

        $this->actingAs($owner);

        $this->from('/admin')
            ->put('/admin/password', [
                'current_password' => 'WrongCurrent123!',
                'password' => 'NewSecret456!',
                'password_confirmation' => 'NewSecret456!',
            ])
            ->assertRedirect('/admin')
            ->assertSessionHasErrors('current_password');

        $this->assertTrue(Hash::check('OldSecret123!', $owner->fresh()->password));

        $this->from('/admin')
            ->put('/admin/password', [
                'current_password' => 'OldSecret123!',
                'password' => 'NewSecret456!',
                'password_confirmation' => 'NewSecret456!',
            ])
            ->assertRedirect('/admin')
            ->assertSessionHas('success', 'Kata sandi berhasil diperbarui.');

        $this->assertTrue(Hash::check('NewSecret456!', $owner->fresh()->password));
    }

    public function test_logout_invalidates_session_and_deletes_matching_push_subscription_endpoint(): void
    {
        $owner = User::factory()->create([
            'role' => UserRole::Owner,
            'is_active' => true,
        ]);

        $revokedEndpoint = 'https://fcm.googleapis.com/fcm/send/device-logout-endpoint';
        $keptEndpoint = 'https://fcm.googleapis.com/fcm/send/device-other-endpoint';

        $owner->updatePushSubscription($revokedEndpoint, 'pk-1', 'auth-1', 'aesgcm');
        $owner->updatePushSubscription($keptEndpoint, 'pk-2', 'auth-2', 'aesgcm');

        $this->actingAs($owner);

        $response = $this->post('/admin/logout', [
            'push_endpoint' => $revokedEndpoint,
        ]);

        $response->assertRedirect('/admin/login')
            ->assertSessionHas('success');
        $this->assertGuest();

        $this->assertDatabaseMissing('push_subscriptions', [
            'endpoint' => $revokedEndpoint,
        ]);
        $this->assertDatabaseHas('push_subscriptions', [
            'endpoint' => $keptEndpoint,
        ]);
    }

    public function test_artisan_command_resets_owner_password(): void
    {
        $owner = User::factory()->inactive()->create([
            'email' => 'owner@mobilbaguspadang.com',
            'password' => 'OldPassword123!',
            'role' => UserRole::Owner,
            'remember_token' => 'stale-token-123',
        ]);

        $this->artisan('showroom:reset-owner-password', [
            'email' => $owner->email,
            '--password' => 'NewSecret123!',
        ])->assertSuccessful();

        $freshOwner = $owner->fresh();
        $this->assertTrue(Hash::check('NewSecret123!', $freshOwner->password));
        $this->assertTrue($freshOwner->is_active);
        $this->assertNull($freshOwner->remember_token);

        // Omitting email resets the first owner interactively via prompt.
        $this->artisan('showroom:reset-owner-password')
            ->expectsQuestion('Masukkan kata sandi baru (minimal 8 karakter)', 'Interactive99!')
            ->assertSuccessful();

        $this->assertTrue(Hash::check('Interactive99!', $owner->fresh()->password));

        // Fails cleanly when password is too short or user does not exist.
        $this->artisan('showroom:reset-owner-password', [
            'email' => $owner->email,
            '--password' => 'short',
        ])->assertFailed();

        $this->artisan('showroom:reset-owner-password', [
            'email' => 'missing@mobilbaguspadang.com',
            '--password' => 'ValidPass123!',
        ])->assertFailed();
    }
}
