<?php

namespace App\Http\Controllers\Admin;

use App\Enums\LeadStage;
use App\Enums\PaymentMethod;
use App\Enums\VehicleStatus;
use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Lead;
use App\Models\SaleTransaction;
use App\Models\ShowroomSetting;
use App\Models\User;
use App\Models\Vehicle;
use App\Support\PeriodMetrics;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class DashboardController extends Controller
{
    public const TRANSACTIONS_PER_PAGE = 15;

    public function index(Request $request): Response
    {
        /** @var User $viewer */
        $viewer = $request->user();
        $canViewFinancialCosts = $viewer->canViewFinancialCosts();
        $canViewSalesSummary = $viewer->canViewSalesSummary();
        $canManageTransactions = $viewer->canManageTransactions();
        $tz = (string) config('app.timezone', 'Asia/Jakarta');

        [$period, $periodLabel, $periodRange] = PeriodMetrics::resolvePeriod($request->query('period'), $tz);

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

        $txBaseQuery = SaleTransaction::query()->active();
        if ($periodRange !== null) {
            $txBaseQuery->whereBetween('sale_transactions.sold_at', $periodRange);
        }

        $txAgg = (clone $txBaseQuery)
            ->selectRaw('COUNT(*) AS sold_count')
            ->selectRaw('COALESCE(SUM(deal_price), 0) AS total_revenue')
            ->selectRaw('COALESCE(SUM(purchase_cost), 0) AS total_purchase_cost')
            ->selectRaw('COALESCE(SUM(reconditioning_cost), 0) AS total_reconditioning_cost')
            ->selectRaw('COALESCE(SUM(net_margin), 0) AS total_net_margin')
            ->first();

        $paymentBreakdown = $canViewSalesSummary
            ? self::buildPaymentBreakdown(clone $txBaseQuery)
            : [];

        $topSellingModels = self::buildTopSellingModels(clone $txBaseQuery);

        $paginator = (clone $txBaseQuery)
            ->orderByDesc('sold_at')
            ->orderByDesc('id')
            ->paginate(self::TRANSACTIONS_PER_PAGE)
            ->withQueryString();

        $transactions = collect($paginator->items())
            ->map(static fn (SaleTransaction $tx): array => [
                'id' => (string) $tx->id,
                'vehicleId' => (string) $tx->vehicle_id,
                'vehicleLabel' => $tx->vehicle_label,
                'brand' => $tx->brand,
                'buyerName' => $tx->buyer_name,
                'buyerPhone' => $canViewSalesSummary ? $tx->buyer_phone : null,
                'dealPrice' => $canViewSalesSummary ? (int) $tx->deal_price : null,
                'purchaseCost' => $canViewFinancialCosts && $tx->purchase_cost !== null ? (int) $tx->purchase_cost : null,
                'reconditioningCost' => $canViewFinancialCosts ? (int) $tx->reconditioning_cost : null,
                'netMargin' => $canViewFinancialCosts && $tx->net_margin !== null ? (int) $tx->net_margin : null,
                'paymentMethod' => $tx->payment_method instanceof PaymentMethod
                    ? $tx->payment_method->value
                    : (string) $tx->payment_method,
                'leasingPartner' => $tx->leasing_partner,
                'soldAt' => $tx->sold_at?->timezone($tz)->toIso8601String() ?? '',
                'daysToSell' => (int) $tx->days_to_sell,
                'buyerQuote' => $tx->buyer_quote,
            ])
            ->values()
            ->all();

        $availablePeriods = SaleTransaction::query()
            ->active()
            ->selectRaw("DISTINCT TO_CHAR(sold_at, 'YYYY-MM') AS period")
            ->orderByDesc('period')
            ->pluck('period')
            ->filter(static fn (mixed $val): bool => is_string($val) && preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $val) === 1)
            ->map(static fn (string $val): array => [
                'value' => $val,
                'label' => PeriodMetrics::formatPeriodLabel($val),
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
                'totalRevenue' => $canViewSalesSummary ? (int) ($txAgg->total_revenue ?? 0) : null,
                'totalPurchaseCost' => $canViewFinancialCosts ? (int) ($txAgg->total_purchase_cost ?? 0) : null,
                'totalReconditioningCost' => $canViewFinancialCosts ? (int) ($txAgg->total_reconditioning_cost ?? 0) : null,
                'totalNetMargin' => $canViewFinancialCosts ? (int) ($txAgg->total_net_margin ?? 0) : null,
            ],
            'paymentBreakdown' => $paymentBreakdown,
            'topSellingModels' => $topSellingModels,
            'transactions' => $transactions,
            'transactionsPagination' => [
                'currentPage' => $paginator->currentPage(),
                'lastPage' => $paginator->lastPage(),
                'perPage' => $paginator->perPage(),
                'total' => $paginator->total(),
                'prevPageUrl' => $paginator->previousPageUrl(),
                'nextPageUrl' => $paginator->nextPageUrl(),
            ],
            'period' => $period,
            'periodLabel' => $periodLabel,
            'availablePeriods' => $availablePeriods,
            'canViewFinancialCosts' => $canViewFinancialCosts,
            'canViewSalesSummary' => $canViewSalesSummary,
            'canManageTransactions' => $canManageTransactions,
            'canExportCsv' => $canViewSalesSummary,
        ]);
    }

    public function exportCsv(Request $request): StreamedResponse
    {
        /** @var User $viewer */
        $viewer = $request->user();
        abort_unless($viewer->canViewSalesSummary(), 403);

        $canViewFinancialCosts = $viewer->canViewFinancialCosts();
        $tz = (string) config('app.timezone', 'Asia/Jakarta');

        [$period, , $periodRange] = PeriodMetrics::resolvePeriod($request->query('period'), $tz);

        $txQuery = SaleTransaction::query()
            ->active()
            ->orderByDesc('sold_at')
            ->orderByDesc('id');

        if ($periodRange !== null) {
            $txQuery->whereBetween('sold_at', $periodRange);
        }

        $dateSuffix = $period ?? now($tz)->format('Y-m-d');
        $filename = "mobilbagus-transaksi-{$dateSuffix}.csv";

        return response()->streamDownload(function () use ($txQuery, $canViewFinancialCosts, $tz, $viewer, $filename, $period): void {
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

            $rowCount = 0;
            foreach ($txQuery->cursor() as $tx) {
                $rowCount++;
                $baseRow = [
                    self::sanitizeCsvCell($tx->sold_at?->timezone($tz)->format('Y-m-d') ?? ''),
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

            AuditLog::create([
                'user_id' => $viewer->id,
                'action' => 'transactions.exported',
                'auditable_type' => SaleTransaction::class,
                'auditable_id' => null,
                'meta' => [
                    'filename' => $filename,
                    'row_count' => $rowCount,
                    'period' => $period,
                ],
            ]);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Cache-Control' => 'no-store, no-cache, must-revalidate, private',
        ]);
    }

    public function exportPdf(Request $request): HttpResponse
    {
        /** @var User $viewer */
        $viewer = $request->user();
        abort_unless($viewer->canViewSalesSummary(), 403);

        $canViewFinancialCosts = $viewer->canViewFinancialCosts();
        $tz = (string) config('app.timezone', 'Asia/Jakarta');

        [$period, $periodLabel, $periodRange] = PeriodMetrics::resolvePeriod($request->query('period'), $tz);

        $txQuery = SaleTransaction::query()
            ->active()
            ->orderByDesc('sold_at')
            ->orderByDesc('id');

        if ($periodRange !== null) {
            $txQuery->whereBetween('sale_transactions.sold_at', $periodRange);
        }

        $rows = [];
        $totalRevenue = 0;
        $totalPurchaseCost = 0;
        $totalReconditioningCost = 0;
        $totalNetMargin = 0;

        foreach ($txQuery->cursor() as $tx) {
            $dealPrice = (int) $tx->deal_price;
            $purchaseCost = $tx->purchase_cost !== null ? (int) $tx->purchase_cost : null;
            $reconditioningCost = (int) $tx->reconditioning_cost;
            $netMargin = $tx->net_margin !== null ? (int) $tx->net_margin : null;

            $totalRevenue += $dealPrice;
            if ($purchaseCost !== null) {
                $totalPurchaseCost += $purchaseCost;
            }
            $totalReconditioningCost += $reconditioningCost;
            if ($netMargin !== null) {
                $totalNetMargin += $netMargin;
            }

            $rows[] = [
                'date' => $tx->sold_at?->timezone($tz)->format('Y-m-d') ?? '',
                'vehicleLabel' => $tx->vehicle_label,
                'buyerName' => $tx->buyer_name,
                'paymentMethod' => $tx->payment_method instanceof PaymentMethod
                    ? $tx->payment_method->value
                    : (string) $tx->payment_method,
                'leasingPartner' => $tx->leasing_partner,
                'dealPrice' => $dealPrice,
                'purchaseCost' => $canViewFinancialCosts ? $purchaseCost : null,
                'reconditioningCost' => $canViewFinancialCosts ? $reconditioningCost : null,
                'netMargin' => $canViewFinancialCosts ? $netMargin : null,
            ];
        }

        $dateSuffix = $period ?? now($tz)->format('Y-m-d');
        $filename = "mobilbagus-transaksi-{$dateSuffix}.pdf";

        AuditLog::create([
            'user_id' => $viewer->id,
            'action' => 'transactions.exported_pdf',
            'auditable_type' => SaleTransaction::class,
            'auditable_id' => null,
            'meta' => [
                'filename' => $filename,
                'row_count' => count($rows),
                'period' => $period,
            ],
        ]);

        $pdf = Pdf::loadView('reports.transactions-pdf', [
            'showroom' => ShowroomSetting::current(),
            'periodLabel' => $periodLabel,
            'generatedAt' => now($tz)->format('d M Y, H:i'),
            'canViewFinancialCosts' => $canViewFinancialCosts,
            'summary' => [
                'soldCount' => count($rows),
                'totalRevenue' => $totalRevenue,
                'totalPurchaseCost' => $totalPurchaseCost,
                'totalReconditioningCost' => $totalReconditioningCost,
                'totalNetMargin' => $totalNetMargin,
            ],
            'rows' => $rows,
        ])->setPaper('a4', $canViewFinancialCosts ? 'landscape' : 'portrait');

        return response($pdf->output(), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
            'Cache-Control' => 'no-store, no-cache, must-revalidate, private',
        ]);
    }

    /**
     * Build payment method breakdown with largest-remainder rounding so percentages always sum to 100%.
     *
     * @param  Builder<SaleTransaction>  $query
     * @return array<int, array{name: string, value: int, pct: int}>
     */
    private static function buildPaymentBreakdown(Builder $query): array
    {
        $rows = $query
            ->select('payment_method')
            ->selectRaw('COALESCE(SUM(deal_price), 0) AS total_value')
            ->groupBy('payment_method')
            ->orderByDesc('total_value')
            ->get()
            ->filter(static fn ($row): bool => (int) $row->total_value > 0)
            ->values();

        if ($rows->isEmpty()) {
            return [];
        }

        $percentages = PeriodMetrics::distributePercentages(
            $rows->map(static fn ($row): int => (int) $row->total_value)->all(),
        );

        return $rows
            ->values()
            ->map(static fn ($row, int $idx): array => [
                'name' => $row->payment_method instanceof PaymentMethod
                    ? $row->payment_method->value
                    : (string) $row->payment_method,
                'value' => (int) $row->total_value,
                'pct' => $percentages[$idx] ?? 0,
            ])
            ->all();
    }

    /**
     * Build Top 5 best-selling brand+model combinations paired with current READY stock count.
     *
     * @param  Builder<SaleTransaction>  $query
     * @return array<int, array{brand: string, model: string, label: string, soldCount: int, readyCount: int, avgDays: int}>
     */
    private static function buildTopSellingModels(Builder $query): array
    {
        $rows = $query
            ->join('vehicles', 'vehicles.id', '=', 'sale_transactions.vehicle_id')
            ->select(['vehicles.brand', 'vehicles.model'])
            ->selectRaw('COUNT(*) AS sold_count')
            ->selectRaw('COALESCE(ROUND(AVG(sale_transactions.days_to_sell)), 0) AS avg_days')
            ->groupBy(['vehicles.brand', 'vehicles.model'])
            ->orderByDesc('sold_count')
            ->orderBy('avg_days')
            ->orderBy('vehicles.brand')
            ->orderBy('vehicles.model')
            ->limit(5)
            ->get();

        if ($rows->isEmpty()) {
            return [];
        }

        $brands = $rows->pluck('brand')->unique()->values()->all();

        $readyMap = Vehicle::query()
            ->where('status', VehicleStatus::Ready->value)
            ->whereIn('brand', $brands)
            ->select(['brand', 'model'])
            ->selectRaw('COUNT(*) AS ready_count')
            ->groupBy(['brand', 'model'])
            ->get()
            ->mapWithKeys(static fn ($row): array => [
                strtolower(trim((string) $row->brand)).'|'.strtolower(trim((string) $row->model)) => (int) $row->ready_count,
            ]);

        return $rows
            ->map(static function ($row) use ($readyMap): array {
                $brand = trim((string) $row->brand);
                $model = trim((string) $row->model);
                $key = strtolower($brand).'|'.strtolower($model);

                return [
                    'brand' => $brand,
                    'model' => $model,
                    'label' => trim("{$brand} {$model}"),
                    'soldCount' => (int) $row->sold_count,
                    'readyCount' => (int) ($readyMap[$key] ?? 0),
                    'avgDays' => (int) $row->avg_days,
                ];
            })
            ->values()
            ->all();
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
