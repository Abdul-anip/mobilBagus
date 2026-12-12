<?php

namespace App\Http\Controllers\Admin;

use App\Enums\LeadSource;
use App\Http\Controllers\Controller;
use App\Models\Lead;
use App\Models\SaleTransaction;
use App\Models\Vehicle;
use Inertia\Inertia;
use Inertia\Response;

class AnalyticsController extends Controller
{
    public function index(): Response
    {
        $txSummary = SaleTransaction::query()
            ->active()
            ->selectRaw('COUNT(*) AS sold_count')
            ->selectRaw('COALESCE(ROUND(AVG(days_to_sell)), 0) AS avg_days')
            ->first();

        $soldCount = (int) ($txSummary->sold_count ?? 0);
        $avgDaysToSell = (int) ($txSummary->avg_days ?? 0);
        $totalLeads = Lead::query()->count();

        $topModels = SaleTransaction::query()
            ->active()
            ->select('vehicle_label')
            ->selectRaw('COUNT(*) AS sold')
            ->selectRaw('ROUND(AVG(days_to_sell)) AS avg_days')
            ->groupBy('vehicle_label')
            ->orderByDesc('sold')
            ->orderBy('avg_days')
            ->get()
            ->map(static fn ($row): array => [
                'label' => (string) $row->vehicle_label,
                'sold' => (int) $row->sold,
                'avgDays' => (int) $row->avg_days,
            ])
            ->values()
            ->all();

        $clicksByVehicle = Vehicle::query()
            ->where('click_count', '>', 0)
            ->orderByDesc('click_count')
            ->orderByDesc('updated_at')
            ->limit(6)
            ->get(['id', 'brand', 'model', 'year', 'click_count'])
            ->map(static fn (Vehicle $vehicle): array => [
                'id' => (string) $vehicle->id,
                'label' => "{$vehicle->brand} {$vehicle->model} ({$vehicle->year})",
                'clicks' => (int) $vehicle->click_count,
            ])
            ->values()
            ->all();

        $totalClicks = (int) Vehicle::query()->sum('click_count');

        $leadDenominator = max(1, $totalLeads);
        $leadsByChannel = Lead::query()
            ->select('source')
            ->selectRaw('COUNT(*) AS leads_count')
            ->groupBy('source')
            ->orderByDesc('leads_count')
            ->get()
            ->map(static function ($row) use ($leadDenominator): array {
                $count = (int) $row->leads_count;
                $channel = $row->source instanceof LeadSource
                    ? $row->source->value
                    : (string) $row->source;

                return [
                    'channel' => $channel,
                    'leads' => $count,
                    'pct' => (int) round(($count / $leadDenominator) * 100),
                ];
            })
            ->values()
            ->all();

        return Inertia::render('admin/AdminAnalyticsPage', [
            'avgDaysToSell' => $avgDaysToSell,
            'soldCount' => $soldCount,
            'totalLeads' => $totalLeads,
            'topModels' => $topModels,
            'clicksByVehicle' => $clicksByVehicle,
            'totalClicks' => $totalClicks,
            'leadsByChannel' => $leadsByChannel,
        ]);
    }
}
