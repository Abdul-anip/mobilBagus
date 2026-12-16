<?php

namespace App\Support;

class IndonesianPhone
{
    /**
     * Accepts 08xx, +628xx, 628xx, and 8xx Indonesian mobile numbers.
     */
    public const REGEX = '/^(?:\+?62|0)?8[1-9][0-9]{6,11}$/';

    public static function clean(string $raw): string
    {
        return preg_replace('/[\s\-.()]+/', '', trim($raw)) ?? trim($raw);
    }

    /**
     * Normalize a valid Indonesian mobile number into canonical 628... format, or return null if invalid.
     */
    public static function normalize(string $raw): ?string
    {
        $cleaned = self::clean($raw);

        if (preg_match(self::REGEX, $cleaned) !== 1) {
            return null;
        }

        if (str_starts_with($cleaned, '+62')) {
            return substr($cleaned, 1);
        }

        if (str_starts_with($cleaned, '0')) {
            return '62'.substr($cleaned, 1);
        }

        if (str_starts_with($cleaned, '8')) {
            return '62'.$cleaned;
        }

        return $cleaned;
    }
}
