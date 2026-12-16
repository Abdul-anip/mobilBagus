import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { InspectionCategory, PublicVehicle, UserRole } from '../types/showroom';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatRupiah(amount: number): string {
  if (!Number.isFinite(amount)) return 'Rp0';
  const rounded = Math.round(amount);
  const absFormatted = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return rounded < 0 ? `-Rp${absFormatted}` : `Rp${absFormatted}`;
}

const idNumberFormatter = new Intl.NumberFormat('id-ID');

export function formatDigitsId(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  const digits =
    typeof value === 'number'
      ? Number.isFinite(value)
        ? String(Math.max(0, Math.round(value)))
        : ''
      : value.replace(/\D/g, '');
  if (!digits) return '';
  const num = Number(digits);
  return Number.isSafeInteger(num) ? idNumberFormatter.format(num) : digits;
}

export function parseDigitsId(raw: string): number | null {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return null;
  const num = Number(digits);
  return Number.isSafeInteger(num) ? num : null;
}

export function formatCompactRupiah(amount: number): string {
  if (!Number.isFinite(amount)) return 'Rp0';
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  if (abs >= 1_000_000_000) {
    const val = (abs / 1_000_000_000).toFixed(2).replace(/\.?0+$/, '').replace('.', ',');
    return `${sign}Rp${val} M`;
  }
  if (abs >= 1_000_000) {
    const val = (abs / 1_000_000).toFixed(1).replace(/\.0$/, '').replace('.', ',');
    return `${sign}Rp${val} jt`;
  }
  return formatRupiah(amount);
}

export function formatKm(km: number): string {
  if (!Number.isFinite(km) || km < 0) return '0 km';
  return `${Math.round(km)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.')} km`;
}

export function formatDateShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(date);
}

export function daysUntil(
  isoDate: string,
  referenceIso = new Date().toISOString().slice(0, 10),
): number {
  const target = new Date(isoDate).getTime();
  const ref = new Date(referenceIso).getTime();
  if (Number.isNaN(target) || Number.isNaN(ref)) return 999;
  return Math.ceil((target - ref) / (1000 * 60 * 60 * 24));
}

export interface CreditEstimate {
  dpPercent: number;
  tenorMonths: number;
  dpAmount: number;
  loanPrincipal: number;
  monthlyInstallment: number;
  totalPayment: number;
}

export function calculateCreditEstimate(
  priceCash: number,
  dpPercent: number,
  tenorMonths: number,
  annualRate = 0.075,
): CreditEstimate {
  const clampedDp = Math.min(50, Math.max(20, Number.isFinite(dpPercent) ? dpPercent : 25));
  const clampedTenor = Math.min(60, Math.max(12, Number.isFinite(tenorMonths) ? Math.round(tenorMonths) : 48));

  if (!Number.isFinite(priceCash) || priceCash <= 0) {
    return {
      dpPercent: clampedDp,
      tenorMonths: clampedTenor,
      dpAmount: 0,
      loanPrincipal: 0,
      monthlyInstallment: 0,
      totalPayment: 0,
    };
  }

  const dpAmount = Math.round((priceCash * clampedDp) / 100);
  const loanPrincipal = Math.max(0, priceCash - dpAmount);
  const years = clampedTenor / 12;
  const totalInterest = loanPrincipal * annualRate * years;
  const monthlyInstallment = Math.round((loanPrincipal + totalInterest) / clampedTenor);
  const totalPayment = dpAmount + monthlyInstallment * clampedTenor;

  return {
    dpPercent: clampedDp,
    tenorMonths: clampedTenor,
    dpAmount,
    loanPrincipal,
    monthlyInstallment,
    totalPayment,
  };
}

export function buildVehiclePublicUrl(
  slug: string,
  origin = typeof window !== 'undefined' ? window.location.origin : '',
): string {
  const cleanSlug = slug.trim();
  const cleanOrigin = origin.trim().replace(/\/+$/, '');
  if (!cleanSlug || !cleanOrigin) return '';
  return `${cleanOrigin}/mobil/${encodeURIComponent(cleanSlug)}`;
}

export function buildWhatsAppMessage(
  vehicle: Pick<PublicVehicle, 'brand' | 'model' | 'variant' | 'year' | 'plateCode'> & {
    priceCash?: number | null;
  },
  customNote?: string,
  waNumber = '',
  address?: string,
): { url: string; message: string } {
  const unitLabel = `${vehicle.brand} ${vehicle.model} ${vehicle.variant} (${vehicle.year}) Plat ${vehicle.plateCode}`;
  const locationLabel = address?.trim() || 'showroom';
  const baseLine =
    vehicle.priceCash != null
      ? `Saya tertarik dengan unit ${unitLabel} harga ${formatRupiah(vehicle.priceCash)}.`
      : `Saya tertarik mencari unit serupa ${unitLabel}.`;
  const message = customNote?.trim()
    ? `${baseLine}\n\nCatatan: ${customNote.trim()}`
    : vehicle.priceCash != null
      ? `${baseLine} Apakah unit masih tersedia untuk cek langsung di ${locationLabel}?`
      : `${baseLine} Apakah ada unit sejenis yang tersedia di showroom?`;
  return {
    message,
    url: waNumber ? buildAdminWhatsAppUrl(waNumber, message) : '',
  };
}

export function buildAdminWhatsAppUrl(waNumber: string, message: string): string {
  const digits = waNumber.replace(/\D/g, '');
  const trimmed = message.trim();
  if (!digits) return '';
  return `https://wa.me/${digits}?text=${encodeURIComponent(trimmed)}`;
}

export function openWhatsAppRedirect(
  url: string,
  win: Pick<Window, 'open' | 'location'> | undefined = typeof window !== 'undefined' ? window : undefined,
): boolean {
  if (!url || !win) return false;
  const popup = win.open(url, '_blank', 'noopener,noreferrer');
  if (!popup) {
    win.location.assign(url);
  }
  return true;
}

export function canViewFinancialCosts(role: UserRole, enabled = true): boolean {
  return enabled && (role === 'owner' || role === 'finance');
}

export function slugifyVehicle(brand: string, model: string, year: number, idSuffix: string): string {
  return `${brand}-${model}-${year}-${idSuffix}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export const QC_CATEGORIES: Array<{ key: InspectionCategory['key']; label: string }> = [
  { key: 'eksterior', label: 'Eksterior & Rangka' },
  { key: 'interior', label: 'Interior & AC' },
  { key: 'mesin', label: 'Mesin & Transmisi' },
  { key: 'kakiKaki', label: 'Kaki-kaki & Pengereman' },
  { key: 'dokumen', label: 'Dokumen BPKB & STNK' },
];

export const INDONESIAN_PLATE_REGEX = /^[A-Z]{1,2}\s?\d{1,4}\s?[A-Z]{1,3}$/;

export function normalizePlateInput(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, ' ');
  const compact = cleaned.replace(/\s+/g, '');
  const match = /^([A-Z]{1,2})(\d{1,4})([A-Z]{1,3})$/.exec(compact);
  return match ? `${match[1]} ${match[2]} ${match[3]}` : cleaned;
}

export function computeHonestQcScore(checklist: Pick<InspectionCategory, 'key' | 'score'>[]): {
  score: number;
  checkedCount: number;
  totalCategories: number;
} {
  const totalCategories = QC_CATEGORIES.length;
  const byKey = new Map(checklist.map((item) => [item.key, item.score]));
  let sum = 0;
  let checkedCount = 0;

  for (const category of QC_CATEGORIES) {
    const rawScore = Number(byKey.get(category.key) ?? 0);
    const clamped = Number.isFinite(rawScore) ? Math.max(0, Math.min(100, Math.round(rawScore))) : 0;
    if (clamped > 0) {
      checkedCount += 1;
    }
    sum += clamped;
  }

  return {
    score: checkedCount > 0 ? Math.round(sum / totalCategories) : 0,
    checkedCount,
    totalCategories,
  };
}
