<?php

namespace App\Data;

use App\Enums\VehicleStatus;
use App\Models\Vehicle;
use App\Models\VehiclePhoto;

class PublicVehicleData
{
    /** @var list<string> */
    private const HONORIFICS = ['bapak', 'ibu', 'pak', 'bu', 'h.', 'hj.', 'dr.'];

    /**
     * Map a Vehicle model to a strictly sanitized public array.
     *
     * Never exposes purchase cost, reconditioning cost, net margin,
     * click count, deal price, buyer phone, full buyer name, internal code,
     * daysInShowroom, or createdAt.
     *
     * @return array<string, mixed>
     */
    public static function fromModel(Vehicle $vehicle): array
    {
        $isSold = $vehicle->status === VehicleStatus::Sold;

        $photos = $vehicle->photos
            ->map(static fn (VehiclePhoto $photo): string => AdminVehicleData::resolvePhotoUrl($photo->path))
            ->values()
            ->all();

        $rawQuote = $isSold ? trim((string) ($vehicle->activeTransaction?->buyer_quote ?? '')) : '';

        return [
            'id' => (string) $vehicle->id,
            'slug' => $vehicle->slug,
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
            'inspectionScore' => (int) $vehicle->inspection_score,
            'inspectionChecklist' => array_values($vehicle->inspection_checklist ?? []),
            'highlights' => array_values($vehicle->highlights ?? []),
            'description' => $vehicle->description ?? '',
            'photos' => $photos,
            'featured' => (bool) $vehicle->featured,
            'priceCash' => $isSold ? null : (int) $vehicle->price_cash,
            'creditMinDp' => $isSold ? null : $vehicle->credit_min_dp,
            'creditInstallment' => $isSold ? null : $vehicle->credit_installment,
            'creditTenor' => $isSold ? null : $vehicle->credit_tenor,
            'creditInsurance' => $isSold ? null : $vehicle->credit_insurance?->value,
            'soldAt' => $isSold ? $vehicle->sold_at?->toIso8601String() : null,
            'buyerName' => $isSold ? self::maskBuyerName($vehicle->activeTransaction?->buyer_name) : null,
            'buyerQuote' => $rawQuote !== '' ? $rawQuote : null,
        ];
    }

    /**
     * Mask full buyer name for public display (e.g. "Bapak Zulfikar" -> "Bapak Z.", "Rizky Maulana" -> "Rizky M.").
     */
    public static function maskBuyerName(?string $name): ?string
    {
        $cleaned = trim((string) preg_replace('/\s+/', ' ', (string) $name));
        if ($cleaned === '') {
            return null;
        }

        $parts = explode(' ', $cleaned);
        $first = $parts[0];

        if (count($parts) === 1) {
            return mb_strtoupper(mb_substr($first, 0, 1)).'.';
        }

        $secondInitial = mb_strtoupper(mb_substr($parts[1], 0, 1)).'.';

        if (in_array(mb_strtolower($first), self::HONORIFICS, true)) {
            return "{$first} {$secondInitial}";
        }

        return "{$first} {$secondInitial}";
    }
}
