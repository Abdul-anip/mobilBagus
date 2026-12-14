<?php

namespace App\Actions\Inventory;

use App\Enums\PaymentMethod;
use App\Enums\VehicleStatus;
use App\Models\SaleTransaction;
use App\Models\ShowroomSetting;
use App\Models\Vehicle;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class MarkVehicleSoldAction
{
    /**
     * Atomically mark a vehicle as SOLD and record its immutable SaleTransaction snapshot.
     *
     * Preserves vehicles.price_cash (original asking price) and acquires a pessimistic
     * row lock so concurrent double-taps fail cleanly with a ValidationException instead
     * of an unhandled PostgreSQL unique constraint violation.
     *
     * @param  array<string, mixed>  $data
     */
    public function execute(Vehicle $vehicle, array $data): SaleTransaction
    {
        return DB::transaction(function () use ($vehicle, $data): SaleTransaction {
            /** @var Vehicle $locked */
            $locked = Vehicle::whereKey($vehicle->id)->lockForUpdate()->firstOrFail();

            if ($locked->status === VehicleStatus::Sold || $locked->activeTransaction()->exists()) {
                throw ValidationException::withMessages([
                    'vehicle' => 'Unit ini sudah berstatus SOLD.',
                ]);
            }

            $soldAt = now();
            $buyerName = trim((string) $data['buyer_name']);
            $buyerPhone = filled($data['buyer_phone'] ?? null)
                ? trim((string) $data['buyer_phone'])
                : null;
            $dealPrice = (int) $data['deal_price'];
            $purchaseCost = $locked->purchase_cost !== null ? (int) $locked->purchase_cost : null;
            $reconditioningCost = (int) $locked->reconditioning_cost;
            $netMargin = $purchaseCost !== null
                ? $dealPrice - $purchaseCost - $reconditioningCost
                : null;
            $daysToSell = $locked->acquired_at !== null
                ? max(1, (int) $locked->acquired_at->diffInDays($soldAt))
                : 1;

            $paymentMethod = PaymentMethod::from((string) $data['payment_method']);
            $leasingPartner = $paymentMethod === PaymentMethod::Kredit && filled($data['leasing_partner'] ?? null)
                ? trim((string) $data['leasing_partner'])
                : null;

            $normalizedName = trim((string) preg_replace('/\s+/', ' ', "{$locked->brand} {$locked->model} {$locked->variant}"));
            $vehicleLabel = "{$normalizedName} ({$locked->year})";

            $brandName = ShowroomSetting::current()->brand_name;
            $buyerQuote = filled($data['buyer_quote'] ?? null)
                ? trim((string) $data['buyer_quote'])
                : "Terima kasih {$buyerName} atas kepercayaannya kepada {$brandName} Padang.";

            // CRITICAL INVARIANT: Never overwrite $locked->price_cash (original asking price).
            $locked->status = VehicleStatus::Sold;
            $locked->sold_at = $soldAt;
            $locked->save();

            return SaleTransaction::create([
                'vehicle_id' => $locked->id,
                'vehicle_label' => $vehicleLabel,
                'brand' => $locked->brand,
                'buyer_name' => $buyerName,
                'buyer_phone' => $buyerPhone,
                'deal_price' => $dealPrice,
                'purchase_cost' => $purchaseCost,
                'reconditioning_cost' => $reconditioningCost,
                'net_margin' => $netMargin,
                'payment_method' => $paymentMethod,
                'leasing_partner' => $leasingPartner,
                'sold_at' => $soldAt,
                'days_to_sell' => $daysToSell,
                'buyer_quote' => $buyerQuote,
                'voided_at' => null,
                'void_reason' => null,
            ]);
        });
    }
}
