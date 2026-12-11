import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { ChevronLeft, ChevronRight, ImagePlus, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  canViewFinancialCosts,
  cn,
  formatRupiah,
  slugifyVehicle,
} from '../../lib/format';
import {
  compressImageFile,
  MAX_VEHICLE_PHOTOS,
  resolveVehiclePhotos,
} from '../../lib/imageUpload';
import { useShowroom } from '../../store/ShowroomContext';
import type {
  CreditInsuranceType,
  InspectionCategory,
  PaymentMethod,
  TransmissionType,
  Vehicle,
  VehicleStatus,
} from '../../types/showroom';
import {
  Button,
  Input,
  Modal,
  Select,
  Textarea,
} from '../ui/primitives';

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

function parseOptionalRupiah(val: string): number | undefined {
  const n = Number(val);
  return val.trim() !== '' && Number.isFinite(n) && n > 0 ? Math.round(n) : undefined;
}

export function VehicleFormModal({
  open,
  vehicle,
  onClose,
}: {
  open: boolean;
  vehicle: Vehicle | null;
  onClose: () => void;
}) {
  const { state, dispatch } = useShowroom();
  const showFinancials = canViewFinancialCosts(state.activeRole);

  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [formPhotos, setFormPhotos] = useState<string[]>([]);
  const [formChecklist, setFormChecklist] = useState<InspectionCategory[]>(createBlankChecklist);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);

  const form = useForm<VehicleFormValues>({ defaultValues: DEFAULT_FORM_VALUES });

  useEffect(() => {
    if (!open) return;
    setWizardStep(1);
    if (vehicle) {
      setFormPhotos(vehicle.photos);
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
        purchaseCost: vehicle.purchaseCost,
        reconditioningCost: vehicle.reconditioningCost,
        creditMinDp: vehicle.creditMinDp ? String(vehicle.creditMinDp) : '',
        creditInstallment: vehicle.creditInstallment ? String(vehicle.creditInstallment) : '',
        creditTenor: vehicle.creditTenor ? String(vehicle.creditTenor) : '48',
        creditInsurance: vehicle.creditInsurance ?? 'Kombinasi',
      });
    } else {
      setFormPhotos([]);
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

    const remaining = MAX_VEHICLE_PHOTOS - formPhotos.length;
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
      const compressed = await Promise.all(batch.map((file) => compressImageFile(file)));
      setFormPhotos((prev) => [...prev, ...compressed].slice(0, MAX_VEHICLE_PHOTOS));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memproses foto.');
    } finally {
      setUploadingPhotos(false);
    }
  };

  const handleSaveVehicle = form.handleSubmit((values) => {
    const photos = resolveVehiclePhotos(formPhotos);
    const creditMinDp = parseOptionalRupiah(values.creditMinDp);
    const creditInstallment = parseOptionalRupiah(values.creditInstallment);
    const creditTenor = creditInstallment ? parseOptionalRupiah(values.creditTenor) : undefined;
    const creditInsurance = creditMinDp || creditInstallment ? values.creditInsurance : undefined;
    const checklist = formChecklist.map((c) => ({ ...c }));

    if (vehicle) {
      dispatch({
        type: 'UPDATE_VEHICLE',
        payload: {
          ...vehicle,
          brand: values.brand.trim(),
          model: values.model.trim(),
          variant: values.variant.trim(),
          year: Number(values.year),
          transmission: values.transmission,
          taxStatus: values.taxStatus,
          status: values.status,
          priceCash: Number(values.priceCash),
          purchaseCost: Number(values.purchaseCost) || 0,
          reconditioningCost: Number(values.reconditioningCost) || 0,
          creditMinDp,
          creditInstallment,
          creditTenor,
          creditInsurance,
          inspectionScore: computedQcScore,
          inspectionChecklist: checklist,
          photos,
        },
      });
      toast.success('Data unit diperbarui & tersinkron ke Web Pelanggan.');
    } else {
      const id = `veh-${Date.now().toString(36)}`;
      dispatch({
        type: 'ADD_VEHICLE',
        payload: {
          id,
          slug: slugifyVehicle(values.brand, values.model, Number(values.year), id.slice(-4)),
          code: `MB-2026-${state.vehicles.length + 1}`,
          brand: values.brand.trim(),
          model: values.model.trim(),
          variant: values.variant.trim(),
          year: Number(values.year),
          priceCash: Number(values.priceCash),
          purchaseCost: Number(values.purchaseCost) || 0,
          reconditioningCost: Number(values.reconditioningCost) || 0,
          creditMinDp,
          creditInstallment,
          creditTenor,
          creditInsurance,
          clickCount: 0,
          transmission: values.transmission,
          fuelType: 'Bensin',
          mileageKm: 0,
          color: '-',
          bodyType: 'MPV',
          plateCode: 'BA',
          plateRegion: 'Padang',
          taxExpiry: '2027-12-31',
          taxStatus: values.taxStatus,
          status: values.status,
          daysInShowroom: 1,
          inspectionScore: computedQcScore,
          inspectionChecklist: checklist,
          highlights:
            computedQcScore > 0
              ? ['Kondisi Tercek Showroom', 'Dokumen Lengkap']
              : ['Unit Baru Masuk Showroom', 'Dokumen Lengkap'],
          description: `${values.brand.trim()} ${values.model.trim()}${values.variant.trim() ? ` ${values.variant.trim()}` : ''} (${values.year}) · ${values.transmission} · Pajak ${values.taxStatus}.`,
          photos,
          createdAt: new Date().toISOString(),
        },
      });
      toast.success(
        computedQcScore > 0
          ? `Unit ditambahkan (Skor Kondisi ${computedQcScore}/100) & langsung tayang!`
          : 'Unit baru ditambahkan tanpa skor QC & langsung tayang!',
      );
    }
    onClose();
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

        {/* STEP 1: 5 Data Inti + Upload Foto */}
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

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-xs font-medium">
                  Foto Unit ({formPhotos.length}/{MAX_VEHICLE_PHOTOS})
                </label>
                <span className="text-[10px] text-zinc-400">Foto pertama jadi sampul</span>
              </div>
              <label className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-3 py-3 text-center transition-colors hover:border-zinc-400 hover:bg-zinc-100/70 dark:border-zinc-700 dark:bg-zinc-900/60 dark:hover:border-zinc-500">
                <ImagePlus className="h-4 w-4 text-zinc-500" aria-hidden="true" />
                <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                  {uploadingPhotos ? 'Mengompres foto…' : 'Pilih Foto Mobil dari Perangkat'}
                </span>
                <span className="text-[10px] text-zinc-400">JPG/PNG/WebP · Maks. {MAX_VEHICLE_PHOTOS} foto</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={uploadingPhotos || formPhotos.length >= MAX_VEHICLE_PHOTOS}
                  onChange={handlePhotoFilesChange}
                  className="sr-only"
                />
              </label>
              {formPhotos.length > 0 && (
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {formPhotos.map((src, idx) => (
                    <div
                      key={`${idx}-${src.slice(0, 32)}`}
                      className="group relative aspect-[16/10] overflow-hidden rounded-lg border border-zinc-200 bg-zinc-100 dark:border-zinc-700"
                    >
                      <img src={src} alt={`Foto unit ${idx + 1}`} className="h-full w-full object-cover" />
                      {idx === 0 && (
                        <span className="absolute left-1 top-1 rounded bg-black/75 px-1.5 py-0.5 text-[9px] font-bold text-white">
                          Utama
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => setFormPhotos((prev) => prev.filter((_, i) => i !== idx))}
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
            <Button variant="outline" onClick={onClose}>
              Batal
            </Button>
          ) : (
            <Button
              variant="outline"
              onClick={() => setWizardStep((s) => (s === 3 ? 2 : 1))}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" /> Kembali
            </Button>
          )}

          {wizardStep < 3 ? (
            <Button type="button" onClick={handleWizardNext}>
              Lanjut <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          ) : (
            <Button type="submit">
              {vehicle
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
}: {
  vehicle: Vehicle | null;
  onClose: () => void;
}) {
  const { state, dispatch } = useShowroom();
  const showFinancials = canViewFinancialCosts(state.activeRole);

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

  const previewMargin = vehicle
    ? dealPrice - vehicle.purchaseCost - vehicle.reconditioningCost
    : 0;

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
    dispatch({
      type: 'MARK_VEHICLE_SOLD',
      payload: {
        vehicleId: vehicle.id,
        buyerName,
        buyerPhone,
        dealPrice,
        paymentMethod,
        leasingPartner: paymentMethod === 'Kredit' ? leasingPartner : undefined,
        buyerQuote,
      },
    });
    toast.success(`${vehicle.model} ditandai SOLD! KPI Keuangan & Galeri Terjual langsung diperbarui.`);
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
          {showFinancials && (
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
                  Perhatian: Harga deal di bawah total modal ({formatRupiah(vehicle.purchaseCost + vehicle.reconditioningCost)}).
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
            <Button variant="outline" onClick={onClose}>Batal</Button>
            <Button type="submit">Konfirmasi Terjual (SOLD)</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
