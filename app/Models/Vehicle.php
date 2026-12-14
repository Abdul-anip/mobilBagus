<?php

namespace App\Models;

use App\Enums\BodyType;
use App\Enums\CreditInsuranceType;
use App\Enums\FuelType;
use App\Enums\TaxStatus;
use App\Enums\TransmissionType;
use App\Enums\VehicleStatus;
use Carbon\Carbon;
use Database\Factories\VehicleFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class Vehicle extends Model
{
    /** @use HasFactory<VehicleFactory> */
    use HasFactory, SoftDeletes;

    /**
     * Canonical mandatory QC inspection categories (whitelisted server-side).
     *
     * @var array<string, string>
     */
    public const INSPECTION_CATEGORIES = [
        'eksterior' => 'Eksterior & Rangka',
        'interior' => 'Interior & AC',
        'mesin' => 'Mesin & Transmisi',
        'kakiKaki' => 'Kaki-kaki & Pengereman',
        'dokumen' => 'Dokumen BPKB & STNK',
    ];

    /**
     * Complete Indonesian vehicle license plate format (e.g. "BA 1234 XY", "B 1234 ABC").
     */
    public const PLATE_REGEX = '/^[A-Z]{1,2}\s?\d{1,4}\s?[A-Z]{1,3}$/';

    public static function normalizePlateCode(?string $plate): string
    {
        $cleaned = strtoupper(trim((string) preg_replace('/\s+/', ' ', (string) $plate)));
        $compact = str_replace(' ', '', $cleaned);

        if (preg_match('/^([A-Z]{1,2})(\d{1,4})([A-Z]{1,3})$/', $compact, $matches) === 1) {
            return "{$matches[1]} {$matches[2]} {$matches[3]}";
        }

        return $cleaned;
    }

    /**
     * @var list<string>
     */
    protected $fillable = [
        'slug',
        'code',
        'brand',
        'model',
        'variant',
        'year',
        'transmission',
        'fuel_type',
        'body_type',
        'mileage_km',
        'color',
        'plate_code',
        'plate_region',
        'tax_status',
        'tax_expiry',
        'price_cash',
        'purchase_cost',
        'reconditioning_cost',
        'credit_min_dp',
        'credit_installment',
        'credit_tenor',
        'credit_insurance',
        'status',
        'acquired_at',
        'click_count',
        'inspection_score',
        'inspection_checklist',
        'highlights',
        'description',
        'featured',
        'sold_at',
    ];

    /**
     * @var array<string, mixed>
     */
    protected $attributes = [
        'variant' => '',
        'fuel_type' => FuelType::Bensin->value,
        'body_type' => BodyType::Mpv->value,
        'mileage_km' => 0,
        'color' => '-',
        'plate_code' => 'BA',
        'plate_region' => 'Padang',
        'tax_status' => TaxStatus::Hidup->value,
        'purchase_cost' => null,
        'reconditioning_cost' => 0,
        'status' => VehicleStatus::Ready->value,
        'click_count' => 0,
        'inspection_score' => 0,
        'inspection_checklist' => '[]',
        'highlights' => '[]',
        'description' => '',
        'featured' => false,
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'year' => 'integer',
            'transmission' => TransmissionType::class,
            'fuel_type' => FuelType::class,
            'body_type' => BodyType::class,
            'mileage_km' => 'integer',
            'tax_status' => TaxStatus::class,
            'tax_expiry' => 'date',
            'price_cash' => 'integer',
            'purchase_cost' => 'integer',
            'reconditioning_cost' => 'integer',
            'credit_min_dp' => 'integer',
            'credit_installment' => 'integer',
            'credit_tenor' => 'integer',
            'credit_insurance' => CreditInsuranceType::class,
            'status' => VehicleStatus::class,
            'acquired_at' => 'date',
            'click_count' => 'integer',
            'inspection_score' => 'integer',
            'inspection_checklist' => 'array',
            'highlights' => 'array',
            'featured' => 'boolean',
            'sold_at' => 'datetime',
        ];
    }

    /**
     * Ordered vehicle photos (cover photo first).
     *
     * @return HasMany<VehiclePhoto, $this>
     */
    public function photos(): HasMany
    {
        return $this->hasMany(VehiclePhoto::class)->orderBy('sort_order')->orderBy('id');
    }

    /**
     * @return HasMany<Lead, $this>
     */
    public function leads(): HasMany
    {
        return $this->hasMany(Lead::class);
    }

    /**
     * All sale transactions including voided audit history.
     *
     * @return HasMany<SaleTransaction, $this>
     */
    public function transactions(): HasMany
    {
        return $this->hasMany(SaleTransaction::class);
    }

    /**
     * The single non-voided active sale transaction for this vehicle, if sold.
     *
     * @return HasOne<SaleTransaction, $this>
     */
    public function activeTransaction(): HasOne
    {
        return $this->hasOne(SaleTransaction::class)->active();
    }

    /**
     * Compute calendar days spent in the showroom (minimum 1).
     */
    public function daysInShowroom(): int
    {
        $acquiredAt = $this->acquired_at?->copy()->startOfDay();

        if ($acquiredAt === null) {
            return 1;
        }

        $endDate = ($this->sold_at ?? Carbon::today())->copy()->startOfDay();

        return max(1, (int) $acquiredAt->diffInDays($endDate));
    }
}
