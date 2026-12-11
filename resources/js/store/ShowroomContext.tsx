import React, { createContext, useContext, useEffect, useMemo, useReducer } from 'react';
import { daysUntil } from '../lib/format';
import type { ShowroomAction, ShowroomState, Vehicle } from '../types/showroom';
import { STORAGE_KEY, loadInitialState, showroomReducer } from './showroomReducer';

interface ShowroomSelectors {
  readyVehicles: Vehicle[];
  comingSoonVehicles: Vehicle[];
  bookedVehicles: Vehicle[];
  soldVehicles: Vehicle[];
  activeVehicles: Vehicle[];
  agingVehicles: Vehicle[];
  expiringTaxVehicles: Vehicle[];
  totalStockValue: number;
  totalRevenue: number;
  totalPurchaseCost: number;
  totalReconditioningCost: number;
  totalNetMargin: number;
  activeLeadsCount: number;
  upcomingTestDrivesCount: number;
  pendingTradeInsCount: number;
  unreadNotificationsCount: number;
  compareVehicles: Vehicle[];
}

interface ShowroomContextValue {
  state: ShowroomState;
  dispatch: React.Dispatch<ShowroomAction>;
  selectors: ShowroomSelectors;
}

const ShowroomContext = createContext<ShowroomContextValue | null>(null);

export function ShowroomProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(showroomReducer, undefined, () => loadInitialState());

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors in private mode
    }
  }, [state]);

  // Sync leads & notifications live across Customer tab and Admin PWA window on the same browser
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY || !event.newValue) return;
      dispatch({ type: 'SYNC_STATE', payload: loadInitialState() });
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const selectors = useMemo<ShowroomSelectors>(() => {
    const readyVehicles = state.vehicles.filter((v) => v.status === 'READY');
    const comingSoonVehicles = state.vehicles.filter((v) => v.status === 'COMING_SOON');
    const bookedVehicles = state.vehicles.filter((v) => v.status === 'BOOKED');
    const soldVehicles = state.vehicles.filter((v) => v.status === 'SOLD');
    const activeVehicles = state.vehicles.filter((v) => v.status !== 'SOLD');

    const agingVehicles = activeVehicles.filter((v) => v.daysInShowroom > 45);
    const expiringTaxVehicles = activeVehicles.filter((v) => daysUntil(v.taxExpiry) <= 30);

    const totalStockValue = activeVehicles.reduce((sum, v) => sum + v.priceCash, 0);
    const totalRevenue = state.transactions.reduce((sum, t) => sum + t.dealPrice, 0);
    const totalPurchaseCost = state.transactions.reduce((sum, t) => sum + t.purchaseCost, 0);
    const totalReconditioningCost = state.transactions.reduce((sum, t) => sum + t.reconditioningCost, 0);
    const totalNetMargin = state.transactions.reduce((sum, t) => sum + t.netMargin, 0);

    const activeLeadsCount = state.leads.filter((l) => l.stage !== 'deal' && l.stage !== 'cancelled').length;
    const upcomingTestDrivesCount = state.testDrives.filter(
      (td) => td.status === 'pending' || td.status === 'confirmed',
    ).length;
    const pendingTradeInsCount = state.tradeIns.filter(
      (ti) => ti.status === 'new' || ti.status === 'survey',
    ).length;
    const unreadNotificationsCount = state.notifications.filter((n) => !n.read).length;

    const compareVehicles = state.compareIds
      .map((id) => state.vehicles.find((v) => v.id === id))
      .filter((v): v is Vehicle => Boolean(v));

    return {
      readyVehicles,
      comingSoonVehicles,
      bookedVehicles,
      soldVehicles,
      activeVehicles,
      agingVehicles,
      expiringTaxVehicles,
      totalStockValue,
      totalRevenue,
      totalPurchaseCost,
      totalReconditioningCost,
      totalNetMargin,
      activeLeadsCount,
      upcomingTestDrivesCount,
      pendingTradeInsCount,
      unreadNotificationsCount,
      compareVehicles,
    };
  }, [state]);

  const value = useMemo(() => ({ state, dispatch, selectors }), [state, selectors]);
  return <ShowroomContext.Provider value={value}>{children}</ShowroomContext.Provider>;
}

export function useShowroom(): ShowroomContextValue {
  const ctx = useContext(ShowroomContext);
  if (!ctx) throw new Error('useShowroom must be used inside ShowroomProvider');
  return ctx;
}
