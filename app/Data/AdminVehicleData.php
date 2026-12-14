<?php

namespace App\Data;

use App\Models\SaleTransaction;
use App\Models\User;
use App\Models\Vehicle;
use App\Models\VehiclePhoto;
use Illuminate\Support\Facades\Storage;

class AdminVehicleData
{
    /**
     * Map a Vehicle model to a full admin array with role-based financial gating.
     *
     * Financial cost fields (purchaseCost, reconditioningCost, and activeTransaction
     * purchaseCost/reconditioningCost/netMargin) are populated ONLY when
     * $viewer->canViewFinancialCosts() is true.
     *
     * @return array<string, mixed>
     */
    public static function fromModel(Vehicle $vehicle, User $viewer): array
    {
        $canViewFinancials = $viewer->canViewFinancialCosts();
        $canViewSalesSummary = $viewer->canViewSalesSummary();
        $orderedPhotos = $vehicle->photos->sortBy([
            ['sort_order', 'asc'],
            ['id', 'asc'],
        ])->values();

        $photoItems = $orderedPhotos
            ->map(static fn (VehiclePhoto $photo): array => [
                'id' => (int) $photo->id,
                'url' => self::resolvePhotoUrl($photo->path),
                'sortOrder' => (int) $photo->sort_order,
            ])
            ->values()
            ->all();

        $photos = array_map(
            static fn (array $item): string => $item['url'],
            $photoItems,
        );

        $activeTransaction = $vehicle->activeTransaction;

        return [
            'id' => (string) $vehicle->id,
            'slug' => $vehicle->slug,
            'code' => $vehicle->code,
            'brand' => $vehicle->brand,
            'model' => $vehicle->model,
            'variant' => $vehicle->variant ?? '',
            'year' => (int) $vehicle->year,
            'priceCash' => (int) $vehicle->price_cash,
            'purchaseCost' => $canViewFinancials && $vehicle->purchase_cost !== null
                ? (int) $vehicle->purchase_cost
                : null,
            'reconditioningCost' => $canViewFinancials ? (int) $vehicle->reconditioning_cost : null,
            'creditMinDp' => $vehicle->credit_min_dp,
            'creditInstallment' => $vehicle->credit_installment,
            'creditTenor' => $vehicle->credit_tenor,
            'creditInsurance' => $vehicle->credit_insurance?->value,
            'clickCount' => (int) $vehicle->click_count,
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
            'acquiredAt' => $vehicle->acquired_at?->format('Y-m-d')
                ?? $vehicle->created_at?->format('Y-m-d')
                ?? now()->format('Y-m-d'),
            'daysInShowroom' => $vehicle->daysInShowroom(),
            'inspectionScore' => (int) $vehicle->inspection_score,
            'inspectionChecklist' => array_values($vehicle->inspection_checklist ?? []),
            'highlights' => array_values($vehicle->highlights ?? []),
            'description' => $vehicle->description ?? '',
            'photos' => $photos,
            'photoItems' => $photoItems,
            'featured' => (bool) $vehicle->featured,
            'createdAt' => $vehicle->created_at?->toIso8601String() ?? '',
            'soldAt' => $vehicle->sold_at?->toIso8601String(),
            'buyerName' => $activeTransaction?->buyer_name,
            'buyerQuote' => $activeTransaction?->buyer_quote,
            'soldPaymentMethod' => $activeTransaction?->payment_method?->value,
            'leasingPartner' => $activeTransaction?->leasing_partner,
            'activeTransaction' => $activeTransaction
                ? self::mapTransaction($activeTransaction, $canViewFinancials, $canViewSalesSummary)
                : null,
            'leadsCount' => (int) ($vehicle->leads_count ?? ($vehicle->relationLoaded('leads') ? $vehicle->leads->count() : 0)),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private static function mapTransaction(SaleTransaction $transaction, bool $canViewFinancials, bool $canViewSalesSummary): array
    {
        return [
            'id' => (string) $transaction->id,
            'vehicleId' => (string) $transaction->vehicle_id,
            'vehicleLabel' => $transaction->vehicle_label,
            'brand' => $transaction->brand,
            'buyerName' => $transaction->buyer_name,
            'buyerPhone' => $canViewSalesSummary ? $transaction->buyer_phone : null,
            'dealPrice' => $canViewSalesSummary ? (int) $transaction->deal_price : null,
            'purchaseCost' => $canViewFinancials && $transaction->purchase_cost !== null
                ? (int) $transaction->purchase_cost
                : null,
            'reconditioningCost' => $canViewFinancials ? (int) $transaction->reconditioning_cost : null,
            'netMargin' => $canViewFinancials && $transaction->net_margin !== null
                ? (int) $transaction->net_margin
                : null,
            'paymentMethod' => $transaction->payment_method?->value ?? (string) $transaction->payment_method,
            'leasingPartner' => $transaction->leasing_partner,
            'soldAt' => $transaction->sold_at?->timezone((string) config('app.timezone'))->toIso8601String() ?? '',
            'daysToSell' => (int) $transaction->days_to_sell,
            'buyerQuote' => $transaction->buyer_quote,
        ];
    }

    public static function resolvePhotoUrl(string $path): string
    {
        if (str_starts_with($path, '/') || str_starts_with($path, 'http://') || str_starts_with($path, 'https://')) {
            return $path;
        }

        if (config('filesystems.disks.public.driver') === 'local') {
            return '/storage/'.ltrim($path, '/');
        }

        return Storage::disk('public')->url($path);
    }
}
