<?php

namespace Tests\Feature;

use App\Enums\LeadSource;
use App\Enums\LeadStage;
use App\Enums\PaymentMethod;
use App\Enums\UserRole;
use App\Enums\VehicleStatus;
use App\Models\AuditLog;
use App\Models\Lead;
use App\Models\SaleTransaction;
use App\Models\ShowroomSetting;
use App\Models\User;
use App\Models\Vehicle;
use App\Models\VehiclePhoto;
use Database\Seeders\SalesSimulationSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use RuntimeException;
use Tests\TestCase;

class SalesSimulationSeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_simulation_seeder_refuses_to_run_in_production(): void
    {
        $previousEnv = app()->environment();
        app()->detectEnvironment(static fn (): string => 'production');

        try {
            $this->expectException(RuntimeException::class);
            $this->expectExceptionMessage('production');

            (new SalesSimulationSeeder)->run();
        } finally {
            app()->detectEnvironment(static fn (): string => $previousEnv);
        }
    }

    public function test_simulation_seeder_is_idempotent_and_populates_dashboard_and_analytics(): void
    {
        $owner = User::factory()->create([
            'role' => UserRole::Owner,
            'is_active' => true,
        ]);

        (new SalesSimulationSeeder)->run();
        // Jalankan ulang untuk memastikan idempotent (tidak menggandakan baris)
        (new SalesSimulationSeeder)->run();

        $this->assertSame(12, Vehicle::where('code', 'like', 'SIM-%')->count());
        $this->assertSame(3, Vehicle::where('code', 'like', 'SIM-%')->where('status', VehicleStatus::Ready)->count());
        $this->assertSame(2, Vehicle::where('code', 'like', 'SIM-%')->where('status', VehicleStatus::ComingSoon)->count());
        $this->assertSame(1, Vehicle::where('code', 'like', 'SIM-%')->where('status', VehicleStatus::Booked)->count());
        $this->assertSame(6, Vehicle::where('code', 'like', 'SIM-%')->where('status', VehicleStatus::Sold)->count());

        $activeTx = SaleTransaction::active()->get();
        $this->assertCount(6, $activeTx);
        $this->assertSame(1, SaleTransaction::whereNotNull('voided_at')->count());

        // Tanggal transaksi tersebar di 6 hari berbeda
        $uniqueSoldDates = $activeTx
            ->map(static fn (SaleTransaction $tx): string => $tx->sold_at->format('Y-m-d'))
            ->unique();
        $this->assertCount(6, $uniqueSoldDates);

        // Semua metode bayar & semua sumber/stage lead terwakili
        $paymentMethods = $activeTx
            ->map(static fn (SaleTransaction $tx): string => $tx->payment_method->value)
            ->unique()
            ->sort()
            ->values()
            ->all();
        $this->assertSame(
            [PaymentMethod::Cash->value, PaymentMethod::Kredit->value, PaymentMethod::TukarTambah->value],
            $paymentMethods,
        );
        $this->assertSame(14, Lead::count());
        $this->assertSame(count(LeadSource::cases()), Lead::distinct('source')->count('source'));
        $this->assertSame(count(LeadStage::cases()), Lead::distinct('stage')->count('stage'));
        $this->assertGreaterThan(50, DB::table('vehicle_visits')->count());
        $this->assertSame(2, AuditLog::where('meta->simulation', true)->count());

        // Verifikasi angka di Dashboard
        $dashboard = $this->actingAs($owner)->get('/admin');
        $dashboard->assertOk();
        $dashboardProps = $dashboard->viewData('page')['props'];

        $this->assertSame(6, $dashboardProps['kpis']['activeVehiclesCount']);
        $this->assertSame(6, $dashboardProps['kpis']['soldTransactionsCount']);
        $this->assertSame(1383000000, $dashboardProps['kpis']['totalRevenue']);
        $this->assertSame(132900000, $dashboardProps['kpis']['totalNetMargin']);
        $this->assertSame(100, collect($dashboardProps['paymentBreakdown'])->sum('pct'));

        // Verifikasi angka di Analitik
        $analytics = $this->actingAs($owner)->get('/admin/analitik');
        $analytics->assertOk();
        $analyticsProps = $analytics->viewData('page')['props'];

        $this->assertSame(6, $analyticsProps['soldCount']);
        $this->assertSame(6, $analyticsProps['activeVehiclesCount']);
        $this->assertSame(14, $analyticsProps['totalLeads']);
        $this->assertSame(14, $analyticsProps['avgDaysToSell']);
        $this->assertGreaterThan(50, $analyticsProps['totalClicks']);
        $this->assertCount(6, $analyticsProps['leadsByChannel']);
    }

    public function test_purge_simulation_command_cleans_only_simulation_data_and_preserves_real_data(): void
    {
        $owner = User::factory()->create([
            'role' => UserRole::Owner,
            'is_active' => true,
        ]);
        $setting = ShowroomSetting::create([
            'brand_name' => 'MOBILBAGUS Padang',
            'instagram_handle' => '@mobilbagus.pdg',
            'tiktok_handle' => '@mobilbagus.pdg',
            'address' => 'Jl. Khatib Sulaiman, Padang',
            'maps_url' => 'https://maps.google.com/?q=Padang',
            'pic_name' => 'Owner Asli',
            'whatsapp_display' => '0812-0000-0000',
            'whatsapp_number' => '6281200000000',
            'operating_hours' => '09:00 - 18:00 WIB',
        ]);
        $realVehicle = Vehicle::factory()->create([
            'code' => 'REAL-2026-001',
            'status' => VehicleStatus::Ready,
        ]);
        $realVehicle->photos()->create(['path' => '/storage/vehicles/real.jpg', 'sort_order' => 0]);
        DB::table('vehicle_visits')->insert([
            'vehicle_id' => $realVehicle->id,
            'ip_hash' => hash('sha256', 'real-visitor'),
            'visited_date' => now()->toDateString(),
            'created_at' => now(),
        ]);
        $realSoldVehicle = Vehicle::factory()->create([
            'code' => 'REAL-2026-S01',
            'status' => VehicleStatus::Sold,
            'sold_at' => now()->subDay(),
        ]);
        $realTx = SaleTransaction::create([
            'vehicle_id' => $realSoldVehicle->id,
            'vehicle_label' => 'Unit Terjual Asli',
            'brand' => 'Toyota',
            'buyer_name' => 'Pembeli Terjual Asli',
            'buyer_phone' => '6281300002222',
            'deal_price' => 210000000,
            'purchase_cost' => 185000000,
            'reconditioning_cost' => 2000000,
            'net_margin' => 23000000,
            'payment_method' => PaymentMethod::Cash,
            'leasing_partner' => null,
            'sold_at' => now()->subDay(),
            'days_to_sell' => 10,
        ]);
        $realLead = Lead::create([
            'customer_name' => 'Pembeli Asli',
            'phone' => '6281300001111',
            'vehicle_id' => $realVehicle->id,
            'vehicle_label' => 'Unit Asli',
            'source' => LeadSource::WebsiteWa,
            'stage' => LeadStage::New,
            'notes' => 'Lead asli showroom',
        ]);
        $realAudit = AuditLog::create([
            'user_id' => $owner->id,
            'action' => 'transactions.exported',
            'auditable_type' => SaleTransaction::class,
            'meta' => null,
        ]);

        (new SalesSimulationSeeder)->run();

        // Menolak konfirmasi tidak menghapus data simulasi
        $this->artisan('showroom:purge-simulation')
            ->expectsConfirmation('Hapus seluruh data simulasi di atas? Data asli tidak akan disentuh.', 'no')
            ->assertSuccessful();
        $this->assertSame(12, Vehicle::where('code', 'like', 'SIM-%')->count());

        $this->artisan('showroom:purge-simulation', ['--force' => true])
            ->assertSuccessful();

        // Semua data simulasi bersih total
        $this->assertSame(0, Vehicle::withTrashed()->where('code', 'like', 'SIM-%')->count());
        $this->assertSame(0, SaleTransaction::where('buyer_name', 'like', '[SIMULASI]%')->count());
        $this->assertSame(0, Lead::withTrashed()->where('customer_name', 'like', '[SIMULASI]%')->count());
        $this->assertSame(0, AuditLog::where('meta->simulation', true)->count());

        // Data asli 100% utuh
        $this->assertNotNull(Vehicle::find($realVehicle->id));
        $this->assertSame(1, VehiclePhoto::where('vehicle_id', $realVehicle->id)->count());
        $this->assertSame(1, DB::table('vehicle_visits')->where('vehicle_id', $realVehicle->id)->count());
        $this->assertNotNull(SaleTransaction::find($realTx->id));
        $this->assertNotNull(Lead::find($realLead->id));
        $this->assertNotNull(AuditLog::find($realAudit->id));
        $this->assertNotNull(ShowroomSetting::find($setting->id));
        $this->assertNotNull(User::find($owner->id));
    }
}
