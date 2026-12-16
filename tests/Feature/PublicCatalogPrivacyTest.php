<?php

namespace Tests\Feature;

use App\Enums\BodyType;
use App\Enums\CreditInsuranceType;
use App\Enums\PaymentMethod;
use App\Enums\TransmissionType;
use App\Enums\UserRole;
use App\Enums\VehicleStatus;
use App\Models\SaleTransaction;
use App\Models\ShowroomSetting;
use App\Models\User;
use App\Models\Vehicle;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class PublicCatalogPrivacyTest extends TestCase
{
    use RefreshDatabase;

    public function test_home_catalog_never_leaks_financial_costs_even_when_owner_is_logged_in(): void
    {
        ShowroomSetting::create(ShowroomSetting::defaults());

        $owner = User::factory()->create([
            'role' => UserRole::Owner,
            'is_active' => true,
        ]);

        $readyVehicle = Vehicle::factory()->featured()->create([
            'slug' => 'toyota-rush-15-g-at-2021',
            'price_cash' => 228_000_000,
            'purchase_cost' => 199_500_000,
            'reconditioning_cost' => 3_750_000,
            'click_count' => 47,
            'credit_min_dp' => 45_000_000,
            'credit_installment' => 4_850_000,
            'credit_tenor' => 48,
            'credit_insurance' => CreditInsuranceType::AllRisk,
            'status' => VehicleStatus::Ready,
        ]);
        $readyVehicle->photos()->create(['path' => 'vehicles/rush-cover.jpg', 'sort_order' => 0]);

        $soldVehicle = Vehicle::factory()->sold()->create([
            'slug' => 'honda-brio-sold-unit',
            'price_cash' => 165_000_000,
            'purchase_cost' => 142_000_000,
            'reconditioning_cost' => 2_100_000,
        ]);
        SaleTransaction::factory()->create([
            'vehicle_id' => $soldVehicle->id,
            'buyer_phone' => '081277776666',
            'deal_price' => 162_000_000,
            'purchase_cost' => 142_000_000,
            'reconditioning_cost' => 2_100_000,
            'net_margin' => 17_900_000,
        ]);

        $assertPrivacy = function ($response): void {
            $response->assertOk()
                ->assertInertia(fn (Assert $page) => $page
                    ->component('customer/HomeCatalogPage')
                    ->has('vehicles', 1)
                    ->where('vehicles.0.slug', 'toyota-rush-15-g-at-2021')
                    ->where('vehicles.0.priceCash', 228_000_000)
                    ->where('vehicles.0.creditMinDp', 45_000_000)
                    ->where('vehicles.0.creditInstallment', 4_850_000)
                    ->where('vehicles.0.creditTenor', 48)
                    ->where('vehicles.0.creditInsurance', 'All Risk')
                    ->where('vehicles.0.photos.0', '/storage/vehicles/rush-cover.jpg')
                    ->missing('vehicles.0.purchaseCost')
                    ->missing('vehicles.0.reconditioningCost')
                    ->missing('vehicles.0.netMargin')
                    ->missing('vehicles.0.buyerPhone')
                    ->missing('vehicles.0.clickCount')
                    ->missing('vehicles.0.dealPrice')
                    ->missing('vehicles.0.daysInShowroom')
                    ->missing('vehicles.0.createdAt')
                    ->missing('vehicles.0.code')
                );

            $html = $response->getContent();
            $this->assertStringNotContainsString('purchaseCost', $html);
            $this->assertStringNotContainsString('reconditioningCost', $html);
            $this->assertStringNotContainsString('netMargin', $html);
            $this->assertStringNotContainsString('buyerPhone', $html);
            $this->assertStringNotContainsString('clickCount', $html);
            $this->assertStringNotContainsString('199500000', $html);
            $this->assertStringNotContainsString('3750000', $html);
            $this->assertStringNotContainsString('081277776666', $html);
        };

        // Guest request
        $assertPrivacy($this->get('/'));

        // Logged-in Owner request must enforce the exact same public boundary
        $assertPrivacy($this->actingAs($owner)->get('/'));
    }

    public function test_sold_vehicle_detail_hides_price_in_props_and_opengraph_and_keeps_buyer_quote(): void
    {
        ShowroomSetting::create(ShowroomSetting::defaults());

        $soldVehicle = Vehicle::factory()->sold()->create([
            'slug' => 'honda-hrv-15-se-2020-terjual',
            'brand' => 'Honda',
            'model' => 'HR-V',
            'variant' => '1.5 SE CVT',
            'year' => 2020,
            'price_cash' => 279_000_000,
            'purchase_cost' => 245_000_000,
            'reconditioning_cost' => 4_500_000,
            'credit_min_dp' => 55_000_000,
            'credit_installment' => 5_900_000,
            'credit_tenor' => 48,
            'credit_insurance' => CreditInsuranceType::Kombinasi,
            'click_count' => 88,
        ]);
        $soldVehicle->photos()->create(['path' => '/cars/IMG_8456.PNG', 'sort_order' => 0]);

        SaleTransaction::factory()->create([
            'vehicle_id' => $soldVehicle->id,
            'buyer_name' => 'Ibu Sari Rahayu',
            'buyer_phone' => '081299988877',
            'deal_price' => 274_000_000,
            'purchase_cost' => 245_000_000,
            'reconditioning_cost' => 4_500_000,
            'net_margin' => 24_500_000,
            'buyer_quote' => 'Unit sangat bersih dan transaksi di Bang Putra transparan.',
        ]);

        $response = $this->get('/mobil/honda-hrv-15-se-2020-terjual');

        $response->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('customer/VehicleDetailPage')
                ->where('vehicle.status', 'SOLD')
                ->where('vehicle.priceCash', null)
                ->where('vehicle.creditMinDp', null)
                ->where('vehicle.creditInstallment', null)
                ->where('vehicle.creditTenor', null)
                ->where('vehicle.creditInsurance', null)
                ->where('vehicle.buyerName', 'Ibu S.')
                ->where('vehicle.buyerQuote', 'Unit sangat bersih dan transaksi di Bang Putra transparan.')
                ->missing('vehicle.dealPrice')
                ->missing('vehicle.buyerPhone')
                ->missing('vehicle.purchaseCost')
                ->missing('vehicle.reconditioningCost')
                ->missing('vehicle.netMargin')
                ->missing('vehicle.clickCount')
                ->missing('vehicle.daysInShowroom')
                ->missing('vehicle.createdAt')
                ->missing('vehicle.code')
            );

        $html = $response->getContent();
        $this->assertStringNotContainsString('Ibu Sari Rahayu', $html);
        $this->assertStringContainsString('<meta property="og:title" content="Honda HR-V 1.5 SE CVT (2020) — MOBILBAGUS Padang"', $html);
        $this->assertStringContainsString('<meta property="og:description" content="Unit telah terjual di MOBILBAGUS Padang.', $html);
        $this->assertStringNotContainsString('279.000.000', $html);
        $this->assertStringNotContainsString('279000000', $html);
        $this->assertStringNotContainsString('274.000.000', $html);
        $this->assertStringNotContainsString('274000000', $html);
        $this->assertStringNotContainsString('081299988877', $html);
    }

    public function test_active_vehicle_detail_renders_opengraph_with_price_and_photo(): void
    {
        ShowroomSetting::create(ShowroomSetting::defaults());

        $vehicle = Vehicle::factory()->create([
            'slug' => 'toyota-rush-15-g-at-2021',
            'brand' => 'Toyota',
            'model' => 'Rush',
            'variant' => '1.5 G AT',
            'year' => 2021,
            'transmission' => TransmissionType::Matic,
            'body_type' => BodyType::Suv,
            'mileage_km' => 38_400,
            'price_cash' => 228_000_000,
            'inspection_score' => 97,
            'status' => VehicleStatus::Ready,
        ]);
        $vehicle->photos()->create(['path' => '/cars/IMG_8464.PNG', 'sort_order' => 1]);
        $vehicle->photos()->create(['path' => '/cars/IMG_8462.PNG', 'sort_order' => 0]);

        $similarSuv = Vehicle::factory()->create([
            'slug' => 'honda-hrv-similar',
            'body_type' => BodyType::Suv,
            'status' => VehicleStatus::Ready,
            'purchase_cost' => 150_000_000,
        ]);
        Vehicle::factory()->create([
            'slug' => 'toyota-avanza-mpv',
            'body_type' => BodyType::Mpv,
            'status' => VehicleStatus::Ready,
        ]);
        Vehicle::factory()->sold()->create([
            'slug' => 'honda-crv-sold-suv',
            'body_type' => BodyType::Suv,
        ]);

        $response = $this->get('/mobil/toyota-rush-15-g-at-2021?utm_source=instagram&fbclid=123');

        $response->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('customer/VehicleDetailPage')
                ->where('vehicle.priceCash', 228_000_000)
                ->where('vehicle.photos.0', '/cars/IMG_8462.PNG')
                ->where('vehicle.photos.1', '/cars/IMG_8464.PNG')
                ->has('similarUnits', 1)
                ->where('similarUnits.0.id', (string) $similarSuv->id)
                ->missing('similarUnits.0.purchaseCost')
            );

        $html = $response->getContent();
        $this->assertStringContainsString('<meta property="og:type" content="product"', $html);
        $this->assertStringContainsString('<meta property="og:title" content="Toyota Rush 1.5 G AT (2021) — MOBILBAGUS Padang"', $html);
        $this->assertStringContainsString('Rp228.000.000', $html);
        $this->assertStringContainsString('Matic', $html);
        $this->assertStringContainsString('38.400 km', $html);
        $this->assertStringContainsString('97/100', $html);
        $this->assertStringContainsString('<meta property="og:image" content="'.url('/cars/IMG_8462.PNG').'"', $html);
        $this->assertStringContainsString('<meta property="og:url" content="'.url('/mobil/toyota-rush-15-g-at-2021').'"', $html);

        // Soft-deleted and unknown slugs return 404
        $vehicle->delete();
        $this->get('/mobil/toyota-rush-15-g-at-2021')->assertNotFound();
        $this->get('/mobil/tidak-ada-unit-ini')->assertNotFound();
    }

    public function test_sold_gallery_caps_results_at_30_latest_active_sold_vehicles_and_omits_voided_sales(): void
    {
        ShowroomSetting::create(ShowroomSetting::defaults());

        $latestSlug = null;
        $oldestSlug = null;

        for ($i = 1; $i <= 32; $i++) {
            $soldAt = now()->subDays($i);
            $vehicle = Vehicle::factory()->sold()->create([
                'slug' => "sold-unit-{$i}",
                'sold_at' => $soldAt,
                'price_cash' => 200_000_000 + $i * 1_000_000,
                'purchase_cost' => 170_000_000,
            ]);
            SaleTransaction::factory()->create([
                'vehicle_id' => $vehicle->id,
                'buyer_name' => "Pembeli {$i}",
                'buyer_phone' => '081200001111',
                'deal_price' => 198_000_000,
                'sold_at' => $soldAt,
            ]);

            if ($i === 1) {
                $latestSlug = $vehicle->slug;
            }
            if ($i === 32) {
                $oldestSlug = $vehicle->slug;
            }
        }

        // Sold vehicle with ONLY a voided sale transaction must NOT appear even if sold_at is newest.
        $voidedOnlyVehicle = Vehicle::factory()->sold()->create([
            'slug' => 'voided-only-sold-unit',
            'sold_at' => now(),
        ]);
        SaleTransaction::factory()->voided('Batal pengajuan leasing')->create([
            'vehicle_id' => $voidedOnlyVehicle->id,
            'sold_at' => now(),
        ]);

        // Active non-sold unit must NOT appear.
        Vehicle::factory()->create([
            'slug' => 'still-ready-unit',
            'status' => VehicleStatus::Ready,
        ]);

        $response = $this->get('/terjual');

        $response->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('customer/SoldGalleryPage')
                ->has('soldVehicles', 30)
                ->where('soldVehicles.0.slug', $latestSlug)
                ->where('soldVehicles.0.priceCash', null)
                ->where('soldVehicles.0.buyerName', 'Pembeli 1.')
                ->missing('soldVehicles.0.daysInShowroom')
                ->missing('soldVehicles.0.createdAt')
                ->missing('soldVehicles.0.code')
                ->missing('soldVehicles.0.purchaseCost')
                ->missing('soldVehicles.0.reconditioningCost')
                ->missing('soldVehicles.0.netMargin')
                ->missing('soldVehicles.0.buyerPhone')
                ->missing('soldVehicles.0.dealPrice')
            );

        $html = $response->getContent();
        $this->assertStringNotContainsString($voidedOnlyVehicle->slug, $html);
        $this->assertStringNotContainsString((string) $oldestSlug, $html);
        $this->assertStringNotContainsString('still-ready-unit', $html);
        $this->assertStringNotContainsString('081200001111', $html);
    }

    public function test_vehicle_detail_records_unique_daily_ip_visit_excludes_admin_and_ignores_bots(): void
    {
        ShowroomSetting::create(ShowroomSetting::defaults());

        $initialUpdatedAt = now()->subDays(3)->startOfSecond();
        $vehicle = Vehicle::factory()->create([
            'slug' => 'mitsubishi-xpander-ultimate-at-2020',
            'click_count' => 0,
            'updated_at' => $initialUpdatedAt,
        ]);

        // Bot user agents and empty user agent must NOT increment click_count.
        $this->withHeaders(['User-Agent' => 'WhatsApp/2.23.20.0 A'])
            ->get('/mobil/mitsubishi-xpander-ultimate-at-2020')
            ->assertOk();
        $this->withHeaders(['User-Agent' => 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'])
            ->get('/mobil/mitsubishi-xpander-ultimate-at-2020')
            ->assertOk();
        $this->withHeaders(['User-Agent' => ''])
            ->get('/mobil/mitsubishi-xpander-ultimate-at-2020')
            ->assertOk();

        $this->assertSame(0, $vehicle->fresh()->click_count);

        $browserUa = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

        // Logged-in admin visit must NOT increment click_count.
        $owner = User::factory()->create(['role' => UserRole::Owner, 'is_active' => true]);
        $this->actingAs($owner)
            ->withServerVariables(['REMOTE_ADDR' => '203.0.113.10'])
            ->withHeaders(['User-Agent' => $browserUa])
            ->get('/mobil/mitsubishi-xpander-ultimate-at-2020')
            ->assertOk();
        $this->assertSame(0, $vehicle->fresh()->click_count);

        // Log out admin so subsequent requests are guest visits.
        $this->app['auth']->logout();

        // First guest visit from IP A increments click_count to 1 without bumping updated_at.
        $this->withServerVariables(['REMOTE_ADDR' => '198.51.100.1'])
            ->withHeaders(['User-Agent' => $browserUa])
            ->get('/mobil/mitsubishi-xpander-ultimate-at-2020')
            ->assertOk();

        $afterFirst = $vehicle->fresh();
        $this->assertSame(1, $afterFirst->click_count);
        $this->assertTrue($initialUpdatedAt->equalTo($afterFirst->updated_at));

        // Repeat visit from same IP A on the same day (even with a fresh session) must NOT increment.
        $this->flushSession();
        $this->withServerVariables(['REMOTE_ADDR' => '198.51.100.1'])
            ->withHeaders(['User-Agent' => $browserUa])
            ->get('/mobil/mitsubishi-xpander-ultimate-at-2020')
            ->assertOk();

        $this->assertSame(1, $vehicle->fresh()->click_count);

        // Guest visit from a different IP B on the same day increments click_count to 2.
        $this->withServerVariables(['REMOTE_ADDR' => '198.51.100.2'])
            ->withHeaders(['User-Agent' => $browserUa])
            ->get('/mobil/mitsubishi-xpander-ultimate-at-2020')
            ->assertOk();

        $this->assertSame(2, $vehicle->fresh()->click_count);

        // Same IP A visiting on the next day increments click_count to 3.
        $this->travel(1)->days();
        $this->withServerVariables(['REMOTE_ADDR' => '198.51.100.1'])
            ->withHeaders(['User-Agent' => $browserUa])
            ->get('/mobil/mitsubishi-xpander-ultimate-at-2020')
            ->assertOk();

        $this->assertSame(3, $vehicle->fresh()->click_count);
    }

    public function test_public_vehicle_data_handles_nullable_tax_empty_highlights_and_photo_fallback(): void
    {
        ShowroomSetting::create(ShowroomSetting::defaults());

        $vehicle = Vehicle::factory()->create([
            'slug' => 'suzuki-ignis-gx-2019',
            'tax_expiry' => null,
            'highlights' => [],
            'inspection_checklist' => [],
            'inspection_score' => 0,
            'price_cash' => 132_000_000,
        ]);

        $this->get("/mobil/{$vehicle->slug}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('customer/VehicleDetailPage')
                ->where('vehicle.taxExpiry', null)
                ->where('vehicle.highlights', [])
                ->where('vehicle.photos', [])
            );
    }

    public function test_admin_created_vehicle_appears_in_public_catalog_across_ready_coming_soon_booked_and_moves_to_sold_gallery(): void
    {
        Storage::fake('public');
        ShowroomSetting::create(ShowroomSetting::defaults());
        $owner = User::factory()->create(['is_active' => true]);

        // 1. Create a READY vehicle via Admin Inventory with uploaded photo.
        $this->actingAs($owner)
            ->post('/admin/inventory', [
                'brand' => 'Honda',
                'model' => 'CR-V',
                'variant' => '1.5 Turbo Prestige',
                'year' => 2021,
                'transmission' => 'Matic',
                'tax_status' => 'Hidup',
                'status' => VehicleStatus::Ready->value,
                'plate_code' => 'BA 1998 CR',
                'price_cash' => 420_000_000,
                'purchase_cost' => 385_000_000,
                'reconditioning_cost' => 3_500_000,
                'new_photos' => [UploadedFile::fake()->image('crv-front.jpg', 800, 600)],
            ])
            ->assertRedirect();

        $vehicle = Vehicle::query()->latest('id')->firstOrFail();

        // Appears in public catalog as READY with root-relative /storage/ photo URL.
        $this->get('/')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('customer/HomeCatalogPage')
                ->has('vehicles', 1)
                ->where('vehicles.0.id', (string) $vehicle->id)
                ->where('vehicles.0.status', 'READY')
                ->where('vehicles.0.photos.0', fn ($url) => is_string($url) && str_starts_with($url, '/storage/vehicles/'))
            );

        // 2. Update status to COMING_SOON -> still visible in public catalog.
        $this->actingAs($owner)
            ->patch("/admin/inventory/{$vehicle->id}/status", ['status' => VehicleStatus::ComingSoon->value])
            ->assertRedirect();

        $this->get('/')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('vehicles', 1)
                ->where('vehicles.0.status', 'COMING_SOON')
            );

        // 3. Update status to BOOKED -> still visible in public catalog.
        $this->actingAs($owner)
            ->patch("/admin/inventory/{$vehicle->id}/status", ['status' => VehicleStatus::Booked->value])
            ->assertRedirect();

        $this->get('/')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('vehicles', 1)
                ->where('vehicles.0.status', 'BOOKED')
            );

        // 4. Mark as SOLD -> leaves / catalog and appears in /terjual.
        $this->actingAs($owner)
            ->post("/admin/inventory/{$vehicle->id}/sold", [
                'buyer_name' => 'Budi Santoso',
                'buyer_phone' => '0812-3456-789',
                'deal_price' => 415_000_000,
                'payment_method' => PaymentMethod::Cash->value,
            ])
            ->assertRedirect();

        $this->get('/')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('vehicles', 0)
                ->where('soldCount', 1)
            );

        $this->get('/terjual')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('soldVehicles', 1)
                ->where('soldVehicles.0.id', (string) $vehicle->id)
                ->where('soldVehicles.0.status', 'SOLD')
                ->where('soldVehicles.0.priceCash', null)
            );
    }
}
