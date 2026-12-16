import { useState } from 'react';
import { Head, router } from '@inertiajs/react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Calendar, Clock, Flame, MousePointerClick, TrendingUp, Users } from 'lucide-react';
import { cn } from '../../lib/format';
import type {
  AnalyticsLeadChannel,
  AnalyticsPeriodOption,
  AnalyticsTopModel,
  AnalyticsVehicleClicks,
} from '../../types/showroom';
import { AdminLayout } from '../../layouts/AdminLayout';
import { Card, Select } from '../../components/ui/primitives';

type AnalyticsTab = 'clicks' | 'sources' | 'ranking';

const TABS: Array<{ id: AnalyticsTab; label: string }> = [
  { id: 'clicks', label: 'Kunjungan' },
  { id: 'sources', label: 'Sumber Leads' },
  { id: 'ranking', label: 'Terlaris' },
];

interface AdminAnalyticsPageProps {
  period: string | null;
  periodLabel: string;
  availablePeriods: AnalyticsPeriodOption[];
  avgDaysToSell: number;
  soldCount: number;
  totalLeads: number;
  activeVehiclesCount: number;
  activeClicks: number;
  soldClicks: number;
  totalClicks: number;
  topModels: AnalyticsTopModel[];
  clicksByVehicle: AnalyticsVehicleClicks[];
  leadsByChannel: AnalyticsLeadChannel[];
}

export function AdminAnalyticsPage({
  period,
  periodLabel,
  availablePeriods,
  avgDaysToSell,
  soldCount,
  totalLeads,
  activeVehiclesCount,
  activeClicks,
  soldClicks,
  totalClicks,
  topModels,
  clicksByVehicle,
  leadsByChannel,
}: AdminAnalyticsPageProps) {
  const [mobileTab, setMobileTab] = useState<AnalyticsTab>('clicks');

  const maxClicks = clicksByVehicle[0]?.clicks ?? 1;
  const topWinner = topModels[0];

  const handlePeriodChange = (next: string) => {
    router.get('/admin/analitik', next ? { period: next } : {}, {
      preserveState: true,
      preserveScroll: true,
    });
  };

  const chartHeight = Math.max(160, leadsByChannel.length * 42 + 24);

  return (
    <AdminLayout>
      <Head title={`Analitik (${periodLabel}) — MOBILBAGUS Admin`} />
      <div className="space-y-4 sm:space-y-5">
        {/* Header + Period Filter */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-xl sm:text-2xl font-extrabold text-balance text-zinc-900 dark:text-white">
                Laporan & Analitik Showroom
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                <Calendar className="h-3 w-3" aria-hidden="true" />
                {periodLabel}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              Performa penjualan, lama terjual, kunjungan unik unit, dan konversi sumber leads.
            </p>
          </div>

          <div className="flex items-center gap-2 sm:shrink-0">
            <label htmlFor="analytics-period" className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Periode
            </label>
            <Select
              id="analytics-period"
              value={period ?? ''}
              onChange={(e) => handlePeriodChange(e.target.value)}
              className="w-44"
            >
              <option value="">Sepanjang Masa</option>
              {availablePeriods.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {/* Top Executive Hierarchy: Spotlight Winner + 3-Metric Numeric Strip */}
        <div className="grid gap-3 lg:grid-cols-12 sm:gap-4">
          {/* Best-Selling Spotlight Card */}
          <div className="rounded-2xl border border-zinc-800 bg-[#0D0D0F] p-4 sm:p-5 text-white shadow-xs lg:col-span-5 dark:border-zinc-700/80 dark:bg-zinc-900">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                <Flame className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Model Paling Laku · {periodLabel}
              </span>
              {topWinner && (
                <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 tabular-nums">
                  {topWinner.avgDays} hr terjual
                </span>
              )}
            </div>
            <p className="mt-2 font-display text-base sm:text-lg font-extrabold leading-snug text-white">
              {topWinner?.label ?? 'Belum ada unit terjual'}
            </p>
            <p className="mt-1 text-xs text-zinc-400 tabular-nums">
              {topWinner
                ? `${topWinner.sold} unit terjual dari total ${soldCount} transaksi (${periodLabel})`
                : `Belum ada transaksi terjual pada periode ${periodLabel}.`}
            </p>
          </div>

          {/* Equal-Height 3-Column Numeric KPI Strip */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3 lg:col-span-7">
            <Card className="flex flex-col justify-between p-3 sm:p-4">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] sm:text-xs font-medium leading-tight text-zinc-500 dark:text-zinc-400">
                  Lama Jual
                </span>
                <Clock className="hidden sm:block h-4 w-4 shrink-0 text-zinc-700 dark:text-zinc-300" aria-hidden="true" />
              </div>
              <div className="mt-2">
                <p className="font-display text-lg sm:text-2xl font-extrabold text-zinc-900 tabular-nums dark:text-white">
                  {avgDaysToSell}
                  <span className="ml-0.5 text-xs font-semibold text-zinc-500">hr</span>
                </p>
                <p className="mt-0.5 text-[10px] sm:text-[11px] leading-tight text-emerald-700 dark:text-emerald-400 tabular-nums">
                  Rata-rata · {soldCount} terjual
                </p>
              </div>
            </Card>

            <Card className="flex flex-col justify-between p-3 sm:p-4">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] sm:text-xs font-medium leading-tight text-zinc-500 dark:text-zinc-400">
                  Kunjungan Unik
                </span>
                <MousePointerClick className="hidden sm:block h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              </div>
              <div className="mt-2">
                <p className="font-display text-lg sm:text-2xl font-extrabold text-zinc-900 tabular-nums dark:text-white">
                  {totalClicks}
                </p>
                <p className="mt-0.5 text-[10px] sm:text-[11px] leading-tight text-zinc-500 dark:text-zinc-400 tabular-nums">
                  {activeVehiclesCount} unit aktif
                </p>
                <p className="mt-0.5 text-[10px] leading-tight text-zinc-400 dark:text-zinc-500 tabular-nums">
                  Aktif {activeClicks} · Terjual {soldClicks}
                </p>
              </div>
            </Card>

            <Card className="flex flex-col justify-between p-3 sm:p-4">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] sm:text-xs font-medium leading-tight text-zinc-500 dark:text-zinc-400">
                  Total Leads
                </span>
                <Users className="hidden sm:block h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              </div>
              <div className="mt-2">
                <p className="font-display text-lg sm:text-2xl font-extrabold text-zinc-900 tabular-nums dark:text-white">
                  {totalLeads}
                </p>
                <p className="mt-0.5 text-[10px] sm:text-[11px] leading-tight text-zinc-500 dark:text-zinc-400 tabular-nums">
                  {leadsByChannel.length} kanal · {periodLabel}
                </p>
              </div>
            </Card>
          </div>
        </div>

        {/* Mobile Segmented Control (< lg) */}
        <div
          role="tablist"
          aria-label="Pilih tampilan analitik"
          className="grid grid-cols-3 gap-1 rounded-xl border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-[#18181B] lg:hidden"
        >
          {TABS.map((tab) => {
            const active = mobileTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMobileTab(tab.id)}
                className={cn(
                  'min-h-[40px] rounded-lg px-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/30 dark:focus-visible:ring-white/30 cursor-pointer',
                  active
                    ? 'bg-[#0D0D0F] text-white shadow-xs dark:bg-white dark:text-[#0D0D0F]'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white',
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Analytical Panels */}
        <div className="grid gap-4 lg:grid-cols-12 sm:gap-5">
          {/* Panel 1: Top 6 Kunjungan Unik per Mobil */}
          <Card
            className={cn(
              'p-4 sm:p-5 lg:col-span-6',
              mobileTab === 'clicks' ? 'block' : 'hidden lg:block',
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-display text-sm sm:text-base font-bold text-zinc-900 dark:text-white">
                  Top 6 Kunjungan Unik per Mobil
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Kunjungan unik per IP/hari (di luar admin) · {periodLabel}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] font-bold text-zinc-700 tabular-nums dark:bg-zinc-800 dark:text-zinc-200">
                {totalClicks} kunjungan
              </span>
            </div>

            <div className="mt-4 space-y-3">
              {clicksByVehicle.length === 0 ? (
                <p className="py-10 text-center text-xs text-zinc-400">
                  Belum ada kunjungan unik tercatat pada periode {periodLabel}.
                </p>
              ) : (
                clicksByVehicle.map((item, idx) => {
                  const widthPct = maxClicks > 0 ? Math.round((item.clicks / maxClicks) * 100) : 0;
                  const isSold = item.status === 'SOLD';
                  return (
                    <div key={item.id} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-zinc-100 text-[10px] font-bold text-zinc-700 tabular-nums dark:bg-zinc-800 dark:text-zinc-300">
                            {idx + 1}
                          </span>
                          <span className="truncate font-semibold text-zinc-900 dark:text-white">
                            {item.label}
                          </span>
                          {isSold && (
                            <span className="shrink-0 rounded bg-zinc-200 px-1.5 py-0.5 text-[9px] font-bold uppercase text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                              SOLD
                            </span>
                          )}
                        </div>
                        <span className="shrink-0 font-bold text-zinc-900 tabular-nums dark:text-white">
                          {item.clicks} kunjungan
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                        <div
                          className={cn(
                            'h-full rounded-full transition-[width] duration-300',
                            idx === 0 ? 'bg-[#0D0D0F] dark:bg-white' : 'bg-zinc-400 dark:bg-zinc-500',
                          )}
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </Card>

          {/* Panel 2: Sumber Leads Pelanggan */}
          <Card
            className={cn(
              'p-4 sm:p-5 lg:col-span-6',
              mobileTab === 'sources' ? 'block' : 'hidden lg:block',
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-display text-sm sm:text-base font-bold text-zinc-900 dark:text-white">
                  Sumber Leads Pelanggan
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Distribusi kanal & konversi deal · {periodLabel}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 tabular-nums dark:bg-emerald-950/60 dark:text-emerald-300">
                {totalLeads} lead
              </span>
            </div>

            {leadsByChannel.length === 0 ? (
              <p className="py-12 text-center text-xs text-zinc-400">
                Belum ada lead masuk pada periode {periodLabel}.
              </p>
            ) : (
              <>
                <div className="mt-4 w-full" style={{ height: chartHeight }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={leadsByChannel}
                      layout="vertical"
                      margin={{ top: 4, right: 16, left: 4, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" opacity={0.35} horizontal={false} />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10 }} />
                      <YAxis
                        type="category"
                        dataKey="channel"
                        width={108}
                        tick={{ fontSize: 10 }}
                        interval={0}
                      />
                      <Tooltip />
                      <Bar dataKey="leads" name="Total Leads" fill="#16A34A" radius={[0, 6, 6, 0]} maxBarSize={22} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-2 border-t border-zinc-100 pt-3 sm:grid-cols-2 dark:border-zinc-800">
                  {leadsByChannel.map((item) => (
                    <div
                      key={item.channel}
                      className="flex items-center justify-between gap-2 rounded-xl bg-zinc-50 px-2.5 py-2 text-xs dark:bg-zinc-900/70"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-zinc-700 dark:text-zinc-200">{item.channel}</p>
                        <p className="text-[10px] text-zinc-500 tabular-nums dark:text-zinc-400">
                          {item.deals} deal · konversi {item.conversionRate}%
                        </p>
                      </div>
                      <span className="shrink-0 font-bold text-zinc-900 tabular-nums dark:text-white">
                        {item.leads} <span className="text-[10px] font-normal text-zinc-500">({item.pct}%)</span>
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </Card>

          {/* Panel 3: Top 10 Ranking Penjualan per Model */}
          <Card
            className={cn(
              'p-4 sm:p-5 lg:col-span-12',
              mobileTab === 'ranking' ? 'block' : 'hidden lg:block',
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="flex items-center gap-1.5 font-display text-sm sm:text-base font-bold text-zinc-900 dark:text-white">
                  <TrendingUp className="h-4 w-4 shrink-0 text-[#16A34A]" aria-hidden="true" />
                  Ranking Penjualan per Model (Top 10)
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Digabung per merek & model beserta rata-rata lama terjual · {periodLabel}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] font-bold text-zinc-700 tabular-nums dark:bg-zinc-800 dark:text-zinc-200">
                {topModels.length} model
              </span>
            </div>

            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {topModels.length === 0 ? (
                <p className="py-8 text-center text-xs text-zinc-400 sm:col-span-2">
                  Belum ada unit terjual tercatat pada periode {periodLabel}.
                </p>
              ) : (
                topModels.map((item, idx) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between gap-2.5 rounded-xl border border-zinc-200/80 bg-zinc-50/50 px-3 py-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-900/40"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={cn(
                          'inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold tabular-nums',
                          idx === 0
                            ? 'bg-[#0D0D0F] text-white dark:bg-white dark:text-[#0D0D0F]'
                            : 'bg-zinc-200/80 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
                        )}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-zinc-900 dark:text-white">{item.label}</p>
                        <p className="text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400">
                          {item.sold} transaksi terjual
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5 tabular-nums">
                      <span className="rounded-lg bg-zinc-100 px-2 py-1 text-[10px] font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                        n={item.sold}
                      </span>
                      <span className="rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                        {item.avgDays} hr
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      </div>
    </AdminLayout>
  );
}

export default AdminAnalyticsPage;
