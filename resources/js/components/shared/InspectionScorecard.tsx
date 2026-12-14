import { useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronDown, ShieldCheck } from 'lucide-react';
import { cn } from '../../lib/format';
import type { InspectionCategory } from '../../types/showroom';

export function InspectionScorecard({
  score,
  checklist,
}: {
  score: number;
  checklist: InspectionCategory[];
}) {
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const scoredItems = checklist.filter((item) => item.score > 0);
  const totalCategories = Math.max(checklist.length, 5);
  if (score <= 0 || scoredItems.length === 0) return null;

  return (
    <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 sm:p-6 dark:border-zinc-800 dark:bg-[#18181B]">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-zinc-100 pb-3.5 sm:pb-4 dark:border-zinc-800">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#16A34A] dark:bg-emerald-950/60">
            <ShieldCheck className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-sm sm:text-base font-bold leading-snug text-zinc-900 dark:text-white">
              Inspeksi Transparan 150 Titik
            </h3>
            <p className="mt-0.5 text-[11px] sm:text-xs leading-snug text-zinc-500 dark:text-zinc-400 tabular-nums">
              {scoredItems.length}/{totalCategories} kategori dicek · Bebas banjir, bebas tabrak, & dokumen asli
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-baseline gap-0.5 rounded-xl bg-[#0D0D0F] px-2.5 py-1.5 sm:px-3.5 sm:py-2 text-white dark:bg-white dark:text-[#0D0D0F]">
          <span className="font-display text-lg sm:text-2xl font-bold tabular-nums">{score}</span>
          <span className="text-[10px] sm:text-xs opacity-70">/100</span>
        </div>
      </div>

      {/* Compact Unified List */}
      <div className="mt-3 sm:mt-4 divide-y divide-zinc-100 overflow-hidden rounded-xl border border-zinc-200/70 bg-zinc-50/50 dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900/40">
        {scoredItems.map((item) => {
          const isExpanded = expandedKey === item.key;
          const barColor =
            item.score >= 90
              ? 'bg-[#16A34A]'
              : item.score >= 85
                ? 'bg-zinc-900 dark:bg-zinc-200'
                : 'bg-[#D97706]';

          return (
            <div key={item.key} className="px-3 py-2.5 sm:px-4 sm:py-3">
              <button
                type="button"
                onClick={() => setExpandedKey(isExpanded ? null : item.key)}
                className="flex w-full items-center justify-between gap-2 text-left sm:cursor-default cursor-pointer"
              >
                <div className="flex min-w-0 items-center gap-2">
                  {item.status === 'Lulus' ? (
                    <CheckCircle2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 text-[#16A34A]" />
                  ) : (
                    <AlertCircle className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 text-[#D97706]" />
                  )}
                  <span className="truncate text-xs sm:text-sm font-semibold text-zinc-900 dark:text-white">
                    {item.label}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                  <div className="h-1.5 w-14 sm:w-28 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                    <div
                      className={cn('h-full rounded-full transition-all', barColor)}
                      style={{ width: `${Math.min(100, Math.max(0, item.score))}%` }}
                    />
                  </div>
                  <span className="w-11 text-right tabular-nums text-[11px] sm:text-xs font-bold text-zinc-800 dark:text-zinc-200">
                    {item.score}/100
                  </span>
                  <ChevronDown
                    className={cn(
                      'h-3.5 w-3.5 text-zinc-400 transition-transform sm:hidden',
                      isExpanded && 'rotate-180',
                    )}
                  />
                </div>
              </button>

              <p
                className={cn(
                  'mt-1.5 pl-5.5 text-[11px] sm:text-xs leading-relaxed text-zinc-600 dark:text-zinc-400',
                  isExpanded ? 'block' : 'hidden sm:block',
                )}
              >
                {item.notes}
              </p>
            </div>
          );
        })}
      </div>

      <p className="mt-2 text-center text-[10px] text-zinc-400 sm:hidden">
        Ketuk kategori untuk lihat catatan inspeksi
      </p>
    </div>
  );
}
