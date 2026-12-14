<?php

namespace App\Actions\Inventory;

use App\Enums\VehicleStatus;
use App\Models\AuditLog;
use App\Models\SaleTransaction;
use App\Models\User;
use App\Models\Vehicle;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class RevertVehicleSoldAction
{
    /**
     * Atomically void the active SaleTransaction with an audit reason and return the vehicle to READY.
     */
    public function execute(Vehicle $vehicle, string $reason, ?User $actor = null): SaleTransaction
    {
        return DB::transaction(function () use ($vehicle, $reason, $actor): SaleTransaction {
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

            $voidedAt = now();
            $trimmedReason = trim($reason);

            $tx->voided_at = $voidedAt;
            $tx->void_reason = $trimmedReason;
            $tx->save();

            $locked->status = VehicleStatus::Ready;
            $locked->sold_at = null;
            $locked->save();

            AuditLog::create([
                'user_id' => $actor?->id,
                'action' => 'transaction.voided',
                'auditable_type' => SaleTransaction::class,
                'auditable_id' => $tx->id,
                'before' => [
                    'status' => VehicleStatus::Sold->value,
                    'voided_at' => null,
                    'deal_price' => (int) $tx->deal_price,
                ],
                'after' => [
                    'status' => VehicleStatus::Ready->value,
                    'voided_at' => $voidedAt->toIso8601String(),
                    'void_reason' => $trimmedReason,
                ],
                'meta' => [
                    'vehicle_id' => $locked->id,
                    'vehicle_label' => $tx->vehicle_label,
                    'buyer_name' => $tx->buyer_name,
                ],
            ]);

            return $tx->refresh();
        });
    }
}
