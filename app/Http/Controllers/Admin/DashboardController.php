<?php

namespace App\Http\Controllers\Admin;

use App\Enums\LeadStage;
use App\Enums\PaymentMethod;
use App\Enums\VehicleStatus;
use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Lead;
use App\Models\SaleTransaction;
use App\Models\User;
use App\Models\Vehicle;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class DashboardController extends Controller
{
    public const TRANSACTIONS_PER_PAGE = 15;

    /**
     * @var array<int, string>
     */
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

    public function index(Request $request): Response
    {
        /** @var User $viewer */
        $viewer = $request->user();
        $canViewFinancialCosts = $viewer->canViewFinancialCosts();
        $canViewSalesSummary = $viewer->canViewSalesSummary();
        $canManageTransactions = $viewer->canManageTransactions();
        $tz = (string) config('app.timezone', 'Asia/Jakarta');

        [$period, $periodLabel, $periodRange] = self::resolvePeriod($request->query('period'), $tz);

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
            $txBaseQuery->whereBetween('sold_at', $periodRange);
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
                'label' => self::formatPeriodLabel($val),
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

        [$period, , $periodRange] = self::resolvePeriod($request->query('period'), $tz);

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

        $total = (int) $rows->sum('total_value');
        $items = [];
        $floorSum = 0;

        foreach ($rows as $idx => $row) {
            $value = (int) $row->total_value;
            $exact = ($value / $total) * 100;
            $floor = (int) floor($exact);
            $floorSum += $floor;

            $items[] = [
                'idx' => $idx,
                'name' => $row->payment_method instanceof PaymentMethod
                    ? $row->payment_method->value
                    : (string) $row->payment_method,
                'value' => $value,
                'pct' => $floor,
                'remainder' => $exact - $floor,
            ];
        }

        $remaining = 100 - $floorSum;
        if ($remaining > 0) {
            $byRemainder = $items;
            usort($byRemainder, static fn (array $a, array $b): int => $b['remainder'] <=> $a['remainder'] ?: $a['idx'] <=> $b['idx']);

            for ($i = 0; $i < $remaining && $i < count($byRemainder); $i++) {
                $targetIdx = $byRemainder[$i]['idx'];
                $items[$targetIdx]['pct']++;
            }
        }

        return array_map(
            static fn (array $item): array => [
                'name' => $item['name'],
                'value' => $item['value'],
                'pct' => $item['pct'],
            ],
            $items,
        );
    }

    /**
     * @return array{0: string|null, 1: string, 2: array{0: Carbon, 1: Carbon}|null}
     */
    private static function resolvePeriod(mixed $rawPeriod, string $tz): array
    {
        if (! is_string($rawPeriod) || preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $rawPeriod) !== 1) {
            return [null, 'Sepanjang Masa', null];
        }

        $start = Carbon::createFromFormat('Y-m', $rawPeriod, $tz)->startOfMonth();
        $end = $start->copy()->endOfMonth();

        return [$rawPeriod, self::formatPeriodLabel($rawPeriod), [$start, $end]];
    }

    private static function formatPeriodLabel(string $period): string
    {
        [$year, $month] = explode('-', $period);
        $monthName = self::ID_MONTHS[(int) $month] ?? $month;

        return "{$monthName} {$year}";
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
