# Engineering Review — MOBILBAGUS Padang (Laravel 12 + Inertia React + PostgreSQL)

**Date:** 2026-12-11  
**Target Reviewed:** `docs/superpowers/specs/2026-12-11-mobilbagus-laravel-inertia-postgres-design.md`  
**ADRs Checked:** `docs/adr/0001` – `0004`

---

## 1. Architecture Review & Two-Shape Check

### Boundary Under Review: Public vs. Admin Vehicle Serialization
- **Shape A (Rejected):** Single `VehicleResource` branching on `$request->user()`.
  - *Red Flag — Information Leakage*: When the Owner browses `/` or `/mobil/{slug}` while logged in, `$request->user()` is truthy and leaks `purchaseCost` / `reconditioningCost` into public page props (`data-page`).
- **Shape B (Accepted):** Two structurally separate mappers — `App\Data\PublicVehicleData` (used exclusively by `Customer\*` controllers) and `App\Data\AdminVehicleData` (used exclusively by `Admin\*` controllers).
  - *Depth Argument*: `PublicVehicleData` physically cannot emit `purchaseCost`, `reconditioningCost`, `netMargin`, `buyerPhone`, or `priceCash` (when `status === 'SOLD'`), regardless of session auth state.

### Concrete Production Failure Modes & Mitigations

| # | Severity | Conf | Failure Mode | Required Mitigation (Locked Into Plan) |
|---|---|---|---|---|
| 1 | **CRITICAL** | 10/10 | **Inertia `data-page` privacy leak** if Eloquent `Vehicle` models are passed directly to `Inertia::render()`. | Strictly serialize through `PublicVehicleData` (public) and `AdminVehicleData` (admin). Feature tests assert sensitive keys are absent from `/`, `/mobil/{slug}`, and `/terjual`. |
| 2 | **CRITICAL** | 10/10 | **PHP ignores `multipart/form-data` on HTTP `PUT`/`PATCH`**, causing silent empty file uploads on vehicle edit. | Submit `VehicleFormModal` edit via `router.post('/admin/inventory/' + id, { _method: 'put', ... }, { forceFormData: true })`. |
| 3 | **CRITICAL** | 10/10 | **Concurrent double-tap on *Mark as Sold*** triggers unhandled PostgreSQL unique-constraint 500 error. | Wrap `MarkVehicleSoldAction` & `RevertVehicleSoldAction` in `DB::transaction()` with `lockForUpdate()`, validate status inside lock, enforce partial unique index `WHERE voided_at IS NULL`, and disable submit button while `processing`. |
| 4 | **CRITICAL** | 9/10 | **Orphan files or broken images on photo upload/delete failure** when writing/deleting files outside DB commit lifecycle. | Write new files -> DB transaction -> catch cleans up new files; delete removed old files strictly inside `DB::afterCommit()`. |
| 5 | **CRITICAL** | 9/10 | **Forgotten `voided_at IS NULL` filter** inflates revenue/margin or exports voided transactions in CSV. | Single source of truth: `SaleTransaction::scopeActive()` + `Vehicle::activeTransaction()` relation, verified across Dashboard, Analytics, and CSV tests. |
| 6 | **CRITICAL** | 9/10 | **HTTP 413 Payload Too Large on mobile 6-photo upload** if Nginx `client_max_body_size` is only `20M` (6 × 5MB = 30MB). | Set Nginx `client_max_body_size 35M` + PHP `post_max_size=35M`, `upload_max_filesize=8M`, and keep client-side resize/JPEG compression before `FormData` upload so real mobile uploads stay ~200–400 KB/photo. |
| 7 | **INFORMATIONAL** | 9/10 | **Expired PWA Push Subscriptions (`410 Gone` / `404`)** cluttering `failed_jobs` or blocking customer inquiry submit. | Dispatch VAPID push via `DB::afterCommit()` onto `database` queue with `$tries = 3`, `$backoff = [10, 60]`; rely on `laravel-notification-channels/webpush` auto-pruning of expired endpoints. |
| 8 | **INFORMATIONAL** | 9/10 | **Stale Service Worker caching Inertia HTML/JSON** causing `419 Page Expired` CSRF mismatches. | Keep `public/sw.js` strictly network pass-through (no HTML/Inertia response caching); only handle `install`, `activate`, `push`, and `notificationclick`. |
| 9 | **INFORMATIONAL** | 8/10 | **Crawlers/WhatsApp preview bots inflating `click_count`** on `GET /mobil/{slug}`. | Skip increment for known bot User-Agents (`WhatsApp`, `facebookexternalhit`, `Googlebot`, `bot`, `crawler`), deduplicate per Laravel session, and use atomic `Vehicle::whereKey()->increment('click_count')` without updating `updated_at`. |

---

## 2. Code Quality & Decomposition Assessment
- **Right-sized Laravel structure (no repository bloat):**
  - Thin controllers (`Customer\CatalogController`, `Customer\LeadSubmissionController`, `Admin\AuthController`, `Admin\DashboardController`, `Admin\InventoryController`, `Admin\TransactionController`, `Admin\LeadController`, `Admin\AnalyticsController`, `Admin\SettingController`, `Admin\PushSubscriptionController`).
  - Dedicated Action classes only where transactional invariants live: `MarkVehicleSoldAction`, `RevertVehicleSoldAction`, `UpdateTransactionAction`, `SyncVehiclePhotosAction`.
  - Dedicated DTO mappers: `PublicVehicleData`, `AdminVehicleData`.
  - Cached singleton helper on `ShowroomSetting::current()` (invalidated on save).
- **Frontend migration hygiene:**
  - Retire `ShowroomContext.tsx`, `showroomReducer.ts`, and `showroomReducer.test.ts` once Inertia props replace them.
  - Extract two minimal browser-storage hooks: `useWishlist()` and `useAdminDarkMode()`.
  - Centralize flash-to-Sonner bridge in a tiny `<FlashToaster />` rendered by both layouts.

---

## 3. Performance & Indexing Checklist
- Eager load `photos` (`Vehicle::with('photos')`) on all catalog/inventory queries; eager load `activeTransaction` on sold/detail queries; eager load `vehicle.photos` on `AdminLeadsPage` (zero N+1).
- Cache `ShowroomSetting::current()` so `HandleInertiaRequests` avoids hitting PostgreSQL on every page visit.
- PostgreSQL indexes locked:
  - `vehicles`: `UNIQUE(slug)`, `UNIQUE(code)`, `INDEX(status, created_at)`, `INDEX(click_count)`, `INDEX(deleted_at)`
  - `vehicle_photos`: `INDEX(vehicle_id, sort_order)`
  - `leads`: `INDEX(stage, created_at)`, `INDEX(vehicle_id)`, `INDEX(source)`
  - `sale_transactions`: `UNIQUE(vehicle_id) WHERE voided_at IS NULL`, `INDEX(voided_at, sold_at)`

---

## 4. Test Strategy (Value-Bar Verified)
- **Backend Feature Tests (`php artisan test` against PostgreSQL test DB):**
  1. `PublicCatalogPrivacyTest`: asserts zero leak of cost/margin/`buyerPhone` on `/`, `/mobil/{slug}`, `/terjual`, and hidden price on `SOLD` `/mobil/{slug}` + OpenGraph tags; verifies `click_count` session dedupe & bot exclusion.
  2. `AdminAuthTest`: guest redirect, login (`remember=true`), inactive user rejection, password update validation, logout + push subscription cleanup, Artisan `showroom:reset-owner-password` command.
  3. `InventoryAndPhotoTest`: create/edit unit with up to 6 photos (`Storage::fake('public')`), reject >6 photos / non-image MIME, cover reorder, physical file deletion on photo removal via `DB::afterCommit`, soft-delete allowed for active units & blocked for `SOLD`.
  4. `SaleLifecycleTest`: atomic `markSold` preserves `price_cash`, duplicate `markSold` rejected cleanly, `updateTransaction` recalculates `net_margin`, `revertSold` voids with `voided_at` + `void_reason` & returns to `READY`, re-sell succeeds, Dashboard KPI / Analytics / CSV export exclude voided rows.
  5. `LeadSubmissionAndPushTest`: `POST /inquiries` and `POST /test-drives` create expected `Lead`, queue `NewLeadWebPushNotification`, enforce `429` throttle after 5/min, reject invalid phone formats.
- **Frontend Unit Tests (`npm test` via Vitest):**
  - `format.test.ts` (including dynamic `daysUntil` today default), `imageUpload.test.ts`, `pwa.test.ts` (updated for VAPID `pushManager.subscribe` helper).
