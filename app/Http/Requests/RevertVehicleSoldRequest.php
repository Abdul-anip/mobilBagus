<?php

namespace App\Http\Requests;

use App\Models\Vehicle;
use Illuminate\Foundation\Http\FormRequest;

class RevertVehicleSoldRequest extends FormRequest
{
    public function authorize(): bool
    {
        $vehicle = $this->route('vehicle');

        return $vehicle instanceof Vehicle
            && ($this->user()?->can('revertSold', $vehicle) ?? false);
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        return [
            'void_reason' => ['required', 'string', 'min:3', 'max:500'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'void_reason.required' => 'Alasan pembatalan SOLD wajib diisi untuk jejak audit.',
            'void_reason.min' => 'Alasan pembatalan minimal 3 karakter.',
            'void_reason.max' => 'Alasan pembatalan maksimal 500 karakter.',
        ];
    }
}
