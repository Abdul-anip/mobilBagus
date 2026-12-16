import { describe, expect, it, vi } from 'vitest';
import {
  buildAdminWhatsAppUrl,
  buildVehiclePublicUrl,
  buildWhatsAppMessage,
  calculateCreditEstimate,
  canViewFinancialCosts,
  computeHonestQcScore,
  daysUntil,
  formatCompactRupiah,
  formatDigitsId,
  formatKm,
  formatRupiah,
  INDONESIAN_PLATE_REGEX,
  normalizePlateInput,
  openWhatsAppRedirect,
  parseDigitsId,
} from './format';

describe('format and calculation utilities', () => {
  it('formats Indonesian Rupiah without decimals', () => {
    expect(formatRupiah(228000000)).toBe('Rp228.000.000');
    expect(formatRupiah(-5000000)).toBe('-Rp5.000.000');
    expect(formatCompactRupiah(228000000)).toBe('Rp228 jt');
    expect(formatCompactRupiah(1250000000)).toBe('Rp1,25 M');
  });

  it('formats and parses Indonesian thousand-separated currency inputs', () => {
    expect(formatDigitsId(225000000)).toBe('225.000.000');
    expect(formatDigitsId('225.000.000')).toBe('225.000.000');
    expect(formatDigitsId(0)).toBe('0');
    expect(formatDigitsId('')).toBe('');
    expect(formatDigitsId(null)).toBe('');

    expect(parseDigitsId('225.000.000')).toBe(225000000);
    expect(parseDigitsId('Rp 4.800.000')).toBe(4800000);
    expect(parseDigitsId('0')).toBe(0);
    expect(parseDigitsId('')).toBeNull();
    expect(parseDigitsId('abc')).toBeNull();
  });

  it('formats kilometers cleanly', () => {
    expect(formatKm(38400)).toBe('38.400 km');
  });

  it('calculates credit estimate accurately for normal values', () => {
    const res = calculateCreditEstimate(228000000, 25, 48);
    expect(res.dpPercent).toBe(25);
    expect(res.tenorMonths).toBe(48);
    expect(res.dpAmount).toBe(57000000);
    expect(res.loanPrincipal).toBe(171000000);
    expect(res.monthlyInstallment).toBeGreaterThan(4000000);
    expect(Number.isFinite(res.monthlyInstallment)).toBe(true);
  });

  it('clamps out-of-range DP, tenor, and non-positive prices safely', () => {
    const clamped = calculateCreditEstimate(200000000, 5, 120);
    expect(clamped.dpPercent).toBe(20);
    expect(clamped.tenorMonths).toBe(60);
    expect(clamped.dpAmount).toBe(40000000);

    const zeroRes = calculateCreditEstimate(-500, 30, 36);
    expect(zeroRes.dpAmount).toBe(0);
    expect(zeroRes.loanPrincipal).toBe(0);
    expect(zeroRes.monthlyInstallment).toBe(0);
    expect(Number.isNaN(zeroRes.monthlyInstallment)).toBe(false);
  });

  it('builds a dynamic WhatsApp message without hardcoded PIC name or static address', () => {
    const result = buildWhatsAppMessage(
      {
        brand: 'Toyota',
        model: 'Rush',
        variant: '1.5 G AT',
        year: 2021,
        priceCash: 228000000,
        plateCode: 'BA 1234 XY',
      },
      undefined,
      '628126718086',
      'Jl. Khatib Sulaiman No. 10, Padang',
    );
    expect(result.url).toContain('https://wa.me/628126718086?text=');
    expect(result.message).toContain('Toyota Rush 1.5 G AT (2021)');
    expect(result.message).toContain('Rp228.000.000');
    expect(result.message).toContain('Jl. Khatib Sulaiman No. 10, Padang');
    expect(result.message).not.toContain('Putra');
    expect(result.message).not.toMatch(/^Halo/i);
  });

  it('builds a public vehicle URL for WhatsApp Open Graph card preview', () => {
    expect(buildVehiclePublicUrl('toyota-avanza-2022', 'https://mobilbagus.id/')).toBe(
      'https://mobilbagus.id/mobil/toyota-avanza-2022',
    );
    expect(buildVehiclePublicUrl('', 'https://mobilbagus.id')).toBe('');
  });

  it('builds a price-free similar-unit message when priceCash is null (SOLD)', () => {
    const result = buildWhatsAppMessage({
      brand: 'Honda',
      model: 'HR-V',
      variant: '1.5 SE CVT',
      year: 2020,
      priceCash: null,
      plateCode: 'BA',
    });
    expect(result.message).toContain('Honda HR-V 1.5 SE CVT (2020)');
    expect(result.message).not.toContain('Rp0');
    expect(result.message).toContain('serupa');
  });

  it('restricts HPP/margin visibility to owner and finance roles only', () => {
    expect(canViewFinancialCosts('owner')).toBe(true);
    expect(canViewFinancialCosts('finance')).toBe(true);
    expect(canViewFinancialCosts('sales')).toBe(false);
    expect(canViewFinancialCosts('qc')).toBe(false);
  });

  it('computes daysUntil accurately with explicit and dynamic today default reference', () => {
    expect(daysUntil('2026-12-20', '2026-12-10')).toBe(10);
    expect(daysUntil('2026-12-05', '2026-12-10')).toBe(-5);
    expect(daysUntil('invalid-date', '2026-12-10')).toBe(999);

    const todayIso = new Date().toISOString().slice(0, 10);
    expect(daysUntil(todayIso)).toBe(0);
  });

  it('computes honest QC score across all 5 mandatory categories instead of only filled items', () => {
    const singleCategory = computeHonestQcScore([
      { key: 'eksterior', score: 100 },
      { key: 'interior', score: 0 },
      { key: 'mesin', score: 0 },
      { key: 'kakiKaki', score: 0 },
      { key: 'dokumen', score: 0 },
    ]);

    expect(singleCategory.score).toBe(20);
    expect(singleCategory.checkedCount).toBe(1);
    expect(singleCategory.totalCategories).toBe(5);

    const allChecked = computeHonestQcScore([
      { key: 'eksterior', score: 92 },
      { key: 'interior', score: 96 },
      { key: 'mesin', score: 94 },
      { key: 'kakiKaki', score: 90 },
      { key: 'dokumen', score: 98 },
    ]);

    expect(allChecked.score).toBe(94);
    expect(allChecked.checkedCount).toBe(5);

    const empty = computeHonestQcScore([]);
    expect(empty.score).toBe(0);
    expect(empty.checkedCount).toBe(0);
  });

  it('normalizes and validates complete Indonesian license plates', () => {
    expect(normalizePlateInput(' ba1234xy ')).toBe('BA 1234 XY');
    expect(INDONESIAN_PLATE_REGEX.test(normalizePlateInput('ba 1234 xy'))).toBe(true);
    expect(INDONESIAN_PLATE_REGEX.test(normalizePlateInput('BA'))).toBe(false);
    expect(INDONESIAN_PLATE_REGEX.test(normalizePlateInput('BA 1234'))).toBe(false);
  });

  it('builds admin wa.me URL and falls back to location.assign when popup is blocked', () => {
    const url = buildAdminWhatsAppUrl('+62 812-6718-086', 'Halo Admin\nSaya minat Avanza');
    expect(url).toBe('https://wa.me/628126718086?text=Halo%20Admin%0ASaya%20minat%20Avanza');
    expect(buildAdminWhatsAppUrl('', 'Halo')).toBe('');

    const assign = vi.fn();
    const openAllowed = vi.fn().mockReturnValue({} as Window);
    expect(openWhatsAppRedirect(url, { open: openAllowed, location: { assign } as unknown as Location })).toBe(true);
    expect(openAllowed).toHaveBeenCalledWith(url, '_blank', 'noopener,noreferrer');
    expect(assign).not.toHaveBeenCalled();

    const openBlocked = vi.fn().mockReturnValue(null);
    expect(openWhatsAppRedirect(url, { open: openBlocked, location: { assign } as unknown as Location })).toBe(true);
    expect(assign).toHaveBeenCalledWith(url);
  });
});
