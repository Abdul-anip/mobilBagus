<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateSettingsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    protected function prepareForValidation(): void
    {
        $stringFields = [
            'brand_name',
            'pic_name',
            'address',
            'whatsapp_display',
            'operating_hours',
            'instagram_handle',
            'tiktok_handle',
            'maps_url',
        ];

        $merged = [];

        foreach ($stringFields as $field) {
            if (is_string($this->input($field))) {
                $merged[$field] = trim($this->input($field));
            }
        }

        if (is_string($this->input('whatsapp_number'))) {
            $merged['whatsapp_number'] = preg_replace('/\D+/', '', $this->input('whatsapp_number')) ?? '';
        }

        if ($merged !== []) {
            $this->merge($merged);
        }
    }

    /**
     * @return array<string, array<int, string>>
     */
    public function rules(): array
    {
        return [
            'brand_name' => ['required', 'string', 'max:120'],
            'pic_name' => ['required', 'string', 'max:120'],
            'address' => ['required', 'string', 'max:500'],
            'whatsapp_number' => ['required', 'string', 'regex:/^[0-9]{8,20}$/'],
            'whatsapp_display' => ['required', 'string', 'max:40'],
            'operating_hours' => ['required', 'string', 'max:160'],
            'instagram_handle' => ['required', 'string', 'max:100'],
            'tiktok_handle' => ['required', 'string', 'max:100'],
            'maps_url' => ['required', 'url', 'max:500'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'brand_name.required' => 'Nama brand wajib diisi.',
            'pic_name.required' => 'Nama PIC utama wajib diisi.',
            'address.required' => 'Alamat showroom wajib diisi.',
            'whatsapp_number.required' => 'Nomor WhatsApp sistem wajib diisi.',
            'whatsapp_number.regex' => 'Nomor WhatsApp sistem harus berupa 8–20 digit angka (format 62…).',
            'whatsapp_display.required' => 'Tampilan nomor WhatsApp wajib diisi.',
            'operating_hours.required' => 'Jam operasional wajib diisi.',
            'instagram_handle.required' => 'Handle Instagram wajib diisi.',
            'tiktok_handle.required' => 'Handle TikTok wajib diisi.',
            'maps_url.required' => 'Link Google Maps wajib diisi.',
            'maps_url.url' => 'Link Google Maps harus berupa URL yang valid.',
        ];
    }
}
