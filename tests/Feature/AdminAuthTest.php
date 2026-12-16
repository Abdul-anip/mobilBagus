<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\ShowroomSetting;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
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
            'remember' => true,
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

    public function test_login_without_remember_opt_in_does_not_set_recaller_cookie(): void
    {
        ShowroomSetting::create(ShowroomSetting::defaults());

        $owner = User::factory()->create([
            'email' => 'norecall@mobilbaguspadang.com',
            'password' => 'StrongPass#2026!',
            'role' => UserRole::Owner,
            'is_active' => true,
            'remember_token' => null,
        ]);

        $response = $this->post('/admin/login', [
            'email' => $owner->email,
            'password' => 'StrongPass#2026!',
        ]);

        $response->assertRedirect('/admin');
        $response->assertCookieMissing(Auth::guard('web')->getRecallerName());
        $this->assertAuthenticatedAs($owner);
        $this->assertNull($owner->fresh()->remember_token);
    }

    public function test_login_rate_limiter_blocks_repeated_attempts_for_same_email_across_rotating_ips(): void
    {
        ShowroomSetting::create(ShowroomSetting::defaults());

        $owner = User::factory()->create([
            'email' => 'target@mobilbaguspadang.com',
            'password' => 'CorrectHorseBattery#2026',
            'role' => UserRole::Owner,
            'is_active' => true,
        ]);

        // 5 failed attempts from rotating IPs must NOT lock out the owner from a clean IP (prevents 5-req DoS).
        for ($i = 1; $i <= 5; $i++) {
            $this->withServerVariables(['REMOTE_ADDR' => "10.10.0.{$i}"])
                ->post('/admin/login', [
                    'email' => $owner->email,
                    'password' => 'WrongPassword123!',
                ])
                ->assertSessionHasErrors('email');
        }

        // Continue up to 15 distributed failures across rotating IPs.
        for ($i = 6; $i <= 15; $i++) {
            $this->withServerVariables(['REMOTE_ADDR' => "10.10.0.{$i}"])
                ->post('/admin/login', [
                    'email' => $owner->email,
                    'password' => 'WrongPassword123!',
                ])
                ->assertSessionHasErrors('email');
        }

        // 16th attempt from a brand-new IP must be blocked by the per-email global limiter with HTTP 429.
        $response = $this->withServerVariables(['REMOTE_ADDR' => '10.10.0.99'])
            ->post('/admin/login', [
                'email' => $owner->email,
                'password' => 'CorrectHorseBattery#2026',
            ]);

        $response->assertStatus(429)
            ->assertHeader('Retry-After');
        $this->assertGuest();
    }

    public function test_login_matches_email_case_insensitively_on_postgresql(): void
    {
        ShowroomSetting::create(ShowroomSetting::defaults());

        $owner = User::factory()->create([
            'email' => 'owner@mobilbaguspadang.com',
            'password' => 'CorrectHorseBattery#2026',
            'role' => UserRole::Owner,
            'is_active' => true,
        ]);

        $this->post('/admin/login', [
            'email' => 'Owner@MobilBagusPadang.COM',
            'password' => 'CorrectHorseBattery#2026',
        ])->assertRedirect('/admin');

        $this->assertAuthenticatedAs($owner);
    }

    public function test_login_exponential_backoff_returns_true_retry_after_and_does_not_block_legitimate_relogins(): void
    {
        ShowroomSetting::create(ShowroomSetting::defaults());

        $owner = User::factory()->create([
            'email' => 'backoff@mobilbaguspadang.com',
            'password' => 'CorrectHorseBattery#2026',
            'role' => UserRole::Owner,
            'is_active' => true,
        ]);

        try {
            Carbon::setTestNow('2026-12-16 10:00:00');

            // 4 failed attempts + 1 valid login + logout + valid re-login on the same IP must succeed.
            for ($i = 1; $i <= 4; $i++) {
                $this->post('/admin/login', [
                    'email' => $owner->email,
                    'password' => 'WrongPassword123!',
                ])->assertSessionHasErrors('email');
            }

            $this->post('/admin/login', [
                'email' => $owner->email,
                'password' => 'CorrectHorseBattery#2026',
            ])->assertRedirect('/admin');

            $this->post('/admin/logout')->assertRedirect('/admin/login');

            $this->post('/admin/login', [
                'email' => $owner->email,
                'password' => 'CorrectHorseBattery#2026',
            ])->assertRedirect('/admin');

            $this->post('/admin/logout')->assertRedirect('/admin/login');

            // Strike 1: 5 failures trigger ~60s lockout.
            for ($i = 1; $i <= 5; $i++) {
                $this->withHeaders(['X-Inertia' => 'true'])
                    ->post('/admin/login', [
                        'email' => $owner->email,
                        'password' => 'WrongPassword123!',
                    ])->assertSessionHasErrors('email');
            }

            $strike1 = $this->withHeaders(['X-Inertia' => 'true'])
                ->post('/admin/login', [
                    'email' => $owner->email,
                    'password' => 'WrongPassword123!',
                ]);
            $strike1->assertStatus(303)->assertSessionHas('retry_after');
            $this->assertLessThanOrEqual(60, (int) session('retry_after'));

            // Advance past 60s window; Strike 2 (5 more failures) must return ~120s retry_after (> 60s).
            Carbon::setTestNow('2026-12-16 10:01:05');

            for ($i = 1; $i <= 5; $i++) {
                $this->withHeaders(['X-Inertia' => 'true'])
                    ->post('/admin/login', [
                        'email' => $owner->email,
                        'password' => 'WrongPassword123!',
                    ])->assertSessionHasErrors('email');
            }

            $strike2 = $this->withHeaders(['X-Inertia' => 'true'])
                ->post('/admin/login', [
                    'email' => $owner->email,
                    'password' => 'WrongPassword123!',
                ]);
            $strike2->assertStatus(303)->assertSessionHas('retry_after');
            $this->assertGreaterThan(60, (int) session('retry_after'));
        } finally {
            Carbon::setTestNow();
        }
    }

    public function test_owner_can_update_password_revokes_other_sessions_and_enforces_min_12_and_throttle(): void
    {
        Http::fake(['https://api.pwnedpasswords.com/*' => Http::response('', 200)]);
        config()->set('session.driver', 'database');

        $owner = User::factory()->create([
            'password' => 'OldSecretPass#2026',
            'role' => UserRole::Owner,
            'is_active' => true,
            'remember_token' => 'old-remember-token',
        ]);

        $this->actingAs($owner);

        // Insert another active session for this owner and a session belonging to another user.
        $otherUser = User::factory()->create(['role' => UserRole::Sales, 'is_active' => true]);
        DB::table('sessions')->insert([
            [
                'id' => 'other-device-session-id',
                'user_id' => $owner->id,
                'ip_address' => '192.168.1.50',
                'user_agent' => 'OldDevice',
                'payload' => base64_encode('old'),
                'last_activity' => time(),
            ],
            [
                'id' => 'unrelated-user-session-id',
                'user_id' => $otherUser->id,
                'ip_address' => '192.168.1.51',
                'user_agent' => 'SalesDevice',
                'payload' => base64_encode('sales'),
                'last_activity' => time(),
            ],
        ]);

        // Password under 12 chars fails validation.
        $this->from('/admin')
            ->put('/admin/password', [
                'current_password' => 'OldSecretPass#2026',
                'password' => 'Short11Char',
                'password_confirmation' => 'Short11Char',
            ])
            ->assertRedirect('/admin')
            ->assertSessionHasErrors('password');

        // Wrong current password fails validation.
        $this->from('/admin')
            ->put('/admin/password', [
                'current_password' => 'WrongCurrent#2026',
                'password' => 'NewUniquePass#2026!',
                'password_confirmation' => 'NewUniquePass#2026!',
            ])
            ->assertRedirect('/admin')
            ->assertSessionHasErrors('current_password');

        $this->assertTrue(Hash::check('OldSecretPass#2026', $owner->fresh()->password));

        // Valid 12+ char uncompromised password succeeds, clears remember_token, and revokes other sessions.
        $this->from('/admin')
            ->put('/admin/password', [
                'current_password' => 'OldSecretPass#2026',
                'password' => 'NewUniquePass#2026!',
                'password_confirmation' => 'NewUniquePass#2026!',
            ])
            ->assertRedirect('/admin')
            ->assertSessionHas('success', 'Kata sandi berhasil diperbarui.');

        $freshOwner = $owner->fresh();
        $this->assertTrue(Hash::check('NewUniquePass#2026!', $freshOwner->password));
        $this->assertNull($freshOwner->remember_token);
        $this->assertDatabaseMissing('sessions', ['id' => 'other-device-session-id']);
        $this->assertDatabaseHas('sessions', ['id' => 'unrelated-user-session-id']);

        // Endpoint is throttled at 5 requests per minute (3 already sent above -> 2 more allowed, 6th returns 429).
        for ($i = 0; $i < 2; $i++) {
            $this->from('/admin')->put('/admin/password', [
                'current_password' => 'WrongAgain#2026',
                'password' => 'AnotherPass#2026!',
                'password_confirmation' => 'AnotherPass#2026!',
            ])->assertRedirect('/admin');
        }

        $this->put('/admin/password', [
            'current_password' => 'WrongAgain#2026',
            'password' => 'AnotherPass#2026!',
            'password_confirmation' => 'AnotherPass#2026!',
        ])->assertStatus(429);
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

    public function test_password_update_safe_on_non_database_session_driver_and_auth_session_rejects_stale_hash(): void
    {
        Http::fake(['https://api.pwnedpasswords.com/*' => Http::response('', 200)]);
        config()->set('session.driver', 'array');
        config()->set('session.table', 'non_existent_sessions_table');

        $owner = User::factory()->create([
            'password' => 'OldSecretPass#2026',
            'role' => UserRole::Owner,
            'is_active' => true,
        ]);

        // Updating password under non-database session driver with missing table must NOT throw QueryException.
        $this->actingAs($owner)
            ->from('/admin')
            ->put('/admin/password', [
                'current_password' => 'OldSecretPass#2026',
                'password' => 'FreshStrongPass#2026!',
                'password_confirmation' => 'FreshStrongPass#2026!',
            ])
            ->assertRedirect('/admin')
            ->assertSessionHas('success');

        // A stale session holding the old password_hash_web must be rejected by AuthenticateSession middleware.
        $staleHash = Hash::make('OldSecretPass#2026');
        $this->actingAs($owner->fresh())
            ->withSession(['password_hash_web' => $staleHash])
            ->get('/admin')
            ->assertRedirect('/admin/login');
        $this->assertGuest();
    }

    public function test_artisan_command_resets_owner_password_enforces_min_12_and_revokes_sessions(): void
    {
        Http::fake(['https://api.pwnedpasswords.com/*' => Http::response('', 200)]);
        config()->set('session.driver', 'database');

        $owner = User::factory()->inactive()->create([
            'email' => 'owner@mobilbaguspadang.com',
            'password' => 'OldPassword#2026!',
            'role' => UserRole::Owner,
            'remember_token' => 'stale-token-123',
        ]);

        DB::table('sessions')->insert([
            'id' => 'cli-revoked-session-id',
            'user_id' => $owner->id,
            'ip_address' => '127.0.0.1',
            'user_agent' => 'DesktopBrowser',
            'payload' => base64_encode('active'),
            'last_activity' => time(),
        ]);

        $this->artisan('showroom:reset-owner-password', [
            'email' => 'Owner@MobilBagusPadang.COM',
            '--password' => 'NewStrongSecret#2026!',
            '--activate' => true,
        ])
            ->expectsOutputToContain('Peringatan: Opsi --password')
            ->assertSuccessful();

        $freshOwner = $owner->fresh();
        $this->assertTrue(Hash::check('NewStrongSecret#2026!', $freshOwner->password));
        $this->assertTrue($freshOwner->is_active);
        $this->assertNull($freshOwner->remember_token);
        $this->assertDatabaseMissing('sessions', ['id' => 'cli-revoked-session-id']);
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'owner.password_reset',
            'auditable_id' => $owner->id,
        ]);

        // Omitting email resets the active owner interactively via prompt.
        $this->artisan('showroom:reset-owner-password')
            ->expectsQuestion('Masukkan kata sandi baru (minimal 12 karakter)', 'InteractiveStrong#2026!')
            ->assertSuccessful();

        $this->assertTrue(Hash::check('InteractiveStrong#2026!', $owner->fresh()->password));

        // Fails cleanly when password is under 12 chars or user does not exist.
        $this->artisan('showroom:reset-owner-password', [
            'email' => $owner->email,
            '--password' => 'Short11Char',
        ])->assertFailed();

        $this->artisan('showroom:reset-owner-password', [
            'email' => 'missing@mobilbaguspadang.com',
            '--password' => 'ValidPassStrong#2026!',
        ])->assertFailed();
    }

    public function test_artisan_reset_owner_password_rejects_non_owner_inactive_without_flag_and_whitespace_password(): void
    {
        Http::fake(['https://api.pwnedpasswords.com/*' => Http::response('', 200)]);

        $sales = User::factory()->create([
            'email' => 'sales@mobilbaguspadang.com',
            'password' => 'SalesOldPass#2026!',
            'role' => UserRole::Sales,
            'is_active' => true,
        ]);

        // Must refuse to reset a non-owner account even when email is explicitly provided.
        $this->artisan('showroom:reset-owner-password', [
            'email' => $sales->email,
            '--password' => 'AttemptedReset#2026!',
        ])->assertFailed();
        $this->assertTrue(Hash::check('SalesOldPass#2026!', $sales->fresh()->password));

        $inactiveOwner = User::factory()->inactive()->create([
            'email' => 'inactive-owner@mobilbaguspadang.com',
            'password' => 'InactiveOldPass#2026!',
            'role' => UserRole::Owner,
        ]);

        // Inactive owner without --activate must not be silently reactivated when declining confirmation.
        $this->artisan('showroom:reset-owner-password', [
            'email' => $inactiveOwner->email,
            '--password' => 'ShouldNotApply#2026!',
        ])
            ->expectsConfirmation("Akun owner {$inactiveOwner->email} saat ini nonaktif. Aktifkan kembali akun ini?", 'no')
            ->assertFailed();
        $this->assertFalse($inactiveOwner->fresh()->is_active);
        $this->assertTrue(Hash::check('InactiveOldPass#2026!', $inactiveOwner->fresh()->password));

        // Active owner must be chosen over an earlier inactive owner when email is omitted, and 12 spaces rejected.
        $activeOwner = User::factory()->create([
            'email' => 'active-owner@mobilbaguspadang.com',
            'password' => 'ActiveOldPass#2026!',
            'role' => UserRole::Owner,
            'is_active' => true,
        ]);

        $this->artisan('showroom:reset-owner-password', [
            '--password' => '            ',
        ])->assertFailed();

        $this->artisan('showroom:reset-owner-password')
            ->expectsQuestion('Masukkan kata sandi baru (minimal 12 karakter)', 'SelectedActive#2026!')
            ->assertSuccessful();
        $this->assertTrue(Hash::check('SelectedActive#2026!', $activeOwner->fresh()->password));
        $this->assertFalse($inactiveOwner->fresh()->is_active);
    }

    public function test_inertia_login_throttle_redirects_cleanly_with_retry_after_instead_of_raw_429_modal(): void
    {
        ShowroomSetting::create(ShowroomSetting::defaults());

        $owner = User::factory()->create([
            'email' => 'throttled@mobilbaguspadang.com',
            'password' => 'CorrectHorseBattery#2026',
            'role' => UserRole::Owner,
            'is_active' => true,
        ]);

        for ($i = 1; $i <= 5; $i++) {
            $this->withHeaders(['X-Inertia' => 'true'])
                ->from('/admin/login')
                ->post('/admin/login', [
                    'email' => $owner->email,
                    'password' => 'WrongPassword123!',
                ])
                ->assertSessionHasErrors('email');
        }

        // 6th attempt from the same IP via Inertia redirects cleanly (303) with flash error & retry_after.
        $response = $this->withHeaders(['X-Inertia' => 'true'])
            ->from('/admin/login')
            ->post('/admin/login', [
                'email' => $owner->email,
                'password' => 'WrongPassword123!',
            ]);

        $response->assertStatus(303)
            ->assertRedirect(route('admin.login'))
            ->assertSessionHas('error')
            ->assertSessionHas('retry_after');
        $this->assertGreaterThan(0, (int) session('retry_after'));
        $this->assertGuest();

        // Direct non-Inertia requests still return HTTP 429 with the custom branded fallback page.
        $this->flushHeaders()->post('/admin/login', [
            'email' => $owner->email,
            'password' => 'WrongPassword123!',
        ])
            ->assertStatus(429)
            ->assertSee('Terlalu Banyak Percobaan');
    }
}
