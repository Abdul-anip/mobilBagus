<?php

namespace Tests\Feature;

use App\Enums\PaymentMethod;
use App\Enums\UserRole;
use App\Enums\VehicleStatus;
use App\Models\AuditLog;
use App\Models\SaleTransaction;
use App\Models\ShowroomSetting;
use App\Models\User;
use App\Models\Vehicle;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class FinancialCostsToggleTest extends TestCase
{
    use RefreshDatabase;

    private function createSettings(bool $enabled = true): ShowroomSetting
    {
        $setting = ShowroomSetting::create([
            ...ShowroomSetting::defaults(),
            'enable_financial_costs' => $enabled,
        ]);
        ShowroomSetting::clearCache();

        return $setting;
    }

    private function settingsPayload(bool $enabled): array
    {
        return [
            ...ShowroomSetting::defaults(),
            'enable_financial_costs' => $enabled,
        ];
    }

    public function test_owner_can_toggle_financial_costs_with_audit_log_and_non_owner_is_forbidden(): void
    {
        $owner = User::factory()->create(['role' => UserRole::Owner, 'is_active' => true]);
        $finance = User::factory()->create(['role' => UserRole::Finance, 'is_active' => true]);
        $this->createSettings(true);

        $this->actingAs($finance)
            ->put('/admin/settings', $this->settingsPayload(false))
            ->assertForbidden();

        $this->actingAs($owner)
            ->put('/admin/settings', $this->settingsPayload(false))
            ->assertRedirect();

        $this->assertFalse(ShowroomSetting::current()->enable_financial_costs);

        $log = AuditLog::where('action', 'settings.updated')->latest('id')->first();
        $this->assertNotNull($log);
        $this->assertSame($owner->id, $log->user_id);
        $this->assertSame(true, $log->before['enable_financial_costs'] ?? null);
        $this->assertSame(false, $log->after['enable_financial_costs'] ?? null);
    }

    public function test_disabling_financial_costs_hides_hpp_reconditioning_and_margin_while_preserving_revenue_and_history(): void
    {
        $owner = User::factory()->create(['role' => UserRole::Owner, 'is_active' => true]);
        $this->createSettings(false);

        $activeVehicle = Vehicle::factory()->create([
            'code' => 'TOG-2026-001',
            'plate_code' => 'BA 1234 AB',
            'status' => VehicleStatus::Ready,
            'price_cash' => 250000000,
            'purchase_cost' => 210000000,
            'reconditioning_cost' => 4500000,
        ]);
        $activeVehicle->photos()->create(['path' => '/storage/vehicles/sample.jpg', 'sort_order' => 0]);

        $soldVehicle = Vehicle::factory()->create([
            'code' => 'TOG-2026-S01',
            'plate_code' => 'BA 5678 CD',
            'status' => VehicleStatus::Sold,
            'price_cash' => 235000000,
            'purchase_cost' => 205000000,
            'reconditioning_cost' => 3500000,
            'sold_at' => now()->subDay(),
        ]);
        SaleTransaction::create([
            'vehicle_id' => $soldVehicle->id,
            'vehicle_label' => 'Toyota Avanza 2022',
            'brand' => 'Toyota',
            'buyer_name' => 'Bapak Budi',
            'buyer_phone' => '6281270001122',
            'deal_price' => 231000000,
            'purchase_cost' => 205000000,
            'reconditioning_cost' => 3500000,
            'net_margin' => 22500000,
            'payment_method' => PaymentMethod::Cash,
            'leasing_partner' => null,
            'sold_at' => now()->subDay(),
            'days_to_sell' => 7,
        ]);

        // Dashboard: omzet tetap utuh, HPP/rekondisi/margin null
        $dashboard = $this->actingAs($owner)->get('/admin');
        $dashboard->assertOk();
        $dashProps = $dashboard->viewData('page')['props'];

        $this->assertFalse($dashProps['canViewFinancialCosts']);
        $this->assertFalse($dashProps['adminFeatures']['financialCostsEnabled']);
        $this->assertSame(231000000, $dashProps['kpis']['totalRevenue']);
        $this->assertNull($dashProps['kpis']['totalPurchaseCost']);
        $this->assertNull($dashProps['kpis']['totalReconditioningCost']);
        $this->assertNull($dashProps['kpis']['totalNetMargin']);
        $this->assertNull($dashProps['transactions'][0]['purchaseCost']);
        $this->assertNull($dashProps['transactions'][0]['reconditioningCost']);
        $this->assertNull($dashProps['transactions'][0]['netMargin']);

        // CSV: kolom HPP, Rekondisi, Net Margin hilang; Harga Deal tetap ada
        $csvResponse = $this->actingAs($owner)->get('/admin/transactions/export');
        $csvResponse->assertOk();
        $csvContent = $csvResponse->streamedContent();
        $headerLine = strtok($csvContent, "\n");
        $this->assertStringContainsString('Harga Deal', (string) $headerLine);
        $this->assertStringNotContainsString('HPP', (string) $headerLine);
        $this->assertStringNotContainsString('Rekondisi', (string) $headerLine);
        $this->assertStringNotContainsString('Net Margin', (string) $headerLine);

        // Inventory & detail: HPP & rekondisi null di props
        $invProps = $this->actingAs($owner)->get('/admin/inventory')->viewData('page')['props'];
        $found = collect($invProps['vehicles'])->firstWhere('id', (string) $activeVehicle->id);
        $this->assertNull($found['purchaseCost']);
        $this->assertNull($found['reconditioningCost']);

        // Edit unit lama saat toggle OFF tidak menghapus HPP & rekondisi historis di DB
        $this->actingAs($owner)
            ->post("/admin/inventory/{$activeVehicle->id}", [
                '_method' => 'PUT',
                'brand' => $activeVehicle->brand,
                'model' => $activeVehicle->model,
                'year' => $activeVehicle->year,
                'transmission' => $activeVehicle->transmission->value,
                'tax_status' => $activeVehicle->tax_status->value,
                'status' => VehicleStatus::Ready->value,
                'price_cash' => 255000000,
                'plate_code' => $activeVehicle->plate_code,
            ])
            ->assertRedirect();

        $activeVehicle->refresh();
        $this->assertSame(255000000, (int) $activeVehicle->price_cash);
        $this->assertSame(210000000, (int) $activeVehicle->purchase_cost);
        $this->assertSame(4500000, (int) $activeVehicle->reconditioning_cost);

        // Nyalakan kembali toggle -> seluruh angka historis tampil lagi
        $this->actingAs($owner)
            ->put('/admin/settings', $this->settingsPayload(true))
            ->assertRedirect();

        $dashEnabled = $this->actingAs($owner)->get('/admin')->viewData('page')['props'];
        $this->assertTrue($dashEnabled['canViewFinancialCosts']);
        $this->assertSame(205000000, $dashEnabled['kpis']['totalPurchaseCost']);
        $this->assertSame(3500000, $dashEnabled['kpis']['totalReconditioningCost']);
        $this->assertSame(22500000, $dashEnabled['kpis']['totalNetMargin']);
    }

    public function test_public_catalog_does_not_expose_admin_financial_feature_flag(): void
    {
        $this->createSettings(false);

        $response = $this->get('/');
        $response->assertOk();
        $props = $response->viewData('page')['props'];

        $this->assertNull($props['adminFeatures']);
        $this->assertArrayNotHasKey('enableFinancialCosts', $props['settings']);
        $this->assertArrayNotHasKey('enable_financial_costs', $props['settings']);
    }
}
