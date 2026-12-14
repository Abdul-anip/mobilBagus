<?php

namespace App\Http\Requests;

use App\Models\SaleTransaction;

class UpdateTransactionRequest extends MarkVehicleSoldRequest
{
    public function authorize(): bool
    {
        $transaction = $this->route('transaction');
        $vehicle = $transaction instanceof SaleTransaction ? $transaction->vehicle : null;

        return $vehicle !== null
            && ($this->user()?->can('markSold', $vehicle) ?? false);
    }
}
