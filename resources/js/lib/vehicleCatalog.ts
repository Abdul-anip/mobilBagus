import type {
  AdminVehicle,
  BodyType,
  FuelType,
  TransmissionType,
  VehicleTemplateItem,
} from '../types/showroom';

export const POPULAR_COLORS = [
  'Putih Mutiara',
  'Putih Solid',
  'Hitam Metalik',
  'Hitam Mutiara',
  'Silver Metalik',
  'Abu-abu Metalik',
  'Merah Metalik',
  'Merah Marun',
  'Biru Metalik',
  'Biru Tua',
  'Coklat Metalik',
  'Hijau Metalik',
  'Kuning',
  'Oranye',
  'Bronze / Champagne',
];

export const POPULAR_PLATE_REGIONS = [
  'Padang',
  'Bukittinggi',
  'Payakumbuh',
  'Solok',
  'Pariaman',
  'Padang Panjang',
  'Sawahlunto',
  'Agam',
  'Tanah Datar',
  'Pesisir Selatan',
  'Pasaman',
  'Dharmasraya',
  'Lima Puluh Kota',
  'Pekanbaru',
  'Medan',
  'Palembang',
  'Jambi',
  'Bengkulu',
  'Jakarta',
  'Tangerang',
  'Bekasi',
  'Depok',
  'Bogor',
  'Bandung',
  'Surabaya',
];

export interface VehicleCatalogIndex {
  templates: VehicleTemplateItem[];
  brands: string[];
  years: string[];
  colors: string[];
  plateRegions: string[];
  getModelsForBrand: (brand: string) => string[];
  getVariantsForModel: (brand: string, model: string) => string[];
  findModelMeta: (brand: string, model: string) => { bodyType: BodyType | null; fuelType: FuelType | null };
  findVariantTransmission: (brand: string, model: string, variant: string) => TransmissionType | null;
}

function dedupeStrings(values: Iterable<string>): string[] {
  const seen = new Map<string, string>();
  for (const raw of values) {
    const trimmed = raw.trim();
    if (!trimmed || trimmed === '-') continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.set(key, trimmed);
    }
  }
  return Array.from(seen.values());
}

export function buildVehicleCatalog(
  templates: VehicleTemplateItem[] = [],
  existingVehicles: Pick<
    AdminVehicle,
    'brand' | 'model' | 'variant' | 'transmission' | 'bodyType' | 'fuelType' | 'color' | 'plateRegion'
  >[] = [],
  referenceYear: number = new Date().getFullYear(),
): VehicleCatalogIndex {
  // Merge DB templates with any existing vehicles not yet in templates (case-insensitive dedupe)
  const mergedTemplates: VehicleTemplateItem[] = [];
  const seenTuple = new Set<string>();

  for (const tpl of templates) {
    const key = `${tpl.brand.trim().toLowerCase()}|${tpl.model.trim().toLowerCase()}|${tpl.variant.trim().toLowerCase()}`;
    if (seenTuple.has(key)) continue;
    seenTuple.add(key);
    mergedTemplates.push(tpl);
  }

  let syntheticId = -1;
  for (const v of existingVehicles) {
    const brand = v.brand.trim();
    const model = v.model.trim();
    const variant = v.variant.trim();
    if (!brand || !model) continue;
    const key = `${brand.toLowerCase()}|${model.toLowerCase()}|${variant.toLowerCase()}`;
    if (seenTuple.has(key)) continue;
    seenTuple.add(key);
    mergedTemplates.push({
      id: syntheticId--,
      brand,
      model,
      variant,
      transmission: v.transmission ?? null,
      bodyType: v.bodyType ?? null,
      fuelType: v.fuelType ?? null,
    });
  }

  const brands = dedupeStrings(mergedTemplates.map((t) => t.brand)).sort((a, b) =>
    a.localeCompare(b, 'id'),
  );

  const years: string[] = [];
  for (let y = referenceYear + 1; y >= 1990; y -= 1) {
    years.push(String(y));
  }

  const colors = dedupeStrings([
    ...POPULAR_COLORS,
    ...existingVehicles.map((v) => v.color ?? ''),
  ]);

  const plateRegions = dedupeStrings([
    ...POPULAR_PLATE_REGIONS,
    ...existingVehicles.map((v) => v.plateRegion ?? ''),
  ]);

  const getModelsForBrand = (brand: string): string[] => {
    const b = brand.trim().toLowerCase();
    const filtered = b
      ? mergedTemplates.filter((t) => t.brand.trim().toLowerCase() === b)
      : mergedTemplates;
    return dedupeStrings(filtered.map((t) => t.model)).sort((a, bName) =>
      a.localeCompare(bName, 'id'),
    );
  };

  const getVariantsForModel = (brand: string, model: string): string[] => {
    const b = brand.trim().toLowerCase();
    const m = model.trim().toLowerCase();
    const filtered = mergedTemplates.filter((t) => {
      if (b && t.brand.trim().toLowerCase() !== b) return false;
      if (m && t.model.trim().toLowerCase() !== m) return false;
      return t.variant.trim() !== '';
    });
    return dedupeStrings(filtered.map((t) => t.variant));
  };

  const findModelMeta = (
    brand: string,
    model: string,
  ): { bodyType: BodyType | null; fuelType: FuelType | null } => {
    const b = brand.trim().toLowerCase();
    const m = model.trim().toLowerCase();
    if (!m) return { bodyType: null, fuelType: null };

    const matches = mergedTemplates.filter((t) => {
      if (b && t.brand.trim().toLowerCase() !== b) return false;
      return t.model.trim().toLowerCase() === m;
    });

    if (matches.length === 0) return { bodyType: null, fuelType: null };

    const bodyTypes = new Set(matches.map((t) => t.bodyType).filter(Boolean));
    const fuelTypes = new Set(matches.map((t) => t.fuelType).filter(Boolean));

    return {
      bodyType: bodyTypes.size === 1 ? (Array.from(bodyTypes)[0] as BodyType) : matches[0].bodyType,
      fuelType: fuelTypes.size === 1 ? (Array.from(fuelTypes)[0] as FuelType) : null,
    };
  };

  const findVariantTransmission = (
    brand: string,
    model: string,
    variant: string,
  ): TransmissionType | null => {
    const b = brand.trim().toLowerCase();
    const m = model.trim().toLowerCase();
    const v = variant.trim().toLowerCase();
    if (!v) return null;

    const match = mergedTemplates.find((t) => {
      if (b && t.brand.trim().toLowerCase() !== b) return false;
      if (m && t.model.trim().toLowerCase() !== m) return false;
      return t.variant.trim().toLowerCase() === v && t.transmission !== null;
    });

    return match?.transmission ?? null;
  };

  return {
    templates: mergedTemplates,
    brands,
    years,
    colors,
    plateRegions,
    getModelsForBrand,
    getVariantsForModel,
    findModelMeta,
    findVariantTransmission,
  };
}
