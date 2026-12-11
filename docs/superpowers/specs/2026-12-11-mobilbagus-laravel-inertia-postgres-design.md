# MOBILBAGUS Padang — Production Fullstack Architecture Design (Laravel 12 + Inertia.js React + PostgreSQL)

**Date:** 2026-12-11  
**Scope Size:** Full Project (Prototype-to-Production Migration)  
**Status:** Approved (2026-12-11)

---

## 1. Intent & Why

Aplikasi **MOBILBAGUS Padang** saat ini adalah prototipe frontend statis (React 19 + TypeScript + Vite 6 + Tailwind CSS v4) yang sudah dirampingkan menjadi **9 halaman inti** (3 halaman Customer Showroom + 6 halaman Admin Panel Pemilik + Admin PWA), namun seluruh data masih tersimpan di `localStorage` browser tanpa autentikasi maupun sinkronisasi lintas perangkat.

Target migrasi ini adalah membawa proyek ini langsung ke **operasional harian nyata tim MOBILBAGUS Padang** menggunakan pola **fullstack monolith Laravel 12 + Inertia.js (React) + PostgreSQL** dalam 1 repository:
- **Mempertahankan 100% tampilan UI React yang ada saat ini** (styling Tailwind v4, komponen, animasi Framer Motion, Recharts, layout Dynamic Island & Mobile Floating Dock, dark mode admin, dan PWA).
- **Menghilangkan boilerplate REST API, API client, CORS, dan sinkronisasi state client** — Controller Laravel mengirim `props` langsung ke halaman React melalui Inertia.js, form submit langsung memakai `useForm` Inertia + validasi Laravel standar, dan autentikasi memakai session standar Laravel.
- **Menegakkan keamanan produksi**: autentikasi akun Owner, data finansial (HPP, rekondisi, net margin, harga deal) tidak pernah terkirim ke halaman publik, transaksi *Mark as Sold* atomik yang tetap dapat dikoreksi/dibatalkan dengan jejak audit, penyimpanan foto nyata di `Laravel Storage`, dan notifikasi **VAPID Web Push** lintas perangkat ke Admin PWA.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals (Target Rilis Pertama / v1)
1. **Parity Penuh 9 Halaman Aktual di `src/` (+ 1 Halaman Login)**:
   - **Customer Showroom (3 halaman)**: Katalog & Wishlist (`/`), Detail Unit (`/mobil/{slug}`), Galeri Terjual (`/terjual`).
   - **Admin Panel Pemilik (7 halaman)**: Login (`/admin/login`), Dashboard + Keuangan & Ekspor CSV (`/admin`), Stok Unit (`/admin/inventory`), Detail Unit Admin (`/admin/inventory/{id}`), Leads & WhatsApp CRM (`/admin/leads`), Analitik (`/admin/analitik`), dan Pengaturan + PWA (`/admin/settings`).
2. **Autentikasi Owner Nyata & Sesi PWA Persisten**: Login `/admin/login` menggunakan session auth standar Laravel (cookie HttpOnly + CSRF otomatis + *Remember Me* aktif default agar klik notifikasi PWA hari berikutnya langsung membuka `/admin/leads`), dengan 1 akun `owner` dibuat via `ProductionSeeder` / CLI, plus fitur **Ganti Password** & **Logout** (yang otomatis mencabut subscription Web Push perangkat saat logout) di `/admin/settings`.
3. **Kesiapan Multi-Role di Backend (Tanpa UI CRUD Staf)**: Tabel `users` tetap menyimpan kolom `role` (`owner`, `sales`, `qc`, `finance`) dan `is_active` serta helper `canViewFinancialCosts()`. Field finansial (`purchaseCost`, `reconditioningCost`, `netMargin`, `dealPrice`) tidak pernah dikirim pada rute publik, dan pada rute admin hanya dikirim untuk user terautentikasi yang berhak.
4. **Integritas Transaksi Penjualan + Koreksi & Pembatalan Audit-Safe**:
   - Proses *Mark as Sold* berjalan dalam `DB::transaction` + row lock (`lockForUpdate()`) dan dilindungi **partial unique index** `UNIQUE(vehicle_id) WHERE voided_at IS NULL` pada `sale_transactions`.
   - `vehicles.price_cash` tetap dipertahankan sebagai harga tayang awal (*asking price*), tidak ditimpa `deal_price`.
   - Owner dapat **mengedit detail transaksi** (`deal_price`, `buyer_name`, `buyer_phone`, `payment_method`, `leasing_partner`, `buyer_quote` — otomatis hitung ulang `net_margin`) dan **membatalkan status `SOLD`** (mengembalikan unit ke `READY` dan menandai transaksi lama dengan `voided_at` + `void_reason` sebagai jejak audit agar unit bisa dijual kembali).
5. **Privasi Harga Unit Terjual di Publik**: Pada halaman publik `/mobil/{slug}` (dan `/terjual`), unit berstatus `SOLD` **menyembunyikan harga** — hanya menampilkan badge `SOLD`, foto, spesifikasi, dan testimoni/nama pembeli.
6. **Upload & Manajemen Foto Real**: Upload foto unit (hingga 6 foto/unit) langsung via Inertia `useForm` (`multipart/form-data` otomatis) ke `Storage::disk('public')` (`storage/app/public/vehicles/{vehicle_id}/`), mendukung penetapan foto utama (*Jadikan Foto Utama*) dan penghapusan file fisik otomatis saat foto dihapus.
7. **Persistensi Penuh Field Terbaru UI**:
   - Menyimpan field kredit manual per unit (`creditMinDp`, `creditInstallment`, `creditTenor`, `creditInsurance`) yang sudah ada di `VehicleFormModal` Step 2 & `AdminVehicleDetailPage`, serta menampilkannya di katalog saat terisi (fallback ke estimasi otomatis jika kosong).
   - Menyimpan `click_count` nyata per unit (di-increment di server saat `/mobil/{slug}` dibuka dengan deduplikasi per sesi) sehingga tab **"Klik Mobil"** di `/admin/analitik` dan badge klik di `/admin/inventory/{id}` menampilkan data asli.
8. **Notifikasi Admin PWA Lintas Perangkat (VAPID Web Push)**: Setiap submit form publik (Pesan Admin, Form Nego, Jadwal Test Drive) otomatis mengirim notifikasi OS via **VAPID Web Push** ke perangkat Owner yang sudah mengaktifkan notifikasi di `/admin/settings` (klik notifikasi langsung membuka `/admin/leads`).
9. **Dynamic OpenGraph untuk Share WhatsApp**: Controller `GET /mobil/{slug}` meneruskan meta tag OpenGraph dinamis (`og:title`, `og:description`, `og:image`) ke `resources/views/app.blade.php` (untuk unit `SOLD`, deskripsi OG tidak menyertakan harga).
10. **Anti-Spam Form Publik**: Rate-limiting pada `POST /inquiries` dan `POST /test-drives` + validasi format nomor WhatsApp Indonesia.

### Non-Goals (Tidak Dibangun di v1)
- **Tidak membangun ulang 8 halaman yang sudah dihapus dari prototipe** (`/bandingkan`, `/jual-tukar-tambah`, `/tentang`, `/admin/test-drives`, `/admin/trade-in`, `/admin/inspection`, `/admin/finance`, `/admin/notifications`).
- **Tidak ada UI manajemen akun staf** (tambah/ubah role/nonaktifkan staf) di `/admin/settings` — akun saat ini baru `owner`.
- **Tidak ada reset password berbasis email/SMTP** di v1 — pemulihan lupa password menggunakan command CLI VPS (`php artisan showroom:reset-owner-password`).
- **Tidak ada REST API publik (`/api/*`) terpisah** maupun fitur 3D/AR.
- **Tidak ada 2-way live chat** (pelanggan kirim pesan via modal, Owner follow-up lewat tombol WhatsApp/telepon di `/admin/leads`).
- **Tidak ada login/registrasi pelanggan** (`wishlistIds` tetap disimpan di `localStorage` browser pelanggan; preferensi `adminDarkMode` juga tetap di `localStorage`).
- **Tidak ada Object Storage eksternal (S3/R2) di v1** — menggunakan disk lokal VPS melalui abstraksi `Laravel Storage`.

### Anti-Goals (Kegagalan Operasional Meskipun Aplikasi Berjalan)
- **Kebocoran data rahasia**: `purchaseCost`, `reconditioningCost`, `netMargin`, `dealPrice`, atau `buyerPhone` tidak boleh pernah masuk ke props Inertia halaman publik (termasuk inspeksi HTML `data-page`).
- **Double-sold**: Dua aksi *Mark as Sold* bersamaan pada unit yang sama tidak boleh menghasilkan 2 transaksi aktif (`voided_at IS NULL`).
- **Data demo masuk ke produksi**: `DemoSeeder` tidak boleh berjalan otomatis di produksi; produksi dimulai bersih hanya dengan akun Owner + profil resmi MOBILBAGUS Padang.
- **Tombol akses Admin / Reset Demo tampil di publik**: `AppModeSwitcher` tidak boleh terlihat oleh pengunjung biasa (hanya muncul jika `auth.user` sedang login), dan tombol *Reset Data Prototype* di `/admin/settings` wajib dihapus di produksi.
- **VPS tanpa backup**: Deploy produksi tanpa cron backup harian PostgreSQL + folder foto dianggap belum siap operasional.

---

## 3. Constraints

### Local Development Environment (Audit 2026-12-11)
- OS: Windows, tanpa Docker.
- Runtime terpasang: **PHP 8.2.12**, **Composer 2.6.6**, **PostgreSQL 17.11 (`psql`)**, **Node v24.11.0**, **npm 11.6.1**, **Git 2.46.0**.
- **Prasyarat Setup**: Ekstensi PHP `pdo_pgsql` dan `pgsql` saat ini **belum aktif** di `php.ini` — wajib diaktifkan sebelum migrasi PostgreSQL.
- **Git**: `d:\bagus` belum diinisialisasi sebagai Git repository (`git init` + commit baseline dilakukan sebelum scaffolding Laravel).

### Target Production Environment
- **1 VPS Linux** (Jalur 1): Nginx + PHP-FPM 8.2+ + PostgreSQL 17 + SSL HTTPS (wajib untuk Admin PWA & VAPID Web Push) + foto di `storage/app/public/vehicles`.

---

## 4. Approaches Considered & Decisions

### A. Arsitektur Laravel + React

| Opsi | Ringkasan | Trade-off | Keputusan |
| :--- | :--- | :--- | :--- |
| Opsi 1: Laravel 1-Repo (API + React SPA) | Laravel serve `/api/*` + 1 Blade shell untuk `react-router-dom`. | Tidak perlu ganti router React, tapi harus memelihara layer REST API, API client, CSRF/Sanctum API, dan sinkronisasi state client. | Ditolak (diganti atas pilihan user) |
| **Opsi 2: Laravel + Inertia.js (React)** | 1 monolith Laravel; Controller langsung mengirim props ke 9 halaman React yang sudah ada via `Inertia::render()`. | Perlu refactor routing `react-router-dom` → `@inertiajs/react` dan ganti `ShowroomContext` → props di 9 halaman (+2 layout), tetapi **tanpa REST API**, auth session murni Laravel, validasi & upload file jauh lebih ringkas, dan maintenance jangka panjang paling sederhana. | **DIPILIH** |
| Opsi 3: 2 Folder Terpisah (`frontend/` + `backend/`) | React di Vercel, Laravel API di VPS. | 2 deployment, CORS lintas domain, preview OpenGraph dinamis WhatsApp lebih rumit. | Ditolak |

### B. Hosting & Penyimpanan Foto

| Opsi | Ringkasan | Trade-off | Keputusan |
| :--- | :--- | :--- | :--- |
| **Jalur 1: 1 VPS Linux + Storage Lokal** | Laravel, PostgreSQL, dan foto (`storage/app/public/vehicles`) dalam 1 VPS + backup harian. | Paling hemat dan sederhana; tetap pakai `Laravel Storage` sehingga migrasi ke R2/S3 kelak cukup ubah `FILESYSTEM_DISK`. | **DIPILIH** |
| Jalur 2: VPS + Cloudflare R2/S3 + Managed DB | Foto di R2/S3, DB di Neon/Supabase. | Tambah akun & konfigurasi eksternal di awal. | Ditunda (upgrade path) |

---

## 5. Decided Design Details

### 5.1 Struktur 1-Repo Laravel + Inertia (React)
- Root `d:\bagus` menjadi 1 proyek **Laravel 12** standar dengan `@inertiajs/react`, `inertiajs/inertia-laravel`, `laravel-vite-plugin`, React 19, TypeScript 5.7, dan Tailwind CSS v4.
- Seluruh komponen UI, halaman, helper, dan CSS dipindahkan ke `resources/js/`:
  - `resources/js/app.tsx` (entry `createInertiaApp`)
  - `resources/js/pages/customer/{HomeCatalogPage,VehicleDetailPage,SoldGalleryPage}.tsx`
  - `resources/js/pages/admin/{AdminLoginPage,AdminDashboardPage,AdminInventoryPage,AdminVehicleDetailPage,AdminLeadsPage,AdminAnalyticsPage,AdminSettingsPage}.tsx`
  - `resources/js/layouts/{CustomerLayout,AdminLayout}.tsx`
  - `resources/js/components/**`, `resources/js/lib/**`, `resources/js/types/**`
- Aset PWA (`manifest.webmanifest`, `sw.js`, `icons/`, `mobilbagus-logo.png`, `cars/`) diletakkan di `public/` Laravel agar tetap tersaji di root origin (`/manifest.webmanifest`, `/sw.js`, `/icons/*`).
- `resources/views/app.blade.php` memuat font Google (Inter & Plus Jakarta Sans), tag PWA (`manifest`, `theme-color`, `apple-touch-icon`), `@viteReactRefresh`, `@vite(['resources/css/app.css', 'resources/js/app.tsx'])`, `@inertiaHead`, `@inertia`, serta meta tag OpenGraph dinamis dari Controller untuk rute `/mobil/{slug}`.

### 5.2 Shared Props (`HandleInertiaRequests`), Skala Data & State Client
`HandleInertiaRequests::share()` membagikan hanya data lintas-halaman yang ringan:
- `auth.user`: `null` untuk pengunjung biasa, atau `{ id, name, email, role }` untuk admin yang login.
- `settings`: objek `ShowroomSettings` publik (brand, PIC, WA, alamat, maps, jam buka, IG, TikTok) yang dicache ringan dan di-invalidate saat disimpan.
- `navCounts` *(hanya saat `auth.user` ada)*: `{ readyVehiclesCount, activeLeadsCount }` untuk badge sidebar/dock `AdminLayout`.
- `flash`: `{ success?: string, error?: string }` yang dibaca otomatis di layout untuk memunculkan toast `sonner`.
- `vapidPublicKey` *(hanya saat `auth.user` ada)*: string public key VAPID untuk subscribe Web Push di `/admin/settings`.

Strategi pemuatan data (disesuaikan dengan volume showroom lokal):
- `HomeCatalogPage` (`/`), `AdminInventoryPage`, dan `AdminLeadsPage` tetap memakai **filter/sort cepat di sisi client** (seperti prototipe, mempertahankan TanStack Table & 6-kolom Kanban tanpa rewrite besar); `AdminLeadsPage` memuat maksimal 200 lead terbaru (dengan parameter pencarian opsional jika suatu saat melewati 200).
- `SoldGalleryPage` (`/terjual`) dibatasi ke **30 unit terjual terbaru** agar card deck & indikator titik tetap rapi dan ringan.
- `AdminDashboardPage` (`/admin`) dan `AdminAnalyticsPage` (`/admin/analitik`) menghitung agregasi KPI, breakdown metode bayar, rata-rata hari terjual, ranking mobil terlaris, dan sumber leads langsung di **PostgreSQL** (mengabaikan transaksi dengan `voided_at IS NOT NULL`).

State yang tetap di browser (`localStorage`):
- `wishlistIds` pelanggan (hook `useWishlist()`, tanpa perlu login).
- `adminDarkMode` preferensi tema Owner (hook `useAdminDarkMode()`).
- `ShowroomContext`, `showroomReducer`, dan sinkronisasi lintas-tab `storage` event **dihapus**.

### 5.3 Peta Rute Laravel (`routes/web.php`)

#### Rute Publik (Tanpa Login)
| Method & Path | Controller | Fungsi |
| :--- | :--- | :--- |
| `GET /` | `Customer\CatalogController@index` | Render `HomeCatalogPage` dengan daftar unit aktif (`status != SOLD`, payload publik saja) |
| `GET /mobil/{slug}` | `Customer\CatalogController@show` | Increment `click_count` (dedupe per session), inject OpenGraph ke Blade, render `VehicleDetailPage` + `similarUnits` (jika `SOLD`, `priceCash` tidak dikirim / disembunyikan) |
| `GET /terjual` | `Customer\CatalogController@sold` | Render `SoldGalleryPage` dengan 30 unit `SOLD` terbaru (tanpa harga/HPP/margin/`buyerPhone`) |
| `POST /inquiries` | `Customer\LeadSubmissionController@storeInquiry` | *(Throttled 5/menit per IP)* Simpan `Lead` (`Website WA` / `Form Nego`), kirim VAPID Web Push ke Owner, redirect back dengan flash success |
| `POST /test-drives` | `Customer\LeadSubmissionController@storeTestDrive` | *(Throttled 5/menit per IP)* Simpan `Lead` (`source: 'Test Drive'`, `stage: 'visit_scheduled'`, jadwal tanggal/jam di `notes`), kirim VAPID Web Push ke Owner, redirect back dengan flash success |

#### Rute Auth Admin
| Method & Path | Controller | Fungsi |
| :--- | :--- | :--- |
| `GET /admin/login` | `Admin\AuthController@showLogin` | *(Middleware `guest`)* Render `AdminLoginPage` |
| `POST /admin/login` | `Admin\AuthController@login` | *(Throttled)* Validasi email+password + `is_active = true`, login dengan `remember = true` default, regenerate session, redirect `/admin` |
| `POST /admin/logout` | `Admin\AuthController@logout` | *(Middleware `auth`)* Hapus push subscription perangkat aktif (jika dikirim), invalidate session, redirect `/admin/login` |

#### Rute Panel Pemilik (Wajib Middleware `auth` + `active`)
| Method & Path | Controller | Fungsi |
| :--- | :--- | :--- |
| `GET /admin` | `Admin\DashboardController@index` | Render `AdminDashboardPage` (KPI transaksi aktif, breakdown metode bayar, riwayat transaksi per bulan + riwayat transaksi yang dibatalkan bila perlu) |
| `PATCH /admin/transactions/{transaction}` | `Admin\TransactionController@update` | Edit detail transaksi aktif (`deal_price`, `buyer_name`, `buyer_phone`, `payment_method`, `leasing_partner`, `buyer_quote`) dan hitung ulang `net_margin` otomatis |
| `GET /admin/transactions/export` | `Admin\DashboardController@exportCsv` | Stream file CSV transaksi aktif resmi dari server (tidak menyertakan transaksi yang dibatalkan) |
| `GET /admin/inventory` | `Admin\InventoryController@index` | Render `AdminInventoryPage` (daftar seluruh unit termasuk HPP/rekondisi) |
| `GET /admin/inventory/{vehicle}` | `Admin\InventoryController@show` | Render `AdminVehicleDetailPage` (detail unit, `clickCount`, info kredit, skor QC, `relatedLeads`, detail transaksi aktif jika `SOLD`) |
| `POST /admin/inventory` | `Admin\InventoryController@store` | Validasi & simpan unit baru + upload foto (`multipart/form-data`, max 6 foto) |
| `POST /admin/inventory/{vehicle}` *(atau `PUT` + `_method`)* | `Admin\InventoryController@update` | Update data unit, checklist QC, kredit, penetapan foto utama, tambah/hapus foto (hapus file fisik yang dibuang) |
| `PATCH /admin/inventory/{vehicle}/status` | `Admin\InventoryController@updateStatus` | Ubah status antar `READY` / `COMING_SOON` / `BOOKED` (menolak jika `SOLD`) |
| `POST /admin/inventory/{vehicle}/sold` | `Admin\InventoryController@markSold` | Atomik (`DB::transaction` + `lockForUpdate`): cek bukan `SOLD`, ubah ke `SOLD` (tanpa menimpa `price_cash`), insert `sale_transactions` aktif |
| `POST /admin/inventory/{vehicle}/revert-sold` | `Admin\InventoryController@revertSold` | Atomik (`DB::transaction` + `lockForUpdate`): cek sedang `SOLD`, tandai transaksi aktif dengan `voided_at = now()` + `void_reason`, kembalikan unit ke `READY` & `sold_at = null` |
| `DELETE /admin/inventory/{vehicle}` | `Admin\InventoryController@destroy` | Soft-delete unit (menolak jika sedang `SOLD`; file foto tetap dipertahankan selama soft-deleted demi audit) |
| `GET /admin/leads` | `Admin\LeadController@index` | Render `AdminLeadsPage` (hingga 200 leads terbaru + daftar unit aktif untuk modal tambah lead manual) |
| `POST /admin/leads` | `Admin\LeadController@store` | Tambah lead manual oleh admin (`Instagram`, `TikTok`, `Walk-in`, dll.) |
| `PATCH /admin/leads/{lead}` | `Admin\LeadController@update` | Update `stage` dan/atau `notes` lead |
| `GET /admin/analitik` | `Admin\AnalyticsController@index` | Render `AdminAnalyticsPage` (mobil terlaris dari transaksi aktif, avg hari terjual, ranking `click_count` nyata per unit, sumber leads) |
| `GET /admin/settings` | `Admin\SettingController@index` | Render `AdminSettingsPage` (profil, kontak, sosmed, PWA/notifikasi, ganti password, logout) |
| `PUT /admin/settings` | `Admin\SettingController@update` | Simpan pengaturan showroom & invalidasi cache settings |
| `PUT /admin/password` | `Admin\SettingController@updatePassword` | Validasi password lama & update password Owner |
| `POST /admin/push-subscriptions` | `Admin\PushSubscriptionController@store` | Simpan/update subscription VAPID Web Push milik perangkat Owner |
| `DELETE /admin/push-subscriptions` | `Admin\PushSubscriptionController@destroy` | Hapus subscription Web Push perangkat |
| `POST /admin/push-subscriptions/test` | `Admin\PushSubscriptionController@sendTest` | Kirim 1 notifikasi uji coba VAPID ke perangkat Owner tanpa mengotori tabel `leads` produksi |

### 5.4 Skema Database PostgreSQL (6 Tabel Domain + Standar Laravel)
Prinsip:
- Semua nominal Rupiah pakai `BIGINT`.
- Status/kategori pakai `VARCHAR` + PHP Enum (hindari native Postgres `ENUM` agar mudah berevolusi).
- `highlights` dan `inspection_checklist` pakai `JSONB`.

1. **`users`**: `id`, `name`, `email` (unique), `password`, `role` (`VARCHAR`, default `'owner'`), `is_active` (`BOOLEAN`, default `true`), `remember_token`, timestamps.
2. **`vehicles`**:
   - Identitas: `id`, `slug` (unique), `code` (unique, mis. `MB-2026-001`), `brand`, `model`, `variant`, `year` (smallint), `transmission`, `fuel_type`, `body_type`, `mileage_km` (int, default `0`), `color`, `plate_code`, `plate_region`.
   - Pajak: `tax_status` (`'Hidup'` | `'Segera Jatuh Tempo'`), `tax_expiry` (date nullable).
   - Finansial: `price_cash` (bigint — selalu menyimpan harga tayang awal), `purchase_cost` (bigint, default `0`), `reconditioning_cost` (bigint, default `0`).
   - Kredit Manual (opsional): `credit_min_dp` (bigint nullable), `credit_installment` (bigint nullable), `credit_tenor` (smallint nullable), `credit_insurance` (`VARCHAR` nullable: `'All Risk'` | `'Kombinasi'` | `'TLO'`).
   - Operasional & Analitik: `status` (`'READY'` | `'COMING_SOON'` | `'BOOKED'` | `'SOLD'`), `acquired_at` (date, default `CURRENT_DATE`, dasar hitung dinamis `daysInShowroom`), `click_count` (int, default `0`), `inspection_score` (smallint, default `0`), `inspection_checklist` (`JSONB`), `highlights` (`JSONB`), `description` (`TEXT`, default `''`), `featured` (`BOOLEAN`, default `false`), `sold_at` (timestamp nullable).
   - `deleted_at` (soft delete), timestamps. Indeks: `(status, created_at)`, `brand`, `body_type`, `fuel_type`, `click_count`.
3. **`vehicle_photos`**: `id`, `vehicle_id` (FK cascade), `path` (string relatif di `Storage`), `sort_order` (smallint), timestamps.
4. **`leads`**: `id`, `customer_name`, `phone`, `vehicle_id` (FK nullable nullOnDelete), `vehicle_label`, `source` (`'Website WA'` | `'Form Nego'` | `'Test Drive'` | `'Instagram'` | `'TikTok'` | `'Walk-in'`), `stage` (`'new'` | `'contacted'` | `'visit_scheduled'` | `'negotiation'` | `'deal'` | `'cancelled'`), `offer_price` (bigint nullable), `notes` (`TEXT`), timestamps. Indeks: `(stage, created_at)`, `vehicle_id`, `source`.
5. **`sale_transactions`**:
   - `id`, `vehicle_id` (FK), `vehicle_label`, `brand`, `buyer_name`, `buyer_phone` (nullable), `deal_price` (bigint), `purchase_cost` (bigint), `reconditioning_cost` (bigint), `net_margin` (bigint), `payment_method` (`'Cash'` | `'Kredit'` | `'Tukar Tambah'`), `leasing_partner` (nullable), `sold_at` (timestamp), `days_to_sell` (int), `buyer_quote` (`TEXT` nullable), `voided_at` (timestamp nullable), `void_reason` (`TEXT` nullable), timestamps.
   - **Partial Unique Index PostgreSQL**: `CREATE UNIQUE INDEX sale_transactions_active_vehicle_unique ON sale_transactions (vehicle_id) WHERE voided_at IS NULL;` — mencegah *double-sold* sekaligus mengizinkan histori batal tersimpan utuh dan unit yang dibatalkan dapat dijual ulang.
   - Indeks tambahan: `(voided_at, sold_at)`.
6. **`showroom_settings`**: `id` (singleton), `brand_name`, `instagram_handle`, `tiktok_handle`, `address`, `maps_url`, `pic_name`, `whatsapp_display`, `whatsapp_number`, `operating_hours`, timestamps.
7. **Tabel Standar Laravel & Paket**: `push_subscriptions` (`laravel-notification-channels/webpush`), `sessions`, `jobs`, `failed_jobs`, `cache`.

### 5.5 Penyesuaian Terukur pada UI (Mempertahankan 100% Desain Saat Ini)
1. **Navigasi & Form**: Ganti `Link`/`NavLink`/`useNavigate`/`useLocation` dari `react-router-dom` ke `Link`/`router`/`usePage` dari `@inertiajs/react`.
2. **Keamanan Publik**: `AppModeSwitcher` di `CustomerLayout` hanya dirender jika `auth.user !== null`.
3. **Privasi Harga Unit `SOLD` di Publik**: Di `VehicleDetailPage`, saat `vehicle.status === 'SOLD'`, blok harga disembunyikan dan diganti kartu informasi status terjual + testimoni + tombol cari unit serupa.
4. **Koreksi & Batal `SOLD` di Admin**:
   - Di `AdminVehicleDetailPage` (saat unit `SOLD`) dan `AdminDashboardPage` (pada detail transaksi), tambahkan aksi **Edit Transaksi** (modal edit harga deal, pembeli, metode bayar, leasing, testimoni) dan **Batalkan SOLD** (modal konfirmasi + input alasan batal yang mengembalikan unit ke `READY`).
   - Di `AdminVehicleDetailPage` (saat unit bukan `SOLD`), tambahkan tombol **Hapus Unit** (soft-delete dengan modal konfirmasi).
5. **`VehicleFormModal`**:
   - Step 1: tambahkan bagian lipat/opsional **"Detail Katalog (Opsional)"** berisi Tipe Bodi (`SUV`/`MPV`/`Hatchback`/`Sedan`), Bahan Bakar (`Bensin`/`Diesel`/`Hybrid`), Kilometer, Warna, Plat/Wilayah, Tanggal Jatuh Tempo Pajak (`taxExpiry`), Tandai Unit Pilihan (`featured`), Keunggulan (`highlights`), dan Deskripsi. Elemen UI yang bergantung pada field opsional (seperti `Pajak s/d` atau pill `highlights`) disembunyikan rapi bila kosong.
   - Step 3: tambahkan tombol **"Jadikan Utama"** pada thumbnail foto agar Owner dapat mengatur cover foto dengan 1 klik tanpa drag-and-drop rumit.
6. **Kredit Manual di Katalog**: Jika `creditInstallment` & `creditMinDp` diisi pada unit, `HomeCatalogPage` dan `VehicleDetailPage` menampilkan angka cicilan manual tersebut; jika kosong, fallback ke `calculateCreditEstimate()`.
7. **Halaman Pengaturan (`/admin/settings`)**:
   - Hapus *"Reset Data Prototype"*; ganti grup *"Sistem"* menjadi **"Akun & Keamanan"** berisi **Ganti Password** (modal) dan **Keluar / Logout**.
   - Tombol *"Uji Notifikasi"* mengirim test push VAPID sungguhan ke perangkat Owner tanpa membuat lead palsu.
8. **Perbaikan Tanggal Hardcoded**: `daysUntil()` di `lib/format.ts` default ke tanggal hari ini (`new Date().toISOString().slice(0, 10)`), dan `daysInShowroom` dihitung di server dari `acquired_at` (atau `sold_at - acquired_at` untuk unit terjual).

### 5.6 Kesiapan Operasional VPS (Jalur 1)
- **Nginx + HTTPS**: `client_max_body_size 35M` (serta PHP `upload_max_filesize=8M`, `post_max_size=35M`), SSL Let's Encrypt, `php artisan storage:link` menyajikan `/storage/vehicles/*`.
- **Queue Worker**: systemd/supervisor menjalankan `php artisan queue:work` (driver `database` di PostgreSQL—tanpa Redis tambahan di v1) agar pengiriman VAPID Web Push berjalan asynchronous dan form pelanggan langsung merespons cepat.
- **Pemulihan Password Owner**: Artisan command `php artisan showroom:reset-owner-password` di server VPS (tanpa ketergantungan SMTP).
- **Backup Harian**: cron harian untuk `pg_dump` database PostgreSQL + arsip `storage/app/public/vehicles` (retensi 14–30 hari, siap dihubungkan ke penyimpanan offsite seperti Google Drive/Backblaze via `rclone`).
- **Pemisahan Seeder**:
  - `ProductionSeeder`: hanya membuat akun `owner` + 1 baris `showroom_settings` resmi MOBILBAGUS Padang.
  - `DemoSeeder`: khusus dev/test lokal (memindahkan 18 unit & data sampel dari `seedData.ts`).

---

## 6. Left to the Builder

Diserahkan ke tahap planning & implementasi:
- Pilihan tipe primary key (`BIGSERIAL` vs `UUID`) selama konsisten dan dipetakan rapi ke tipe TypeScript.
- Struktur internal FormRequest, Action class, dan Data/Resource mapper Laravel.
- Pemrosesan gambar di server (simpan file tervalidasi langsung atau resize/konversi ke WebP via GD) selama batas 6 foto/unit dan ukuran mobile-friendly terjaga.
- Implementasi helper route aktif untuk `AdminLayout` & `CustomerLayout` menggunakan `usePage().url`.
- Template file deploy VPS (`deploy/nginx.conf`, systemd queue worker, skrip `backup.sh`).

---

## 7. Assistant-Made Calls (Untuk Dicek Saat Review)

Keputusan teknis yang saya kunci agar tidak mengambang (silakan koreksi jika ada yang berbeda dari keinginan Anda):
1. **Cakupan v1 = 9 halaman aktual di `src/` (+ `/admin/login`)**: Test Drive langsung tercatat di `leads` (`stage: 'visit_scheduled'`); tidak membangun ulang 8 halaman yang sudah dihapus dari prototipe.
2. **Skala data showroom**: Filter/sort client dipertahankan pada Katalog aktif, Inventaris, dan Leads (cap 200 terbaru), Galeri Terjual dibatasi 30 unit terbaru, dan KPI Dashboard/Analitik dihitung langsung di PostgreSQL.
3. **Sesi Admin PWA persisten & reset password via CLI**: Login memakai `remember = true` secara default agar notifikasi PWA langsung membuka `/admin/leads`; logout mencabut push subscription perangkat; lupa password direset via command Artisan di VPS (tanpa perlu setup SMTP di v1).
4. **Field opsional katalog di `VehicleFormModal` Step 1 + tombol "Jadikan Utama" di Step 3 + tombol "Hapus Unit" (soft-delete) di `AdminVehicleDetailPage`**: agar seluruh badge/filter katalog tetap berfungsi pada unit baru sambil menjaga input cepat.
5. **Kredit manual diprioritaskan di katalog**: jika diisi di Step 2, katalog menampilkannya; jika kosong, fallback ke kalkulator estimasi.
6. **Hitung `click_count` di server** saat `/mobil/{slug}` dibuka (deduplikasi per session).
7. **Queue pakai driver `database` (PostgreSQL)** untuk VAPID Web Push + rate limit publik **5 submit/menit per IP**.
