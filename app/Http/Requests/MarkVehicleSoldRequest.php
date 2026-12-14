<?php

namespace App\Http\Requests;

use App\Enums\PaymentMethod;
use App\Models\Vehicle;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class MarkVehicleSoldRequest extends FormRequest
{
    public function authorize(): bool
    {
        $vehicle = $this->route('vehicle');

        return $vehicle instanceof Vehicle
            && ($this->user()?->can('markSold', $vehicle) ?? false);
    }

    protected function prepareForValidation(): void
    {
        $phone = $this->input('buyer_phone');

        if (! is_string($phone)) {
            return;
        }

        $cleaned = preg_replace('/[\s\-.()]+/', '', trim($phone)) ?? trim($phone);

        if (preg_match(StoreInquiryRequest::PHONE_REGEX, $cleaned) === 1) {
            if (str_starts_with($cleaned, '+62')) {
                $cleaned = '62'.substr($cleaned, 3);
            } elseif (str_starts_with($cleaned, '0')) {
                $cleaned = '62'.substr($cleaned, 1);
            }
        }

        $this->merge(['buyer_phone' => $cleaned]);
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'buyer_name' => ['required', 'string', 'min:2', 'max:120'],
            'buyer_phone' => ['required', 'string', 'regex:'.StoreInquiryRequest::PHONE_REGEX],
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
            'buyer_phone.required' => 'Nomor WhatsApp pembeli wajib diisi.',
            'buyer_phone.regex' => 'Masukkan nomor WhatsApp Indonesia yang valid (cth. 0812xxxx atau +62812xxxx).',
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
