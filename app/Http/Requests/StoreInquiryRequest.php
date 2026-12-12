<?php

namespace App\Http\Requests;

use App\Enums\LeadSource;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreInquiryRequest extends FormRequest
{
    public const PHONE_REGEX = '/^(?:\+?62|0)8[1-9][0-9]{6,11}$/';

    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $merged = [];

        $phone = $this->input('phone');
        if (is_string($phone)) {
            $merged['phone'] = preg_replace('/[\s\-.()]+/', '', trim($phone)) ?? trim($phone);
        }

        $source = $this->input('source');
        if ($source === null || $source === '') {
            $merged['source'] = LeadSource::WebsiteWa->value;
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
        return [
            'customer_name' => ['required', 'string', 'min:2', 'max:120'],
            'phone' => ['required', 'string', 'regex:'.self::PHONE_REGEX],
            'vehicle_id' => ['nullable', 'integer', Rule::exists('vehicles', 'id')->whereNull('deleted_at')],
            'source' => ['nullable', Rule::in([LeadSource::WebsiteWa->value, LeadSource::FormNego->value])],
            'offer_price' => [
                'required_if:source,'.LeadSource::FormNego->value,
                'nullable',
                'integer',
                'min:10000000',
                'max:10000000000',
            ],
            'notes' => [
                'required_if:source,'.LeadSource::WebsiteWa->value,
                'nullable',
                'string',
                'max:1000',
            ],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'customer_name.required' => 'Nama lengkap wajib diisi.',
            'customer_name.min' => 'Nama lengkap minimal 2 karakter.',
            'customer_name.max' => 'Nama lengkap maksimal 120 karakter.',
            'phone.required' => 'Nomor WhatsApp wajib diisi.',
            'phone.regex' => 'Masukkan nomor WhatsApp Indonesia yang valid (cth. 0812xxxx).',
            'vehicle_id.exists' => 'Unit kendaraan yang dipilih tidak ditemukan.',
            'source.in' => 'Sumber inquiry tidak valid.',
            'offer_price.required_if' => 'Harga penawaran wajib diisi.',
            'offer_price.integer' => 'Harga penawaran harus berupa angka bulat.',
            'offer_price.min' => 'Harga penawaran minimal Rp10.000.000.',
            'offer_price.max' => 'Harga penawaran maksimal Rp10.000.000.000.',
            'notes.required_if' => 'Pesan untuk admin wajib diisi.',
            'notes.max' => 'Pesan maksimal 1000 karakter.',
        ];
    }
}
