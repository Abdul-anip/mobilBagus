<?php

namespace Tests\Feature;

use App\Enums\LeadSource;
use App\Enums\LeadStage;
use App\Enums\UserRole;
use App\Enums\VehicleStatus;
use App\Models\AuditLog;
use App\Models\Lead;
use App\Models\SaleTransaction;
use App\Models\ShowroomSetting;
use App\Models\User;
use App\Models\Vehicle;
use App\Notifications\TestAdminWebPushNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\DB;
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

    public function test_leads_index_paginates_computes_aggregate_stage_counts_and_finds_leads_beyond_200(): void
    {
        $owner = $this->createActiveOwner();
        $baseTime = now()->subDays(10);

        $rows = [];
        for ($i = 1; $i <= 205; $i++) {
            $timestamp = $baseTime->copy()->addMinutes($i);
            $rows[] = [
                'customer_name' => $i === 1 ? 'Pelanggan Lama Pertama' : "Lead Ke-{$i}",
                'phone' => sprintf('62812%07d', $i),
                'vehicle_id' => null,
                'vehicle_label' => 'Umum / Konsultasi',
                'source' => LeadSource::WebsiteWa->value,
                'stage' => $i <= 5 ? LeadStage::Negotiation->value : LeadStage::New->value,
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
                ->has('leads', 24)
                ->where('leads.0.customerName', 'Lead Ke-205')
                ->where('leadsPagination.total', 205)
                ->where('leadsPagination.currentPage', 1)
                ->where('totalLeadsCount', 205)
                ->where('stageCounts.new', 200)
                ->where('stageCounts.negotiation', 5)
            );

        // Search finds lead #1 even though it is beyond the latest 200 records.
        $this->actingAs($owner)
            ->get('/admin/leads?q=Pelanggan+Lama+Pertama')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('leads', 1)
                ->where('leads.0.customerName', 'Pelanggan Lama Pertama')
                ->where('totalLeadsCount', 1)
                ->where('stageCounts.negotiation', 1)
            );

        // Server-side stage filter works cleanly.
        $this->actingAs($owner)
            ->get('/admin/leads?stage=negotiation')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('leads', 5)
                ->where('stageFilter', 'negotiation')
                ->where('leadsPagination.total', 5)
            );
    }

    public function test_leads_edit_soft_delete_role_gates_pipeline_rules_history_normalization_and_duplicates(): void
    {
        $owner = $this->createActiveOwner();
        $sales = User::factory()->create(['role' => UserRole::Sales, 'is_active' => true]);
        $qc = User::factory()->create(['role' => UserRole::Qc, 'is_active' => true]);

        $readyVehicle = Vehicle::factory()->create([
            'brand' => 'Toyota',
            'model' => 'Innova',
            'variant' => 'V AT',
            'year' => 2022,
            'status' => VehicleStatus::Ready,
        ]);
        $soldVehicle = Vehicle::factory()->sold()->create([
            'brand' => 'Honda',
            'model' => 'Jazz',
            'year' => 2019,
        ]);

        // QC role is forbidden from creating manual leads.
        $this->actingAs($qc)
            ->post('/admin/leads', [
                'customer_name' => 'Test QC',
                'phone' => '08123456789',
                'source' => 'Instagram',
            ])
            ->assertForbidden();

        // Lead for SOLD vehicle is rejected on server.
        $this->actingAs($owner)
            ->from('/admin/leads')
            ->post('/admin/leads', [
                'customer_name' => 'Pembeli Telat',
                'phone' => '08123456789',
                'vehicle_id' => $soldVehicle->id,
                'source' => 'Instagram',
            ])
            ->assertSessionHasErrors('vehicle_id');

        // Phone starting with 8xxx is normalized to 628xxx on store.
        $this->actingAs($owner)
            ->from('/admin/leads')
            ->post('/admin/leads', [
                'customer_name' => 'Pak Anton',
                'phone' => '812-3456-789',
                'vehicle_id' => $readyVehicle->id,
                'source' => 'Instagram',
                'offer_price' => 310_000_000,
                'notes' => 'Catatan awal.',
            ])
            ->assertRedirect('/admin/leads')
            ->assertSessionHasNoErrors();

        $lead = Lead::query()->latest('id')->firstOrFail();
        $this->assertSame('628123456789', $lead->phone);

        // Duplicate active phone + vehicle triggers duplicate_lead warning unless confirm_duplicate is true.
        $this->actingAs($owner)
            ->from('/admin/leads')
            ->post('/admin/leads', [
                'customer_name' => 'Pak Anton Duplikat',
                'phone' => '+62 812-3456-789',
                'vehicle_id' => $readyVehicle->id,
                'source' => 'Walk-in',
            ])
            ->assertSessionHasErrors('duplicate_lead');

        $this->actingAs($owner)
            ->from('/admin/leads')
            ->post('/admin/leads', [
                'customer_name' => 'Pak Anton Konfirmasi',
                'phone' => '+62 812-3456-789',
                'vehicle_id' => $readyVehicle->id,
                'source' => 'Walk-in',
                'confirm_duplicate' => true,
            ])
            ->assertRedirect('/admin/leads')
            ->assertSessionHasNoErrors();

        $duplicateLead = Lead::query()->where('customer_name', 'Pak Anton Konfirmasi')->firstOrFail();

        // Edit lead details (phone normalized from 8xxx) + notes, verify AuditLog records actor & before/after.
        $this->actingAs($owner)
            ->from('/admin/leads')
            ->patch("/admin/leads/{$lead->id}", [
                'customer_name' => 'Pak Anton Wijaya',
                'phone' => '813-9988-7766',
                'vehicle_id' => $readyVehicle->id,
                'source' => 'Form Nego',
                'offer_price' => 315_000_000,
                'stage' => 'negotiation',
                'notes' => 'Sudah cek unit, lanjut nego.',
            ])
            ->assertRedirect('/admin/leads')
            ->assertSessionHasNoErrors();

        $lead->refresh();
        $this->assertSame('Pak Anton Wijaya', $lead->customer_name);
        $this->assertSame('6281399887766', $lead->phone);
        $this->assertSame(315_000_000, $lead->offer_price);
        $this->assertSame(LeadStage::Negotiation, $lead->stage);

        $audit = AuditLog::query()
            ->where('auditable_type', Lead::class)
            ->where('auditable_id', $lead->id)
            ->where('action', 'lead.updated')
            ->latest('id')
            ->first();
        $this->assertNotNull($audit);
        $this->assertSame($owner->id, $audit->user_id);
        $this->assertSame('Catatan awal.', $audit->before['notes']);
        $this->assertSame('Sudah cek unit, lanjut nego.', $audit->after['notes']);
        $this->assertSame('new', $audit->before['stage']);
        $this->assertSame('negotiation', $audit->after['stage']);

        // Moving to Deal on active vehicle triggers deal_prompt_vehicle flash.
        $this->actingAs($owner)
            ->from('/admin/leads')
            ->patch("/admin/leads/{$lead->id}", [
                'stage' => 'deal',
            ])
            ->assertRedirect('/admin/leads')
            ->assertSessionHas('deal_prompt_vehicle', fn (array $prompt): bool => $prompt['id'] === (string) $readyVehicle->id
                && $prompt['buyerPhone'] === '6281399887766');

        // Cancelled -> Deal transition must be rejected.
        $this->actingAs($owner)
            ->from('/admin/leads')
            ->patch("/admin/leads/{$duplicateLead->id}", ['stage' => 'cancelled'])
            ->assertSessionHasNoErrors();

        $this->actingAs($owner)
            ->from('/admin/leads')
            ->patch("/admin/leads/{$duplicateLead->id}", ['stage' => 'deal'])
            ->assertSessionHasErrors('stage');

        // Sales cannot delete leads; QC cannot delete leads; Owner can soft-delete.
        $this->actingAs($sales)->delete("/admin/leads/{$duplicateLead->id}")->assertForbidden();
        $this->actingAs($qc)->delete("/admin/leads/{$duplicateLead->id}")->assertForbidden();

        $this->actingAs($owner)
            ->from('/admin/leads')
            ->delete("/admin/leads/{$duplicateLead->id}")
            ->assertRedirect('/admin/leads')
            ->assertSessionHas('success');

        $this->assertSoftDeleted('leads', ['id' => $duplicateLead->id]);
    }

    public function test_analytics_ranks_vehicles_by_real_click_count_and_excludes_voided_transactions_from_top_models(): void
    {
        $owner = $this->createActiveOwner();

        $topClicked = Vehicle::factory()->create([
            'brand' => 'Honda',
            'model' => 'HR-V',
            'variant' => 'SE CVT',
            'year' => 2022,
            'status' => VehicleStatus::Ready,
        ]);

        $secondClicked = Vehicle::factory()->create([
            'brand' => 'Toyota',
            'model' => 'Rush',
            'variant' => '1.5 G AT',
            'year' => 2021,
            'status' => VehicleStatus::Booked,
        ]);

        // Zero-click active vehicle with MANY leads proves clicksByVehicle uses real visits, NOT lead count,
        // and activeVehiclesCount counts ALL non-SOLD units (4 active here), not just top-6 clicked rows.
        $zeroClicksManyLeads = Vehicle::factory()->create([
            'brand' => 'Daihatsu',
            'model' => 'Terios',
            'variant' => 'R AT',
            'year' => 2020,
            'status' => VehicleStatus::ComingSoon,
        ]);

        Lead::factory()->count(3)->create([
            'vehicle_id' => $zeroClicksManyLeads->id,
            'vehicle_label' => 'Daihatsu Terios R AT (2020)',
            'source' => LeadSource::Instagram,
            'stage' => LeadStage::New,
        ]);
        Lead::factory()->count(2)->create([
            'vehicle_id' => $zeroClicksManyLeads->id,
            'vehicle_label' => 'Daihatsu Terios R AT (2020)',
            'source' => LeadSource::Instagram,
            'stage' => LeadStage::Deal,
        ]);

        Lead::factory()->count(2)->create([
            'vehicle_id' => $topClicked->id,
            'vehicle_label' => 'Honda HR-V SE CVT (2022)',
            'source' => LeadSource::WebsiteWa,
            'stage' => LeadStage::New,
        ]);
        Lead::factory()->count(1)->create([
            'vehicle_id' => $topClicked->id,
            'vehicle_label' => 'Honda HR-V SE CVT (2022)',
            'source' => LeadSource::WebsiteWa,
            'stage' => LeadStage::Deal,
        ]);

        // Active sale vs voided sale.
        $soldActiveVehicle = Vehicle::factory()->sold()->create([
            'brand' => 'Toyota',
            'model' => 'Innova',
            'variant' => '2.4 G Diesel',
            'year' => 2021,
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
            'status' => VehicleStatus::Ready,
        ]);
        SaleTransaction::factory()->voided()->create([
            'vehicle_id' => $voidedVehicle->id,
            'vehicle_label' => 'Honda Brio RS CVT (2022)',
            'brand' => 'Honda',
            'days_to_sell' => 44,
        ]);

        $this->seedVisits($topClicked->id, 12, '2026-12-10');
        $this->seedVisits($secondClicked->id, 7, '2026-12-10');
        $this->seedVisits($soldActiveVehicle->id, 5, '2026-12-10');
        $this->seedVisits($voidedVehicle->id, 3, '2026-12-10');

        $this->actingAs($owner)
            ->get('/admin/analitik')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('admin/AdminAnalyticsPage')
                ->where('period', null)
                ->where('periodLabel', 'Sepanjang Masa')
                ->where('avgDaysToSell', 12)
                ->where('soldCount', 1)
                ->where('totalLeads', 8)
                ->where('activeVehiclesCount', 4)
                ->where('activeClicks', 22)
                ->where('soldClicks', 5)
                ->where('totalClicks', 27)
                ->has('topModels', 1)
                ->where('topModels.0.label', 'Toyota Innova')
                ->where('topModels.0.sold', 1)
                ->where('topModels.0.avgDays', 12)
                ->has('clicksByVehicle', 4)
                ->where('clicksByVehicle.0.id', (string) $topClicked->id)
                ->where('clicksByVehicle.0.clicks', 12)
                ->where('clicksByVehicle.1.id', (string) $secondClicked->id)
                ->where('clicksByVehicle.1.clicks', 7)
                ->has('leadsByChannel', 2)
                ->where('leadsByChannel.0.channel', 'Instagram')
                ->where('leadsByChannel.0.leads', 5)
                ->where('leadsByChannel.0.deals', 2)
                ->where('leadsByChannel.0.conversionRate', 40)
                ->where('leadsByChannel.0.pct', 63)
                ->where('leadsByChannel.1.channel', 'Website WA')
                ->where('leadsByChannel.1.leads', 3)
                ->where('leadsByChannel.1.deals', 1)
                ->where('leadsByChannel.1.conversionRate', 33)
                ->where('leadsByChannel.1.pct', 37)
            );
    }

    public function test_analytics_period_filter_model_grouping_top_10_and_lead_channel_rounding(): void
    {
        $owner = $this->createActiveOwner();

        // Two different years/variants of Toyota Avanza sold in 2026-12 must merge into 1 ranking row.
        $avanza2021 = Vehicle::factory()->sold()->create(['brand' => 'Toyota', 'model' => 'Avanza', 'variant' => '1.3 E', 'year' => 2021]);
        $avanza2023 = Vehicle::factory()->sold()->create(['brand' => 'Toyota', 'model' => 'Avanza', 'variant' => '1.5 G CVT', 'year' => 2023]);
        SaleTransaction::factory()->create([
            'vehicle_id' => $avanza2021->id,
            'vehicle_label' => 'Toyota Avanza 1.3 E (2021)',
            'brand' => 'Toyota',
            'days_to_sell' => 10,
            'sold_at' => '2026-12-05 10:00:00',
        ]);
        SaleTransaction::factory()->create([
            'vehicle_id' => $avanza2023->id,
            'vehicle_label' => 'Toyota Avanza 1.5 G CVT (2023)',
            'brand' => 'Toyota',
            'days_to_sell' => 20,
            'sold_at' => '2026-12-12 10:00:00',
        ]);

        // 10 additional distinct models sold in 2026-12 to verify Top 10 cap (11 total models -> 10 returned).
        for ($i = 1; $i <= 10; $i++) {
            $v = Vehicle::factory()->sold()->create([
                'brand' => 'Brand'.$i,
                'model' => 'Model'.$i,
                'year' => 2022,
            ]);
            SaleTransaction::factory()->create([
                'vehicle_id' => $v->id,
                'vehicle_label' => "Brand{$i} Model{$i} (2022)",
                'brand' => "Brand{$i}",
                'days_to_sell' => 15 + $i,
                'sold_at' => '2026-12-08 10:00:00',
            ]);
        }

        // One sale in 2026-11 to prove period filtering isolates months cleanly.
        $novVehicle = Vehicle::factory()->sold()->create(['brand' => 'Suzuki', 'model' => 'Ertiga', 'year' => 2020]);
        SaleTransaction::factory()->create([
            'vehicle_id' => $novVehicle->id,
            'vehicle_label' => 'Suzuki Ertiga (2020)',
            'brand' => 'Suzuki',
            'days_to_sell' => 7,
            'sold_at' => '2026-11-15 10:00:00',
        ]);

        // Active unit + visits split across Nov and Dec.
        $readyUnit = Vehicle::factory()->create(['brand' => 'Honda', 'model' => 'City', 'year' => 2022, 'status' => VehicleStatus::Ready]);
        $this->seedVisits($readyUnit->id, 4, '2026-12-10');
        $this->seedVisits($novVehicle->id, 2, '2026-11-14');

        // 3 equal lead channels in 2026-12 (1 each -> 34 + 33 + 33 = 100%).
        foreach ([LeadSource::WebsiteWa, LeadSource::Instagram, LeadSource::WalkIn] as $src) {
            Lead::factory()->create([
                'source' => $src,
                'stage' => $src === LeadSource::WebsiteWa ? LeadStage::Deal : LeadStage::New,
                'created_at' => '2026-12-10 12:00:00',
            ]);
        }
        // 1 lead in 2026-11.
        Lead::factory()->create([
            'source' => LeadSource::FormNego,
            'stage' => LeadStage::Deal,
            'created_at' => '2026-11-15 12:00:00',
        ]);

        // Filter 2026-12: merged Toyota Avanza top 1, capped at 10 models, only Dec visits & leads, pct sum = 100.
        $decResponse = $this->actingAs($owner)
            ->get('/admin/analitik?period=2026-12')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('admin/AdminAnalyticsPage')
                ->where('period', '2026-12')
                ->where('periodLabel', 'Desember 2026')
                ->where('soldCount', 12)
                ->where('activeVehiclesCount', 1)
                ->where('activeClicks', 4)
                ->where('soldClicks', 0)
                ->where('totalClicks', 4)
                ->where('totalLeads', 3)
                ->has('topModels', 10)
                ->where('topModels.0.label', 'Toyota Avanza')
                ->where('topModels.0.sold', 2)
                ->where('topModels.0.avgDays', 15)
                ->has('leadsByChannel', 3)
            );

        $decChannels = $decResponse->viewData('page')['props']['leadsByChannel'];
        $this->assertSame(100, array_sum(array_column($decChannels, 'pct')));

        // Filter 2026-11: completely isolated to November data.
        $this->actingAs($owner)
            ->get('/admin/analitik?period=2026-11')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('period', '2026-11')
                ->where('periodLabel', 'November 2026')
                ->where('soldCount', 1)
                ->where('avgDaysToSell', 7)
                ->where('activeClicks', 0)
                ->where('soldClicks', 2)
                ->where('totalClicks', 2)
                ->where('totalLeads', 1)
                ->has('topModels', 1)
                ->where('topModels.0.label', 'Suzuki Ertiga')
                ->where('leadsByChannel.0.channel', 'Form Nego')
                ->where('leadsByChannel.0.deals', 1)
                ->where('leadsByChannel.0.conversionRate', 100)
                ->where('leadsByChannel.0.pct', 100)
            );
    }

    private function seedVisits(int $vehicleId, int $count, string $date): void
    {
        $rows = [];
        for ($i = 1; $i <= $count; $i++) {
            $rows[] = [
                'vehicle_id' => $vehicleId,
                'ip_hash' => hash('sha256', "test-{$vehicleId}-{$date}-{$i}"),
                'visited_date' => $date,
                'created_at' => "{$date} 10:00:00",
            ];
        }
        DB::table('vehicle_visits')->insert($rows);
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

    public function test_settings_update_is_owner_only_records_audit_log_and_validates_wa_handle_and_maps_url(): void
    {
        $owner = $this->createActiveOwner();
        $sales = User::factory()->create(['role' => UserRole::Sales, 'is_active' => true]);
        $finance = User::factory()->create(['role' => UserRole::Finance, 'is_active' => true]);
        $qc = User::factory()->create(['role' => UserRole::Qc, 'is_active' => true]);

        $setting = ShowroomSetting::create(ShowroomSetting::defaults());

        $validPayload = [
            'brand_name' => 'MOBILBAGUS PADANG',
            'pic_name' => 'Bang Putra',
            'address' => 'Jl. Belanti Raya No. 5B, Padang',
            'whatsapp_number' => '0812-7788-9900',
            'whatsapp_display' => '0812-7788-9900',
            'operating_hours' => 'Senin – Minggu, 09:00 – 18:00 WIB',
            'instagram_handle' => '@mobilbagus_padang',
            'tiktok_handle' => '@mobilbagus.01',
            'maps_url' => 'https://maps.app.goo.gl/oarLomiHcgMuKgHF6',
        ];

        // Non-Owner roles (Sales, Finance, QC) may view settings read-only but are forbidden (403) from updating.
        foreach ([$sales, $finance, $qc] as $nonOwner) {
            $this->actingAs($nonOwner)
                ->get('/admin/settings')
                ->assertOk()
                ->assertInertia(fn (Assert $page) => $page->where('canUpdateSettings', false));

            $this->actingAs($nonOwner)
                ->put('/admin/settings', $validPayload)
                ->assertForbidden();
        }

        $this->assertSame('628126718086', $setting->fresh()->whatsapp_number);
        $this->assertSame(0, AuditLog::where('action', 'settings.updated')->count());

        // Owner sees canUpdateSettings=true and invalid WA/handle/maps_url are rejected.
        $this->actingAs($owner)
            ->get('/admin/settings')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->where('canUpdateSettings', true));

        $this->actingAs($owner)
            ->from('/admin/settings')
            ->put('/admin/settings', [
                ...$validPayload,
                'whatsapp_number' => '12345678',
                'instagram_handle' => '@bad/handle!',
                'tiktok_handle' => 'spasi tidak boleh',
                'maps_url' => 'https://evil.example.com/maps',
            ])
            ->assertSessionHasErrors(['whatsapp_number', 'instagram_handle', 'tiktok_handle', 'maps_url']);

        // Non-HTTPS Google Maps URL is also rejected.
        $this->actingAs($owner)
            ->from('/admin/settings')
            ->put('/admin/settings', [
                ...$validPayload,
                'maps_url' => 'http://maps.google.com/?q=Padang',
            ])
            ->assertSessionHasErrors(['maps_url']);

        // Owner succeeds with valid payload; WA is normalized to 628... and AuditLog records before/after.
        $this->actingAs($owner)
            ->from('/admin/settings')
            ->put('/admin/settings', $validPayload)
            ->assertRedirect('/admin/settings')
            ->assertSessionHasNoErrors();

        $setting->refresh();
        $this->assertSame('6281277889900', $setting->whatsapp_number);
        $this->assertSame('Jl. Belanti Raya No. 5B, Padang', $setting->address);

        $audit = AuditLog::query()
            ->where('action', 'settings.updated')
            ->where('auditable_type', ShowroomSetting::class)
            ->where('auditable_id', $setting->id)
            ->latest('id')
            ->first();

        $this->assertNotNull($audit);
        $this->assertSame($owner->id, $audit->user_id);
        $this->assertSame('628126718086', $audit->before['whatsapp_number']);
        $this->assertSame('6281277889900', $audit->after['whatsapp_number']);
        $this->assertSame('Jl. Belanti Raya No. 5, Padang, Sumatera Barat', $audit->before['address']);
        $this->assertSame('Jl. Belanti Raya No. 5B, Padang', $audit->after['address']);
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

        // Non-HTTPS endpoint must be rejected to prevent internal SSRF.
        $this->postJson('/admin/push-subscriptions', [
            'endpoint' => 'http://127.0.0.1/fake-push',
            'keys' => [
                'p256dh' => 'BIPUL12DLfytvTajnflr2PRlA62p9x7x7Q6H1L1vZ2qQ',
                'auth' => '8eDyX_uCN0XRhSbY5GUzHg',
            ],
            'content_encoding' => 'aes128gcm',
        ])->assertUnprocessable()->assertJsonValidationErrors('endpoint');

        // Store valid HTTPS VAPID push subscription.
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

        // Without VAPID keys configured, sendTest returns friendly error flash (not 500).
        Config::set('webpush.vapid.public_key', null);
        Config::set('webpush.vapid.private_key', null);
        $this->from('/admin/settings')
            ->post('/admin/push-subscriptions/test')
            ->assertRedirect('/admin/settings')
            ->assertSessionHas('error', 'Kunci VAPID Web Push belum dikonfigurasi di server.');

        Notification::assertNothingSent();

        // With VAPID keys configured, sendTest dispatches TestAdminWebPushNotification and creates ZERO leads!
        Config::set('webpush.vapid.public_key', 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U');
        Config::set('webpush.vapid.private_key', 'test-private-key');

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
