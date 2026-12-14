<?php

namespace Database\Factories;

use App\Enums\BodyType;
use App\Enums\FuelType;
use App\Enums\TaxStatus;
use App\Enums\TransmissionType;
use App\Enums\VehicleStatus;
use App\Models\Vehicle;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<Vehicle>
 */
class VehicleFactory extends Factory
{
    protected $model = Vehicle::class;

    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $brand = 'Toyota';
        $model = 'Rush';
        $year = fake()->numberBetween(2016, 2024);
        $suffix = strtolower(fake()->unique()->bothify('??##'));

        return [
            'slug' => Str::slug("{$brand}-{$model}-{$year}-{$suffix}"),
            'code' => 'MB-2026-'.fake()->unique()->numerify('####'),
            'brand' => $brand,
            'model' => $model,
            'variant' => '1.5 G AT',
            'year' => $year,
            'transmission' => TransmissionType::Matic,
            'fuel_type' => FuelType::Bensin,
            'body_type' => BodyType::Suv,
            'mileage_km' => fake()->numberBetween(15_000, 95_000),
            'color' => 'Putih',
            'plate_code' => 'BA '.fake()->unique()->numerify('####').' '.strtoupper(fake()->lexify('??')),
            'plate_region' => 'Padang',
            'tax_status' => TaxStatus::Hidup,
            'tax_expiry' => now()->addMonths(8)->toDateString(),
            'price_cash' => 228_000_000,
            'purchase_cost' => 204_000_000,
            'reconditioning_cost' => 3_200_000,
            'credit_min_dp' => null,
            'credit_installment' => null,
            'credit_tenor' => null,
            'credit_insurance' => null,
            'status' => VehicleStatus::Ready,
            'acquired_at' => now()->subDays(10)->toDateString(),
            'click_count' => 0,
            'inspection_score' => 95,
            'inspection_checklist' => [],
            'highlights' => ['Tangan Pertama Padang', 'Dokumen Lengkap'],
            'description' => 'Unit terawat siap pakai di Showroom MOBILBAGUS Padang.',
            'featured' => false,
            'sold_at' => null,
        ];
    }

    public function sold(): static
    {
        return $this->state(fn (array $attributes) => [
            'status' => VehicleStatus::Sold,
            'sold_at' => now(),
        ]);
    }

    public function comingSoon(): static
    {
        return $this->state(fn (array $attributes) => [
            'status' => VehicleStatus::ComingSoon,
        ]);
    }

    public function booked(): static
    {
        return $this->state(fn (array $attributes) => [
            'status' => VehicleStatus::Booked,
        ]);
    }

    public function featured(): static
    {
        return $this->state(fn (array $attributes) => [
            'featured' => true,
        ]);
    }
}
