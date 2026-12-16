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

export type UserRole = 'owner' | 'sales' | 'qc' | 'finance';

export interface InspectionCategory {
  key: 'eksterior' | 'interior' | 'mesin' | 'kakiKaki' | 'dokumen';
  label: string;
  score: number; // 0-100
  status: 'Lulus' | 'Perlu Perhatian';
  notes: string;
}

export interface PublicVehicle {
  id: string;
  slug: string;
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
  inspectionScore: number;
  inspectionChecklist: InspectionCategory[];
  highlights: string[];
  description: string;
  photos: string[];
  featured: boolean;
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
  dealPrice: number | null;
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
  totalRevenue: number | null;
  totalPurchaseCost: number | null;
  totalReconditioningCost: number | null;
  totalNetMargin: number | null;
}

export interface DashboardPagination {
  currentPage: number;
  lastPage: number;
  perPage: number;
  total: number;
  prevPageUrl: string | null;
  nextPageUrl: string | null;
}

export interface DashboardPeriodOption {
  value: string;
  label: string;
}

export interface PaymentBreakdownItem {
  name: PaymentMethod;
  value: number;
  pct: number;
}

export interface AdminStaffUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
}

export interface VehicleTemplateItem {
  id: number;
  brand: string;
  model: string;
  variant: string;
  transmission: TransmissionType | null;
  bodyType: BodyType | null;
  fuelType: FuelType | null;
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

export interface AdminLeadVehiclePreview {
  id: string;
  slug: string;
  code: string;
  title: string;
  photo: string | null;
  priceCash: number;
  status: VehicleStatus;
}

export interface AdminLeadHistoryEntry {
  id: string;
  action: string;
  actorName: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  createdAt: string;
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
  history?: AdminLeadHistoryEntry[];
  vehicle?: AdminLeadVehiclePreview | null;
}

export interface LeadsPagination {
  currentPage: number;
  lastPage: number;
  perPage: number;
  total: number;
  prevPageUrl: string | null;
  nextPageUrl: string | null;
}

export interface AdminActiveVehicleOption {
  id: string;
  label: string;
  slug: string;
  photo: string | null;
  status: VehicleStatus;
  priceCash: number;
}

export interface AnalyticsTopModel {
  label: string;
  sold: number;
  avgDays: number;
}

export interface AnalyticsVehicleClicks {
  id: string;
  label: string;
  clicks: number;
  status: VehicleStatus;
}

export interface AnalyticsLeadChannel {
  channel: string;
  leads: number;
  deals: number;
  conversionRate: number;
  pct: number;
}

export interface AnalyticsPeriodOption {
  value: string;
  label: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface DealPromptVehicle {
  id: string;
  label: string;
  buyerName: string;
  buyerPhone: string;
  offerPrice: number | null;
}

export interface SharedFlash {
  success?: string | null;
  error?: string | null;
  retryAfter?: number | null;
  dealPromptVehicle?: DealPromptVehicle | null;
}

export interface SharedNavCounts {
  readyVehiclesCount: number;
  activeLeadsCount: number;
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

export interface SharedAdminFeatures {
  financialCostsEnabled: boolean;
}

export interface InertiaSharedProps {
  [key: string]: unknown;
  auth: {
    user: AuthUser | null;
  };
  settings: ShowroomSettings;
  adminFeatures?: SharedAdminFeatures | null;
  navCounts: SharedNavCounts | null;
  flash: SharedFlash;
  vapidPublicKey: string | null;
}
