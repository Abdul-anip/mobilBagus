import { SEED_STATE, createChecklist } from '../data/seedData';
import { formatRupiah, slugifyVehicle } from '../lib/format';
import type { NotificationItem, ShowroomAction, ShowroomState, Vehicle } from '../types/showroom';

export const STORAGE_KEY = 'mobilbagus_prototype_v2';

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function prependNotification(
  notifications: NotificationItem[],
  item: Omit<NotificationItem, 'id' | 'createdAt' | 'read'>,
): NotificationItem[] {
  return [
    {
      ...item,
      id: makeId('notif'),
      createdAt: nowIso(),
      read: false,
    },
    ...notifications,
  ];
}

const VALID_ROLES = new Set(['owner', 'sales', 'qc', 'finance']);

function sanitizePositive(val: number, fallback: number): number {
  return Number.isFinite(val) && val > 0 ? Math.round(val) : fallback;
}

function sanitizeNonNegative(val: number, fallback = 0): number {
  return Number.isFinite(val) && val >= 0 ? Math.round(val) : fallback;
}

function sanitizeOptionalPositive(val: number | undefined): number | undefined {
  return val !== undefined && Number.isFinite(val) && val > 0 ? Math.round(val) : undefined;
}

function isValidVehicleShape(v: unknown): v is Vehicle {
  if (!v || typeof v !== 'object') return false;
  const candidate = v as Partial<Vehicle>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.brand === 'string' &&
    typeof candidate.model === 'string' &&
    typeof candidate.priceCash === 'number' &&
    Array.isArray(candidate.photos) &&
    Array.isArray(candidate.inspectionChecklist) &&
    Array.isArray(candidate.highlights)
  );
}

function pruneCompareIds(ids: unknown, vehicles: Vehicle[]): string[] {
  if (!Array.isArray(ids)) return [];
  const validIds = new Set(vehicles.map((v) => v.id));
  const seen = new Set<string>();
  const result: string[] = [];
  for (const id of ids) {
    if (typeof id === 'string' && validIds.has(id) && !seen.has(id)) {
      seen.add(id);
      result.push(id);
      if (result.length >= 3) break;
    }
  }
  return result;
}

export function loadInitialState(storage?: Pick<Storage, 'getItem'>): ShowroomState {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    const raw = store?.getItem(STORAGE_KEY);
    if (!raw) return SEED_STATE;
    const parsed = JSON.parse(raw) as Partial<ShowroomState>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !Array.isArray(parsed.vehicles) ||
      !parsed.vehicles.every(isValidVehicleShape) ||
      !Array.isArray(parsed.leads) ||
      !Array.isArray(parsed.testDrives) ||
      !Array.isArray(parsed.tradeIns) ||
      !Array.isArray(parsed.transactions) ||
      !Array.isArray(parsed.notifications) ||
      !parsed.settings ||
      typeof parsed.settings !== 'object' ||
      Array.isArray(parsed.settings)
    ) {
      return SEED_STATE;
    }
    const validRole =
      typeof parsed.activeRole === 'string' && VALID_ROLES.has(parsed.activeRole)
        ? parsed.activeRole
        : SEED_STATE.activeRole;

    return {
      ...SEED_STATE,
      ...parsed,
      activeRole: validRole,
      wishlistIds: Array.isArray(parsed.wishlistIds)
        ? parsed.wishlistIds.filter((id): id is string => typeof id === 'string')
        : SEED_STATE.wishlistIds,
      compareIds: pruneCompareIds(parsed.compareIds, parsed.vehicles),
      settings: { ...SEED_STATE.settings, ...parsed.settings },
    };
  } catch {
    return SEED_STATE;
  }
}

export function showroomReducer(state: ShowroomState, action: ShowroomAction): ShowroomState {
  switch (action.type) {
    case 'ADD_VEHICLE': {
      const raw = action.payload;
      const vehicle: Vehicle = {
        ...raw,
        priceCash: sanitizePositive(raw.priceCash, 100_000_000),
        purchaseCost: sanitizeNonNegative(raw.purchaseCost, 0),
        reconditioningCost: sanitizeNonNegative(raw.reconditioningCost, 0),
        mileageKm: sanitizeNonNegative(raw.mileageKm, 0),
        inspectionScore: Math.min(100, sanitizeNonNegative(raw.inspectionScore, 0)),
        creditMinDp: sanitizeOptionalPositive(raw.creditMinDp),
        creditInstallment: sanitizeOptionalPositive(raw.creditInstallment),
        creditTenor: sanitizeOptionalPositive(raw.creditTenor),
        clickCount: sanitizeNonNegative(raw.clickCount ?? 0, 0),
      };
      return {
        ...state,
        vehicles: [vehicle, ...state.vehicles],
        notifications: prependNotification(state.notifications, {
          category: 'stock',
          title: 'Unit Baru Ditambahkan',
          message: `${vehicle.brand} ${vehicle.model} ${vehicle.variant} (${vehicle.year}) ditambahkan dengan status ${vehicle.status}.`,
          targetRoute: '/admin',
        }),
      };
    }

    case 'UPDATE_VEHICLE': {
      const incoming = action.payload;
      return {
        ...state,
        vehicles: state.vehicles.map((v) => {
          if (v.id !== incoming.id) return v;
          return {
            ...incoming,
            status: v.status === 'SOLD' ? 'SOLD' : incoming.status,
            priceCash: sanitizePositive(incoming.priceCash, v.priceCash),
            purchaseCost: sanitizeNonNegative(incoming.purchaseCost, v.purchaseCost),
            reconditioningCost: sanitizeNonNegative(incoming.reconditioningCost, v.reconditioningCost),
            mileageKm: sanitizeNonNegative(incoming.mileageKm, 0),
            inspectionScore: Math.min(100, sanitizeNonNegative(incoming.inspectionScore, 0)),
            creditMinDp: sanitizeOptionalPositive(incoming.creditMinDp),
            creditInstallment: sanitizeOptionalPositive(incoming.creditInstallment),
            creditTenor: sanitizeOptionalPositive(incoming.creditTenor),
            clickCount: sanitizeNonNegative(incoming.clickCount ?? v.clickCount ?? 0, 0),
          };
        }),
      };
    }

    case 'CHANGE_VEHICLE_STATUS': {
      const { vehicleId, status } = action.payload;
      const target = state.vehicles.find((v) => v.id === vehicleId);
      if (!target || target.status === 'SOLD') return state;
      return {
        ...state,
        vehicles: state.vehicles.map((v) => (v.id === vehicleId ? { ...v, status } : v)),
        notifications: prependNotification(state.notifications, {
          category: 'stock',
          title: 'Status Unit Diperbarui',
          message: `${target.brand} ${target.model} (${target.year}) diubah menjadi ${status.replace('_', ' ')}.`,
          targetRoute: '/admin/inventory',
        }),
      };
    }

    case 'MARK_VEHICLE_SOLD': {
      const { vehicleId, buyerName, buyerPhone, dealPrice, paymentMethod, leasingPartner, buyerQuote } =
        action.payload;
      const trimmedBuyer = buyerName.trim();
      if (!trimmedBuyer || !Number.isFinite(dealPrice) || dealPrice <= 0) {
        return state;
      }
      const target = state.vehicles.find((v) => v.id === vehicleId);
      if (!target || target.status === 'SOLD') return state;

      const soldTimestamp = nowIso();
      const netMargin = dealPrice - target.purchaseCost - target.reconditioningCost;

      const updatedVehicle: Vehicle = {
        ...target,
        status: 'SOLD',
        priceCash: dealPrice,
        soldAt: soldTimestamp,
        buyerName: trimmedBuyer,
        buyerQuote:
          buyerQuote?.trim() ||
          `Terima kasih ${trimmedBuyer} atas kepercayaannya kepada MOBILBAGUS Padang.`,
        soldPaymentMethod: paymentMethod,
        leasingPartner: paymentMethod === 'Kredit' ? leasingPartner : undefined,
      };

      const transaction = {
        id: makeId('trx'),
        vehicleId: target.id,
        vehicleLabel: `${target.brand} ${target.model} ${target.variant} (${target.year})`,
        brand: target.brand,
        buyerName: trimmedBuyer,
        buyerPhone: buyerPhone?.trim(),
        dealPrice,
        purchaseCost: target.purchaseCost,
        reconditioningCost: target.reconditioningCost,
        netMargin,
        paymentMethod,
        leasingPartner: paymentMethod === 'Kredit' ? leasingPartner : undefined,
        soldAt: soldTimestamp,
        daysToSell: Math.max(1, target.daysInShowroom),
        buyerQuote: updatedVehicle.buyerQuote,
      };

      return {
        ...state,
        vehicles: state.vehicles.map((v) => (v.id === vehicleId ? updatedVehicle : v)),
        transactions: [transaction, ...state.transactions],
        compareIds: state.compareIds.filter((id) => id !== vehicleId),
        notifications: prependNotification(state.notifications, {
          category: 'sale',
          title: 'Unit Terjual (SOLD)!',
          message: `${transaction.vehicleLabel} terjual ke ${trimmedBuyer} (${formatRupiah(dealPrice)} · ${paymentMethod}).`,
          targetRoute: '/admin/finance',
        }),
      };
    }

    case 'COMPLETE_INSPECTION_AND_PUBLISH': {
      const { vehicleId, inspectionScore, inspectionChecklist, reconditioningCost, publishReady } = action.payload;
      const target = state.vehicles.find((v) => v.id === vehicleId);
      if (!target || target.status === 'SOLD') return state;

      const nextStatus = publishReady ? 'READY' : target.status;
      return {
        ...state,
        vehicles: state.vehicles.map((v) =>
          v.id === vehicleId
            ? {
                ...v,
                inspectionScore,
                inspectionChecklist,
                reconditioningCost: Math.max(0, reconditioningCost),
                status: nextStatus,
              }
            : v,
        ),
        notifications: prependNotification(state.notifications, {
          category: 'stock',
          title: publishReady ? 'Inspeksi Lulus & Publish READY' : 'Laporan Inspeksi Diperbarui',
          message: `${target.brand} ${target.model} (${target.year}) — skor QC ${inspectionScore}/100${publishReady ? ', kini tayang di katalog READY.' : '.'}`,
          targetRoute: '/admin/inspection',
        }),
      };
    }

    case 'CREATE_LEAD': {
      const timestamp = nowIso();
      const lead = {
        ...action.payload,
        id: makeId('lead'),
        stage: 'new' as const,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      return {
        ...state,
        leads: [lead, ...state.leads],
        notifications: prependNotification(state.notifications, {
          category: 'lead',
          title: `Lead Baru (${lead.source})`,
          message: `${lead.customerName} tertarik pada ${lead.vehicleLabel}.`,
          targetRoute: '/admin/leads',
        }),
      };
    }

    case 'UPDATE_LEAD_STAGE': {
      const { leadId, stage, notes } = action.payload;
      return {
        ...state,
        leads: state.leads.map((lead) =>
          lead.id === leadId
            ? {
                ...lead,
                stage,
                notes: notes !== undefined ? notes : lead.notes,
                updatedAt: nowIso(),
              }
            : lead,
        ),
      };
    }

    case 'CREATE_TEST_DRIVE': {
      const timestamp = nowIso();
      const booking = {
        ...action.payload,
        id: makeId('td'),
        status: 'pending' as const,
        createdAt: timestamp,
      };
      const linkedLead = {
        id: makeId('lead'),
        customerName: booking.customerName,
        phone: booking.phone,
        vehicleId: booking.vehicleId,
        vehicleLabel: booking.vehicleLabel,
        source: 'Test Drive' as const,
        stage: 'visit_scheduled' as const,
        notes: `Jadwal cek unit ${booking.visitDate} pukul ${booking.visitTime}.${booking.notes ? ` ${booking.notes}` : ''}`,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      return {
        ...state,
        testDrives: [booking, ...state.testDrives],
        leads: [linkedLead, ...state.leads],
        notifications: prependNotification(state.notifications, {
          category: 'test_drive',
          title: 'Booking Test Drive Baru',
          message: `${booking.customerName} menjadwalkan cek ${booking.vehicleLabel} pada ${booking.visitDate} (${booking.visitTime}).`,
          targetRoute: '/admin/test-drives',
        }),
      };
    }

    case 'UPDATE_TEST_DRIVE_STATUS': {
      return {
        ...state,
        testDrives: state.testDrives.map((b) =>
          b.id === action.payload.bookingId ? { ...b, status: action.payload.status } : b,
        ),
      };
    }

    case 'CREATE_TRADE_IN': {
      const raw = action.payload;
      const submission = {
        ...raw,
        mileageKm: sanitizeNonNegative(raw.mileageKm, 0),
        expectedPrice: sanitizePositive(raw.expectedPrice, 100_000_000),
        id: makeId('ti'),
        status: 'new' as const,
        createdAt: nowIso(),
      };
      return {
        ...state,
        tradeIns: [submission, ...state.tradeIns],
        notifications: prependNotification(state.notifications, {
          category: 'trade_in',
          title: `Pengajuan ${submission.serviceType} Baru`,
          message: `${submission.customerName} menawarkan ${submission.brand} ${submission.model} (${submission.year}) — ekspektasi ${formatRupiah(submission.expectedPrice)}.`,
          targetRoute: '/admin/trade-in',
        }),
      };
    }

    case 'UPDATE_TRADE_IN': {
      const { tradeInId, status, estimatedAppraisal } = action.payload;
      return {
        ...state,
        tradeIns: state.tradeIns.map((item) =>
          item.id === tradeInId
            ? {
                ...item,
                status,
                estimatedAppraisal:
                  estimatedAppraisal !== undefined ? estimatedAppraisal : item.estimatedAppraisal,
              }
            : item,
        ),
      };
    }

    case 'CONVERT_TRADE_IN_TO_VEHICLE': {
      const { tradeInId, purchaseCost, targetSellingPrice } = action.payload;
      const item = state.tradeIns.find((t) => t.id === tradeInId);
      if (!item || item.status === 'converted') return state;

      const newId = makeId('veh');
      const newVehicle: Vehicle = {
        id: newId,
        slug: slugifyVehicle(item.brand, item.model, item.year, newId.slice(-4)),
        code: `MB-2026-T${state.vehicles.length + 1}`,
        brand: item.brand,
        model: item.model,
        variant: item.transmission === 'Matic' ? 'AT' : 'MT',
        year: item.year,
        priceCash: Math.max(10_000_000, targetSellingPrice),
        purchaseCost: Math.max(5_000_000, purchaseCost),
        reconditioningCost: 2_500_000,
        transmission: item.transmission,
        fuelType: item.fuelType,
        mileageKm: item.mileageKm,
        color: item.color || 'Silver',
        bodyType: item.bodyType,
        plateCode: item.plateCode || 'BA',
        plateRegion: item.plateCode === 'BA' ? 'Padang' : 'Sumatera',
        taxExpiry: '2027-06-30',
        taxStatus: 'Hidup',
        status: 'COMING_SOON',
        daysInShowroom: 1,
        inspectionScore: 88,
        inspectionChecklist: createChecklist(
          [86, 88, 90, 86, 95],
          'Unit hasil akuisisi/trade-in pelanggan, sedang proses salon & inspeksi menyeluruh.',
        ),
        highlights: ['Unit Baru Masuk (Trade-In)', 'Sedang Proses Inspeksi 150 Titik', 'Dokumen Lengkap'],
        description: `${item.brand} ${item.model} (${item.year}) ${item.color} — ${item.conditionSummary}`,
        photos: ['/cars/IMG_8466.PNG', '/cars/IMG_8462.PNG'],
        createdAt: nowIso(),
      };

      return {
        ...state,
        vehicles: [newVehicle, ...state.vehicles],
        tradeIns: state.tradeIns.map((t) =>
          t.id === tradeInId ? { ...t, status: 'converted', estimatedAppraisal: purchaseCost } : t,
        ),
        notifications: prependNotification(state.notifications, {
          category: 'stock',
          title: 'Trade-In Dikonversi ke Stok COMING SOON',
          message: `${newVehicle.brand} ${newVehicle.model} (${newVehicle.year}) kini masuk inventaris & tampil di Web Pelanggan.`,
          targetRoute: '/admin/inspection',
        }),
      };
    }

    case 'TOGGLE_WISHLIST': {
      const exists = state.wishlistIds.includes(action.payload.vehicleId);
      return {
        ...state,
        wishlistIds: exists
          ? state.wishlistIds.filter((id) => id !== action.payload.vehicleId)
          : [...state.wishlistIds, action.payload.vehicleId],
      };
    }

    case 'TOGGLE_COMPARE': {
      const id = action.payload.vehicleId;
      const validCurrent = pruneCompareIds(state.compareIds, state.vehicles);
      if (validCurrent.includes(id)) {
        return { ...state, compareIds: validCurrent.filter((x) => x !== id) };
      }
      if (validCurrent.length >= 3 || !state.vehicles.some((v) => v.id === id)) {
        return { ...state, compareIds: validCurrent };
      }
      return { ...state, compareIds: [...validCurrent, id] };
    }

    case 'CLEAR_COMPARE':
      return { ...state, compareIds: [] };

    case 'MARK_NOTIFICATION_READ':
      return {
        ...state,
        notifications: state.notifications.map((n) =>
          n.id === action.payload.notificationId ? { ...n, read: true } : n,
        ),
      };

    case 'MARK_ALL_NOTIFICATIONS_READ':
      return {
        ...state,
        notifications: state.notifications.map((n) => ({ ...n, read: true })),
      };

    case 'SET_ROLE':
      return { ...state, activeRole: action.payload };

    case 'TOGGLE_ADMIN_DARK_MODE':
      return { ...state, adminDarkMode: !state.adminDarkMode };

    case 'UPDATE_SETTINGS':
      return { ...state, settings: { ...state.settings, ...action.payload } };

    case 'SYNC_STATE':
      return action.payload;

    case 'RESET_DEMO_DATA':
      return SEED_STATE;

    default:
      return state;
  }
}
