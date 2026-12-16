<?php

namespace Tests\Feature;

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
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class SaleLifecycleTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private User $salesUser;

    protected function setUp(): void
    {
        parent::setUp();

        ShowroomSetting::create(ShowroomSetting::defaults());

        $this->owner = User::factory()->create([
            'name' => 'Bang Putra',
            'email' => 'owner@mobilbaguspadang.com',
            'role' => UserRole::Owner,
            'is_active' => true,
        ]);

        $this->salesUser = User::factory()->create([
            'name' => 'Sales Padang',
            'email' => 'sales@mobilbaguspadang.com',
            'role' => UserRole::Sales,
            'is_active' => true,
        ]);
    }

    public function test_mark_sold_creates_active_transaction_calculates_margin_and_preserves_original_price_cash(): void
    {
        $vehicle = Vehicle::factory()->create([
            'brand' => 'Toyota',
            'model' => 'Innova Reborn',
            'variant' => '2.4 G Diesel AT',
            'year' => 2021,
            'price_cash' => 365_000_000,
            'purchase_cost' => 328_000_000,
            'reconditioning_cost' => 4_500_000,
            'status' => VehicleStatus::Ready,
            'acquired_at' => now()->subDays(12)->toDateString(),
            'sold_at' => null,
        ]);

        $response = $this->actingAs($this->owner)
            ->from("/admin/inventory/{$vehicle->id}")
            ->post("/admin/inventory/{$vehicle->id}/sold", [
                'buyer_name' => 'Bapak Zulfikar',
                'buyer_phone' => '081277001122',
                'deal_price' => 358_000_000,
                'payment_method' => PaymentMethod::Cash->value,
                // Submitted leasing partner must be cleared to null for Cash payment.
                'leasing_partner' => 'BCA Finance',
                'buyer_quote' => '',
            ]);

        $response->assertRedirect("/admin/inventory/{$vehicle->id}")
            ->assertSessionHas('success');

        $vehicle->refresh();

        // Original asking price_cash MUST NEVER be overwritten by deal_price.
        $this->assertSame(365_000_000, $vehicle->price_cash);
        $this->assertSame(VehicleStatus::Sold, $vehicle->status);
        $this->assertNotNull($vehicle->sold_at);

        $transaction = SaleTransaction::where('vehicle_id', $vehicle->id)->firstOrFail();

        $this->assertSame('Toyota Innova Reborn 2.4 G Diesel AT (2021)', $transaction->vehicle_label);
        $this->assertSame('Toyota', $transaction->brand);
        $this->assertSame('Bapak Zulfikar', $transaction->buyer_name);
        $this->assertSame('6281277001122', $transaction->buyer_phone);
        $this->assertSame(358_000_000, $transaction->deal_price);
        $this->assertSame(328_000_000, $transaction->purchase_cost);
        $this->assertSame(4_500_000, $transaction->reconditioning_cost);
        // 358_000_000 - 328_000_000 - 4_500_000 = 25_500_000
        $this->assertSame(25_500_000, $transaction->net_margin);
        $this->assertSame(PaymentMethod::Cash, $transaction->payment_method);
        $this->assertNull($transaction->leasing_partner);
        $this->assertGreaterThanOrEqual(1, $transaction->days_to_sell);
        $this->assertNull($transaction->buyer_quote);
        $this->assertNull($transaction->voided_at);
        $this->assertNull($transaction->void_reason);
    }

    public function test_duplicate_mark_sold_on_already_sold_vehicle_returns_clean_error_without_500(): void
    {
        $vehicle = Vehicle::factory()->create([
            'price_cash' => 235_000_000,
            'purchase_cost' => 205_000_000,
            'reconditioning_cost' => 3_000_000,
            'status' => VehicleStatus::Ready,
        ]);

        // First mark sold succeeds.
        $this->actingAs($this->owner)
            ->from("/admin/inventory/{$vehicle->id}")
            ->post("/admin/inventory/{$vehicle->id}/sold", [
                'buyer_name' => 'Ibu Rahma',
                'buyer_phone' => '081277001133',
                'deal_price' => 230_000_000,
                'payment_method' => PaymentMethod::Cash->value,
            ])
            ->assertRedirect("/admin/inventory/{$vehicle->id}")
            ->assertSessionHas('success');

        // Second mark sold on the already-SOLD unit returns 302 with validation error on 'vehicle', not 500.
        $this->actingAs($this->owner)
            ->from("/admin/inventory/{$vehicle->id}")
            ->post("/admin/inventory/{$vehicle->id}/sold", [
                'buyer_name' => 'Pembeli Ganda',
                'buyer_phone' => '081277001144',
                'deal_price' => 232_000_000,
                'payment_method' => PaymentMethod::Kredit->value,
                'leasing_partner' => 'BCA Finance',
            ])
            ->assertStatus(302)
            ->assertRedirect("/admin/inventory/{$vehicle->id}")
            ->assertSessionHasErrors('vehicle');

        $this->assertDatabaseCount('sale_transactions', 1);
        $this->assertDatabaseHas('sale_transactions', [
            'vehicle_id' => $vehicle->id,
            'buyer_name' => 'Ibu Rahma',
        ]);
    }

    public function test_update_transaction_recalculates_net_margin_and_rejects_voided_transaction(): void
    {
        $vehicle = Vehicle::factory()->sold()->create([
            'price_cash' => 260_000_000,
            'purchase_cost' => 225_000_000,
            'reconditioning_cost' => 5_000_000,
        ]);

        $transaction = SaleTransaction::factory()->create([
            'vehicle_id' => $vehicle->id,
            'buyer_name' => 'Pembeli Awal',
            'buyer_phone' => '081200001111',
            'deal_price' => 255_000_000,
            'purchase_cost' => 225_000_000,
            'reconditioning_cost' => 5_000_000,
            'net_margin' => 25_000_000,
            'payment_method' => PaymentMethod::Kredit,
            'leasing_partner' => 'BCA Finance',
        ]);

        // Edit active transaction: change deal_price, buyer_name, and switch to Cash (clears leasing_partner).
        $this->actingAs($this->owner)
            ->from('/admin')
            ->patch("/admin/transactions/{$transaction->id}", [
                'buyer_name' => 'Bapak Hendri Koreksi',
                'buyer_phone' => '081399887766',
                'deal_price' => 250_000_000,
                'payment_method' => PaymentMethod::Cash->value,
                'leasing_partner' => 'BCA Finance',
                'buyer_quote' => 'Proses sangat cepat dan transparan.',
            ])
            ->assertRedirect('/admin')
            ->assertSessionHas('success');

        $transaction->refresh();

        $this->assertSame('Bapak Hendri Koreksi', $transaction->buyer_name);
        $this->assertSame('6281399887766', $transaction->buyer_phone);
        $this->assertSame(250_000_000, $transaction->deal_price);
        // 250_000_000 - 225_000_000 - 5_000_000 = 20_000_000
        $this->assertSame(20_000_000, $transaction->net_margin);
        $this->assertSame(PaymentMethod::Cash, $transaction->payment_method);
        $this->assertNull($transaction->leasing_partner);
        $this->assertSame('Proses sangat cepat dan transparan.', $transaction->buyer_quote);

        // Void the transaction and confirm PATCH is rejected with validation error.
        $transaction->update([
            'voided_at' => now(),
            'void_reason' => 'Pembeli batal kredit',
        ]);

        $this->actingAs($this->owner)
            ->from('/admin')
            ->patch("/admin/transactions/{$transaction->id}", [
                'buyer_name' => 'Tidak Boleh Berubah',
                'buyer_phone' => '081399887766',
                'deal_price' => 245_000_000,
                'payment_method' => PaymentMethod::Cash->value,
            ])
            ->assertStatus(302)
            ->assertSessionHasErrors('transaction');

        $this->assertSame('Bapak Hendri Koreksi', $transaction->fresh()->buyer_name);
        $this->assertSame(250_000_000, $transaction->fresh()->deal_price);
    }

    public function test_revert_sold_voids_transaction_with_reason_restores_ready_and_allows_reselling_same_vehicle(): void
    {
        $vehicle = Vehicle::factory()->create([
            'brand' => 'Honda',
            'model' => 'CR-V',
            'variant' => '1.5 Turbo Prestige',
            'year' => 2020,
            'price_cash' => 385_000_000,
            'purchase_cost' => 345_000_000,
            'reconditioning_cost' => 5_000_000,
            'status' => VehicleStatus::Ready,
            'sold_at' => null,
        ]);

        // 1. Mark vehicle SOLD to Buyer #1.
        $this->actingAs($this->owner)
            ->post("/admin/inventory/{$vehicle->id}/sold", [
                'buyer_name' => 'Pembeli Pertama',
                'buyer_phone' => '081266001122',
                'deal_price' => 378_000_000,
                'payment_method' => PaymentMethod::Kredit->value,
                'leasing_partner' => 'Mandiri Tunas Finance',
            ])
            ->assertSessionHas('success');

        $firstTx = SaleTransaction::where('vehicle_id', $vehicle->id)->active()->firstOrFail();

        // 2a. Revert SOLD without valid void_reason must fail validation.
        $this->actingAs($this->owner)
            ->from("/admin/inventory/{$vehicle->id}")
            ->post("/admin/inventory/{$vehicle->id}/revert-sold", [
                'void_reason' => 'no',
            ])
            ->assertRedirect("/admin/inventory/{$vehicle->id}")
            ->assertSessionHasErrors('void_reason');

        // 2b. Revert SOLD with audit void_reason.
        $this->actingAs($this->owner)
            ->from("/admin/inventory/{$vehicle->id}")
            ->post("/admin/inventory/{$vehicle->id}/revert-sold", [
                'void_reason' => 'Aplikasi leasing pembeli ditolak bank.',
            ])
            ->assertRedirect("/admin/inventory/{$vehicle->id}")
            ->assertSessionHas('success');

        $firstTx->refresh();
        $vehicle->refresh();

        $this->assertNotNull($firstTx->voided_at);
        $this->assertSame('Aplikasi leasing pembeli ditolak bank.', $firstTx->void_reason);
        $this->assertSame(VehicleStatus::Ready, $vehicle->status);
        $this->assertNull($vehicle->sold_at);
        $this->assertSame(385_000_000, $vehicle->price_cash);

        // 2c. Reverting a vehicle that is already READY must fail cleanly with error on 'vehicle'.
        $this->actingAs($this->owner)
            ->from("/admin/inventory/{$vehicle->id}")
            ->post("/admin/inventory/{$vehicle->id}/revert-sold", [
                'void_reason' => 'Coba revert ulang',
            ])
            ->assertRedirect("/admin/inventory/{$vehicle->id}")
            ->assertSessionHasErrors('vehicle');

        // 3. Resell the SAME vehicle to Buyer #2 (allowed by PostgreSQL partial unique index WHERE voided_at IS NULL).
        $this->actingAs($this->owner)
            ->post("/admin/inventory/{$vehicle->id}/sold", [
                'buyer_name' => 'Pembeli Kedua',
                'buyer_phone' => '+62 813-6600-2233',
                'deal_price' => 382_000_000,
                'payment_method' => PaymentMethod::Cash->value,
            ])
            ->assertSessionHas('success');

        $allTransactions = SaleTransaction::where('vehicle_id', $vehicle->id)->orderBy('id')->get();
        $this->assertCount(2, $allTransactions);
        $this->assertNotNull($allTransactions[0]->voided_at);
        $this->assertNull($allTransactions[1]->voided_at);
        $this->assertSame('Pembeli Kedua', $allTransactions[1]->buyer_name);
        $this->assertSame(32_000_000, $allTransactions[1]->net_margin);
        $this->assertSame(385_000_000, $vehicle->fresh()->price_cash);
        $this->assertSame(VehicleStatus::Sold, $vehicle->fresh()->status);
    }

    public function test_dashboard_kpis_and_csv_export_exclude_voided_transactions(): void
    {
        // Active stock vehicles: 1 READY, 1 COMING_SOON, 1 BOOKED
        Vehicle::factory()->create([
            'status' => VehicleStatus::Ready,
            'price_cash' => 200_000_000,
        ]);
        Vehicle::factory()->create([
            'status' => VehicleStatus::ComingSoon,
            'price_cash' => 150_000_000,
        ]);
        Vehicle::factory()->create([
            'status' => VehicleStatus::Booked,
            'price_cash' => 250_000_000,
        ]);

        // Leads: 1 new, 1 contacted, 1 deal (inactive), 1 cancelled (inactive)
        Lead::factory()->create(['stage' => LeadStage::New]);
        Lead::factory()->create(['stage' => LeadStage::Contacted]);
        Lead::factory()->create(['stage' => LeadStage::Deal]);
        Lead::factory()->create(['stage' => LeadStage::Cancelled]);

        // 1 active sale (including formula-injection payload in buyer_name to test CSV neutralization)
        $soldVehicle = Vehicle::factory()->sold()->create([
            'price_cash' => 300_000_000,
            'purchase_cost' => 260_000_000,
            'reconditioning_cost' => 5_000_000,
        ]);
        $activeTx = SaleTransaction::factory()->create([
            'vehicle_id' => $soldVehicle->id,
            'vehicle_label' => 'Toyota Fortuner VRZ (2022)',
            'brand' => 'Toyota',
            'buyer_name' => '=SUM(A1:A2) Bapak Aktif',
            'deal_price' => 295_000_000,
            'purchase_cost' => 260_000_000,
            'reconditioning_cost' => 5_000_000,
            'net_margin' => 30_000_000,
            'payment_method' => PaymentMethod::Kredit,
            'leasing_partner' => 'BCA Finance',
            'voided_at' => null,
            'void_reason' => null,
        ]);

        // 1 voided sale (must be completely excluded from KPIs, transaction list, payment breakdown, and CSV!)
        SaleTransaction::factory()->voided('Batal beli')->create([
            'vehicle_id' => $soldVehicle->id,
            'vehicle_label' => 'Unit Batal Void (2020)',
            'brand' => 'Honda',
            'buyer_name' => 'Pembeli Void Batal',
            'deal_price' => 999_000_000,
            'purchase_cost' => 800_000_000,
            'reconditioning_cost' => 10_000_000,
            'net_margin' => 189_000_000,
            'payment_method' => PaymentMethod::Cash,
        ]);

        // Owner dashboard sees real KPIs & financial costs ONLY from active sale.
        $this->actingAs($this->owner)
            ->get('/admin')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('admin/AdminDashboardPage')
                ->where('canViewFinancialCosts', true)
                ->where('kpis.readyVehiclesCount', 1)
                ->where('kpis.activeVehiclesCount', 3)
                ->where('kpis.totalStockValue', 600_000_000)
                ->where('kpis.activeLeadsCount', 2)
                ->where('kpis.newLeadsCount', 1)
                ->where('kpis.soldTransactionsCount', 1)
                ->where('kpis.totalRevenue', 295_000_000)
                ->where('kpis.totalPurchaseCost', 260_000_000)
                ->where('kpis.totalReconditioningCost', 5_000_000)
                ->where('kpis.totalNetMargin', 30_000_000)
                ->has('transactions', 1)
                ->where('transactions.0.id', (string) $activeTx->id)
                ->where('transactions.0.vehicleId', (string) $soldVehicle->id)
                ->where('transactions.0.netMargin', 30_000_000)
                ->has('paymentBreakdown', 1)
                ->where('paymentBreakdown.0.name', 'Kredit')
                ->where('paymentBreakdown.0.value', 295_000_000)
                ->where('paymentBreakdown.0.pct', 100)
            );

        // Owner CSV export includes UTF-8 BOM, financial columns, active sale only, and neutralizes formula prefix.
        $ownerCsvResponse = $this->actingAs($this->owner)->get('/admin/transactions/export');
        $ownerCsvResponse->assertOk();
        $this->assertStringContainsString('text/csv', (string) $ownerCsvResponse->headers->get('Content-Type'));
        $this->assertStringContainsString('mobilbagus-transaksi-', (string) $ownerCsvResponse->headers->get('Content-Disposition'));

        $ownerCsv = $ownerCsvResponse->streamedContent();
        $this->assertStringStartsWith("\xEF\xBB\xBF", $ownerCsv);
        $this->assertStringContainsString('Tanggal,Unit,Pembeli,Metode,Leasing,"Harga Deal",HPP,Rekondisi,"Net Margin"', $ownerCsv);
        $this->assertStringContainsString('Toyota Fortuner VRZ (2022)', $ownerCsv);
        $this->assertStringContainsString("'=SUM(A1:A2) Bapak Aktif", $ownerCsv);
        $this->assertStringContainsString('295000000,260000000,5000000,30000000', $ownerCsv);
        $this->assertStringNotContainsString('Pembeli Void Batal', $ownerCsv);
        $this->assertStringNotContainsString('Unit Batal Void', $ownerCsv);

        // Sales role cannot see HPP/Rekondisi/Net Margin on Dashboard or in CSV export.
        $this->actingAs($this->salesUser)
            ->get('/admin')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('admin/AdminDashboardPage')
                ->where('canViewFinancialCosts', false)
                ->where('kpis.totalRevenue', 295_000_000)
                ->where('kpis.totalPurchaseCost', null)
                ->where('kpis.totalReconditioningCost', null)
                ->where('kpis.totalNetMargin', null)
                ->where('transactions.0.purchaseCost', null)
                ->where('transactions.0.reconditioningCost', null)
                ->where('transactions.0.netMargin', null)
            );

        $salesCsvResponse = $this->actingAs($this->salesUser)->get('/admin/transactions/export');
        $salesCsvResponse->assertOk();

        $salesCsv = $salesCsvResponse->streamedContent();
        $this->assertStringStartsWith("\xEF\xBB\xBF", $salesCsv);
        $this->assertStringContainsString('Tanggal,Unit,Pembeli,Metode,Leasing,"Harga Deal"', $salesCsv);
        $this->assertStringNotContainsString('HPP', $salesCsv);
        $this->assertStringNotContainsString('Rekondisi', $salesCsv);
        $this->assertStringNotContainsString('Net Margin', $salesCsv);
        $this->assertStringNotContainsString('260000000', $salesCsv);
        $this->assertStringNotContainsString('Pembeli Void Batal', $salesCsv);
    }

    public function test_sales_role_sees_sold_vehicle_active_transaction_metadata_with_gated_financial_costs(): void
    {
        $soldVehicle = Vehicle::factory()->sold()->create([
            'brand' => 'Honda',
            'model' => 'Brio',
            'variant' => 'RS CVT',
            'year' => 2022,
            'price_cash' => 195_000_000,
            'purchase_cost' => 170_000_000,
            'reconditioning_cost' => 2_500_000,
        ]);

        $activeTx = SaleTransaction::factory()->create([
            'vehicle_id' => $soldVehicle->id,
            'vehicle_label' => 'Honda Brio RS CVT (2022)',
            'brand' => 'Honda',
            'buyer_name' => 'Ibu Sari',
            'buyer_phone' => '081266554433',
            'deal_price' => 190_000_000,
            'purchase_cost' => 170_000_000,
            'reconditioning_cost' => 2_500_000,
            'net_margin' => 17_500_000,
            'payment_method' => PaymentMethod::Kredit,
            'leasing_partner' => 'BCA Finance',
        ]);

        // Sales role sees activeTransaction metadata (enabling Edit Transaksi & Batalkan SOLD)
        // while all financial cost/margin fields remain strictly null.
        $this->actingAs($this->salesUser)
            ->get("/admin/inventory/{$soldVehicle->id}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('admin/AdminVehicleDetailPage')
                ->where('vehicle.id', (string) $soldVehicle->id)
                ->where('vehicle.purchaseCost', null)
                ->where('vehicle.reconditioningCost', null)
                ->where('vehicle.activeTransaction.id', (string) $activeTx->id)
                ->where('vehicle.activeTransaction.vehicleId', (string) $soldVehicle->id)
                ->where('vehicle.activeTransaction.buyerName', 'Ibu Sari')
                ->where('vehicle.activeTransaction.buyerPhone', '081266554433')
                ->where('vehicle.activeTransaction.dealPrice', 190_000_000)
                ->where('vehicle.activeTransaction.paymentMethod', 'Kredit')
                ->where('vehicle.activeTransaction.leasingPartner', 'BCA Finance')
                ->where('vehicle.activeTransaction.purchaseCost', null)
                ->where('vehicle.activeTransaction.reconditioningCost', null)
                ->where('vehicle.activeTransaction.netMargin', null)
            );

        // Owner role receives the full financial breakdown on the same endpoint.
        $this->actingAs($this->owner)
            ->get("/admin/inventory/{$soldVehicle->id}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('vehicle.activeTransaction.purchaseCost', 170_000_000)
                ->where('vehicle.activeTransaction.reconditioningCost', 2_500_000)
                ->where('vehicle.activeTransaction.netMargin', 17_500_000)
            );
    }

    public function test_mark_sold_rejects_missing_or_blank_buyer_phone(): void
    {
        $vehicle = Vehicle::factory()->create([
            'price_cash' => 210_000_000,
        ]);

        foreach ([null, '', '   '] as $emptyPhone) {
            $payload = [
                'buyer_name' => 'Pak Hendra',
                'deal_price' => 205_000_000,
                'payment_method' => 'Cash',
            ];

            if ($emptyPhone !== null) {
                $payload['buyer_phone'] = $emptyPhone;
            }

            $this->actingAs($this->owner)
                ->from("/admin/inventory/{$vehicle->id}")
                ->post("/admin/inventory/{$vehicle->id}/sold", $payload)
                ->assertRedirect("/admin/inventory/{$vehicle->id}")
                ->assertSessionHasErrors([
                    'buyer_phone' => 'Nomor WhatsApp pembeli wajib diisi.',
                ]);
        }

        $this->assertSame(0, SaleTransaction::count());
        $this->assertSame(VehicleStatus::Ready, $vehicle->fresh()->status);
    }

    public function test_mark_sold_and_edit_transaction_reject_invalid_buyer_phone_formats(): void
    {
        $vehicle = Vehicle::factory()->create([
            'price_cash' => 210_000_000,
        ]);

        foreach (['abc', '12345', '+15551234567', '0801234567'] as $invalidPhone) {
            $this->actingAs($this->owner)
                ->from("/admin/inventory/{$vehicle->id}")
                ->post("/admin/inventory/{$vehicle->id}/sold", [
                    'buyer_name' => 'Pak Hendra',
                    'buyer_phone' => $invalidPhone,
                    'deal_price' => 205_000_000,
                    'payment_method' => 'Cash',
                ])
                ->assertRedirect("/admin/inventory/{$vehicle->id}")
                ->assertSessionHasErrors([
                    'buyer_phone' => 'Masukkan nomor WhatsApp Indonesia yang valid (cth. 0812xxxx atau +62812xxxx).',
                ]);
        }

        $this->assertSame(0, SaleTransaction::count());

        // Legacy transaction with null buyer_phone must also supply a valid Indonesian number on edit.
        $soldVehicle = Vehicle::factory()->sold()->create();
        $legacyTx = SaleTransaction::factory()->create([
            'vehicle_id' => $soldVehicle->id,
            'buyer_name' => 'Pembeli Lama',
            'buyer_phone' => null,
            'deal_price' => 180_000_000,
            'payment_method' => PaymentMethod::Cash,
        ]);

        $this->actingAs($this->owner)
            ->from("/admin/inventory/{$soldVehicle->id}")
            ->patch("/admin/transactions/{$legacyTx->id}", [
                'buyer_name' => 'Pembeli Lama',
                'buyer_phone' => '',
                'deal_price' => 180_000_000,
                'payment_method' => 'Cash',
            ])
            ->assertRedirect("/admin/inventory/{$soldVehicle->id}")
            ->assertSessionHasErrors([
                'buyer_phone' => 'Nomor WhatsApp pembeli wajib diisi.',
            ]);

        $this->actingAs($this->owner)
            ->from("/admin/inventory/{$soldVehicle->id}")
            ->patch("/admin/transactions/{$legacyTx->id}", [
                'buyer_name' => 'Pembeli Lama',
                'buyer_phone' => 'bukan-nomor',
                'deal_price' => 180_000_000,
                'payment_method' => 'Cash',
            ])
            ->assertRedirect("/admin/inventory/{$soldVehicle->id}")
            ->assertSessionHasErrors([
                'buyer_phone' => 'Masukkan nomor WhatsApp Indonesia yang valid (cth. 0812xxxx atau +62812xxxx).',
            ]);
    }

    public function test_mark_sold_and_edit_transaction_normalize_buyer_phone_to_62_and_keep_it_private(): void
    {
        $vehicleLocalPrefix = Vehicle::factory()->create([
            'brand' => 'Toyota',
            'model' => 'Avanza',
            'price_cash' => 220_000_000,
        ]);

        $vehiclePlusPrefix = Vehicle::factory()->create([
            'brand' => 'Honda',
            'model' => 'HR-V',
            'price_cash' => 310_000_000,
        ]);

        $this->actingAs($this->owner)
            ->from("/admin/inventory/{$vehicleLocalPrefix->id}")
            ->post("/admin/inventory/{$vehicleLocalPrefix->id}/sold", [
                'buyer_name' => 'Ibu Rina',
                'buyer_phone' => '0812-3456-789',
                'deal_price' => 215_000_000,
                'payment_method' => 'Cash',
            ])
            ->assertRedirect("/admin/inventory/{$vehicleLocalPrefix->id}")
            ->assertSessionHasNoErrors();

        $this->actingAs($this->owner)
            ->from("/admin/inventory/{$vehiclePlusPrefix->id}")
            ->post("/admin/inventory/{$vehiclePlusPrefix->id}/sold", [
                'buyer_name' => 'Pak Doni',
                'buyer_phone' => '+62 813-9988-7766',
                'deal_price' => 305_000_000,
                'payment_method' => 'Cash',
            ])
            ->assertRedirect("/admin/inventory/{$vehiclePlusPrefix->id}")
            ->assertSessionHasNoErrors();

        $txLocal = SaleTransaction::active()->where('vehicle_id', $vehicleLocalPrefix->id)->firstOrFail();
        $txPlus = SaleTransaction::active()->where('vehicle_id', $vehiclePlusPrefix->id)->firstOrFail();

        $this->assertSame('628123456789', $txLocal->buyer_phone);
        $this->assertSame('6281399887766', $txPlus->buyer_phone);

        // Editing also normalizes formatted +62 inputs to 62…
        $this->actingAs($this->owner)
            ->from("/admin/inventory/{$vehicleLocalPrefix->id}")
            ->patch("/admin/transactions/{$txLocal->id}", [
                'buyer_name' => 'Ibu Rina',
                'buyer_phone' => '+62 (811) 2233-4455',
                'deal_price' => 216_000_000,
                'payment_method' => 'Cash',
            ])
            ->assertRedirect("/admin/inventory/{$vehicleLocalPrefix->id}")
            ->assertSessionHasNoErrors();

        $this->assertSame('6281122334455', $txLocal->fresh()->buyer_phone);

        // Public /terjual gallery must never expose buyerPhone or phone digits.
        $publicResponse = $this->get('/terjual')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('customer/SoldGalleryPage')
                ->has('soldVehicles', 2)
                ->missing('soldVehicles.0.buyerPhone')
                ->missing('soldVehicles.1.buyerPhone')
            );
        $this->assertStringNotContainsString('6281122334455', $publicResponse->getContent());
        $this->assertStringNotContainsString('6281399887766', $publicResponse->getContent());

        // CSV export must never expose buyer_phone.
        $csvResponse = $this->actingAs($this->owner)
            ->get('/admin/transactions/export')
            ->assertOk();
        $csvContent = $csvResponse->streamedContent();
        $this->assertStringNotContainsString('6281122334455', $csvContent);
        $this->assertStringNotContainsString('6281399887766', $csvContent);
    }

    public function test_vehicle_without_purchase_cost_records_null_net_margin_instead_of_fake_profit(): void
    {
        $this->actingAs($this->owner)
            ->post('/admin/inventory', [
                'brand' => 'Honda',
                'model' => 'Mobilio',
                'variant' => 'E CVT',
                'year' => 2019,
                'transmission' => 'Matic',
                'tax_status' => 'Hidup',
                'plate_code' => 'BA 1234 XY',
                'status' => VehicleStatus::ComingSoon->value,
                'price_cash' => 205_000_000,
                'purchase_cost' => '',
                'reconditioning_cost' => 0,
            ])
            ->assertRedirect('/admin/inventory')
            ->assertSessionHasNoErrors();

        $vehicle = Vehicle::query()->latest('id')->firstOrFail();
        $this->assertNull($vehicle->purchase_cost);

        // Admin vehicle detail must preserve purchaseCost as null (not cast to 0).
        $this->actingAs($this->owner)
            ->get("/admin/inventory/{$vehicle->id}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('vehicle.purchaseCost', null)
            );

        // Mark SOLD: purchase_cost and net_margin must remain null (not fake 100% profit).
        $this->actingAs($this->owner)
            ->from("/admin/inventory/{$vehicle->id}")
            ->post("/admin/inventory/{$vehicle->id}/sold", [
                'buyer_name' => 'Pak Rudi',
                'buyer_phone' => '081277889900',
                'deal_price' => 200_000_000,
                'payment_method' => 'Cash',
            ])
            ->assertRedirect("/admin/inventory/{$vehicle->id}")
            ->assertSessionHasNoErrors();

        $tx = SaleTransaction::active()->where('vehicle_id', $vehicle->id)->firstOrFail();
        $this->assertNull($tx->purchase_cost);
        $this->assertNull($tx->net_margin);

        // Dashboard KPIs must count revenue (200M) without inflating net margin (0).
        $this->actingAs($this->owner)
            ->get('/admin')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('kpis.totalRevenue', 200_000_000)
                ->where('kpis.totalPurchaseCost', 0)
                ->where('kpis.totalNetMargin', 0)
                ->where('transactions.0.purchaseCost', null)
                ->where('transactions.0.netMargin', null)
            );

        // CSV export leaves HPP and Net Margin blank instead of 0 / 200000000.
        $csv = $this->actingAs($this->owner)
            ->get('/admin/transactions/export')
            ->assertOk()
            ->streamedContent();

        $this->assertStringContainsString('200000000,,0,', $csv);
    }

    public function test_sales_and_qc_are_forbidden_from_editing_or_voiding_transactions_and_qc_cannot_view_sales_summary_or_export_csv(): void
    {
        $qcUser = User::factory()->create(['role' => UserRole::Qc, 'is_active' => true]);
        $financeUser = User::factory()->create(['role' => UserRole::Finance, 'is_active' => true]);

        $soldVehicle = Vehicle::factory()->sold()->create();
        $tx = SaleTransaction::factory()->create([
            'vehicle_id' => $soldVehicle->id,
            'buyer_name' => 'Pembeli Awal',
            'buyer_phone' => '628123456789',
            'deal_price' => 250_000_000,
            'payment_method' => PaymentMethod::Cash,
        ]);

        // Sales & QC are rejected (403) when editing or voiding transactions.
        foreach ([$this->salesUser, $qcUser] as $blockedUser) {
            $this->actingAs($blockedUser)
                ->patch("/admin/transactions/{$tx->id}", [
                    'buyer_name' => 'Ubah Ilegal',
                    'buyer_phone' => '081234567890',
                    'deal_price' => 240_000_000,
                    'payment_method' => PaymentMethod::Cash->value,
                ])
                ->assertForbidden();

            $this->actingAs($blockedUser)
                ->post("/admin/inventory/{$soldVehicle->id}/revert-sold", [
                    'void_reason' => 'Coba batalkan ilegal',
                ])
                ->assertForbidden();
        }

        // QC sees null totalRevenue, dealPrice, buyerPhone, empty paymentBreakdown, and gets 403 on CSV export.
        $this->actingAs($qcUser)
            ->get('/admin')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('canViewSalesSummary', false)
                ->where('canManageTransactions', false)
                ->where('canExportCsv', false)
                ->where('kpis.totalRevenue', null)
                ->where('kpis.totalPurchaseCost', null)
                ->where('kpis.totalNetMargin', null)
                ->has('paymentBreakdown', 0)
                ->where('transactions.0.dealPrice', null)
                ->where('transactions.0.buyerPhone', null)
            );

        $this->actingAs($qcUser)
            ->get('/admin/transactions/export')
            ->assertForbidden();

        // Finance CAN edit and void transactions.
        $this->actingAs($financeUser)
            ->patch("/admin/transactions/{$tx->id}", [
                'buyer_name' => 'Pembeli Koreksi Finance',
                'buyer_phone' => '081234567890',
                'deal_price' => 248_000_000,
                'payment_method' => PaymentMethod::Cash->value,
            ])
            ->assertRedirect();

        $this->assertSame('Pembeli Koreksi Finance', $tx->fresh()->buyer_name);
    }

    public function test_edit_void_and_csv_export_write_audit_logs_with_actor_and_csv_has_no_store_header(): void
    {
        $soldVehicle = Vehicle::factory()->sold()->create();
        $tx = SaleTransaction::factory()->create([
            'vehicle_id' => $soldVehicle->id,
            'buyer_name' => 'Pembeli Audit',
            'buyer_phone' => '6281200001111',
            'deal_price' => 210_000_000,
            'purchase_cost' => 185_000_000,
            'reconditioning_cost' => 2_000_000,
            'net_margin' => 23_000_000,
            'payment_method' => PaymentMethod::Cash,
        ]);

        // 1. Edit transaction writes audit log with actor + before/after values.
        $this->actingAs($this->owner)
            ->patch("/admin/transactions/{$tx->id}", [
                'buyer_name' => 'Pembeli Audit Baru',
                'buyer_phone' => '081299990000',
                'deal_price' => 212_000_000,
                'payment_method' => PaymentMethod::Cash->value,
            ])
            ->assertRedirect();

        $editLog = AuditLog::where('action', 'transaction.updated')->firstOrFail();
        $this->assertSame($this->owner->id, $editLog->user_id);
        $this->assertSame($tx->id, $editLog->auditable_id);
        $this->assertSame('Pembeli Audit', $editLog->before['buyer_name']);
        $this->assertSame(210_000_000, $editLog->before['deal_price']);
        $this->assertSame('Pembeli Audit Baru', $editLog->after['buyer_name']);
        $this->assertSame(212_000_000, $editLog->after['deal_price']);

        // 2. CSV export has Cache-Control: no-store and logs actor + row_count.
        $csvResponse = $this->actingAs($this->owner)
            ->get('/admin/transactions/export')
            ->assertOk();
        $this->assertStringContainsString('no-store', (string) $csvResponse->headers->get('Cache-Control'));
        $csvResponse->streamedContent();

        $exportLog = AuditLog::where('action', 'transactions.exported')->firstOrFail();
        $this->assertSame($this->owner->id, $exportLog->user_id);
        $this->assertSame(1, $exportLog->meta['row_count']);

        // 3. Void SOLD writes audit log with actor and reason.
        $this->actingAs($this->owner)
            ->post("/admin/inventory/{$soldVehicle->id}/revert-sold", [
                'void_reason' => 'Pembeli membatalkan transaksi',
            ])
            ->assertRedirect();

        $voidLog = AuditLog::where('action', 'transaction.voided')->firstOrFail();
        $this->assertSame($this->owner->id, $voidLog->user_id);
        $this->assertSame($tx->id, $voidLog->auditable_id);
        $this->assertSame('Pembeli membatalkan transaksi', $voidLog->after['void_reason']);
    }

    public function test_dashboard_paginates_transaction_history_and_rounds_payment_breakdown_to_100_percent(): void
    {
        $methods = [PaymentMethod::Cash, PaymentMethod::Kredit, PaymentMethod::TukarTambah];

        for ($i = 0; $i < 18; $i++) {
            $vehicle = Vehicle::factory()->sold()->create();
            SaleTransaction::factory()->create([
                'vehicle_id' => $vehicle->id,
                'deal_price' => 100_000_000,
                'payment_method' => $methods[$i % 3],
                'sold_at' => now()->subDays($i),
            ]);
        }

        // Page 1 returns at most 15 items (not all 18), and 3 equal payment shares sum to exactly 100% (34+33+33).
        $this->actingAs($this->owner)
            ->get('/admin')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('transactions', 15)
                ->where('transactionsPagination.currentPage', 1)
                ->where('transactionsPagination.lastPage', 2)
                ->where('transactionsPagination.total', 18)
                ->where('periodLabel', 'Sepanjang Masa')
                ->where('paymentBreakdown', function ($breakdown): bool {
                    $items = is_array($breakdown) ? $breakdown : $breakdown->all();
                    $pctSum = array_sum(array_column($items, 'pct'));

                    return count($items) === 3 && $pctSum === 100;
                })
            );

        // Page 2 returns the remaining 3 items.
        $this->actingAs($this->owner)
            ->get('/admin?page=2')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('transactions', 3)
                ->where('transactionsPagination.currentPage', 2)
            );
    }

    public function test_late_night_wib_transaction_matches_same_date_and_month_in_dashboard_and_csv(): void
    {
        $this->assertSame('Asia/Jakarta', config('app.timezone'));

        $lateNightWib = Carbon::create(2026, 12, 31, 23, 30, 0, 'Asia/Jakarta');
        $soldVehicle = Vehicle::factory()->sold()->create([
            'sold_at' => $lateNightWib,
        ]);

        SaleTransaction::factory()->create([
            'vehicle_id' => $soldVehicle->id,
            'vehicle_label' => 'Toyota Innova Malam (2022)',
            'buyer_name' => 'Pak Malam WIB',
            'deal_price' => 310_000_000,
            'payment_method' => PaymentMethod::Cash,
            'sold_at' => $lateNightWib,
        ]);

        // Dashboard period filter 2026-12 includes the 23:30 WIB transaction with +07:00 ISO date 2026-12-31.
        $this->actingAs($this->owner)
            ->get('/admin?period=2026-12')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('period', '2026-12')
                ->where('periodLabel', 'Desember 2026')
                ->has('transactions', 1)
                ->where('transactions.0.soldAt', fn (string $iso): bool => str_starts_with($iso, '2026-12-31T23:30:00+07:00'))
            );

        // CSV export for 2026-12 outputs the exact same WIB date 2026-12-31.
        $csv = $this->actingAs($this->owner)
            ->get('/admin/transactions/export?period=2026-12')
            ->assertOk()
            ->streamedContent();

        $this->assertStringContainsString('2026-12-31,"Toyota Innova Malam (2022)"', $csv);
    }

    public function test_dashboard_lists_top_selling_models_with_ready_stock_counts_and_excludes_voided(): void
    {
        $avanzaSold1 = Vehicle::factory()->sold()->create(['brand' => 'Toyota', 'model' => 'Avanza']);
        $avanzaSold2 = Vehicle::factory()->sold()->create(['brand' => 'Toyota', 'model' => 'Avanza']);
        $hrvSold = Vehicle::factory()->sold()->create(['brand' => 'Honda', 'model' => 'HR-V']);
        $voidedUnit = Vehicle::factory()->create(['brand' => 'Suzuki', 'model' => 'Ertiga', 'status' => VehicleStatus::Ready]);

        // 1 READY unit for Honda HR-V, 0 READY for Toyota Avanza (needs restock)
        Vehicle::factory()->create(['brand' => 'Honda', 'model' => 'HR-V', 'status' => VehicleStatus::Ready]);

        SaleTransaction::factory()->create([
            'vehicle_id' => $avanzaSold1->id,
            'brand' => 'Toyota',
            'days_to_sell' => 8,
            'sold_at' => Carbon::create(2026, 12, 10, 12, 0, 0, 'Asia/Jakarta'),
        ]);
        SaleTransaction::factory()->create([
            'vehicle_id' => $avanzaSold2->id,
            'brand' => 'Toyota',
            'days_to_sell' => 12,
            'sold_at' => Carbon::create(2026, 12, 14, 15, 0, 0, 'Asia/Jakarta'),
        ]);
        SaleTransaction::factory()->create([
            'vehicle_id' => $hrvSold->id,
            'brand' => 'Honda',
            'days_to_sell' => 6,
            'sold_at' => Carbon::create(2026, 12, 12, 10, 0, 0, 'Asia/Jakarta'),
        ]);
        SaleTransaction::factory()->create([
            'vehicle_id' => $voidedUnit->id,
            'brand' => 'Suzuki',
            'days_to_sell' => 4,
            'sold_at' => Carbon::create(2026, 12, 11, 10, 0, 0, 'Asia/Jakarta'),
            'voided_at' => now(),
            'void_reason' => 'Batal akad',
        ]);

        $this->actingAs($this->owner)
            ->get('/admin?period=2026-12')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('topSellingModels', 2)
                ->where('topSellingModels.0.label', 'Toyota Avanza')
                ->where('topSellingModels.0.soldCount', 2)
                ->where('topSellingModels.0.readyCount', 0)
                ->where('topSellingModels.0.avgDays', 10)
                ->where('topSellingModels.1.label', 'Honda HR-V')
                ->where('topSellingModels.1.soldCount', 1)
                ->where('topSellingModels.1.readyCount', 1)
                ->where('topSellingModels.1.avgDays', 6)
            );
    }

    public function test_dashboard_pdf_export_downloads_valid_pdf_enforces_role_and_logs_audit(): void
    {
        $soldVehicle = Vehicle::factory()->sold()->create([
            'brand' => 'Toyota',
            'model' => 'Innova',
            'purchase_cost' => 250_000_000,
            'reconditioning_cost' => 3_000_000,
        ]);

        SaleTransaction::factory()->create([
            'vehicle_id' => $soldVehicle->id,
            'vehicle_label' => 'Toyota Innova 2.4 G (2021)',
            'brand' => 'Toyota',
            'buyer_name' => 'Bapak Andi',
            'deal_price' => 285_000_000,
            'purchase_cost' => 250_000_000,
            'reconditioning_cost' => 3_000_000,
            'net_margin' => 32_000_000,
            'payment_method' => PaymentMethod::Cash,
            'sold_at' => Carbon::create(2026, 12, 15, 14, 0, 0, 'Asia/Jakarta'),
        ]);

        // QC role is forbidden from exporting PDF
        $qcUser = User::factory()->create(['role' => UserRole::Qc, 'is_active' => true]);
        $this->actingAs($qcUser)
            ->get('/admin/transactions/export-pdf')
            ->assertForbidden();

        // Owner downloads valid PDF with no-store header and audit trail entry
        $response = $this->actingAs($this->owner)
            ->get('/admin/transactions/export-pdf?period=2026-12');

        $response->assertOk();
        $this->assertStringContainsString('application/pdf', (string) $response->headers->get('Content-Type'));
        $this->assertStringContainsString('no-store', (string) $response->headers->get('Cache-Control'));
        $this->assertStringStartsWith('%PDF-', (string) $response->getContent());

        $audit = AuditLog::where('action', 'transactions.exported_pdf')->latest('id')->first();
        $this->assertNotNull($audit);
        $this->assertSame($this->owner->id, $audit->user_id);
        $this->assertSame(1, $audit->meta['row_count'] ?? null);
        $this->assertSame('2026-12', $audit->meta['period'] ?? null);
    }
}
