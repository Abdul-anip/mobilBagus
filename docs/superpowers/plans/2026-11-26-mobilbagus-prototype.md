# MOBILBAGUS Digital Showroom & Dealership Operating System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a high-fidelity, real-time interactive frontend prototype for **MOBILBAGUS (`@mobilbaguspadang`)** connecting a modern minimalist **Customer Digital Showroom** and an **Admin Showroom Command Center** over one shared reactive state store.

**Architecture:** Single-page Vite + React 19 + TypeScript application routed into two cohesive shells (`/` for Customer Showroom, `/admin/*` for Admin Command Center) backed by a pure reducer + React Context store persisted in `localStorage` with one-click demo reset. All prices, vehicle statuses, leads, test drives, trade-ins, inspections, and sales transactions flow from one Single Source of Truth so any action on either side updates both interfaces in real time.

**Tech Stack:** React 19, TypeScript, Vite, Tailwind CSS, shadcn/ui patterns, Lucide React, Framer Motion, Recharts, TanStack Table, React Hook Form, React Router, Sonner Toast, Vitest.

**Spec:** `C:/Users/ASUS/.gemini/antigravity/brain/a4938bed-ed06-4797-a1f9-d9c191d3fec2/master_prompt_mobilbagus.md`

## Global Constraints

- **Prototype-only:** No backend, no real API calls, no database, no real authentication, no real WhatsApp/payment/Google Maps API keys.
- **Brand identity:** `MOBILBAGUS` (`@mobilbaguspadang`), `Jl. Belanti Raya No. 5, Padang, Sumatera Barat`, PIC `Putra` (`08126718086` / `wa.me/628126718086`), TikTok `@mobilbagus01`, logo asset copied from `C:/Users/ASUS/.gemini/antigravity/brain/a4938bed-ed06-4797-a1f9-d9c191d3fec2/.user_uploaded/media_1795677705473_31282368.png` into `public/mobilbagus-logo.png`.
- **Hybrid Dark–Light visual system:** Obsidian Black `#0D0D0F` (Header, Hero, Admin dark sidebar, primary CTA), Charcoal `#18181B`, Brushed Chrome `#C8CCD0`, Crisp White `#FFFFFF`, Showroom Off-White `#F6F7F9`, Border `#E4E4E7`, Ready/WA `#16A34A`, Coming Soon `#D97706`, Booked `#2563EB`, Sold `#3F3F46`, Danger `#DC2626`. Typography: `Plus Jakarta Sans` + `Inter` with `tabular-nums`.
- **Single Source of Truth:** All 18 master vehicles (10 `READY`, 2 `COMING SOON`, 1 `BOOKED`, 5 `SOLD`) and their exact prices/specs from the spec live in one store; never hardcode divergent prices across pages.
- **Real-time cross-app flows:** Must support all 5 end-to-end clickable flows (Test Drive booking, WA/Nego lead capture, Trade-In submission → Convert to `COMING SOON`, Inspection QC → Publish `READY`, Mark as `SOLD` → Sold Gallery & Finance KPIs).

## Review Focus

1. **Corrupted or schema-drifted `localStorage`:** Opening the app with malformed JSON or missing keys in `localStorage` must recover cleanly to seed data without throwing.
2. **Compare list cap & stale IDs:** Adding a 4th vehicle to Compare must reject cleanly without mutating the 3 selected IDs, and rendering Compare must ignore any ID no longer present in `vehicles`.
3. **Credit calculator boundary inputs:** DP percentage outside `20..50`, tenor outside `12..60`, or non-positive vehicle price must clamp safely and never yield `NaN`, `Infinity`, or negative installments.
4. **Negative-margin / invalid-buyer `SOLD` closing:** Marking a unit `SOLD` with empty buyer name must be blocked, and closing below `purchaseCost + reconditioningCost` must record accurately and compute negative net margin without breaking aggregate KPI totals.
5. **Role-based financial redaction:** When `activeRole` is `'sales'` or `'qc'`, sensitive `purchaseCost` (HPP) and net margin values must be hidden/redacted across both Inventory and Finance views, while `'owner'` and `'finance'` see full figures.

---

## File Structure

- `index.html`, `package.json`, `vite.config.ts`, `tsconfig.json`, `src/index.css` — Vite + React 19 + Tailwind + font & color token setup.
- `public/mobilbagus-logo.png` — Uploaded MOBILBAGUS chrome winged emblem.
- `src/types/showroom.ts` — Shared TypeScript domain models (`Vehicle`, `Lead`, `TestDriveBooking`, `TradeInSubmission`, `SaleTransaction`, `InspectionCategory`, `NotificationItem`, `ShowroomSettings`, `UserRole`, `ShowroomState`, `ShowroomAction`).
- `src/lib/format.ts` & `src/lib/format.test.ts` — Currency/KM/date formatters, `calculateCreditEstimate`, `buildWhatsAppPreview`, `canViewFinancialCosts`, and unit tests.
- `src/data/seedData.ts` — 18 curated MOBILBAGUS Padang vehicles + realistic leads, test drives, trade-ins, sales transactions, notifications, and showroom settings.
- `src/store/showroomReducer.ts`, `src/store/ShowroomContext.tsx`, `src/store/showroomReducer.test.ts` — Pure state reducer, safe `localStorage` persistence wrapper, React context hook `useShowroom()`, and comprehensive tests for all 5 cross-app flows + Review Focus edge cases.
- `src/components/ui/primitives.tsx` — Lean, consistent shadcn-style UI primitives (Button, Input, Select, Card, Modal/Drawer, Skeleton, EmptyState).
- `src/components/shared/StatusBadge.tsx`, `AnimatedNumber.tsx`, `CreditCalculator.tsx`, `InspectionScorecard.tsx`, `CommandPalette.tsx`, `AppModeSwitcher.tsx` — Cross-app components.
- `src/layouts/CustomerLayout.tsx` & `src/layouts/AdminLayout.tsx` — Customer minimalist header/footer/floating compare bar and Admin collapsible sidebar/topbar/notification popover/role switcher.
- `src/pages/customer/HomeCatalogPage.tsx`, `VehicleDetailPage.tsx`, `ComparePage.tsx`, `TradeInPage.tsx`, `SoldGalleryPage.tsx`, `AboutLocationPage.tsx` — Complete Customer Digital Showroom.
- `src/pages/admin/AdminDashboardPage.tsx`, `AdminInventoryPage.tsx`, `AdminLeadsPage.tsx`, `AdminTestDrivesPage.tsx`, `AdminTradeInPage.tsx`, `AdminInspectionPage.tsx`, `AdminFinancePage.tsx`, `AdminAnalyticsPage.tsx`, `AdminNotificationsPage.tsx`, `AdminSettingsPage.tsx` — Complete Admin Showroom Command Center.
- `src/App.tsx`, `src/main.tsx` — Router, Framer Motion route transitions, Sonner Toaster, Command Palette mount.

---

### Task 1: Project Scaffold, Brand Tokens, Domain Types & Pure Utilities

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/index.css`, `public/mobilbagus-logo.png`
- Create: `src/types/showroom.ts`
- Create: `src/lib/format.ts`
- Test: `src/lib/format.test.ts`

**Interfaces:**
- Produces:
  - All domain types in `src/types/showroom.ts` (`VehicleStatus = 'READY' | 'COMING_SOON' | 'BOOKED' | 'SOLD'`, `LeadStage`, `UserRole = 'owner' | 'sales' | 'qc' | 'finance'`, `Vehicle`, `Lead`, `TestDriveBooking`, `TradeInSubmission`, `SaleTransaction`, `NotificationItem`, `ShowroomSettings`, `ShowroomState`).
  - `formatRupiah(amount: number): string`
  - `formatCompactRupiah(amount: number): string`
  - `formatKm(km: number): string`
  - `calculateCreditEstimate(priceCash: number, dpPercent: number, tenorMonths: number, annualRate?: number): { dpPercent: number; tenorMonths: number; dpAmount: number; loanPrincipal: number; monthlyInstallment: number; totalPayment: number }`
  - `buildWhatsAppMessage(vehicle: Pick<Vehicle, 'brand' | 'model' | 'variant' | 'year' | 'priceCash' | 'plateCode'>, customNote?: string): { url: string; message: string }`
  - `canViewFinancialCosts(role: UserRole): boolean`

- [ ] **Step 1: Scaffold Vite React-TS project, install dependencies, and copy logo asset**
  - Initialize `d:\bagus` with React 19, TypeScript, Vite, Tailwind CSS (`tailwindcss`, `@tailwindcss/vite`), `lucide-react`, `framer-motion`, `recharts`, `@tanstack/react-table`, `react-hook-form`, `react-router-dom`, `sonner`, and `vitest` (`jsdom` not required for pure unit tests).
  - Copy `C:/Users/ASUS/.gemini/antigravity/brain/a4938bed-ed06-4797-a1f9-d9c191d3fec2/.user_uploaded/media_1795677705473_31282368.png` to `d:\bagus\public\mobilbagus-logo.png`.
  - Configure Google Fonts (`Plus Jakarta Sans` & `Inter`) in `index.html` and Hybrid Dark–Light CSS tokens + `.tabular-nums` in `src/index.css`.

- [ ] **Step 2: Create `src/types/showroom.ts` with all shared domain interfaces**
  - Define exact union types and fields matching Section 5–8 of the spec, including `inspectionChecklist` (5 areas), `purchaseCost`, `reconditioningCost`, `daysInShowroom`, `taxExpiry`, `buyerName`, `paymentMethod`, and `leasingPartner`.

- [ ] **Step 3: Write failing tests in `src/lib/format.test.ts`**
  - Assert `formatRupiah(228000000)` formats Indonesian Rupiah cleanly (`Rp228.000.000` or `Rp 228.000.000` consistently without decimals).
  - Assert `calculateCreditEstimate(228000000, 25, 48)` produces valid positive `dpAmount === 57000000` and finite positive `monthlyInstallment`.
  - Assert boundary clamping (Review Focus #3): `calculateCreditEstimate(200000000, 5, 120)` clamps `dpPercent` to `20` and `tenorMonths` to `60`; `calculateCreditEstimate(-500, 25, 36)` returns zeros and no `NaN`.
  - Assert `canViewFinancialCosts('owner') === true`, `canViewFinancialCosts('finance') === true`, `canViewFinancialCosts('sales') === false`, `canViewFinancialCosts('qc') === false` (Review Focus #5).
  - Assert `buildWhatsAppMessage(...)` encodes `wa.me/628126718086` and includes vehicle name & year.

- [ ] **Step 4: Run tests to verify they fail**
  - Run: `npx vitest run src/lib/format.test.ts`
  - Expected: FAIL (`Cannot find module './format'`).

- [ ] **Step 5: Implement `src/lib/format.ts` and re-run tests**
  - Implement all exported utility functions cleanly with strict boundary clamping.
  - Run: `npx vitest run src/lib/format.test.ts`
  - Expected: PASS (all assertions green).

---

### Task 2: Master Seed Data (18 Vehicles) & Reactive Shared Store

**Files:**
- Create: `src/data/seedData.ts`
- Create: `src/store/showroomReducer.ts`
- Create: `src/store/ShowroomContext.tsx`
- Test: `src/store/showroomReducer.test.ts`

**Interfaces:**
- Consumes: `src/types/showroom.ts`, `src/lib/format.ts`
- Produces:
  - `SEED_STATE: ShowroomState` (18 exact vehicles from spec: 10 `READY`, 2 `COMING_SOON`, 1 `BOOKED`, 5 `SOLD`; seeded leads, test drives, trade-ins, sales transactions, notifications, settings).
  - `loadInitialState(storage?: Pick<Storage, 'getItem'>): ShowroomState`
  - `showroomReducer(state: ShowroomState, action: ShowroomAction): ShowroomState`
  - `ShowroomProvider` & `useShowroom()` hook returning `{ state, dispatch, selectors }` (computed KPIs: readyCount, comingSoonCount, bookedCount, soldCount, monthlyRevenue, grossMargin, totalStockValue, agingVehicles, expiringTaxVehicles, activeLeadsCount, upcomingTestDrivesCount).

- [ ] **Step 1: Write failing tests in `src/store/showroomReducer.test.ts`**
  - Assert `SEED_STATE.vehicles` has length `18` with exact status counts (`10` READY, `2` COMING_SOON, `1` BOOKED, `5` SOLD) and exact spec prices (`Toyota Rush` `228000000`, `Honda HR-V 2015` `188000000`, `Mitsubishi Pajero Sport Dakar` `418000000`).
  - Assert **Flow 1 (Test Drive)**: `CREATE_TEST_DRIVE` adds booking, adds linked lead in `'new'`, and increments unread notifications by 1.
  - Assert **Flow 2 (WA / Nego Lead)**: `CREATE_LEAD` appends lead to `'new'` stage and adds notification.
  - Assert **Flow 3 (Trade-In → Coming Soon)**: `CREATE_TRADE_IN` followed by `CONVERT_TRADE_IN_TO_VEHICLE` marks trade-in `'converted'` and inserts a new vehicle with status `'COMING_SOON'`.
  - Assert **Flow 4 (QC → Ready)**: `COMPLETE_INSPECTION_AND_PUBLISH` updates inspection checklist/score/reconditioning cost and flips `'COMING_SOON'` → `'READY'`.
  - Assert **Flow 5 (Mark as SOLD)**: `MARK_VEHICLE_SOLD` updates status to `'SOLD'`, records `SaleTransaction` with `netMargin = dealPrice - purchaseCost - reconditioningCost`, and rejects empty `buyerName` (Review Focus #4), while accurately supporting negative margin when `dealPrice < purchaseCost + reconditioningCost`.
  - Assert **Compare cap** (Review Focus #2): `TOGGLE_COMPARE` caps at 3 items and ignores a 4th distinct vehicle ID.
  - Assert **Corrupted `localStorage`** (Review Focus #1): `loadInitialState` with `"{bad json"` or `"{}"` returns `SEED_STATE` cleanly.

- [ ] **Step 2: Run tests to verify they fail**
  - Run: `npx vitest run src/store/showroomReducer.test.ts`
  - Expected: FAIL (`Cannot find module`).

- [ ] **Step 3: Implement `src/data/seedData.ts`, `src/store/showroomReducer.ts`, and `src/store/ShowroomContext.tsx`**
  - Populate all 18 spec vehicles with realistic Padang/Sumatra plates, inspection checklists, HPP & reconditioning costs, and clean automotive photography URLs (with fallback styling if offline).
  - Implement pure reducer handling all actions cleanly and deterministically.
  - Implement `ShowroomContext` with `localStorage` persistence (`mobilbagus_prototype_v1`), `RESET_DEMO_DATA`, and memoized KPI selectors.

- [ ] **Step 4: Run full test suite to verify Task 1 & 2 pass**
  - Run: `npx vitest run`
  - Expected: PASS (all tests green).

---

### Task 3: Design System Primitives, Shared Widgets & Dual Navigation Shells

**Files:**
- Create: `src/components/ui/primitives.tsx`
- Create: `src/components/shared/StatusBadge.tsx`
- Create: `src/components/shared/AnimatedNumber.tsx`
- Create: `src/components/shared/CreditCalculator.tsx`
- Create: `src/components/shared/InspectionScorecard.tsx`
- Create: `src/components/shared/AppModeSwitcher.tsx`
- Create: `src/components/shared/CommandPalette.tsx`
- Create: `src/layouts/CustomerLayout.tsx`
- Create: `src/layouts/AdminLayout.tsx`

**Interfaces:**
- Consumes: `useShowroom()`, `src/types/showroom.ts`, `src/lib/format.ts`
- Produces:
  - UI primitives (`Button`, `Input`, `Select`, `Textarea`, `Modal`, `Drawer`, `EmptyState`, `SkeletonCard`)
  - `StatusBadge({ status })`, `AnimatedNumber({ value, formatter })`, `CreditCalculator({ priceCash, compact? })`, `InspectionScorecard({ score, checklist })`
  - `AppModeSwitcher` (instant toggle between Customer Web `/` and Admin Dashboard `/admin`)
  - `CommandPalette` (`Ctrl/Cmd + K` search across vehicles, leads, test drives, transactions, routes)
  - `CustomerLayout` & `AdminLayout` (wrapping `<Outlet />`)

- [ ] **Step 1: Build lean UI primitives and shared visual widgets**
  - Implement `primitives.tsx` using Tailwind classes adhering strictly to Hybrid Dark–Light palette (`rounded-xl`/`rounded-2xl`, subtle borders, soft shadows, crisp focus rings).
  - Implement `StatusBadge` (`READY` green, `COMING_SOON` amber, `BOOKED` blue, `SOLD` slate), `AnimatedNumber` (Framer Motion smooth counter), `CreditCalculator` (slider DP 20–50%, tenor 12–60, leasing selector), and `InspectionScorecard` (score gauge + 5-category bars).

- [ ] **Step 2: Build `AppModeSwitcher` and `CommandPalette` (`Ctrl/Cmd + K`)**
  - Wire keyboard shortcut `Ctrl+K` / `Cmd+K` globally to search live vehicles, leads, test drives, transactions, and quick navigation.

- [ ] **Step 3: Build `CustomerLayout` and `AdminLayout`**
  - `CustomerLayout`: Obsidian sticky header with `/mobilbagus-logo.png`, nav links (`Katalog Mobil`, `Jual / Tukar Tambah`, `Terjual`, `Tentang & Lokasi`), Wishlist counter, Compare counter, WA Putra CTA, `AppModeSwitcher`, floating bottom Compare bar when ≥1 car selected, and minimalist Obsidian footer.
  - `AdminLayout`: Collapsible sidebar (10 spec modules with active indicators & unread/pending badges), topbar with `Ctrl+K` search button, Role Switcher (`Owner`, `Sales / Admin`, `Inspeksi / QC`, `Finance`), Notification Center popover, Light/Dark mode toggle, and `AppModeSwitcher`.

- [ ] **Step 4: Type-check components**
  - Run: `npx tsc --noEmit`
  - Expected: Exit code 0 (zero TypeScript errors).

---

### Task 4: Customer Digital Showroom (All 6 Customer Pages)

**Files:**
- Create: `src/pages/customer/HomeCatalogPage.tsx`
- Create: `src/pages/customer/VehicleDetailPage.tsx`
- Create: `src/pages/customer/ComparePage.tsx`
- Create: `src/pages/customer/TradeInPage.tsx`
- Create: `src/pages/customer/SoldGalleryPage.tsx`
- Create: `src/pages/customer/AboutLocationPage.tsx`

**Interfaces:**
- Consumes: `useShowroom()`, `src/components/ui/primitives.tsx`, `src/components/shared/*`, `src/lib/format.ts`
- Produces: 6 route-ready Customer Showroom pages connected to live store actions (`CREATE_LEAD`, `CREATE_TEST_DRIVE`, `CREATE_TRADE_IN`, `TOGGLE_WISHLIST`, `TOGGLE_COMPARE`).

- [ ] **Step 1: Build `HomeCatalogPage.tsx`**
  - Obsidian Hero (`#0D0D0F`) with headline *"Mobil Bekas Berkualitas & Terinspeksi di Padang."*, showroom trust bar, and floating smart search + quick filters (Search, Brand, Transmission, Price range, Status).
  - Quick filter pills (`Semua`, `Ready Stock`, `Coming Soon`, `SUV`, `MPV`, `Hatchback`, `Matic`, `Manual`, `Diesel`) with Framer Motion `layoutId` pill highlight + Sort dropdown.
  - Minimalist 3-column Vehicle Card grid (`aspect-[16/10]` photo with subtle fallback, status badge, wishlist ❤️ & compare ⚖️ buttons with toast feedback when capped at 3, 4-icon specs, Cash price + credit estimate, Detail & Tanya WA actions) + Wishlist-only filter toggle + EmptyState with Reset Filter.

- [ ] **Step 2: Build `VehicleDetailPage.tsx`**
  - Multi-angle photo gallery with thumbnail strip & inspection badge.
  - Sticky summary card (desktop) + sticky thumb-zone bottom bar (mobile) with 3 store-connected CTAs:
    1. **Hubungi Putra via WhatsApp** → opens WA preview modal + dispatches `CREATE_LEAD` (`source: 'Website WA'`).
    2. **Jadwalkan Cek Unit / Test Drive** → React Hook Form modal → dispatches `CREATE_TEST_DRIVE`.
    3. **Ajukan Nego / Booking Unit** → React Hook Form modal → dispatches `CREATE_LEAD` (`source: 'Form Nego'`).
  - Full specs table, `InspectionScorecard`, interactive `CreditCalculator`, and Similar Units section.

- [ ] **Step 3: Build `ComparePage.tsx`, `TradeInPage.tsx`, `SoldGalleryPage.tsx`, and `AboutLocationPage.tsx`**
  - `ComparePage`: Side-by-side comparison table (max 3 units, safely ignoring stale IDs per Review Focus #2) with highlight on lowest price/lowest KM/highest score + quick add/remove.
  - `TradeInPage`: Clean Jual Mobil / Tukar Tambah form (React Hook Form) with optional target `READY` unit selector → dispatches `CREATE_TRADE_IN` + success confirmation card linking directly to Admin Trade-In view for demo ease.
  - `SoldGalleryPage`: Social proof showcase dynamically driven by `vehicles.filter(v => v.status === 'SOLD')` + corresponding `SaleTransaction` payment method & Padang customer quotes.
  - `AboutLocationPage`: Minimalist Bento-grid USPs, Jl. Belanti Raya No. 5 Padang stylized interactive map card, operating hours, direct links to Google Maps, WA Putra, Instagram `@mobilbaguspadang`, TikTok `@mobilbagus01`.

- [ ] **Step 4: Type-check Customer pages**
  - Run: `npx tsc --noEmit`
  - Expected: Exit code 0.

---

### Task 5: Admin Showroom Command Center — Operations Modules

**Files:**
- Create: `src/pages/admin/AdminDashboardPage.tsx`
- Create: `src/pages/admin/AdminInventoryPage.tsx`
- Create: `src/pages/admin/AdminLeadsPage.tsx`
- Create: `src/pages/admin/AdminTestDrivesPage.tsx`
- Create: `src/pages/admin/AdminTradeInPage.tsx`
- Create: `src/pages/admin/AdminInspectionPage.tsx`

**Interfaces:**
- Consumes: `useShowroom()`, `src/components/ui/primitives.tsx`, `src/components/shared/*`, `canViewFinancialCosts`
- Produces: 6 Admin Operations pages handling full real-time inventory, CRM, test drives, trade-in conversion, and QC publishing.

- [ ] **Step 1: Build `AdminDashboardPage.tsx`**
  - Header `"Selamat datang kembali, Putra 👋"` + period selector (`Hari Ini`, `7 Hari`, `Bulan Ini`, `Tahun Ini`).
  - 8 animated KPI cards (with HPP/Margin card respectfully masked when `!canViewFinancialCosts(state.activeRole)`).
  - Recharts charts: Monthly Sales & Margin Area/Bar chart, Stock by Brand/BodyType chart, Lead Conversion Funnel.
  - Live actionable panels: Aging Stock (> 45 days), Expiring Tax (< 30 days), Real-time Activity Feed.

- [ ] **Step 2: Build `AdminInventoryPage.tsx`**
  - TanStack Table view + Card Grid toggle, status tabs (`Semua`, `READY`, `COMING_SOON`, `BOOKED`, `SOLD`), search & brand/transmission filters.
  - 1-click status dropdown (`COMING_SOON → READY`, `READY → BOOKED`, and `Mark as SOLD` opening **Sale Closing Modal** with buyer name validation, final deal price, Cash/Kredit+Leasing/Trade-In, live margin preview for authorized roles).
  - Add/Edit Unit Drawer (React Hook Form) + **Vehicle 360 Detail Drawer** (specs, QC score, related leads & test drives, financial breakdown gated by `canViewFinancialCosts`).

- [ ] **Step 3: Build `AdminLeadsPage.tsx`, `AdminTestDrivesPage.tsx`, `AdminTradeInPage.tsx`, and `AdminInspectionPage.tsx`**
  - `AdminLeadsPage`: Kanban 6-column pipeline + Table view toggle, stage move actions, follow-up note editor, source badges.
  - `AdminTestDrivesPage`: Visit list with status actions (`Konfirmasi`, `Selesai`, `Batal`) + 1-click promote to Lead `'negotiation'`.
  - `AdminTradeInPage`: Trade-in inbox, appraisal price editor, status controls, and **"Konversi ke Stok Coming Soon"** button dispatching `CONVERT_TRADE_IN_TO_VEHICLE` with toast + instant Customer Web reflection.
  - `AdminInspectionPage`: Focus on `COMING_SOON` & `READY` vehicles, interactive 5-category QC checklist & reconditioning cost editor + **"Selesaikan Inspeksi & Publish ke READY"** button.

- [ ] **Step 4: Type-check Admin Operations pages**
  - Run: `npx tsc --noEmit`
  - Expected: Exit code 0.

---

### Task 6: Admin Finance, Analytics, Notifications, Settings, App Routing & End-to-End Verification

**Files:**
- Create: `src/pages/admin/AdminFinancePage.tsx`
- Create: `src/pages/admin/AdminAnalyticsPage.tsx`
- Create: `src/pages/admin/AdminNotificationsPage.tsx`
- Create: `src/pages/admin/AdminSettingsPage.tsx`
- Modify: `src/App.tsx`, `src/main.tsx`

**Interfaces:**
- Consumes: All layouts and pages from Tasks 3–5, `ShowroomProvider`, `CommandPalette`
- Produces: Complete routed application with Toaster, smooth page transitions, verified test suite, and clean production build.

- [ ] **Step 1: Build `AdminFinancePage.tsx` and `AdminAnalyticsPage.tsx`**
  - `AdminFinancePage`: Revenue, HPP, Reconditioning, Net Margin KPIs (role-gated notice/masking for non-Owner/Finance), Cash vs Leasing vs Trade-In chart, full Transaction table (TanStack Table) + real client-side CSV download export.
  - `AdminAnalyticsPage`: Fastest-selling brands/models, Average Days to Sell, Lead conversion by channel, Padang price-band demand chart, Aging Inventory breakdown.

- [ ] **Step 2: Build `AdminNotificationsPage.tsx` and `AdminSettingsPage.tsx`**
  - `AdminNotificationsPage`: Filterable alert feed (`Semua`, `Belum Dibaca`, `Leads`, `Test Drive`, `Stok & Pajak`), mark read / mark all read.
  - `AdminSettingsPage`: Editable showroom details (Name, Address, PIC, WA number, Hours), Role Switcher cards with clear permission breakdown, Dark/Light mode preference, and **Reset Demo Data** confirmation button.

- [ ] **Step 3: Wire `src/App.tsx` and `src/main.tsx`**
  - Mount `BrowserRouter`, `ShowroomProvider`, `Sonner` Toaster, `CommandPalette`, and all Customer (`/`, `/mobil/:slug`, `/bandingkan`, `/jual-tukar-tambah`, `/terjual`, `/tentang`) + Admin (`/admin`, `/admin/inventory`, `/admin/leads`, `/admin/test-drives`, `/admin/trade-in`, `/admin/inspection`, `/admin/finance`, `/admin/analytics`, `/admin/notifications`, `/admin/settings`) routes with 404 fallback redirect.

- [ ] **Step 4: Run full verification suite (tests + typecheck + production build)**
  - Run: `npx vitest run && npx tsc --noEmit && npm run build`
  - Expected: All Vitest tests PASS, `tsc --noEmit` exits 0, `vite build` succeeds cleanly with zero errors.
