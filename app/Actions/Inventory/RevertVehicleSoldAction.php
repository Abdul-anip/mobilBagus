<?php

namespace App\Actions\Inventory;

use App\Enums\VehicleStatus;
use App\Models\SaleTransaction;
use App\Models\Vehicle;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class RevertVehicleSoldAction
{
    /**
     * Atomically void the active SaleTransaction with an audit reason and return the vehicle to READY.
     */
    public function execute(Vehicle $vehicle, string $reason): SaleTransaction
    {
        return DB::transaction(function () use ($vehicle, $reason): SaleTransaction {
            /** @var Vehicle $locked */
            $locked = Vehicle::whereKey($vehicle->id)->lockForUpdate()->firstOrFail();

            if ($locked->status !== VehicleStatus::Sold) {
                throw ValidationException::withMessages([
                    'vehicle' => 'Unit ini tidak berstatus SOLD.',
                ]);
            }

            /** @var SaleTransaction|null $tx */
            $tx = SaleTransaction::where('vehicle_id', $locked->id)
                ->active()
                ->lockForUpdate()
                ->first();

            if ($tx === null) {
                throw ValidationException::withMessages([
                    'transaction' => 'Transaksi aktif untuk unit ini tidak ditemukan.',
                ]);
            }

            $tx->voided_at = now();
            $tx->void_reason = trim($reason);
            $tx->save();

            $locked->status = VehicleStatus::Ready;
            $locked->sold_at = null;
            $locked->save();

            return $tx->refresh();
        });
    }
}
