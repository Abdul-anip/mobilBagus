<?php

namespace App\Http\Requests;

use App\Enums\LeadSource;
use App\Enums\VehicleStatus;
use App\Support\IndonesianPhone;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreLeadRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->canManageLeads() === true;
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

        $phone = $this->input('phone');
        if (is_string($phone)) {
            $cleaned = IndonesianPhone::clean($phone);
            $merged['phone'] = IndonesianPhone::normalize($cleaned) ?? $cleaned;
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
            'phone' => ['required', 'string', 'regex:'.IndonesianPhone::REGEX],
            'vehicle_id' => [
                'nullable',
                'integer',
                Rule::exists('vehicles', 'id')
                    ->whereNull('deleted_at')
                    ->where(static fn ($query) => $query->where('status', '!=', VehicleStatus::Sold->value)),
            ],
            'source' => ['required', Rule::in($sources)],
            'offer_price' => ['nullable', 'integer', 'min:0', 'max:10000000000'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'confirm_duplicate' => ['nullable', 'boolean'],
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
            'phone.regex' => 'Masukkan nomor WhatsApp Indonesia yang valid (cth. 0812xxxx, +62812xxxx, atau 812xxxx).',
            'vehicle_id.exists' => 'Unit kendaraan tidak ditemukan atau sudah berstatus SOLD.',
            'source.required' => 'Sumber lead wajib dipilih.',
            'source.in' => 'Sumber lead tidak valid.',
            'offer_price.integer' => 'Harga penawaran harus berupa angka bulat.',
            'offer_price.min' => 'Harga penawaran tidak boleh negatif.',
            'offer_price.max' => 'Harga penawaran maksimal Rp10.000.000.000.',
            'notes.max' => 'Catatan maksimal 1000 karakter.',
        ];
    }
}
