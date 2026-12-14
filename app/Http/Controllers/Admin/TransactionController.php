<?php

namespace App\Http\Controllers\Admin;

use App\Actions\Inventory\UpdateTransactionAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\UpdateTransactionRequest;
use App\Models\SaleTransaction;
use Illuminate\Http\RedirectResponse;

class TransactionController extends Controller
{
    public function update(
        UpdateTransactionRequest $request,
        SaleTransaction $transaction,
        UpdateTransactionAction $updateTransaction,
    ): RedirectResponse {
        $updated = $updateTransaction->execute($transaction, $request->validated(), $request->user());

        return back()->with('success', "Transaksi {$updated->vehicle_label} berhasil diperbarui.");
    }
}
