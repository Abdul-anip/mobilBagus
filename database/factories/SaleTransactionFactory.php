<?php

namespace Database\Factories;

use App\Enums\PaymentMethod;
use App\Models\SaleTransaction;
use App\Models\Vehicle;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<SaleTransaction>
 */
class SaleTransactionFactory extends Factory
{
    protected $model = SaleTransaction::class;

    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'vehicle_id' => Vehicle::factory()->sold(),
            'vehicle_label' => 'Toyota Rush 1.5 G AT (2021)',
            'brand' => 'Toyota',
            'buyer_name' => fake()->name(),
            'buyer_phone' => '0812'.fake()->numerify('########'),
            'deal_price' => 225_000_000,
            'purchase_cost' => 200_000_000,
            'reconditioning_cost' => 3_000_000,
            'net_margin' => 22_000_000,
            'payment_method' => PaymentMethod::Cash,
            'leasing_partner' => null,
            'sold_at' => now(),
            'days_to_sell' => 10,
            'buyer_quote' => 'Pelayanan Bang Putra transparan dan unit terawat.',
            'voided_at' => null,
            'void_reason' => null,
        ];
    }

    public function voided(string $reason = 'Dibatalkan untuk koreksi transaksi'): static
    {
        return $this->state(fn (array $attributes) => [
            'voided_at' => now(),
            'void_reason' => $reason,
        ]);
    }
}
