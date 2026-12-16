<?php

namespace App\Http\Requests;

use App\Enums\VehicleStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreTestDriveRequest extends FormRequest
{
    /** @var list<string> */
    public const VISIT_TIME_SLOTS = [
        '10:00 WIB',
        '11:30 WIB',
        '14:00 WIB',
        '16:00 WIB',
    ];

    public const MAX_BOOKING_DAYS_AHEAD = 30;

    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $phone = $this->input('phone');

        if (is_string($phone)) {
            $this->merge([
                'phone' => StoreInquiryRequest::normalizeIndonesianPhone($phone),
            ]);
        }
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        $maxDate = now()->addDays(self::MAX_BOOKING_DAYS_AHEAD)->toDateString();

        return [
            'customer_name' => ['required', 'string', 'min:2', 'max:120'],
            'phone' => ['required', 'string', 'regex:'.StoreInquiryRequest::PHONE_REGEX],
            'vehicle_id' => [
                'required',
                'integer',
                Rule::exists('vehicles', 'id')
                    ->whereNull('deleted_at')
                    ->whereNot('status', VehicleStatus::Sold->value),
            ],
            'visit_date' => ['required', 'date', 'after_or_equal:today', "before_or_equal:{$maxDate}"],
            'visit_time' => ['required', 'string', Rule::in(self::VISIT_TIME_SLOTS)],
            'notes' => ['nullable', 'string', 'max:1000'],
            'whatsapp_consent' => ['accepted'],
            'website' => ['nullable', 'string', 'max:200'],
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
            'vehicle_id.required' => 'Unit kendaraan wajib dipilih.',
            'vehicle_id.exists' => 'Unit kendaraan tidak ditemukan atau sudah terjual.',
            'visit_date.required' => 'Tanggal kunjungan wajib diisi.',
            'visit_date.date' => 'Format tanggal kunjungan tidak valid.',
            'visit_date.after_or_equal' => 'Tanggal kunjungan tidak boleh di masa lalu.',
            'visit_date.before_or_equal' => 'Tanggal kunjungan maksimal 30 hari ke depan.',
            'visit_time.required' => 'Jam kunjungan wajib dipilih.',
            'visit_time.in' => 'Pilih slot jam kunjungan operasional yang tersedia.',
            'notes.max' => 'Catatan tambahan maksimal 1000 karakter.',
            'whatsapp_consent.accepted' => 'Anda harus menyetujui untuk dihubungi via WhatsApp.',
        ];
    }
}
