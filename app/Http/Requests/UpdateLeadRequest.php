<?php

namespace App\Http\Requests;

use App\Enums\LeadSource;
use App\Enums\LeadStage;
use App\Enums\VehicleStatus;
use App\Models\Lead;
use App\Support\IndonesianPhone;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class UpdateLeadRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->canManageLeads() === true;
    }

    protected function prepareForValidation(): void
    {
        $merged = [];

        if ($this->has('vehicle_id') && $this->input('vehicle_id') === '') {
            $merged['vehicle_id'] = null;
        }

        if ($this->has('offer_price') && $this->input('offer_price') === '') {
            $merged['offer_price'] = null;
        }

        if ($this->has('customer_name') && is_string($this->input('customer_name'))) {
            $merged['customer_name'] = trim($this->input('customer_name'));
        }

        if ($this->has('phone') && is_string($this->input('phone'))) {
            $cleaned = IndonesianPhone::clean($this->input('phone'));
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
        $stages = array_map(static fn (LeadStage $stage): string => $stage->value, LeadStage::cases());
        $sources = array_map(static fn (LeadSource $source): string => $source->value, LeadSource::cases());
        /** @var Lead|null $lead */
        $lead = $this->route('lead');
        $currentVehicleId = $lead?->vehicle_id;

        return [
            'customer_name' => ['sometimes', 'required', 'string', 'min:2', 'max:120'],
            'phone' => ['sometimes', 'required', 'string', 'regex:'.IndonesianPhone::REGEX],
            'vehicle_id' => [
                'sometimes',
                'nullable',
                'integer',
                Rule::exists('vehicles', 'id')
                    ->whereNull('deleted_at')
                    ->where(static function ($query) use ($currentVehicleId): void {
                        $query->where('status', '!=', VehicleStatus::Sold->value);
                        if ($currentVehicleId !== null) {
                            $query->orWhere('id', $currentVehicleId);
                        }
                    }),
            ],
            'source' => ['sometimes', 'required', Rule::in($sources)],
            'offer_price' => ['sometimes', 'nullable', 'integer', 'min:0', 'max:10000000000'],
            'stage' => ['required', Rule::in($stages)],
            'notes' => ['sometimes', 'nullable', 'string', 'max:1000'],
        ];
    }

    /**
     * @return array<int, callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->has('stage')) {
                    return;
                }

                /** @var Lead|null $lead */
                $lead = $this->route('lead');
                if ($lead === null) {
                    return;
                }

                $currentStage = $lead->stage instanceof LeadStage
                    ? $lead->stage
                    : LeadStage::tryFrom((string) $lead->stage);
                $nextStage = LeadStage::tryFrom((string) $this->input('stage'));

                if ($currentStage !== null && $nextStage !== null && ! $currentStage->canTransitionTo($nextStage)) {
                    $validator->errors()->add(
                        'stage',
                        "Perpindahan tahap dari {$currentStage->value} ke {$nextStage->value} tidak diizinkan.",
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
            'stage.required' => 'Tahap pipeline wajib dipilih.',
            'stage.in' => 'Tahap pipeline tidak valid.',
            'notes.max' => 'Catatan maksimal 1000 karakter.',
        ];
    }
}
