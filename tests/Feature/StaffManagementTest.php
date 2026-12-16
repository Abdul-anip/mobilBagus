<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Enums\VehicleStatus;
use App\Models\AuditLog;
use App\Models\Lead;
use App\Models\ShowroomSetting;
use App\Models\User;
use App\Models\Vehicle;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class StaffManagementTest extends TestCase
{
    use RefreshDatabase;

    public function test_non_owner_roles_cannot_see_staff_list_or_manage_staff_accounts(): void
    {
        ShowroomSetting::create(ShowroomSetting::defaults());
        $owner = User::factory()->create(['role' => UserRole::Owner]);
        $target = User::factory()->create(['role' => UserRole::Sales]);

        foreach ([UserRole::Sales, UserRole::Qc, UserRole::Finance] as $role) {
            $actor = User::factory()->create(['role' => $role]);

            $this->actingAs($actor)
                ->get('/admin/settings')
                ->assertOk()
                ->assertInertia(fn (Assert $page) => $page
                    ->component('admin/AdminSettingsPage')
                    ->where('canManageStaff', false)
                    ->has('staffUsers', 0)
                );

            $this->actingAs($actor)
                ->post('/admin/staff', [
                    'name' => 'Staf Illegal',
                    'email' => "illegal-{$role->value}@mobilbagus.test",
                    'role' => UserRole::Sales->value,
                    'password' => 'StrongPass1234!',
                    'password_confirmation' => 'StrongPass1234!',
                ])
                ->assertForbidden();

            $this->actingAs($actor)
                ->patch("/admin/staff/{$target->id}", [
                    'name' => 'Ubah Paksa',
                    'role' => UserRole::Owner->value,
                    'is_active' => true,
                ])
                ->assertForbidden();

            $this->actingAs($actor)
                ->put("/admin/staff/{$owner->id}/password", [
                    'password' => 'HijackPass1234!',
                    'password_confirmation' => 'HijackPass1234!',
                ])
                ->assertForbidden();
        }
    }

    public function test_owner_can_create_update_deactivate_and_reset_staff_password_with_audit_logs(): void
    {
        ShowroomSetting::create(ShowroomSetting::defaults());
        $owner = User::factory()->create(['role' => UserRole::Owner]);

        // 1. Create staff
        $this->actingAs($owner)
            ->from('/admin/settings')
            ->post('/admin/staff', [
                'name' => 'Rizki Sales',
                'email' => '  Rizki@MobilBagus.test ',
                'role' => UserRole::Sales->value,
                'password' => 'InitialPass1234!',
                'password_confirmation' => 'InitialPass1234!',
            ])
            ->assertRedirect('/admin/settings')
            ->assertSessionHas('success');

        $staff = User::query()->where('email', 'rizki@mobilbagus.test')->firstOrFail();
        $this->assertSame('Rizki Sales', $staff->name);
        $this->assertSame(UserRole::Sales, $staff->role);
        $this->assertTrue($staff->is_active);
        $this->assertTrue(Hash::check('InitialPass1234!', $staff->password));

        $createLog = AuditLog::query()->where('action', 'staff.created')->latest('id')->first();
        $this->assertNotNull($createLog);
        $this->assertSame($owner->id, $createLog->user_id);
        $this->assertSame($staff->id, $createLog->auditable_id);
        $this->assertArrayNotHasKey('password', $createLog->after ?? []);

        // Owner sees staff list on /admin/settings
        $this->actingAs($owner)
            ->get('/admin/settings')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('canManageStaff', true)
                ->has('staffUsers', 2)
            );

        // 2. Register push subscription on staff, then update role & deactivate
        $staff->updatePushSubscription(
            'https://fcm.googleapis.com/fcm/send/staff-device-1',
            'BIPUL12DLfytvTajnflr2PRlA62p9x7x7Q6H1L1vZ2qQ',
            '8eDyX_uCN0XRhSbY5GUzHg',
            'aes128gcm',
        );
        $this->assertSame(1, $staff->pushSubscriptions()->count());

        $this->actingAs($owner)
            ->from('/admin/settings')
            ->patch("/admin/staff/{$staff->id}", [
                'name' => 'Rizki QC',
                'role' => UserRole::Qc->value,
                'is_active' => false,
            ])
            ->assertRedirect('/admin/settings')
            ->assertSessionHas('success');

        $staff->refresh();
        $this->assertSame('Rizki QC', $staff->name);
        $this->assertSame(UserRole::Qc, $staff->role);
        $this->assertFalse($staff->is_active);
        $this->assertSame(0, $staff->pushSubscriptions()->count());

        $updateLog = AuditLog::query()->where('action', 'staff.updated')->latest('id')->first();
        $this->assertNotNull($updateLog);
        $this->assertSame('sales', $updateLog->before['role']);
        $this->assertSame('qc', $updateLog->after['role']);
        $this->assertTrue($updateLog->before['is_active']);
        $this->assertFalse($updateLog->after['is_active']);

        // Deactivated staff cannot access admin routes
        $this->actingAs($staff)
            ->get('/admin')
            ->assertRedirect(route('admin.login'));

        // 3. Re-activate & reset password
        $this->actingAs($owner)
            ->patch("/admin/staff/{$staff->id}", [
                'name' => 'Rizki QC',
                'role' => UserRole::Qc->value,
                'is_active' => true,
            ])
            ->assertSessionHas('success');

        $this->actingAs($owner)
            ->from('/admin/settings')
            ->put("/admin/staff/{$staff->id}/password", [
                'password' => 'ResetTempPass999!',
                'password_confirmation' => 'ResetTempPass999!',
            ])
            ->assertRedirect('/admin/settings')
            ->assertSessionHas('success');

        $staff->refresh();
        $this->assertTrue(Hash::check('ResetTempPass999!', $staff->password));
        $this->assertFalse(Hash::check('InitialPass1234!', $staff->password));

        $resetLog = AuditLog::query()->where('action', 'staff.password_reset')->latest('id')->first();
        $this->assertNotNull($resetLog);
        $this->assertStringNotContainsString('ResetTempPass999!', json_encode($resetLog->toArray()) ?: '');
    }

    public function test_owner_cannot_deactivate_self_or_demote_last_active_owner(): void
    {
        ShowroomSetting::create(ShowroomSetting::defaults());
        $owner = User::factory()->create(['role' => UserRole::Owner, 'is_active' => true]);

        // Cannot deactivate self
        $this->actingAs($owner)
            ->from('/admin/settings')
            ->patch("/admin/staff/{$owner->id}", [
                'name' => $owner->name,
                'role' => UserRole::Owner->value,
                'is_active' => false,
            ])
            ->assertSessionHasErrors('is_active');

        // Cannot demote the only active owner
        $this->actingAs($owner)
            ->from('/admin/settings')
            ->patch("/admin/staff/{$owner->id}", [
                'name' => $owner->name,
                'role' => UserRole::Finance->value,
                'is_active' => true,
            ])
            ->assertSessionHasErrors('role');

        // Cannot reset own password through staff reset endpoint
        $this->actingAs($owner)
            ->from('/admin/settings')
            ->put("/admin/staff/{$owner->id}/password", [
                'password' => 'OwnResetPass1234!',
                'password_confirmation' => 'OwnResetPass1234!',
            ])
            ->assertSessionHasErrors('password');

        $owner->refresh();
        $this->assertTrue($owner->is_active);
        $this->assertSame(UserRole::Owner, $owner->role);
    }

    public function test_qc_role_cannot_change_vehicle_status_via_update_view_leads_or_subscribe_lead_push(): void
    {
        ShowroomSetting::create(ShowroomSetting::defaults());
        $qc = User::factory()->create(['role' => UserRole::Qc, 'is_active' => true]);
        $vehicle = Vehicle::factory()->create(['status' => VehicleStatus::ComingSoon]);
        Lead::factory()->create([
            'vehicle_id' => $vehicle->id,
            'vehicle_label' => "{$vehicle->brand} {$vehicle->model} ({$vehicle->year})",
        ]);

        // 1. QC update preserves original status (cannot bypass updateStatus policy)
        $this->actingAs($qc)
            ->put("/admin/inventory/{$vehicle->id}", [
                'brand' => $vehicle->brand,
                'model' => $vehicle->model,
                'variant' => $vehicle->variant,
                'year' => $vehicle->year,
                'transmission' => $vehicle->transmission->value,
                'tax_status' => $vehicle->tax_status->value,
                'status' => VehicleStatus::Booked->value,
                'price_cash' => $vehicle->price_cash,
                'plate_code' => $vehicle->plate_code,
            ])
            ->assertRedirect();

        $this->assertSame(VehicleStatus::ComingSoon, $vehicle->fresh()->status);

        // 2. QC is forbidden from /admin/leads and receives empty relatedLeads on vehicle detail
        $this->actingAs($qc)->get('/admin/leads')->assertForbidden();
        $this->actingAs($qc)
            ->get("/admin/inventory/{$vehicle->id}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->has('relatedLeads', 0));

        // 3. QC cannot subscribe/test lead push and gets canReceiveLeadPush = false on settings
        $this->actingAs($qc)
            ->get('/admin/settings')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('canReceiveLeadPush', false));

        $this->actingAs($qc)
            ->postJson('/admin/push-subscriptions', [
                'endpoint' => 'https://fcm.googleapis.com/fcm/send/qc-device',
                'keys' => ['p256dh' => 'key', 'auth' => 'auth'],
            ])
            ->assertForbidden();

        $this->actingAs($qc)
            ->post('/admin/push-subscriptions/test')
            ->assertForbidden();
    }
}
