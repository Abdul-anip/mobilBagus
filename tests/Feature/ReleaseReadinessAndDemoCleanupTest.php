<?php

namespace Tests\Feature;

use App\Enums\PaymentMethod;
use App\Enums\UserRole;
use App\Enums\VehicleStatus;
use App\Models\Lead;
use App\Models\SaleTransaction;
use App\Models\ShowroomSetting;
use App\Models\User;
use App\Models\Vehicle;
use App\Models\VehiclePhoto;
use Database\Seeders\DemoSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class ReleaseReadinessAndDemoCleanupTest extends TestCase
{
    use RefreshDatabase;

    public function test_demo_seeder_throws_clear_error_in_production_environment(): void
    {
        $originalEnv = $this->app['env'];

        try {
            $this->app['env'] = 'production';

            $this->expectException(\RuntimeException::class);
            $this->expectExceptionMessage('DemoSeeder dilarang dijalankan di environment production');

            $this->artisan('db:seed', [
                '--class' => DemoSeeder::class,
                '--force' => true,
            ]);
        } finally {
            $this->app['env'] = $originalEnv;
        }
    }

    public function test_purge_demo_data_requires_confirmation_and_preserves_real_owner_units(): void
    {
        Http::fake(['https://api.pwnedpasswords.com/*' => Http::response('', 200)]);

        $this->withOwnerPasswordEnv('ReleaseStrongOwner#2026', function (): void {
            $this->artisan('db:seed', [
                '--class' => DemoSeeder::class,
                '--force' => true,
            ]);
        });

        // Add a real unit outside DemoSeeder codes and a real lead.
        $realVehicle = Vehicle::factory()->create([
            'code' => 'MB-2026-999',
            'brand' => 'Honda',
            'model' => 'Civic',
            'plate_code' => 'BA 9999 RL',
        ]);
        $realLead = Lead::factory()->create([
            'phone' => '6281199887766',
            'vehicle_id' => $realVehicle->id,
            'vehicle_label' => 'Honda Civic (2022)',
        ]);

        $this->assertSame(19, Vehicle::count());
        $this->assertSame(7, Lead::count());

        // Declining both confirmations deletes nothing.
        $this->artisan('showroom:purge-demo-data')
            ->expectsOutputToContain('MB-2026-001')
            ->expectsOutputToContain('MB-2026-S01')
            ->expectsConfirmation('Hapus Kelompok 1 (unit contoh beserta foto & transaksi terkait)? Unit di luar kode contoh tidak disentuh.', 'no')
            ->expectsConfirmation('Hapus Kelompok 2 (lead contoh DemoSeeder)?', 'no')
            ->expectsOutputToContain('0 unit, 0 foto, 0 transaksi, 0 lead')
            ->assertSuccessful();

        $this->assertSame(19, Vehicle::count());
        $this->assertSame(7, Lead::count());

        // Confirming both deletes ONLY demo data while preserving real unit and real lead.
        $this->artisan('showroom:purge-demo-data')
            ->expectsConfirmation('Hapus Kelompok 1 (unit contoh beserta foto & transaksi terkait)? Unit di luar kode contoh tidak disentuh.', 'yes')
            ->expectsConfirmation('Hapus Kelompok 2 (lead contoh DemoSeeder)?', 'yes')
            ->expectsOutputToContain('5 transaksi, 6 lead.')
            ->assertSuccessful();

        $this->assertSame(1, Vehicle::withTrashed()->count());
        $this->assertDatabaseHas('vehicles', ['id' => $realVehicle->id, 'code' => 'MB-2026-999']);
        $this->assertSame(0, VehiclePhoto::count());
        $this->assertSame(0, SaleTransaction::count());
        $this->assertSame(1, Lead::count());
        $this->assertDatabaseHas('leads', ['id' => $realLead->id]);
    }

    public function test_sold_gallery_without_buyer_quote_does_not_fabricate_testimonial_or_fallback_photo(): void
    {
        ShowroomSetting::create(ShowroomSetting::defaults());

        $owner = User::factory()->create(['role' => UserRole::Owner, 'is_active' => true]);
        $vehicle = Vehicle::factory()->create([
            'status' => VehicleStatus::Ready,
            'brand' => 'Toyota',
            'model' => 'Avanza',
            'year' => 2022,
        ]);

        $this->actingAs($owner)
            ->post("/admin/inventory/{$vehicle->id}/sold", [
                'buyer_name' => 'Pak Hendri',
                'buyer_phone' => '081234567890',
                'deal_price' => 210_000_000,
                'payment_method' => PaymentMethod::Cash->value,
                'buyer_quote' => '',
            ])
            ->assertRedirect();

        $tx = SaleTransaction::active()->where('vehicle_id', $vehicle->id)->firstOrFail();
        $this->assertNull($tx->buyer_quote);

        $response = $this->get('/terjual')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('customer/SoldGalleryPage')
                ->has('soldVehicles', 1)
                ->where('soldVehicles.0.buyerName', 'Pak H.')
                ->where('soldVehicles.0.buyerQuote', null)
                ->where('soldVehicles.0.photos', [])
            );

        $this->assertStringNotContainsString('Terima kasih Pak Hendri', $response->getContent());
        $this->assertStringNotContainsString('/cars/IMG_8462.PNG', $response->getContent());
    }

    public function test_pre_release_check_fails_on_demo_or_weak_owner_and_passes_on_clean_production_baseline(): void
    {
        Http::fake(['https://api.pwnedpasswords.com/*' => Http::response('', 200)]);

        // DemoSeeder state must FAIL pre-release check.
        $this->withOwnerPasswordEnv('ReleaseStrongOwner#2026', function (): void {
            $this->artisan('db:seed', [
                '--class' => DemoSeeder::class,
                '--force' => true,
            ]);
        });

        $this->artisan('showroom:check-release')
            ->expectsOutputToContain('FAIL')
            ->assertFailed();

        // Purge demo data -> now clean baseline passes.
        $this->artisan('showroom:purge-demo-data')
            ->expectsConfirmation('Hapus Kelompok 1 (unit contoh beserta foto & transaksi terkait)? Unit di luar kode contoh tidak disentuh.', 'yes')
            ->expectsConfirmation('Hapus Kelompok 2 (lead contoh DemoSeeder)?', 'yes')
            ->assertSuccessful();

        $this->artisan('showroom:check-release')
            ->expectsOutputToContain('Semua pengecekan pra-rilis LULUS.')
            ->assertSuccessful();

        // Weak default owner password must FAIL pre-release check.
        User::query()->where('role', UserRole::Owner)->firstOrFail()->update(['password' => 'password']);

        $this->artisan('showroom:check-release')
            ->expectsOutputToContain('password default lemah')
            ->assertFailed();
    }

    /**
     * @param  callable(): void  $callback
     */
    private function withOwnerPasswordEnv(string $value, callable $callback): void
    {
        $originalEnvVar = $_ENV['OWNER_PASSWORD'] ?? null;
        $originalServerVar = $_SERVER['OWNER_PASSWORD'] ?? null;

        try {
            $_ENV['OWNER_PASSWORD'] = $value;
            $_SERVER['OWNER_PASSWORD'] = $value;
            putenv("OWNER_PASSWORD={$value}");

            $callback();
        } finally {
            if ($originalEnvVar === null) {
                unset($_ENV['OWNER_PASSWORD']);
            } else {
                $_ENV['OWNER_PASSWORD'] = $originalEnvVar;
            }
            if ($originalServerVar === null) {
                unset($_SERVER['OWNER_PASSWORD']);
            } else {
                $_SERVER['OWNER_PASSWORD'] = $originalServerVar;
            }
            putenv($originalEnvVar === null ? 'OWNER_PASSWORD' : "OWNER_PASSWORD={$originalEnvVar}");
        }
    }
}
