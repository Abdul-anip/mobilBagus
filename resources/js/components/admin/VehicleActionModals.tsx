import { useEffect, useRef, useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import { useForm } from 'react-hook-form';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ImagePlus,
  Star,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { canViewFinancialCosts, cn, formatRupiah } from '../../lib/format';
import { compressImageToFile, MAX_VEHICLE_PHOTOS } from '../../lib/imageUpload';
import type {
  AdminVehicle,
  BodyType,
  CreditInsuranceType,
  FuelType,
  InertiaSharedProps,
  InspectionCategory,
  PaymentMethod,
  TransmissionType,
  VehicleStatus,
} from '../../types/showroom';
import { Button, Input, Modal, Select, Textarea } from '../ui/primitives';

interface VehicleFormValues {
  brand: string;
  model: string;
  variant: string;
  year: number;
  transmission: TransmissionType;
  taxStatus: 'Hidup' | 'Segera Jatuh Tempo';
  status: Exclude<VehicleStatus, 'SOLD'>;
  priceCash: number;
  purchaseCost: number;
  reconditioningCost: number;
  creditMinDp: string;
  creditInstallment: string;
  creditTenor: string;
  creditInsurance: CreditInsuranceType;
  // Optional catalog specs
  bodyType: BodyType;
  fuelType: FuelType;
  mileageKm: string;
  color: string;
  plateCode: string;
  plateRegion: string;
  taxExpiry: string;
  featured: boolean;
  highlightsText: string;
  description: string;
}

interface PhotoEntry {
  uid: string;
  previewUrl: string;
  existingId?: number;
  file?: File;
  objectUrl?: string;
}

const QC_CATEGORIES: Array<{ key: InspectionCategory['key']; label: string }> = [
  { key: 'eksterior', label: 'Eksterior & Rangka' },
  { key: 'interior', label: 'Interior & AC' },
  { key: 'mesin', label: 'Mesin & Transmisi' },
  { key: 'kakiKaki', label: 'Kaki-kaki & Pengereman' },
  { key: 'dokumen', label: 'Dokumen BPKB & STNK' },
];

const DEFAULT_FORM_VALUES: VehicleFormValues = {
  brand: 'Toyota',
  model: '',
  variant: '',
  year: 2021,
  transmission: 'Matic',
  taxStatus: 'Hidup',
  status: 'READY',
  priceCash: 215_000_000,
  purchaseCost: 192_000_000,
  reconditioningCost: 2_500_000,
  creditMinDp: '',
  creditInstallment: '',
  creditTenor: '48',
  creditInsurance: 'Kombinasi',
  bodyType: 'MPV',
  fuelType: 'Bensin',
  mileageKm: '',
  color: 'Putih',
  plateCode: 'BA',
  plateRegion: 'Padang',
  taxExpiry: '',
  featured: false,
  highlightsText: '',
  description: '',
};

function createBlankChecklist(): InspectionCategory[] {
  return QC_CATEGORIES.map((item) => ({
    key: item.key,
    label: item.label,
    score: 0,
    status: 'Perlu Perhatian',
    notes: '',
  }));
}

function parseOptionalInt(val: string): number | null {
  const trimmed = val.trim();
  if (trimmed === '') return null;
  const n = Number(trimmed);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}

export function VehicleFormModal({
  open,
  vehicle,
  onClose,
}: {
  open: boolean;
  vehicle: AdminVehicle | null;
  onClose: () => void;
}) {
  const { props } = usePage<InertiaSharedProps>();
  const role = props.auth.user?.role ?? 'sales';
  const showFinancials = canViewFinancialCosts(role);

  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [catalogDetailsOpen, setCatalogDetailsOpen] = useState(false);
  const [photoEntries, setPhotoEntries] = useState<PhotoEntry[]>([]);
  const [formChecklist, setFormChecklist] = useState<InspectionCategory[]>(createBlankChecklist);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const photoEntriesRef = useRef<PhotoEntry[]>([]);

  const form = useForm<VehicleFormValues>({ defaultValues: DEFAULT_FORM_VALUES });

  useEffect(() => {
    photoEntriesRef.current = photoEntries;
  }, [photoEntries]);

  useEffect(() => {
    return () => {
      for (const entry of photoEntriesRef.current) {
        if (entry.objectUrl) URL.revokeObjectURL(entry.objectUrl);
      }
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    // Revoke any previous object URLs before resetting state
    for (const entry of photoEntriesRef.current) {
      if (entry.objectUrl) URL.revokeObjectURL(entry.objectUrl);
    }

    setWizardStep(1);
    setCatalogDetailsOpen(false);
    setSubmitting(false);

    if (vehicle) {
      setPhotoEntries(
        vehicle.photoItems.map((item) => ({
          uid: `existing-${item.id}`,
          previewUrl: item.url,
          existingId: item.id,
        })),
      );
      setFormChecklist(
        vehicle.inspectionChecklist.length > 0
          ? vehicle.inspectionChecklist.map((c) => ({ ...c }))
          : createBlankChecklist(),
      );
      form.reset({
        brand: vehicle.brand,
        model: vehicle.model,
        variant: vehicle.variant,
        year: vehicle.year,
        transmission: vehicle.transmission,
        taxStatus: vehicle.taxStatus,
        status: vehicle.status === 'SOLD' ? 'READY' : vehicle.status,
        priceCash: vehicle.priceCash,
        purchaseCost: vehicle.purchaseCost ?? 0,
        reconditioningCost: vehicle.reconditioningCost ?? 0,
        creditMinDp: vehicle.creditMinDp ? String(vehicle.creditMinDp) : '',
        creditInstallment: vehicle.creditInstallment ? String(vehicle.creditInstallment) : '',
        creditTenor: vehicle.creditTenor ? String(vehicle.creditTenor) : '48',
        creditInsurance: vehicle.creditInsurance ?? 'Kombinasi',
        bodyType: vehicle.bodyType,
        fuelType: vehicle.fuelType,
        mileageKm: vehicle.mileageKm > 0 ? String(vehicle.mileageKm) : '',
        color: vehicle.color === '-' ? '' : vehicle.color,
        plateCode: vehicle.plateCode,
        plateRegion: vehicle.plateRegion,
        taxExpiry: vehicle.taxExpiry ?? '',
        featured: Boolean(vehicle.featured),
        highlightsText: vehicle.highlights.join('\n'),
        description: vehicle.description,
      });
    } else {
      setPhotoEntries([]);
      setFormChecklist(createBlankChecklist());
      form.reset(DEFAULT_FORM_VALUES);
    }
  }, [open, vehicle, form]);

  const [watchedPrice, watchedCost, watchedRecon] = form.watch([
    'priceCash',
    'purchaseCost',
    'reconditioningCost',
  ]);
  const wizardPreviewMargin =
    (Number(watchedPrice) || 0) - (Number(watchedCost) || 0) - (Number(watchedRecon) || 0);

  const scoredCategories = formChecklist.filter((c) => c.score > 0);
  const computedQcScore =
    scoredCategories.length > 0
      ? Math.round(scoredCategories.reduce((sum, c) => sum + c.score, 0) / scoredCategories.length)
      : 0;

  const updateChecklistItem = (idx: number, patch: Partial<InspectionCategory>) => {
    setFormChecklist((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        const nextScore = patch.score ?? item.score;
        return {
          ...item,
          ...patch,
          score: nextScore,
          status: nextScore >= 85 ? 'Lulus' : 'Perlu Perhatian',
        };
      }),
    );
  };

  const handleWizardNext = () => {
    const vals = form.getValues();
    if (wizardStep === 1) {
      if (!vals.brand.trim() || !vals.model.trim()) {
        toast.error('Merek dan Model/Tipe unit wajib diisi.');
        return;
      }
      if (!Number.isFinite(Number(vals.year)) || Number(vals.year) < 1980) {
        toast.error('Masukkan tahun kendaraan yang valid.');
        return;
      }
      setWizardStep(2);
      return;
    }
    if (wizardStep === 2) {
      if (!Number.isFinite(Number(vals.priceCash)) || Number(vals.priceCash) < 1_000_000) {
        toast.error('Harga jual cash wajib diisi (minimal Rp1.000.000).');
        return;
      }
      setWizardStep(3);
    }
  };

  const handlePhotoFilesChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (selected.length === 0) return;

    const remaining = MAX_VEHICLE_PHOTOS - photoEntries.length;
    if (remaining <= 0) {
      toast.warning(`Maksimal ${MAX_VEHICLE_PHOTOS} foto per unit.`);
      return;
    }

    const batch = selected.slice(0, remaining);
    if (selected.length > remaining) {
      toast.info(`Hanya ${remaining} foto tambahan yang diproses (maks. ${MAX_VEHICLE_PHOTOS} foto).`);
    }

    setUploadingPhotos(true);
    try {
      const compressedFiles = await Promise.all(batch.map((file) => compressImageToFile(file)));
      const newEntries: PhotoEntry[] = compressedFiles.map((file, i) => {
        const objectUrl = URL.createObjectURL(file);
        return {
          uid: `new-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          previewUrl: objectUrl,
          file,
          objectUrl,
        };
      });
      setPhotoEntries((prev) => [...prev, ...newEntries].slice(0, MAX_VEHICLE_PHOTOS));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memproses foto.');
    } finally {
      setUploadingPhotos(false);
    }
  };

  const handleRemovePhoto = (idx: number) => {
    setPhotoEntries((prev) => {
      const target = prev[idx];
      if (target?.objectUrl) URL.revokeObjectURL(target.objectUrl);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const handleSetPrimaryPhoto = (idx: number) => {
    if (idx <= 0) return;
    setPhotoEntries((prev) => {
      if (idx >= prev.length) return prev;
      const picked = prev[idx];
      return [picked, ...prev.filter((_, i) => i !== idx)];
    });
  };

  const handleSaveVehicle = form.handleSubmit((values) => {
    const creditMinDp = parseOptionalInt(values.creditMinDp);
    const creditInstallment = parseOptionalInt(values.creditInstallment);
    const hasCredit = Boolean(creditMinDp || creditInstallment);
    const creditTenor = hasCredit ? parseOptionalInt(values.creditTenor) : null;
    const creditInsurance = hasCredit ? values.creditInsurance : null;

    const keptEntries = photoEntries.filter((entry) => entry.existingId !== undefined);
    const newEntries = photoEntries.filter((entry) => entry.file !== undefined);

    let primaryPhotoKey = '';
    const firstEntry = photoEntries[0];
    if (firstEntry) {
      if (firstEntry.existingId !== undefined) {
        primaryPhotoKey = `existing:${firstEntry.existingId}`;
      } else {
        const newIdx = newEntries.indexOf(firstEntry);
        if (newIdx >= 0) {
          primaryPhotoKey = `new:${newIdx}`;
        }
      }
    }

    const highlights = values.highlightsText
      .split(/\r?\n|,/)
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 10);

    const payload: Record<string, unknown> = {
      brand: values.brand.trim(),
      model: values.model.trim(),
      variant: values.variant.trim(),
      year: Number(values.year),
      transmission: values.transmission,
      tax_status: values.taxStatus,
      status: values.status,
      price_cash: Number(values.priceCash),
      credit_min_dp: creditMinDp ?? '',
      credit_installment: creditInstallment ?? '',
      credit_tenor: creditTenor ?? '',
      credit_insurance: creditInsurance ?? '',
      body_type: values.bodyType,
      fuel_type: values.fuelType,
      mileage_km: parseOptionalInt(values.mileageKm) ?? 0,
      color: values.color.trim(),
      plate_code: values.plateCode.trim().toUpperCase(),
      plate_region: values.plateRegion.trim(),
      tax_expiry: values.taxExpiry.trim(),
      featured: values.featured ? '1' : '0',
      description: values.description.trim(),
      inspection_checklist: formChecklist.map((c) => ({
        key: c.key,
        label: c.label,
        score: c.score,
        status: c.status,
        notes: c.notes,
      })),
      sync_photos: '1',
      primary_photo_key: primaryPhotoKey,
    };

    if (showFinancials) {
      payload.purchase_cost = Number(values.purchaseCost) || 0;
      payload.reconditioning_cost = Number(values.reconditioningCost) || 0;
    }

    payload.highlights = highlights.length > 0 ? highlights : [''];

    if (keptEntries.length > 0) {
      payload.kept_photo_ids = keptEntries.map((entry) => entry.existingId!);
    }

    if (newEntries.length > 0) {
      payload.new_photos = newEntries.map((entry) => entry.file!);
    }

    const targetUrl = vehicle ? `/admin/inventory/${vehicle.id}` : '/admin/inventory';
    if (vehicle) {
      payload._method = 'put';
    }

    router.post(targetUrl, payload as never, {
      forceFormData: true,
      preserveScroll: true,
      onStart: () => setSubmitting(true),
      onFinish: () => setSubmitting(false),
      onSuccess: () => onClose(),
      onError: (errors) => {
        const firstError = Object.values(errors)[0];
        if (firstError) {
          toast.error(firstError);
        }
      },
    });
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={vehicle ? `Edit Unit — ${vehicle.model}` : 'Tambah Unit Baru'}
      subtitle={`Langkah ${wizardStep} dari 3 · ${
        wizardStep === 1
          ? 'Foto & Info Utama'
          : wizardStep === 2
            ? 'Harga, HPP & Kredit Manual'
            : 'Kondisi Mobil 1–100 (Opsional)'
      }`}
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSaveVehicle} className="space-y-4">
        {/* Stepper Indicator */}
        <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-900">
          {(
            [
              { step: 1 as const, label: '1. Info & Foto' },
              { step: 2 as const, label: '2. Harga' },
              { step: 3 as const, label: '3. Kondisi QC' },
            ]
          ).map((s) => {
            const active = wizardStep === s.step;
            const completed = wizardStep > s.step;
            const canJump = Boolean(vehicle) || s.step <= wizardStep;
            return (
              <button
                key={s.step}
                type="button"
                disabled={!canJump}
                onClick={() => canJump && setWizardStep(s.step)}
                className={cn(
                  'min-h-[34px] rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors',
                  active
                    ? 'bg-[#0D0D0F] text-white shadow-xs dark:bg-white dark:text-[#0D0D0F]'
                    : completed
                      ? 'text-emerald-700 hover:bg-white/70 dark:text-emerald-400 dark:hover:bg-zinc-800 cursor-pointer'
                      : canJump
                        ? 'text-zinc-600 hover:bg-white/70 dark:text-zinc-400 dark:hover:bg-zinc-800 cursor-pointer'
                        : 'text-zinc-400 opacity-60 cursor-not-allowed',
                )}
              >
                {s.label}
              </button>
            );
          })}
        </div>

        {/* STEP 1: Data Inti + Detail Katalog (Opsional) + Upload Foto */}
        {wizardStep === 1 && (
          <div className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="veh-brand" className="mb-1 block text-xs font-medium">
                  Merek *
                </label>
                <Input
                  id="veh-brand"
                  {...form.register('brand', { required: true })}
                  placeholder="cth. Toyota"
                />
              </div>
              <div>
                <label htmlFor="veh-model" className="mb-1 block text-xs font-medium">
                  Model / Tipe *
                </label>
                <Input
                  id="veh-model"
                  {...form.register('model', { required: true })}
                  placeholder="cth. Avanza"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="veh-variant" className="mb-1 block text-xs font-medium">
                  Varian (Opsional)
                </label>
                <Input
                  id="veh-variant"
                  {...form.register('variant')}
                  placeholder="cth. 1.5 G AT"
                />
              </div>
              <div>
                <label htmlFor="veh-year" className="mb-1 block text-xs font-medium">
                  Tahun *
                </label>
                <Input
                  id="veh-year"
                  type="number"
                  inputMode="numeric"
                  {...form.register('year', { required: true, valueAsNumber: true })}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label htmlFor="veh-transmission" className="mb-1 block text-xs font-medium">
                  Transmisi
                </label>
                <Select id="veh-transmission" {...form.register('transmission')}>
                  <option value="Matic">Matic</option>
                  <option value="Manual">Manual</option>
                </Select>
              </div>
              <div>
                <label htmlFor="veh-tax" className="mb-1 block text-xs font-medium">
                  Status Pajak
                </label>
                <Select id="veh-tax" {...form.register('taxStatus')}>
                  <option value="Hidup">Pajak Hidup</option>
                  <option value="Segera Jatuh Tempo">Mati / Tempo</option>
                </Select>
              </div>
              <div>
                <label htmlFor="veh-status" className="mb-1 block text-xs font-medium">
                  Status
                </label>
                <Select id="veh-status" {...form.register('status')}>
                  <option value="READY">READY</option>
                  <option value="COMING_SOON">COMING SOON</option>
                  <option value="BOOKED">BOOKED</option>
                </Select>
              </div>
            </div>

            {/* Collapsible Detail Katalog (Opsional) */}
            <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/60 dark:border-zinc-800 dark:bg-zinc-900/40">
              <button
                type="button"
                onClick={() => setCatalogDetailsOpen((v) => !v)}
                aria-expanded={catalogDetailsOpen}
                className="flex w-full items-center justify-between px-3 py-2.5 text-left text-xs font-semibold text-zinc-700 transition-colors hover:text-zinc-900 dark:text-zinc-200 dark:hover:text-white cursor-pointer"
              >
                <span>Detail Katalog (Opsional)</span>
                {catalogDetailsOpen ? (
                  <ChevronUp className="h-4 w-4 text-zinc-400" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-zinc-400" aria-hidden="true" />
                )}
              </button>

              {catalogDetailsOpen && (
                <div className="space-y-3 border-t border-zinc-200/80 px-3 py-3 dark:border-zinc-800">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor="veh-body-type" className="mb-1 block text-xs font-medium">
                        Tipe Bodi
                      </label>
                      <Select id="veh-body-type" {...form.register('bodyType')}>
                        <option value="MPV">MPV</option>
                        <option value="SUV">SUV</option>
                        <option value="Hatchback">Hatchback</option>
                        <option value="Sedan">Sedan</option>
                      </Select>
                    </div>
                    <div>
                      <label htmlFor="veh-fuel-type" className="mb-1 block text-xs font-medium">
                        Bahan Bakar
                      </label>
                      <Select id="veh-fuel-type" {...form.register('fuelType')}>
                        <option value="Bensin">Bensin</option>
                        <option value="Diesel">Diesel</option>
                        <option value="Hybrid">Hybrid</option>
                      </Select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor="veh-mileage" className="mb-1 block text-xs font-medium">
                        Kilometer (km)
                      </label>
                      <Input
                        id="veh-mileage"
                        type="number"
                        inputMode="numeric"
                        min={0}
                        {...form.register('mileageKm')}
                        placeholder="cth. 45000"
                      />
                    </div>
                    <div>
                      <label htmlFor="veh-color" className="mb-1 block text-xs font-medium">
                        Warna
                      </label>
                      <Input
                        id="veh-color"
                        {...form.register('color')}
                        placeholder="cth. Putih Mutiara"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label htmlFor="veh-plate-code" className="mb-1 block text-xs font-medium">
                        Kode Plat
                      </label>
                      <Input
                        id="veh-plate-code"
                        {...form.register('plateCode')}
                        placeholder="BA"
                      />
                    </div>
                    <div>
                      <label htmlFor="veh-plate-region" className="mb-1 block text-xs font-medium">
                        Wilayah Plat
                      </label>
                      <Input
                        id="veh-plate-region"
                        {...form.register('plateRegion')}
                        placeholder="Padang"
                      />
                    </div>
                    <div>
                      <label htmlFor="veh-tax-expiry" className="mb-1 block text-xs font-medium">
                        Jatuh Tempo Pajak
                      </label>
                      <Input
                        id="veh-tax-expiry"
                        type="date"
                        {...form.register('taxExpiry')}
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 cursor-pointer">
                    <input
                      type="checkbox"
                      {...form.register('featured')}
                      className="h-4 w-4 rounded border-zinc-300 accent-[#0D0D0F] dark:accent-white"
                    />
                    <span>Tandai sebagai Unit Unggulan (Featured di Katalog)</span>
                  </label>

                  <div>
                    <label htmlFor="veh-highlights" className="mb-1 block text-xs font-medium">
                      Keunggulan / Highlights (1 per baris, maks. 10)
                    </label>
                    <Textarea
                      id="veh-highlights"
                      rows={2}
                      {...form.register('highlightsText')}
                      placeholder={'Tangan Pertama Padang\nService Record Resmi\nBebas Tabrak & Banjir'}
                    />
                  </div>

                  <div>
                    <label htmlFor="veh-description" className="mb-1 block text-xs font-medium">
                      Deskripsi Katalog
                    </label>
                    <Textarea
                      id="veh-description"
                      rows={2}
                      {...form.register('description')}
                      placeholder="Ceritakan kondisi singkat unit untuk calon pembeli…"
                    />
                  </div>
                </div>
              )}
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-xs font-medium">
                  Foto Unit ({photoEntries.length}/{MAX_VEHICLE_PHOTOS})
                </label>
                <span className="text-[10px] text-zinc-400">Foto pertama jadi sampul utama</span>
              </div>
              <label className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-3 py-3 text-center transition-colors hover:border-zinc-400 hover:bg-zinc-100/70 dark:border-zinc-700 dark:bg-zinc-900/60 dark:hover:border-zinc-500">
                <ImagePlus className="h-4 w-4 text-zinc-500" aria-hidden="true" />
                <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                  {uploadingPhotos ? 'Mengompres foto…' : 'Pilih Foto Mobil dari Perangkat'}
                </span>
                <span className="text-[10px] text-zinc-400">
                  JPG/PNG/WebP · Maks. {MAX_VEHICLE_PHOTOS} foto (5 MB/foto)
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={uploadingPhotos || photoEntries.length >= MAX_VEHICLE_PHOTOS}
                  onChange={handlePhotoFilesChange}
                  className="sr-only"
                />
              </label>
              {photoEntries.length > 0 && (
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {photoEntries.map((entry, idx) => (
                    <div
                      key={entry.uid}
                      className="group relative aspect-[16/10] overflow-hidden rounded-lg border border-zinc-200 bg-zinc-100 dark:border-zinc-700"
                    >
                      <img
                        src={entry.previewUrl}
                        alt={`Foto unit ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                      {idx === 0 ? (
                        <span className="absolute left-1 top-1 inline-flex items-center gap-0.5 rounded bg-black/80 px-1.5 py-0.5 text-[9px] font-bold text-white">
                          <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                          Utama
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSetPrimaryPhoto(idx)}
                          className="absolute bottom-1 left-1 rounded bg-black/75 px-1.5 py-0.5 text-[9px] font-semibold text-white transition hover:bg-black cursor-pointer"
                        >
                          Jadikan Utama
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemovePhoto(idx)}
                        aria-label={`Hapus foto ${idx + 1}`}
                        className="absolute right-1 top-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-white hover:bg-red-600 cursor-pointer"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* STEP 2: Harga, HPP Internal & Kredit Manual per Unit */}
        {wizardStep === 2 && (
          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium">Harga Jual Cash (Rp) *</label>
              <Input
                type="number"
                inputMode="numeric"
                min={1000000}
                {...form.register('priceCash', { required: true, min: 1000000, valueAsNumber: true })}
              />
            </div>

            {showFinancials && (
              <div className="space-y-2.5 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-900/50">
                <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  Modal Internal (Tidak Tampil ke Publik)
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs font-medium">HPP / Harga Beli (Rp)</label>
                    <Input
                      type="number"
                      inputMode="numeric"
                      {...form.register('purchaseCost', { valueAsNumber: true })}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">Biaya Rekondisi (Rp)</label>
                    <Input
                      type="number"
                      inputMode="numeric"
                      {...form.register('reconditioningCost', { valueAsNumber: true })}
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-zinc-200/70 pt-2 text-xs tabular-nums dark:border-zinc-800">
                  <span className="text-zinc-500">Estimasi Margin Bersih</span>
                  <span
                    className={cn(
                      'font-bold',
                      wizardPreviewMargin >= 0
                        ? 'text-[#16A34A] dark:text-emerald-400'
                        : 'text-[#DC2626] dark:text-red-400',
                    )}
                  >
                    {wizardPreviewMargin >= 0 ? '+' : ''}
                    {formatRupiah(wizardPreviewMargin)}
                  </span>
                </div>
              </div>
            )}

            <div className="space-y-2.5 rounded-xl border border-zinc-200/80 p-3 dark:border-zinc-800">
              <div>
                <p className="text-xs font-bold text-zinc-900 dark:text-white">
                  Simulasi Kredit Manual (Opsional)
                </p>
                <p className="text-[11px] text-zinc-500">
                  Kosongkan jika unit hanya dijual cash atau belum ada angka leasing.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-medium">DP Minimal (Rp)</label>
                  <Input
                    type="number"
                    inputMode="numeric"
                    {...form.register('creditMinDp')}
                    placeholder="cth. 35000000"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Angsuran / Bln (Rp)</label>
                  <Input
                    type="number"
                    inputMode="numeric"
                    {...form.register('creditInstallment')}
                    placeholder="cth. 4800000"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-medium">Tenor (Bulan)</label>
                  <Select {...form.register('creditTenor')}>
                    <option value="24">24 Bulan (2 Thn)</option>
                    <option value="36">36 Bulan (3 Thn)</option>
                    <option value="48">48 Bulan (4 Thn)</option>
                    <option value="60">60 Bulan (5 Thn)</option>
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Jenis Asuransi</label>
                  <Select {...form.register('creditInsurance')}>
                    <option value="Kombinasi">Kombinasi</option>
                    <option value="All Risk">All Risk</option>
                    <option value="TLO">TLO</option>
                  </Select>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: Kondisi / Kesehatan Mobil (1-100, Opsional) */}
        {wizardStep === 3 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3 rounded-xl bg-[#0D0D0F] p-3 text-white dark:bg-zinc-900">
              <div>
                <p className="text-xs font-bold">Skor Kondisi Mobil (Opsional)</p>
                <p className="text-[11px] text-zinc-400">
                  Boleh dibiarkan kosong — unit tetap bisa langsung berstatus READY.
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {computedQcScore > 0 && (
                  <button
                    type="button"
                    onClick={() => setFormChecklist(createBlankChecklist())}
                    className="rounded-lg border border-zinc-700 px-2 py-1 text-[10px] font-semibold text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                  >
                    Reset
                  </button>
                )}
                <span className="rounded-lg bg-white px-2.5 py-1 font-display text-sm font-extrabold text-[#0D0D0F] tabular-nums">
                  {computedQcScore > 0 ? `${computedQcScore}/100` : 'Kosong'}
                </span>
              </div>
            </div>

            <div className="space-y-2.5">
              {formChecklist.map((item, idx) => (
                <div
                  key={item.key}
                  className="rounded-xl border border-zinc-200/80 p-3 dark:border-zinc-800"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-zinc-900 dark:text-white">{item.label}</span>
                    <span
                      className={cn(
                        'font-bold tabular-nums',
                        item.score === 0
                          ? 'text-zinc-400'
                          : item.score >= 85
                            ? 'text-[#16A34A] dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400',
                      )}
                    >
                      {item.score > 0 ? `${item.score}/100` : 'Belum diisi'}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    aria-label={`Skor ${item.label}`}
                    value={item.score}
                    onChange={(e) => updateChecklistItem(idx, { score: Number(e.target.value) })}
                    className="mt-2 w-full accent-[#0D0D0F] dark:accent-white cursor-pointer"
                  />
                  {item.score > 0 && (
                    <Input
                      value={item.notes}
                      onChange={(e) => updateChecklistItem(idx, { notes: e.target.value })}
                      placeholder={`Catatan singkat ${item.label.toLowerCase()} (opsional)…`}
                      className="mt-2 h-8 text-xs"
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Wizard Navigation Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
          {wizardStep === 1 ? (
            <Button variant="outline" onClick={onClose} disabled={submitting}>
              Batal
            </Button>
          ) : (
            <Button
              variant="outline"
              disabled={submitting}
              onClick={() => setWizardStep((s) => (s === 3 ? 2 : 1))}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" /> Kembali
            </Button>
          )}

          {wizardStep < 3 ? (
            <Button type="button" onClick={handleWizardNext} disabled={uploadingPhotos}>
              Lanjut <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          ) : (
            <Button type="submit" disabled={submitting || uploadingPhotos}>
              {submitting
                ? 'Menyimpan…'
                : vehicle
                  ? 'Simpan Perubahan'
                  : computedQcScore > 0
                    ? 'Simpan Unit + QC'
                    : 'Simpan Unit'}
            </Button>
          )}
        </div>
      </form>
    </Modal>
  );
}

export function VehicleSaleModal({
  vehicle,
  onClose,
  canViewFinancials,
}: {
  vehicle: AdminVehicle | null;
  onClose: () => void;
  canViewFinancials?: boolean;
}) {
  const { props } = usePage<InertiaSharedProps>();
  const role = props.auth.user?.role ?? 'sales';
  const showFinancials = canViewFinancials ?? canViewFinancialCosts(role);

  const [buyerName, setBuyerName] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [dealPrice, setDealPrice] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [leasingPartner, setLeasingPartner] = useState('BCA Finance');
  const [buyerQuote, setBuyerQuote] = useState('');

  useEffect(() => {
    if (!vehicle) return;
    setBuyerName('');
    setBuyerPhone('');
    setDealPrice(vehicle.priceCash);
    setPaymentMethod('Cash');
    setLeasingPartner('BCA Finance');
    setBuyerQuote('');
  }, [vehicle]);

  const totalCost = vehicle
    ? (vehicle.purchaseCost ?? 0) + (vehicle.reconditioningCost ?? 0)
    : 0;
  const previewMargin = vehicle ? dealPrice - totalCost : 0;

  const handleConfirmSale = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vehicle) return;
    if (!buyerName.trim()) {
      toast.error('Nama pembeli wajib diisi.');
      return;
    }
    if (!Number.isFinite(dealPrice) || dealPrice <= 0) {
      toast.error('Harga deal harus lebih dari Rp0.');
      return;
    }
    toast.info('Endpoint closing transaksi SOLD akan diaktifkan pada Task 7.');
    onClose();
  };

  return (
    <Modal
      open={Boolean(vehicle)}
      onClose={onClose}
      title="Konfirmasi Penjualan Unit (SOLD)"
      subtitle={
        vehicle
          ? `${vehicle.brand} ${vehicle.model} ${vehicle.variant} (${vehicle.year})`
          : undefined
      }
    >
      {vehicle && (
        <form onSubmit={handleConfirmSale} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Nama Pembeli *</label>
              <Input
                required
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
                placeholder="cth. Bapak Zulfikar"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">No. WhatsApp Pembeli</label>
              <Input
                value={buyerPhone}
                onChange={(e) => setBuyerPhone(e.target.value)}
                placeholder="0812xxxx"
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Harga Deal Final (Rp) *</label>
              <Input
                type="number"
                required
                value={dealPrice}
                onChange={(e) => setDealPrice(Number(e.target.value))}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Metode Pembayaran</label>
              <Select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              >
                <option value="Cash">Cash</option>
                <option value="Kredit">Kredit Leasing</option>
                <option value="Tukar Tambah">Tukar Tambah</option>
              </Select>
            </div>
          </div>
          {paymentMethod === 'Kredit' && (
            <div>
              <label className="mb-1 block text-xs font-medium">Partner Leasing</label>
              <Select value={leasingPartner} onChange={(e) => setLeasingPartner(e.target.value)}>
                <option value="BCA Finance">BCA Finance</option>
                <option value="Mandiri Tunas Finance">Mandiri Tunas Finance</option>
                <option value="Adira Finance">Adira Finance</option>
                <option value="BSI Oto">BSI Oto</option>
              </Select>
            </div>
          )}
          {showFinancials && vehicle.purchaseCost !== null && (
            <div
              className={`rounded-xl border p-3 text-xs ${
                previewMargin >= 0
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                  : 'border-red-200 bg-red-50/70 text-red-900'
              }`}
            >
              <div className="flex justify-between font-semibold">
                <span>Estimasi Net Margin:</span>
                <span className="tabular-nums">{formatRupiah(previewMargin)}</span>
              </div>
              {previewMargin < 0 && (
                <p className="mt-1 text-[11px]">
                  Perhatian: Harga deal di bawah total modal ({formatRupiah(totalCost)}).
                </p>
              )}
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-medium">Kutipan Testimoni (Untuk Galeri Sold)</label>
            <Textarea
              rows={2}
              value={buyerQuote}
              onChange={(e) => setBuyerQuote(e.target.value)}
              placeholder="cth. Unit bersih sesuai deskripsi, proses cepat di Jl. Belanti Raya!"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit">Konfirmasi Terjual (SOLD)</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
