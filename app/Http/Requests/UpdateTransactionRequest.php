<?php

namespace App\Http\Requests;

use App\Models\SaleTransaction;

class UpdateTransactionRequest extends MarkVehicleSoldRequest
{
    public function authorize(): bool
    {
        $transaction = $this->route('transaction');

        return $transaction instanceof SaleTransaction
            && ($this->user()?->canManageTransactions() ?? false);
    }
}
