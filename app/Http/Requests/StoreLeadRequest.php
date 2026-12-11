<?php

namespace App\Http\Requests;

use App\Enums\LeadSource;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreLeadRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    protected function prepareForValidation(): void
    {
        $merged = [];

        if ($this->input('vehicle_id') === '') {
            $merged['vehicle_id'] = null;
        }

        if ($this->input('offer_price') === '') {
            $merged['offer_price'] = null;
        }

        if (is_string($this->input('customer_name'))) {
            $merged['customer_name'] = trim($this->input('customer_name'));
        }

        if (is_string($this->input('phone'))) {
            $merged['phone'] = trim($this->input('phone'));
        }

        if ($merged !== []) {
            $this->merge($merged);
        }
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        $sources = array_map(static fn (LeadSource $source): string => $source->value, LeadSource::cases());

        return [
            'customer_name' => ['required', 'string', 'min:2', 'max:120'],
            'phone' => ['required', 'string', 'max:30'],
            'vehicle_id' => ['nullable', 'integer', Rule::exists('vehicles', 'id')->whereNull('deleted_at')],
            'source' => ['required', Rule::in($sources)],
            'offer_price' => ['nullable', 'integer', 'min:0'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'customer_name.required' => 'Nama pelanggan wajib diisi.',
            'customer_name.min' => 'Nama pelanggan minimal 2 karakter.',
            'customer_name.max' => 'Nama pelanggan maksimal 120 karakter.',
            'phone.required' => 'Nomor WhatsApp wajib diisi.',
            'phone.max' => 'Nomor WhatsApp maksimal 30 karakter.',
            'vehicle_id.exists' => 'Unit kendaraan yang dipilih tidak ditemukan.',
            'source.required' => 'Sumber lead wajib dipilih.',
            'source.in' => 'Sumber lead tidak valid.',
            'offer_price.integer' => 'Harga penawaran harus berupa angka bulat.',
            'offer_price.min' => 'Harga penawaran tidak boleh negatif.',
            'notes.max' => 'Catatan maksimal 1000 karakter.',
        ];
    }
}
