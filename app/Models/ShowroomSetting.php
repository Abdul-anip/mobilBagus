<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;

class ShowroomSetting extends Model
{
    public const CACHE_KEY = 'showroom.settings';

    /**
     * @var list<string>
     */
    protected $fillable = [
        'brand_name',
        'instagram_handle',
        'tiktok_handle',
        'address',
        'maps_url',
        'pic_name',
        'whatsapp_display',
        'whatsapp_number',
        'operating_hours',
    ];

    protected static function booted(): void
    {
        static::saved(fn () => static::clearCache());
        static::deleted(fn () => static::clearCache());
    }

    /**
     * Official MOBILBAGUS Padang fallback defaults.
     *
     * @return array<string, string>
     */
    public static function defaults(): array
    {
        return [
            'brand_name' => 'MOBILBAGUS',
            'instagram_handle' => '@mobilbaguspadang',
            'tiktok_handle' => '@mobilbagus01',
            'address' => 'Jl. Belanti Raya No. 5, Padang, Sumatera Barat',
            'maps_url' => 'https://maps.app.goo.gl/oarLomiHcgMuKgHF6?g_st=ic',
            'pic_name' => 'Putra',
            'whatsapp_display' => '0812-6718-086',
            'whatsapp_number' => '628126718086',
            'operating_hours' => 'Senin – Minggu, 09:00 – 18:00 WIB',
        ];
    }

    /**
     * Retrieve the cached singleton showroom settings, falling back to official defaults.
     */
    public static function current(): self
    {
        return Cache::rememberForever(self::CACHE_KEY, function (): self {
            return static::query()->orderBy('id')->first() ?? new static(static::defaults());
        });
    }

    /**
     * Clear the cached showroom settings singleton.
     */
    public static function clearCache(): void
    {
        Cache::forget(self::CACHE_KEY);
    }
}
