<?php

namespace App\Http\Controllers\Admin;

use App\Enums\LeadStage;
use App\Enums\PaymentMethod;
use App\Enums\VehicleStatus;
use App\Http\Controllers\Controller;
use App\Models\Lead;
use App\Models\SaleTransaction;
use App\Models\User;
use App\Models\Vehicle;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class DashboardController extends Controller
{
    public function index(Request $request): Response
    {
        /** @var User $viewer */
        $viewer = $request->user();
        $canViewFinancialCosts = $viewer->canViewFinancialCosts();

        $vehicleAgg = Vehicle::query()
            ->where('status', '!=', VehicleStatus::Sold->value)
            ->selectRaw('COUNT(*) AS active_count')
            ->selectRaw('COALESCE(SUM(price_cash), 0) AS total_stock_value')
            ->selectRaw('COUNT(*) FILTER (WHERE status = ?) AS ready_count', [VehicleStatus::Ready->value])
            ->selectRaw('COUNT(*) FILTER (WHERE status = ?) AS coming_soon_count', [VehicleStatus::ComingSoon->value])
            ->selectRaw('COUNT(*) FILTER (WHERE status = ?) AS booked_count', [VehicleStatus::Booked->value])
            ->first();

        $leadAgg = Lead::query()
            ->whereNotIn('stage', [LeadStage::Deal->value, LeadStage::Cancelled->value])
            ->selectRaw('COUNT(*) AS active_count')
            ->selectRaw('COUNT(*) FILTER (WHERE stage = ?) AS new_count', [LeadStage::New->value])
            ->first();

        $txAgg = SaleTransaction::query()
            ->active()
            ->selectRaw('COUNT(*) AS sold_count')
            ->selectRaw('COALESCE(SUM(deal_price), 0) AS total_revenue')
            ->selectRaw('COALESCE(SUM(purchase_cost), 0) AS total_purchase_cost')
            ->selectRaw('COALESCE(SUM(reconditioning_cost), 0) AS total_reconditioning_cost')
            ->selectRaw('COALESCE(SUM(net_margin), 0) AS total_net_margin')
            ->first();

        $rawBreakdown = SaleTransaction::query()
            ->active()
            ->select('payment_method')
            ->selectRaw('COALESCE(SUM(deal_price), 0) AS total_value')
            ->groupBy('payment_method')
            ->orderByDesc('total_value')
            ->get()
            ->filter(static fn ($row): bool => (int) $row->total_value > 0)
            ->values();

        $breakdownTotal = max(1, (int) $rawBreakdown->sum('total_value'));

        $paymentBreakdown = $rawBreakdown
            ->map(static function ($row) use ($breakdownTotal): array {
                $value = (int) $row->total_value;

                return [
                    'name' => $row->payment_method instanceof PaymentMethod
                        ? $row->payment_method->value
                        : (string) $row->payment_method,
                    'value' => $value,
                    'pct' => (int) round(($value / $breakdownTotal) * 100),
                ];
            })
            ->values()
            ->all();

        $transactions = SaleTransaction::query()
            ->active()
            ->orderByDesc('sold_at')
            ->orderByDesc('id')
            ->get()
            ->map(static fn (SaleTransaction $tx): array => [
                'id' => (string) $tx->id,
                'vehicleId' => (string) $tx->vehicle_id,
                'vehicleLabel' => $tx->vehicle_label,
                'brand' => $tx->brand,
                'buyerName' => $tx->buyer_name,
                'buyerPhone' => $tx->buyer_phone,
                'dealPrice' => (int) $tx->deal_price,
                'purchaseCost' => $canViewFinancialCosts && $tx->purchase_cost !== null ? (int) $tx->purchase_cost : null,
                'reconditioningCost' => $canViewFinancialCosts ? (int) $tx->reconditioning_cost : null,
                'netMargin' => $canViewFinancialCosts && $tx->net_margin !== null ? (int) $tx->net_margin : null,
                'paymentMethod' => $tx->payment_method instanceof PaymentMethod
                    ? $tx->payment_method->value
                    : (string) $tx->payment_method,
                'leasingPartner' => $tx->leasing_partner,
                'soldAt' => $tx->sold_at?->toIso8601String() ?? '',
                'daysToSell' => (int) $tx->days_to_sell,
                'buyerQuote' => $tx->buyer_quote,
            ])
            ->values()
            ->all();

        return Inertia::render('admin/AdminDashboardPage', [
            'kpis' => [
                'readyVehiclesCount' => (int) ($vehicleAgg->ready_count ?? 0),
                'comingSoonVehiclesCount' => (int) ($vehicleAgg->coming_soon_count ?? 0),
                'bookedVehiclesCount' => (int) ($vehicleAgg->booked_count ?? 0),
                'activeVehiclesCount' => (int) ($vehicleAgg->active_count ?? 0),
                'totalStockValue' => (int) ($vehicleAgg->total_stock_value ?? 0),
                'activeLeadsCount' => (int) ($leadAgg->active_count ?? 0),
                'newLeadsCount' => (int) ($leadAgg->new_count ?? 0),
                'soldTransactionsCount' => (int) ($txAgg->sold_count ?? 0),
                'totalRevenue' => (int) ($txAgg->total_revenue ?? 0),
                'totalPurchaseCost' => $canViewFinancialCosts ? (int) ($txAgg->total_purchase_cost ?? 0) : null,
                'totalReconditioningCost' => $canViewFinancialCosts ? (int) ($txAgg->total_reconditioning_cost ?? 0) : null,
                'totalNetMargin' => $canViewFinancialCosts ? (int) ($txAgg->total_net_margin ?? 0) : null,
            ],
            'paymentBreakdown' => $paymentBreakdown,
            'transactions' => $transactions,
            'canViewFinancialCosts' => $canViewFinancialCosts,
        ]);
    }

    public function exportCsv(Request $request): StreamedResponse
    {
        /** @var User $viewer */
        $viewer = $request->user();
        $canViewFinancialCosts = $viewer->canViewFinancialCosts();

        $transactions = SaleTransaction::query()
            ->active()
            ->orderByDesc('sold_at')
            ->orderByDesc('id')
            ->get();

        $filename = 'mobilbagus-transaksi-'.now()->format('Y-m-d').'.csv';

        return response()->streamDownload(function () use ($transactions, $canViewFinancialCosts): void {
            $out = fopen('php://output', 'wb');
            if ($out === false) {
                return;
            }

            // UTF-8 BOM so Microsoft Excel opens Indonesian text cleanly.
            fwrite($out, "\xEF\xBB\xBF");

            $headers = $canViewFinancialCosts
                ? ['Tanggal', 'Unit', 'Pembeli', 'Metode', 'Leasing', 'Harga Deal', 'HPP', 'Rekondisi', 'Net Margin']
                : ['Tanggal', 'Unit', 'Pembeli', 'Metode', 'Leasing', 'Harga Deal'];

            fputcsv($out, $headers);

            foreach ($transactions as $tx) {
                $baseRow = [
                    self::sanitizeCsvCell($tx->sold_at?->timezone(config('app.timezone'))->format('Y-m-d') ?? ''),
                    self::sanitizeCsvCell($tx->vehicle_label),
                    self::sanitizeCsvCell($tx->buyer_name),
                    self::sanitizeCsvCell($tx->payment_method instanceof PaymentMethod
                        ? $tx->payment_method->value
                        : (string) $tx->payment_method),
                    self::sanitizeCsvCell($tx->leasing_partner ?? ''),
                    (int) $tx->deal_price,
                ];

                if ($canViewFinancialCosts) {
                    $baseRow[] = $tx->purchase_cost !== null ? (int) $tx->purchase_cost : '';
                    $baseRow[] = (int) $tx->reconditioning_cost;
                    $baseRow[] = $tx->net_margin !== null ? (int) $tx->net_margin : '';
                }

                fputcsv($out, $baseRow);
            }

            fclose($out);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /**
     * Neutralize spreadsheet formula injection (=, +, -, @, tab, CR) on string CSV cells.
     */
    private static function sanitizeCsvCell(?string $value): string
    {
        $text = trim((string) $value);
        if ($text === '') {
            return '';
        }

        if (in_array($text[0], ['=', '+', '-', '@', "\t", "\r"], true)) {
            return "'".$text;
        }

        return $text;
    }
}
