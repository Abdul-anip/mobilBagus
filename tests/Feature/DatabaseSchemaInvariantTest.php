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
use Carbon\Carbon;
use Database\Seeders\DemoSeeder;
use Database\Seeders\ProductionSeeder;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class DatabaseSchemaInvariantTest extends TestCase
{
    use RefreshDatabase;

    public function test_partial_unique_index_prevents_two_active_sales_but_allows_resell_after_void(): void
    {
        $vehicle = Vehicle::factory()->create();

        $firstSale = SaleTransaction::create([
            'vehicle_id' => $vehicle->id,
            'vehicle_label' => "{$vehicle->brand} {$vehicle->model} ({$vehicle->year})",
            'brand' => $vehicle->brand,
            'buyer_name' => 'Pembeli Pertama',
            'buyer_phone' => '081267001122',
            'deal_price' => 225_000_000,
            'purchase_cost' => 200_000_000,
            'reconditioning_cost' => 3_000_000,
            'net_margin' => 22_000_000,
            'payment_method' => PaymentMethod::Cash,
            'sold_at' => now(),
            'days_to_sell' => 10,
        ]);

        $this->assertDatabaseHas('sale_transactions', [
            'id' => $firstSale->id,
            'vehicle_id' => $vehicle->id,
            'voided_at' => null,
        ]);

        $duplicateException = null;
        try {
            // Nested transaction uses a PostgreSQL SAVEPOINT so RefreshDatabase stays intact after 23505.
            DB::transaction(function () use ($vehicle): void {
                SaleTransaction::create([
                    'vehicle_id' => $vehicle->id,
                    'vehicle_label' => "{$vehicle->brand} {$vehicle->model} ({$vehicle->year})",
                    'brand' => $vehicle->brand,
                    'buyer_name' => 'Pembeli Ganda',
                    'deal_price' => 226_000_000,
                    'purchase_cost' => 200_000_000,
                    'reconditioning_cost' => 3_000_000,
                    'net_margin' => 23_000_000,
                    'payment_method' => PaymentMethod::Kredit,
                    'leasing_partner' => 'BCA Finance',
                    'sold_at' => now(),
                    'days_to_sell' => 10,
                ]);
            });
        } catch (QueryException $e) {
            $duplicateException = $e;
        }

        $this->assertNotNull($duplicateException, 'Expected partial unique index to reject a second active sale for the same vehicle.');

        $firstSale->update([
            'voided_at' => now(),
            'void_reason' => 'Pengajuan kredit dibatalkan leasing',
        ]);

        $resale = SaleTransaction::create([
            'vehicle_id' => $vehicle->id,
            'vehicle_label' => "{$vehicle->brand} {$vehicle->model} ({$vehicle->year})",
            'brand' => $vehicle->brand,
            'buyer_name' => 'Pembeli Kedua',
            'deal_price' => 224_000_000,
            'purchase_cost' => 200_000_000,
            'reconditioning_cost' => 3_000_000,
            'net_margin' => 21_000_000,
            'payment_method' => PaymentMethod::Cash,
            'sold_at' => now(),
            'days_to_sell' => 14,
        ]);

        $this->assertDatabaseHas('sale_transactions', [
            'id' => $resale->id,
            'vehicle_id' => $vehicle->id,
            'voided_at' => null,
        ]);
        $this->assertSame(2, $vehicle->transactions()->count());
        $this->assertSame($resale->id, $vehicle->activeTransaction()->value('id'));
    }

    public function test_sale_transaction_active_scope_and_vehicle_active_transaction_exclude_voided_rows(): void
    {
        $vehicleWithResale = Vehicle::factory()->sold()->create();
        $vehicleOnlyVoided = Vehicle::factory()->create(['status' => VehicleStatus::Ready]);

        SaleTransaction::factory()->voided('Salah input harga')->create([
            'vehicle_id' => $vehicleWithResale->id,
        ]);
        $activeSale = SaleTransaction::factory()->create([
            'vehicle_id' => $vehicleWithResale->id,
        ]);
        SaleTransaction::factory()->voided('Batal tanda jadi')->create([
            'vehicle_id' => $vehicleOnlyVoided->id,
        ]);

        $activeIds = SaleTransaction::active()->pluck('id')->all();
        $this->assertSame([$activeSale->id], $activeIds);

        $loadedWithResale = Vehicle::with('activeTransaction')->findOrFail($vehicleWithResale->id);
        $this->assertNotNull($loadedWithResale->activeTransaction);
        $this->assertSame($activeSale->id, $loadedWithResale->activeTransaction->id);

        $loadedOnlyVoided = Vehicle::with('activeTransaction')->findOrFail($vehicleOnlyVoided->id);
        $this->assertNull($loadedOnlyVoided->activeTransaction);
    }

    public function test_showroom_setting_current_caches_and_clear_cache_refreshes(): void
    {
        ShowroomSetting::clearCache();
        $fallback = ShowroomSetting::current();

        $this->assertInstanceOf(ShowroomSetting::class, $fallback);
        $this->assertSame('MOBILBAGUS', $fallback->brand_name);
        $this->assertSame('628126718086', $fallback->whatsapp_number);

        ShowroomSetting::clearCache();

        $setting = ShowroomSetting::create(ShowroomSetting::defaults());
        $cached = ShowroomSetting::current();

        $this->assertTrue(Cache::has(ShowroomSetting::CACHE_KEY));
        $this->assertSame('MOBILBAGUS', $cached->brand_name);

        DB::table('showroom_settings')
            ->where('id', $setting->id)
            ->update(['brand_name' => 'MOBILBAGUS Bypass Cache']);

        $this->assertSame('MOBILBAGUS', ShowroomSetting::current()->brand_name);

        ShowroomSetting::clearCache();
        $this->assertFalse(Cache::has(ShowroomSetting::CACHE_KEY));
        $this->assertSame('MOBILBAGUS Bypass Cache', ShowroomSetting::current()->brand_name);
    }

    public function test_vehicle_days_in_showroom_computes_dynamically_from_acquired_at_and_sold_at(): void
    {
        try {
            Carbon::setTestNow('2026-12-12 10:00:00');

            $agedVehicle = Vehicle::factory()->make([
                'acquired_at' => '2026-12-02',
                'sold_at' => null,
            ]);
            $this->assertSame(10, $agedVehicle->daysInShowroom());

            $newTodayVehicle = Vehicle::factory()->make([
                'acquired_at' => '2026-12-12',
                'sold_at' => null,
            ]);
            $this->assertSame(1, $newTodayVehicle->daysInShowroom());

            $soldVehicle = Vehicle::factory()->sold()->make([
                'acquired_at' => '2026-11-01',
                'sold_at' => '2026-11-13 15:00:00',
            ]);
            $this->assertSame(12, $soldVehicle->daysInShowroom());

            $sameDaySoldVehicle = Vehicle::factory()->sold()->make([
                'acquired_at' => '2026-12-10',
                'sold_at' => '2026-12-10 18:00:00',
            ]);
            $this->assertSame(1, $sameDaySoldVehicle->daysInShowroom());
        } finally {
            Carbon::setTestNow();
        }
    }

    public function test_production_seeder_creates_only_owner_and_settings_with_zero_dummy_vehicles_and_preserves_existing_password(): void
    {
        $this->withOwnerPasswordEnv('SuperSecureOwnerPass#2026', function (): void {
            $this->seed(ProductionSeeder::class);

            $owner = User::firstOrFail();
            $originalHash = $owner->password;

            // Re-running seeder with a different OWNER_PASSWORD must NOT reset existing owner password.
            $this->withOwnerPasswordEnv('DifferentValidPassword#2026', function (): void {
                $this->seed(ProductionSeeder::class);
            });

            $this->assertSame(1, User::count());
            $owner->refresh();
            $this->assertSame($originalHash, $owner->password);
            $this->assertSame(UserRole::Owner, $owner->role);
            $this->assertTrue($owner->is_active);
            $this->assertSame('owner@mobilbaguspadang.com', $owner->email);

            $this->assertSame(1, ShowroomSetting::count());
            $settings = ShowroomSetting::current();
            $this->assertSame('MOBILBAGUS', $settings->brand_name);
            $this->assertSame('@mobilbaguspadang', $settings->instagram_handle);
            $this->assertSame('@mobilbagus01', $settings->tiktok_handle);
            $this->assertSame('Jl. Belanti Raya No. 5, Padang, Sumatera Barat', $settings->address);
            $this->assertSame('Putra', $settings->pic_name);
            $this->assertSame('0812-6718-086', $settings->whatsapp_display);
            $this->assertSame('628126718086', $settings->whatsapp_number);

            $this->assertSame(0, Vehicle::count());
            $this->assertSame(0, VehiclePhoto::count());
            $this->assertSame(0, Lead::count());
            $this->assertSame(0, SaleTransaction::count());
        });
    }

    public function test_production_seeder_throws_when_owner_password_blank_or_short_in_non_production(): void
    {
        $this->assertFalse($this->app->isProduction());

        foreach (['', 'Short11Char'] as $invalidPassword) {
            $thrown = null;
            $this->withOwnerPasswordEnv($invalidPassword, function () use (&$thrown): void {
                try {
                    $this->seed(ProductionSeeder::class);
                } catch (\RuntimeException $e) {
                    $thrown = $e;
                }
            });

            $this->assertInstanceOf(
                \RuntimeException::class,
                $thrown,
                "Expected ProductionSeeder to reject OWNER_PASSWORD='{$invalidPassword}' in non-production.",
            );
        }
    }

    /**
     * @param  callable(): void  $callback
     */
    private function withOwnerPasswordEnv(?string $value, callable $callback): void
    {
        $originalEnvVar = $_ENV['OWNER_PASSWORD'] ?? null;
        $originalServerVar = $_SERVER['OWNER_PASSWORD'] ?? null;

        try {
            if ($value === null) {
                unset($_ENV['OWNER_PASSWORD'], $_SERVER['OWNER_PASSWORD']);
                putenv('OWNER_PASSWORD');
            } else {
                $_ENV['OWNER_PASSWORD'] = $value;
                $_SERVER['OWNER_PASSWORD'] = $value;
                putenv("OWNER_PASSWORD={$value}");
            }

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

    public function test_user_can_view_financial_costs_matches_owner_and_finance_roles_only(): void
    {
        $owner = User::factory()->create(['role' => UserRole::Owner]);
        $finance = User::factory()->create(['role' => UserRole::Finance]);
        $sales = User::factory()->create(['role' => UserRole::Sales]);
        $qc = User::factory()->create(['role' => UserRole::Qc]);

        $this->assertTrue($owner->canViewFinancialCosts());
        $this->assertTrue($finance->canViewFinancialCosts());
        $this->assertFalse($sales->canViewFinancialCosts());
        $this->assertFalse($qc->canViewFinancialCosts());

        $owner->updatePushSubscription(
            'https://fcm.googleapis.com/fcm/send/test-endpoint-1',
            'test-public-key',
            'test-auth-token',
            'aesgcm'
        );

        $this->assertSame(1, $owner->pushSubscriptions()->count());
    }

    public function test_demo_seeder_populates_seed_data_idempotently(): void
    {
        $this->withOwnerPasswordEnv('DemoSeederStrongPass#2026', function (): void {
            $this->seed(DemoSeeder::class);
            $this->seed(DemoSeeder::class);
        });

        $this->assertSame(1, User::count());
        $this->assertSame(1, ShowroomSetting::count());
        $this->assertSame(18, Vehicle::count());
        $this->assertSame(5, Vehicle::where('status', VehicleStatus::Sold)->count());
        $this->assertSame(5, SaleTransaction::active()->count());
        $this->assertGreaterThanOrEqual(5, Lead::count());
        $this->assertGreaterThanOrEqual(18, VehiclePhoto::count());

        $pajero = Vehicle::where('code', 'MB-2026-005')->firstOrFail();
        $this->assertSame('Mitsubishi', $pajero->brand);
        $this->assertSame(418_000_000, $pajero->price_cash);
        $this->assertCount(5, $pajero->inspection_checklist);

        $soldHrv = Vehicle::where('code', 'MB-2026-S01')->with('activeTransaction')->firstOrFail();
        $this->assertSame(VehicleStatus::Sold, $soldHrv->status);
        $this->assertNotNull($soldHrv->activeTransaction);
        $this->assertSame(20_900_000, $soldHrv->activeTransaction->net_margin);
    }

    public function test_vehicle_photos_relation_orders_by_sort_order_then_id(): void
    {
        $vehicle = Vehicle::factory()->create();

        $p3 = $vehicle->photos()->create(['path' => '/cars/c.png', 'sort_order' => 2]);
        $p1 = $vehicle->photos()->create(['path' => '/cars/a.png', 'sort_order' => 0]);
        $p2a = $vehicle->photos()->create(['path' => '/cars/b1.png', 'sort_order' => 1]);
        $p2b = $vehicle->photos()->create(['path' => '/cars/b2.png', 'sort_order' => 1]);

        $orderedIds = $vehicle->fresh()->photos->pluck('id')->all();

        $this->assertSame([$p1->id, $p2a->id, $p2b->id, $p3->id], $orderedIds);
    }
}
