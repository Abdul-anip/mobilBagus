# MOBILBAGUS Padang (Laravel 12 + Inertia React + PostgreSQL) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate the 9-page MOBILBAGUS Padang React prototype from `localStorage` into a production-ready **Laravel 12 + Inertia.js (React 19 + TypeScript + Tailwind v4) + PostgreSQL 17** 1-repo monolith ready for daily showroom operations on a single Linux VPS.

**Architecture:** Laravel 12 serves both server-injected Blade shell (`resources/views/app.blade.php` with dynamic OpenGraph tags on `/mobil/{slug}`) and Inertia React pages (`resources/js/pages/**`), eliminating REST API boilerplate while preserving 100% of existing UI components. Public and admin vehicle serialization are strictly split into separate DTO mappers (`PublicVehicleData` vs `AdminVehicleData`), sales use `DB::transaction` + `lockForUpdate()` + a PostgreSQL partial unique index (`WHERE voided_at IS NULL`) for audit-safe editing/reversion, photos persist on `Storage::disk('public')` with `DB::afterCommit` physical cleanup, and VAPID Web Push runs asynchronously on the PostgreSQL `database` queue.

**Tech Stack:** PHP 8.2.12, Laravel 12, `inertiajs/inertia-laravel`, `@inertiajs/react`, React 19, TypeScript 5.7, Vite 6 (`laravel-vite-plugin`), Tailwind CSS v4, PostgreSQL 17, `laravel-notification-channels/webpush`, PHPUnit (Laravel Feature Tests), Vitest 3.

**Spec & Supporting Docs:**
- Design Spec: `docs/superpowers/specs/2026-12-11-mobilbagus-laravel-inertia-postgres-design.md`
- ADRs: `docs/adr/0001` – `docs/adr/0004`
- Engineering Review: `docs/superpowers/reviews/2026-12-11-mobilbagus-eng-review.md`

---

## Global Constraints

- Preserve 100% of existing visual design across the **9 current pages** (`HomeCatalogPage`, `VehicleDetailPage`, `SoldGalleryPage`, `AdminDashboardPage`, `AdminInventoryPage`, `AdminVehicleDetailPage`, `AdminLeadsPage`, `AdminAnalyticsPage`, `AdminSettingsPage`) plus 1 new page (`AdminLoginPage`).
- Do **not** build the 8 removed prototype pages (`/bandingkan`, `/jual-tukar-tambah`, `/tentang`, `/admin/test-drives`, `/admin/trade-in`, `/admin/inspection`, `/admin/finance`, `/admin/notifications`), staff-CRUD UI, SMTP password reset, Redis, S3/R2, or 3D/AR.
- All user-facing copy and validation messages remain in natural Indonesian matching MOBILBAGUS Padang tone.
- Money columns use PostgreSQL `BIGINT`; status/category columns use `VARCHAR` backed by PHP Enums (never native Postgres `ENUM`); `highlights` and `inspection_checklist` use `JSONB`.
- Sensitive fields (`purchaseCost`, `reconditioningCost`, `netMargin`, `buyerPhone`, and `priceCash`/`dealPrice` on `SOLD` units) must **never** appear in public Inertia props or OpenGraph HTML.
- Keep `public/sw.js` strictly network pass-through (no HTML/Inertia caching).
- Separate `ProductionSeeder` (1 Owner + official MOBILBAGUS Padang settings) from `DemoSeeder` (18 sample vehicles & demo records).
- Local environment: Windows without Docker (`PHP 8.2.12`, `Composer 2.6.6`, `PostgreSQL 17.11`, `Node 24`, `Git 2.46`); enable `pdo_pgsql` & `pgsql` in `php.ini` before DB commands.

---

## Review Focus

1. **Logged-in Owner browsing public catalog (`/`, `/mobil/{slug}`, `/terjual`)**: must still receive strictly stripped `PublicVehicleData` (zero `purchaseCost`, `reconditioningCost`, `netMargin`, `buyerPhone`, and zero price on `SOLD` units) — pinned in **Task 4** (`PublicCatalogPrivacyTest`).
2. **Multipart file upload on vehicle edit (`PUT`)**: PHP ignores `multipart/form-data` on native `PUT`; form must submit via `POST` + `_method=put` (`forceFormData: true`) and never orphan files on DB rollback or delete old files before commit — pinned in **Task 6** (`InventoryAndPhotoTest`).
3. **Double-tap / concurrent *Mark as Sold* & re-sell after revert**: second concurrent `markSold` returns clean validation/flash error without 500; `revertSold` voids transaction (`voided_at` + `void_reason`), restores `READY` with original `price_cash`, allows re-selling, and excludes voided rows from Dashboard/Analytics/CSV — pinned in **Task 7** (`SaleLifecycleTest`).
4. **Public spam & crawler inflation**: `POST /inquiries` and `POST /test-drives` return `429` after 5 requests/minute per IP and reject non-Indonesian/malformed WA numbers; `GET /mobil/{slug}` ignores bot User-Agents and deduplicates `click_count` per session — pinned in **Tasks 4 & 5**.
5. **Upload size ceiling on mobile 6-photo submit**: Nginx `client_max_body_size 35M` + PHP `post_max_size=35M`, `upload_max_filesize=8M` + server `max:5120` per image + client resize/compress prevent HTTP 413 — pinned in **Tasks 6 & 9**.

---

## File Structure Overview

- **Backend (`app/`, `database/`, `routes/`, `resources/views/`):**
  - `app/Enums/{VehicleStatus,BodyType,TransmissionType,FuelType,TaxStatus,PaymentMethod,CreditInsuranceType,LeadSource,LeadStage,UserRole}.php`
  - `app/Models/{User,Vehicle,VehiclePhoto,Lead,SaleTransaction,ShowroomSetting}.php`
  - `app/Data/{PublicVehicleData,AdminVehicleData}.php`
  - `app/Actions/Inventory/{SyncVehiclePhotosAction,MarkVehicleSoldAction,RevertVehicleSoldAction,UpdateTransactionAction}.php`
  - `app/Http/Middleware/{HandleInertiaRequests,EnsureUserIsActive}.php`
  - `app/Http/Controllers/Customer/{CatalogController,LeadSubmissionController}.php`
  - `app/Http/Controllers/Admin/{AuthController,DashboardController,InventoryController,TransactionController,LeadController,AnalyticsController,SettingController,PushSubscriptionController}.php`
  - `app/Http/Requests/{StoreInquiryRequest,StoreTestDriveRequest,StoreVehicleRequest,UpdateVehicleRequest,MarkVehicleSoldRequest,UpdateTransactionRequest,RevertVehicleSoldRequest,StoreLeadRequest,UpdateLeadRequest,UpdateSettingsRequest,UpdatePasswordRequest}.php`
  - `app/Notifications/NewLeadWebPushNotification.php`
  - `app/Console/Commands/ResetOwnerPasswordCommand.php`
  - `database/migrations/*` (6 domain tables + partial unique index + webpush + queue/sessions)
  - `database/seeders/{ProductionSeeder,DemoSeeder,DatabaseSeeder}.php`
  - `routes/web.php`
  - `resources/views/app.blade.php`
- **Frontend (`resources/js/`):**
  - `resources/js/app.tsx` (Inertia entrypoint)
  - `resources/js/hooks/{useWishlist,useAdminDarkMode}.ts`
  - `resources/js/components/shared/FlashToaster.tsx`
  - `resources/js/layouts/{CustomerLayout,AdminLayout}.tsx`
  - `resources/js/pages/customer/{HomeCatalogPage,VehicleDetailPage,SoldGalleryPage}.tsx`
  - `resources/js/pages/admin/{AdminLoginPage,AdminDashboardPage,AdminInventoryPage,AdminVehicleDetailPage,AdminLeadsPage,AdminAnalyticsPage,AdminSettingsPage}.tsx`
  - `resources/js/components/**`, `resources/js/lib/{format,imageUpload,pwa}.ts`, `resources/js/types/showroom.ts`
  - *(Retired & deleted in Task 8)*: `ShowroomContext.tsx`, `showroomReducer.ts`, `showroomReducer.test.ts`
- **Tests & Ops:**
  - `tests/Feature/{PublicCatalogPrivacyTest,AdminAuthTest,InventoryAndPhotoTest,SaleLifecycleTest,LeadSubmissionAndPushTest}.php`
  - `deploy/{nginx.conf,mobilbagus-queue.service,backup.sh}`
  - `AGENTS.md`

---

## Phase 1: Foundation, PostgreSQL & Owner Auth

### Task 1: Git Baseline, PHP PostgreSQL Extension & Laravel 12 + Inertia React Scaffold

**Files:**
- Create: `.git/` (baseline commit of existing React prototype)
- Create: Laravel 12 skeleton files (`artisan`, `bootstrap/`, `config/`, `composer.json`, `routes/web.php`, `resources/views/app.blade.php`, `app/Http/Middleware/HandleInertiaRequests.php`)
- Modify: `vite.config.ts`, `package.json`, `tsconfig.json`, `.gitignore`, `.env.example`
- Move: `src/**` -> `resources/js/**` (preserving `public/` PWA assets: `manifest.webmanifest`, `sw.js`, `icons/`, `mobilbagus-logo.png`, `cars/`)

**Interfaces:**
- Produces:
  - Working Laravel 12 + Inertia React + Tailwind v4 dev/build pipeline (`npm run build`, `php artisan test`)
  - `HandleInertiaRequests::share(Request $request): array` returning `{ auth: { user }, settings, navCounts, flash, vapidPublicKey }`
  - `resources/views/app.blade.php` accepting optional `$og = ['title', 'description', 'image', 'url']`

- [ ] **Step 1: Initialize Git and commit clean prototype baseline**
  Run `git init && git add -A && git commit -m "chore: baseline React prototype before Laravel + Inertia migration"`.
  Expected: clean `git status` with 1 baseline commit.

- [ ] **Step 2: Enable `pdo_pgsql` and `pgsql` in local `php.ini` and verify PostgreSQL connection**
  Locate active `php.ini` (`php --ini`), uncomment `extension=pdo_pgsql` and `extension=pgsql`, and create local databases `mobilbagus` and `mobilbagus_test` via `psql`.
  Run: `php -m | Select-String pgsql`
  Expected: both `pdo_pgsql` and `pgsql` appear.

- [ ] **Step 3: Scaffold Laravel 12 into a temp folder and merge cleanly into `d:\bagus`**
  Install `laravel/laravel` (`^12.0`), `inertiajs/inertia-laravel`, and `laravel-notification-channels/webpush` via Composer; install `@inertiajs/react` and `laravel-vite-plugin` via npm; uninstall `react-router-dom` only after Task 8 completes (keep temporarily during phased migration or replace cleanly from Task 4 onward). Preserve all files in `public/` (`manifest.webmanifest`, `sw.js`, `icons/`, `mobilbagus-logo.png`, `cars/`) and `docs/`.

- [ ] **Step 4: Configure Vite, TypeScript, Tailwind v4, and `resources/views/app.blade.php`**
  Configure `vite.config.ts` with `laravel({ input: ['resources/css/app.css', 'resources/js/app.tsx'], refresh: true })`, `react()`, `tailwindcss()`, and `@` alias to `resources/js`. Configure `resources/views/app.blade.php` with PWA meta tags, Inter + Plus Jakarta Sans fonts, dynamic OpenGraph block (`@if(!empty($og))`), `@viteReactRefresh`, `@inertiaHead`, and `@inertia`.

- [ ] **Step 5: Configure `.env`, `.env.example`, and `phpunit.xml` for PostgreSQL**
  Set `DB_CONNECTION=pgsql`, `QUEUE_CONNECTION=database`, `SESSION_DRIVER=database`, `FILESYSTEM_DISK=public`, and `phpunit.xml` pointing to `DB_DATABASE=mobilbagus_test`.

- [ ] **Step 6: Verify scaffold boots and builds**
  Run: `php artisan about` and `php artisan test`
  Expected: Laravel 12 reports `pgsql` driver healthy and default test suite passes.

- [ ] **Step 7: Commit**
  `git add -A && git commit -m "chore: scaffold Laravel 12 + Inertia React + PostgreSQL 1-repo monolith"`

---

### Task 2: PostgreSQL Migrations, PHP Enums, Eloquent Models & Seeders

**Files:**
- Create: `app/Enums/{VehicleStatus,BodyType,TransmissionType,FuelType,TaxStatus,PaymentMethod,CreditInsuranceType,LeadSource,LeadStage,UserRole}.php`
- Create: `database/migrations/2026_12_11_000001_update_users_add_role_and_active.php`
- Create: `database/migrations/2026_12_11_000002_create_vehicles_table.php`
- Create: `database/migrations/2026_12_11_000003_create_vehicle_photos_table.php`
- Create: `database/migrations/2026_12_11_000004_create_leads_table.php`
- Create: `database/migrations/2026_12_11_000005_create_sale_transactions_table.php`
- Create: `database/migrations/2026_12_11_000006_create_showroom_settings_table.php`
- Create: `app/Models/{User,Vehicle,VehiclePhoto,Lead,SaleTransaction,ShowroomSetting}.php`
- Create: `database/seeders/{ProductionSeeder,DemoSeeder}.php`
- Create: `database/factories/{VehicleFactory,LeadFactory,SaleTransactionFactory}.php`
- Test: `tests/Feature/DatabaseSchemaInvariantTest.php`

**Interfaces:**
- Produces:
  - `User::canViewFinancialCosts(): bool` (`owner` | `finance`), `User` uses `HasPushSubscriptions`
  - `Vehicle` relations: `photos()` (ordered by `sort_order`), `leads()`, `transactions()`, `activeTransaction()` (`hasOne` scoped `active()`); computed `daysInShowroom(): int` from `acquired_at` / `sold_at`
  - `SaleTransaction::scopeActive(Builder $query): Builder` (`whereNull('voided_at')`)
  - `ShowroomSetting::current(): ShowroomSetting` (cached under `showroom.settings`) & `ShowroomSetting::clearCache(): void`

- [ ] **Step 1: Write failing schema invariant test in `tests/Feature/DatabaseSchemaInvariantTest.php`**
  ```php
  public function test_partial_unique_index_prevents_two_active_sales_but_allows_resell_after_void(): void
  // 1. Insert active SaleTransaction for vehicle -> succeeds
  // 2. Insert second active SaleTransaction for same vehicle -> throws QueryException (unique violation)
  // 3. Set voided_at = now() on first transaction -> inserting new active SaleTransaction for same vehicle succeeds
  ```
  Plus test `ShowroomSetting::current()` returns cached singleton and clears on update, and `Vehicle::daysInShowroom()` computes dynamically from `acquired_at`.

- [ ] **Step 2: Run test to verify it fails**
  Run: `php artisan test tests/Feature/DatabaseSchemaInvariantTest.php`
  Expected: FAIL (tables/models missing).

- [ ] **Step 3: Create PHP Enums, 6 domain migrations (+ publish webpush migration), and Eloquent models**
  In `create_sale_transactions_table`: include raw Postgres statement:
  `DB::statement('CREATE UNIQUE INDEX sale_transactions_active_vehicle_unique ON sale_transactions (vehicle_id) WHERE voided_at IS NULL');`
  And `DB::statement('DROP INDEX IF EXISTS sale_transactions_active_vehicle_unique');` in `down()`.
  Add all indexes locked in Engineering Review Section 3.

- [ ] **Step 4: Implement `ProductionSeeder` and `DemoSeeder`**
  - `ProductionSeeder`: reads `OWNER_NAME`, `OWNER_EMAIL`, `OWNER_PASSWORD` from env (throws if `OWNER_PASSWORD` missing in `production` env), upserts single `owner` user + official MOBILBAGUS Padang `showroom_settings` row (`Jl. Belanti Raya No. 5, Padang, Sumatera Barat`, PIC `Putra`, WA `0812-6718-086` / `628126718086`).
  - `DemoSeeder`: seeds the 18 vehicles, photos, leads, and transactions mirroring `seedData.ts` (never invoked by `ProductionSeeder`).

- [ ] **Step 5: Run migrations and tests to verify pass**
  Run: `php artisan migrate:fresh --seed --seeder=ProductionSeeder && php artisan test tests/Feature/DatabaseSchemaInvariantTest.php`
  Expected: PASS.

- [ ] **Step 6: Commit**
  `git add -A && git commit -m "feat: add PostgreSQL schema, audit-safe partial unique index, models, and seeders"`

---

### Task 3: Owner Session Auth, Active-User Guard, CLI Password Reset & `AdminLoginPage`

**Files:**
- Create: `app/Http/Middleware/EnsureUserIsActive.php`
- Create: `app/Http/Controllers/Admin/AuthController.php`
- Create: `app/Http/Requests/UpdatePasswordRequest.php`
- Create: `app/Console/Commands/ResetOwnerPasswordCommand.php`
- Create: `resources/js/pages/admin/AdminLoginPage.tsx`
- Modify: `bootstrap/app.php` (register middleware alias `active` & redirect guest `/admin/*` to `/admin/login`), `routes/web.php`
- Test: `tests/Feature/AdminAuthTest.php`

**Interfaces:**
- Consumes: `User` model (`role`, `is_active`, `HasPushSubscriptions`)
- Produces:
  - Routes: `GET /admin/login`, `POST /admin/login` (throttled), `POST /admin/logout`, `PUT /admin/password`
  - Artisan command: `php artisan showroom:reset-owner-password {email?} {--password=}`

- [ ] **Step 1: Write failing tests in `tests/Feature/AdminAuthTest.php`**
  Cover:
  1. `test_guest_is_redirected_to_admin_login_on_admin_routes`
  2. `test_owner_login_sets_persistent_remember_cookie_and_redirects_to_admin`
  3. `test_inactive_user_cannot_login_or_access_admin`
  4. `test_owner_can_update_password_with_valid_current_password_and_fails_with_wrong_current`
  5. `test_logout_invalidates_session_and_deletes_matching_push_subscription_endpoint`
  6. `test_artisan_command_resets_owner_password`

- [ ] **Step 2: Run test to verify it fails**
  Run: `php artisan test tests/Feature/AdminAuthTest.php`
  Expected: FAIL.

- [ ] **Step 3: Implement `EnsureUserIsActive`, `AuthController`, `UpdatePasswordRequest`, `ResetOwnerPasswordCommand`, and `AdminLoginPage.tsx`**
  - `AuthController@login`: `Auth::attempt(['email' => ..., 'password' => ..., 'is_active' => true], true)` (`remember = true` default for persistent Admin PWA deep-links).
  - `AuthController@logout`: if `$request->input('push_endpoint')` is present, delete that subscription for `$request->user()` before `Auth::logout()` + session invalidate/regenerateToken.
  - `AdminLoginPage.tsx`: Obsidian (`#0D0D0F`) + Tailwind card matching existing brand design, using Inertia `useForm` (`email`, `password`).

- [ ] **Step 4: Run test to verify it passes**
  Run: `php artisan test tests/Feature/AdminAuthTest.php`
  Expected: PASS.

- [ ] **Step 5: Commit**
  `git add -A && git commit -m "feat: add persistent Owner session auth, active guard, login page, and CLI password reset"`

---

## Phase 2: Customer Showroom & Public Lead Capture

### Task 4: Public Data Mapper (`PublicVehicleData`) & 3 Customer Inertia Pages

**Files:**
- Create: `app/Data/PublicVehicleData.php`
- Create: `app/Http/Controllers/Customer/CatalogController.php`
- Create: `resources/js/hooks/useWishlist.ts`
- Create: `resources/js/components/shared/FlashToaster.tsx`
- Modify: `resources/js/layouts/CustomerLayout.tsx`, `resources/js/pages/customer/{HomeCatalogPage,VehicleDetailPage,SoldGalleryPage}.tsx`, `resources/js/components/shared/AppModeSwitcher.tsx`, `routes/web.php`
- Test: `tests/Feature/PublicCatalogPrivacyTest.php`

**Interfaces:**
- Consumes: `Vehicle`, `SaleTransaction::active()`, `ShowroomSetting::current()`, `HandleInertiaRequests` shared props
- Produces:
  - `PublicVehicleData::fromModel(Vehicle $vehicle): array` — structurally omits `purchaseCost`, `reconditioningCost`, `netMargin`, `buyerPhone`; sets `priceCash: null` when `status === SOLD`; includes `buyerName`, `buyerQuote`, `soldAt` for `SOLD` units; resolves photo URLs via `Storage::url()` (with static `/cars/` fallback for seeded paths)
  - Routes: `GET /`, `GET /mobil/{slug}`, `GET /terjual`

- [ ] **Step 1: Write failing tests in `tests/Feature/PublicCatalogPrivacyTest.php`**
  Cover:
  1. `test_home_catalog_never_leaks_financial_costs_even_when_owner_is_logged_in` (asserts `purchaseCost`, `reconditioningCost`, `netMargin`, `buyerPhone` absent in Inertia props JSON)
  2. `test_sold_vehicle_detail_hides_price_in_props_and_opengraph_and_keeps_buyer_quote` (asserts `priceCash === null`, `dealPrice` absent, OpenGraph description omits price)
  3. `test_sold_gallery_caps_results_at_30_latest_active_sold_vehicles_and_omits_voided_sales`
  4. `test_vehicle_detail_increments_click_count_once_per_session_and_ignores_bot_user_agents` (test normal UA twice -> count = 1; test `WhatsApp/2.23` and `Googlebot` -> count unchanged)

- [ ] **Step 2: Run test to verify it fails**
  Run: `php artisan test tests/Feature/PublicCatalogPrivacyTest.php`
  Expected: FAIL.

- [ ] **Step 3: Implement `PublicVehicleData` and `CatalogController`**
  - Eager load `photos` (`with('photos')`) on `index`, `show`, `sold`; eager load `activeTransaction` on `show` and `sold`.
  - In `show(Request $request, string $slug)`: check bot User-Agent regex (`WhatsApp|facebookexternalhit|Googlebot|bingbot|bot|crawler|spider/i`) & `session()->get('viewed_vehicles', [])`; increment atomically with `Vehicle::whereKey($vehicle->id)->increment('click_count')` (`timestamps = false` / direct query increment). Pass `$og` to `Inertia::render(...)->withViewData(['og' => ...])`.

- [ ] **Step 4: Migrate `CustomerLayout` and the 3 Customer React pages from `react-router-dom` + `ShowroomContext` to Inertia**
  - Replace `Link`/`NavLink`/`useNavigate`/`useLocation` with `@inertiajs/react` `Link`/`router`/`usePage`.
  - Render `<AppModeSwitcher />` in `CustomerLayout` **only** when `Boolean(auth.user)`.
  - Wire `useWishlist()` (`localStorage`) for wishlist badge & `/?wishlist=1` filter.
  - In `HomeCatalogPage` and `VehicleDetailPage`: prioritize `vehicle.creditInstallment` / `vehicle.creditMinDp` when present, falling back to `calculateCreditEstimate()`.
  - In `VehicleDetailPage`: when `vehicle.status === 'SOLD'`, hide the price block completely and show the `SOLD` status + testimonial + "Cari Unit Serupa" CTA.
  - Mount `<FlashToaster />` in `CustomerLayout`.

- [ ] **Step 5: Run tests and TypeScript check**
  Run: `php artisan test tests/Feature/PublicCatalogPrivacyTest.php`
  Expected: PASS.

- [ ] **Step 6: Commit**
  `git add -A && git commit -m "feat: migrate customer showroom pages to Inertia with strict public privacy and OpenGraph"`

---

### Task 5: Public Inquiry & Test Drive Submission + Queued VAPID Web Push

**Files:**
- Create: `app/Http/Requests/{StoreInquiryRequest,StoreTestDriveRequest}.php`
- Create: `app/Notifications/NewLeadWebPushNotification.php`
- Create: `app/Http/Controllers/Customer/LeadSubmissionController.php`
- Modify: `resources/js/components/shared/AdminInquiryModal.tsx`, `resources/js/pages/customer/VehicleDetailPage.tsx`, `routes/web.php`
- Test: `tests/Feature/LeadSubmissionAndPushTest.php`

**Interfaces:**
- Consumes: `Lead`, `User` (`HasPushSubscriptions`), `Vehicle`
- Produces:
  - Routes: `POST /inquiries` (throttle `5,1`), `POST /test-drives` (throttle `5,1`)
  - `NewLeadWebPushNotification(Lead $lead)` implementing `ShouldQueue` (`$tries = 3`, `$backoff = [10, 60]`), payload `{ title, body, url: '/admin/leads', icon: '/icons/icon-192.png' }`

- [ ] **Step 1: Write failing tests in `tests/Feature/LeadSubmissionAndPushTest.php`**
  Cover:
  1. `test_inquiry_creates_lead_and_queues_webpush_notification_to_active_owner` (`Notification::fake()`)
  2. `test_nego_inquiry_saves_offer_price_and_source_form_nego`
  3. `test_test_drive_creates_lead_with_source_test_drive_and_stage_visit_scheduled`
  4. `test_invalid_indonesian_phone_number_fails_validation`
  5. `test_public_submission_endpoints_rate_limit_after_5_requests_per_minute` (6th request returns `429`)

- [ ] **Step 2: Run test to verify it fails**
  Run: `php artisan test tests/Feature/LeadSubmissionAndPushTest.php`
  Expected: FAIL.

- [ ] **Step 3: Implement FormRequests, `NewLeadWebPushNotification`, and `LeadSubmissionController`**
  - Validate Indonesian phone pattern (`/^(?:\+?62|0)8[1-9][0-9]{6,11}$/` after stripping spaces/hyphens).
  - Dispatch `Notification::send(User::where('is_active', true)->get(), new NewLeadWebPushNotification($lead))` inside `DB::afterCommit(...)` so a push queue/network issue never fails customer submission.
  - Update `AdminInquiryModal.tsx` and `VehicleDetailPage.tsx` (Test Drive & Nego modals) to submit via Inertia `useForm` with disabled buttons while `processing` and server validation error display.

- [ ] **Step 4: Run test to verify it passes**
  Run: `php artisan test tests/Feature/LeadSubmissionAndPushTest.php`
  Expected: PASS.

- [ ] **Step 5: Commit**
  `git add -A && git commit -m "feat: add throttled public lead/test-drive endpoints and queued VAPID Web Push"`

---

## Phase 3: Admin Panel Pemilik (Inventory, Sales Lifecycle, Leads, Analytics, Settings)

### Task 6: Admin Layout, Inventory CRUD, 6-Photo Storage Sync & Soft-Delete

**Files:**
- Create: `app/Data/AdminVehicleData.php`
- Create: `app/Actions/Inventory/SyncVehiclePhotosAction.php`
- Create: `app/Http/Requests/{StoreVehicleRequest,UpdateVehicleRequest}.php`
- Create: `app/Http/Controllers/Admin/InventoryController.php`
- Create: `resources/js/hooks/useAdminDarkMode.ts`
- Modify: `resources/js/layouts/AdminLayout.tsx`, `resources/js/pages/admin/{AdminInventoryPage,AdminVehicleDetailPage}.tsx`, `resources/js/components/admin/VehicleActionModals.tsx`, `routes/web.php`
- Test: `tests/Feature/InventoryAndPhotoTest.php`

**Interfaces:**
- Consumes: `Vehicle`, `VehiclePhoto`, `Storage::disk('public')`, `EnsureUserIsActive`
- Produces:
  - `AdminVehicleData::fromModel(Vehicle $vehicle, User $viewer): array` (includes `purchaseCost`/`reconditioningCost`/`activeTransaction` only when `$viewer->canViewFinancialCosts()`)
  - `SyncVehiclePhotosAction::execute(Vehicle $vehicle, array $keptPhotoIds, array $newFiles, ?int $primaryPhotoIndexOrId): void`
  - Routes: `GET /admin/inventory`, `GET /admin/inventory/{vehicle}`, `POST /admin/inventory`, `PUT /admin/inventory/{vehicle}`, `PATCH /admin/inventory/{vehicle}/status`, `DELETE /admin/inventory/{vehicle}`

- [ ] **Step 1: Write failing tests in `tests/Feature/InventoryAndPhotoTest.php`**
  Cover (`Storage::fake('public')`):
  1. `test_owner_can_create_vehicle_with_up_to_6_photos_and_optional_catalog_specs_and_credit_fields`
  2. `test_upload_rejects_more_than_6_photos_or_non_image_file`
  3. `test_update_vehicle_via_post_method_spoofing_adds_reorders_cover_and_deletes_removed_files_from_storage`
  4. `test_status_change_rejects_sold_vehicle`
  5. `test_soft_delete_succeeds_for_active_vehicle_preserving_files_and_rejects_sold_vehicle`

- [ ] **Step 2: Run test to verify it fails**
  Run: `php artisan test tests/Feature/InventoryAndPhotoTest.php`
  Expected: FAIL.

- [ ] **Step 3: Implement `AdminVehicleData`, `SyncVehiclePhotosAction`, FormRequests, and `InventoryController`**
  - In `SyncVehiclePhotosAction`: enforce `count($keptPhotoIds) + count($newFiles) <= 6`; store new uploads to `vehicles/{vehicle->id}/`; inside `DB::transaction()` update `vehicle_photos` & `sort_order` (putting chosen primary photo at `sort_order = 0`); catch cleans up newly written files; delete removed old files strictly inside `DB::afterCommit()`.
  - Auto-generate unique `code` (`MB-YYYY-NNN`) and unique `slug` on create.

- [ ] **Step 4: Migrate `AdminLayout`, `AdminInventoryPage`, `AdminVehicleDetailPage`, and `VehicleFormModal` to Inertia**
  - `AdminLayout`: use `@inertiajs/react` `Link` + `usePage().url` + `navCounts` + `useAdminDarkMode()` + `<FlashToaster />`.
  - `VehicleFormModal`:
    - Step 1: keep core fields intact + add collapsible **"Detail Katalog (Opsional)"** (`bodyType`, `fuelType`, `mileageKm`, `color`, `plateCode`, `plateRegion`, `taxExpiry`, `featured`, `highlights`, `description`).
    - Step 3: add **"Jadikan Utama"** button on photo thumbnails; compress picked `File`s to WebP/JPEG `Blob`/`File` before submitting via `router.post(..., { _method: 'put', ... }, { forceFormData: true })` on edit.
  - `AdminVehicleDetailPage`: add **"Hapus Unit"** button + confirmation modal for non-`SOLD` units.

- [ ] **Step 5: Run tests to verify pass**
  Run: `php artisan test tests/Feature/InventoryAndPhotoTest.php`
  Expected: PASS.

- [ ] **Step 6: Commit**
  `git add -A && git commit -m "feat: implement admin inventory CRUD, atomic 6-photo storage sync, and soft delete"`

---

### Task 7: Audit-Safe Sale Lifecycle (`Mark Sold`, `Edit`, `Revert`) & Dashboard + CSV

**Files:**
- Create: `app/Actions/Inventory/{MarkVehicleSoldAction,RevertVehicleSoldAction,UpdateTransactionAction}.php`
- Create: `app/Http/Requests/{MarkVehicleSoldRequest,UpdateTransactionRequest,RevertVehicleSoldRequest}.php`
- Create: `app/Http/Controllers/Admin/{TransactionController,DashboardController}.php`
- Modify: `app/Http/Controllers/Admin/InventoryController.php` (wire `markSold` & `revertSold`), `resources/js/pages/admin/{AdminDashboardPage,AdminVehicleDetailPage}.tsx`, `resources/js/components/admin/VehicleActionModals.tsx`, `routes/web.php`
- Test: `tests/Feature/SaleLifecycleTest.php`

**Interfaces:**
- Consumes: `Vehicle`, `SaleTransaction::active()`, `AdminVehicleData`
- Produces:
  - `MarkVehicleSoldAction::execute(Vehicle $vehicle, array $data): SaleTransaction`
  - `UpdateTransactionAction::execute(SaleTransaction $transaction, array $data): SaleTransaction`
  - `RevertVehicleSoldAction::execute(Vehicle $vehicle, string $reason): SaleTransaction`
  - Routes: `POST /admin/inventory/{vehicle}/sold`, `POST /admin/inventory/{vehicle}/revert-sold`, `PATCH /admin/transactions/{transaction}`, `GET /admin`, `GET /admin/transactions/export`

- [ ] **Step 1: Write failing tests in `tests/Feature/SaleLifecycleTest.php`**
  Cover:
  1. `test_mark_sold_creates_active_transaction_calculates_margin_and_preserves_original_price_cash`
  2. `test_duplicate_mark_sold_on_already_sold_vehicle_returns_clean_error_without_500`
  3. `test_update_transaction_recalculates_net_margin_and_rejects_voided_transaction`
  4. `test_revert_sold_voids_transaction_with_reason_restores_ready_and_allows_reselling_same_vehicle`
  5. `test_dashboard_kpis_and_csv_export_exclude_voided_transactions`

- [ ] **Step 2: Run test to verify it fails**
  Run: `php artisan test tests/Feature/SaleLifecycleTest.php`
  Expected: FAIL.

- [ ] **Step 3: Implement the 3 transactional Actions, FormRequests, `TransactionController`, and `DashboardController`**
  - `MarkVehicleSoldAction` & `RevertVehicleSoldAction`: `DB::transaction()` + `Vehicle::whereKey($vehicle->id)->lockForUpdate()->firstOrFail()`. Never overwrite `vehicles.price_cash` on `markSold`.
  - `DashboardController@index`: aggregate KPIs & payment breakdown via `SaleTransaction::active()` in PostgreSQL; pass active transactions grouped/ordered by `sold_at desc`.
  - `DashboardController@exportCsv`: stream UTF-8 CSV of `SaleTransaction::active()` (including HPP/Rekondisi/Net Margin only when `$request->user()->canViewFinancialCosts()`).

- [ ] **Step 4: Migrate `AdminDashboardPage`, `VehicleSaleModal`, and add Edit Transaction & Batalkan SOLD modals**
  - Wire CSV download button directly to `/admin/transactions/export`.
  - Add **Edit Transaksi** modal and **Batalkan SOLD** confirmation modal (requiring `void_reason`) accessible from `AdminVehicleDetailPage` (when `SOLD`) and expanded transaction rows in `AdminDashboardPage`.

- [ ] **Step 5: Run tests to verify pass**
  Run: `php artisan test tests/Feature/SaleLifecycleTest.php`
  Expected: PASS.

- [ ] **Step 6: Commit**
  `git add -A && git commit -m "feat: add audit-safe mark/edit/revert sale lifecycle, real PostgreSQL dashboard KPIs, and CSV export"`

---

### Task 8: Admin Leads CRM, Real Analytics, Settings + VAPID Push Subscription & Retire Prototype Store

**Files:**
- Create: `app/Http/Requests/{StoreLeadRequest,UpdateLeadRequest,UpdateSettingsRequest}.php`
- Create: `app/Http/Controllers/Admin/{LeadController,AnalyticsController,SettingController,PushSubscriptionController}.php`
- Modify: `resources/js/pages/admin/{AdminLeadsPage,AdminAnalyticsPage,AdminSettingsPage}.tsx`, `resources/js/lib/{pwa,format}.ts`, `resources/js/lib/{pwa,format}.test.ts`, `package.json`, `routes/web.php`
- Delete: `resources/js/store/ShowroomContext.tsx`, `resources/js/store/showroomReducer.ts`, `resources/js/store/showroomReducer.test.ts`
- Test: `tests/Feature/AdminLeadsAnalyticsSettingsTest.php`

**Interfaces:**
- Consumes: `Lead`, `Vehicle`, `SaleTransaction::active()`, `ShowroomSetting`, `User` (`HasPushSubscriptions`)
- Produces:
  - Routes: `GET/POST /admin/leads`, `PATCH /admin/leads/{lead}`, `GET /admin/analitik`, `GET/PUT /admin/settings`, `POST/DELETE /admin/push-subscriptions`, `POST /admin/push-subscriptions/test`

- [ ] **Step 1: Write failing tests in `tests/Feature/AdminLeadsAnalyticsSettingsTest.php`**
  Cover:
  1. `test_owner_can_create_manual_lead_and_update_lead_stage_and_notes`
  2. `test_leads_index_returns_at_most_200_latest_leads`
  3. `test_analytics_ranks_vehicles_by_real_click_count_and_excludes_voided_transactions_from_top_models`
  4. `test_settings_update_persists_and_invalidates_showroom_settings_cache`
  5. `test_push_subscription_store_delete_and_test_push_does_not_create_fake_lead`

- [ ] **Step 2: Run test to verify it fails**
  Run: `php artisan test tests/Feature/AdminLeadsAnalyticsSettingsTest.php`
  Expected: FAIL.

- [ ] **Step 3: Implement `LeadController`, `AnalyticsController`, `SettingController`, and `PushSubscriptionController`**
  - `AnalyticsController@index`: query real `vehicles.click_count > 0` top 6, `leads` grouped by `source`, and `SaleTransaction::active()` avg `days_to_sell` + top-selling model ranking.
  - `PushSubscriptionController@store`: call `$request->user()->updatePushSubscription($endpoint, $publicKey, $authToken, $contentEncoding)`.
  - `PushSubscriptionController@sendTest`: dispatch test push notification directly to `$request->user()` without touching `leads`.

- [ ] **Step 4: Migrate `AdminLeadsPage`, `AdminAnalyticsPage`, `AdminSettingsPage`, update `pwa.ts` & `format.ts`, and retire prototype store**
  - `AdminSettingsPage`: remove *"Reset Data Prototype"*; add **"Akun & Keamanan"** section with **Ganti Password** modal (`PUT /admin/password`) and **Keluar / Logout** (`POST /admin/logout`, unsubscribing current device push endpoint first).
  - `lib/pwa.ts`: add `subscribeAdminPush(vapidPublicKey)` & `getCurrentPushEndpoint()` using `registration.pushManager.subscribe(...)` and posting to `/admin/push-subscriptions`.
  - `lib/format.ts`: fix `daysUntil()` default `referenceIso` to `new Date().toISOString().slice(0, 10)` and update `format.test.ts`.
  - Delete `ShowroomContext.tsx`, `showroomReducer.ts`, `showroomReducer.test.ts`; remove `react-router-dom` from `package.json`.

- [ ] **Step 5: Run backend tests, frontend tests, and production Vite build**
  Run: `php artisan test && npm test && npm run build`
  Expected: All PHPUnit Feature tests, Vitest unit tests, and `tsc --noEmit && vite build` PASS with 0 errors.

- [ ] **Step 6: Commit**
  `git add -A && git commit -m "feat: migrate leads, real analytics, settings, VAPID push, and retire prototype localStorage store"`

---

## Phase 4: VPS Deployment Readiness & Final Verification

### Task 9: VPS Deployment Templates, Daily Backup Script & Project Guide (`AGENTS.md`)

**Files:**
- Create: `deploy/nginx.conf`
- Create: `deploy/mobilbagus-queue.service`
- Create: `deploy/backup.sh`
- Create: `AGENTS.md`

**Interfaces:**
- Produces:
  - Ready-to-use Linux VPS Nginx config (`client_max_body_size 35M`, HTTPS/Certbot hooks, `/storage` alias, PHP-FPM 8.2+)
  - Systemd unit for `php artisan queue:work database --sleep=3 --tries=3`
  - Daily cron script (`pg_dump` + `tar` of `storage/app/public/vehicles` + 30-day retention + optional `rclone copy` offsite line)
  - Concise `AGENTS.md` documenting local run commands, testing commands, ADRs, and key invariants for future sessions

- [ ] **Step 1: Author `deploy/nginx.conf`, `deploy/mobilbagus-queue.service`, `deploy/backup.sh`, and `AGENTS.md`**
  Include exact PHP overrides (`upload_max_filesize=8M`, `post_max_size=35M`), `php artisan storage:link` note, and `php artisan showroom:reset-owner-password` recovery reference.

- [ ] **Step 2: Run full end-to-end verification suite**
  Run: `php artisan test && npm test && npm run build`
  Expected: 100% tests pass and Vite production manifest builds cleanly in `public/build/`.

- [ ] **Step 3: Smoke-test production seeder cleanly against fresh DB**
  Run: `php artisan migrate:fresh --seed --seeder=ProductionSeeder`
  Expected: Exactly 1 `owner` user, 1 `showroom_settings` row, 0 dummy vehicles/leads/transactions.

- [ ] **Step 4: Commit**
  `git add -A && git commit -m "chore: add VPS deployment templates, backup script, and AGENTS.md"`

---

## Self-Review Checklist (Completed 2026-12-11)

- **Spec coverage:** All 10 goals, 6 domain tables, partial unique index, 9 actual pages + `/admin/login`, OpenGraph, `click_count`, manual credit fields, `Mark/Edit/Revert SOLD`, hidden `SOLD` public price, VAPID Web Push, CLI password reset, and VPS deployment/backup are mapped 1-to-1 to Tasks 1–9.
- **Engineering review coverage:** All 9 findings (including `PublicVehicleData` vs `AdminVehicleData`, `POST`+`_method=put` multipart upload, `lockForUpdate()`, `DB::afterCommit` photo cleanup, `SaleTransaction::active()`, `client_max_body_size 35M`, bot-filtered session-deduped `click_count`, and network-only `sw.js`) are explicitly wired into their owning tasks and Feature tests.
- **Type & interface consistency:** Method names (`PublicVehicleData::fromModel`, `AdminVehicleData::fromModel`, `SaleTransaction::active`, `ShowroomSetting::current`, `SyncVehiclePhotosAction::execute`, `MarkVehicleSoldAction::execute`, `RevertVehicleSoldAction::execute`) match across every consuming and producing task.
