<?php

namespace App\Http\Requests;

use App\Models\ShowroomSetting;
use App\Support\IndonesianPhone;
use Closure;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;

class UpdateSettingsRequest extends FormRequest
{
    /**
     * Allowed Google Maps hostnames for public showroom location links.
     *
     * @var list<string>
     */
    public const ALLOWED_MAPS_HOSTS = [
        'maps.app.goo.gl',
        'goo.gl',
        'maps.google.com',
        'maps.google.co.id',
        'google.com',
        'www.google.com',
        'google.co.id',
        'www.google.co.id',
    ];

    public const HANDLE_REGEX = '/^@?[A-Za-z0-9._]{1,30}$/';

    public function authorize(): bool
    {
        $user = $this->user();

        return $user !== null && Gate::forUser($user)->allows('update', ShowroomSetting::class);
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

        $phone = $this->input('whatsapp_number');
        if (is_string($phone)) {
            $cleaned = IndonesianPhone::clean($phone);
            $merged['whatsapp_number'] = IndonesianPhone::normalize($cleaned) ?? $cleaned;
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
            'brand_name' => ['required', 'string', 'max:120'],
            'pic_name' => ['required', 'string', 'max:120'],
            'address' => ['required', 'string', 'max:500'],
            'whatsapp_number' => ['required', 'string', 'regex:'.IndonesianPhone::REGEX],
            'whatsapp_display' => ['required', 'string', 'max:32'],
            'operating_hours' => ['required', 'string', 'max:160'],
            'enable_financial_costs' => ['sometimes', 'boolean'],
            'instagram_handle' => ['required', 'string', 'regex:'.self::HANDLE_REGEX],
            'tiktok_handle' => ['required', 'string', 'regex:'.self::HANDLE_REGEX],
            'maps_url' => [
                'required',
                'string',
                'max:500',
                'url:https',
                static function (string $attribute, mixed $value, Closure $fail): void {
                    if (! is_string($value)) {
                        $fail('Link Google Maps harus berupa URL HTTPS yang valid.');

                        return;
                    }

                    $scheme = strtolower((string) parse_url($value, PHP_URL_SCHEME));
                    $host = strtolower((string) parse_url($value, PHP_URL_HOST));

                    if ($scheme !== 'https' || ! in_array($host, self::ALLOWED_MAPS_HOSTS, true)) {
                        $fail('Link Google Maps harus menggunakan HTTPS dari domain Google Maps yang valid.');
                    }
                },
            ],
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
            'whatsapp_number.regex' => 'Masukkan nomor WhatsApp Indonesia yang valid (cth. 0812xxxx atau 62812xxxx).',
            'whatsapp_display.required' => 'Tampilan nomor WhatsApp wajib diisi.',
            'operating_hours.required' => 'Jam operasional wajib diisi.',
            'instagram_handle.required' => 'Handle Instagram wajib diisi.',
            'instagram_handle.regex' => 'Handle Instagram hanya boleh berisi huruf, angka, titik, atau underscore (maks. 30 karakter).',
            'tiktok_handle.required' => 'Handle TikTok wajib diisi.',
            'tiktok_handle.regex' => 'Handle TikTok hanya boleh berisi huruf, angka, titik, atau underscore (maks. 30 karakter).',
            'maps_url.required' => 'Link Google Maps wajib diisi.',
            'maps_url.url' => 'Link Google Maps harus berupa URL HTTPS yang valid.',
        ];
    }
}
