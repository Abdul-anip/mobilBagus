<?php

namespace Tests\Feature;

use App\Enums\LeadSource;
use App\Enums\LeadStage;
use App\Enums\UserRole;
use App\Models\Lead;
use App\Models\ShowroomSetting;
use App\Models\User;
use App\Models\Vehicle;
use App\Notifications\NewLeadWebPushNotification;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use NotificationChannels\WebPush\WebPushChannel;
use Tests\TestCase;

class LeadSubmissionAndPushTest extends TestCase
{
    use RefreshDatabase;

    public function test_inquiry_creates_lead_and_queues_webpush_notification_to_active_owner(): void
    {
        Notification::fake();
        ShowroomSetting::create(ShowroomSetting::defaults());

        $activeOwner = User::factory()->create([
            'name' => 'Bang Putra',
            'role' => UserRole::Owner,
            'is_active' => true,
        ]);
        $activeOwner->updatePushSubscription(
            'https://fcm.googleapis.com/fcm/send/owner-sub-1',
            'BIPUL12DLfytvTajnflr2PRlA62p9x7x7Q6H1L1vZ2qQ',
            '8eDyX_uCN0XRhSbY5GUzHg',
            'aes128gcm',
        );

        $inactiveOwner = User::factory()->inactive()->create([
            'name' => 'Former Admin',
            'role' => UserRole::Owner,
        ]);
        $inactiveOwner->updatePushSubscription(
            'https://fcm.googleapis.com/fcm/send/inactive-sub-1',
            'BIPUL12DLfytvTajnflr2PRlA62p9x7x7Q6H1L1vZ2qQ',
            '8eDyX_uCN0XRhSbY5GUzHg',
            'aes128gcm',
        );

        $activeQc = User::factory()->create([
            'name' => 'Staf QC',
            'role' => UserRole::Qc,
            'is_active' => true,
        ]);
        $activeQc->updatePushSubscription(
            'https://fcm.googleapis.com/fcm/send/qc-sub-1',
            'BIPUL12DLfytvTajnflr2PRlA62p9x7x7Q6H1L1vZ2qQ',
            '8eDyX_uCN0XRhSbY5GUzHg',
            'aes128gcm',
        );

        $unsubscribedSales = User::factory()->create([
            'name' => 'Sales Tanpa Push',
            'role' => UserRole::Sales,
            'is_active' => true,
        ]);

        $vehicle = Vehicle::factory()->create([
            'brand' => 'Honda',
            'model' => 'HR-V',
            'variant' => 'SE CVT',
            'year' => 2022,
            'price_cash' => 295_000_000,
        ]);

        $response = $this->from('/mobil/'.$vehicle->slug)->post('/inquiries', [
            'customer_name' => 'Budi Santoso',
            'phone' => '0812-6718-086',
            'vehicle_id' => $vehicle->id,
            'source' => 'Website WA',
            'notes' => 'Halo Bang Putra, apakah unit HR-V ini masih tersedia untuk cek besok?',
            'whatsapp_consent' => true,
        ]);

        $response->assertRedirect('/mobil/'.$vehicle->slug)
            ->assertSessionHas('success');

        $lead = Lead::query()->latest('id')->first();
        $this->assertNotNull($lead);
        $this->assertSame('Budi Santoso', $lead->customer_name);
        $this->assertSame('628126718086', $lead->phone);
        $this->assertSame($vehicle->id, $lead->vehicle_id);
        $this->assertSame('Honda HR-V SE CVT (2022)', $lead->vehicle_label);
        $this->assertSame(LeadSource::WebsiteWa, $lead->source);
        $this->assertSame(LeadStage::New, $lead->stage);
        $this->assertNull($lead->offer_price);
        $this->assertNotNull($lead->whatsapp_consent_at);

        Notification::assertSentTo(
            $activeOwner,
            NewLeadWebPushNotification::class,
            function (NewLeadWebPushNotification $notification) use ($activeOwner, $lead): bool {
                $this->assertInstanceOf(ShouldQueue::class, $notification);
                $this->assertSame(3, $notification->tries);
                $this->assertSame([10, 60], $notification->backoff);
                $this->assertSame([WebPushChannel::class], $notification->via($activeOwner));

                $payload = $notification->toWebPush($activeOwner, $notification)->toArray();

                $this->assertSame(['url' => '/admin/leads'], $payload['data']);
                $this->assertSame("mobilbagus-lead-{$lead->id}", $payload['tag']);
                $this->assertSame('/icons/icon-192.png', $payload['icon']);
                $this->assertSame('/icons/icon-192.png', $payload['badge']);
                $this->assertStringContainsString('Budi Santoso', $payload['title']);
                $this->assertStringContainsString('Website WA', $payload['title']);
                $this->assertStringContainsString('Honda HR-V SE CVT (2022)', $payload['body']);

                return true;
            }
        );

        Notification::assertNotSentTo($inactiveOwner, NewLeadWebPushNotification::class);
        Notification::assertNotSentTo($activeQc, NewLeadWebPushNotification::class);
        Notification::assertNotSentTo($unsubscribedSales, NewLeadWebPushNotification::class);

        // General consultation without vehicle_id and omitted source defaults cleanly.
        $generalResponse = $this->from('/')->post('/inquiries', [
            'customer_name' => 'Siti Rahma',
            'phone' => '081365432109',
            'notes' => 'Saya mencari SUV matic budget 250 juta.',
            'whatsapp_consent' => true,
        ]);

        $generalResponse->assertRedirect('/')
            ->assertSessionHas('success');

        $this->assertDatabaseHas('leads', [
            'customer_name' => 'Siti Rahma',
            'vehicle_id' => null,
            'vehicle_label' => 'Konsultasi Umum Showroom',
            'source' => LeadSource::WebsiteWa->value,
            'stage' => LeadStage::New->value,
        ]);
    }

    public function test_nego_inquiry_saves_offer_price_and_rejects_offer_below_50_percent(): void
    {
        Notification::fake();
        ShowroomSetting::create(ShowroomSetting::defaults());

        $activeOwner = User::factory()->create([
            'role' => UserRole::Owner,
            'is_active' => true,
        ]);
        $activeOwner->updatePushSubscription(
            'https://fcm.googleapis.com/fcm/send/owner-sub-'.$activeOwner->id,
            'BIPUL12DLfytvTajnflr2PRlA62p9x7x7Q6H1L1vZ2qQ',
            '8eDyX_uCN0XRhSbY5GUzHg',
            'aes128gcm',
        );

        $vehicle = Vehicle::factory()->create([
            'brand' => 'Toyota',
            'model' => 'Rush',
            'variant' => '1.5 G AT',
            'year' => 2021,
            'price_cash' => 228_000_000,
        ]);

        // Form Nego requires vehicle_id.
        $this->from('/mobil/'.$vehicle->slug)->post('/inquiries', [
            'customer_name' => 'Andi Wijaya',
            'phone' => '08126718086',
            'source' => 'Form Nego',
            'offer_price' => 215_000_000,
            'whatsapp_consent' => true,
        ])->assertRedirect('/mobil/'.$vehicle->slug)
            ->assertSessionHasErrors('vehicle_id');

        // Form Nego requires offer_price.
        $this->from('/mobil/'.$vehicle->slug)->post('/inquiries', [
            'customer_name' => 'Andi Wijaya',
            'phone' => '08126718086',
            'vehicle_id' => $vehicle->id,
            'source' => 'Form Nego',
            'whatsapp_consent' => true,
        ])->assertRedirect('/mobil/'.$vehicle->slug)
            ->assertSessionHasErrors('offer_price');

        // Offer below 50% of price_cash (114M) must be rejected.
        $this->from('/mobil/'.$vehicle->slug)->post('/inquiries', [
            'customer_name' => 'Andi Wijaya',
            'phone' => '08126718086',
            'vehicle_id' => $vehicle->id,
            'source' => 'Form Nego',
            'offer_price' => 100_000_000,
            'whatsapp_consent' => true,
        ])->assertSessionHasErrors('offer_price');

        // Lower-priced vehicle (Rp10M) accepts a >= 50% offer (Rp9M).
        $budgetVehicle = Vehicle::factory()->create(['price_cash' => 10_000_000]);
        $this->from('/mobil/'.$budgetVehicle->slug)->post('/inquiries', [
            'customer_name' => 'Dedi Kurnia',
            'phone' => '081377788899',
            'vehicle_id' => $budgetVehicle->id,
            'source' => 'Form Nego',
            'offer_price' => 9_000_000,
            'whatsapp_consent' => true,
        ])->assertRedirect('/mobil/'.$budgetVehicle->slug)
            ->assertSessionHas('success');

        $response = $this->from('/mobil/'.$vehicle->slug)->post('/inquiries', [
            'customer_name' => 'Andi Wijaya',
            'phone' => '08126718086',
            'vehicle_id' => $vehicle->id,
            'source' => 'Form Nego',
            'offer_price' => 215_000_000,
            'notes' => 'Siap cash keras besok di showroom.',
            'whatsapp_consent' => true,
        ]);

        $response->assertRedirect('/mobil/'.$vehicle->slug)
            ->assertSessionHas('success');

        $lead = Lead::query()->latest('id')->first();
        $this->assertNotNull($lead);
        $this->assertSame(LeadSource::FormNego, $lead->source);
        $this->assertSame(LeadStage::New, $lead->stage);
        $this->assertSame(215_000_000, $lead->offer_price);
        $this->assertStringContainsString('Rp215.000.000', $lead->notes);
        $this->assertStringContainsString('Siap cash keras besok di showroom.', $lead->notes);

        Notification::assertSentTo($activeOwner, NewLeadWebPushNotification::class);
    }

    public function test_test_drive_validates_schedule_slots_and_30_day_range(): void
    {
        Notification::fake();

        $activeOwner = User::factory()->create([
            'role' => UserRole::Owner,
            'is_active' => true,
        ]);
        $activeOwner->updatePushSubscription(
            'https://fcm.googleapis.com/fcm/send/owner-sub-'.$activeOwner->id,
            'BIPUL12DLfytvTajnflr2PRlA62p9x7x7Q6H1L1vZ2qQ',
            '8eDyX_uCN0XRhSbY5GUzHg',
            'aes128gcm',
        );

        $vehicle = Vehicle::factory()->create([
            'brand' => 'Mitsubishi',
            'model' => 'Xpander',
            'variant' => 'Ultimate AT',
            'year' => 2022,
        ]);

        $visitDate = now()->addDay()->toDateString();

        // Past visit dates are rejected.
        $this->from('/mobil/'.$vehicle->slug)->post('/test-drives', [
            'customer_name' => 'Randi Pratama',
            'phone' => '081365432100',
            'vehicle_id' => $vehicle->id,
            'visit_date' => now()->subDay()->toDateString(),
            'visit_time' => '14:00 WIB',
            'whatsapp_consent' => true,
        ])->assertSessionHasErrors('visit_date');

        // Visit date > 30 days ahead is rejected.
        $this->from('/mobil/'.$vehicle->slug)->post('/test-drives', [
            'customer_name' => 'Randi Pratama',
            'phone' => '081365432100',
            'vehicle_id' => $vehicle->id,
            'visit_date' => now()->addDays(31)->toDateString(),
            'visit_time' => '14:00 WIB',
            'whatsapp_consent' => true,
        ])->assertSessionHasErrors('visit_date');

        // Visit time outside operational slots is rejected.
        $this->from('/mobil/'.$vehicle->slug)->post('/test-drives', [
            'customer_name' => 'Randi Pratama',
            'phone' => '081365432100',
            'vehicle_id' => $vehicle->id,
            'visit_date' => $visitDate,
            'visit_time' => '23:00 WIB',
            'whatsapp_consent' => true,
        ])->assertSessionHasErrors('visit_time');

        $response = $this->from('/mobil/'.$vehicle->slug)->post('/test-drives', [
            'customer_name' => 'Randi Pratama',
            'phone' => '0813-6543-2100',
            'vehicle_id' => $vehicle->id,
            'visit_date' => $visitDate,
            'visit_time' => '14:00 WIB',
            'notes' => 'Datang bersama mekanik.',
            'whatsapp_consent' => true,
        ]);

        $response->assertRedirect('/mobil/'.$vehicle->slug)
            ->assertSessionHas('success', 'Jadwal cek unit terkirim! Tim kami akan segera mengonfirmasi via WhatsApp.');

        $lead = Lead::query()->latest('id')->first();
        $this->assertNotNull($lead);
        $this->assertSame('Randi Pratama', $lead->customer_name);
        $this->assertSame('6281365432100', $lead->phone);
        $this->assertSame($vehicle->id, $lead->vehicle_id);
        $this->assertSame('Mitsubishi Xpander Ultimate AT (2022)', $lead->vehicle_label);
        $this->assertSame(LeadSource::TestDrive, $lead->source);
        $this->assertSame(LeadStage::VisitScheduled, $lead->stage);
        $this->assertStringContainsString($visitDate, $lead->notes);
        $this->assertStringContainsString('14:00 WIB', $lead->notes);
        $this->assertStringContainsString('Datang bersama mekanik.', $lead->notes);

        Notification::assertSentTo($activeOwner, NewLeadWebPushNotification::class);
    }

    public function test_duplicate_lead_within_one_hour_and_honeypot_do_not_create_duplicate_lead_or_push(): void
    {
        Notification::fake();
        ShowroomSetting::create(ShowroomSetting::defaults());

        $owner = User::factory()->create(['role' => UserRole::Owner, 'is_active' => true]);
        $owner->updatePushSubscription(
            'https://fcm.googleapis.com/fcm/send/owner-sub-'.$owner->id,
            'BIPUL12DLfytvTajnflr2PRlA62p9x7x7Q6H1L1vZ2qQ',
            '8eDyX_uCN0XRhSbY5GUzHg',
            'aes128gcm',
        );
        $vehicle = Vehicle::factory()->create();

        // Honeypot filled -> silent drop (0 leads, 0 push).
        $this->withServerVariables(['REMOTE_ADDR' => '10.40.0.1'])
            ->post('/inquiries', [
                'customer_name' => 'Bot Spam',
                'phone' => '081211112222',
                'vehicle_id' => $vehicle->id,
                'notes' => 'Spam link',
                'whatsapp_consent' => true,
                'website' => 'https://spam.example',
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertDatabaseCount('leads', 0);
        Notification::assertNothingSent();

        // First real submission creates lead and sends 1 push.
        $this->withServerVariables(['REMOTE_ADDR' => '10.40.0.2'])
            ->post('/inquiries', [
                'customer_name' => 'Pak Anton',
                'phone' => '0812-3333-4444',
                'vehicle_id' => $vehicle->id,
                'notes' => 'Minat cek unit ini',
                'whatsapp_consent' => true,
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertDatabaseCount('leads', 1);
        Notification::assertSentToTimes($owner, NewLeadWebPushNotification::class, 1);

        // Second submission for SAME phone (+62 format) + SAME vehicle within 1 hour -> deduped (no 2nd lead, no 2nd push).
        $this->withServerVariables(['REMOTE_ADDR' => '10.40.0.3'])
            ->post('/inquiries', [
                'customer_name' => 'Pak Anton',
                'phone' => '+62 812 3333 4444',
                'vehicle_id' => $vehicle->id,
                'notes' => 'Kirim ulang pesan sama',
                'whatsapp_consent' => true,
            ])
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->assertDatabaseCount('leads', 1);
        Notification::assertSentToTimes($owner, NewLeadWebPushNotification::class, 1);
    }

    public function test_sold_vehicle_and_missing_whatsapp_consent_are_rejected_on_public_forms(): void
    {
        Notification::fake();
        ShowroomSetting::create(ShowroomSetting::defaults());

        $soldVehicle = Vehicle::factory()->sold()->create();
        $readyVehicle = Vehicle::factory()->create();

        // SOLD vehicle rejected on both /inquiries and /test-drives.
        $this->post('/inquiries', [
            'customer_name' => 'Calon Pembeli',
            'phone' => '081255556666',
            'vehicle_id' => $soldVehicle->id,
            'notes' => 'Apakah masih ada?',
            'whatsapp_consent' => true,
        ])->assertSessionHasErrors('vehicle_id');

        $this->post('/test-drives', [
            'customer_name' => 'Calon Pembeli',
            'phone' => '081255556666',
            'vehicle_id' => $soldVehicle->id,
            'visit_date' => now()->addDay()->toDateString(),
            'visit_time' => '10:00 WIB',
            'whatsapp_consent' => true,
        ])->assertSessionHasErrors('vehicle_id');

        // Missing whatsapp_consent rejected on both endpoints.
        $this->post('/inquiries', [
            'customer_name' => 'Tanpa Consent',
            'phone' => '081255557777',
            'vehicle_id' => $readyVehicle->id,
            'notes' => 'Halo',
        ])->assertSessionHasErrors('whatsapp_consent');

        $this->post('/test-drives', [
            'customer_name' => 'Tanpa Consent',
            'phone' => '081255557777',
            'vehicle_id' => $readyVehicle->id,
            'visit_date' => now()->addDay()->toDateString(),
            'visit_time' => '10:00 WIB',
        ])->assertSessionHasErrors('whatsapp_consent');

        $this->assertDatabaseCount('leads', 0);
    }

    public function test_invalid_indonesian_phone_number_fails_validation(): void
    {
        Notification::fake();

        $vehicle = Vehicle::factory()->create();

        foreach (['12345', 'abc', '+15551234567'] as $index => $invalidPhone) {
            $this->withServerVariables(['REMOTE_ADDR' => "10.20.0.{$index}"])
                ->post('/inquiries', [
                    'customer_name' => 'Test User',
                    'phone' => $invalidPhone,
                    'vehicle_id' => $vehicle->id,
                    'source' => 'Website WA',
                    'notes' => 'Cek unit',
                    'whatsapp_consent' => true,
                ])
                ->assertSessionHasErrors('phone');
        }

        // Also verify /test-drives rejects invalid phone numbers.
        $this->withServerVariables(['REMOTE_ADDR' => '10.20.0.99'])
            ->post('/test-drives', [
                'customer_name' => 'Test User',
                'phone' => '+15551234567',
                'vehicle_id' => $vehicle->id,
                'visit_date' => now()->addDay()->toDateString(),
                'visit_time' => '10:00 WIB',
                'whatsapp_consent' => true,
            ])
            ->assertSessionHasErrors('phone');

        $this->assertDatabaseCount('leads', 0);

        // Valid Indonesian WhatsApp formats with formatting characters are normalized to 62... & accepted.
        $this->withServerVariables(['REMOTE_ADDR' => '10.20.1.1'])
            ->from('/')
            ->post('/inquiries', [
                'customer_name' => 'User Satu',
                'phone' => '0812-6718-086',
                'notes' => 'Tanya unit ready',
                'whatsapp_consent' => true,
            ])
            ->assertRedirect('/')
            ->assertSessionHasNoErrors();

        $this->withServerVariables(['REMOTE_ADDR' => '10.20.1.2'])
            ->from('/')
            ->post('/inquiries', [
                'customer_name' => 'User Dua',
                'phone' => '+62 813 9988 7766',
                'notes' => 'Tanya kredit',
                'whatsapp_consent' => true,
            ])
            ->assertRedirect('/')
            ->assertSessionHasNoErrors();

        $this->assertDatabaseHas('leads', [
            'customer_name' => 'User Satu',
            'phone' => '628126718086',
        ]);
        $this->assertDatabaseHas('leads', [
            'customer_name' => 'User Dua',
            'phone' => '6281399887766',
        ]);
    }

    public function test_public_submission_endpoints_rate_limit_after_5_requests_per_minute(): void
    {
        Notification::fake();

        $vehicle = Vehicle::factory()->create();

        // /inquiries enforces 5 requests per minute per IP.
        for ($i = 1; $i <= 5; $i++) {
            $this->withServerVariables(['REMOTE_ADDR' => '10.30.0.1'])
                ->from('/')
                ->post('/inquiries', [
                    'customer_name' => "Customer {$i}",
                    'phone' => "0812671808{$i}",
                    'notes' => "Pesan ke-{$i}",
                    'whatsapp_consent' => true,
                ])
                ->assertStatus(302);
        }

        $this->withServerVariables(['REMOTE_ADDR' => '10.30.0.1'])
            ->from('/')
            ->post('/inquiries', [
                'customer_name' => 'Customer 6',
                'phone' => '08126718089',
                'notes' => 'Pesan ke-6',
                'whatsapp_consent' => true,
            ])
            ->assertStatus(429);

        // /test-drives also enforces 5 requests per minute per IP.
        for ($i = 1; $i <= 5; $i++) {
            $this->withServerVariables(['REMOTE_ADDR' => '10.30.0.2'])
                ->from('/mobil/'.$vehicle->slug)
                ->post('/test-drives', [
                    'customer_name' => "Driver {$i}",
                    'phone' => "0813654321{$i}",
                    'vehicle_id' => $vehicle->id,
                    'visit_date' => now()->addDay()->toDateString(),
                    'visit_time' => '14:00 WIB',
                    'whatsapp_consent' => true,
                ])
                ->assertStatus(302);
        }

        $this->withServerVariables(['REMOTE_ADDR' => '10.30.0.2'])
            ->from('/mobil/'.$vehicle->slug)
            ->post('/test-drives', [
                'customer_name' => 'Driver 6',
                'phone' => '08136543219',
                'vehicle_id' => $vehicle->id,
                'visit_date' => now()->addDay()->toDateString(),
                'visit_time' => '14:00 WIB',
                'whatsapp_consent' => true,
            ])
            ->assertStatus(429);
    }
}
