# AGENTS.md — MOBILBAGUS Padang

## Architecture Overview
- **Single-repo monolith**: Laravel 12 + Inertia React 19 + TypeScript + Tailwind CSS v4 + PostgreSQL 17.
- **Surfaces (9 pages + admin login)**:
  - Public (`resources/js/pages/customer/`): `HomeCatalogPage` (`/`), `VehicleDetailPage` (`/mobil/{slug}`), `SoldGalleryPage` (`/terjual`).
  - Admin PWA (`resources/js/pages/admin/`): `AdminLoginPage` (`/admin/login`), `AdminDashboardPage` (`/admin`), `AdminInventoryPage` (`/admin/inventory`), `AdminVehicleDetailPage` (`/admin/inventory/{id}`), `AdminLeadsPage` (`/admin/leads`), `AdminAnalyticsPage` (`/admin/analitik`), `AdminSettingsPage` (`/admin/settings`).
- **Key Docs & ADRs**:
  - Spec: `docs/superpowers/specs/2026-12-11-mobilbagus-laravel-inertia-postgres-design.md`
  - ADRs: `docs/adr/README.md` (`0001` monolith, `0002` Postgres schema & sales, `0003` auth & privacy, `0004` single-VPS storage & queue).

## Local Development & Verification
- **Run locally**: `php artisan serve` + `npm run dev` (or `composer dev` for server, queue listener, pail, and Vite).
- **PHP tests (PostgreSQL)**: `php artisan test`
- **Frontend tests**: `npm test` (Vitest)
- **Typecheck + production bundle**: `npm run build` (`tsc --noEmit && vite build`)
- **Code style**: `vendor/bin/pint --dirty --test`

## Critical Invariants (Never Break)
1. **Strict public/admin DTO split**: Never pass raw Eloquent `Vehicle` models to Inertia. Public routes must use `App\Data\PublicVehicleData` (which omits `purchaseCost`, `reconditioningCost`, `netMargin`, `dealPrice`, `buyerPhone`, and `clickCount`, and nulls `priceCash` + `credit*` when status is `SOLD`, while preserving `buyerName` + `buyerQuote` for sold testimonials); admin routes use `App\Data\AdminVehicleData`.
2. **Active sales scope everywhere**: Always filter sales via `SaleTransaction::active()` (`WHERE voided_at IS NULL`) in KPIs, analytics, CSV exports, and `Vehicle::activeTransaction()`. Never delete `sale_transactions` rows; voided rows remain for audit while Postgres partial unique index `sale_transactions_active_vehicle_unique` enforces at most one active sale per vehicle.
3. **Atomic SOLD state transitions**: `App\Actions\Inventory\MarkVehicleSoldAction` and `RevertVehicleSoldAction` must run inside `DB::transaction` with pessimistic `lockForUpdate()`. Never overwrite `vehicles.price_cash` with `deal_price` when marking a unit `SOLD`.
4. **Multipart vehicle edits & photo cleanup**: Inertia/Laravel multipart updates must submit `POST` with `_method=put` (`forceFormData: true`). Physical photo deletions in `SyncVehiclePhotosAction` must run inside `DB::afterCommit()` (and soft-deleting a unit preserves its photo files).
5. **CSRF & Service Worker**: `resources/js/lib/pwa.ts` must read the `XSRF-TOKEN` cookie (sending `X-XSRF-TOKEN`) before falling back to `<meta name="csrf-token">` so long-lived Admin PWA sessions survive CSRF rotation. `public/sw.js` must stay strictly network pass-through (no HTML/API caching).
6. **Scoped admin dark mode**: `adminDarkMode` applies `.dark` only on the `AdminLayout` wrapper `<div>`, never on `<html>`, so public storefront pages always stay light.

## Operational & Deployment Commands
- **Storage symlink** (required for `/storage/vehicles/*`): `php artisan storage:link`
- **Generate VAPID keys** (for Admin PWA push notifications): `php artisan webpush:vapid`
- **Seed production baseline** (owner + singleton `showroom_settings` only):
  - Run `php artisan config:clear` first if `config:cache` is active before re-seeding `ProductionSeeder`.
  - `php artisan migrate --seed --seeder=ProductionSeeder`
- **Reset Owner password on VPS** (no SMTP dependency): `php artisan showroom:reset-owner-password`
- **VPS deployment templates**: `deploy/nginx.conf`, `deploy/mobilbagus-queue.service`, `deploy/backup.sh`.
