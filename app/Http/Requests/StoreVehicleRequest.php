<?php

namespace App\Http\Requests;

use App\Actions\Inventory\SyncVehiclePhotosAction;
use App\Enums\BodyType;
use App\Enums\CreditInsuranceType;
use App\Enums\FuelType;
use App\Enums\TaxStatus;
use App\Enums\TransmissionType;
use App\Enums\VehicleStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class StoreVehicleRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    protected function prepareForValidation(): void
    {
        $merged = [];

        if ($this->has('featured')) {
            $parsed = filter_var($this->input('featured'), FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
            if ($parsed !== null) {
                $merged['featured'] = $parsed;
            }
        }

        if ($this->has('highlights') && is_array($this->input('highlights'))) {
            $merged['highlights'] = array_values(array_filter(
                array_map(
                    static fn (mixed $item): string => is_string($item) ? trim($item) : '',
                    $this->input('highlights'),
                ),
                static fn (string $item): bool => $item !== '',
            ));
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
            'brand' => ['required', 'string', 'max:80'],
            'model' => ['required', 'string', 'max:100'],
            'variant' => ['nullable', 'string', 'max:100'],
            'year' => ['required', 'integer', 'min:1980', 'max:2035'],
            'transmission' => ['required', Rule::in(array_column(TransmissionType::cases(), 'value'))],
            'tax_status' => ['required', Rule::in(array_column(TaxStatus::cases(), 'value'))],
            'status' => [
                'required',
                Rule::in([
                    VehicleStatus::Ready->value,
                    VehicleStatus::ComingSoon->value,
                    VehicleStatus::Booked->value,
                ]),
            ],
            'price_cash' => ['required', 'integer', 'min:1000000', 'max:10000000000'],
            'purchase_cost' => ['nullable', 'integer', 'min:0', 'max:10000000000'],
            'reconditioning_cost' => ['nullable', 'integer', 'min:0', 'max:10000000000'],

            'credit_min_dp' => ['nullable', 'integer', 'min:0', 'max:10000000000'],
            'credit_installment' => ['nullable', 'integer', 'min:0', 'max:10000000000'],
            'credit_tenor' => ['nullable', 'integer', 'min:1', 'max:120'],
            'credit_insurance' => ['nullable', Rule::in(array_column(CreditInsuranceType::cases(), 'value'))],

            'body_type' => ['nullable', Rule::in(array_column(BodyType::cases(), 'value'))],
            'fuel_type' => ['nullable', Rule::in(array_column(FuelType::cases(), 'value'))],
            'mileage_km' => ['nullable', 'integer', 'min:0', 'max:5000000'],
            'color' => ['nullable', 'string', 'max:60'],
            'plate_code' => ['nullable', 'string', 'max:16'],
            'plate_region' => ['nullable', 'string', 'max:80'],
            'tax_expiry' => ['nullable', 'date'],
            'acquired_at' => ['nullable', 'date'],
            'featured' => ['nullable', 'boolean'],
            'description' => ['nullable', 'string', 'max:5000'],
            'highlights' => ['nullable', 'array', 'max:10'],
            'highlights.*' => ['string', 'max:120'],

            'inspection_checklist' => ['nullable', 'array', 'max:10'],
            'inspection_checklist.*.key' => ['required_with:inspection_checklist', 'string', 'max:40'],
            'inspection_checklist.*.label' => ['required_with:inspection_checklist', 'string', 'max:100'],
            'inspection_checklist.*.score' => ['required_with:inspection_checklist', 'integer', 'min:0', 'max:100'],
            'inspection_checklist.*.status' => ['nullable', 'string', 'max:40'],
            'inspection_checklist.*.notes' => ['nullable', 'string', 'max:300'],

            'new_photos' => ['nullable', 'array', 'max:'.SyncVehiclePhotosAction::MAX_PHOTOS],
            'new_photos.*' => ['file', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
            'kept_photo_ids' => ['nullable', 'array', 'max:'.SyncVehiclePhotosAction::MAX_PHOTOS],
            'kept_photo_ids.*' => ['integer'],
            'primary_photo_key' => ['nullable', 'string', 'max:40'],
        ];
    }

    /**
     * @return array<int, callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                $keptIds = $this->input('kept_photo_ids', []);
                $keptCount = is_array($keptIds) ? count($keptIds) : 0;

                $newFiles = $this->file('new_photos', []);
                $newCount = is_array($newFiles) ? count($newFiles) : 0;

                if ($keptCount + $newCount > SyncVehiclePhotosAction::MAX_PHOTOS) {
                    $validator->errors()->add(
                        'new_photos',
                        'Total foto per unit maksimal '.SyncVehiclePhotosAction::MAX_PHOTOS.' foto.',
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
            'brand.required' => 'Merek kendaraan wajib diisi.',
            'model.required' => 'Model/tipe kendaraan wajib diisi.',
            'year.required' => 'Tahun kendaraan wajib diisi.',
            'year.min' => 'Tahun kendaraan minimal 1980.',
            'year.max' => 'Tahun kendaraan maksimal 2035.',
            'status.in' => 'Status unit melalui form hanya boleh READY, COMING SOON, atau BOOKED.',
            'price_cash.required' => 'Harga jual cash wajib diisi.',
            'price_cash.min' => 'Harga jual cash minimal Rp1.000.000.',
            'price_cash.max' => 'Harga jual cash maksimal Rp10.000.000.000.',
            'new_photos.max' => 'Maksimal 6 foto per unit kendaraan.',
            'new_photos.*.image' => 'Setiap file yang diunggah harus berupa gambar valid.',
            'new_photos.*.mimes' => 'Format foto yang didukung hanya JPG, PNG, atau WebP.',
            'new_photos.*.max' => 'Ukuran setiap foto maksimal 5 MB.',
            'kept_photo_ids.max' => 'Maksimal 6 foto per unit kendaraan.',
        ];
    }
}
