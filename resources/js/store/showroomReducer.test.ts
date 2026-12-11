import { describe, expect, it } from 'vitest';
import { SEED_STATE } from '../data/seedData';
import { loadInitialState, showroomReducer } from './showroomReducer';

describe('MOBILBAGUS showroomReducer & seed data', () => {
  it('seeds 18 curated vehicles with exact status counts and spec prices', () => {
    expect(SEED_STATE.vehicles).toHaveLength(18);
    expect(SEED_STATE.vehicles.filter((v) => v.status === 'READY')).toHaveLength(10);
    expect(SEED_STATE.vehicles.filter((v) => v.status === 'COMING_SOON')).toHaveLength(2);
    expect(SEED_STATE.vehicles.filter((v) => v.status === 'BOOKED')).toHaveLength(1);
    expect(SEED_STATE.vehicles.filter((v) => v.status === 'SOLD')).toHaveLength(5);

    const rush = SEED_STATE.vehicles.find((v) => v.model === 'Rush');
    const hrv2015 = SEED_STATE.vehicles.find((v) => v.model === 'HR-V' && v.year === 2015);
    const pajero = SEED_STATE.vehicles.find((v) => v.model === 'Pajero Sport');

    expect(rush?.priceCash).toBe(228_000_000);
    expect(hrv2015?.priceCash).toBe(188_000_000);
    expect(pajero?.priceCash).toBe(418_000_000);
  });

  it('Flow 1: CREATE_TEST_DRIVE adds booking, creates lead, and adds unread notification', () => {
    const hrv = SEED_STATE.vehicles.find((v) => v.model === 'HR-V' && v.year === 2015)!;
    const prevUnread = SEED_STATE.notifications.filter((n) => !n.read).length;

    const next = showroomReducer(SEED_STATE, {
      type: 'CREATE_TEST_DRIVE',
      payload: {
        customerName: 'Randi Pratama',
        phone: '081374001122',
        vehicleId: hrv.id,
        vehicleLabel: `${hrv.brand} ${hrv.model} ${hrv.variant} (${hrv.year})`,
        visitDate: '2026-11-28',
        visitTime: '14:00 WIB',
        notes: 'Cek kaki-kaki dan test drive sekitar Belanti',
      },
    });

    expect(next.testDrives).toHaveLength(SEED_STATE.testDrives.length + 1);
    expect(next.testDrives[0].customerName).toBe('Randi Pratama');
    expect(next.leads).toHaveLength(SEED_STATE.leads.length + 1);
    expect(next.leads[0].stage).toBe('visit_scheduled');
    expect(next.notifications.filter((n) => !n.read).length).toBe(prevUnread + 1);
  });

  it('Flow 2: CREATE_LEAD adds a new lead in stage new and creates notification', () => {
    const rush = SEED_STATE.vehicles.find((v) => v.model === 'Rush')!;
    const next = showroomReducer(SEED_STATE, {
      type: 'CREATE_LEAD',
      payload: {
        customerName: 'Fajar Hidayat',
        phone: '082170001234',
        vehicleId: rush.id,
        vehicleLabel: 'Toyota Rush 1.5 G AT (2021)',
        source: 'Website WA',
        notes: 'Tanya harga net cash & kondisi pajak',
      },
    });

    expect(next.leads).toHaveLength(SEED_STATE.leads.length + 1);
    expect(next.leads[0].stage).toBe('new');
    expect(next.leads[0].source).toBe('Website WA');
    expect(next.notifications[0].category).toBe('lead');
  });

  it('Flow 3: CREATE_TRADE_IN and CONVERT_TRADE_IN_TO_VEHICLE creates a COMING_SOON vehicle', () => {
    const withTradeIn = showroomReducer(SEED_STATE, {
      type: 'CREATE_TRADE_IN',
      payload: {
        serviceType: 'Tukar Tambah',
        targetVehicleId: SEED_STATE.vehicles[0].id,
        targetVehicleLabel: 'Toyota Rush 1.5 G AT (2021)',
        customerName: 'Hendra Wijaya',
        phone: '081266778899',
        brand: 'Suzuki',
        model: 'Ertiga',
        year: 2019,
        transmission: 'Matic',
        fuelType: 'Bensin',
        bodyType: 'MPV',
        mileageKm: 52000,
        plateCode: 'BA',
        color: 'Abu-abu Metalik',
        expectedPrice: 175_000_000,
        conditionSummary: 'Tangan pertama, servis rutin, pajak hidup',
      },
    });

    const createdTradeIn = withTradeIn.tradeIns[0];
    expect(createdTradeIn.status).toBe('new');

    const converted = showroomReducer(withTradeIn, {
      type: 'CONVERT_TRADE_IN_TO_VEHICLE',
      payload: {
        tradeInId: createdTradeIn.id,
        purchaseCost: 162_000_000,
        targetSellingPrice: 182_000_000,
      },
    });

    expect(converted.tradeIns.find((t) => t.id === createdTradeIn.id)?.status).toBe('converted');
    expect(converted.vehicles).toHaveLength(SEED_STATE.vehicles.length + 1);
    expect(converted.vehicles[0].status).toBe('COMING_SOON');
    expect(converted.vehicles[0].brand).toBe('Suzuki');
    expect(converted.vehicles[0].priceCash).toBe(182_000_000);
  });

  it('Flow 4: COMPLETE_INSPECTION_AND_PUBLISH promotes COMING_SOON to READY', () => {
    const comingSoon = SEED_STATE.vehicles.find((v) => v.status === 'COMING_SOON')!;
    const next = showroomReducer(SEED_STATE, {
      type: 'COMPLETE_INSPECTION_AND_PUBLISH',
      payload: {
        vehicleId: comingSoon.id,
        inspectionScore: 97,
        inspectionChecklist: comingSoon.inspectionChecklist,
        reconditioningCost: 4_500_000,
        publishReady: true,
      },
    });

    const updated = next.vehicles.find((v) => v.id === comingSoon.id)!;
    expect(updated.status).toBe('READY');
    expect(updated.inspectionScore).toBe(97);
    expect(updated.reconditioningCost).toBe(4_500_000);
  });

  it('Flow 5: MARK_VEHICLE_SOLD validates buyerName, records SaleTransaction, and handles negative margin', () => {
    const xpander = SEED_STATE.vehicles.find((v) => v.model === 'Xpander' && v.variant.includes('Ultimate'))!;

    // Reject blank buyer name
    const rejected = showroomReducer(SEED_STATE, {
      type: 'MARK_VEHICLE_SOLD',
      payload: {
        vehicleId: xpander.id,
        buyerName: '   ',
        dealPrice: 222_000_000,
        paymentMethod: 'Cash',
      },
    });
    expect(rejected.vehicles.find((v) => v.id === xpander.id)?.status).toBe('READY');
    expect(rejected.transactions).toHaveLength(SEED_STATE.transactions.length);

    // Allow negative margin calculation accurately
    const lowDealPrice = xpander.purchaseCost - 2_000_000;
    const sold = showroomReducer(SEED_STATE, {
      type: 'MARK_VEHICLE_SOLD',
      payload: {
        vehicleId: xpander.id,
        buyerName: 'Bapak Zulfikar',
        dealPrice: lowDealPrice,
        paymentMethod: 'Kredit',
        leasingPartner: 'BCA Finance',
      },
    });

    const soldUnit = sold.vehicles.find((v) => v.id === xpander.id)!;
    expect(soldUnit.status).toBe('SOLD');
    expect(soldUnit.buyerName).toBe('Bapak Zulfikar');
    expect(sold.transactions).toHaveLength(SEED_STATE.transactions.length + 1);
    expect(sold.transactions[0].netMargin).toBe(
      lowDealPrice - xpander.purchaseCost - xpander.reconditioningCost,
    );
    expect(sold.transactions[0].netMargin).toBeLessThan(0);
  });

  it('enforces max 3 vehicles in compareIds without mutating when full', () => {
    let state = { ...SEED_STATE, compareIds: [] as string[] };
    state = showroomReducer(state, { type: 'TOGGLE_COMPARE', payload: { vehicleId: SEED_STATE.vehicles[0].id } });
    state = showroomReducer(state, { type: 'TOGGLE_COMPARE', payload: { vehicleId: SEED_STATE.vehicles[1].id } });
    state = showroomReducer(state, { type: 'TOGGLE_COMPARE', payload: { vehicleId: SEED_STATE.vehicles[2].id } });
    state = showroomReducer(state, { type: 'TOGGLE_COMPARE', payload: { vehicleId: SEED_STATE.vehicles[3].id } });

    expect(state.compareIds).toHaveLength(3);
    expect(state.compareIds).not.toContain(SEED_STATE.vehicles[3].id);
  });

  it('recovers cleanly to SEED_STATE when localStorage contains corrupted, partial, or schema-drifted JSON', () => {
    const brokenStorage = { getItem: () => '{invalid-json' };
    const partialStorage = { getItem: () => JSON.stringify({ vehicles: 'not-an-array' }) };
    const driftedVehicleStorage = {
      getItem: () =>
        JSON.stringify({
          ...SEED_STATE,
          vehicles: [{ id: 'x', brand: 'Toyota' }], // missing photos/inspectionChecklist/highlights
        }),
    };
    const invalidRoleStorage = {
      getItem: () =>
        JSON.stringify({
          ...SEED_STATE,
          activeRole: 'superadmin',
        }),
    };

    expect(loadInitialState(brokenStorage).vehicles).toHaveLength(18);
    expect(loadInitialState(partialStorage).vehicles).toHaveLength(18);
    expect(loadInitialState(driftedVehicleStorage).vehicles).toHaveLength(18);
    expect(loadInitialState(invalidRoleStorage).activeRole).toBe('owner');
  });

  it('prunes stale compareIds in loadInitialState and TOGGLE_COMPARE so a valid 3rd unit can be added', () => {
    const withStale = {
      ...SEED_STATE,
      compareIds: ['non-existent-id', SEED_STATE.vehicles[0].id, SEED_STATE.vehicles[1].id],
    };
    const next = showroomReducer(withStale, {
      type: 'TOGGLE_COMPARE',
      payload: { vehicleId: SEED_STATE.vehicles[2].id },
    });
    expect(next.compareIds).toHaveLength(3);
    expect(next.compareIds).toContain(SEED_STATE.vehicles[2].id);
    expect(next.compareIds).not.toContain('non-existent-id');
  });

  it('prevents double-selling a SOLD unit and prevents UPDATE_VEHICLE from un-selling a SOLD unit', () => {
    const soldUnit = SEED_STATE.vehicles.find((v) => v.status === 'SOLD')!;
    const doubleSell = showroomReducer(SEED_STATE, {
      type: 'MARK_VEHICLE_SOLD',
      payload: {
        vehicleId: soldUnit.id,
        buyerName: 'Duplicate Buyer',
        dealPrice: 200_000_000,
        paymentMethod: 'Cash',
      },
    });
    expect(doubleSell.transactions).toHaveLength(SEED_STATE.transactions.length);

    const attemptedRevert = showroomReducer(SEED_STATE, {
      type: 'UPDATE_VEHICLE',
      payload: { ...soldUnit, status: 'READY' },
    });
    expect(attemptedRevert.vehicles.find((v) => v.id === soldUnit.id)?.status).toBe('SOLD');
  });

  it('sanitizes NaN or negative numeric fields when adding or updating a vehicle', () => {
    const base = SEED_STATE.vehicles[0];
    const next = showroomReducer(SEED_STATE, {
      type: 'UPDATE_VEHICLE',
      payload: {
        ...base,
        priceCash: -100,
        purchaseCost: Number.NaN,
        reconditioningCost: Number.NaN,
        mileageKm: -50,
      },
    });
    const updated = next.vehicles.find((v) => v.id === base.id)!;
    expect(updated.priceCash).toBe(base.priceCash);
    expect(Number.isFinite(updated.purchaseCost)).toBe(true);
    expect(Number.isFinite(updated.reconditioningCost)).toBe(true);
    expect(updated.mileageKm).toBe(0);
  });

  it('supports adding a READY unit with optional QC score 0 and manual credit fields', () => {
    const base = SEED_STATE.vehicles[0];
    const next = showroomReducer(SEED_STATE, {
      type: 'ADD_VEHICLE',
      payload: {
        ...base,
        id: 'veh-manual-1',
        slug: 'toyota-innova-2022-manual',
        code: 'MB-2026-99',
        status: 'READY',
        inspectionScore: 0,
        inspectionChecklist: base.inspectionChecklist.map((c) => ({ ...c, score: 0, notes: '' })),
        creditMinDp: 45_000_000,
        creditInstallment: 5_200_000,
        creditTenor: 48,
        creditInsurance: 'Kombinasi',
      },
    });
    const added = next.vehicles.find((v) => v.id === 'veh-manual-1')!;
    expect(added.status).toBe('READY');
    expect(added.inspectionScore).toBe(0);
    expect(added.creditMinDp).toBe(45_000_000);
    expect(added.creditInstallment).toBe(5_200_000);
    expect(added.creditTenor).toBe(48);
    expect(added.creditInsurance).toBe('Kombinasi');
    expect(added.clickCount).toBe(0);
  });
});
