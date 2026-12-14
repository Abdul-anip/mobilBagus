<?php

namespace App\Actions\Inventory;

use App\Enums\PaymentMethod;
use App\Models\AuditLog;
use App\Models\SaleTransaction;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class UpdateTransactionAction
{
    /**
     * Atomically update an active SaleTransaction, recalculate its net margin, and record an audit log.
     *
     * @param  array<string, mixed>  $data
     */
    public function execute(SaleTransaction $transaction, array $data, ?User $actor = null): SaleTransaction
    {
        return DB::transaction(function () use ($transaction, $data, $actor): SaleTransaction {
            /** @var SaleTransaction $locked */
            $locked = SaleTransaction::whereKey($transaction->id)->lockForUpdate()->firstOrFail();

            if ($locked->voided_at !== null) {
                throw ValidationException::withMessages([
                    'transaction' => 'Transaksi yang sudah dibatalkan tidak dapat diedit.',
                ]);
            }

            $before = [
                'buyer_name' => $locked->buyer_name,
                'buyer_phone' => $locked->buyer_phone,
                'deal_price' => (int) $locked->deal_price,
                'net_margin' => $locked->net_margin !== null ? (int) $locked->net_margin : null,
                'payment_method' => $locked->payment_method instanceof PaymentMethod
                    ? $locked->payment_method->value
                    : (string) $locked->payment_method,
                'leasing_partner' => $locked->leasing_partner,
                'buyer_quote' => $locked->buyer_quote,
            ];

            $dealPrice = (int) $data['deal_price'];
            $paymentMethod = PaymentMethod::from((string) $data['payment_method']);
            $leasingPartner = $paymentMethod === PaymentMethod::Kredit && filled($data['leasing_partner'] ?? null)
                ? trim((string) $data['leasing_partner'])
                : null;

            $locked->buyer_name = trim((string) $data['buyer_name']);
            $locked->buyer_phone = filled($data['buyer_phone'] ?? null)
                ? trim((string) $data['buyer_phone'])
                : null;
            $locked->deal_price = $dealPrice;
            $locked->payment_method = $paymentMethod;
            $locked->leasing_partner = $leasingPartner;

            if (array_key_exists('buyer_quote', $data)) {
                $locked->buyer_quote = filled($data['buyer_quote'])
                    ? trim((string) $data['buyer_quote'])
                    : null;
            }

            $locked->net_margin = $locked->purchase_cost !== null
                ? $dealPrice - (int) $locked->purchase_cost - (int) $locked->reconditioning_cost
                : null;
            $locked->save();

            AuditLog::create([
                'user_id' => $actor?->id,
                'action' => 'transaction.updated',
                'auditable_type' => SaleTransaction::class,
                'auditable_id' => $locked->id,
                'before' => $before,
                'after' => [
                    'buyer_name' => $locked->buyer_name,
                    'buyer_phone' => $locked->buyer_phone,
                    'deal_price' => (int) $locked->deal_price,
                    'net_margin' => $locked->net_margin !== null ? (int) $locked->net_margin : null,
                    'payment_method' => $paymentMethod->value,
                    'leasing_partner' => $locked->leasing_partner,
                    'buyer_quote' => $locked->buyer_quote,
                ],
                'meta' => [
                    'vehicle_id' => $locked->vehicle_id,
                    'vehicle_label' => $locked->vehicle_label,
                ],
            ]);

            return $locked->refresh();
        });
    }
}
