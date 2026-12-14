import type { FormEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Fuel,
  Gauge,
  HandCoins,
  Heart,
  MapPin,
  MessageCircle,
  Pause,
  Play,
  Settings2,
} from 'lucide-react';
import {
  calculateCreditEstimate,
  cn,
  formatCompactRupiah,
  formatDateShort,
  formatKm,
  formatRupiah,
} from '../../lib/format';
import { useWishlist } from '../../hooks/useWishlist';
import { CustomerLayout } from '../../layouts/CustomerLayout';
import type { InertiaSharedProps, PublicVehicle } from '../../types/showroom';
import { Button, Input, Modal, RupiahInput, Select, Textarea } from '../../components/ui/primitives';
import { AdminInquiryModal } from '../../components/shared/AdminInquiryModal';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { VehicleImage } from '../../components/shared/VehicleImage';
import { InspectionScorecard } from '../../components/shared/InspectionScorecard';

interface TestDriveFormValues {
  customer_name: string;
  phone: string;
  vehicle_id: number;
  visit_date: string;
  visit_time: string;
  notes: string;
}

interface NegoFormValues {
  customer_name: string;
  phone: string;
  vehicle_id: number;
  source: 'Form Nego';
  offer_price: string;
  notes: string;
}

interface VehicleDetailPageProps {
  vehicle: PublicVehicle;
  similarUnits: PublicVehicle[];
}

export default function VehicleDetailPage({ vehicle, similarUnits }: VehicleDetailPageProps) {
  const { settings } = usePage<InertiaSharedProps>().props;
  const { isWishlisted, toggleWishlist } = useWishlist();

  const [selectedPhotoIdx, setSelectedPhotoIdx] = useState(0);
  const [autoPlay, setAutoPlay] = useState(
    () => typeof window === 'undefined' || !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [galleryPaused, setGalleryPaused] = useState(false);
  const touchStartXRef = useRef<number | null>(null);
  const [waOpen, setWaOpen] = useState(false);
  const [testDriveOpen, setTestDriveOpen] = useState(false);
  const [negoOpen, setNegoOpen] = useState(false);

  useEffect(() => {
    setSelectedPhotoIdx(0);
    setWaOpen(false);
    setTestDriveOpen(false);
    setNegoOpen(false);
  }, [vehicle.slug]);

  const photoCount = vehicle.photos.length;

  useEffect(() => {
    if (photoCount <= 1 || !autoPlay || galleryPaused) return;
    const timer = window.setInterval(() => {
      setSelectedPhotoIdx((prev) => (prev + 1) % photoCount);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [photoCount, autoPlay, galleryPaused, selectedPhotoIdx]);

  const tomorrowIso = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const cashPrice = vehicle.priceCash ?? 0;
  const defaultOfferPrice = String(Math.max(10_000_000, cashPrice - 5_000_000));

  const testDriveForm = useForm<TestDriveFormValues>({
    customer_name: '',
    phone: '',
    vehicle_id: Number(vehicle.id),
    visit_date: tomorrowIso,
    visit_time: '14:00 WIB',
    notes: '',
  });

  const negoForm = useForm<NegoFormValues>({
    customer_name: '',
    phone: '',
    vehicle_id: Number(vehicle.id),
    source: 'Form Nego',
    offer_price: defaultOfferPrice,
    notes: '',
  });

  useEffect(() => {
    testDriveForm.setData('vehicle_id', Number(vehicle.id));
    negoForm.setData((prev) => ({
      ...prev,
      vehicle_id: Number(vehicle.id),
      offer_price: defaultOfferPrice,
    }));
  }, [vehicle.id, defaultOfferPrice]);

  const isSold = vehicle.status === 'SOLD';
  const wishlisted = isWishlisted(vehicle.id);
  const effectiveDpPct =
    vehicle.creditMinDp != null && cashPrice > 0
      ? (vehicle.creditMinDp / cashPrice) * 100
      : 25;
  const creditFallback = calculateCreditEstimate(cashPrice, effectiveDpPct, vehicle.creditTenor ?? 60);
  const monthlyInstallment =
    vehicle.creditInstallment != null && vehicle.creditInstallment > 0
      ? vehicle.creditInstallment
      : creditFallback.monthlyInstallment;

  const fullTitle = `${vehicle.brand} ${vehicle.model} ${vehicle.variant} (${vehicle.year})`;

  const openTestDriveModal = () => {
    testDriveForm.clearErrors();
    testDriveForm.setData('vehicle_id', Number(vehicle.id));
    setTestDriveOpen(true);
  };

  const openNegoModal = () => {
    negoForm.clearErrors();
    negoForm.setData((prev) => ({
      ...prev,
      vehicle_id: Number(vehicle.id),
      source: 'Form Nego',
      offer_price: defaultOfferPrice,
    }));
    setNegoOpen(true);
  };

  const onSubmitTestDrive = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    testDriveForm.post('/test-drives', {
      preserveScroll: true,
      onSuccess: () => {
        testDriveForm.reset('customer_name', 'phone', 'notes');
        testDriveForm.clearErrors();
        setTestDriveOpen(false);
      },
    });
  };

  const onSubmitNego = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    negoForm.post('/inquiries', {
      preserveScroll: true,
      onSuccess: () => {
        negoForm.reset('customer_name', 'phone', 'notes');
        negoForm.clearErrors();
        setNegoOpen(false);
      },
    });
  };

  const specItems = [
    { label: 'Merek / Model', value: `${vehicle.brand} ${vehicle.model}` },
    { label: 'Varian', value: vehicle.variant || '-' },
    { label: 'Tahun', value: String(vehicle.year) },
    { label: 'Transmisi', value: vehicle.transmission },
    { label: 'Kilometer', value: formatKm(vehicle.mileageKm) },
    { label: 'BBM', value: vehicle.fuelType },
    { label: 'Warna', value: vehicle.color },
    { label: 'Plat', value: `${vehicle.plateCode} (${vehicle.plateRegion})` },
    ...(vehicle.taxExpiry
      ? [{ label: 'Pajak s/d', value: formatDateShort(vehicle.taxExpiry) }]
      : []),
  ];

  return (
    <CustomerLayout>
      <Head title={`${fullTitle} — ${settings.brandName} Padang`} />

      <div className="mx-auto max-w-7xl px-4 pb-24 pt-6 sm:px-6 md:pt-24 lg:px-8 lg:pb-12">
        {/* Breadcrumb */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex min-h-[40px] items-center gap-1.5 text-xs font-semibold text-zinc-600 hover:text-zinc-900"
          >
            <ArrowLeft className="h-4 w-4" /> Kembali ke Katalog
          </Link>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => toggleWishlist(vehicle.id)}
            >
              <Heart className={cn('h-3.5 w-3.5', wishlisted && 'fill-rose-600 text-rose-600')} />
              {wishlisted ? 'Tersimpan' : 'Simpan'}
            </Button>
          </div>
        </div>

        <div className="grid gap-6 lg:gap-8 lg:grid-cols-12">
          {/* Gallery: always first on mobile & top-left 8 cols on desktop */}
          <div className="lg:col-span-8 lg:col-start-1 lg:row-start-1">
            <div
              className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white"
              onMouseEnter={() => setGalleryPaused(true)}
              onMouseLeave={() => setGalleryPaused(false)}
              onFocus={() => setGalleryPaused(true)}
              onBlur={() => setGalleryPaused(false)}
              onKeyDown={(e) => {
                if (photoCount <= 1) return;
                if (e.key === 'ArrowRight') {
                  e.preventDefault();
                  setSelectedPhotoIdx((prev) => (prev + 1) % photoCount);
                } else if (e.key === 'ArrowLeft') {
                  e.preventDefault();
                  setSelectedPhotoIdx((prev) => (prev - 1 + photoCount) % photoCount);
                }
              }}
            >
              <div
                className="group relative aspect-[16/10] bg-zinc-900 select-none"
                onTouchStart={(e) => {
                  touchStartXRef.current = e.touches[0]?.clientX ?? null;
                }}
                onTouchEnd={(e) => {
                  if (touchStartXRef.current === null || photoCount <= 1) return;
                  const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
                  const delta = touchStartXRef.current - endX;
                  touchStartXRef.current = null;
                  if (Math.abs(delta) > 40) {
                    setSelectedPhotoIdx((prev) =>
                      delta > 0 ? (prev + 1) % photoCount : (prev - 1 + photoCount) % photoCount,
                    );
                  }
                }}
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={selectedPhotoIdx}
                    initial={{ opacity: 0.25 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0.25 }}
                    transition={{ duration: 0.28, ease: 'easeOut' }}
                    className="h-full w-full"
                  >
                    <VehicleImage
                      src={vehicle.photos[selectedPhotoIdx] ?? vehicle.photos[0]}
                      alt={`${fullTitle} — foto ${selectedPhotoIdx + 1}`}
                    />
                  </motion.div>
                </AnimatePresence>

                <div className="pointer-events-none absolute left-4 top-4 flex flex-wrap items-center gap-2">
                  <StatusBadge status={vehicle.status} />
                </div>

                {photoCount > 1 && (
                  <>
                    {/* Prev / Next Controls */}
                    <button
                      type="button"
                      aria-label="Foto sebelumnya"
                      onClick={() => setSelectedPhotoIdx((prev) => (prev - 1 + photoCount) % photoCount)}
                      className="absolute left-3 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs transition-opacity hover:bg-black/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 cursor-pointer"
                    >
                      <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label="Foto berikutnya"
                      onClick={() => setSelectedPhotoIdx((prev) => (prev + 1) % photoCount)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs transition-opacity hover:bg-black/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 cursor-pointer"
                    >
                      <ChevronRight className="h-5 w-5" aria-hidden="true" />
                    </button>

                    {/* Slide Counter & Auto-play Toggle */}
                    <div className="absolute bottom-3 right-3 flex items-center gap-1.5">
                      <span className="rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-xs tabular-nums">
                        {selectedPhotoIdx + 1} / {photoCount}
                      </span>
                      <button
                        type="button"
                        onClick={() => setAutoPlay((v) => !v)}
                        aria-label={autoPlay ? 'Jeda slide otomatis' : 'Putar slide otomatis'}
                        aria-pressed={autoPlay}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-xs transition-colors hover:bg-black/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 cursor-pointer"
                      >
                        {autoPlay ? (
                          <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>
                    </div>

                    {/* Subtle Auto-slide Progress Bar */}
                    {autoPlay && !galleryPaused && (
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-white/20">
                        <motion.div
                          key={`progress-${selectedPhotoIdx}`}
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: 1 }}
                          transition={{ duration: 4.5, ease: 'linear' }}
                          style={{ transformOrigin: 'left center' }}
                          className="h-full w-full bg-white/90"
                        />
                      </div>
                    )}
                  </>
                )}
              </div>
              {photoCount > 1 && (
                <div className="flex gap-2.5 overflow-x-auto border-t border-zinc-100 p-3">
                  {vehicle.photos.map((photo, idx) => (
                    <button
                      key={photo + idx}
                      type="button"
                      aria-label={`Lihat foto ${idx + 1}`}
                      aria-current={selectedPhotoIdx === idx ? 'true' : undefined}
                      onClick={() => setSelectedPhotoIdx(idx)}
                      className={cn(
                        'h-16 w-24 shrink-0 overflow-hidden rounded-xl border-2 transition-opacity cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/40',
                        selectedPhotoIdx === idx ? 'border-[#0D0D0F] opacity-100' : 'border-transparent opacity-65 hover:opacity-100',
                      )}
                    >
                      <VehicleImage src={photo} alt={`${vehicle.model} foto ${idx + 1}`} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Summary & Conversion Card */}
          <div className="lg:col-span-4 lg:col-start-9 lg:row-start-1 lg:row-span-2">
            <div className="lg:sticky lg:top-20 space-y-4">
              <div className="rounded-2xl border border-zinc-200/90 bg-white p-5 sm:p-6 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    {vehicle.code}
                  </span>
                  <StatusBadge status={vehicle.status} />
                </div>

                <h1 className="mt-2 font-display text-xl sm:text-2xl font-extrabold text-zinc-900">{fullTitle}</h1>

                <div className="mt-3 flex flex-wrap gap-3 text-xs text-zinc-600">
                  <span className="inline-flex items-center gap-1">
                    <Settings2 className="h-3.5 w-3.5 text-zinc-400" /> {vehicle.transmission}
                  </span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Gauge className="h-3.5 w-3.5 text-zinc-400" /> {formatKm(vehicle.mileageKm)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Fuel className="h-3.5 w-3.5 text-zinc-400" /> {vehicle.fuelType}
                  </span>
                </div>

                {/* Price block is completely hidden for SOLD units */}
                {!isSold && vehicle.priceCash !== null && (
                  <div className="mt-4 sm:mt-5 rounded-xl bg-zinc-50 p-4">
                    <p className="text-[11px] font-medium text-zinc-500">
                      Harga Cash Showroom
                    </p>
                    <p className="mt-0.5 font-display text-2xl sm:text-3xl font-extrabold text-zinc-900 tabular-nums">
                      {formatRupiah(vehicle.priceCash)}
                    </p>
                    <div className="mt-1 space-y-0.5 text-xs text-zinc-500 tabular-nums">
                      <p>
                        {vehicle.creditInstallment ? 'Angsuran kredit ' : 'Estimasi kredit mulai '}
                        <strong className="text-zinc-900">
                          {formatCompactRupiah(monthlyInstallment)}/bln
                        </strong>
                        {vehicle.creditTenor ? ` × ${vehicle.creditTenor} bln` : ''}
                      </p>
                      {(vehicle.creditMinDp != null || vehicle.creditInsurance) && (
                        <p className="text-[11px] text-zinc-500">
                          {[
                            vehicle.creditMinDp != null
                              ? `DP mulai ${formatCompactRupiah(vehicle.creditMinDp)}`
                              : null,
                            vehicle.creditInsurance ? `Asuransi ${vehicle.creditInsurance}` : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {isSold ? (
                  <div className="mt-4 space-y-3 rounded-xl border border-zinc-200 bg-zinc-900 p-4 text-xs text-zinc-300">
                    <p>
                      Unit ini telah terjual
                      {vehicle.buyerName ? (
                        <>
                          {' '}kepada <strong className="text-white">{vehicle.buyerName}</strong>
                        </>
                      ) : null}
                      {vehicle.soldAt ? <> pada {formatDateShort(vehicle.soldAt)}</> : null}.
                    </p>
                    {vehicle.buyerQuote && (
                      <blockquote className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-3 text-[11px] italic leading-relaxed text-zinc-200">
                        “{vehicle.buyerQuote}”
                      </blockquote>
                    )}
                    <p>Hubungi {settings.picName} untuk pencarian unit serupa!</p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full border-zinc-700 bg-white text-[#0D0D0F] hover:bg-zinc-200"
                      onClick={() => setWaOpen(true)}
                    >
                      <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Cari Unit Serupa ke Admin
                    </Button>
                  </div>
                ) : (
                  <div className="mt-4 sm:mt-5 space-y-2">
                    <Button
                      variant="primary"
                      size="md"
                      className="h-11 w-full gap-1.5 text-xs sm:text-sm"
                      title={`Kirim pesan ke Admin (${settings.picName})`}
                      onClick={() => setWaOpen(true)}
                    >
                      <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Tanya Admin</span>
                    </Button>
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        variant="secondary"
                        size="md"
                        className="h-10 w-full gap-1.5 px-2 text-xs whitespace-nowrap"
                        title="Jadwalkan Cek Unit / Test Drive"
                        onClick={openTestDriveModal}
                      >
                        <CalendarClock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Test Drive</span>
                      </Button>
                      <Button
                        variant="outline"
                        size="md"
                        className="h-10 w-full gap-1.5 px-2 text-xs whitespace-nowrap"
                        title="Ajukan Nego / Booking Unit"
                        onClick={openNegoModal}
                      >
                        <HandCoins className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Nego</span>
                      </Button>
                    </div>
                  </div>
                )}

                <div className="mt-4 sm:mt-5 border-t border-zinc-100 pt-4 text-xs text-zinc-500 space-y-1.5">
                  <p className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400" />
                    <span>{settings.address}</span>
                  </p>
                  <p className="pl-5 text-[11px]">{settings.operatingHours}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Below Summary on mobile, bottom-left 8 cols on desktop: Specs, Inspection, Credit */}
          <div className="space-y-6 lg:col-span-8 lg:col-start-1 lg:row-start-2">
            {/* Description & Highlights */}
            <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 sm:p-6">
              <h2 className="font-display text-lg font-bold text-zinc-900">Ringkasan Unit</h2>
              <p className="mt-2 text-sm leading-relaxed text-zinc-600">{vehicle.description}</p>
              {vehicle.highlights.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {vehicle.highlights.map((hl) => (
                    <span
                      key={hl}
                      className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 text-xs font-medium text-zinc-700"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" /> {hl}
                    </span>
                  ))}
                </div>
              )}

              {/* Complete Spec Grid */}
              <div className="mt-5 grid grid-cols-3 gap-2 sm:gap-3 border-t border-zinc-100 pt-5">
                {specItems.map((spec) => (
                  <div key={spec.label} className="min-w-0 rounded-xl bg-zinc-50/80 p-2.5 sm:p-3">
                    <p className="truncate text-[10px] sm:text-[11px] text-zinc-500">{spec.label}</p>
                    <p className="mt-0.5 line-clamp-2 text-[11px] sm:text-xs font-semibold leading-snug text-zinc-900 tabular-nums">
                      {spec.value}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Inspection Transparency */}
            <InspectionScorecard score={vehicle.inspectionScore} checklist={vehicle.inspectionChecklist} />
          </div>
        </div>

        {/* Similar Units */}
        {similarUnits.length > 0 && (
          <section className="mt-10 sm:mt-14">
            <h2 className="font-display text-lg font-bold text-zinc-900">Unit {vehicle.bodyType} Lainnya</h2>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-5">
              {similarUnits.map((u) => (
                <Link
                  key={u.id}
                  href={`/mobil/${u.slug}`}
                  className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white transition hover:shadow-md"
                >
                  <div className="relative aspect-[16/10] bg-zinc-100">
                    <VehicleImage src={u.photos[0]} alt={u.model} />
                    <div className="absolute left-2 top-2 sm:left-3 sm:top-3">
                      <StatusBadge
                        status={u.status}
                        className="gap-1 px-1.5 py-0.5 text-[9px] sm:gap-1.5 sm:px-2.5 sm:text-[11px]"
                      />
                    </div>
                  </div>
                  <div className="p-3 sm:p-4">
                    <p className="line-clamp-2 font-display text-xs sm:text-sm font-bold leading-snug text-zinc-900">
                      {u.brand} {u.model} {u.variant} ({u.year})
                    </p>
                    {u.priceCash !== null && (
                      <p className="mt-1 font-display text-sm sm:text-base font-extrabold text-zinc-900 tabular-nums">
                        {formatRupiah(u.priceCash)}
                      </p>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Mobile Sticky Thumb-Zone CTA Bar */}
        {!isSold && vehicle.priceCash !== null && (
          <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-zinc-200 bg-white/95 px-4 pt-3 pb-safe shadow-[0_-4px_20px_rgba(0,0,0,0.06)] backdrop-blur-md lg:hidden">
            <div className="min-w-0">
              <p className="text-[10px] text-zinc-500">Harga Cash</p>
              <p className="truncate font-display text-base font-extrabold text-zinc-900 tabular-nums">
                {formatRupiah(vehicle.priceCash)}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button variant="outline" size="md" className="h-11 px-3.5 text-xs" onClick={openTestDriveModal}>
                Test Drive
              </Button>
              <Button variant="primary" size="md" className="h-11 px-3.5 text-xs" onClick={() => setWaOpen(true)}>
                <MessageCircle className="h-4 w-4" aria-hidden="true" /> Tanya Admin
              </Button>
            </div>
          </div>
        )}

        {/* Modal 1: Kirim Pesan ke Admin */}
        <AdminInquiryModal open={waOpen} onClose={() => setWaOpen(false)} vehicle={vehicle} />

        {/* Modal 2: Test Drive Booking */}
        <Modal
          open={testDriveOpen}
          onClose={() => setTestDriveOpen(false)}
          title="Jadwalkan Cek Unit / Test Drive"
          subtitle={`${fullTitle} · ${settings.address}`}
        >
          <form onSubmit={onSubmitTestDrive} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="td-name">Nama Lengkap *</label>
                <Input
                  id="td-name"
                  required
                  value={testDriveForm.data.customer_name}
                  onChange={(e) => testDriveForm.setData('customer_name', e.target.value)}
                  placeholder="Randi Pratama"
                  aria-invalid={testDriveForm.errors.customer_name ? 'true' : undefined}
                />
                {testDriveForm.errors.customer_name && (
                  <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                    {testDriveForm.errors.customer_name}
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="td-phone">No. WhatsApp *</label>
                <Input
                  id="td-phone"
                  required
                  type="tel"
                  value={testDriveForm.data.phone}
                  onChange={(e) => testDriveForm.setData('phone', e.target.value)}
                  placeholder="0812-xxxx-xxxx"
                  aria-invalid={testDriveForm.errors.phone ? 'true' : undefined}
                />
                {testDriveForm.errors.phone && (
                  <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                    {testDriveForm.errors.phone}
                  </p>
                )}
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="td-visit-date">Tanggal Kunjungan *</label>
                <Input
                  id="td-visit-date"
                  required
                  type="date"
                  value={testDriveForm.data.visit_date}
                  onChange={(e) => testDriveForm.setData('visit_date', e.target.value)}
                  aria-invalid={testDriveForm.errors.visit_date ? 'true' : undefined}
                />
                {testDriveForm.errors.visit_date && (
                  <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                    {testDriveForm.errors.visit_date}
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="td-visit-time">Jam Kunjungan *</label>
                <Select
                  id="td-visit-time"
                  value={testDriveForm.data.visit_time}
                  onChange={(e) => testDriveForm.setData('visit_time', e.target.value)}
                  aria-invalid={testDriveForm.errors.visit_time ? 'true' : undefined}
                >
                  <option value="10:00 WIB">10:00 WIB</option>
                  <option value="11:30 WIB">11:30 WIB</option>
                  <option value="14:00 WIB">14:00 WIB</option>
                  <option value="16:00 WIB">16:00 WIB</option>
                </Select>
                {testDriveForm.errors.visit_time && (
                  <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                    {testDriveForm.errors.visit_time}
                  </p>
                )}
              </div>
            </div>
            <div>
              <label htmlFor="td-notes">Catatan Tambahan</label>
              <Textarea
                id="td-notes"
                rows={2}
                value={testDriveForm.data.notes}
                onChange={(e) => testDriveForm.setData('notes', e.target.value)}
                placeholder="Tulis catatan kunjungan atau permintaan simulasi kredit…"
                aria-invalid={testDriveForm.errors.notes ? 'true' : undefined}
              />
              {testDriveForm.errors.notes && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                  {testDriveForm.errors.notes}
                </p>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={testDriveForm.processing}
                onClick={() => setTestDriveOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={testDriveForm.processing}>
                {testDriveForm.processing ? 'Mengirim…' : 'Konfirmasi Jadwal Kunjungan'}
              </Button>
            </div>
          </form>
        </Modal>

        {/* Modal 3: Ajukan Nego / Booking */}
        <Modal
          open={negoOpen}
          onClose={() => setNegoOpen(false)}
          title="Ajukan Penawaran Harga / Booking"
          subtitle={vehicle.priceCash !== null ? `${fullTitle} · Harga Cash ${formatRupiah(vehicle.priceCash)}` : fullTitle}
        >
          <form onSubmit={onSubmitNego} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="nego-name">Nama Lengkap *</label>
                <Input
                  id="nego-name"
                  required
                  value={negoForm.data.customer_name}
                  onChange={(e) => negoForm.setData('customer_name', e.target.value)}
                  placeholder="Budi Santoso"
                  aria-invalid={negoForm.errors.customer_name ? 'true' : undefined}
                />
                {negoForm.errors.customer_name && (
                  <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                    {negoForm.errors.customer_name}
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="nego-phone">No. WhatsApp *</label>
                <Input
                  id="nego-phone"
                  required
                  type="tel"
                  value={negoForm.data.phone}
                  onChange={(e) => negoForm.setData('phone', e.target.value)}
                  placeholder="0812-xxxx-xxxx"
                  aria-invalid={negoForm.errors.phone ? 'true' : undefined}
                />
                {negoForm.errors.phone && (
                  <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                    {negoForm.errors.phone}
                  </p>
                )}
              </div>
            </div>
            <div>
              <label htmlFor="nego-offer">Harga Penawaran (Rp) *</label>
              <RupiahInput
                id="nego-offer"
                required
                value={negoForm.data.offer_price}
                onValueChange={(val) => negoForm.setData('offer_price', val === null ? '' : String(val))}
                placeholder="215.000.000"
                aria-invalid={negoForm.errors.offer_price ? 'true' : undefined}
              />
              {negoForm.errors.offer_price && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                  {negoForm.errors.offer_price}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="nego-notes">Rencana Pembayaran / Catatan</label>
              <Textarea
                id="nego-notes"
                rows={2}
                value={negoForm.data.notes}
                onChange={(e) => negoForm.setData('notes', e.target.value)}
                placeholder="Tulis rencana pembayaran atau catatan penawaran…"
                aria-invalid={negoForm.errors.notes ? 'true' : undefined}
              />
              {negoForm.errors.notes && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                  {negoForm.errors.notes}
                </p>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={negoForm.processing}
                onClick={() => setNegoOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={negoForm.processing}>
                {negoForm.processing ? 'Mengirim...' : `Kirim Penawaran ke ${settings.picName}`}
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </CustomerLayout>
  );
}
