<?php

namespace App\Support;

use Illuminate\Support\Carbon;

class PeriodMetrics
{
    private const ID_MONTHS = [
        1 => 'Januari',
        2 => 'Februari',
        3 => 'Maret',
        4 => 'April',
        5 => 'Mei',
        6 => 'Juni',
        7 => 'Juli',
        8 => 'Agustus',
        9 => 'September',
        10 => 'Oktober',
        11 => 'November',
        12 => 'Desember',
    ];

    /**
     * Resolve a YYYY-MM period query string into [period|null, label, [start, end]|null].
     *
     * @return array{0: string|null, 1: string, 2: array{0: Carbon, 1: Carbon}|null}
     */
    public static function resolvePeriod(mixed $rawPeriod, string $tz): array
    {
        if (! is_string($rawPeriod) || preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $rawPeriod) !== 1) {
            return [null, 'Sepanjang Masa', null];
        }

        $start = Carbon::createFromFormat('Y-m', $rawPeriod, $tz)->startOfMonth();
        $end = $start->copy()->endOfMonth();

        return [$rawPeriod, self::formatPeriodLabel($rawPeriod), [$start, $end]];
    }

    public static function formatPeriodLabel(string $period): string
    {
        [$year, $month] = explode('-', $period);
        $monthName = self::ID_MONTHS[(int) $month] ?? $month;

        return "{$monthName} {$year}";
    }

    /**
     * Distribute integer percentages using largest-remainder rounding so non-empty positive counts sum to 100.
     *
     * @param  array<int, int>  $values
     * @return array<int, int>
     */
    public static function distributePercentages(array $values): array
    {
        $total = array_sum($values);
        if ($values === [] || $total <= 0) {
            return array_fill(0, count($values), 0);
        }

        $items = [];
        $floorSum = 0;

        foreach ($values as $idx => $value) {
            $exact = ($value / $total) * 100;
            $floor = (int) floor($exact);
            $floorSum += $floor;
            $items[$idx] = [
                'idx' => $idx,
                'pct' => $floor,
                'remainder' => $exact - $floor,
            ];
        }

        $remaining = 100 - $floorSum;
        if ($remaining > 0) {
            $byRemainder = array_values($items);
            usort($byRemainder, static fn (array $a, array $b): int => $b['remainder'] <=> $a['remainder'] ?: $a['idx'] <=> $b['idx']);

            for ($i = 0; $i < $remaining && $i < count($byRemainder); $i++) {
                $targetIdx = $byRemainder[$i]['idx'];
                $items[$targetIdx]['pct']++;
            }
        }

        return array_map(static fn (array $item): int => $item['pct'], array_values($items));
    }
}
