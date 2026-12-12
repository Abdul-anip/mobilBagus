<?php

namespace App\Models;

use App\Enums\PaymentMethod;
use Database\Factories\SaleTransactionFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SaleTransaction extends Model
{
    /** @use HasFactory<SaleTransactionFactory> */
    use HasFactory;

    /**
     * @var list<string>
     */
    protected $fillable = [
        'vehicle_id',
        'vehicle_label',
        'brand',
        'buyer_name',
        'buyer_phone',
        'deal_price',
        'purchase_cost',
        'reconditioning_cost',
        'net_margin',
        'payment_method',
        'leasing_partner',
        'sold_at',
        'days_to_sell',
        'buyer_quote',
        'voided_at',
        'void_reason',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'deal_price' => 'integer',
            'purchase_cost' => 'integer',
            'reconditioning_cost' => 'integer',
            'net_margin' => 'integer',
            'payment_method' => PaymentMethod::class,
            'sold_at' => 'datetime',
            'days_to_sell' => 'integer',
            'voided_at' => 'datetime',
        ];
    }

    /**
     * Scope queries to active (non-voided) sale transactions.
     *
     * @param  Builder<SaleTransaction>  $query
     * @return Builder<SaleTransaction>
     */
    public function scopeActive(Builder $query): Builder
    {
        return $query->whereNull('voided_at');
    }

    /**
     * @return BelongsTo<Vehicle, $this>
     */
    public function vehicle(): BelongsTo
    {
        return $this->belongsTo(Vehicle::class);
    }
}
