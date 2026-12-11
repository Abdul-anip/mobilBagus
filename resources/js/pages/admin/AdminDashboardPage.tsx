import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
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
  Download,
  Lock,
  ReceiptText,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  canViewFinancialCosts,
  cn,
  formatCompactRupiah,
  formatDateShort,
  formatRupiah,
} from '../../lib/format';
import { useShowroom } from '../../store/ShowroomContext';
import { Button, Card } from '../../components/ui/primitives';
import { AnimatedNumber } from '../../components/shared/AnimatedNumber';

const PIE_COLORS = ['#0D0D0F', '#16A34A', '#2563EB'];
const MONTH_FMT = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' });

type DashboardTab = 'history' | 'payment';

export function AdminDashboardPage() {
  const { state, selectors } = useShowroom();
  const [mobileTab, setMobileTab] = useState<DashboardTab>('history');
  const [expandedTxId, setExpandedTxId] = useState<string | null>(null);
  const showCosts = canViewFinancialCosts(state.activeRole);

  const newLeadsCount = useMemo(
    () => state.leads.filter((l) => l.stage === 'new').length,
    [state.leads],
  );

  const marginPercent =
    selectors.totalRevenue > 0
      ? ((selectors.totalNetMargin / selectors.totalRevenue) * 100).toFixed(1).replace('.', ',')
      : '0';

  const transactionsByMonth = useMemo(() => {
    const sorted = [...state.transactions].sort(
      (a, b) => new Date(b.soldAt).getTime() - new Date(a.soldAt).getTime(),
    );
    const groups = new Map<
      string,
      { key: string; label: string; totalRevenue: number; items: typeof sorted }
    >();
    for (const tx of sorted) {
      const d = new Date(tx.soldAt);
      const valid = !Number.isNaN(d.getTime());
      const key = valid ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` : 'other';
      const label = valid ? MONTH_FMT.format(d) : 'Lainnya';
      const cur = groups.get(key) ?? { key, label, totalRevenue: 0, items: [] };
      cur.totalRevenue += tx.dealPrice;
      cur.items.push(tx);
      groups.set(key, cur);
    }
    return Array.from(groups.values());
  }, [state.transactions]);

  const paymentBreakdown = useMemo(() => {
    const map = new Map<string, number>([
      ['Cash', 0],
      ['Kredit', 0],
      ['Tukar Tambah', 0],
    ]);
    for (const trx of state.transactions) {
      map.set(trx.paymentMethod, (map.get(trx.paymentMethod) ?? 0) + trx.dealPrice);
    }
    const items = Array.from(map.entries())
      .map(([name, value]) => ({ name, value }))
      .filter((d) => d.value > 0)
      .sort((a, b) => b.value - a.value);
    const total = items.reduce((sum, item) => sum + item.value, 0) || 1;
    return items.map((item) => ({
      ...item,
      pct: Math.round((item.value / total) * 100),
    }));
  }, [state.transactions]);

  const handleExportCsv = () => {
    const headers = showCosts
      ? ['Tanggal', 'Unit', 'Pembeli', 'Metode', 'Leasing', 'Harga Deal', 'HPP', 'Rekondisi', 'Net Margin']
      : ['Tanggal', 'Unit', 'Pembeli', 'Metode', 'Leasing', 'Harga Deal'];

    const escapeCsv = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
    const rows = state.transactions.map((t) =>
      showCosts
        ? [
            escapeCsv(formatDateShort(t.soldAt)),
            escapeCsv(t.vehicleLabel),
            escapeCsv(t.buyerName),
            escapeCsv(t.paymentMethod),
            escapeCsv(t.leasingPartner ?? '-'),
            t.dealPrice,
            t.purchaseCost,
            t.reconditioningCost,
            t.netMargin,
          ]
        : [
            escapeCsv(formatDateShort(t.soldAt)),
            escapeCsv(t.vehicleLabel),
            escapeCsv(t.buyerName),
            escapeCsv(t.paymentMethod),
            escapeCsv(t.leasingPartner ?? '-'),
            t.dealPrice,
          ],
    );

    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'mobilbagus-padang-transaksi.csv';
    link.click();
    URL.revokeObjectURL(url);
    toast.success('Laporan transaksi CSV berhasil diunduh.');
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Compact Header with Inline Export */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-xl sm:text-2xl font-extrabold text-balance text-zinc-900 dark:text-white">
            Dashboard Showroom
          </h1>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            Ringkasan omzet, profit bersih, stok siap jual, leads baru, dan riwayat transaksi.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={handleExportCsv}
          className="h-9 shrink-0 px-3 text-xs"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="sm:hidden">CSV</span>
          <span className="hidden sm:inline">Ekspor CSV</span>
        </Button>
      </div>

      {/* Hero Financial Summary Card */}
      <div className="rounded-2xl border border-zinc-800 bg-[#0D0D0F] p-4 sm:p-5 text-white shadow-xs dark:border-zinc-700/80 dark:bg-zinc-900">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Ringkasan Keuangan
          </span>
          <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-zinc-200 tabular-nums">
            {state.transactions.length} unit terjual
          </span>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:gap-4">
          <div className="min-w-0 rounded-xl border border-white/10 bg-white/5 p-3 sm:p-4">
            <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs text-zinc-300">
              <span className="truncate">Total Omzet</span>
              <Wallet className="h-3.5 w-3.5 shrink-0 text-zinc-300" aria-hidden="true" />
            </div>
            <div className="mt-1 font-display text-lg sm:text-2xl font-extrabold text-white tabular-nums">
              <AnimatedNumber value={selectors.totalRevenue} formatter={formatCompactRupiah} />
            </div>
            <p className="mt-0.5 text-[10px] text-zinc-400 tabular-nums">
              Aset stok {formatCompactRupiah(selectors.totalStockValue)}
            </p>
          </div>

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
                  ? selectors.totalNetMargin >= 0
                    ? 'text-emerald-400'
                    : 'text-red-400'
                  : 'text-zinc-400',
              )}
            >
              {showCosts ? (
                <AnimatedNumber value={selectors.totalNetMargin} formatter={formatCompactRupiah} />
              ) : (
                'Terkunci'
              )}
            </div>
            {showCosts && (
              <p className="mt-0.5 text-[10px] text-emerald-300/90 tabular-nums">
                {selectors.totalNetMargin >= 0 ? '+' : ''}
                {marginPercent}% dari omzet
              </p>
            )}
          </div>
        </div>
      </div>

      {/* 4-Card 2x2 Operational Shortcuts + Cost Base Strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
        <Link
          to="/admin/inventory"
          className="group flex flex-col justify-between rounded-2xl border border-zinc-200/80 bg-white p-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.03)] transition-colors hover:border-zinc-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/25 dark:border-zinc-800 dark:bg-[#18181B] dark:hover:border-zinc-700"
        >
          <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs text-zinc-500 dark:text-zinc-400">
            <span className="font-medium leading-tight">Ready Stock</span>
            <Car className="h-3.5 w-3.5 shrink-0 text-[#16A34A]" aria-hidden="true" />
          </div>
          <div className="mt-2">
            <div className="flex items-baseline justify-between gap-1">
              <span className="font-display text-lg sm:text-2xl font-extrabold text-zinc-900 tabular-nums dark:text-white">
                {selectors.readyVehicles.length}
                <span className="ml-1 text-xs font-semibold text-zinc-500">Unit</span>
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
            </div>
            <p className="mt-0.5 text-[10px] sm:text-[11px] leading-tight text-zinc-500 tabular-nums dark:text-zinc-400">
              {selectors.comingSoonVehicles.length} Coming · {selectors.bookedVehicles.length} Booked
            </p>
          </div>
        </Link>

        <Link
          to="/admin/leads"
          className="group flex flex-col justify-between rounded-2xl border border-zinc-200/80 bg-white p-3.5 shadow-[0_1px_2px_rgba(16,24,40,0.03)] transition-colors hover:border-zinc-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/25 dark:border-zinc-800 dark:bg-[#18181B] dark:hover:border-zinc-700"
        >
          <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs text-zinc-500 dark:text-zinc-400">
            <span className="font-medium leading-tight">Leads Baru</span>
            <Users className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
          </div>
          <div className="mt-2">
            <div className="flex items-baseline justify-between gap-1">
              <span className="font-display text-lg sm:text-2xl font-extrabold text-zinc-900 tabular-nums dark:text-white">
                {newLeadsCount}
                <span className="ml-1 text-xs font-semibold text-zinc-500">Baru</span>
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
            </div>
            <p className="mt-0.5 text-[10px] sm:text-[11px] leading-tight text-zinc-500 tabular-nums dark:text-zinc-400">
              {selectors.activeLeadsCount} lead aktif
            </p>
          </div>
        </Link>

        <Card className="flex flex-col justify-between p-3.5">
          <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs text-zinc-500 dark:text-zinc-400">
            <span className="font-medium leading-tight">Modal / HPP</span>
            {showCosts ? (
              <Wallet className="h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
            ) : (
              <Lock className="h-3.5 w-3.5 shrink-0 text-zinc-400" aria-hidden="true" />
            )}
          </div>
          <div className="mt-2">
            <div className="font-display text-lg sm:text-2xl font-extrabold text-zinc-900 tabular-nums dark:text-white">
              {showCosts ? (
                <AnimatedNumber value={selectors.totalPurchaseCost} formatter={formatCompactRupiah} />
              ) : (
                <span className="text-zinc-400">Terkunci</span>
              )}
            </div>
            <p className="mt-0.5 text-[10px] sm:text-[11px] leading-tight text-zinc-500 dark:text-zinc-400">
              Internal pemilik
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
                <AnimatedNumber value={selectors.totalReconditioningCost} formatter={formatCompactRupiah} />
              ) : (
                <span className="text-zinc-400">Terkunci</span>
              )}
            </div>
            <p className="mt-0.5 text-[10px] sm:text-[11px] leading-tight text-zinc-500 dark:text-zinc-400">
              Biaya salon & cek
            </p>
          </div>
        </Card>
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
          Riwayat ({state.transactions.length})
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
          Metode Bayar
        </button>
      </div>

      {/* Payment Breakdown + Grouped Transaction History */}
      <div className="grid gap-4 lg:grid-cols-12 sm:gap-5">
        <Card
          className={cn(
            'p-4 sm:p-5 lg:col-span-4',
            mobileTab === 'payment' ? 'block' : 'hidden lg:block',
          )}
        >
          <h2 className="font-display text-sm sm:text-base font-bold text-zinc-900 dark:text-white">
            Komposisi Pembayaran
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Persentase nilai transaksi per metode bayar
          </p>

          {paymentBreakdown.length > 0 && (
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
          )}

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
                  <span className="truncate font-medium text-zinc-700 dark:text-zinc-200">{item.name}</span>
                </span>
                <span className="shrink-0 font-bold text-zinc-900 tabular-nums dark:text-white">
                  {formatCompactRupiah(item.value)}{' '}
                  <span className="text-[11px] font-medium text-zinc-500">({item.pct}%)</span>
                </span>
              </div>
            ))}
          </div>
        </Card>

        {/* Transaction History */}
        <div
          className={cn(
            'lg:col-span-8',
            mobileTab === 'history' ? 'block' : 'hidden lg:block',
          )}
        >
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
                      {group.items.length} unit · {formatCompactRupiah(group.totalRevenue)}
                    </span>
                  </div>

                  <Card className="divide-y divide-zinc-100 overflow-hidden dark:divide-zinc-800/80">
                    {group.items.map((t) => {
                      const isOpen = expandedTxId === t.id;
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
                                  {formatCompactRupiah(t.dealPrice)}
                                </p>
                                {showCosts && (
                                  <p
                                    className={cn(
                                      'text-[11px] font-bold',
                                      t.netMargin >= 0
                                        ? 'text-[#16A34A] dark:text-emerald-400'
                                        : 'text-[#DC2626] dark:text-red-400',
                                    )}
                                  >
                                    {t.netMargin >= 0 ? '+' : ''}
                                    {formatCompactRupiah(t.netMargin)}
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
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2 tabular-nums">
                                <span className="text-zinc-500 dark:text-zinc-400">Harga Deal Final</span>
                                <span className="font-bold text-zinc-900 dark:text-white">
                                  {formatRupiah(t.dealPrice)}
                                </span>
                              </div>
                              {showCosts && (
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
                                        t.netMargin >= 0
                                          ? 'text-[#16A34A] dark:text-emerald-400'
                                          : 'text-[#DC2626] dark:text-red-400',
                                      )}
                                    >
                                      {t.netMargin >= 0 ? '+' : ''}
                                      {formatRupiah(t.netMargin)}
                                    </span>
                                  </div>
                                </>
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
                {state.transactions.length} unit
              </span>
            </div>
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
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {state.transactions.map((t) => (
                    <tr key={t.id}>
                      <td className="px-4 py-3 text-zinc-500 tabular-nums">{formatDateShort(t.soldAt)}</td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-zinc-900 dark:text-white">{t.vehicleLabel}</p>
                        <p className="text-[11px] text-zinc-500">Pembeli: {t.buyerName}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-medium">{t.paymentMethod}</span>
                        {t.leasingPartner && (
                          <span className="block text-[10px] text-zinc-500">{t.leasingPartner}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-bold tabular-nums">{formatRupiah(t.dealPrice)}</td>
                      {showCosts && (
                        <td className="px-4 py-3 text-zinc-500 tabular-nums">
                          {formatRupiah(t.purchaseCost + t.reconditioningCost)}
                        </td>
                      )}
                      {showCosts && (
                        <td
                          className={`px-4 py-3 font-bold tabular-nums ${
                            t.netMargin >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'
                          }`}
                        >
                          {formatRupiah(t.netMargin)}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
