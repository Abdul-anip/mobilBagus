import { useEffect, useMemo, useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { motion } from 'framer-motion';
import {
  Car,
  CheckCircle2,
  Clock,
  Fuel,
  Gauge,
  Heart,
  MapPin,
  MessageCircle,
  Search,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import {
  cn,
  formatCompactRupiah,
  formatKm,
  formatRupiah,
} from '../../lib/format';
import { useWishlist } from '../../hooks/useWishlist';
import { CustomerLayout } from '../../layouts/CustomerLayout';
import type { InertiaSharedProps, PublicVehicle } from '../../types/showroom';
import { Button, EmptyState, Input, Select } from '../../components/ui/primitives';
import { AdminInquiryModal } from '../../components/shared/AdminInquiryModal';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { VehicleImage } from '../../components/shared/VehicleImage';

type QuickPill =
  | 'ALL'
  | 'READY'
  | 'COMING_SOON'
  | 'BOOKED'
  | 'SUV'
  | 'MPV'
  | 'Hatchback'
  | 'Diesel'
  | 'WISHLIST';

const PILLS: Array<{ id: QuickPill; label: string }> = [
  { id: 'ALL', label: 'Semua Unit' },
  { id: 'READY', label: 'Ready Stock' },
  { id: 'COMING_SOON', label: 'Coming Soon' },
  { id: 'BOOKED', label: 'Booked' },
  { id: 'SUV', label: 'SUV' },
  { id: 'MPV', label: 'MPV' },
  { id: 'Hatchback', label: 'Hatchback' },
  { id: 'Diesel', label: 'Diesel' },
];

const PRICE_BAND_LABELS: Record<string, string> = {
  UNDER_175: 'Di bawah Rp175 jt',
  '175_250': 'Rp175 jt – Rp250 jt',
  ABOVE_250: 'Di atas Rp250 jt',
};

interface HomeCatalogPageProps {
  vehicles: PublicVehicle[];
  soldCount?: number;
}

export default function HomeCatalogPage({ vehicles, soldCount = 0 }: HomeCatalogPageProps) {
  const { url, props } = usePage<InertiaSharedProps>();
  const { settings } = props;
  const { wishlistIds, wishlistCount, toggleWishlist, isWishlisted } = useWishlist();

  const isWishlistParam = useMemo(() => {
    const search = url.split('?')[1] ?? '';
    return new URLSearchParams(search).get('wishlist') === '1';
  }, [url]);

  const [query, setQuery] = useState('');
  const [brandFilter, setBrandFilter] = useState('ALL');
  const [transmissionFilter, setTransmissionFilter] = useState('ALL');
  const [priceBand, setPriceBand] = useState('ALL');
  const [sortBy, setSortBy] = useState<'newest' | 'price_asc' | 'price_desc' | 'km_asc' | 'year_desc'>('newest');
  const [activePill, setActivePill] = useState<QuickPill>(isWishlistParam ? 'WISHLIST' : 'ALL');
  const [waModalVehicle, setWaModalVehicle] = useState<PublicVehicle | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => {
    setActivePill((prev) => {
      if (isWishlistParam) return 'WISHLIST';
      return prev === 'WISHLIST' ? 'ALL' : prev;
    });
  }, [isWishlistParam]);

  const syncWishlistQuery = (showWishlist: boolean) => {
    router.get(showWishlist ? '/?wishlist=1' : '/', {}, {
      preserveState: true,
      preserveScroll: true,
      replace: true,
    });
  };

  const activeAdvancedCount =
    (brandFilter !== 'ALL' ? 1 : 0) +
    (transmissionFilter !== 'ALL' ? 1 : 0) +
    (priceBand !== 'ALL' ? 1 : 0) +
    (sortBy !== 'newest' ? 1 : 0);

  const readyCount = useMemo(
    () => vehicles.filter((v) => v.status === 'READY').length,
    [vehicles],
  );
  const comingSoonCount = useMemo(
    () => vehicles.filter((v) => v.status === 'COMING_SOON').length,
    [vehicles],
  );
  const bookedCount = useMemo(
    () => vehicles.filter((v) => v.status === 'BOOKED').length,
    [vehicles],
  );

  const brands = useMemo(
    () => Array.from(new Set(vehicles.filter((v) => v.status !== 'SOLD').map((v) => v.brand))).sort(),
    [vehicles],
  );

  const filteredVehicles = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = vehicles.filter((v) => {
      if (v.status === 'SOLD') return false;
      if (activePill === 'WISHLIST' && !wishlistIds.includes(v.id)) return false;
      if (activePill === 'READY' && v.status !== 'READY') return false;
      if (activePill === 'COMING_SOON' && v.status !== 'COMING_SOON') return false;
      if (activePill === 'BOOKED' && v.status !== 'BOOKED') return false;
      if (['SUV', 'MPV', 'Hatchback'].includes(activePill) && v.bodyType !== activePill) return false;
      if (activePill === 'Diesel' && v.fuelType !== 'Diesel') return false;

      if (brandFilter !== 'ALL' && v.brand !== brandFilter) return false;
      if (transmissionFilter !== 'ALL' && v.transmission !== transmissionFilter) return false;

      const cash = v.priceCash;
      if (priceBand === 'UNDER_175' && (cash === null || cash >= 175_000_000)) return false;
      if (priceBand === '175_250' && (cash === null || cash < 175_000_000 || cash > 250_000_000)) return false;
      if (priceBand === 'ABOVE_250' && (cash === null || cash <= 250_000_000)) return false;

      if (q) {
        const hay = `${v.brand} ${v.model} ${v.variant} ${v.year} ${v.plateCode} ${v.color} ${v.fuelType}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'newest') return list;

    return [...list].sort((a, b) => {
      if (sortBy === 'price_asc') return (a.priceCash ?? Number.MAX_SAFE_INTEGER) - (b.priceCash ?? Number.MAX_SAFE_INTEGER);
      if (sortBy === 'price_desc') return (b.priceCash ?? 0) - (a.priceCash ?? 0);
      if (sortBy === 'km_asc') return a.mileageKm - b.mileageKm;
      return b.year - a.year;
    });
  }, [vehicles, wishlistIds, query, brandFilter, transmissionFilter, priceBand, activePill, sortBy]);

  const activeFilterChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onClear: () => void }> = [];
    if (activePill !== 'ALL') {
      const pillLabel =
        activePill === 'WISHLIST'
          ? 'Favorit'
          : (PILLS.find((p) => p.id === activePill)?.label ?? activePill);
      chips.push({
        key: 'pill',
        label: `Filter: ${pillLabel}`,
        onClear: () => {
          setActivePill('ALL');
          if (isWishlistParam) syncWishlistQuery(false);
        },
      });
    }
    if (query.trim()) {
      chips.push({
        key: 'query',
        label: `Cari: "${query.trim()}"`,
        onClear: () => setQuery(''),
      });
    }
    if (brandFilter !== 'ALL') {
      chips.push({
        key: 'brand',
        label: `Merek: ${brandFilter}`,
        onClear: () => setBrandFilter('ALL'),
      });
    }
    if (transmissionFilter !== 'ALL') {
      chips.push({
        key: 'transmission',
        label: `Transmisi: ${transmissionFilter}`,
        onClear: () => setTransmissionFilter('ALL'),
      });
    }
    if (priceBand !== 'ALL') {
      chips.push({
        key: 'price',
        label: `Harga: ${PRICE_BAND_LABELS[priceBand] ?? priceBand}`,
        onClear: () => setPriceBand('ALL'),
      });
    }
    return chips;
  }, [activePill, isWishlistParam, query, brandFilter, transmissionFilter, priceBand]);

  const hasActiveFilters = activeFilterChips.length > 0;

  const resetFilters = () => {
    setQuery('');
    setBrandFilter('ALL');
    setTransmissionFilter('ALL');
    setPriceBand('ALL');
    setActivePill('ALL');
    setSortBy('newest');
    if (isWishlistParam) syncWishlistQuery(false);
  };

  return (
    <CustomerLayout>
      <Head title={`${settings.brandName} Padang — Showroom Mobil Bekas Berkualitas & Terinspeksi`} />

      <div>
        {/* Compact Obsidian Hero Section */}
        <section className="relative overflow-hidden bg-[#0D0D0F] pb-12 pt-5 text-white sm:pb-20 sm:pt-12 md:pt-24">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(200,204,208,0.14),_transparent_60%)]"
          />
          <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid items-center gap-8 lg:grid-cols-12">
              <div className="lg:col-span-8">
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900/90 px-3 py-1 text-[11px] sm:text-xs text-zinc-300"
                >
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse motion-reduce:animate-none" />
                  <span className="tabular-nums font-semibold text-white">
                    {readyCount} Ready
                  </span>
                  <span className="text-zinc-600">·</span>
                  <span className="tabular-nums text-amber-400">
                    {comingSoonCount} Coming Soon
                  </span>
                  {bookedCount > 0 && (
                    <>
                      <span className="text-zinc-600">·</span>
                      <span className="tabular-nums text-sky-400">
                        {bookedCount} Booked
                      </span>
                    </>
                  )}
                  <span className="hidden text-zinc-600 sm:inline">·</span>
                  <span className="hidden text-zinc-400 sm:inline">{settings.address}</span>
                </motion.div>

                <motion.h1
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.04 }}
                  className="mt-3 font-display text-2xl font-extrabold leading-tight tracking-tight text-white sm:mt-4 sm:text-4xl lg:text-5xl"
                >
                  Mobil Bekas Terinspeksi di Padang.
                </motion.h1>

                <motion.p
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.08 }}
                  className="mt-2 max-w-xl text-xs leading-relaxed text-zinc-400 sm:mt-3 sm:text-sm"
                >
                  Bebas banjir & tabrak, dokumen asli lengkap, siap cek unit atau kirim pesan langsung ke admin.
                </motion.p>

                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.12 }}
                  className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-zinc-300 sm:mt-5 sm:gap-x-6 sm:text-xs"
                >
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#C8CCD0]" /> 150+ Titik QC
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#C8CCD0]" /> Dokumen Asli
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#C8CCD0]" /> Cash & Kredit
                  </span>
                </motion.div>
              </div>

              <div className="hidden lg:col-span-4 lg:flex lg:justify-end">
                <div className="w-full max-w-xs rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 backdrop-blur-sm">
                  <img
                    src="/mobilbagus-logo.png"
                    alt="MOBILBAGUS Emblem"
                    className="mx-auto h-16 w-auto object-contain"
                  />
                  <div className="mt-4 grid grid-cols-2 gap-3 border-t border-zinc-800 pt-4 text-center">
                    <div>
                      <p className="font-display text-xl font-bold text-white tabular-nums">
                        {soldCount}+
                      </p>
                      <p className="text-[11px] text-zinc-400">Unit Terjual Baru</p>
                    </div>
                    <div>
                      <p className="font-display text-xl font-bold text-white tabular-nums">100%</p>
                      <p className="text-[11px] text-zinc-400">Dokumen Asli</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Floating Smart Search & Collapsible Filter Bar */}
        <section className="relative z-10 mx-auto -mt-7 max-w-7xl px-4 sm:-mt-10 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-zinc-200/90 bg-white p-3 shadow-lg shadow-black/[0.04] sm:p-4">
            <div className="grid gap-2.5 md:grid-cols-12">
              {/* Search + Mobile Filter Toggle */}
              <div className="flex items-center gap-2 md:col-span-5">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <Input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Cari Rush, HR-V, plat BA…"
                    className="pl-10"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen((v) => !v)}
                  aria-label="Filter lanjutan"
                  className={cn(
                    'relative inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition md:hidden cursor-pointer',
                    mobileFiltersOpen || activeAdvancedCount > 0
                      ? 'border-[#0D0D0F] bg-[#0D0D0F] text-white'
                      : 'border-zinc-200 bg-zinc-50 text-zinc-700',
                  )}
                >
                  <SlidersHorizontal className="h-4 w-4" />
                  <span>Filter</span>
                  {activeAdvancedCount > 0 && (
                    <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-white px-1 text-[10px] font-bold text-[#0D0D0F] tabular-nums">
                      {activeAdvancedCount}
                    </span>
                  )}
                </button>
              </div>

              {/* Advanced Selects: always visible on md+, collapsible on mobile */}
              <div
                className={cn(
                  'grid gap-2.5 sm:grid-cols-3 md:col-span-7 md:grid md:grid-cols-7',
                  mobileFiltersOpen ? 'grid' : 'hidden',
                )}
              >
                <div className="md:col-span-2">
                  <Select value={brandFilter} onChange={(e) => setBrandFilter(e.target.value)} aria-label="Merek">
                    <option value="ALL">Semua Merek</option>
                    {brands.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="md:col-span-2">
                  <Select
                    value={transmissionFilter}
                    onChange={(e) => setTransmissionFilter(e.target.value)}
                    aria-label="Transmisi"
                  >
                    <option value="ALL">Semua Transmisi</option>
                    <option value="Matic">Matic</option>
                    <option value="Manual">Manual</option>
                  </Select>
                </div>
                <div className="md:col-span-3">
                  <Select value={priceBand} onChange={(e) => setPriceBand(e.target.value)} aria-label="Rentang Harga">
                    <option value="ALL">Semua Rentang Harga</option>
                    <option value="UNDER_175">Di bawah Rp175 juta</option>
                    <option value="175_250">Rp175 juta – Rp250 juta</option>
                    <option value="ABOVE_250">Di atas Rp250 juta</option>
                  </Select>
                </div>
                <div className="sm:col-span-3 md:hidden">
                  <Select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                    aria-label="Urutkan mobile"
                  >
                    <option value="newest">Urutkan: Terbaru</option>
                    <option value="price_asc">Harga Terendah</option>
                    <option value="price_desc">Harga Tertinggi</option>
                    <option value="km_asc">KM Terendah</option>
                    <option value="year_desc">Tahun Terbaru</option>
                  </Select>
                </div>
              </div>
            </div>

            {/* Quick Filter Pills + Desktop Sort */}
            <div className="mt-3 flex items-center justify-between gap-3 border-t border-zinc-100 pt-3">
              <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar sm:flex-wrap sm:overflow-visible">
                {PILLS.map((pill) => {
                  const active = activePill === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => {
                        setActivePill(pill.id);
                        if (isWishlistParam) syncWishlistQuery(false);
                      }}
                      className={cn(
                        'inline-flex min-h-[36px] shrink-0 items-center rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer',
                        active ? 'bg-[#0D0D0F] text-white' : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200',
                      )}
                    >
                      {pill.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    const next = activePill === 'WISHLIST' ? 'ALL' : 'WISHLIST';
                    setActivePill(next);
                    syncWishlistQuery(next === 'WISHLIST');
                  }}
                  className={cn(
                    'inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer',
                    activePill === 'WISHLIST'
                      ? 'bg-rose-600 text-white'
                      : 'bg-rose-50 text-rose-700 hover:bg-rose-100',
                  )}
                >
                  <Heart className="h-3.5 w-3.5" aria-hidden="true" /> Favorit ({wishlistCount})
                </button>
              </div>

              <div className="hidden items-center gap-2 md:flex">
                <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                <Select
                  size="sm"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                  className="w-auto min-w-[155px]"
                  aria-label="Urutkan"
                >
                  <option value="newest">Urutkan: Terbaru</option>
                  <option value="price_asc">Harga Terendah</option>
                  <option value="price_desc">Harga Tertinggi</option>
                  <option value="km_asc">KM Terendah</option>
                  <option value="year_desc">Tahun Terbaru</option>
                </Select>
              </div>
            </div>
          </div>
        </section>

        {/* Inventory Grid */}
        <section className="mx-auto max-w-7xl px-4 pt-5 sm:px-6 sm:pt-7 lg:px-8">
          <div className="mb-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-2">
                <h2 className="font-display text-lg sm:text-xl font-bold text-zinc-900">
                  Stok Showroom
                </h2>
                <span className="text-xs font-semibold text-zinc-500 tabular-nums">
                  {hasActiveFilters
                    ? `(${filteredVehicles.length} dari ${vehicles.length} unit)`
                    : `(${filteredVehicles.length} unit)`}
                </span>
              </div>
              {hasActiveFilters && (
                <Button variant="outline" size="sm" onClick={resetFilters}>
                  Reset Filter
                </Button>
              )}
            </div>

            {hasActiveFilters && (
              <div className="flex flex-wrap items-center gap-1.5" aria-label="Filter aktif">
                {activeFilterChips.map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={chip.onClear}
                    className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition hover:border-zinc-300 hover:bg-zinc-50 cursor-pointer"
                  >
                    <span>{chip.label}</span>
                    <span aria-hidden="true" className="text-zinc-400">×</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {filteredVehicles.length === 0 ? (
            vehicles.length === 0 ? (
              <EmptyState
                icon={<Car className="h-6 w-6" />}
                title="Belum ada stok aktif di katalog"
                description={
                  soldCount > 0
                    ? `Saat ini belum ada unit berstatus Ready, Coming Soon, atau Booked. Tersedia ${soldCount} unit terjual di Galeri Terjual, atau hubungi ${settings.picName} untuk pesan unit incaran Anda.`
                    : `Stok showroom sedang diperbarui. Hubungi ${settings.picName} untuk informasi unit terbaru yang akan masuk.`
                }
                action={
                  soldCount > 0 ? (
                    <Link
                      href="/terjual"
                      className="inline-flex h-10 items-center justify-center rounded-xl bg-[#0D0D0F] px-4 text-xs font-semibold text-white transition hover:bg-zinc-800"
                    >
                      Lihat Galeri Terjual ({soldCount})
                    </Link>
                  ) : undefined
                }
              />
            ) : (
              <EmptyState
                icon={<Car className="h-6 w-6" />}
                title="Unit tidak ditemukan untuk filter aktif"
                description={`Ada ${vehicles.length} unit aktif di showroom, namun tidak ada yang cocok dengan filter saat ini. Reset filter untuk melihat seluruh stok.`}
                action={<Button onClick={resetFilters}>Tampilkan Semua Unit</Button>}
              />
            )
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-3">
              {filteredVehicles.map((v) => {
                const wishlisted = isWishlisted(v.id);
                const hasManualInstallment = v.creditInstallment != null && v.creditInstallment > 0;
                const hasManualDp = v.creditMinDp != null && v.creditMinDp > 0;

                return (
                  <article
                    key={v.id}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-md"
                  >
                    {/* Photo Frame */}
                    <div className="relative aspect-[4/3] sm:aspect-[16/10] overflow-hidden bg-zinc-100">
                      <Link href={`/mobil/${v.slug}`} className="block h-full w-full">
                        <VehicleImage
                          src={v.photos[0]}
                          alt={`${v.brand} ${v.model} ${v.year}`}
                          className="transition-transform duration-500 group-hover:scale-105"
                        />
                      </Link>

                      <div className="absolute left-2 top-2 sm:left-3 sm:top-3 flex items-center gap-1.5">
                        <StatusBadge
                          status={v.status}
                          className="gap-1 px-1.5 py-0.5 text-[9px] sm:gap-1.5 sm:px-2.5 sm:text-[11px]"
                        />
                        {v.featured && (
                          <span className="hidden rounded-full bg-[#0D0D0F]/85 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm sm:inline-block">
                            Pilihan
                          </span>
                        )}
                      </div>

                      <div className="absolute right-2 top-2 sm:right-3 sm:top-3">
                        <button
                          type="button"
                          onClick={() => toggleWishlist(v.id)}
                          aria-label={wishlisted ? 'Hapus dari favorit' : 'Simpan ke favorit'}
                          aria-pressed={wishlisted}
                          className={cn(
                            'flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full shadow-xs backdrop-blur-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/40 cursor-pointer',
                            wishlisted
                              ? 'bg-rose-600 text-white'
                              : 'bg-white/95 text-zinc-700 hover:bg-white',
                          )}
                        >
                          <Heart className={cn('h-4 w-4', wishlisted && 'fill-current')} aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {/* Details */}
                    <div className="flex flex-1 flex-col p-3 sm:p-5">
                      <div className="flex items-start justify-between gap-1.5 sm:gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                            {v.brand} · {v.bodyType}
                          </p>
                          <Link
                            href={`/mobil/${v.slug}`}
                            className="mt-0.5 line-clamp-2 min-h-[2rem] sm:min-h-[2.75rem] font-display text-xs sm:text-base font-bold leading-snug text-zinc-900 hover:underline"
                          >
                            {v.model} {v.variant}
                          </Link>
                        </div>
                        <span className="shrink-0 rounded-md sm:rounded-lg bg-zinc-100 px-1.5 py-0.5 sm:px-2 sm:py-1 text-[10px] sm:text-xs font-bold text-zinc-800 tabular-nums">
                          {v.year}
                        </span>
                      </div>

                      {/* Specs */}
                      <div className="mt-2.5 sm:mt-3.5 grid grid-cols-1 gap-1 border-y border-zinc-100 py-2 sm:grid-cols-2 sm:gap-2 sm:py-3 text-[10px] sm:text-xs text-zinc-600">
                        <span className="inline-flex items-center gap-1 truncate">
                          <Settings2 className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0 text-zinc-400" aria-hidden="true" />
                          <span>{v.transmission}</span>
                          <span className="sm:hidden">· Plat {v.plateCode}</span>
                        </span>
                        {v.mileageKm > 0 ? (
                          <span className="inline-flex items-center gap-1 truncate tabular-nums">
                            <Gauge className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0 text-zinc-400" aria-hidden="true" />{' '}
                            {formatKm(v.mileageKm)}
                          </span>
                        ) : v.taxStatus === 'Hidup' ? (
                          <span className="inline-flex items-center gap-1 truncate">
                            <CheckCircle2 className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0 text-emerald-500" aria-hidden="true" />{' '}
                            Pajak Hidup
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 truncate text-amber-700">
                            <Clock className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0 text-amber-500" aria-hidden="true" />{' '}
                            Pajak Tempo
                          </span>
                        )}
                        <span className="hidden sm:inline-flex items-center gap-1.5">
                          <Fuel className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" /> {v.fuelType}
                        </span>
                        <span className="hidden sm:inline-flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" /> Plat {v.plateCode} ({v.plateRegion})
                        </span>
                      </div>

                      {/* Price */}
                      {v.priceCash !== null && (
                        <div className="mt-2.5 sm:mt-3.5">
                          <p className="font-display text-sm sm:text-xl font-extrabold text-zinc-900 tabular-nums">
                            {formatRupiah(v.priceCash)}
                          </p>
                          <p className="mt-0.5 truncate text-[10px] sm:text-xs text-zinc-500 tabular-nums">
                            {hasManualInstallment ? (
                              <>
                                {hasManualDp ? `DP ${formatCompactRupiah(v.creditMinDp!)} · ` : 'Angsuran '}
                                <span className="font-semibold text-zinc-800">
                                  {formatCompactRupiah(v.creditInstallment!)}/bln
                                </span>
                              </>
                            ) : hasManualDp ? (
                              <>
                                DP mulai{' '}
                                <span className="font-semibold text-zinc-800">
                                  {formatCompactRupiah(v.creditMinDp!)}
                                </span>
                              </>
                            ) : (
                              'Tersedia Cash & Kredit'
                            )}
                          </p>
                        </div>
                      )}

                      {/* Actions */}
                      <div className="mt-auto grid grid-cols-2 gap-1.5 sm:gap-2 pt-3 sm:pt-4">
                        <Link
                          href={`/mobil/${v.slug}`}
                          className="inline-flex h-9 sm:h-10 items-center justify-center rounded-xl bg-[#0D0D0F] px-2 sm:px-3 text-[11px] sm:text-xs font-semibold text-white transition-colors hover:bg-zinc-800"
                        >
                          <span className="sm:hidden">Detail</span>
                          <span className="hidden sm:inline">Lihat Detail</span>
                        </Link>
                        <Button
                          variant="outline"
                          size="md"
                          className="h-9 sm:h-10 gap-1.5 px-2 sm:px-3 text-[11px] sm:text-xs font-semibold text-zinc-900 border-zinc-300 hover:bg-zinc-100"
                          onClick={() => setWaModalVehicle(v)}
                        >
                          <MessageCircle className="hidden sm:inline-block h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span className="sm:hidden">Tanya</span>
                          <span className="hidden sm:inline">Tanya Admin</span>
                        </Button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Kirim Pesan ke Admin Modal */}
        <AdminInquiryModal
          open={Boolean(waModalVehicle)}
          onClose={() => setWaModalVehicle(null)}
          vehicle={waModalVehicle}
        />
      </div>
    </CustomerLayout>
  );
}
