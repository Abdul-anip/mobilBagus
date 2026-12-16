import { useEffect, useMemo, useRef, useState } from 'react';
import { router, useForm as useInertiaForm, usePage } from '@inertiajs/react';
import { useForm } from 'react-hook-form';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  canViewFinancialCosts,
  cn,
  computeHonestQcScore,
  formatRupiah,
  INDONESIAN_PLATE_REGEX,
  normalizePlateInput,
  QC_CATEGORIES,
} from '../../lib/format';
import { compressImageToFile, MAX_VEHICLE_PHOTOS } from '../../lib/imageUpload';
import { buildVehicleCatalog } from '../../lib/vehicleCatalog';
import type {
  AdminSaleTransaction,
  AdminVehicle,
  BodyType,
  CreditInsuranceType,
  FuelType,
  InertiaSharedProps,
  InspectionCategory,
  PaymentMethod,
  TransmissionType,
  VehicleStatus,
  VehicleTemplateItem,
} from '../../types/showroom';
import {
  Button,
  type ComboboxOption,
  Input,
  Modal,
  RupiahInput,
  SearchableCombobox,
  Select,
  Textarea,
} from '../ui/primitives';

interface VehicleFormValues {
  brand: string;
  model: string;
  variant: string;
  year: string;
  transmission: TransmissionType | '';
  taxStatus: 'Hidup' | 'Segera Jatuh Tempo' | '';
  status: Exclude<VehicleStatus, 'SOLD'>;
  priceCash: number | null;
  purchaseCost: number | null;
  reconditioningCost: number | null;
  creditMinDp: string;
  creditInstallment: string;
  creditTenor: string;
  creditInsurance: CreditInsuranceType;
  bodyType: BodyType | '';
  fuelType: FuelType | '';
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

export const DEFAULT_FORM_VALUES: VehicleFormValues = {
  brand: '',
  model: '',
  variant: '',
  year: '',
  transmission: '',
  taxStatus: '',
  status: 'COMING_SOON',
  priceCash: null,
  purchaseCost: null,
  reconditioningCost: null,
  creditMinDp: '',
  creditInstallment: '',
  creditTenor: '48',
  creditInsurance: 'Kombinasi',
  bodyType: '',
  fuelType: '',
  mileageKm: '',
  color: '',
  plateCode: '',
  plateRegion: '',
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
  templates = [],
  existingVehicles = [],
  onClose,
}: {
  open: boolean;
  vehicle: AdminVehicle | null;
  templates?: VehicleTemplateItem[];
  existingVehicles?: AdminVehicle[];
  onClose: () => void;
}) {
  const { props } = usePage<InertiaSharedProps>();
  const role = props.auth.user?.role ?? 'sales';
  const financialCostsEnabled = props.adminFeatures?.financialCostsEnabled ?? true;
  const showFinancials = canViewFinancialCosts(role, financialCostsEnabled);

  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1);
  const [photoEntries, setPhotoEntries] = useState<PhotoEntry[]>([]);
  const [formChecklist, setFormChecklist] = useState<InspectionCategory[]>(createBlankChecklist);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [templateQuery, setTemplateQuery] = useState('');
  const [appliedTemplateLabel, setAppliedTemplateLabel] = useState<string | null>(null);
  const photoEntriesRef = useRef<PhotoEntry[]>([]);
  const statusManuallyChangedRef = useRef(false);

  const form = useForm<VehicleFormValues>({ defaultValues: DEFAULT_FORM_VALUES });

  const catalog = useMemo(
    () => buildVehicleCatalog(templates, existingVehicles),
    [templates, existingVehicles],
  );

  const { templateOptions, templateMap } = useMemo(() => {
    const map = new Map<string, VehicleTemplateItem>();
    const options: ComboboxOption[] = catalog.templates.map((tpl) => {
      const fullLabel = `${tpl.brand} ${tpl.model}${tpl.variant ? ` ${tpl.variant}` : ''}`;
      map.set(fullLabel, tpl);
      return {
        value: fullLabel,
        label: `${tpl.brand} ${tpl.model}`,
        sublabel: tpl.variant || 'Varian standar',
        badge: [tpl.bodyType, tpl.fuelType, tpl.transmission].filter(Boolean).join(' · '),
        searchText: `${tpl.brand} ${tpl.model} ${tpl.variant} ${tpl.bodyType ?? ''} ${tpl.fuelType ?? ''} ${tpl.transmission ?? ''}`,
      };
    });
    return { templateOptions: options, templateMap: map };
  }, [catalog.templates]);

  const watchedBrand = form.watch('brand');
  const watchedModel = form.watch('model');
  const watchedYear = form.watch('year');
  const watchedVariant = form.watch('variant');
  const watchedColor = form.watch('color');
  const watchedPlateRegion = form.watch('plateRegion');
  const watchedTaxStatus = form.watch('taxStatus');

  const modelOptions = useMemo(
    () => catalog.getModelsForBrand(watchedBrand),
    [catalog, watchedBrand],
  );
  const variantOptions = useMemo(
    () => catalog.getVariantsForModel(watchedBrand, watchedModel),
    [catalog, watchedBrand, watchedModel],
  );

  const handleApplyTemplate = (option: ComboboxOption) => {
    const tpl = templateMap.get(option.value);
    if (!tpl) return;

    form.setValue('brand', tpl.brand, { shouldDirty: true, shouldValidate: true });
    form.setValue('model', tpl.model, { shouldDirty: true, shouldValidate: true });
    form.setValue('variant', tpl.variant, { shouldDirty: true });
    if (tpl.transmission) {
      form.setValue('transmission', tpl.transmission, { shouldDirty: true, shouldValidate: true });
    }
    if (tpl.bodyType) {
      form.setValue('bodyType', tpl.bodyType, { shouldDirty: true, shouldValidate: true });
    }
    if (tpl.fuelType) {
      form.setValue('fuelType', tpl.fuelType, { shouldDirty: true, shouldValidate: true });
    }

    setAppliedTemplateLabel(option.value);
    toast.success(`Template "${option.value}" diterapkan.`);
  };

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
    setSubmitting(false);
    setTemplateQuery('');
    setAppliedTemplateLabel(null);
    statusManuallyChangedRef.current = false;

    if (vehicle) {
      setPhotoEntries(
        vehicle.photoItems.map((item) => ({
          uid: `existing-${item.id}`,
          previewUrl: item.url,
          existingId: item.id,
        })),
      );
      const existingByKey = new Map(vehicle.inspectionChecklist.map((c) => [c.key, c]));
      setFormChecklist(
        QC_CATEGORIES.map((cat) => {
          const found = existingByKey.get(cat.key);
          return found
            ? { ...found, key: cat.key, label: cat.label }
            : {
                key: cat.key,
                label: cat.label,
                score: 0,
                status: 'Perlu Perhatian',
                notes: '',
              };
        }),
      );
      form.reset({
        brand: vehicle.brand,
        model: vehicle.model,
        variant: vehicle.variant,
        year: String(vehicle.year),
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

  const [watchedPrice, watchedCost, watchedRecon, watchedStatus] = form.watch([
    'priceCash',
    'purchaseCost',
    'reconditioningCost',
    'status',
  ]);
  const hasPurchaseCost = watchedCost !== null && Number.isFinite(watchedCost);
  const wizardPreviewMargin =
    hasPurchaseCost && watchedPrice !== null
      ? watchedPrice - watchedCost - (watchedRecon ?? 0)
      : null;

  const {
    score: computedQcScore,
    checkedCount: checkedQcCount,
    totalCategories: totalQcCategories,
  } = computeHonestQcScore(formChecklist);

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
      const parsedYear = Number(vals.year.trim());
      if (!vals.year.trim() || !Number.isInteger(parsedYear) || parsedYear < 1980 || parsedYear > 2035) {
        toast.error('Masukkan tahun kendaraan yang valid (1980–2035).');
        return;
      }
      const normalizedPlate = normalizePlateInput(vals.plateCode);
      if (!normalizedPlate || !INDONESIAN_PLATE_REGEX.test(normalizedPlate)) {
        toast.error('Nomor plat wajib lengkap (cth. BA 1234 XY).');
        return;
      }
      if (!vals.transmission) {
        toast.error('Pilih transmisi kendaraan terlebih dahulu.');
        return;
      }
      if (!vals.taxStatus) {
        toast.error('Pilih status pajak terlebih dahulu.');
        return;
      }
      if (vals.status === 'READY' && photoEntries.length === 0) {
        toast.error('Unit berstatus READY wajib memiliki minimal 1 foto. Unggah foto atau ubah status ke COMING SOON.');
        return;
      }
      setWizardStep(2);
      return;
    }
    if (wizardStep === 2) {
      if (!vals.bodyType) {
        toast.error('Pilih tipe bodi kendaraan terlebih dahulu.');
        return;
      }
      if (!vals.fuelType) {
        toast.error('Pilih jenis bahan bakar terlebih dahulu.');
        return;
      }
      setWizardStep(3);
      return;
    }
    if (wizardStep === 3) {
      if (vals.priceCash === null || !Number.isFinite(vals.priceCash) || vals.priceCash < 1_000_000) {
        toast.error('Harga jual cash wajib diisi (minimal Rp1.000.000).');
        return;
      }
      const creditMinDp = parseOptionalInt(vals.creditMinDp);
      const creditInstallment = parseOptionalInt(vals.creditInstallment);
      if (creditMinDp !== null && creditMinDp > vals.priceCash) {
        toast.error('DP minimal tidak boleh melebihi harga jual cash.');
        return;
      }
      if (creditInstallment !== null && creditInstallment > vals.priceCash) {
        toast.error('Angsuran per bulan tidak boleh melebihi harga jual cash.');
        return;
      }
      setWizardStep(4);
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
      const hadNoPhotos = photoEntriesRef.current.length === 0;
      setPhotoEntries((prev) => [...prev, ...newEntries].slice(0, MAX_VEHICLE_PHOTOS));
      if (
        !vehicle &&
        hadNoPhotos &&
        newEntries.length > 0 &&
        !statusManuallyChangedRef.current &&
        form.getValues('status') === 'COMING_SOON'
      ) {
        form.setValue('status', 'READY');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memproses foto.');
    } finally {
      setUploadingPhotos(false);
    }
  };

  const handleRemovePhoto = (idx: number) => {
    const remainingCount = photoEntriesRef.current.length - 1;
    setPhotoEntries((prev) => {
      const target = prev[idx];
      if (target?.objectUrl) URL.revokeObjectURL(target.objectUrl);
      return prev.filter((_, i) => i !== idx);
    });
    if (
      !vehicle &&
      remainingCount <= 0 &&
      !statusManuallyChangedRef.current &&
      form.getValues('status') === 'READY'
    ) {
      form.setValue('status', 'COMING_SOON');
    }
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
    if (wizardStep !== 4) {
      return;
    }

    const parsedYear = Number(values.year.trim());
    if (!values.year.trim() || !Number.isInteger(parsedYear) || parsedYear < 1980 || parsedYear > 2035) {
      toast.error('Masukkan tahun kendaraan yang valid (1980–2035).');
      setWizardStep(1);
      return;
    }

    const normalizedPlate = normalizePlateInput(values.plateCode);
    if (!normalizedPlate || !INDONESIAN_PLATE_REGEX.test(normalizedPlate)) {
      toast.error('Nomor plat wajib lengkap (cth. BA 1234 XY).');
      setWizardStep(1);
      return;
    }

    if (!values.transmission) {
      toast.error('Pilih transmisi kendaraan terlebih dahulu.');
      setWizardStep(1);
      return;
    }

    if (!values.taxStatus) {
      toast.error('Pilih status pajak terlebih dahulu.');
      setWizardStep(1);
      return;
    }

    if (values.status === 'READY' && photoEntries.length === 0) {
      toast.error('Unit berstatus READY wajib memiliki minimal 1 foto. Unggah foto atau ubah status ke COMING SOON.');
      setWizardStep(1);
      return;
    }

    if (!values.bodyType || !values.fuelType) {
      toast.error('Tipe bodi dan bahan bakar wajib dipilih.');
      setWizardStep(2);
      return;
    }

    if (values.priceCash === null || !Number.isFinite(values.priceCash) || values.priceCash < 1_000_000) {
      toast.error('Harga jual cash wajib diisi (minimal Rp1.000.000).');
      setWizardStep(3);
      return;
    }

    const creditMinDp = parseOptionalInt(values.creditMinDp);
    const creditInstallment = parseOptionalInt(values.creditInstallment);
    if (creditMinDp !== null && creditMinDp > values.priceCash) {
      toast.error('DP minimal tidak boleh melebihi harga jual cash.');
      setWizardStep(3);
      return;
    }
    if (creditInstallment !== null && creditInstallment > values.priceCash) {
      toast.error('Angsuran per bulan tidak boleh melebihi harga jual cash.');
      setWizardStep(3);
      return;
    }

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
      year: parsedYear,
      transmission: values.transmission,
      tax_status: values.taxStatus,
      status: values.status,
      price_cash: values.priceCash,
      credit_min_dp: creditMinDp ?? '',
      credit_installment: creditInstallment ?? '',
      credit_tenor: creditTenor ?? '',
      credit_insurance: creditInsurance ?? '',
      body_type: values.bodyType,
      fuel_type: values.fuelType,
      mileage_km: parseOptionalInt(values.mileageKm) ?? 0,
      color: values.color.trim(),
      plate_code: normalizedPlate,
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
      payload.purchase_cost =
        values.purchaseCost !== null && values.purchaseCost > 0 ? values.purchaseCost : '';
      payload.reconditioning_cost = values.reconditioningCost !== null ? values.reconditioningCost : 0;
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

  const handleFormSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    if (wizardStep !== 4) {
      e.preventDefault();
      return;
    }
    void handleSaveVehicle(e);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={vehicle ? `Edit Unit — ${vehicle.model}` : 'Tambah Unit Baru'}
      subtitle={`Langkah ${wizardStep} dari 4 · ${
        wizardStep === 1
          ? 'Info Utama & Foto'
          : wizardStep === 2
            ? 'Spesifikasi & Detail Katalog'
            : wizardStep === 3
              ? 'Harga, HPP & Kredit Manual'
              : 'Kondisi Mobil 1–100 (Opsional)'
      }`}
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleFormSubmit} className="space-y-4">
        {/* Stepper Indicator */}
        <div className="grid grid-cols-4 gap-1 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-900">
          {(
            [
              { step: 1 as const, label: '1. Info' },
              { step: 2 as const, label: '2. Spek' },
              { step: 3 as const, label: '3. Harga' },
              { step: 4 as const, label: '4. QC' },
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
            {!vehicle && templateOptions.length > 0 && (
              <div className="rounded-xl border border-zinc-200/90 bg-zinc-50/90 p-3 dark:border-zinc-800 dark:bg-zinc-900/70">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="veh-template-search"
                    className="mb-0 inline-flex items-center gap-1.5 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" aria-hidden="true" />
                    Isi Cepat dari Data Master (Opsional)
                  </label>
                  {appliedTemplateLabel && (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                      ✓ 6 field terisi
                    </span>
                  )}
                </div>
                <SearchableCombobox
                  id="veh-template-search"
                  value={templateQuery}
                  onChange={(val) => {
                    setTemplateQuery(val);
                    if (val === '') setAppliedTemplateLabel(null);
                  }}
                  onSelectOption={handleApplyTemplate}
                  options={templateOptions}
                  allowCustom={false}
                  leadingIcon={<Search className="h-4 w-4" />}
                  placeholder="Cari mobil, mis. Innova Diesel, Brio RS, Avanza 1.5 G…"
                  emptyHint="Tidak ditemukan di data master — silakan ketik manual di field bawah."
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="veh-brand">
                  Merek *
                </label>
                <SearchableCombobox
                  id="veh-brand"
                  value={watchedBrand}
                  onChange={(val) => form.setValue('brand', val, { shouldDirty: true, shouldValidate: true })}
                  options={catalog.brands}
                  placeholder="Toyota"
                />
              </div>
              <div>
                <label htmlFor="veh-model">
                  Model / Tipe *
                </label>
                <SearchableCombobox
                  id="veh-model"
                  value={watchedModel}
                  onChange={(val) => form.setValue('model', val, { shouldDirty: true, shouldValidate: true })}
                  onSelectOption={(opt) => {
                    const meta = catalog.findModelMeta(form.getValues('brand'), opt.value);
                    if (!form.getValues('bodyType') && meta.bodyType) {
                      form.setValue('bodyType', meta.bodyType, { shouldDirty: true });
                    }
                    if (!form.getValues('fuelType') && meta.fuelType) {
                      form.setValue('fuelType', meta.fuelType, { shouldDirty: true });
                    }
                  }}
                  options={modelOptions}
                  placeholder="Avanza"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label htmlFor="veh-year">
                  Tahun *
                </label>
                <SearchableCombobox
                  id="veh-year"
                  inputMode="numeric"
                  value={watchedYear}
                  onChange={(val) => form.setValue('year', val, { shouldDirty: true, shouldValidate: true })}
                  options={catalog.years}
                  placeholder="2021"
                />
              </div>
              <div>
                <label htmlFor="veh-plate-code">
                  Nomor Plat *
                </label>
                <Input
                  id="veh-plate-code"
                  {...form.register('plateCode', { required: true })}
                  placeholder="BA 1234 XY"
                />
              </div>
              <div>
                <label htmlFor="veh-mileage">
                  Kilometer (km)
                </label>
                <Input
                  id="veh-mileage"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  {...form.register('mileageKm')}
                  placeholder="45000"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label htmlFor="veh-transmission">
                  Transmisi *
                </label>
                <Select id="veh-transmission" required {...form.register('transmission', { required: true })}>
                  <option value="" disabled>
                    Pilih transmisi…
                  </option>
                  <option value="Matic">Matic</option>
                  <option value="Manual">Manual</option>
                </Select>
              </div>
              <div>
                <label htmlFor="veh-tax">
                  Status Pajak *
                </label>
                <Select id="veh-tax" required {...form.register('taxStatus', { required: true })}>
                  <option value="" disabled>
                    Pilih pajak…
                  </option>
                  <option value="Hidup">Pajak Hidup</option>
                  <option value="Segera Jatuh Tempo">Mati / Tempo</option>
                </Select>
              </div>
              <div>
                <label htmlFor="veh-status">
                  Status
                </label>
                <Select
                  id="veh-status"
                  disabled={role === 'qc'}
                  {...form.register('status', {
                    onChange: () => {
                      statusManuallyChangedRef.current = true;
                    },
                  })}
                >
                  <option value="READY">Ready</option>
                  <option value="COMING_SOON">Coming Soon</option>
                  <option value="BOOKED">Booked</option>
                </Select>
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="block text-xs font-medium">
                  Foto Unit ({photoEntries.length}/{MAX_VEHICLE_PHOTOS})
                  {watchedStatus === 'READY' && <span className="ml-1 text-[#DC2626]">*</span>}
                </label>
                <span className="text-[10px] text-zinc-400">
                  {watchedStatus === 'READY' && photoEntries.length === 0
                    ? 'Wajib min. 1 foto untuk status READY'
                    : 'Foto pertama jadi sampul utama'}
                </span>
              </div>
              <label className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-3 py-3 text-center transition-colors hover:border-zinc-400 hover:bg-zinc-100/70 dark:border-zinc-700 dark:bg-zinc-900/60 dark:hover:border-zinc-500">
                <ImagePlus className="h-4 w-4 text-zinc-500" aria-hidden="true" />
                <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                  {uploadingPhotos ? 'Mengompres foto…' : 'Pilih Foto Mobil dari Perangkat'}
                </span>
                <span className="text-[10px] text-zinc-400">
                  JPG/PNG/WebP · Otomatis dikompres · Maks. {MAX_VEHICLE_PHOTOS} foto
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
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

        {/* STEP 2: Spesifikasi & Detail Katalog */}
        {wizardStep === 2 && (
          <div className="space-y-3.5">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="veh-body-type">
                  Tipe Bodi *
                </label>
                <Select id="veh-body-type" required {...form.register('bodyType', { required: true })}>
                  <option value="" disabled>
                    Pilih tipe bodi…
                  </option>
                  <option value="MPV">MPV</option>
                  <option value="SUV">SUV</option>
                  <option value="Hatchback">Hatchback</option>
                  <option value="Sedan">Sedan</option>
                </Select>
              </div>
              <div>
                <label htmlFor="veh-fuel-type">
                  Bahan Bakar *
                </label>
                <Select id="veh-fuel-type" required {...form.register('fuelType', { required: true })}>
                  <option value="" disabled>
                    Pilih bahan bakar…
                  </option>
                  <option value="Bensin">Bensin</option>
                  <option value="Diesel">Diesel</option>
                  <option value="Hybrid">Hybrid</option>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="veh-variant">
                  Varian
                </label>
                <SearchableCombobox
                  id="veh-variant"
                  value={watchedVariant}
                  onChange={(val) => form.setValue('variant', val, { shouldDirty: true })}
                  onSelectOption={(opt) => {
                    const tx = catalog.findVariantTransmission(
                      form.getValues('brand'),
                      form.getValues('model'),
                      opt.value,
                    );
                    if (!form.getValues('transmission') && tx) {
                      form.setValue('transmission', tx, { shouldDirty: true });
                    }
                  }}
                  options={variantOptions}
                  placeholder="1.5 G AT"
                />
              </div>
              <div>
                <label htmlFor="veh-color">
                  Warna
                </label>
                <SearchableCombobox
                  id="veh-color"
                  value={watchedColor}
                  onChange={(val) => form.setValue('color', val, { shouldDirty: true })}
                  options={catalog.colors}
                  placeholder="Putih Mutiara"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="veh-plate-region">
                  Wilayah Plat
                </label>
                <SearchableCombobox
                  id="veh-plate-region"
                  value={watchedPlateRegion}
                  onChange={(val) => form.setValue('plateRegion', val, { shouldDirty: true })}
                  options={catalog.plateRegions}
                  placeholder="Padang"
                />
              </div>
              <div>
                <label htmlFor="veh-tax-expiry">
                  {watchedTaxStatus === 'Segera Jatuh Tempo'
                    ? 'Tanggal Mati / Jatuh Tempo Pajak (Opsional)'
                    : 'Jatuh Tempo Pajak (Opsional)'}
                </label>
                <Input
                  id="veh-tax-expiry"
                  type="date"
                  {...form.register('taxExpiry')}
                />
                {watchedTaxStatus === 'Segera Jatuh Tempo' && (
                  <p className="mt-1 text-[10px] text-zinc-400">
                    Boleh dikosongkan; isi jika ingin mencatat pajak mati sejak kapan.
                  </p>
                )}
              </div>
            </div>

            <label className="mb-0 flex min-h-[44px] items-center gap-2.5 rounded-xl border border-zinc-300/90 bg-[#F4F5F7] px-3 py-2 text-xs font-semibold text-zinc-800 transition-colors hover:bg-[#EFEFF2] dark:border-zinc-700 dark:bg-zinc-950/75 dark:text-zinc-100 cursor-pointer">
              <input
                type="checkbox"
                {...form.register('featured')}
                className="h-4 w-4 shrink-0 rounded border-zinc-400 accent-[#0D0D0F] dark:accent-white"
              />
              <span>Tandai sebagai Unit Unggulan (Featured di Katalog)</span>
            </label>

            <div>
              <label htmlFor="veh-highlights">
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
              <label htmlFor="veh-description">
                Deskripsi Katalog
              </label>
              <Textarea
                id="veh-description"
                rows={2}
                {...form.register('description')}
                placeholder="Tulis ringkasan kondisi unit untuk calon pembeli…"
              />
            </div>
          </div>
        )}

        {/* STEP 3: Harga, HPP Internal & Kredit Manual per Unit */}
        {wizardStep === 3 && (
          <div className="space-y-4">
            <div>
              <label htmlFor="veh-price-cash">Harga Jual Cash (Rp) *</label>
              <RupiahInput
                id="veh-price-cash"
                required
                value={watchedPrice ?? ''}
                onValueChange={(val) => form.setValue('priceCash', val, { shouldDirty: true })}
                placeholder="215.000.000"
              />
            </div>

            {showFinancials && (
              <div className="space-y-2.5 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-900/50">
                <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  Modal Internal (Tidak Tampil ke Publik)
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="veh-purchase-cost">HPP / Harga Beli (Rp)</label>
                    <RupiahInput
                      id="veh-purchase-cost"
                      value={watchedCost ?? ''}
                      onValueChange={(val) => form.setValue('purchaseCost', val, { shouldDirty: true })}
                      placeholder="192.000.000"
                    />
                  </div>
                  <div>
                    <label htmlFor="veh-recon-cost">Biaya Rekondisi (Rp)</label>
                    <RupiahInput
                      id="veh-recon-cost"
                      value={watchedRecon ?? ''}
                      onValueChange={(val) =>
                        form.setValue('reconditioningCost', val, { shouldDirty: true })
                      }
                      placeholder="2.500.000"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between border-t border-zinc-200/70 pt-2 text-xs tabular-nums dark:border-zinc-800">
                  <span className="text-zinc-500">Estimasi Margin Bersih</span>
                  {wizardPreviewMargin === null ? (
                    <span className="font-semibold text-amber-600 dark:text-amber-400">
                      HPP belum diisi
                    </span>
                  ) : (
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
                  )}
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
                  <label htmlFor="veh-credit-dp">DP Minimal (Rp)</label>
                  <RupiahInput
                    id="veh-credit-dp"
                    value={form.watch('creditMinDp')}
                    onValueChange={(val) =>
                      form.setValue('creditMinDp', val === null ? '' : String(val), { shouldDirty: true })
                    }
                    placeholder="35.000.000"
                  />
                </div>
                <div>
                  <label htmlFor="veh-credit-installment">Angsuran / Bln (Rp)</label>
                  <RupiahInput
                    id="veh-credit-installment"
                    value={form.watch('creditInstallment')}
                    onValueChange={(val) =>
                      form.setValue('creditInstallment', val === null ? '' : String(val), {
                        shouldDirty: true,
                      })
                    }
                    placeholder="4.800.000"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="veh-credit-tenor">Tenor (Bulan)</label>
                  <Select id="veh-credit-tenor" {...form.register('creditTenor')}>
                    <option value="24">24 Bulan (2 Thn)</option>
                    <option value="36">36 Bulan (3 Thn)</option>
                    <option value="48">48 Bulan (4 Thn)</option>
                    <option value="60">60 Bulan (5 Thn)</option>
                  </Select>
                </div>
                <div>
                  <label htmlFor="veh-credit-insurance">Jenis Asuransi</label>
                  <Select id="veh-credit-insurance" {...form.register('creditInsurance')}>
                    <option value="Kombinasi">Kombinasi</option>
                    <option value="All Risk">All Risk</option>
                    <option value="TLO">TLO</option>
                  </Select>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: Kondisi / Kesehatan Mobil (1-100, Opsional) */}
        {wizardStep === 4 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3 rounded-xl bg-[#0D0D0F] p-3 text-white dark:bg-zinc-900">
              <div>
                <p className="text-xs font-bold">
                  Skor Kondisi Mobil ({checkedQcCount}/{totalQcCategories} kategori dicek)
                </p>
                <p className="text-[11px] text-zinc-400">
                  Dihitung dari seluruh {totalQcCategories} kategori wajib. Boleh dikosongkan jika belum diinspeksi.
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {checkedQcCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setFormChecklist(createBlankChecklist())}
                    className="rounded-lg border border-zinc-700 px-2 py-1 text-[10px] font-semibold text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                  >
                    Reset
                  </button>
                )}
                <span className="rounded-lg bg-white px-2.5 py-1 font-display text-sm font-extrabold text-[#0D0D0F] tabular-nums">
                  {checkedQcCount > 0 ? `${computedQcScore}/100` : 'Kosong'}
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
                      className="mt-2 h-9"
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Wizard Navigation Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
          {wizardStep === 1 && (
            <Button
              key="wizard-cancel-btn"
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={submitting}
            >
              Batal
            </Button>
          )}
          {wizardStep > 1 && (
            <Button
              key="wizard-back-btn"
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => setWizardStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : 1))}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" /> Kembali
            </Button>
          )}

          {wizardStep < 4 && (
            <Button
              key="wizard-next-btn"
              type="button"
              onClick={handleWizardNext}
              disabled={uploadingPhotos}
            >
              Lanjut <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          )}
          {wizardStep === 4 && (
            <Button
              key="wizard-submit-btn"
              type="submit"
              disabled={submitting || uploadingPhotos}
            >
              {submitting
                ? 'Menyimpan…'
                : vehicle
                  ? 'Simpan Perubahan'
                  : checkedQcCount > 0
                    ? 'Simpan Unit + QC'
                    : 'Simpan Unit'}
            </Button>
          )}
        </div>
      </form>
    </Modal>
  );
}

const LEASING_PARTNERS = [
  'BCA Finance',
  'Mandiri Tunas Finance',
  'Adira Finance',
  'BSI Oto',
] as const;

const ID_WHATSAPP_REGEX = /^(?:\+?62|0)8[1-9][0-9]{6,11}$/;

function validateBuyerPhone(raw: string): string | null {
  const cleaned = raw.trim().replace(/[\s\-.()]+/g, '');
  if (!cleaned) {
    return 'Nomor WhatsApp pembeli wajib diisi.';
  }
  if (!ID_WHATSAPP_REGEX.test(cleaned)) {
    return 'Masukkan nomor WhatsApp Indonesia yang valid (cth. 0812xxxx atau +62812xxxx).';
  }
  return null;
}

interface SaleFormPayload {
  buyer_name: string;
  buyer_phone: string;
  deal_price: number;
  payment_method: PaymentMethod;
  leasing_partner: string;
  buyer_quote: string;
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
  const financialCostsEnabled = props.adminFeatures?.financialCostsEnabled ?? true;
  const showFinancials = canViewFinancials ?? canViewFinancialCosts(role, financialCostsEnabled);

  const saleForm = useInertiaForm<SaleFormPayload>({
    buyer_name: '',
    buyer_phone: '',
    deal_price: 0,
    payment_method: 'Cash',
    leasing_partner: 'BCA Finance',
    buyer_quote: '',
  });

  useEffect(() => {
    if (!vehicle) return;
    saleForm.setData({
      buyer_name: '',
      buyer_phone: '',
      deal_price: vehicle.priceCash,
      payment_method: 'Cash',
      leasing_partner: 'BCA Finance',
      buyer_quote: '',
    });
    saleForm.clearErrors();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vehicle?.id]);

  const totalCost = vehicle
    ? (vehicle.purchaseCost ?? 0) + (vehicle.reconditioningCost ?? 0)
    : 0;
  const dealPriceNum = Number(saleForm.data.deal_price) || 0;
  const previewMargin = vehicle ? dealPriceNum - totalCost : 0;

  const handleConfirmSale = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vehicle || saleForm.processing) return;

    if (saleForm.data.buyer_name.trim().length < 2) {
      toast.error('Nama pembeli wajib diisi (minimal 2 karakter).');
      return;
    }
    const phoneError = validateBuyerPhone(saleForm.data.buyer_phone);
    if (phoneError) {
      saleForm.setError('buyer_phone', phoneError);
      toast.error(phoneError);
      return;
    }
    if (!Number.isFinite(dealPriceNum) || dealPriceNum < 1_000_000) {
      toast.error('Harga deal final minimal Rp1.000.000.');
      return;
    }

    saleForm.transform((data) => ({
      buyer_name: data.buyer_name.trim(),
      buyer_phone: data.buyer_phone.trim(),
      deal_price: Math.round(Number(data.deal_price) || 0),
      payment_method: data.payment_method,
      leasing_partner: data.payment_method === 'Kredit' ? data.leasing_partner.trim() || null : null,
      buyer_quote: data.buyer_quote.trim() || null,
    }));

    saleForm.post(`/admin/inventory/${vehicle.id}/sold`, {
      preserveScroll: true,
      onSuccess: () => onClose(),
      onError: (errors) => {
        const firstError = Object.values(errors)[0];
        if (firstError) {
          toast.error(firstError);
        }
      },
    });
  };

  return (
    <Modal
      open={Boolean(vehicle)}
      onClose={() => !saleForm.processing && onClose()}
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
              <label htmlFor="sale-buyer-name">
                Nama Pembeli *
              </label>
              <Input
                id="sale-buyer-name"
                required
                aria-invalid={saleForm.errors.buyer_name ? 'true' : undefined}
                value={saleForm.data.buyer_name}
                onChange={(e) => saleForm.setData('buyer_name', e.target.value)}
                placeholder="Bapak Zulfikar"
              />
              {saleForm.errors.buyer_name && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                  {saleForm.errors.buyer_name}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="sale-buyer-phone">
                No. WhatsApp Pembeli *
              </label>
              <Input
                id="sale-buyer-phone"
                type="tel"
                required
                aria-invalid={saleForm.errors.buyer_phone ? 'true' : undefined}
                value={saleForm.data.buyer_phone}
                onChange={(e) => {
                  saleForm.setData('buyer_phone', e.target.value);
                  if (saleForm.errors.buyer_phone) saleForm.clearErrors('buyer_phone');
                }}
                placeholder="0812-xxxx-xxxx"
              />
              {saleForm.errors.buyer_phone && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                  {saleForm.errors.buyer_phone}
                </p>
              )}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="sale-deal-price">
                Harga Deal Final (Rp) *
              </label>
              <RupiahInput
                id="sale-deal-price"
                required
                aria-invalid={saleForm.errors.deal_price ? 'true' : undefined}
                value={saleForm.data.deal_price || ''}
                onValueChange={(val) => saleForm.setData('deal_price', val ?? 0)}
                placeholder="215.000.000"
              />
              {saleForm.errors.deal_price && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                  {saleForm.errors.deal_price}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="sale-payment-method">
                Metode Pembayaran
              </label>
              <Select
                id="sale-payment-method"
                aria-invalid={saleForm.errors.payment_method ? 'true' : undefined}
                value={saleForm.data.payment_method}
                onChange={(e) => saleForm.setData('payment_method', e.target.value as PaymentMethod)}
              >
                <option value="Cash">Cash</option>
                <option value="Kredit">Kredit Leasing</option>
                <option value="Tukar Tambah">Tukar Tambah</option>
              </Select>
              {saleForm.errors.payment_method && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                  {saleForm.errors.payment_method}
                </p>
              )}
            </div>
          </div>
          {saleForm.data.payment_method === 'Kredit' && (
            <div>
              <label htmlFor="sale-leasing">
                Partner Leasing
              </label>
              <Select
                id="sale-leasing"
                value={saleForm.data.leasing_partner}
                onChange={(e) => saleForm.setData('leasing_partner', e.target.value)}
              >
                {LEASING_PARTNERS.map((partner) => (
                  <option key={partner} value={partner}>
                    {partner}
                  </option>
                ))}
              </Select>
            </div>
          )}
          {showFinancials && vehicle.purchaseCost !== null ? (
            <div
              className={`rounded-xl border p-3 text-xs ${
                previewMargin >= 0
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200'
                  : 'border-red-200 bg-red-50/70 text-red-900 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200'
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
          ) : showFinancials ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
              HPP unit belum diisi — net margin belum dapat dihitung.
            </div>
          ) : null}
          <div>
            <label htmlFor="sale-buyer-quote">
              Kutipan Testimoni (Untuk Galeri Sold)
            </label>
            <Textarea
              id="sale-buyer-quote"
              rows={2}
              value={saleForm.data.buyer_quote}
              onChange={(e) => saleForm.setData('buyer_quote', e.target.value)}
              placeholder="Tulis kutipan testimoni pembeli untuk galeri terjual…"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose} disabled={saleForm.processing}>
              Batal
            </Button>
            <Button type="submit" disabled={saleForm.processing}>
              {saleForm.processing ? 'Memproses…' : 'Konfirmasi Terjual (SOLD)'}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

export function TransactionEditModal({
  transaction,
  onClose,
  canViewFinancials,
}: {
  transaction: AdminSaleTransaction | null;
  onClose: () => void;
  canViewFinancials?: boolean;
}) {
  const { props } = usePage<InertiaSharedProps>();
  const role = props.auth.user?.role ?? 'sales';
  const financialCostsEnabled = props.adminFeatures?.financialCostsEnabled ?? true;
  const showFinancials = canViewFinancials ?? canViewFinancialCosts(role, financialCostsEnabled);

  const editForm = useInertiaForm<SaleFormPayload>({
    buyer_name: '',
    buyer_phone: '',
    deal_price: 0,
    payment_method: 'Cash',
    leasing_partner: 'BCA Finance',
    buyer_quote: '',
  });

  useEffect(() => {
    if (!transaction) return;
    editForm.setData({
      buyer_name: transaction.buyerName,
      buyer_phone: transaction.buyerPhone ?? '',
      deal_price: transaction.dealPrice ?? 0,
      payment_method: transaction.paymentMethod,
      leasing_partner: transaction.leasingPartner ?? 'BCA Finance',
      buyer_quote: transaction.buyerQuote ?? '',
    });
    editForm.clearErrors();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transaction?.id]);

  const hasCostSnapshot =
    showFinancials &&
    transaction !== null &&
    transaction.purchaseCost !== null &&
    transaction.reconditioningCost !== null;
  const totalCost = hasCostSnapshot
    ? (transaction.purchaseCost ?? 0) + (transaction.reconditioningCost ?? 0)
    : 0;
  const dealPriceNum = Number(editForm.data.deal_price) || 0;
  const previewMargin = dealPriceNum - totalCost;

  const leasingOptions: string[] = [...LEASING_PARTNERS];
  if (
    editForm.data.leasing_partner &&
    !leasingOptions.includes(editForm.data.leasing_partner)
  ) {
    leasingOptions.unshift(editForm.data.leasing_partner);
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!transaction || editForm.processing) return;

    if (editForm.data.buyer_name.trim().length < 2) {
      toast.error('Nama pembeli wajib diisi (minimal 2 karakter).');
      return;
    }
    const phoneError = validateBuyerPhone(editForm.data.buyer_phone);
    if (phoneError) {
      editForm.setError('buyer_phone', phoneError);
      toast.error(phoneError);
      return;
    }
    if (!Number.isFinite(dealPriceNum) || dealPriceNum < 1_000_000) {
      toast.error('Harga deal final minimal Rp1.000.000.');
      return;
    }

    editForm.transform((data) => ({
      buyer_name: data.buyer_name.trim(),
      buyer_phone: data.buyer_phone.trim(),
      deal_price: Math.round(Number(data.deal_price) || 0),
      payment_method: data.payment_method,
      leasing_partner: data.payment_method === 'Kredit' ? data.leasing_partner.trim() || null : null,
      buyer_quote: data.buyer_quote.trim() || null,
    }));

    editForm.patch(`/admin/transactions/${transaction.id}`, {
      preserveScroll: true,
      onSuccess: () => onClose(),
      onError: (errors) => {
        const firstError = Object.values(errors)[0];
        if (firstError) {
          toast.error(firstError);
        }
      },
    });
  };

  return (
    <Modal
      open={Boolean(transaction)}
      onClose={() => !editForm.processing && onClose()}
      title="Edit Transaksi Penjualan"
      subtitle={transaction ? transaction.vehicleLabel : undefined}
    >
      {transaction && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="tx-edit-buyer-name">
                Nama Pembeli *
              </label>
              <Input
                id="tx-edit-buyer-name"
                required
                aria-invalid={editForm.errors.buyer_name ? 'true' : undefined}
                value={editForm.data.buyer_name}
                onChange={(e) => editForm.setData('buyer_name', e.target.value)}
                placeholder="Bapak Zulfikar"
              />
              {editForm.errors.buyer_name && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                  {editForm.errors.buyer_name}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="tx-edit-buyer-phone">
                No. WhatsApp Pembeli *
              </label>
              <Input
                id="tx-edit-buyer-phone"
                type="tel"
                required
                aria-invalid={editForm.errors.buyer_phone ? 'true' : undefined}
                value={editForm.data.buyer_phone}
                onChange={(e) => {
                  editForm.setData('buyer_phone', e.target.value);
                  if (editForm.errors.buyer_phone) editForm.clearErrors('buyer_phone');
                }}
                placeholder="0812-xxxx-xxxx"
              />
              {editForm.errors.buyer_phone && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                  {editForm.errors.buyer_phone}
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="tx-edit-deal-price">
                Harga Deal Final (Rp) *
              </label>
              <RupiahInput
                id="tx-edit-deal-price"
                required
                aria-invalid={editForm.errors.deal_price ? 'true' : undefined}
                value={editForm.data.deal_price || ''}
                onValueChange={(val) => editForm.setData('deal_price', val ?? 0)}
                placeholder="215.000.000"
              />
              {editForm.errors.deal_price && (
                <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                  {editForm.errors.deal_price}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="tx-edit-payment-method">
                Metode Pembayaran
              </label>
              <Select
                id="tx-edit-payment-method"
                value={editForm.data.payment_method}
                onChange={(e) => editForm.setData('payment_method', e.target.value as PaymentMethod)}
              >
                <option value="Cash">Cash</option>
                <option value="Kredit">Kredit Leasing</option>
                <option value="Tukar Tambah">Tukar Tambah</option>
              </Select>
            </div>
          </div>

          {editForm.data.payment_method === 'Kredit' && (
            <div>
              <label htmlFor="tx-edit-leasing">
                Partner Leasing
              </label>
              <Select
                id="tx-edit-leasing"
                value={editForm.data.leasing_partner}
                onChange={(e) => editForm.setData('leasing_partner', e.target.value)}
              >
                {leasingOptions.map((partner) => (
                  <option key={partner} value={partner}>
                    {partner}
                  </option>
                ))}
              </Select>
            </div>
          )}

          {hasCostSnapshot ? (
            <div
              className={`rounded-xl border p-3 text-xs ${
                previewMargin >= 0
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200'
                  : 'border-red-200 bg-red-50/70 text-red-900 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200'
              }`}
            >
              <div className="flex justify-between font-semibold">
                <span>Net Margin Baru (Otomatis):</span>
                <span className="tabular-nums">
                  {previewMargin >= 0 ? '+' : ''}
                  {formatRupiah(previewMargin)}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] opacity-80 tabular-nums">
                Modal snapshot: HPP {formatRupiah(transaction.purchaseCost ?? 0)} + Salon{' '}
                {formatRupiah(transaction.reconditioningCost ?? 0)}
              </p>
            </div>
          ) : showFinancials ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
              HPP unit belum diisi — net margin belum dapat dihitung.
            </div>
          ) : null}

          <div>
            <label htmlFor="tx-edit-quote">
              Kutipan Testimoni Pembeli
            </label>
            <Textarea
              id="tx-edit-quote"
              rows={2}
              value={editForm.data.buyer_quote}
              onChange={(e) => editForm.setData('buyer_quote', e.target.value)}
              placeholder="Tulis kutipan testimoni pembeli untuk galeri terjual…"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose} disabled={editForm.processing}>
              Batal
            </Button>
            <Button type="submit" disabled={editForm.processing}>
              {editForm.processing ? 'Menyimpan…' : 'Simpan Perubahan'}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

export interface RevertSoldTarget {
  vehicleId: string;
  vehicleLabel: string;
  buyerName?: string | null;
  dealPrice?: number;
}

export function RevertSoldModal({
  target,
  onClose,
}: {
  target: RevertSoldTarget | null;
  onClose: () => void;
}) {
  const revertForm = useInertiaForm({
    void_reason: '',
  });

  useEffect(() => {
    if (!target) return;
    revertForm.setData('void_reason', '');
    revertForm.clearErrors();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target?.vehicleId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!target || revertForm.processing) return;

    if (revertForm.data.void_reason.trim().length < 3) {
      toast.error('Alasan pembatalan wajib diisi minimal 3 karakter.');
      return;
    }

    revertForm.transform((data) => ({
      void_reason: data.void_reason.trim(),
    }));

    revertForm.post(`/admin/inventory/${target.vehicleId}/revert-sold`, {
      preserveScroll: true,
      onSuccess: () => onClose(),
      onError: (errors) => {
        const firstError = Object.values(errors)[0];
        if (firstError) {
          toast.error(firstError);
        }
      },
    });
  };

  return (
    <Modal
      open={Boolean(target)}
      onClose={() => !revertForm.processing && onClose()}
      title="Batalkan Status SOLD?"
      subtitle={target ? target.vehicleLabel : undefined}
      maxWidth="max-w-md"
    >
      {target && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <div className="space-y-1 leading-relaxed">
              <p className="font-semibold">
                Transaksi aktif akan ditandai VOID (riwayat audit tetap tersimpan) dan unit kembali berstatus READY dengan harga jual awal.
              </p>
              {target.buyerName && (
                <p className="text-[11px] opacity-90 tabular-nums">
                  Pembeli saat ini: {target.buyerName}
                  {target.dealPrice ? ` · ${formatRupiah(target.dealPrice)}` : ''}
                </p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="revert-void-reason">
              Alasan Pembatalan SOLD (Wajib untuk Audit) *
            </label>
            <Textarea
              id="revert-void-reason"
              rows={3}
              required
              minLength={3}
              maxLength={500}
              aria-invalid={revertForm.errors.void_reason ? 'true' : undefined}
              value={revertForm.data.void_reason}
              onChange={(e) => revertForm.setData('void_reason', e.target.value)}
              placeholder="Tulis alasan pembatalan transaksi…"
            />
            {revertForm.errors.void_reason && (
              <p role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626] dark:text-red-400">
                {revertForm.errors.void_reason}
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose} disabled={revertForm.processing}>
              Batal
            </Button>
            <Button
              type="submit"
              variant="danger"
              disabled={revertForm.processing || revertForm.data.void_reason.trim().length < 3}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              {revertForm.processing ? 'Membatalkan…' : 'Ya, Batalkan SOLD'}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
