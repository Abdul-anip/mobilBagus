<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\Cache;

class VehicleTemplate extends Model
{
    public const CACHE_KEY = 'vehicle_templates:v1';

    /**
     * @var list<string>
     */
    protected $fillable = [
        'brand',
        'model',
        'variant',
        'transmission',
        'body_type',
        'fuel_type',
        'is_system',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'is_system' => 'boolean',
        ];
    }

    /**
     * @return list<array{
     *     id: int,
     *     brand: string,
     *     model: string,
     *     variant: string,
     *     transmission: string|null,
     *     bodyType: string|null,
     *     fuelType: string|null,
     * }>
     */
    public static function cachedList(): array
    {
        return Cache::remember(self::CACHE_KEY, 3600, static function (): array {
            return self::query()
                ->orderBy('brand')
                ->orderBy('model')
                ->orderBy('variant')
                ->get(['id', 'brand', 'model', 'variant', 'transmission', 'body_type', 'fuel_type'])
                ->map(static fn (self $item): array => [
                    'id' => (int) $item->id,
                    'brand' => $item->brand,
                    'model' => $item->model,
                    'variant' => $item->variant,
                    'transmission' => $item->transmission,
                    'bodyType' => $item->body_type,
                    'fuelType' => $item->fuel_type,
                ])
                ->values()
                ->all();
        });
    }

    public static function clearCache(): void
    {
        Cache::forget(self::CACHE_KEY);
    }

    public static function recordFromVehicle(Vehicle $vehicle): void
    {
        $brand = trim((string) $vehicle->brand);
        $model = trim((string) $vehicle->model);
        $variant = trim((string) ($vehicle->variant ?? ''));

        if ($brand === '' || $model === '') {
            return;
        }

        $exists = self::query()
            ->whereRaw('LOWER(brand) = ?', [mb_strtolower($brand)])
            ->whereRaw('LOWER(model) = ?', [mb_strtolower($model)])
            ->whereRaw('LOWER(variant) = ?', [mb_strtolower($variant)])
            ->exists();

        if ($exists) {
            return;
        }

        try {
            self::query()->create([
                'brand' => $brand,
                'model' => $model,
                'variant' => $variant,
                'transmission' => $vehicle->transmission?->value,
                'body_type' => $vehicle->body_type?->value,
                'fuel_type' => $vehicle->fuel_type?->value,
                'is_system' => false,
            ]);
            self::clearCache();
        } catch (UniqueConstraintViolationException) {
            // Concurrent insert for the same normalized tuple; safe to ignore.
        }
    }
}
