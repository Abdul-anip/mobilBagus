import { useEffect, useState } from 'react';
import { Head, Link, usePage } from '@inertiajs/react';
import { motion, type PanInfo } from 'framer-motion';
import { ArrowRight, Award, ChevronLeft, ChevronRight, Pause, Play, Quote } from 'lucide-react';
import { cn, formatDateShort } from '../../lib/format';
import { CustomerLayout } from '../../layouts/CustomerLayout';
import type { InertiaSharedProps, PublicVehicle } from '../../types/showroom';
import { EmptyState } from '../../components/ui/primitives';
import { AdminInquiryModal } from '../../components/shared/AdminInquiryModal';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { VehicleImage } from '../../components/shared/VehicleImage';

function getCircularOffset(index: number, activeIndex: number, total: number): number {
  if (total <= 1) return 0;
  let diff = (index - activeIndex + total) % total;
  if (diff > total / 2) diff -= total;
  return diff;
}

interface SoldGalleryPageProps {
  soldVehicles: PublicVehicle[];
}

export default function SoldGalleryPage({ soldVehicles }: SoldGalleryPageProps) {
  const { settings } = usePage<InertiaSharedProps>().props;
  const [inquiryVehicle, setInquiryVehicle] = useState<PublicVehicle | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [autoPlay, setAutoPlay] = useState(
    () => typeof window === 'undefined' || !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [isPaused, setIsPaused] = useState(false);

  const soldUnits = [...soldVehicles].sort((a, b) => {
    const tA = a.soldAt ? new Date(a.soldAt).getTime() : 0;
    const tB = b.soldAt ? new Date(b.soldAt).getTime() : 0;
    return tB - tA;
  });

  const total = soldUnits.length;

  useEffect(() => {
    if (activeIdx >= total && total > 0) {
      setActiveIdx(0);
    }
  }, [total, activeIdx]);

  useEffect(() => {
    if (total <= 1 || !autoPlay || isPaused || Boolean(inquiryVehicle)) return;
    const timer = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % total);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [total, autoPlay, isPaused, inquiryVehicle, activeIdx]);

  const goNext = () => {
    if (total <= 1) return;
    setActiveIdx((prev) => (prev + 1) % total);
  };

  const goPrev = () => {
    if (total <= 1) return;
    setActiveIdx((prev) => (prev - 1 + total) % total);
  };

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    setIsPaused(false);
    if (info.offset.x < -45 || info.velocity.x < -300) {
      goNext();
    } else if (info.offset.x > 45 || info.velocity.x > 300) {
      goPrev();
    }
  };

  return (
    <CustomerLayout>
      <Head title={`Galeri Unit Terjual — ${settings.brandName} Padang`} />

      <div>
        {/* Compact Obsidian Hero */}
        <section className="bg-[#0D0D0F] py-5 text-white sm:py-7 md:pb-8 md:pt-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900/90 px-3 py-1 text-[11px] font-semibold text-zinc-300 tabular-nums">
                <Award className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                {total} Unit Terjual
              </span>
              <h1 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                Galeri Unit Terjual
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400 sm:text-sm">
                Geser kartu ke kiri atau kanan untuk melihat serah terima & testimoni pembeli {settings.brandName} Padang.
              </p>
            </div>
          </div>
        </section>

        {/* Fanned Portrait Card Stack Deck */}
        <section className="mx-auto max-w-7xl overflow-x-clip px-4 pt-5 sm:px-6 sm:pt-7 lg:px-8">
          {total === 0 ? (
            <EmptyState
              icon={<Award className="h-6 w-6" />}
              title="Belum ada unit terjual"
              description="Unit yang sudah ditandai SOLD di panel admin akan otomatis tampil di galeri ini."
              action={
                <Link
                  href="/"
                  className="inline-flex h-10 items-center justify-center rounded-xl bg-[#0D0D0F] px-4 text-xs font-semibold text-white transition-colors hover:bg-zinc-800"
                >
                  Lihat Stok Ready
                </Link>
              }
            />
          ) : (
            <div
              role="region"
              aria-label="Galeri slide unit terjual"
              tabIndex={0}
              onMouseEnter={() => setIsPaused(true)}
              onMouseLeave={() => setIsPaused(false)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') {
                  e.preventDefault();
                  goNext();
                } else if (e.key === 'ArrowLeft') {
                  e.preventDefault();
                  goPrev();
                }
              }}
              className="flex flex-col items-center focus-visible:outline-none"
            >
              {/* Card Deck Stage */}
              <div className="relative flex h-[432px] w-full max-w-[480px] items-center justify-center sm:h-[502px] sm:max-w-[580px]">
                {soldUnits.map((v, idx) => {
                  const offset = getCircularOffset(idx, activeIdx, total);
                  const isCenter = offset === 0;
                  const isLeft = offset === -1;
                  const isRight = offset === 1;
                  const isVisible = isCenter || isLeft || isRight;

                  const buyer = v.buyerName ?? `Pembeli ${settings.brandName}`;
                  const quote = v.buyerQuote?.trim() || null;

                  const animateState = isCenter
                    ? { x: '0%', y: 6, rotate: 0, scale: 1, opacity: 1 }
                    : isLeft
                      ? { x: '-22%', y: -6, rotate: -6.5, scale: 0.89, opacity: 0.92 }
                      : isRight
                        ? { x: '22%', y: -6, rotate: 6.5, scale: 0.89, opacity: 0.92 }
                        : {
                            x: offset < 0 ? '-30%' : '30%',
                            y: -12,
                            rotate: offset < 0 ? -9 : 9,
                            scale: 0.78,
                            opacity: 0,
                          };

                  return (
                    <motion.article
                      key={v.id}
                      initial={false}
                      animate={animateState}
                      transition={{ type: 'spring', stiffness: 280, damping: 28, mass: 0.9 }}
                      drag={isCenter && total > 1 ? 'x' : false}
                      dragConstraints={{ left: 0, right: 0 }}
                      dragElastic={0.28}
                      onDragStart={() => setIsPaused(true)}
                      onDragEnd={handleDragEnd}
                      onClick={() => {
                        if (isLeft) goPrev();
                        else if (isRight) goNext();
                      }}
                      style={{ zIndex: isCenter ? 30 : isVisible ? 20 : 10 }}
                      aria-hidden={!isVisible}
                      className={cn(
                        'absolute aspect-[3/4.35] w-[276px] overflow-hidden rounded-[26px] bg-zinc-900 select-none sm:w-[324px]',
                        isCenter
                          ? 'cursor-grab active:cursor-grabbing shadow-[0_20px_44px_-12px_rgba(13,13,15,0.34)] ring-1 ring-black/10'
                          : isVisible
                            ? 'cursor-pointer shadow-[0_12px_28px_-10px_rgba(13,13,15,0.22)] ring-1 ring-black/[0.06]'
                            : 'pointer-events-none',
                      )}
                    >
                      {/* Full-bleed Vehicle Photo */}
                      <VehicleImage
                        src={v.photos[0]}
                        alt={`${v.brand} ${v.model} ${v.year}`}
                        className="pointer-events-none h-full w-full object-cover object-center"
                      />

                      {/* Subtle Gradient Overlay */}
                      <div
                        aria-hidden="true"
                        className={cn(
                          'pointer-events-none absolute inset-0 transition-opacity duration-300',
                          isCenter
                            ? 'bg-gradient-to-b from-black/40 via-transparent via-45% to-black/65 opacity-100'
                            : 'bg-black/20 opacity-100',
                        )}
                      />

                      {/* Active Card Content Only (keeps side fanned cards clean & uncluttered) */}
                      <div
                        className={cn(
                          'transition-opacity duration-200',
                          isCenter ? 'opacity-100' : 'pointer-events-none opacity-0',
                        )}
                      >
                        {/* Top Overlay */}
                        <div className="pointer-events-none absolute inset-x-3.5 top-3.5 z-10 flex items-center justify-between gap-2">
                          <StatusBadge status="SOLD" />
                          {v.soldAt && (
                            <span className="rounded-full bg-black/55 px-2.5 py-0.5 text-[10px] font-medium text-white backdrop-blur-md tabular-nums">
                              {formatDateShort(v.soldAt)}
                            </span>
                          )}
                        </div>

                        {/* Bottom Frosted-Glass Message Card (~60% translucency) + Action Pill */}
                        <div className="absolute inset-x-3.5 bottom-3.5 z-10 flex flex-col items-center gap-2">
                          <div className="w-full rounded-2xl border border-white/50 bg-white/60 p-3 shadow-[0_8px_24px_-6px_rgba(0,0,0,0.28)] backdrop-blur-lg backdrop-saturate-150">
                            {quote && (
                              <p className="line-clamp-3 text-[11px] font-medium leading-snug text-[#0D0D0F] sm:text-xs">
                                “{quote}”
                              </p>
                            )}

                            <div
                              className={cn(
                                'flex items-center justify-between gap-2',
                                quote && 'mt-2 border-t border-black/10 pt-2',
                              )}
                            >
                              <div className="min-w-0">
                                <p className="truncate text-[11px] font-bold leading-tight text-[#0D0D0F]">
                                  {buyer}
                                </p>
                                <p className="mt-0.5 truncate text-[10px] font-medium text-zinc-900/75 tabular-nums">
                                  {v.brand} {v.model} ({v.year})
                                </p>
                              </div>

                              {quote && <Quote className="h-3.5 w-3.5 shrink-0 text-zinc-900/35" aria-hidden="true" />}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setInquiryVehicle(v);
                            }}
                            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/20 bg-black/75 px-4 text-[11px] font-semibold text-white backdrop-blur-md touch-manipulation transition-colors hover:bg-black/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 cursor-pointer"
                          >
                            <span>Cari Unit Serupa</span>
                            <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </motion.article>
                  );
                })}
              </div>

              {/* Compact Slide Controls Bar (Prev · Dots · Play/Pause · Next) */}
              {total > 1 && (
                <div className="mt-3 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={goPrev}
                    aria-label="Unit terjual sebelumnya"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-700 shadow-xs touch-manipulation transition-colors hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/30 cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <div className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200/80 bg-white px-3 py-2 shadow-xs">
                    {soldUnits.map((v, idx) => {
                      const active = idx === activeIdx;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setActiveIdx(idx)}
                          aria-label={`Lihat unit terjual ${idx + 1}: ${v.brand} ${v.model}`}
                          aria-current={active ? 'true' : undefined}
                          className={cn(
                            'h-2 rounded-full transition-all touch-manipulation cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/40',
                            active ? 'w-5 bg-[#0D0D0F]' : 'w-2 bg-zinc-300 hover:bg-zinc-500',
                          )}
                        />
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => setAutoPlay((v) => !v)}
                    aria-label={autoPlay ? 'Jeda slide otomatis' : 'Putar slide otomatis'}
                    aria-pressed={autoPlay}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-700 shadow-xs touch-manipulation transition-colors hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/30 cursor-pointer"
                  >
                    {autoPlay ? (
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={goNext}
                    aria-label="Unit terjual berikutnya"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-700 shadow-xs touch-manipulation transition-colors hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/30 cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              )}

              {/* Compact Active-Unit Summary Strip */}
              {soldUnits[activeIdx] && (
                <div className="mt-4 flex w-full max-w-[360px] items-center justify-between gap-3 rounded-2xl border border-zinc-200/80 bg-white px-4 py-3 shadow-xs sm:max-w-[420px]">
                  <div className="min-w-0">
                    <p className="line-clamp-2 text-xs font-bold leading-snug text-zinc-900">
                      {soldUnits[activeIdx].brand} {soldUnits[activeIdx].model} {soldUnits[activeIdx].variant}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-zinc-500 tabular-nums">
                      Tahun {soldUnits[activeIdx].year} · {activeIdx + 1}/{total}
                    </p>
                  </div>
                  <Link
                    href={`/mobil/${soldUnits[activeIdx].slug}`}
                    className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl bg-[#0D0D0F] px-3 text-[11px] font-semibold text-white transition-colors hover:bg-zinc-800"
                  >
                    <span>Detail</span>
                    <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                  </Link>
                </div>
              )}
            </div>
          )}
        </section>

        <AdminInquiryModal
          open={Boolean(inquiryVehicle)}
          onClose={() => setInquiryVehicle(null)}
          vehicle={inquiryVehicle}
        />
      </div>
    </CustomerLayout>
  );
}
