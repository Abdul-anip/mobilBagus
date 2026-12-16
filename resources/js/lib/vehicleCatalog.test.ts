import { describe, expect, it } from 'vitest';
import type { VehicleTemplateItem } from '../types/showroom';
import { buildVehicleCatalog } from './vehicleCatalog';

const SAMPLE_TEMPLATES: VehicleTemplateItem[] = [
  {
    id: 1,
    brand: 'Toyota',
    model: 'Avanza',
    variant: '1.5 G CVT',
    transmission: 'Matic',
    bodyType: 'MPV',
    fuelType: 'Bensin',
  },
  {
    id: 2,
    brand: 'Toyota',
    model: 'Avanza',
    variant: '1.3 E MT',
    transmission: 'Manual',
    bodyType: 'MPV',
    fuelType: 'Bensin',
  },
  {
    id: 3,
    brand: 'Honda',
    model: 'Brio',
    variant: 'RS CVT',
    transmission: 'Matic',
    bodyType: 'Hatchback',
    fuelType: 'Bensin',
  },
];

describe('buildVehicleCatalog', () => {
  it('merges DB templates with existing vehicles without case-insensitive duplicates', () => {
    const catalog = buildVehicleCatalog(
      SAMPLE_TEMPLATES,
      [
        {
          brand: 'toyota',
          model: 'avanza',
          variant: '1.5 g cvt',
          transmission: 'Matic',
          bodyType: 'MPV',
          fuelType: 'Bensin',
          color: 'Putih Mutiara',
          plateRegion: 'Padang',
        },
        {
          brand: 'BYD',
          model: 'Seal',
          variant: 'Performance AWD',
          transmission: 'Matic',
          bodyType: 'Sedan',
          fuelType: 'Hybrid',
          color: 'Biru Laut',
          plateRegion: 'Solok Selatan',
        },
      ],
      2026,
    );

    expect(catalog.templates).toHaveLength(4);
    expect(catalog.brands).toEqual(['BYD', 'Honda', 'Toyota']);
    expect(catalog.years[0]).toBe('2027');
    expect(catalog.years[catalog.years.length - 1]).toBe('1990');
    expect(catalog.colors).toContain('Biru Laut');
    expect(catalog.colors.filter((c) => c.toLowerCase() === 'putih mutiara')).toHaveLength(1);
    expect(catalog.plateRegions).toContain('Solok Selatan');
  });

  it('filters models by brand and variants by brand + model, and resolves metadata', () => {
    const catalog = buildVehicleCatalog(SAMPLE_TEMPLATES);

    expect(catalog.getModelsForBrand('Toyota')).toEqual(['Avanza']);
    expect(catalog.getModelsForBrand('Honda')).toEqual(['Brio']);
    expect(catalog.getVariantsForModel('Toyota', 'Avanza')).toEqual(['1.5 G CVT', '1.3 E MT']);
    expect(catalog.findModelMeta('Toyota', 'Avanza')).toEqual({
      bodyType: 'MPV',
      fuelType: 'Bensin',
    });
    expect(catalog.findVariantTransmission('Toyota', 'Avanza', '1.3 E MT')).toBe('Manual');
    expect(catalog.findVariantTransmission('Toyota', 'Avanza', '1.5 G CVT')).toBe('Matic');
  });
});
