<?php

namespace App\Http\Requests;

use App\Enums\LeadSource;
use App\Enums\VehicleStatus;
use App\Models\Vehicle;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class StoreInquiryRequest extends FormRequest
{
    public const PHONE_REGEX = '/^(?:\+?62|0)8[1-9][0-9]{6,11}$/';

    public static function normalizeIndonesianPhone(string $raw): string
    {
        $cleaned = preg_replace('/[\s\-.()]+/', '', trim($raw)) ?? trim($raw);

        if (preg_match(self::PHONE_REGEX, $cleaned) === 1) {
            if (str_starts_with($cleaned, '+62')) {
                return '62'.substr($cleaned, 3);
            }
            if (str_starts_with($cleaned, '0')) {
                return '62'.substr($cleaned, 1);
            }
        }

        return $cleaned;
    }

    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $merged = [];

        $phone = $this->input('phone');
        if (is_string($phone)) {
            $merged['phone'] = self::normalizeIndonesianPhone($phone);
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
            'vehicle_id' => [
                'required_if:source,'.LeadSource::FormNego->value,
                'nullable',
                'integer',
                Rule::exists('vehicles', 'id')
                    ->whereNull('deleted_at')
                    ->whereNot('status', VehicleStatus::Sold->value),
            ],
            'source' => ['nullable', Rule::in([LeadSource::WebsiteWa->value, LeadSource::FormNego->value])],
            'offer_price' => [
                'required_if:source,'.LeadSource::FormNego->value,
                'nullable',
                'integer',
                'min:500000',
                'max:10000000000',
            ],
            'notes' => [
                'required_if:source,'.LeadSource::WebsiteWa->value,
                'nullable',
                'string',
                'max:1000',
            ],
            'whatsapp_consent' => ['accepted'],
            'website' => ['nullable', 'string', 'max:200'],
        ];
    }

    /**
     * @return array<int, callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->isNotEmpty()) {
                    return;
                }

                if ($this->input('source') !== LeadSource::FormNego->value) {
                    return;
                }

                $vehicleId = $this->input('vehicle_id');
                $offerPrice = $this->input('offer_price');

                if (! is_numeric($vehicleId) || ! is_numeric($offerPrice)) {
                    return;
                }

                $vehicle = Vehicle::query()->find((int) $vehicleId);
                if ($vehicle === null || $vehicle->price_cash <= 0) {
                    return;
                }

                $minOffer = (int) ceil($vehicle->price_cash * 0.5);
                if ((int) $offerPrice < $minOffer) {
                    $formattedMin = 'Rp'.number_format($minOffer, 0, ',', '.');
                    $validator->errors()->add(
                        'offer_price',
                        "Harga penawaran minimal 50% dari harga cash unit ({$formattedMin}).",
                    );
                }
            },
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
            'vehicle_id.required_if' => 'Unit kendaraan wajib dipilih untuk penawaran harga.',
            'vehicle_id.exists' => 'Unit kendaraan tidak ditemukan atau sudah terjual.',
            'source.in' => 'Sumber inquiry tidak valid.',
            'offer_price.required_if' => 'Harga penawaran wajib diisi.',
            'offer_price.integer' => 'Harga penawaran harus berupa angka bulat.',
            'offer_price.min' => 'Harga penawaran minimal Rp500.000.',
            'offer_price.max' => 'Harga penawaran maksimal Rp10.000.000.000.',
            'notes.required_if' => 'Pesan untuk admin wajib diisi.',
            'notes.max' => 'Pesan maksimal 1000 karakter.',
            'whatsapp_consent.accepted' => 'Anda harus menyetujui untuk dihubungi via WhatsApp.',
        ];
    }
}
