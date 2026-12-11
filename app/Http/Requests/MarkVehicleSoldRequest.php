<?php

namespace App\Http\Requests;

use App\Enums\PaymentMethod;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class MarkVehicleSoldRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'buyer_name' => ['required', 'string', 'min:2', 'max:120'],
            'buyer_phone' => ['nullable', 'string', 'max:30'],
            'deal_price' => ['required', 'integer', 'min:1000000', 'max:10000000000'],
            'payment_method' => ['required', Rule::in(array_column(PaymentMethod::cases(), 'value'))],
            'leasing_partner' => ['nullable', 'string', 'max:100'],
            'buyer_quote' => ['nullable', 'string', 'max:1000'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'buyer_name.required' => 'Nama pembeli wajib diisi.',
            'buyer_name.min' => 'Nama pembeli minimal 2 karakter.',
            'buyer_name.max' => 'Nama pembeli maksimal 120 karakter.',
            'buyer_phone.max' => 'Nomor telepon pembeli maksimal 30 karakter.',
            'deal_price.required' => 'Harga deal final wajib diisi.',
            'deal_price.integer' => 'Harga deal final harus berupa angka bulat.',
            'deal_price.min' => 'Harga deal final minimal Rp1.000.000.',
            'deal_price.max' => 'Harga deal final maksimal Rp10.000.000.000.',
            'payment_method.required' => 'Metode pembayaran wajib dipilih.',
            'payment_method.in' => 'Metode pembayaran harus Cash, Kredit, atau Tukar Tambah.',
            'leasing_partner.max' => 'Nama partner leasing maksimal 100 karakter.',
            'buyer_quote.max' => 'Kutipan testimoni pembeli maksimal 1.000 karakter.',
        ];
    }
}
