<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreTestDriveRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $phone = $this->input('phone');

        if (is_string($phone)) {
            $this->merge([
                'phone' => preg_replace('/[\s\-.()]+/', '', trim($phone)) ?? trim($phone),
            ]);
        }
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'customer_name' => ['required', 'string', 'min:2', 'max:120'],
            'phone' => ['required', 'string', 'regex:'.StoreInquiryRequest::PHONE_REGEX],
            'vehicle_id' => ['required', 'integer', Rule::exists('vehicles', 'id')->whereNull('deleted_at')],
            'visit_date' => ['required', 'date', 'after_or_equal:today'],
            'visit_time' => ['required', 'string', 'max:40'],
            'notes' => ['nullable', 'string', 'max:1000'],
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
            'vehicle_id.exists' => 'Unit kendaraan yang dipilih tidak ditemukan.',
            'visit_date.required' => 'Tanggal kunjungan wajib diisi.',
            'visit_date.date' => 'Format tanggal kunjungan tidak valid.',
            'visit_date.after_or_equal' => 'Tanggal kunjungan tidak boleh di masa lalu.',
            'visit_time.required' => 'Jam kunjungan wajib dipilih.',
            'visit_time.max' => 'Jam kunjungan maksimal 40 karakter.',
            'notes.max' => 'Catatan tambahan maksimal 1000 karakter.',
        ];
    }
}
