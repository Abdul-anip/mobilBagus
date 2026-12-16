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
  buildAdminWhatsAppUrl,
  buildVehiclePublicUrl,
  cn,
  formatCompactRupiah,
  formatDateShort,
  formatKm,
  formatRupiah,
  openWhatsAppRedirect,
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
  whatsapp_consent: boolean;
  website: string;
}

interface NegoFormValues {
  customer_name: string;
  phone: string;
  vehicle_id: number;
  source: 'Form Nego';
  offer_price: string;
  notes: string;
  whatsapp_consent: boolean;
  website: string;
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

  const toLocalIsoDate = (offsetDays = 0): string => {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };
  const todayIso = toLocalIsoDate(0);
  const tomorrowIso = toLocalIsoDate(1);
  const maxBookingIso = toLocalIsoDate(30);

  const testDriveForm = useForm<TestDriveFormValues>({
    customer_name: '',
    phone: '',
    vehicle_id: Number(vehicle.id),
    visit_date: tomorrowIso,
    visit_time: '14:00 WIB',
    notes: '',
    whatsapp_consent: false,
    website: '',
  });

  const negoForm = useForm<NegoFormValues>({
    customer_name: '',
    phone: '',
    vehicle_id: Number(vehicle.id),
    source: 'Form Nego',
    offer_price: '',
    notes: '',
    whatsapp_consent: false,
    website: '',
  });

  useEffect(() => {
    testDriveForm.setData('vehicle_id', Number(vehicle.id));
    negoForm.setData((prev) => ({
      ...prev,
      vehicle_id: Number(vehicle.id),
      offer_price: '',
    }));
  }, [vehicle.id]);

  const isSold = vehicle.status === 'SOLD';
  const wishlisted = isWishlisted(vehicle.id);
  const hasManualInstallment = vehicle.creditInstallment != null && vehicle.creditInstallment > 0;
  const hasManualDp = vehicle.creditMinDp != null && vehicle.creditMinDp > 0;

  const modelTitle = [vehicle.brand, vehicle.model, vehicle.variant].filter(Boolean).join(' ');
  const fullTitle = `${modelTitle} (${vehicle.year})`;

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
      offer_price: '',
    }));
    setNegoOpen(true);
  };

  const onSubmitTestDrive = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const submittedName = testDriveForm.data.customer_name.trim();
    const visitDate = testDriveForm.data.visit_date;
    const visitTime = testDriveForm.data.visit_time.trim();
    const formattedTime = /wib$/i.test(visitTime) ? visitTime : `${visitTime} WIB`;
    const submittedNotes = testDriveForm.data.notes.trim();
    const vehicleUrl = buildVehiclePublicUrl(vehicle.slug);
    const waMessage = [
      `Halo Admin ${settings.brandName}, saya ingin menjadwalkan cek unit / test drive:`,
      `Nama: ${submittedName}`,
      `Unit: ${fullTitle}`,
      `Jadwal: ${formatDateShort(visitDate)} pukul ${formattedTime}`,
      submittedNotes ? `Catatan: ${submittedNotes}` : null,
      vehicleUrl ? `\nLink unit: ${vehicleUrl}` : null,
    ]
      .filter(Boolean)
      .join('\n');
    const waUrl = buildAdminWhatsAppUrl(settings.whatsappNumber, waMessage);

    testDriveForm.post('/test-drives', {
      preserveScroll: true,
      onSuccess: () => {
        testDriveForm.reset('customer_name', 'phone', 'notes', 'whatsapp_consent');
        testDriveForm.clearErrors();
        setTestDriveOpen(false);
        openWhatsAppRedirect(waUrl);
      },
    });
  };

  const onSubmitNego = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const submittedName = negoForm.data.customer_name.trim();
    const offerValue = Number(negoForm.data.offer_price);
    const submittedNotes = negoForm.data.notes.trim();
    const vehicleUrl = buildVehiclePublicUrl(vehicle.slug);
    const waMessage = [
      `Halo Admin ${settings.brandName}, saya ingin mengajukan penawaran harga:`,
      `Nama: ${submittedName}`,
      `Unit: ${fullTitle}`,
      Number.isFinite(offerValue) && offerValue > 0 ? `Penawaran: ${formatRupiah(offerValue)}` : null,
      submittedNotes ? `Catatan: ${submittedNotes}` : null,
      vehicleUrl ? `\nLink unit: ${vehicleUrl}` : null,
    ]
      .filter(Boolean)
      .join('\n');
    const waUrl = buildAdminWhatsAppUrl(settings.whatsappNumber, waMessage);

    negoForm.post('/inquiries', {
      preserveScroll: true,
      onSuccess: () => {
        negoForm.reset('customer_name', 'phone', 'offer_price', 'notes', 'whatsapp_consent');
        negoForm.clearErrors();
        setNegoOpen(false);
        openWhatsAppRedirect(waUrl);
      },
    });
  };

  const specItems = [
    { label: 'Merek / Model', value: `${vehicle.brand} ${vehicle.model}` },
    ...(vehicle.variant ? [{ label: 'Varian', value: vehicle.variant }] : []),
    { label: 'Tahun', value: String(vehicle.year) },
    { label: 'Transmisi', value: vehicle.transmission },
    ...(vehicle.mileageKm > 0 ? [{ label: 'Kilometer', value: formatKm(vehicle.mileageKm) }] : []),
    { label: 'BBM', value: vehicle.fuelType },
    ...(vehicle.color && vehicle.color !== '-' ? [{ label: 'Warna', value: vehicle.color }] : []),
    { label: 'Plat', value: `${vehicle.plateCode} (${vehicle.plateRegion})` },
    {
      label: vehicle.taxExpiry ? 'Pajak s/d' : 'Status Pajak',
      value: vehicle.taxExpiry ? formatDateShort(vehicle.taxExpiry) : vehicle.taxStatus,
    },
  ];

  return (
    <CustomerLayout>
      <Head title={`${fullTitle} — ${settings.brandName} Padang`} />

      <div className="mx-auto w-full max-w-7xl px-3.5 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-3.5 sm:px-6 sm:pt-6 md:pt-24 lg:px-8 lg:pb-12">
        {/* Breadcrumb */}
        <div className="mb-3 sm:mb-5 flex items-center justify-between gap-2">
          <Link
            href="/"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg text-xs font-semibold text-zinc-600 transition-colors hover:text-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/25"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" /> Kembali ke Katalog
          </Link>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => toggleWishlist(vehicle.id)}
            >
              <Heart className={cn('h-3.5 w-3.5', wishlisted && 'fill-rose-600 text-rose-600')} aria-hidden="true" />
              {wishlisted ? 'Tersimpan' : 'Simpan'}
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-12 lg:gap-8">
          {/* Gallery: always first on mobile & top-left 8 cols on desktop */}
          <div className="min-w-0 lg:col-span-8 lg:col-start-1 lg:row-start-1">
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
                <div className="flex gap-2 overflow-x-auto no-scrollbar border-t border-zinc-100 p-2.5 sm:gap-2.5 sm:p-3">
                  {vehicle.photos.map((photo, idx) => (
                    <button
                      key={photo + idx}
                      type="button"
                      aria-label={`Lihat foto ${idx + 1}`}
                      aria-current={selectedPhotoIdx === idx ? 'true' : undefined}
                      onClick={() => setSelectedPhotoIdx(idx)}
                      className={cn(
                        'h-13 w-20 sm:h-16 sm:w-24 shrink-0 overflow-hidden rounded-xl border-2 transition-opacity cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/40',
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
          <div className="min-w-0 lg:col-span-4 lg:col-start-9 lg:row-start-1 lg:row-span-2">
            <div className="lg:sticky lg:top-20 space-y-4">
              <div className="rounded-2xl border border-zinc-200/90 bg-white p-4 sm:p-6 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-zinc-400 tabular-nums">
                    {vehicle.brand} · {vehicle.year} · Plat {vehicle.plateCode}
                  </span>
                  <StatusBadge status={vehicle.status} className="hidden lg:inline-flex" />
                </div>

                <h1 className="mt-1.5 sm:mt-2 font-display text-lg sm:text-2xl font-extrabold leading-snug text-zinc-900">
                  {modelTitle}
                </h1>

                <div className="mt-2.5 sm:mt-3 flex flex-wrap gap-x-3 gap-y-1.5 text-xs text-zinc-600">
                  <span className="inline-flex items-center gap-1">
                    <Settings2 className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" /> {vehicle.transmission}
                  </span>
                  {vehicle.mileageKm > 0 && (
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Gauge className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" /> {formatKm(vehicle.mileageKm)}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <Fuel className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" /> {vehicle.fuelType}
                  </span>
                </div>

                {/* Price block is completely hidden for SOLD units */}
                {!isSold && vehicle.priceCash !== null && (
                  <div className="mt-3.5 sm:mt-5 rounded-xl bg-zinc-50 p-3.5 sm:p-4">
                    <p className="text-[11px] font-medium text-zinc-500">
                      Harga Cash Showroom
                    </p>
                    <p className="mt-0.5 font-display text-2xl sm:text-3xl font-extrabold text-zinc-900 tabular-nums">
                      {formatRupiah(vehicle.priceCash)}
                    </p>
                    <div className="mt-1 space-y-0.5 text-xs text-zinc-500 tabular-nums">
                      {hasManualInstallment ? (
                        <p>
                          Angsuran kredit{' '}
                          <strong className="text-zinc-900">
                            {formatCompactRupiah(vehicle.creditInstallment!)}/bln
                          </strong>
                          {vehicle.creditTenor ? ` × ${vehicle.creditTenor} bln` : ''}
                        </p>
                      ) : hasManualDp ? (
                        <p>
                          DP kredit mulai{' '}
                          <strong className="text-zinc-900">
                            {formatCompactRupiah(vehicle.creditMinDp!)}
                          </strong>
                        </p>
                      ) : (
                        <p>Tersedia Cash & Kredit — hubungi admin untuk simulasi.</p>
                      )}
                      {(hasManualDp || vehicle.creditInsurance) && (hasManualInstallment || vehicle.creditInsurance) && (
                        <p className="text-[11px] text-zinc-500">
                          {[
                            hasManualInstallment && hasManualDp
                              ? `DP mulai ${formatCompactRupiah(vehicle.creditMinDp!)}`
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
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400" aria-hidden="true" />
                    <span className="min-w-0 break-words">{settings.address}</span>
                  </p>
                  <p className="pl-5 text-[11px]">{settings.operatingHours}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Below Summary on mobile, bottom-left 8 cols on desktop: Specs, Inspection, Credit */}
          <div className="min-w-0 space-y-4 sm:space-y-6 lg:col-span-8 lg:col-start-1 lg:row-start-2">
            {/* Description & Highlights */}
            <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 sm:p-6">
              <h2 className="font-display text-base sm:text-lg font-bold text-zinc-900">Ringkasan Unit</h2>
              {vehicle.description && (
                <p className="mt-2 break-words text-sm leading-relaxed text-zinc-600">{vehicle.description}</p>
              )}
              {vehicle.highlights.length > 0 && (
                <div className="mt-3.5 flex flex-wrap gap-1.5 sm:gap-2">
                  {vehicle.highlights.map((hl) => (
                    <span
                      key={hl}
                      className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] sm:text-xs font-medium text-zinc-700"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
                      <span className="truncate">{hl}</span>
                    </span>
                  ))}
                </div>
              )}

              {/* Complete Spec Grid: 2 cols on narrow phones (<420px), 3 cols on wider phones/desktop */}
              <div className="mt-4 sm:mt-5 grid grid-cols-2 min-[420px]:grid-cols-3 gap-2 sm:gap-3 border-t border-zinc-100 pt-4 sm:pt-5">
                {specItems.map((spec) => (
                  <div key={spec.label} className="min-w-0 rounded-xl bg-zinc-50/80 p-2.5 sm:p-3">
                    <p className="truncate text-[10px] sm:text-[11px] text-zinc-500">{spec.label}</p>
                    <p className="mt-0.5 line-clamp-2 break-words text-xs font-semibold leading-snug text-zinc-900 tabular-nums">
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
          <section className="mt-8 sm:mt-14">
            <h2 className="font-display text-base sm:text-lg font-bold text-zinc-900">Unit {vehicle.bodyType} Lainnya</h2>
            <div className="mt-3.5 sm:mt-4 grid grid-cols-2 gap-3 sm:gap-5">
              {similarUnits.map((u) => (
                <Link
                  key={u.id}
                  href={`/mobil/${u.slug}`}
                  className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-zinc-200/80 bg-white transition-shadow hover:shadow-md"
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
                  <div className="flex flex-1 flex-col p-3 sm:p-4">
                    <p className="line-clamp-2 min-h-[2rem] sm:min-h-[2.5rem] font-display text-xs sm:text-sm font-bold leading-snug text-zinc-900">
                      {u.brand} {u.model} {u.variant} ({u.year})
                    </p>
                    {u.priceCash !== null && (
                      <p className="mt-auto pt-1.5 font-display text-sm sm:text-base font-extrabold text-zinc-900 tabular-nums">
                        {formatRupiah(u.priceCash)}
                      </p>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Mobile Sticky Thumb-Zone CTA Bar: full price never truncates on 320px–430px+ */}
        {!isSold && vehicle.priceCash !== null && (
          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white/95 pt-2.5 pb-safe px-safe shadow-[0_-4px_20px_rgba(0,0,0,0.06)] backdrop-blur-md lg:hidden">
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 sm:px-6">
              <div className="shrink-0">
                <p className="text-[10px] leading-none text-zinc-500">Harga Cash</p>
                <p className="mt-1 whitespace-nowrap font-display text-sm min-[380px]:text-[15px] sm:text-base font-extrabold leading-none text-zinc-900 tabular-nums">
                  {formatRupiah(vehicle.priceCash)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                <Button
                  variant="outline"
                  size="md"
                  aria-label="Jadwalkan Test Drive"
                  className="h-10 w-10 px-0 min-[360px]:w-auto min-[360px]:px-3 text-xs whitespace-nowrap"
                  onClick={openTestDriveModal}
                >
                  <CalendarClock className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="hidden min-[360px]:inline min-[410px]:hidden">Jadwal</span>
                  <span className="hidden min-[410px]:inline">Test Drive</span>
                </Button>
                <Button
                  variant="primary"
                  size="md"
                  className="h-10 px-3 min-[390px]:px-3.5 text-xs whitespace-nowrap"
                  onClick={() => setWaOpen(true)}
                >
                  <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="min-[410px]:hidden">Tanya</span>
                  <span className="hidden min-[410px]:inline">Tanya Admin</span>
                </Button>
              </div>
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
            {testDriveForm.errors.vehicle_id && (
              <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-[#DC2626] dark:bg-red-950/30 dark:text-red-400">
                {testDriveForm.errors.vehicle_id}
              </p>
            )}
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
                  min={todayIso}
                  max={maxBookingIso}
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
            <div className="sr-only" aria-hidden="true">
              <label htmlFor="td-website">Website</label>
              <input
                id="td-website"
                name="website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={testDriveForm.data.website}
                onChange={(e) => testDriveForm.setData('website', e.target.value)}
              />
            </div>
            <div>
              <label className="flex items-start gap-2.5 text-xs font-medium text-zinc-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  required
                  checked={testDriveForm.data.whatsapp_consent}
                  onChange={(e) => testDriveForm.setData('whatsapp_consent', e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-zinc-300 accent-[#0D0D0F]"
                />
                <span>Saya setuju dihubungi via WhatsApp oleh tim {settings.brandName} Padang.</span>
              </label>
              {testDriveForm.errors.whatsapp_consent && (
                <p role="alert" className="mt-1 text-xs font-medium text-[#DC2626] dark:text-red-400">
                  {testDriveForm.errors.whatsapp_consent}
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
                {testDriveForm.processing ? 'Mengirim…' : 'Konfirmasi & Lanjut ke WhatsApp'}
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
            {negoForm.errors.vehicle_id && (
              <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-[#DC2626] dark:bg-red-950/30 dark:text-red-400">
                {negoForm.errors.vehicle_id}
              </p>
            )}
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
            <div className="sr-only" aria-hidden="true">
              <label htmlFor="nego-website">Website</label>
              <input
                id="nego-website"
                name="website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={negoForm.data.website}
                onChange={(e) => negoForm.setData('website', e.target.value)}
              />
            </div>
            <div>
              <label className="flex items-start gap-2.5 text-xs font-medium text-zinc-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  required
                  checked={negoForm.data.whatsapp_consent}
                  onChange={(e) => negoForm.setData('whatsapp_consent', e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-zinc-300 accent-[#0D0D0F]"
                />
                <span>Saya setuju dihubungi via WhatsApp oleh tim {settings.brandName} Padang.</span>
              </label>
              {negoForm.errors.whatsapp_consent && (
                <p role="alert" className="mt-1 text-xs font-medium text-[#DC2626] dark:text-red-400">
                  {negoForm.errors.whatsapp_consent}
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
                {negoForm.processing ? 'Mengirim…' : 'Kirim Penawaran & Buka WhatsApp'}
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </CustomerLayout>
  );
}
