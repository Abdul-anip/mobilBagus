# MOBILBAGUS Mobile-First Support & Web Interface Guidelines Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or superpowers:subagent-driven-development to implement this plan task-by-task.

**Goal:** Upgrade both the **Customer Digital Showroom** and **Admin Showroom Command Center** so every screen, modal, drawer, table, and conversion CTA is 100% mobile-friendly (tested at `375x812` & `390x844`) and compliant with Vercel's **Web Interface Guidelines**.

**Architecture:** Preserve the single shared reactive store (`ShowroomContext`) and desktop experience while fixing viewport/touch foundations globally, replacing awkward horizontal-scroll tables on `< md` with native mobile card lists, adding a mobile-first bottom navigation bar (Customer & Admin), resolving fixed bottom-bar collisions, and eliminating clipped popovers/missing mobile controls.

**Tech Stack:** React 19, TypeScript, Tailwind CSS v4, Framer Motion, Lucide React, Vitest.

---

## Global Mobile Constraints (Web Interface Guidelines)

1. **Touch Targets (`>= 44px`):** Interactive buttons, pills, icon buttons, close buttons, and mobile form controls must meet at least `44px` height/hit-area on `< md` viewports (`min-h-[44px]` / `min-w-[44px]` or expanded hit target).
2. **Prevent iOS Safari Auto-Zoom (`>= 16px`):** All `<input>`, `<select>`, and `<textarea>` elements use `text-base sm:text-sm` (`16px` on mobile, `14px` on desktop).
3. **Touch & Tap Feel:** Apply `touch-action: manipulation` globally on interactive elements and set intentional `-webkit-tap-highlight-color`.
4. **Overscroll & Safe Area:** Add `viewport-fit=cover` in `index.html`, `env(safe-area-inset-bottom)` padding on sticky/fixed bottom bars, and `overscroll-contain` on all modals, drawers, and mobile menus.
5. **Zero Occlusion & Zero Clipped Popovers:** Fixed bottom bars never overlap each other (`CustomerLayout` Compare bar vs `VehicleDetailPage` CTA bar), and popovers never overflow off-screen on `375px` viewports.

---

## File Structure & Implementation Tasks

### Task 1: Global Viewport, Typography, Touch & Overlay Foundations

**Files:**
- Modify: `index.html`
- Modify: `src/index.css`
- Modify: `src/components/ui/primitives.tsx`
- Modify: `src/components/shared/AppModeSwitcher.tsx`

- [ ] **Step 1:** Update `<meta name="viewport">` in `index.html` with `viewport-fit=cover`.
- [ ] **Step 2:** In `src/index.css`, add `@media (pointer: fine) { html { overscroll-behavior: none; } }`, global `touch-action: manipulation` on `button, a, select, input, [role="button"]`, subtle `-webkit-tap-highlight-color`, and `.pb-safe` utility (`padding-bottom: max(0.75rem, env(safe-area-inset-bottom))`).
- [ ] **Step 3:** In `src/components/ui/primitives.tsx`:
  - Update `Input`, `Select`, `Textarea` base font class to `text-base sm:text-sm` and height to `h-11 sm:h-10` so mobile inputs never auto-zoom and hit 44px.
  - Update `Button` `sm` and `md` mobile hit areas (`min-h-[44px] sm:min-h-0`) or `size="md"` (`h-11 sm:h-10`).
  - Update `Modal` on mobile to behave like an ergonomic **bottom-sheet** (`items-end sm:items-center`, `rounded-t-2xl sm:rounded-2xl`, `pb-safe`) with `overscroll-contain` on the scrollable body and `h-10 w-10` close button.
  - Update `Drawer` scrollable body with `overscroll-contain` and `h-10 w-10` close button.
- [ ] **Step 4:** In `src/components/shared/AppModeSwitcher.tsx`, give each mode button `min-h-[38px]` (compact on desktop, comfortable tap on mobile) and clear active icon + short label (`Web` / `Admin` on `< sm` instead of icon-only ambiguity).

---

### Task 2: Customer Shell, Sticky Bars, and Bottom Navigation

**Files:**
- Modify: `src/layouts/CustomerLayout.tsx`
- Modify: `src/pages/customer/HomeCatalogPage.tsx`
- Modify: `src/pages/customer/VehicleDetailPage.tsx`

- [ ] **Step 1 (Header & Mobile Bottom Nav in `CustomerLayout.tsx`):**
  - Keep top header ultra-clean on mobile: Logo + Wishlist/Compare badges + `AppModeSwitcher` + Hamburger (`h-11 w-11`).
  - Add a **Mobile Bottom Navigation Bar (`md:hidden`)** with safe-area padding containing 4 core thumb-zone destinations: `Katalog`, `Bandingkan` (with badge), `Jual/Tukar`, `Terjual`, plus `Lokasi`.
  - Add bottom padding (`pb-24 md:pb-0`) on `<main>` so page content and footer are never hidden behind fixed mobile bars.
- [ ] **Step 2 (Fix Compare Bar vs Vehicle Detail CTA Overlap):**
  - On `VehicleDetailPage`, lift or hide the floating Compare bar cleanly above the Detail Sticky CTA Bar (`bottom-[76px] lg:bottom-4`) OR dock Compare access directly in the Detail header/bottom nav on mobile so it **never occludes** `Cek Unit` and `WhatsApp`.
  - Upgrade the Floating Compare Bar on mobile: stack cleanly, increase `Hapus` and `X` remove touch targets to `min-h-[36px] min-w-[36px]` / `px-3 py-2`, and ensure chips don't clip awkwardly.
- [ ] **Step 3 (Mobile Polish on `HomeCatalogPage.tsx`):**
  - Shorten search placeholder on mobile or let it read `"Cari Rush, HR-V, Plat BA..."` so it never truncates mid-word at `375px`.
  - Make Quick Filter Pills horizontally scrollable in a single sleek row on mobile (`flex-nowrap overflow-x-auto no-scrollbar` with `min-h-[40px] px-3.5`) instead of wrapping into 3 tall rows, while keeping `flex-wrap` on `sm:+`.
  - Ensure card favorite ❤️ & compare ⚖️ buttons have `h-10 w-10` (`40px`) + `touch-manipulation`, and `Lihat Detail` / `Tanya WA` buttons have `h-11`.
- [ ] **Step 4 (Mobile Polish on `VehicleDetailPage.tsx` & `CreditCalculator.tsx`):**
  - In `VehicleDetailPage.tsx`, change the back button from `navigate(-1)` to safe fallback (`navigate('/')` when no internal history) and ensure mobile sticky CTA bar uses `pb-safe` + `h-11` buttons.
  - In `CreditCalculator.tsx`, make Tenor pills `min-h-[42px]` and Leasing partner buttons `grid-cols-1 xs:grid-cols-2 sm:grid-cols-2` with consistent `min-h-[44px]` height so `"Mandiri Tunas Finance"` aligns evenly with `"Adira Finance"`.

---

### Task 3: Customer Compare & Secondary Pages Mobile Layouts

**Files:**
- Modify: `src/pages/customer/ComparePage.tsx`
- Modify: `src/pages/customer/TradeInPage.tsx`
- Modify: `src/pages/customer/SoldGalleryPage.tsx`
- Modify: `src/pages/customer/AboutLocationPage.tsx`

- [ ] **Step 1 (`ComparePage.tsx`):**
  - Keep the side-by-side table for `md:+` (`hidden md:block`), and add a **Mobile Card-by-Card / Highlighted Spec Stack (`md:hidden`)** where each spec row compares the 2–3 units in clean stacked horizontal sub-rows inside `375px` (zero horizontal table scrolling required).
  - Ensure the `+ Tambah Unit` `<Select>` fits `w-full sm:w-64` and `text-base sm:text-xs`.
- [ ] **Step 2 (`TradeInPage.tsx`, `SoldGalleryPage.tsx`, `AboutLocationPage.tsx`):**
  - Verify all multi-column form grids collapse cleanly to `grid-cols-1 sm:grid-cols-2/3/4` with `44px` inputs/buttons and comfortable `py-6` section spacing on mobile.

---

### Task 4: Admin Mobile Shell, Popovers, Role Access & Mobile-Friendly Data Views

**Files:**
- Modify: `src/layouts/AdminLayout.tsx`
- Modify: `src/pages/admin/AdminDashboardPage.tsx`
- Modify: `src/pages/admin/AdminInventoryPage.tsx`
- Modify: `src/pages/admin/AdminLeadsPage.tsx`
- Modify: `src/pages/admin/AdminFinancePage.tsx`
- Modify: `src/pages/admin/AdminTestDrivesPage.tsx`
- Modify: `src/pages/admin/AdminTradeInPage.tsx`
- Modify: `src/pages/admin/AdminInspectionPage.tsx`

- [ ] **Step 1 (Fix `AdminLayout.tsx` Notification Popover & Mobile Role Switcher):**
  - Fix notification popover positioning on mobile: use `fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-80` so it **never clips** off-screen at `-52px` on `375px` viewports.
  - Add the **Simulasi Role Switcher** directly inside the **Mobile Sidebar Drawer** (above/below nav links) so mobile admins can switch between `Owner`, `Sales`, `QC`, and `Finance`.
  - Add a compact **Admin Mobile Bottom Nav (`lg:hidden`)** for the 4 highest-frequency modules (`Overview`, `Stok`, `Leads`, `Test Drive`) + `Menu` trigger for the rest, with `pb-24 lg:pb-6` on `<main>`.
- [ ] **Step 2 (`AdminDashboardPage.tsx`):**
  - Use `grid-cols-2 lg:grid-cols-4` for KPI cards on mobile (compact padding `p-3.5 sm:p-5`) so all 8 KPIs are scannable without endless scrolling, while keeping labels/numbers crisp.
  - Make period selector (`Hari Ini`, `7 Hari`, `Bulan Ini`, `Tahun Ini`) `w-full sm:w-auto grid grid-cols-4 sm:inline-flex` with `min-h-[38px]`.
  - Stack chart headers cleanly (`flex-wrap`) so `"Detail Keuangan ↗"` never squishes beside long chart titles.
- [ ] **Step 3 (`AdminInventoryPage.tsx`):**
  - On mobile (`< md`), default or automatically render the **Mobile Inventory Card View** (with quick status `<select>`, `Vehicle 360`, `Edit`, and `Tandai SOLD` buttons all visible without horizontal scrolling), while keeping the TanStack Table view for `md:+`.
  - Make status filter pills horizontally scrollable (`flex-nowrap overflow-x-auto`) on mobile.
- [ ] **Step 4 (`AdminLeadsPage.tsx`):**
  - On mobile (`< lg`), replace 6 stacked full-height Kanban columns with a **Stage Filter Pill Bar + Filtered Lead Cards** (or horizontal snap-scroll Kanban columns `snap-x snap-mandatory`), and render **Mobile Lead Cards** instead of the `760px` table when in mobile view.
  - Fix WA link hit area (`min-h-[36px] px-2.5`) and stage `<select>` (`h-10 text-sm sm:h-8 sm:text-xs`).
- [ ] **Step 5 (`AdminFinancePage.tsx`, `AdminInspectionPage.tsx`, `AdminTradeInPage.tsx`, `AdminTestDrivesPage.tsx`):**
  - Add mobile card list fallback (`md:hidden`) for `AdminFinancePage` transaction history (so Deal Price & Net Margin don't require scrolling a `680px` table).
  - Ensure `AdminInspectionPage` shows mobile unit selector cleanly above the checklist and sticky save/publish action bar on `< lg`.

---

### Task 5: Automated & Visual Mobile Verification

- [ ] **Step 1:** Run `npx vitest run && npm run build` to confirm zero TypeScript errors, all tests passing, and clean bundle build.
- [ ] **Step 2:** Verify live on `http://127.0.0.1:5173/` at mobile viewport **`375x812`** and **`390x844`** via Browser QA:
  - `scrollWidth <= innerWidth` across all Customer & Admin routes.
  - Zero overlap between Compare bar and Vehicle Detail CTA bar.
  - Notification popover centered cleanly within viewport bounds.
  - Role switcher accessible on mobile.
  - Inventory & Leads & Finance fully usable without horizontal table wrestling.
