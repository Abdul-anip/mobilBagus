<?php

namespace Database\Factories;

use App\Enums\LeadSource;
use App\Enums\LeadStage;
use App\Models\Lead;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Lead>
 */
class LeadFactory extends Factory
{
    protected $model = Lead::class;

    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'customer_name' => fake()->name(),
            'phone' => '0812'.fake()->numerify('########'),
            'vehicle_id' => null,
            'vehicle_label' => 'Toyota Rush 1.5 G AT (2021)',
            'source' => LeadSource::WebsiteWa,
            'stage' => LeadStage::New,
            'offer_price' => null,
            'notes' => fake()->sentence(),
        ];
    }
}
