import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { PublicVehicle, UserRole } from '../types/showroom';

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

export function buildWhatsAppMessage(
  vehicle: Pick<PublicVehicle, 'brand' | 'model' | 'variant' | 'year' | 'plateCode'> & {
    priceCash?: number | null;
  },
  customNote?: string,
  waNumber = '628126718086',
): { url: string; message: string } {
  const unitLabel = `${vehicle.brand} ${vehicle.model} ${vehicle.variant} (${vehicle.year}) Plat ${vehicle.plateCode}`;
  const baseLine =
    vehicle.priceCash != null
      ? `Halo Bang Putra MOBILBAGUS Padang, saya tertarik dengan unit ${unitLabel} harga ${formatRupiah(vehicle.priceCash)}.`
      : `Halo Bang Putra MOBILBAGUS Padang, saya tertarik mencari unit serupa ${unitLabel}.`;
  const message = customNote?.trim()
    ? `${baseLine}\n\nCatatan: ${customNote.trim()}`
    : vehicle.priceCash != null
      ? `${baseLine} Apakah unit masih tersedia untuk cek langsung di Jl. Belanti Raya No. 5?`
      : `${baseLine} Apakah ada unit sejenis yang tersedia di showroom?`;
  return {
    message,
    url: `https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`,
  };
}

export function canViewFinancialCosts(role: UserRole): boolean {
  return role === 'owner' || role === 'finance';
}

export function slugifyVehicle(brand: string, model: string, year: number, idSuffix: string): string {
  return `${brand}-${model}-${year}-${idSuffix}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}
