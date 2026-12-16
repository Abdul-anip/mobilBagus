import { Fragment, useMemo, useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import {
  ArrowUpRight,
  Car,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Lock,
  Pencil,
  ReceiptText,
  RotateCcw,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import {
  cn,
  formatCompactRupiah,
  formatDateShort,
  formatRupiah,
} from '../../lib/format';
import type {
  AdminDashboardKpis,
  AdminSaleTransaction,
  DashboardPagination,
  DashboardPeriodOption,
  InertiaSharedProps,
  PaymentBreakdownItem,
} from '../../types/showroom';
import { AdminLayout } from '../../layouts/AdminLayout';
import { Button, Card } from '../../components/ui/primitives';
import { AnimatedNumber } from '../../components/shared/AnimatedNumber';
import {
  RevertSoldModal,
  TransactionEditModal,
  type RevertSoldTarget,
} from '../../components/admin/VehicleActionModals';

const PIE_COLORS = ['#0D0D0F', '#16A34A', '#2563EB'];
const WIB_TZ = 'Asia/Jakarta';
const MONTH_FMT = new Intl.DateTimeFormat('id-ID', {
  month: 'long',
  year: 'numeric',
  timeZone: WIB_TZ,
});
const WIB_YEAR_MONTH_FMT = new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  timeZone: WIB_TZ,
});

type DashboardTab = 'history' | 'payment';

interface TopSellingModelItem {
  brand: string;
  model: string;
  label: string;
  soldCount: number;
  readyCount: number;
  avgDays: number;
}

export function AdminDashboardPage({
  kpis,
  paymentBreakdown,
  topSellingModels,
  transactions,
  transactionsPagination,
  period,
  periodLabel,
  availablePeriods,
  canViewFinancialCosts: showCosts,
  canViewSalesSummary: showSalesSummary,
  canManageTransactions,
  canExportCsv,
}: {
  kpis: AdminDashboardKpis;
  paymentBreakdown: PaymentBreakdownItem[];
  topSellingModels: TopSellingModelItem[];
  transactions: AdminSaleTransaction[];
  transactionsPagination: DashboardPagination;
  period: string | null;
  periodLabel: string;
  availablePeriods: DashboardPeriodOption[];
  canViewFinancialCosts: boolean;
  canViewSalesSummary: boolean;
  canManageTransactions: boolean;
  canExportCsv: boolean;
}) {
  const { props } = usePage<InertiaSharedProps>();
  const financialCostsEnabled = props.adminFeatures?.financialCostsEnabled ?? true;
  const [mobileTab, setMobileTab] = useState<DashboardTab>('history');
  const [expandedTxId, setExpandedTxId] = useState<string | null>(null);
  const [editingTx, setEditingTx] = useState<AdminSaleTransaction | null>(null);
  const [revertingTarget, setRevertingTarget] = useState<RevertSoldTarget | null>(null);

  const totalRevenue = kpis.totalRevenue ?? 0;
  const totalNetMargin = kpis.totalNetMargin ?? 0;
  const totalPurchaseCost = kpis.totalPurchaseCost ?? 0;
  const totalReconditioningCost = kpis.totalReconditioningCost ?? 0;
  const avgDealPrice =
    kpis.soldTransactionsCount > 0
      ? Math.round(totalRevenue / kpis.soldTransactionsCount)
      : 0;

  const marginPercent =
    showCosts && totalRevenue > 0
      ? ((totalNetMargin / totalRevenue) * 100).toFixed(1).replace('.', ',')
      : '0';

  const transactionsByMonth = useMemo(() => {
    const sorted = [...transactions].sort(
      (a, b) => new Date(b.soldAt).getTime() - new Date(a.soldAt).getTime(),
    );
    const groups = new Map<
      string,
      { key: string; label: string; totalRevenue: number; items: AdminSaleTransaction[] }
    >();
    for (const tx of sorted) {
      const d = new Date(tx.soldAt);
      const valid = !Number.isNaN(d.getTime());
      const key = valid ? WIB_YEAR_MONTH_FMT.format(d) : 'other';
      const label = valid ? MONTH_FMT.format(d) : 'Lainnya';
      const cur = groups.get(key) ?? { key, label, totalRevenue: 0, items: [] };
      cur.totalRevenue += tx.dealPrice ?? 0;
      cur.items.push(tx);
      groups.set(key, cur);
    }
    return Array.from(groups.values());
  }, [transactions]);

  const desktopColCount = showCosts ? 7 : 5;
  const exportUrl = period
    ? `/admin/transactions/export?period=${encodeURIComponent(period)}`
    : '/admin/transactions/export';
  const exportPdfUrl = period
    ? `/admin/transactions/export-pdf?period=${encodeURIComponent(period)}`
    : '/admin/transactions/export-pdf';

  const handlePeriodChange = (nextPeriod: string) => {
    router.get(
      '/admin',
      nextPeriod ? { period: nextPeriod } : {},
      { preserveState: true, preserveScroll: true },
    );
  };

  const openRevertModal = (tx: AdminSaleTransaction) => {
    setRevertingTarget({
      vehicleId: tx.vehicleId,
      vehicleLabel: tx.vehicleLabel,
      buyerName: tx.buyerName,
      dealPrice: tx.dealPrice ?? undefined,
    });
  };

  return (
    <AdminLayout>
      <Head title={`Dashboard — ${props.settings.brandName} Admin`} />

      <div className="space-y-4 sm:space-y-5">
        {/* Compact Header with Period Filter & Inline Export */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-balance text-zinc-900 dark:text-white">
              Dashboard Showroom
            </h1>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              {financialCostsEnabled
                ? 'Ringkasan omzet, profit bersih, stok siap jual, leads baru, dan riwayat transaksi.'
                : 'Ringkasan omzet, stok siap jual, leads baru, dan riwayat transaksi.'}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <select
              aria-label="Filter periode transaksi"
              value={period ?? ''}
              onChange={(e) => handlePeriodChange(e.target.value)}
              className="h-9 rounded-xl border border-zinc-300 bg-white px-2.5 text-xs font-semibold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 cursor-pointer"
            >
              <option value="">Sepanjang Masa</option>
              {availablePeriods.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            {canExportCsv && (
              <>
                <a
                  href={exportUrl}
                  className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3 text-xs font-semibold text-zinc-900 transition-colors hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/30 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800 dark:focus-visible:ring-white/30"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="sm:hidden">CSV</span>
                  <span className="hidden sm:inline">Ekspor CSV</span>
                </a>
                <a
                  href={exportPdfUrl}
                  className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0D0D0F] px-3 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/30 dark:bg-white dark:text-[#0D0D0F] dark:hover:bg-zinc-200 dark:focus-visible:ring-white/30"
                >
                  <ReceiptText className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="sm:hidden">PDF</span>
                  <span className="hidden sm:inline">Ekspor PDF</span>
                </a>
              </>
            )}
          </div>
        </div>

        {/* Hero Financial Summary Card */}
        <div className="rounded-2xl border border-zinc-800 bg-[#0D0D0F] p-4 sm:p-5 text-white shadow-xs dark:border-zinc-700/80 dark:bg-zinc-900">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Ringkasan Keuangan · {periodLabel}
            </span>
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-zinc-200 tabular-nums">
              {kpis.soldTransactionsCount} unit terjual
            </span>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:gap-4">
            <div className="min-w-0 rounded-xl border border-white/10 bg-white/5 p-3 sm:p-4">
              <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs text-zinc-300">
                <span className="truncate">Total Omzet</span>
                {showSalesSummary ? (
                  <Wallet className="h-3.5 w-3.5 shrink-0 text-zinc-300" aria-hidden="true" />
                ) : (
                  <Lock className="h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
                )}
              </div>
              <div
                className={cn(
                  'mt-1 font-display text-lg sm:text-2xl font-extrabold tabular-nums',
                  showSalesSummary ? 'text-white' : 'text-zinc-400',
                )}
              >
                {showSalesSummary ? (
                  <AnimatedNumber value={totalRevenue} formatter={formatCompactRupiah} />
                ) : (
                  'Terkunci'
                )}
              </div>
              <p className="mt-0.5 text-[10px] text-zinc-400 tabular-nums">
                {financialCostsEnabled
                  ? `Aset stok aktif ${formatCompactRupiah(kpis.totalStockValue)}`
                  : `${kpis.soldTransactionsCount} transaksi selesai`}
              </p>
            </div>

            {financialCostsEnabled ? (
              <div className="min-w-0 rounded-xl border border-white/10 bg-white/5 p-3 sm:p-4">
                <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs text-zinc-300">
                  <span className="truncate">Net Margin</span>
                  {showCosts ? (
                    <TrendingUp className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Lock className="h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
                  )}
                </div>
                <div
                  className={cn(
                    'mt-1 font-display text-lg sm:text-2xl font-extrabold tabular-nums',
                    showCosts
                      ? totalNetMargin >= 0
                        ? 'text-emerald-400'
                        : 'text-red-400'
                      : 'text-zinc-400',
                  )}
                >
                  {showCosts ? (
                    <AnimatedNumber value={totalNetMargin} formatter={formatCompactRupiah} />
                  ) : (
                    'Terkunci'
                  )}
                </div>
                {showCosts && (
                  <p className="mt-0.5 text-[10px] text-emerald-300/90 tabular-nums">
                    {totalNetMargin >= 0 ? '+' : ''}
                    {marginPercent}% dari omzet
                  </p>
                )}
              </div>
            ) : (
              <div className="min-w-0 rounded-xl border border-white/10 bg-white/5 p-3 sm:p-4">
                <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs text-zinc-300">
                  <span className="truncate">Rata-rata Deal</span>
                  {showSalesSummary ? (
                    <TrendingUp className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Lock className="h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
                  )}
                </div>
                <div
                  className={cn(
                    'mt-1 font-display text-lg sm:text-2xl font-extrabold tabular-nums',
                    showSalesSummary ? 'text-white' : 'text-zinc-400',
                  )}
                >
                  {showSalesSummary ? (
                    <AnimatedNumber value={avgDealPrice} formatter={formatCompactRupiah} />
                  ) : (
                    'Terkunci'
                  )}
                </div>
                <p className="mt-0.5 text-[10px] text-zinc-400 tabular-nums">
                  {kpis.soldTransactionsCount > 0 ? 'Per unit terjual' : 'Belum ada transaksi'}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* 4-Card 2x2 Operational Shortcuts + Financial/Sales Strip */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
          <Link
            href="/admin/inventory"
            className="group flex flex-col justify-between rounded-2xl border border-zinc-200/80 bg-white p-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.03)] transition-colors hover:border-zinc-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/25 dark:border-zinc-800 dark:bg-[#18181B] dark:hover:border-zinc-700"
          >
            <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs text-zinc-500 dark:text-zinc-400">
              <span className="font-medium leading-tight">Ready Stock</span>
              <Car className="h-3.5 w-3.5 shrink-0 text-[#16A34A]" aria-hidden="true" />
            </div>
            <div className="mt-2">
              <div className="flex items-baseline justify-between gap-1">
                <span className="font-display text-lg sm:text-2xl font-extrabold text-zinc-900 tabular-nums dark:text-white">
                  {kpis.readyVehiclesCount}
                  <span className="ml-1 text-xs font-semibold text-zinc-500">Unit</span>
                </span>
                <ArrowUpRight className="h-3.5 w-3.5 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
              </div>
              <p className="mt-0.5 text-[10px] sm:text-[11px] leading-tight text-zinc-500 tabular-nums dark:text-zinc-400">
                {kpis.comingSoonVehiclesCount} Coming · {kpis.bookedVehiclesCount} Booked
              </p>
            </div>
          </Link>

          <Link
            href="/admin/leads"
            className="group flex flex-col justify-between rounded-2xl border border-zinc-200/80 bg-white p-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.03)] transition-colors hover:border-zinc-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/25 dark:border-zinc-800 dark:bg-[#18181B] dark:hover:border-zinc-700"
          >
            <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs text-zinc-500 dark:text-zinc-400">
              <span className="font-medium leading-tight">Leads Baru</span>
              <Users className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            </div>
            <div className="mt-2">
              <div className="flex items-baseline justify-between gap-1">
                <span className="font-display text-lg sm:text-2xl font-extrabold text-zinc-900 tabular-nums dark:text-white">
                  {kpis.newLeadsCount}
                  <span className="ml-1 text-xs font-semibold text-zinc-500">Baru</span>
                </span>
                <ArrowUpRight className="h-3.5 w-3.5 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
              </div>
              <p className="mt-0.5 text-[10px] sm:text-[11px] leading-tight text-zinc-500 tabular-nums dark:text-zinc-400">
                {kpis.activeLeadsCount} lead aktif
              </p>
            </div>
          </Link>

          {financialCostsEnabled ? (
            <>
              <Card className="flex flex-col justify-between p-3.5">
                <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs text-zinc-500 dark:text-zinc-400">
                  <span className="font-medium leading-tight">HPP Unit Terjual</span>
                  {showCosts ? (
                    <Wallet className="h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
                  ) : (
                    <Lock className="h-3.5 w-3.5 shrink-0 text-zinc-400" aria-hidden="true" />
                  )}
                </div>
                <div className="mt-2">
                  <div className="font-display text-lg sm:text-2xl font-extrabold text-zinc-900 tabular-nums dark:text-white">
                    {showCosts ? (
                      <AnimatedNumber value={totalPurchaseCost} formatter={formatCompactRupiah} />
                    ) : (
                      <span className="text-zinc-400">Terkunci</span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[10px] sm:text-[11px] leading-tight text-zinc-500 dark:text-zinc-400">
                    Modal unit terjual ({periodLabel})
                  </p>
                </div>
              </Card>

              <Card className="flex flex-col justify-between p-3.5">
                <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs text-zinc-500 dark:text-zinc-400">
                  <span className="font-medium leading-tight">Rekondisi / QC</span>
                  {showCosts ? (
                    <ReceiptText className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  ) : (
                    <Lock className="h-3.5 w-3.5 shrink-0 text-zinc-400" aria-hidden="true" />
                  )}
                </div>
                <div className="mt-2">
                  <div className="font-display text-lg sm:text-2xl font-extrabold text-zinc-900 tabular-nums dark:text-white">
                    {showCosts ? (
                      <AnimatedNumber value={totalReconditioningCost} formatter={formatCompactRupiah} />
                    ) : (
                      <span className="text-zinc-400">Terkunci</span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[10px] sm:text-[11px] leading-tight text-zinc-500 dark:text-zinc-400">
                    Biaya salon & cek
                  </p>
                </div>
              </Card>
            </>
          ) : (
            <>
              <Link
                href="/admin/inventory"
                className="group flex flex-col justify-between rounded-2xl border border-zinc-200/80 bg-white p-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.03)] transition-colors hover:border-zinc-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/25 dark:border-zinc-800 dark:bg-[#18181B] dark:hover:border-zinc-700"
              >
                <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs text-zinc-500 dark:text-zinc-400">
                  <span className="font-medium leading-tight">Nilai Stok</span>
                  <Wallet className="h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
                </div>
                <div className="mt-2">
                  <div className="flex items-baseline justify-between gap-1">
                    <span className="font-display text-lg sm:text-2xl font-extrabold text-zinc-900 tabular-nums dark:text-white">
                      <AnimatedNumber value={kpis.totalStockValue} formatter={formatCompactRupiah} />
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
                  </div>
                  <p className="mt-0.5 text-[10px] sm:text-[11px] leading-tight text-zinc-500 tabular-nums dark:text-zinc-400">
                    {kpis.activeVehiclesCount} unit aktif
                  </p>
                </div>
              </Link>

              <Link
                href="/admin/analitik"
                className="group flex flex-col justify-between rounded-2xl border border-zinc-200/80 bg-white p-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.03)] transition-colors hover:border-zinc-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/25 dark:border-zinc-800 dark:bg-[#18181B] dark:hover:border-zinc-700"
              >
                <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs text-zinc-500 dark:text-zinc-400">
                  <span className="font-medium leading-tight">Unit Terjual</span>
                  <TrendingUp className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                </div>
                <div className="mt-2">
                  <div className="flex items-baseline justify-between gap-1">
                    <span className="font-display text-lg sm:text-2xl font-extrabold text-zinc-900 tabular-nums dark:text-white">
                      {kpis.soldTransactionsCount}
                      <span className="ml-1 text-xs font-semibold text-zinc-500">Unit</span>
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
                  </div>
                  <p className="mt-0.5 text-[10px] sm:text-[11px] leading-tight text-zinc-500 dark:text-zinc-400">
                    {periodLabel}
                  </p>
                </div>
              </Link>
            </>
          )}
        </div>

        {/* Mobile Segmented Control (< lg) */}
        <div
          role="tablist"
          aria-label="Pilih bagian dashboard"
          className="grid grid-cols-2 gap-1 rounded-xl border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-[#18181B] lg:hidden"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === 'history'}
            onClick={() => setMobileTab('history')}
            className={cn(
              'min-h-[40px] rounded-lg px-3 text-xs font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/30 dark:focus-visible:ring-white/30 cursor-pointer',
              mobileTab === 'history'
                ? 'bg-[#0D0D0F] text-white shadow-xs dark:bg-white dark:text-[#0D0D0F]'
                : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white',
            )}
          >
            Riwayat ({transactionsPagination.total})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === 'payment'}
            onClick={() => setMobileTab('payment')}
            className={cn(
              'min-h-[40px] rounded-lg px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/30 dark:focus-visible:ring-white/30 cursor-pointer',
              mobileTab === 'payment'
                ? 'bg-[#0D0D0F] text-white shadow-xs dark:bg-white dark:text-[#0D0D0F]'
                : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white',
            )}
          >
            Ringkasan
          </button>
        </div>

        {/* Middle Visual Insights: Payment Breakdown + Top Selling Models */}
        <div
          className={cn(
            'grid gap-4 lg:grid-cols-12 sm:gap-5',
            mobileTab === 'payment' ? 'grid' : 'hidden lg:grid',
          )}
        >
          <Card className="p-4 sm:p-5 lg:col-span-5">
            <h2 className="font-display text-sm sm:text-base font-bold text-zinc-900 dark:text-white">
              Komposisi Pembayaran
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Persentase nilai transaksi per metode bayar
            </p>

            {paymentBreakdown.length === 0 ? (
              <div className="mt-6 rounded-xl border border-dashed border-zinc-200 py-10 text-center text-xs text-zinc-400 dark:border-zinc-800">
                Belum ada data komposisi pembayaran.
              </div>
            ) : (
              <>
                <div className="mt-3.5 flex h-2.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                  {paymentBreakdown.map((item, idx) => (
                    <div
                      key={item.name}
                      style={{
                        width: `${item.pct}%`,
                        backgroundColor: PIE_COLORS[idx % PIE_COLORS.length],
                      }}
                      title={`${item.name}: ${item.pct}%`}
                    />
                  ))}
                </div>

                <div className="mt-3 h-44 sm:h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={paymentBreakdown}
                        dataKey="value"
                        nameKey="name"
                        startAngle={90}
                        endAngle={-270}
                        innerRadius={48}
                        outerRadius={74}
                        paddingAngle={4}
                      >
                        {paymentBreakdown.map((entry, idx) => (
                          <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(val: number) => formatRupiah(val)} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="mt-2 space-y-2 text-xs">
                  {paymentBreakdown.map((item, idx) => (
                    <div
                      key={item.name}
                      className="flex items-center justify-between gap-2 rounded-xl bg-zinc-50 px-3 py-2 dark:bg-zinc-900/70"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                          aria-hidden="true"
                        />
                        <span className="truncate font-medium text-zinc-700 dark:text-zinc-200">
                          {item.name}
                        </span>
                      </span>
                      <span className="shrink-0 font-bold text-zinc-900 tabular-nums dark:text-white">
                        {formatCompactRupiah(item.value)}{' '}
                        <span className="text-[11px] font-medium text-zinc-500">({item.pct}%)</span>
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </Card>

          <Card className="flex flex-col justify-between p-4 sm:p-5 lg:col-span-7">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-display text-sm sm:text-base font-bold text-zinc-900 dark:text-white">
                    Model Terlaris &amp; Status Stok
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Perbandingan penjualan terbanyak vs stok READY ({periodLabel})
                  </p>
                </div>
                <Link
                  href="/admin/analitik"
                  className="inline-flex shrink-0 items-center gap-0.5 text-xs font-semibold text-zinc-600 transition-colors hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/30 dark:text-zinc-400 dark:hover:text-white dark:focus-visible:ring-white/30"
                >
                  <span>Analitik</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              {topSellingModels.length === 0 ? (
                <div className="mt-6 rounded-xl border border-dashed border-zinc-200 py-10 text-center text-xs text-zinc-400 dark:border-zinc-800">
                  Belum ada penjualan pada periode ini.
                </div>
              ) : (
                (() => {
                  const maxSold = Math.max(...topSellingModels.map((m) => m.soldCount), 1);
                  const restockCount = topSellingModels.filter((m) => m.readyCount === 0).length;
                  return (
                    <>
                      <div className="mt-4 space-y-2.5">
                        {topSellingModels.map((item, idx) => {
                          const needsRestock = item.readyCount === 0;
                          const lowStock = item.readyCount === 1;
                          const barWidth = Math.max(12, Math.round((item.soldCount / maxSold) * 100));
                          return (
                            <Link
                              key={`${item.brand}-${item.model}`}
                              href="/admin/inventory"
                              className="group block rounded-xl bg-zinc-50 px-3.5 py-2.5 transition-colors hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/25 dark:bg-zinc-900/70 dark:hover:bg-zinc-800/80 dark:focus-visible:ring-white/25"
                            >
                              <div className="flex items-center justify-between gap-2.5">
                                <div className="flex min-w-0 items-center gap-2">
                                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-white text-[10px] font-bold text-zinc-700 ring-1 ring-zinc-200/80 tabular-nums dark:bg-zinc-800 dark:text-zinc-200 dark:ring-zinc-700">
                                    {idx + 1}
                                  </span>
                                  <span className="truncate text-xs sm:text-sm font-semibold text-zinc-900 dark:text-white">
                                    {item.label}
                                  </span>
                                </div>
                                <div className="flex shrink-0 items-center gap-2">
                                  <span className="text-xs font-bold text-zinc-900 tabular-nums dark:text-white">
                                    {item.soldCount} terjual
                                  </span>
                                  <span
                                    className={cn(
                                      'rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums',
                                      needsRestock
                                        ? 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300'
                                        : lowStock
                                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
                                          : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
                                    )}
                                  >
                                    {needsRestock ? '0 Ready · Restock' : `${item.readyCount} Ready`}
                                  </span>
                                </div>
                              </div>
                              <div className="mt-2 flex items-center gap-3">
                                <div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-200/80 dark:bg-zinc-800">
                                  <div
                                    className={cn(
                                      'h-full rounded-full transition-all',
                                      needsRestock
                                        ? 'bg-red-500 dark:bg-red-400'
                                        : 'bg-[#0D0D0F] dark:bg-zinc-100',
                                    )}
                                    style={{ width: `${barWidth}%` }}
                                  />
                                </div>
                                <span className="shrink-0 text-[10px] font-medium text-zinc-500 tabular-nums dark:text-zinc-400">
                                  rata-rata {item.avgDays} hr
                                </span>
                              </div>
                            </Link>
                          );
                        })}
                      </div>

                      {restockCount > 0 && (
                        <div className="mt-3.5 flex items-center justify-between gap-2 rounded-xl border border-red-200/80 bg-red-50/70 px-3 py-2 text-[11px] text-red-800 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300">
                          <span className="font-medium">
                            {restockCount} model terlaris sedang kosong stok READY — prioritas kulakan.
                          </span>
                          <Link
                            href="/admin/inventory"
                            className="shrink-0 font-semibold underline underline-offset-2 hover:text-red-950 dark:hover:text-red-200"
                          >
                            Cek Stok
                          </Link>
                        </div>
                      )}
                    </>
                  );
                })()
              )}
            </div>
          </Card>
        </div>

        {/* Bottom Full-Width Transaction History */}
        <div className={cn(mobileTab === 'history' ? 'block' : 'hidden lg:block')}>
            {/* Mobile Grouped-by-Month Compact Ledger (< md) */}
            <div className="space-y-4 md:hidden">
              {transactionsByMonth.length === 0 ? (
                <Card className="py-10 text-center text-xs text-zinc-400">
                  Belum ada transaksi terjual.
                </Card>
              ) : (
                transactionsByMonth.map((group) => (
                  <section key={group.key} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 px-1 text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      <span>{group.label}</span>
                      <span className="tabular-nums font-semibold normal-case">
                        {group.items.length} unit
                        {showSalesSummary ? ` · ${formatCompactRupiah(group.totalRevenue)}` : ''}
                      </span>
                    </div>

                    <Card className="divide-y divide-zinc-100 overflow-hidden dark:divide-zinc-800/80">
                      {group.items.map((t) => {
                        const isOpen = expandedTxId === t.id;
                        const netMargin = t.netMargin ?? 0;
                        return (
                          <div key={t.id}>
                            <button
                              type="button"
                              onClick={() => setExpandedTxId(isOpen ? null : t.id)}
                              aria-expanded={isOpen}
                              className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-zinc-50/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0D0D0F]/20 dark:hover:bg-zinc-800/40 dark:focus-visible:ring-white/20 cursor-pointer"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="truncate font-display text-xs font-bold text-zinc-900 dark:text-white">
                                  {t.vehicleLabel}
                                </p>
                                <p className="mt-0.5 truncate text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400">
                                  {formatDateShort(t.soldAt).slice(0, 6)} · {t.paymentMethod}
                                  {t.leasingPartner ? ` (${t.leasingPartner})` : ''}
                                </p>
                              </div>

                              <div className="flex shrink-0 items-center gap-2 text-right tabular-nums">
                                <div>
                                  <p className="font-display text-xs font-extrabold text-zinc-900 dark:text-white">
                                    {t.dealPrice !== null ? formatCompactRupiah(t.dealPrice) : 'Terkunci'}
                                  </p>
                                  {showCosts && t.netMargin !== null && (
                                    <p
                                      className={cn(
                                        'text-[11px] font-bold',
                                        netMargin >= 0
                                          ? 'text-[#16A34A] dark:text-emerald-400'
                                          : 'text-[#DC2626] dark:text-red-400',
                                      )}
                                    >
                                      {netMargin >= 0 ? '+' : ''}
                                      {formatCompactRupiah(netMargin)}
                                    </p>
                                  )}
                                </div>
                                <ChevronDown
                                  className={cn(
                                    'h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-150',
                                    isOpen && 'rotate-180',
                                  )}
                                  aria-hidden="true"
                                />
                              </div>
                            </button>

                            {isOpen && (
                              <div className="space-y-1.5 border-t border-zinc-100 bg-zinc-50/80 px-3.5 py-2.5 text-[11px] dark:border-zinc-800/80 dark:bg-zinc-900/60">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-zinc-500 dark:text-zinc-400">Pembeli</span>
                                  <span className="truncate font-semibold text-zinc-900 dark:text-white">
                                    {t.buyerName}
                                    {t.buyerPhone ? ` · ${t.buyerPhone}` : ''}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-2 tabular-nums">
                                  <span className="text-zinc-500 dark:text-zinc-400">Harga Deal Final</span>
                                  <span className="font-bold text-zinc-900 dark:text-white">
                                    {t.dealPrice !== null ? formatRupiah(t.dealPrice) : 'Terkunci'}
                                  </span>
                                </div>
                                {showCosts && t.purchaseCost !== null && t.reconditioningCost !== null && t.netMargin !== null && (
                                  <>
                                    <div className="flex items-center justify-between gap-2 tabular-nums">
                                      <span className="text-zinc-500 dark:text-zinc-400">HPP + Salon/QC</span>
                                      <span className="font-medium text-zinc-700 dark:text-zinc-300">
                                        {formatRupiah(t.purchaseCost)} + {formatCompactRupiah(t.reconditioningCost)}
                                      </span>
                                    </div>
                                    <div className="flex items-center justify-between gap-2 border-t border-zinc-200/70 pt-1.5 tabular-nums dark:border-zinc-800">
                                      <span className="font-medium text-zinc-600 dark:text-zinc-300">Net Margin</span>
                                      <span
                                        className={cn(
                                          'font-bold',
                                          netMargin >= 0
                                            ? 'text-[#16A34A] dark:text-emerald-400'
                                            : 'text-[#DC2626] dark:text-red-400',
                                        )}
                                      >
                                        {netMargin >= 0 ? '+' : ''}
                                        {formatRupiah(netMargin)}
                                      </span>
                                    </div>
                                  </>
                                )}
                                {canManageTransactions && (
                                  <div className="grid grid-cols-2 gap-2 border-t border-zinc-200/70 pt-2 dark:border-zinc-800">
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="h-8 w-full text-[11px]"
                                      onClick={() => setEditingTx(t)}
                                    >
                                      <Pencil className="h-3 w-3" aria-hidden="true" /> Edit Transaksi
                                    </Button>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="h-8 w-full border-red-200 text-[11px] text-[#DC2626] hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
                                      onClick={() => openRevertModal(t)}
                                    >
                                      <RotateCcw className="h-3 w-3" aria-hidden="true" /> Batalkan SOLD
                                    </Button>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </Card>
                  </section>
                ))
              )}
            </div>

            {/* Desktop Transaction Table (md+) */}
            <Card className="hidden overflow-hidden md:block">
              <div className="flex items-center justify-between gap-2 border-b border-zinc-100 px-5 py-4 dark:border-zinc-800">
                <h2 className="font-display text-base font-bold text-zinc-900 dark:text-white">
                  Riwayat Transaksi Penjualan
                </h2>
                <span className="text-xs font-semibold text-zinc-500 tabular-nums">
                  {transactionsPagination.total} unit
                </span>
              </div>
              {transactions.length === 0 ? (
                <div className="py-12 text-center text-xs text-zinc-400">
                  Belum ada transaksi terjual.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left text-xs">
                    <thead className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
                      <tr>
                        <th className="px-4 py-3 font-semibold text-zinc-500">Tanggal</th>
                        <th className="px-4 py-3 font-semibold text-zinc-500">Unit & Pembeli</th>
                        <th className="px-4 py-3 font-semibold text-zinc-500">Pembayaran</th>
                        <th className="px-4 py-3 font-semibold text-zinc-500">Harga Deal</th>
                        {showCosts && <th className="px-4 py-3 font-semibold text-zinc-500">HPP + Salon</th>}
                        {showCosts && <th className="px-4 py-3 font-semibold text-zinc-500">Net Margin</th>}
                        <th className="w-10 px-3 py-3 text-right font-semibold text-zinc-500">
                          <span className="sr-only">Detail</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                      {transactions.map((t) => {
                        const isOpen = expandedTxId === t.id;
                        const netMargin = t.netMargin ?? 0;
                        return (
                          <Fragment key={t.id}>
                            <tr
                              onClick={() => setExpandedTxId(isOpen ? null : t.id)}
                              className="cursor-pointer transition-colors hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40"
                            >
                              <td className="px-4 py-3 text-zinc-500 tabular-nums">
                                {formatDateShort(t.soldAt)}
                              </td>
                              <td className="px-4 py-3">
                                <p className="font-semibold text-zinc-900 dark:text-white">
                                  {t.vehicleLabel}
                                </p>
                                <p className="text-[11px] text-zinc-500">Pembeli: {t.buyerName}</p>
                              </td>
                              <td className="px-4 py-3">
                                <span className="font-medium">{t.paymentMethod}</span>
                                {t.leasingPartner && (
                                  <span className="block text-[10px] text-zinc-500">
                                    {t.leasingPartner}
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3 font-bold tabular-nums">
                                {t.dealPrice !== null ? formatRupiah(t.dealPrice) : 'Terkunci'}
                              </td>
                              {showCosts && (
                                <td className="px-4 py-3 text-zinc-500 tabular-nums">
                                  {formatRupiah((t.purchaseCost ?? 0) + (t.reconditioningCost ?? 0))}
                                </td>
                              )}
                              {showCosts && (
                                <td
                                  className={`px-4 py-3 font-bold tabular-nums ${
                                    netMargin >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                                  }`}
                                >
                                  {formatRupiah(netMargin)}
                                </td>
                              )}
                              <td className="px-3 py-3 text-right">
                                <button
                                  type="button"
                                  aria-expanded={isOpen}
                                  aria-label={`Tampilkan aksi untuk ${t.vehicleLabel}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setExpandedTxId(isOpen ? null : t.id);
                                  }}
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                                >
                                  <ChevronDown
                                    className={cn(
                                      'h-4 w-4 transition-transform duration-150',
                                      isOpen && 'rotate-180',
                                    )}
                                    aria-hidden="true"
                                  />
                                </button>
                              </td>
                            </tr>
                            {isOpen && (
                              <tr className="bg-zinc-50/80 dark:bg-zinc-900/60">
                                <td colSpan={desktopColCount} className="px-4 py-3">
                                  <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div className="min-w-0 flex-1 space-y-1 text-[11px] text-zinc-600 dark:text-zinc-300">
                                      <p>
                                        <span className="font-semibold text-zinc-900 dark:text-white">
                                          {t.buyerName}
                                        </span>
                                        {t.buyerPhone ? ` · ${t.buyerPhone}` : ''}
                                        {' · '}Terjual dalam {t.daysToSell} hari
                                      </p>
                                      {t.buyerQuote && (
                                        <p className="italic text-zinc-500 dark:text-zinc-400">
                                          “{t.buyerQuote}”
                                        </p>
                                      )}
                                    </div>
                                    <div className="flex shrink-0 items-center gap-2">
                                      <Link
                                        href={`/admin/inventory/${t.vehicleId}`}
                                        className="inline-flex h-8 items-center gap-1 rounded-xl border border-zinc-200 bg-white px-2.5 text-[11px] font-semibold text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                                      >
                                        Detail Unit
                                      </Link>
                                      {canManageTransactions && (
                                        <>
                                          <Button
                                            variant="outline"
                                            size="sm"
                                            className="h-8 px-2.5 text-[11px]"
                                            onClick={() => setEditingTx(t)}
                                          >
                                            <Pencil className="h-3 w-3" aria-hidden="true" /> Edit Transaksi
                                          </Button>
                                          <Button
                                            variant="outline"
                                            size="sm"
                                            className="h-8 border-red-200 px-2.5 text-[11px] text-[#DC2626] hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
                                            onClick={() => openRevertModal(t)}
                                          >
                                            <RotateCcw className="h-3 w-3" aria-hidden="true" /> Batalkan SOLD
                                          </Button>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            {/* Server-side Pagination Controls */}
            {transactionsPagination.lastPage > 1 && (
              <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-zinc-200/80 bg-white px-3.5 py-2.5 text-xs dark:border-zinc-800 dark:bg-[#18181B]">
                <span className="text-zinc-500 tabular-nums dark:text-zinc-400">
                  Halaman {transactionsPagination.currentPage} dari {transactionsPagination.lastPage} ({transactionsPagination.total} transaksi)
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!transactionsPagination.prevPageUrl}
                    onClick={() =>
                      transactionsPagination.prevPageUrl &&
                      router.visit(transactionsPagination.prevPageUrl, { preserveScroll: true })
                    }
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" /> Sebelumnya
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!transactionsPagination.nextPageUrl}
                    onClick={() =>
                      transactionsPagination.nextPageUrl &&
                      router.visit(transactionsPagination.nextPageUrl, { preserveScroll: true })
                    }
                  >
                    Berikutnya <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            )}
        </div>

        {/* Transaction Edit & Audit-Safe Revert Modals */}
        <TransactionEditModal
          transaction={editingTx}
          onClose={() => setEditingTx(null)}
          canViewFinancials={showCosts}
        />
        <RevertSoldModal
          target={revertingTarget}
          onClose={() => setRevertingTarget(null)}
        />
      </div>
    </AdminLayout>
  );
}

export default AdminDashboardPage;
