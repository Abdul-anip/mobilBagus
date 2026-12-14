<?php

namespace App\Actions\Inventory;

use App\Enums\PaymentMethod;
use App\Models\SaleTransaction;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class UpdateTransactionAction
{
    /**
     * Atomically update an active SaleTransaction and recalculate its net margin.
     *
     * @param  array<string, mixed>  $data
     */
    public function execute(SaleTransaction $transaction, array $data): SaleTransaction
    {
        return DB::transaction(function () use ($transaction, $data): SaleTransaction {
            /** @var SaleTransaction $locked */
            $locked = SaleTransaction::whereKey($transaction->id)->lockForUpdate()->firstOrFail();

            if ($locked->voided_at !== null) {
                throw ValidationException::withMessages([
                    'transaction' => 'Transaksi yang sudah dibatalkan tidak dapat diedit.',
                ]);
            }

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

            return $locked->refresh();
        });
    }
}
