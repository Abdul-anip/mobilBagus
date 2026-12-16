<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\User;
use App\Models\VehicleTemplate;
use Database\Seeders\VehicleTemplateSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class VehicleTemplateTest extends TestCase
{
    use RefreshDatabase;

    public function test_vehicle_template_seeder_is_idempotent(): void
    {
        $this->seed(VehicleTemplateSeeder::class);
        $firstCount = VehicleTemplate::query()->count();

        $this->assertGreaterThan(150, $firstCount);

        $this->seed(VehicleTemplateSeeder::class);

        $this->assertSame($firstCount, VehicleTemplate::query()->count());
    }

    public function test_inventory_page_includes_database_vehicle_templates(): void
    {
        $this->seed(VehicleTemplateSeeder::class);
        $owner = User::factory()->create(['role' => UserRole::Owner]);

        $this->actingAs($owner)
            ->get('/admin/inventory')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('admin/AdminInventoryPage')
                ->has('vehicleTemplates', VehicleTemplate::query()->count())
                ->has('vehicleTemplates.0', fn (Assert $tpl) => $tpl
                    ->hasAll(['id', 'brand', 'model', 'variant', 'transmission', 'bodyType', 'fuelType'])
                )
            );
    }

    public function test_creating_vehicle_with_manual_model_records_new_master_template_without_case_duplicates(): void
    {
        $owner = User::factory()->create(['role' => UserRole::Owner]);

        $payload = [
            'brand' => 'BYD',
            'model' => 'Atto 3',
            'variant' => 'Superior Extended',
            'year' => 2024,
            'transmission' => 'Matic',
            'tax_status' => 'Hidup',
            'status' => 'COMING_SOON',
            'price_cash' => 465000000,
            'body_type' => 'SUV',
            'fuel_type' => 'Hybrid',
            'mileage_km' => 5000,
            'color' => 'Putih Mutiara',
            'plate_code' => 'BA 7777 AA',
            'plate_region' => 'Padang',
        ];

        $this->actingAs($owner)
            ->post('/admin/inventory', $payload)
            ->assertRedirect(route('admin.inventory.index'));

        $this->assertDatabaseHas('vehicle_templates', [
            'brand' => 'BYD',
            'model' => 'Atto 3',
            'variant' => 'Superior Extended',
            'transmission' => 'Matic',
            'body_type' => 'SUV',
            'fuel_type' => 'Hybrid',
            'is_system' => false,
        ]);

        // Second vehicle with different letter casing must not create a duplicate template row
        $this->actingAs($owner)
            ->post('/admin/inventory', [
                ...$payload,
                'brand' => 'byd',
                'model' => 'atto 3',
                'variant' => 'superior extended',
                'plate_code' => 'BA 8888 BB',
            ])
            ->assertRedirect(route('admin.inventory.index'));

        $this->assertSame(1, VehicleTemplate::query()->count());
    }
}
