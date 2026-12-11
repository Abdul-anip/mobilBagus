import { cn } from '../../lib/format';
import type { LeadStage, TestDriveStatus, TradeInStatus, VehicleStatus } from '../../types/showroom';

const VEHICLE_STYLES: Record<VehicleStatus, { label: string; classes: string; dot: string }> = {
  READY: {
    label: 'READY',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60',
    dot: 'bg-[#16A34A]',
  },
  COMING_SOON: {
    label: 'COMING SOON',
    classes: 'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60',
    dot: 'bg-[#D97706]',
  },
  BOOKED: {
    label: 'BOOKED',
    classes: 'bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/60',
    dot: 'bg-[#2563EB]',
  },
  SOLD: {
    label: 'SOLD',
    classes: 'bg-zinc-900 text-zinc-100 border-zinc-700 dark:bg-zinc-700 dark:text-white dark:border-zinc-600',
    dot: 'bg-zinc-300',
  },
};

export function StatusBadge({
  status,
  className,
}: {
  status: VehicleStatus;
  className?: string;
}) {
  const cfg = VEHICLE_STYLES[status];
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide',
        cfg.classes,
        className,
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', cfg.dot, status === 'READY' && 'animate-pulse')} />
      {cfg.label}
    </span>
  );
}

export const LEAD_STAGE_META: Record<LeadStage, { label: string; color: string }> = {
  new: { label: 'Lead Baru', color: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300' },
  contacted: { label: 'Dihubungi WA', color: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300' },
  visit_scheduled: { label: 'Jadwal Cek Unit', color: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' },
  negotiation: { label: 'Negosiasi / DP', color: 'bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300' },
  deal: { label: 'Deal / Sold', color: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' },
  cancelled: { label: 'Batal', color: 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-400' },
};

export const TEST_DRIVE_STATUS_META: Record<TestDriveStatus, { label: string; color: string }> = {
  pending: { label: 'Menunggu Konfirmasi', color: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' },
  confirmed: { label: 'Terkonfirmasi', color: 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300' },
  completed: { label: 'Selesai', color: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' },
  cancelled: { label: 'Dibatalkan', color: 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-400' },
};

export const TRADE_IN_STATUS_META: Record<TradeInStatus, { label: string; color: string }> = {
  new: { label: 'Baru Masuk', color: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300' },
  survey: { label: 'Survei Unit', color: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' },
  approved: { label: 'Disetujui', color: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' },
  converted: { label: 'Masuk Stok Coming Soon', color: 'bg-zinc-900 text-white dark:bg-zinc-200 dark:text-zinc-900' },
  rejected: { label: 'Ditolak', color: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300' },
};
