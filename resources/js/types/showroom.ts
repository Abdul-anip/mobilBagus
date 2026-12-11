export type VehicleStatus = 'READY' | 'COMING_SOON' | 'BOOKED' | 'SOLD';

export type BodyType = 'SUV' | 'MPV' | 'Hatchback' | 'Sedan';

export type TransmissionType = 'Matic' | 'Manual';

export type FuelType = 'Bensin' | 'Diesel' | 'Hybrid';

export type PaymentMethod = 'Cash' | 'Kredit' | 'Tukar Tambah';

export type CreditInsuranceType = 'All Risk' | 'Kombinasi' | 'TLO';

export type LeadStage =
  | 'new'
  | 'contacted'
  | 'visit_scheduled'
  | 'negotiation'
  | 'deal'
  | 'cancelled';

export type LeadSource =
  | 'Website WA'
  | 'Form Nego'
  | 'Test Drive'
  | 'Instagram'
  | 'TikTok'
  | 'Walk-in';

export type TestDriveStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled';

export type TradeInStatus = 'new' | 'survey' | 'approved' | 'rejected' | 'converted';

export type UserRole = 'owner' | 'sales' | 'qc' | 'finance';

export interface InspectionCategory {
  key: 'eksterior' | 'interior' | 'mesin' | 'kakiKaki' | 'dokumen';
  label: string;
  score: number; // 0-100
  status: 'Lulus' | 'Perlu Perhatian';
  notes: string;
}

export interface Vehicle {
  id: string;
  slug: string;
  code: string;
  brand: string;
  model: string;
  variant: string;
  year: number;
  priceCash: number;
  purchaseCost: number; // HPP - Owner & Finance only
  reconditioningCost: number; // Salon/perbaikan - Owner, QC & Finance
  creditMinDp?: number;
  creditInstallment?: number;
  creditTenor?: number;
  creditInsurance?: CreditInsuranceType;
  clickCount?: number;
  transmission: TransmissionType;
  fuelType: FuelType;
  mileageKm: number;
  color: string;
  bodyType: BodyType;
  plateCode: string; // e.g., BA, BM, B, BK, BH
  plateRegion: string; // e.g., Padang, Pekanbaru, Jakarta
  taxExpiry: string; // ISO date YYYY-MM-DD
  taxStatus: 'Hidup' | 'Segera Jatuh Tempo';
  status: VehicleStatus;
  daysInShowroom: number;
  inspectionScore: number; // 0-100
  inspectionChecklist: InspectionCategory[];
  highlights: string[];
  description: string;
  photos: string[];
  featured?: boolean;
  createdAt: string;
  soldAt?: string;
  buyerName?: string;
  buyerQuote?: string;
  soldPaymentMethod?: PaymentMethod;
  leasingPartner?: string;
}

export interface PublicVehicle {
  id: string;
  slug: string;
  code: string;
  brand: string;
  model: string;
  variant: string;
  year: number;
  priceCash: number | null;
  creditMinDp: number | null;
  creditInstallment: number | null;
  creditTenor: number | null;
  creditInsurance: CreditInsuranceType | null;
  transmission: TransmissionType;
  fuelType: FuelType;
  mileageKm: number;
  color: string;
  bodyType: BodyType;
  plateCode: string;
  plateRegion: string;
  taxExpiry: string | null;
  taxStatus: 'Hidup' | 'Segera Jatuh Tempo';
  status: VehicleStatus;
  daysInShowroom: number;
  inspectionScore: number;
  inspectionChecklist: InspectionCategory[];
  highlights: string[];
  description: string;
  photos: string[];
  featured: boolean;
  createdAt: string;
  soldAt: string | null;
  buyerName: string | null;
  buyerQuote: string | null;
}

export interface AdminVehiclePhotoItem {
  id: number;
  url: string;
  sortOrder: number;
}

export interface AdminSaleTransaction {
  id: string;
  vehicleId: string;
  vehicleLabel: string;
  brand: string;
  buyerName: string;
  buyerPhone: string | null;
  dealPrice: number;
  purchaseCost: number | null;
  reconditioningCost: number | null;
  netMargin: number | null;
  paymentMethod: PaymentMethod;
  leasingPartner: string | null;
  soldAt: string;
  daysToSell: number;
  buyerQuote: string | null;
}

export interface AdminDashboardKpis {
  readyVehiclesCount: number;
  comingSoonVehiclesCount: number;
  bookedVehiclesCount: number;
  activeVehiclesCount: number;
  totalStockValue: number;
  activeLeadsCount: number;
  newLeadsCount: number;
  soldTransactionsCount: number;
  totalRevenue: number;
  totalPurchaseCost: number | null;
  totalReconditioningCost: number | null;
  totalNetMargin: number | null;
}

export interface PaymentBreakdownItem {
  name: PaymentMethod;
  value: number;
  pct: number;
}

export interface AdminVehicle {
  id: string;
  slug: string;
  code: string;
  brand: string;
  model: string;
  variant: string;
  year: number;
  priceCash: number;
  purchaseCost: number | null;
  reconditioningCost: number | null;
  creditMinDp: number | null;
  creditInstallment: number | null;
  creditTenor: number | null;
  creditInsurance: CreditInsuranceType | null;
  clickCount: number;
  transmission: TransmissionType;
  fuelType: FuelType;
  mileageKm: number;
  color: string;
  bodyType: BodyType;
  plateCode: string;
  plateRegion: string;
  taxExpiry: string | null;
  taxStatus: 'Hidup' | 'Segera Jatuh Tempo';
  status: VehicleStatus;
  acquiredAt: string;
  daysInShowroom: number;
  inspectionScore: number;
  inspectionChecklist: InspectionCategory[];
  highlights: string[];
  description: string;
  photos: string[];
  photoItems: AdminVehiclePhotoItem[];
  featured: boolean;
  createdAt: string;
  soldAt: string | null;
  buyerName: string | null;
  buyerQuote: string | null;
  soldPaymentMethod: PaymentMethod | null;
  leasingPartner: string | null;
  activeTransaction: AdminSaleTransaction | null;
  leadsCount: number;
}

export interface AdminLead {
  id: string;
  customerName: string;
  phone: string;
  vehicleId: string | null;
  vehicleLabel: string;
  source: LeadSource;
  stage: LeadStage;
  offerPrice: number | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface SharedFlash {
  success?: string | null;
  error?: string | null;
}

export interface SharedNavCounts {
  readyVehiclesCount: number;
  activeLeadsCount: number;
}

export interface InertiaSharedProps {
  [key: string]: unknown;
  auth: {
    user: AuthUser | null;
  };
  settings: ShowroomSettings;
  navCounts: SharedNavCounts | null;
  flash: SharedFlash;
  vapidPublicKey: string | null;
}

export interface Lead {
  id: string;
  customerName: string;
  phone: string;
  vehicleId?: string;
  vehicleLabel: string;
  source: LeadSource;
  stage: LeadStage;
  offerPrice?: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface TestDriveBooking {
  id: string;
  customerName: string;
  phone: string;
  vehicleId: string;
  vehicleLabel: string;
  visitDate: string; // YYYY-MM-DD
  visitTime: string; // e.g. 14:00 WIB
  status: TestDriveStatus;
  notes?: string;
  createdAt: string;
}

export interface TradeInSubmission {
  id: string;
  serviceType: 'Jual Mobil' | 'Tukar Tambah';
  targetVehicleId?: string;
  targetVehicleLabel?: string;
  customerName: string;
  phone: string;
  brand: string;
  model: string;
  year: number;
  transmission: TransmissionType;
  fuelType: FuelType;
  bodyType: BodyType;
  mileageKm: number;
  plateCode: string;
  color: string;
  expectedPrice: number;
  estimatedAppraisal?: number;
  conditionSummary: string;
  status: TradeInStatus;
  createdAt: string;
}

export interface SaleTransaction {
  id: string;
  vehicleId: string;
  vehicleLabel: string;
  brand: string;
  buyerName: string;
  buyerPhone?: string;
  dealPrice: number;
  purchaseCost: number;
  reconditioningCost: number;
  netMargin: number;
  paymentMethod: PaymentMethod;
  leasingPartner?: string;
  soldAt: string;
  daysToSell: number;
  buyerQuote?: string;
}

export interface NotificationItem {
  id: string;
  category: 'lead' | 'test_drive' | 'trade_in' | 'stock' | 'sale';
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
  targetRoute?: string;
}

export interface ShowroomSettings {
  brandName: string;
  instagramHandle: string;
  tiktokHandle: string;
  address: string;
  mapsUrl: string;
  picName: string;
  whatsappDisplay: string;
  whatsappNumber: string; // 628126718086
  operatingHours: string;
}

export interface ShowroomState {
  vehicles: Vehicle[];
  leads: Lead[];
  testDrives: TestDriveBooking[];
  tradeIns: TradeInSubmission[];
  transactions: SaleTransaction[];
  notifications: NotificationItem[];
  wishlistIds: string[];
  compareIds: string[];
  activeRole: UserRole;
  adminDarkMode: boolean;
  settings: ShowroomSettings;
}

export type ShowroomAction =
  | { type: 'ADD_VEHICLE'; payload: Vehicle }
  | { type: 'UPDATE_VEHICLE'; payload: Vehicle }
  | { type: 'CHANGE_VEHICLE_STATUS'; payload: { vehicleId: string; status: Exclude<VehicleStatus, 'SOLD'> } }
  | {
      type: 'MARK_VEHICLE_SOLD';
      payload: {
        vehicleId: string;
        buyerName: string;
        buyerPhone?: string;
        dealPrice: number;
        paymentMethod: PaymentMethod;
        leasingPartner?: string;
        buyerQuote?: string;
      };
    }
  | {
      type: 'COMPLETE_INSPECTION_AND_PUBLISH';
      payload: {
        vehicleId: string;
        inspectionScore: number;
        inspectionChecklist: InspectionCategory[];
        reconditioningCost: number;
        publishReady: boolean;
      };
    }
  | {
      type: 'CREATE_LEAD';
      payload: {
        customerName: string;
        phone: string;
        vehicleId?: string;
        vehicleLabel: string;
        source: LeadSource;
        offerPrice?: number;
        notes: string;
      };
    }
  | { type: 'UPDATE_LEAD_STAGE'; payload: { leadId: string; stage: LeadStage; notes?: string } }
  | {
      type: 'CREATE_TEST_DRIVE';
      payload: {
        customerName: string;
        phone: string;
        vehicleId: string;
        vehicleLabel: string;
        visitDate: string;
        visitTime: string;
        notes?: string;
      };
    }
  | { type: 'UPDATE_TEST_DRIVE_STATUS'; payload: { bookingId: string; status: TestDriveStatus } }
  | {
      type: 'CREATE_TRADE_IN';
      payload: Omit<TradeInSubmission, 'id' | 'status' | 'createdAt' | 'estimatedAppraisal'>;
    }
  | {
      type: 'UPDATE_TRADE_IN';
      payload: { tradeInId: string; status: TradeInStatus; estimatedAppraisal?: number };
    }
  | {
      type: 'CONVERT_TRADE_IN_TO_VEHICLE';
      payload: { tradeInId: string; purchaseCost: number; targetSellingPrice: number };
    }
  | { type: 'TOGGLE_WISHLIST'; payload: { vehicleId: string } }
  | { type: 'TOGGLE_COMPARE'; payload: { vehicleId: string } }
  | { type: 'CLEAR_COMPARE' }
  | { type: 'MARK_NOTIFICATION_READ'; payload: { notificationId: string } }
  | { type: 'MARK_ALL_NOTIFICATIONS_READ' }
  | { type: 'SET_ROLE'; payload: UserRole }
  | { type: 'TOGGLE_ADMIN_DARK_MODE' }
  | { type: 'UPDATE_SETTINGS'; payload: Partial<ShowroomSettings> }
  | { type: 'SYNC_STATE'; payload: ShowroomState }
  | { type: 'RESET_DEMO_DATA' };
