<?php

namespace Tests\Feature;

use App\Enums\LeadSource;
use App\Enums\LeadStage;
use App\Enums\UserRole;
use App\Enums\VehicleStatus;
use App\Models\Lead;
use App\Models\SaleTransaction;
use App\Models\ShowroomSetting;
use App\Models\User;
use App\Models\Vehicle;
use App\Notifications\TestAdminWebPushNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Notification;
use Inertia\Testing\AssertableInertia as Assert;
use NotificationChannels\WebPush\WebPushChannel;
use Tests\TestCase;

class AdminLeadsAnalyticsSettingsTest extends TestCase
{
    use RefreshDatabase;

    private function createActiveOwner(): User
    {
        return User::factory()->create([
            'name' => 'Bang Putra',
            'email' => 'owner@mobilbaguspadang.com',
            'role' => UserRole::Owner,
            'is_active' => true,
        ]);
    }

    public function test_owner_can_create_manual_lead_and_update_lead_stage_and_notes(): void
    {
        $owner = $this->createActiveOwner();

        $activeVehicle = Vehicle::factory()->create([
            'brand' => 'Honda',
            'model' => 'CR-V',
            'variant' => '1.5 Turbo Prestige',
            'year' => 2021,
            'status' => VehicleStatus::Ready,
            'price_cash' => 385_000_000,
        ]);

        Vehicle::factory()->sold()->create([
            'brand' => 'Toyota',
            'model' => 'Fortuner',
            'variant' => 'VRZ',
            'year' => 2020,
        ]);

        // Guests cannot access admin CRM, analytics, or settings routes.
        $this->get('/admin/leads')->assertRedirect('/admin/login');
        $this->get('/admin/analitik')->assertRedirect('/admin/login');
        $this->get('/admin/settings')->assertRedirect('/admin/login');

        $this->actingAs($owner);

        // Create manual lead linked to an active vehicle.
        $this->from('/admin/leads')
            ->post('/admin/leads', [
                'customer_name' => 'Rizki Pratama',
                'phone' => '0812-3456-7890',
                'vehicle_id' => $activeVehicle->id,
                'source' => 'Instagram',
                'offer_price' => 375_000_000,
                'notes' => 'DM Instagram minta jadwal cek unit sore ini.',
            ])
            ->assertRedirect('/admin/leads')
            ->assertSessionHas('success');

        $lead = Lead::query()->latest('id')->firstOrFail();
        $this->assertSame('Rizki Pratama', $lead->customer_name);
        $this->assertSame($activeVehicle->id, $lead->vehicle_id);
        $this->assertSame('Honda CR-V 1.5 Turbo Prestige (2021)', $lead->vehicle_label);
        $this->assertSame(LeadSource::Instagram, $lead->source);
        $this->assertSame(LeadStage::New, $lead->stage);
        $this->assertSame(375_000_000, $lead->offer_price);

        // Create manual lead without a vehicle -> defaults to Umum / Konsultasi.
        $this->from('/admin/leads')
            ->post('/admin/leads', [
                'customer_name' => 'Dewi Anggraini',
                'phone' => '081398765432',
                'vehicle_id' => null,
                'source' => 'Walk-in',
                'notes' => 'Datang ke showroom cari SUV matic.',
            ])
            ->assertRedirect('/admin/leads')
            ->assertSessionHas('success');

        $generalLead = Lead::query()->where('customer_name', 'Dewi Anggraini')->firstOrFail();
        $this->assertNull($generalLead->vehicle_id);
        $this->assertSame('Umum / Konsultasi', $generalLead->vehicle_label);
        $this->assertSame(LeadStage::New, $generalLead->stage);

        // Update lead stage and notes.
        $this->from('/admin/leads')
            ->patch("/admin/leads/{$lead->id}", [
                'stage' => 'negotiation',
                'notes' => 'Sudah cek unit, lanjut nego harga Rp378 jt.',
            ])
            ->assertRedirect('/admin/leads')
            ->assertSessionHas('success');

        $lead->refresh();
        $this->assertSame(LeadStage::Negotiation, $lead->stage);
        $this->assertSame('Sudah cek unit, lanjut nego harga Rp378 jt.', $lead->notes);

        // Leads index renders Inertia page with activeVehicles excluding SOLD and supports ?q= search.
        $this->get('/admin/leads?q=Rizki')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('admin/AdminLeadsPage')
                ->has('leads', 1)
                ->where('leads.0.customerName', 'Rizki Pratama')
                ->where('leads.0.stage', 'negotiation')
                ->where('leads.0.vehicle.id', (string) $activeVehicle->id)
                ->has('activeVehicles', 1)
                ->where('activeVehicles.0.id', (string) $activeVehicle->id)
            );
    }

    public function test_leads_index_returns_at_most_200_latest_leads(): void
    {
        $owner = $this->createActiveOwner();
        $baseTime = now()->subDays(10);

        $rows = [];
        for ($i = 1; $i <= 205; $i++) {
            $timestamp = $baseTime->copy()->addMinutes($i);
            $rows[] = [
                'customer_name' => "Lead Ke-{$i}",
                'phone' => sprintf('0812%08d', $i),
                'vehicle_id' => null,
                'vehicle_label' => 'Umum / Konsultasi',
                'source' => LeadSource::WebsiteWa->value,
                'stage' => LeadStage::New->value,
                'offer_price' => null,
                'notes' => "Catatan lead {$i}",
                'created_at' => $timestamp,
                'updated_at' => $timestamp,
            ];
        }

        Lead::insert($rows);

        $this->actingAs($owner)
            ->get('/admin/leads')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('admin/AdminLeadsPage')
                ->has('leads', 200)
                ->where('leads.0.customerName', 'Lead Ke-205')
                ->where('leads.199.customerName', 'Lead Ke-6')
            );
    }

    public function test_analytics_ranks_vehicles_by_real_click_count_and_excludes_voided_transactions_from_top_models(): void
    {
        $owner = $this->createActiveOwner();

        $topClicked = Vehicle::factory()->create([
            'brand' => 'Honda',
            'model' => 'HR-V',
            'variant' => 'SE CVT',
            'year' => 2022,
            'click_count' => 47,
        ]);

        $secondClicked = Vehicle::factory()->create([
            'brand' => 'Toyota',
            'model' => 'Rush',
            'variant' => '1.5 G AT',
            'year' => 2021,
            'click_count' => 19,
        ]);

        // Zero-click vehicle with MANY leads proves clicksByVehicle uses real click_count, NOT lead count!
        $zeroClicksManyLeads = Vehicle::factory()->create([
            'brand' => 'Daihatsu',
            'model' => 'Terios',
            'variant' => 'R AT',
            'year' => 2020,
            'click_count' => 0,
        ]);

        Lead::factory()->count(5)->create([
            'vehicle_id' => $zeroClicksManyLeads->id,
            'vehicle_label' => 'Daihatsu Terios R AT (2020)',
            'source' => LeadSource::Instagram,
        ]);

        Lead::factory()->count(3)->create([
            'vehicle_id' => $topClicked->id,
            'vehicle_label' => 'Honda HR-V SE CVT (2022)',
            'source' => LeadSource::WebsiteWa,
        ]);

        // Active sale vs voided sale.
        $soldActiveVehicle = Vehicle::factory()->sold()->create([
            'brand' => 'Toyota',
            'model' => 'Innova',
            'variant' => '2.4 G Diesel',
            'year' => 2021,
            'click_count' => 11,
        ]);
        SaleTransaction::factory()->create([
            'vehicle_id' => $soldActiveVehicle->id,
            'vehicle_label' => 'Toyota Innova 2.4 G Diesel (2021)',
            'brand' => 'Toyota',
            'days_to_sell' => 12,
            'voided_at' => null,
        ]);

        $voidedVehicle = Vehicle::factory()->create([
            'brand' => 'Honda',
            'model' => 'Brio',
            'variant' => 'RS CVT',
            'year' => 2022,
            'click_count' => 5,
        ]);
        SaleTransaction::factory()->voided()->create([
            'vehicle_id' => $voidedVehicle->id,
            'vehicle_label' => 'Honda Brio RS CVT (2022)',
            'brand' => 'Honda',
            'days_to_sell' => 44,
        ]);

        $this->actingAs($owner)
            ->get('/admin/analitik')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('admin/AdminAnalyticsPage')
                ->where('avgDaysToSell', 12)
                ->where('soldCount', 1)
                ->where('totalLeads', 8)
                ->where('totalClicks', 82)
                ->has('topModels', 1)
                ->where('topModels.0.label', 'Toyota Innova 2.4 G Diesel (2021)')
                ->where('topModels.0.sold', 1)
                ->where('topModels.0.avgDays', 12)
                ->has('clicksByVehicle', 4)
                ->where('clicksByVehicle.0.id', (string) $topClicked->id)
                ->where('clicksByVehicle.0.clicks', 47)
                ->where('clicksByVehicle.1.id', (string) $secondClicked->id)
                ->where('clicksByVehicle.1.clicks', 19)
                ->has('leadsByChannel', 2)
                ->where('leadsByChannel.0.channel', 'Instagram')
                ->where('leadsByChannel.0.leads', 5)
                ->where('leadsByChannel.0.pct', 63)
                ->where('leadsByChannel.1.channel', 'Website WA')
                ->where('leadsByChannel.1.leads', 3)
                ->where('leadsByChannel.1.pct', 38)
            );
    }

    public function test_settings_update_persists_and_invalidates_showroom_settings_cache(): void
    {
        $owner = $this->createActiveOwner();
        ShowroomSetting::create(ShowroomSetting::defaults());

        // Warm the forever cache before updating.
        $this->assertSame('MOBILBAGUS', ShowroomSetting::current()->brand_name);

        Config::set('webpush.vapid.public_key', 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U');
        Config::set('webpush.vapid.private_key', 'test-private-key');

        $this->actingAs($owner)
            ->get('/admin/settings')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('admin/AdminSettingsPage')
                ->where('pushSubscriptionsCount', 0)
                ->where('vapidConfigured', true)
                ->where('vapidPublicKey', 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U')
            );

        $this->actingAs($owner)
            ->from('/admin/settings')
            ->put('/admin/settings', [
                'brand_name' => 'MOBILBAGUS PADANG PRO',
                'pic_name' => 'Bang Putra Utama',
                'address' => 'Jl. Belanti Raya No. 5A, Padang',
                'whatsapp_number' => '+62 812-9999-0000',
                'whatsapp_display' => '0812-9999-0000',
                'operating_hours' => 'Senin – Minggu, 08:30 – 19:00 WIB',
                'instagram_handle' => '@mobilbaguspadang.official',
                'tiktok_handle' => '@mobilbagus.padang',
                'maps_url' => 'https://maps.google.com/?q=MOBILBAGUS+Padang',
            ])
            ->assertRedirect('/admin/settings')
            ->assertSessionHas('success');

        // Cache must be invalidated immediately so ShowroomSetting::current() returns the new value.
        $fresh = ShowroomSetting::current();
        $this->assertSame('MOBILBAGUS PADANG PRO', $fresh->brand_name);
        $this->assertSame('6281299990000', $fresh->whatsapp_number);
        $this->assertSame('Bang Putra Utama', $fresh->pic_name);

        // Next customer page request also receives updated settings immediately.
        $this->get('/')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('settings.brandName', 'MOBILBAGUS PADANG PRO')
                ->where('settings.whatsappNumber', '6281299990000')
            );
    }

    public function test_push_subscription_store_delete_and_test_push_does_not_create_fake_lead(): void
    {
        Notification::fake();

        $owner = $this->createActiveOwner();
        $endpoint = 'https://fcm.googleapis.com/fcm/send/test-device-sub-123';

        $this->actingAs($owner);

        // Attempting test push before subscribing returns error flash without creating leads.
        $this->from('/admin/settings')
            ->post('/admin/push-subscriptions/test')
            ->assertRedirect('/admin/settings')
            ->assertSessionHas('error', 'Aktifkan notifikasi perangkat terlebih dahulu sebelum mengirim uji coba.');

        Notification::assertNothingSent();
        $this->assertSame(0, Lead::count());

        // Store VAPID push subscription.
        $this->postJson('/admin/push-subscriptions', [
            'endpoint' => $endpoint,
            'keys' => [
                'p256dh' => 'BIPUL12DLfytvTajnflr2PRlA62p9x7x7Q6H1L1vZ2qQ',
                'auth' => '8eDyX_uCN0XRhSbY5GUzHg',
            ],
            'content_encoding' => 'aes128gcm',
        ])
            ->assertOk()
            ->assertJson(['ok' => true]);

        $this->assertDatabaseHas('push_subscriptions', [
            'endpoint' => $endpoint,
            'subscribable_id' => $owner->id,
            'subscribable_type' => User::class,
        ]);

        // Send test notification -> dispatches TestAdminWebPushNotification, creates ZERO leads!
        $this->from('/admin/settings')
            ->post('/admin/push-subscriptions/test')
            ->assertRedirect('/admin/settings')
            ->assertSessionHas('success', 'Notifikasi uji coba dikirim ke perangkat Anda.');

        Notification::assertSentTo(
            $owner,
            TestAdminWebPushNotification::class,
            function (TestAdminWebPushNotification $notification) use ($owner): bool {
                $this->assertSame([WebPushChannel::class], $notification->via($owner));
                $payload = $notification->toWebPush($owner, $notification)->toArray();
                $this->assertSame(['url' => '/admin/settings'], $payload['data']);
                $this->assertSame('/icons/icon-192.png', $payload['icon']);

                return true;
            }
        );

        $this->assertSame(0, Lead::count());

        // Delete push subscription removes the row cleanly.
        $this->deleteJson('/admin/push-subscriptions', [
            'endpoint' => $endpoint,
        ])
            ->assertOk()
            ->assertJson(['ok' => true]);

        $this->assertDatabaseMissing('push_subscriptions', [
            'endpoint' => $endpoint,
        ]);
    }
}
