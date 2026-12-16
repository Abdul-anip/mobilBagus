<?php

namespace App\Http\Controllers\Admin;

use App\Enums\LeadSource;
use App\Enums\LeadStage;
use App\Enums\VehicleStatus;
use App\Http\Controllers\Controller;
use App\Models\Lead;
use App\Models\SaleTransaction;
use App\Models\Vehicle;
use App\Support\PeriodMetrics;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class AnalyticsController extends Controller
{
    public function index(Request $request): Response
    {
        $tz = (string) config('app.timezone', 'Asia/Jakarta');
        [$period, $periodLabel, $periodRange] = PeriodMetrics::resolvePeriod($request->query('period'), $tz);

        $txBase = SaleTransaction::query()->active();
        if ($periodRange !== null) {
            $txBase->whereBetween('sale_transactions.sold_at', $periodRange);
        }

        $txSummary = (clone $txBase)
            ->selectRaw('COUNT(*) AS sold_count')
            ->selectRaw('COALESCE(ROUND(AVG(days_to_sell)), 0) AS avg_days')
            ->first();

        $soldCount = (int) ($txSummary->sold_count ?? 0);
        $avgDaysToSell = (int) ($txSummary->avg_days ?? 0);

        $topModels = (clone $txBase)
            ->join('vehicles', 'vehicles.id', '=', 'sale_transactions.vehicle_id')
            ->select(['vehicles.brand', 'vehicles.model'])
            ->selectRaw('COUNT(*) AS sold')
            ->selectRaw('ROUND(AVG(sale_transactions.days_to_sell)) AS avg_days')
            ->groupBy(['vehicles.brand', 'vehicles.model'])
            ->orderByDesc('sold')
            ->orderBy('avg_days')
            ->limit(10)
            ->get()
            ->map(static fn ($row): array => [
                'label' => trim("{$row->brand} {$row->model}"),
                'sold' => (int) $row->sold,
                'avgDays' => (int) $row->avg_days,
            ])
            ->values()
            ->all();

        $activeVehiclesCount = Vehicle::query()
            ->where('status', '!=', VehicleStatus::Sold)
            ->count();

        $visitsBase = DB::table('vehicle_visits')
            ->join('vehicles', 'vehicles.id', '=', 'vehicle_visits.vehicle_id')
            ->whereNull('vehicles.deleted_at');

        if ($periodRange !== null) {
            $visitsBase->whereBetween('vehicle_visits.visited_date', [
                $periodRange[0]->toDateString(),
                $periodRange[1]->toDateString(),
            ]);
        }

        $visitTotals = (clone $visitsBase)
            ->selectRaw('COUNT(*) FILTER (WHERE vehicles.status != ?) AS active_clicks', [VehicleStatus::Sold->value])
            ->selectRaw('COUNT(*) FILTER (WHERE vehicles.status = ?) AS sold_clicks', [VehicleStatus::Sold->value])
            ->first();

        $activeClicks = (int) ($visitTotals->active_clicks ?? 0);
        $soldClicks = (int) ($visitTotals->sold_clicks ?? 0);
        $totalClicks = $activeClicks + $soldClicks;

        $clicksByVehicle = (clone $visitsBase)
            ->select(['vehicles.id', 'vehicles.brand', 'vehicles.model', 'vehicles.year', 'vehicles.status', 'vehicles.updated_at'])
            ->selectRaw('COUNT(*) AS clicks')
            ->groupBy(['vehicles.id', 'vehicles.brand', 'vehicles.model', 'vehicles.year', 'vehicles.status', 'vehicles.updated_at'])
            ->orderByDesc('clicks')
            ->orderByDesc('vehicles.updated_at')
            ->limit(6)
            ->get()
            ->map(static fn ($row): array => [
                'id' => (string) $row->id,
                'label' => "{$row->brand} {$row->model} ({$row->year})",
                'clicks' => (int) $row->clicks,
                'status' => (string) $row->status,
            ])
            ->values()
            ->all();

        $leadsBase = Lead::query();
        if ($periodRange !== null) {
            $leadsBase->whereBetween('created_at', $periodRange);
        }

        $leadRows = (clone $leadsBase)
            ->select('source')
            ->selectRaw('COUNT(*) AS leads_count')
            ->selectRaw('COUNT(*) FILTER (WHERE stage = ?) AS deals_count', [LeadStage::Deal->value])
            ->groupBy('source')
            ->orderByDesc('leads_count')
            ->get();

        $totalLeads = (int) $leadRows->sum('leads_count');
        $percentages = PeriodMetrics::distributePercentages(
            $leadRows->map(static fn ($row): int => (int) $row->leads_count)->all(),
        );

        $leadsByChannel = $leadRows
            ->values()
            ->map(static function ($row, int $idx) use ($percentages): array {
                $leads = (int) $row->leads_count;
                $deals = (int) $row->deals_count;
                $channel = $row->source instanceof LeadSource
                    ? $row->source->value
                    : (string) $row->source;

                return [
                    'channel' => $channel,
                    'leads' => $leads,
                    'deals' => $deals,
                    'conversionRate' => $leads > 0 ? (int) round(($deals / $leads) * 100) : 0,
                    'pct' => $percentages[$idx] ?? 0,
                ];
            })
            ->all();

        $availablePeriods = self::resolveAvailablePeriods($period);

        return Inertia::render('admin/AdminAnalyticsPage', [
            'period' => $period,
            'periodLabel' => $periodLabel,
            'availablePeriods' => $availablePeriods,
            'avgDaysToSell' => $avgDaysToSell,
            'soldCount' => $soldCount,
            'totalLeads' => $totalLeads,
            'activeVehiclesCount' => $activeVehiclesCount,
            'activeClicks' => $activeClicks,
            'soldClicks' => $soldClicks,
            'totalClicks' => $totalClicks,
            'topModels' => $topModels,
            'clicksByVehicle' => $clicksByVehicle,
            'leadsByChannel' => $leadsByChannel,
        ]);
    }

    /**
     * @return array<int, array{value: string, label: string}>
     */
    private static function resolveAvailablePeriods(?string $selectedPeriod): array
    {
        $txMonths = SaleTransaction::query()
            ->active()
            ->selectRaw("DISTINCT TO_CHAR(sold_at, 'YYYY-MM') AS ym")
            ->pluck('ym')
            ->all();

        $leadMonths = Lead::query()
            ->selectRaw("DISTINCT TO_CHAR(created_at, 'YYYY-MM') AS ym")
            ->pluck('ym')
            ->all();

        $visitMonths = DB::table('vehicle_visits')
            ->selectRaw("DISTINCT TO_CHAR(visited_date, 'YYYY-MM') AS ym")
            ->pluck('ym')
            ->all();

        $months = collect([...$txMonths, ...$leadMonths, ...$visitMonths])
            ->filter(static fn (mixed $ym): bool => is_string($ym) && preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $ym) === 1)
            ->when($selectedPeriod !== null, static fn ($col) => $col->push($selectedPeriod))
            ->unique()
            ->sortDesc()
            ->values();

        return $months
            ->map(static fn (string $ym): array => [
                'value' => $ym,
                'label' => PeriodMetrics::formatPeriodLabel($ym),
            ])
            ->all();
    }
}
