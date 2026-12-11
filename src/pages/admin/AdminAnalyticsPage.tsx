import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Clock, Flame, MousePointerClick, TrendingUp, Users } from 'lucide-react';
import { cn } from '../../lib/format';
import { useShowroom } from '../../store/ShowroomContext';
import { Card } from '../../components/ui/primitives';

type AnalyticsTab = 'clicks' | 'sources' | 'ranking';

const TABS: Array<{ id: AnalyticsTab; label: string }> = [
  { id: 'clicks', label: 'Klik Mobil' },
  { id: 'sources', label: 'Sumber Leads' },
  { id: 'ranking', label: 'Terlaris' },
];

export function AdminAnalyticsPage() {
  const { state } = useShowroom();
  const [mobileTab, setMobileTab] = useState<AnalyticsTab>('clicks');

  const avgDaysToSell = useMemo(() => {
    if (!state.transactions.length) return 0;
    const sum = state.transactions.reduce((acc, t) => acc + t.daysToSell, 0);
    return Math.round(sum / state.transactions.length);
  }, [state.transactions]);

  const topModels = useMemo(() => {
    const sold = new Map<string, { label: string; sold: number; totalDays: number }>();
    for (const t of state.transactions) {
      const key = t.vehicleLabel;
      const cur = sold.get(key) ?? { label: key, sold: 0, totalDays: 0 };
      sold.set(key, { label: key, sold: cur.sold + 1, totalDays: cur.totalDays + t.daysToSell });
    }
    return Array.from(sold.values())
      .map((item) => ({
        label: item.label,
        sold: item.sold,
        avgDays: Math.round(item.totalDays / item.sold),
      }))
      .sort((a, b) => b.sold - a.sold || a.avgDays - b.avgDays);
  }, [state.transactions]);

  // ponytail: uses lead count per vehicle until Stage 2 adds dedicated vehicle.clickCount
  const clicksByVehicle = useMemo(() => {
    const counts = new Map<string, { id: string; label: string; clicks: number }>();
    for (const v of state.vehicles) {
      counts.set(v.id, { id: v.id, label: `${v.brand} ${v.model} (${v.year})`, clicks: 0 });
    }
    for (const l of state.leads) {
      if (l.vehicleId && counts.has(l.vehicleId)) {
        counts.get(l.vehicleId)!.clicks += 1;
      }
    }
    return Array.from(counts.values())
      .filter((x) => x.clicks > 0)
      .sort((a, b) => b.clicks - a.clicks)
      .slice(0, 6);
  }, [state.vehicles, state.leads]);

  const totalClicks = useMemo(
    () => clicksByVehicle.reduce((acc, item) => acc + item.clicks, 0),
    [clicksByVehicle],
  );
  const maxClicks = clicksByVehicle[0]?.clicks ?? 1;

  const leadsByChannel = useMemo(() => {
    const counts = new Map<string, number>();
    for (const l of state.leads) {
      counts.set(l.source, (counts.get(l.source) ?? 0) + 1);
    }
    const total = state.leads.length || 1;
    return Array.from(counts.entries())
      .map(([channel, leads]) => ({
        channel,
        leads,
        pct: Math.round((leads / total) * 100),
      }))
      .sort((a, b) => b.leads - a.leads);
  }, [state.leads]);

  const topWinner = topModels[0];

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Compact Header */}
      <div>
        <h1 className="font-display text-xl sm:text-2xl font-extrabold text-balance text-zinc-900 dark:text-white">
          Laporan & Analitik Showroom
        </h1>
        <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
          Performa penjualan, lama terjual, minat klik unit, dan sumber leads.
        </p>
      </div>

      {/* Top Executive Hierarchy: Spotlight Winner + 3-Metric Numeric Strip */}
      <div className="grid gap-3 lg:grid-cols-12 sm:gap-4">
        {/* Best-Selling Spotlight Card */}
        <div className="rounded-2xl border border-zinc-800 bg-[#0D0D0F] p-4 sm:p-5 text-white shadow-xs lg:col-span-5 dark:border-zinc-700/80 dark:bg-zinc-900">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-400">
              <Flame className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Mobil Paling Laku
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
              ? `${topWinner.sold} unit terjual dari total ${state.transactions.length} transaksi tercatat`
              : 'Transaksi terjual akan muncul otomatis di sini.'}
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
              <p className="mt-0.5 text-[10px] sm:text-[11px] leading-tight text-emerald-700 dark:text-emerald-400">
                Rata-rata
              </p>
            </div>
          </Card>

          <Card className="flex flex-col justify-between p-3 sm:p-4">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] sm:text-xs font-medium leading-tight text-zinc-500 dark:text-zinc-400">
                Klik Unit
              </span>
              <MousePointerClick className="hidden sm:block h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            </div>
            <div className="mt-2">
              <p className="font-display text-lg sm:text-2xl font-extrabold text-zinc-900 tabular-nums dark:text-white">
                {totalClicks}
              </p>
              <p className="mt-0.5 text-[10px] sm:text-[11px] leading-tight text-zinc-500 dark:text-zinc-400 tabular-nums">
                {clicksByVehicle.length} unit aktif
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
                {state.leads.length}
              </p>
              <p className="mt-0.5 text-[10px] sm:text-[11px] leading-tight text-zinc-500 dark:text-zinc-400 tabular-nums">
                {leadsByChannel.length} kanal
              </p>
            </div>
          </Card>
        </div>
      </div>

      {/* Mobile Segmented Control (< lg): One View at a Time for Zero Endless Scroll */}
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

      {/* Analytical Panels: Tabbed on Mobile (< lg), Full Grid on Desktop (lg+) */}
      <div className="grid gap-4 lg:grid-cols-12 sm:gap-5">
        {/* Panel 1: Jumlah Klik / Minat per Mobil (Direct-Labeled Ranked Bars — No Hover Needed) */}
        <Card
          className={cn(
            'p-4 sm:p-5 lg:col-span-6',
            mobileTab === 'clicks' ? 'block' : 'hidden lg:block',
          )}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold text-zinc-900 dark:text-white">
                Jumlah Klik / Minat per Mobil
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Diurutkan dari unit dengan peminat terbanyak
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] font-bold text-zinc-700 tabular-nums dark:bg-zinc-800 dark:text-zinc-200">
              {totalClicks} klik
            </span>
          </div>

          <div className="mt-4 space-y-3">
            {clicksByVehicle.length === 0 ? (
              <p className="py-10 text-center text-xs text-zinc-400">Belum ada klik unit tercatat.</p>
            ) : (
              clicksByVehicle.map((item, idx) => {
                const widthPct = Math.max(12, Math.round((item.clicks / maxClicks) * 100));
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
                      </div>
                      <span className="shrink-0 font-bold text-zinc-900 tabular-nums dark:text-white">
                        {item.clicks} klik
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

        {/* Panel 2: Sumber Leads (Compact Chart + Direct Count Legend for Touch Screens) */}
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
                Distribusi asal pertanyaan calon pembeli
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 tabular-nums dark:bg-emerald-950/60 dark:text-emerald-300">
              {state.leads.length} lead
            </span>
          </div>

          <div className="mt-4 h-44 sm:h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={leadsByChannel} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" opacity={0.35} vertical={false} />
                <XAxis dataKey="channel" tick={{ fontSize: 10 }} interval={0} />
                <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="leads" name="Total Leads" fill="#16A34A" radius={[6, 6, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
            {leadsByChannel.map((item) => (
              <div
                key={item.channel}
                className="flex items-center justify-between gap-2 rounded-xl bg-zinc-50 px-2.5 py-1.5 text-xs dark:bg-zinc-900/70"
              >
                <span className="truncate font-medium text-zinc-700 dark:text-zinc-300">{item.channel}</span>
                <span className="shrink-0 font-bold text-zinc-900 tabular-nums dark:text-white">
                  {item.leads} <span className="text-[10px] font-normal text-zinc-500">({item.pct}%)</span>
                </span>
              </div>
            ))}
          </div>
        </Card>

        {/* Panel 3: Ranking Penjualan & Lama Hari Terjual */}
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
                Ranking Penjualan & Lama Hari Terjual
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Unit terjual tercepat hingga terlama di showroom
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] font-bold text-zinc-700 tabular-nums dark:bg-zinc-800 dark:text-zinc-200">
              {topModels.length} model
            </span>
          </div>

          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {topModels.length === 0 ? (
              <p className="py-8 text-center text-xs text-zinc-400 sm:col-span-2">
                Belum ada unit terjual tercatat.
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
                        {item.sold} unit terjual
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-bold text-emerald-700 tabular-nums dark:bg-emerald-950/60 dark:text-emerald-300">
                    {item.avgDays} hr
                  </span>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
