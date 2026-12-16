<?php

namespace App\Models;

use App\Enums\LeadSource;
use App\Enums\LeadStage;
use Database\Factories\LeadFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class Lead extends Model
{
    /** @use HasFactory<LeadFactory> */
    use HasFactory, SoftDeletes;

    /**
     * @var list<string>
     */
    protected $fillable = [
        'customer_name',
        'phone',
        'vehicle_id',
        'vehicle_label',
        'source',
        'stage',
        'offer_price',
        'notes',
        'whatsapp_consent_at',
    ];

    /**
     * @var array<string, mixed>
     */
    protected $attributes = [
        'stage' => LeadStage::New->value,
        'notes' => '',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'source' => LeadSource::class,
            'stage' => LeadStage::class,
            'offer_price' => 'integer',
            'whatsapp_consent_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsTo<Vehicle, $this>
     */
    public function vehicle(): BelongsTo
    {
        return $this->belongsTo(Vehicle::class);
    }
}
