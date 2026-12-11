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

        $inactiveOwner = User::factory()->inactive()->create([
            'name' => 'Former Admin',
            'role' => UserRole::Owner,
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
        ]);

        $response->assertRedirect('/mobil/'.$vehicle->slug)
            ->assertSessionHas('success');

        $lead = Lead::query()->latest('id')->first();
        $this->assertNotNull($lead);
        $this->assertSame('Budi Santoso', $lead->customer_name);
        $this->assertSame('08126718086', $lead->phone);
        $this->assertSame($vehicle->id, $lead->vehicle_id);
        $this->assertSame('Honda HR-V SE CVT (2022)', $lead->vehicle_label);
        $this->assertSame(LeadSource::WebsiteWa, $lead->source);
        $this->assertSame(LeadStage::New, $lead->stage);
        $this->assertNull($lead->offer_price);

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

        // General consultation without vehicle_id and omitted source defaults cleanly.
        $generalResponse = $this->from('/')->post('/inquiries', [
            'customer_name' => 'Siti Rahma',
            'phone' => '081365432109',
            'notes' => 'Saya mencari SUV matic budget 250 juta.',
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

    public function test_nego_inquiry_saves_offer_price_and_source_form_nego(): void
    {
        Notification::fake();
        ShowroomSetting::create(ShowroomSetting::defaults());

        $activeOwner = User::factory()->create([
            'role' => UserRole::Owner,
            'is_active' => true,
        ]);

        $vehicle = Vehicle::factory()->create([
            'brand' => 'Toyota',
            'model' => 'Rush',
            'variant' => '1.5 G AT',
            'year' => 2021,
            'price_cash' => 228_000_000,
        ]);

        // Form Nego requires offer_price.
        $this->from('/mobil/'.$vehicle->slug)->post('/inquiries', [
            'customer_name' => 'Andi Wijaya',
            'phone' => '08126718086',
            'vehicle_id' => $vehicle->id,
            'source' => 'Form Nego',
        ])->assertRedirect('/mobil/'.$vehicle->slug)
            ->assertSessionHasErrors('offer_price');

        $response = $this->from('/mobil/'.$vehicle->slug)->post('/inquiries', [
            'customer_name' => 'Andi Wijaya',
            'phone' => '08126718086',
            'vehicle_id' => $vehicle->id,
            'source' => 'Form Nego',
            'offer_price' => 215_000_000,
            'notes' => 'Siap cash keras besok di showroom.',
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

    public function test_test_drive_creates_lead_with_source_test_drive_and_stage_visit_scheduled(): void
    {
        Notification::fake();

        $activeOwner = User::factory()->create([
            'role' => UserRole::Owner,
            'is_active' => true,
        ]);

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
        ])->assertSessionHasErrors('visit_date');

        $response = $this->from('/mobil/'.$vehicle->slug)->post('/test-drives', [
            'customer_name' => 'Randi Pratama',
            'phone' => '0813-6543-2100',
            'vehicle_id' => $vehicle->id,
            'visit_date' => $visitDate,
            'visit_time' => '14:00 WIB',
            'notes' => 'Datang bersama mekanik.',
        ]);

        $response->assertRedirect('/mobil/'.$vehicle->slug)
            ->assertSessionHas('success', 'Jadwal cek unit terkirim! Tim kami akan segera mengonfirmasi via WhatsApp.');

        $lead = Lead::query()->latest('id')->first();
        $this->assertNotNull($lead);
        $this->assertSame('Randi Pratama', $lead->customer_name);
        $this->assertSame('081365432100', $lead->phone);
        $this->assertSame($vehicle->id, $lead->vehicle_id);
        $this->assertSame('Mitsubishi Xpander Ultimate AT (2022)', $lead->vehicle_label);
        $this->assertSame(LeadSource::TestDrive, $lead->source);
        $this->assertSame(LeadStage::VisitScheduled, $lead->stage);
        $this->assertStringContainsString($visitDate, $lead->notes);
        $this->assertStringContainsString('14:00 WIB', $lead->notes);
        $this->assertStringContainsString('Datang bersama mekanik.', $lead->notes);

        Notification::assertSentTo($activeOwner, NewLeadWebPushNotification::class);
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
            ])
            ->assertSessionHasErrors('phone');

        $this->assertDatabaseCount('leads', 0);

        // Valid Indonesian WhatsApp formats with formatting characters are normalized & accepted.
        $this->withServerVariables(['REMOTE_ADDR' => '10.20.1.1'])
            ->from('/')
            ->post('/inquiries', [
                'customer_name' => 'User Satu',
                'phone' => '0812-6718-086',
                'notes' => 'Tanya unit ready',
            ])
            ->assertRedirect('/')
            ->assertSessionHasNoErrors();

        $this->withServerVariables(['REMOTE_ADDR' => '10.20.1.2'])
            ->from('/')
            ->post('/inquiries', [
                'customer_name' => 'User Dua',
                'phone' => '+62 812 6718 086',
                'notes' => 'Tanya kredit',
            ])
            ->assertRedirect('/')
            ->assertSessionHasNoErrors();

        $this->assertDatabaseHas('leads', [
            'customer_name' => 'User Satu',
            'phone' => '08126718086',
        ]);
        $this->assertDatabaseHas('leads', [
            'customer_name' => 'User Dua',
            'phone' => '+628126718086',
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
                    'phone' => '08126718086',
                    'notes' => "Pesan ke-{$i}",
                ])
                ->assertStatus(302);
        }

        $this->withServerVariables(['REMOTE_ADDR' => '10.30.0.1'])
            ->from('/')
            ->post('/inquiries', [
                'customer_name' => 'Customer 6',
                'phone' => '08126718086',
                'notes' => 'Pesan ke-6',
            ])
            ->assertStatus(429);

        // /test-drives also enforces 5 requests per minute per IP.
        for ($i = 1; $i <= 5; $i++) {
            $this->withServerVariables(['REMOTE_ADDR' => '10.30.0.2'])
                ->from('/mobil/'.$vehicle->slug)
                ->post('/test-drives', [
                    'customer_name' => "Driver {$i}",
                    'phone' => '081365432100',
                    'vehicle_id' => $vehicle->id,
                    'visit_date' => now()->addDay()->toDateString(),
                    'visit_time' => '14:00 WIB',
                ])
                ->assertStatus(302);
        }

        $this->withServerVariables(['REMOTE_ADDR' => '10.30.0.2'])
            ->from('/mobil/'.$vehicle->slug)
            ->post('/test-drives', [
                'customer_name' => 'Driver 6',
                'phone' => '081365432100',
                'vehicle_id' => $vehicle->id,
                'visit_date' => now()->addDay()->toDateString(),
                'visit_time' => '14:00 WIB',
            ])
            ->assertStatus(429);
    }
}
