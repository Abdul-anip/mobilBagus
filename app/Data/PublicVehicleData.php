<?php

namespace App\Data;

use App\Enums\VehicleStatus;
use App\Models\Vehicle;
use App\Models\VehiclePhoto;
use Illuminate\Support\Facades\Storage;

class PublicVehicleData
{
    /**
     * Map a Vehicle model to a strictly sanitized public array.
     *
     * Never exposes purchase cost, reconditioning cost, net margin,
     * click count, deal price, or buyer phone number.
     *
     * @return array<string, mixed>
     */
    public static function fromModel(Vehicle $vehicle): array
    {
        $isSold = $vehicle->status === VehicleStatus::Sold;

        $photos = $vehicle->photos
            ->map(static function (VehiclePhoto $photo): string {
                if (str_starts_with($photo->path, '/') || str_starts_with($photo->path, 'http')) {
                    return $photo->path;
                }

                return Storage::disk('public')->url($photo->path);
            })
            ->values()
            ->all();

        if ($photos === []) {
            $photos = ['/cars/IMG_8462.PNG'];
        }

        return [
            'id' => (string) $vehicle->id,
            'slug' => $vehicle->slug,
            'code' => $vehicle->code,
            'brand' => $vehicle->brand,
            'model' => $vehicle->model,
            'variant' => $vehicle->variant ?? '',
            'year' => (int) $vehicle->year,
            'transmission' => $vehicle->transmission?->value ?? (string) $vehicle->transmission,
            'fuelType' => $vehicle->fuel_type?->value ?? (string) $vehicle->fuel_type,
            'mileageKm' => (int) $vehicle->mileage_km,
            'color' => $vehicle->color ?? '-',
            'bodyType' => $vehicle->body_type?->value ?? (string) $vehicle->body_type,
            'plateCode' => $vehicle->plate_code,
            'plateRegion' => $vehicle->plate_region,
            'taxExpiry' => $vehicle->tax_expiry?->format('Y-m-d'),
            'taxStatus' => $vehicle->tax_status?->value ?? (string) $vehicle->tax_status,
            'status' => $vehicle->status?->value ?? (string) $vehicle->status,
            'daysInShowroom' => $vehicle->daysInShowroom(),
            'inspectionScore' => (int) $vehicle->inspection_score,
            'inspectionChecklist' => array_values($vehicle->inspection_checklist ?? []),
            'highlights' => array_values($vehicle->highlights ?? []),
            'description' => $vehicle->description ?? '',
            'photos' => $photos,
            'featured' => (bool) $vehicle->featured,
            'createdAt' => $vehicle->created_at?->toIso8601String() ?? '',
            'priceCash' => $isSold ? null : (int) $vehicle->price_cash,
            'creditMinDp' => $isSold ? null : $vehicle->credit_min_dp,
            'creditInstallment' => $isSold ? null : $vehicle->credit_installment,
            'creditTenor' => $isSold ? null : $vehicle->credit_tenor,
            'creditInsurance' => $isSold ? null : $vehicle->credit_insurance?->value,
            'soldAt' => $isSold ? $vehicle->sold_at?->toIso8601String() : null,
            'buyerName' => $isSold ? $vehicle->activeTransaction?->buyer_name : null,
            'buyerQuote' => $isSold ? $vehicle->activeTransaction?->buyer_quote : null,
        ];
    }
}
