# Admin PWA & In-Web Inquiry Prototype Design

**Date:** 2026-11-27  
**Scope Size:** Small change (frontend-only prototype)

## Intent & Why
Avoid paid WhatsApp API/gateway costs and keep customer inquiries inside the showroom web app. Customers send inquiries directly on the website (no redirect to `wa.me`), messages appear in `/admin`, and the admin receives OS-level notifications via an installable Admin PWA before following up manually via WhatsApp.

## Goals, Non-Goals & Anti-Goals
- **Goals:**
  - Make `/admin` installable as a PWA (`manifest.webmanifest`, PWA icons, Service Worker).
  - Replace customer-side `wa.me` redirects with an in-web "Kirim Pesan ke Admin" flow (nama, no. WA, pesan, unit terkait) that creates a lead + notification in `ShowroomContext`.
  - Trigger real OS notifications via Service Worker `showNotification` when an inquiry arrives (same browser/device) plus a simulation button in `/admin/notifications`, with click-to-open `/admin/leads`.
  - Sync `localStorage` across tabs (`storage` event) so submitting an inquiry in a Customer tab updates an open Admin PWA window live.
  - Keep existing `wa.me` follow-up buttons inside `/admin/leads` and `/admin/test-drives` so admin can contact customers back via WhatsApp.
- **Non-Goals:**
  - No backend server, database, or real cross-device VAPID Web Push yet (deferred to production phase).
  - No 2-way live chat inside the web app.
  - No admin authentication yet.
- **Anti-Goals:**
  - Do not break existing customer catalog, vehicle detail, test-drive, or trade-in flows.
  - Do not mislead the user into thinking local Service Worker notifications work across different devices when closed (label prototype status clearly in Admin UI).

## Constraints
- Current app is a 100% static Vite + React SPA on Vercel (`ShowroomContext` backed by `localStorage`).
- Must work cleanly on `localhost` and HTTPS Vercel deploys without adding backend dependencies.
- Reuse existing `public/mobilbagus-logo.png` (or generated 192×192 / 512×512 PNG icons derived from it) and existing `CREATE_LEAD` / notification pipeline.

## Approaches Considered
1. **PWA + Real VAPID Web Push (Vercel Serverless API + light storage):** True cross-device background push, but requires backend endpoints, persistent storage, and VAPID env vars.
2. **Frontend-Only PWA + Local Notification Simulation (Chosen):** Zero backend/setup, fast to validate UX/installability/notification click flow on the current prototype; clear upgrade path to real VAPID later because `manifest.webmanifest`, `public/sw.js`, and the inquiry form structure carry over directly.

## Decided Design Details
- **PWA Assets & Registration:**
  - Add `public/manifest.webmanifest` (`start_url: "/admin"`, `scope: "/"`, `display: "standalone"`, theme `#0D0D0F`, icons `192x192` & `512x512`).
  - Add `public/sw.js` handling `install`, `activate`, `fetch` (network-first pass-through, no stale-cache traps), `push` (ready for future VAPID), and `notificationclick` (focus/open `/admin/leads` or `data.url`).
  - Add `<link rel="manifest">`, `theme-color`, and Apple PWA meta tags in `index.html`.
  - Add a small helper module `src/lib/pwa.ts` for registering `/sw.js`, capturing `beforeinstallprompt`, requesting `Notification` permission, and showing a notification via the active Service Worker.
- **Customer Inquiry Flow (No `wa.me` Redirect):**
  - Update inquiry modals in `HomeCatalogPage.tsx` and `VehicleDetailPage.tsx` to collect **Nama**, **No. WhatsApp** (required so admin can follow up via WA), and **Pesan** (prefilled, editable). Submitting dispatches `CREATE_LEAD` (`source: 'Website Chat'` or `'Website WA'`—keep type-compatible) and calls `showAdminNotification(...)` without `window.open('https://wa.me/...')`.
  - Update general contact buttons in `CustomerLayout.tsx` (desktop header + mobile drawer) and `AboutLocationPage.tsx` to open a reusable "Hubungi Admin" modal instead of redirecting directly to `wa.me`.
  - Display explicit WhatsApp contact number info (`WhatsApp: 0812-6718-086`) in the customer footer (`CustomerLayout.tsx`).
- **Admin PWA Controls & Live Sync:**
  - Add a compact PWA & Notification status card at the top of `AdminNotificationsPage.tsx` with:
    1. **Install Admin PWA** button (when `beforeinstallprompt` is available, or clear installed/browser-hint state).
    2. **Aktifkan Notifikasi** button (requests permission & shows granted/denied/unsupported status).
    3. **Simulasi Notifikasi Masuk** button (creates a demo notification or triggers OS notification immediately for testing).
    4. Short note explaining this prototype uses local Service Worker notifications and is ready to wire to VAPID server push later.
  - Add a `storage` event listener in `ShowroomContext.tsx` so leads submitted in a Customer tab appear immediately in an open Admin tab/PWA window.

## Left to the Builder
- Generating 192×192 and 512×512 PNG icons from `public/mobilbagus-logo.png` (or reusing appropriately sized PNGs).
- Exact copy/styling matching the existing Obsidian (`#0D0D0F`) + Tailwind UI primitives.
- Unit tests for `src/lib/pwa.ts` helper logic (graceful degradation when `Notification` or `serviceWorker` is unsupported).
