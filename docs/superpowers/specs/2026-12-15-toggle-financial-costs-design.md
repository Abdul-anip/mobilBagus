# Desain: Toggle Pencatatan HPP, Biaya Rekondisi & Net Margin

**Tanggal:** 2026-12-15  
**Status:** Menunggu Persetujuan  
**Ukuran Perubahan:** Kecil–Menengah (non-breaking, tanpa hapus kolom/data)

## 1. Latar Belakang & Tujuan
Owner ingin dapat **menonaktifkan** fitur pencatatan **HPP (`purchase_cost`)**, **Biaya Rekondisi (`reconditioning_cost`)**, dan **Net Margin (`net_margin`)** dari halaman Pengaturan Admin tanpa menghapus kolom database maupun data historis yang sudah tersimpan.

**Tujuan:**
- Satu saklar terpadu di `/admin/settings` (khusus Owner, tercatat di `audit_logs`) untuk menyalakan atau mematikan fitur HPP, Biaya Rekondisi, dan Net Margin secara menyeluruh.
- Saat **OFF**: semua input, kolom tabel, kartu KPI, modal transaksi, dan kolom CSV terkait HPP/Rekondisi/Net Margin tersembunyi di UI dan di-null-kan di server — bahkan untuk role `owner` dan `finance`.
- Saat **ON**: seluruh fitur kembali tampil normal sesuai hak akses role (`owner` & `finance` bisa melihat/mengisi; `sales` & `qc` tetap tidak punya akses).
- Data historis di `vehicles` dan `sale_transactions` tetap utuh 100% saat toggle dimatikan lalu dinyalakan kembali.

**Non-Tujuan:**
- Tidak menghapus kolom `purchase_cost`, `reconditioning_cost`, atau `net_margin` dari database.
- Tidak menyediakan saklar terpisah antara HPP dan Biaya Rekondisi.
- Tidak membocorkan konfigurasi internal admin ke halaman publik pelanggan.

## 2. Pendekatan yang Dipertimbangkan
1. **Pendekatan A — Satu saklar terpadu di `showroom_settings` (Dipilih):**  
   Menambah 1 kolom boolean `enable_financial_costs` di `showroom_settings` dan menyatukannya ke jalur gate `canViewFinancialCosts()`.  
   *Alasan:* HPP, Biaya Rekondisi, dan Net Margin membentuk satu kesatuan rumus (`deal_price - purchase_cost - reconditioning_cost`). Seluruh controller, DTO, form, dashboard, dan CSV sudah memakai gate `canViewFinancialCosts`, sehingga perubahan kecil, seragam antara server dan UI, serta minim risiko celah.
2. **Pendekatan B — Dua saklar terpisah (Ditolak):**  
   Memisah toggle HPP dan Biaya Rekondisi menimbulkan 4 kombinasi status pada form, rumus margin, tabel dashboard, dan kolom CSV tanpa manfaat bisnis yang sepadan.

## 3. Rancangan Teknis

### A. Database & Model (`showroom_settings`)
- **Migrasi baru:** tambah kolom boolean `enable_financial_costs` pada `showroom_settings` (usulan default: `false` agar langsung nonaktif setelah migrasi, atau `true` — *menunggu konfirmasi user*).
- **`ShowroomSetting`:**
  - Tambahkan `enable_financial_costs` ke `$fillable`, `$casts` (`boolean`), dan `defaults()`.
  - **Jangan** masukkan `enable_financial_costs` ke `toSharedArray()` (yang ikut terkirim ke halaman publik).
- **`User::canViewFinancialCosts()`:**
  - Ubah menjadi:
    ```php
    public function canViewFinancialCosts(): bool
    {
        return ShowroomSetting::current()->enable_financial_costs
            && ($this->role === UserRole::Owner || $this->role === UserRole::Finance);
    }
    ```
  - Dengan satu titik ini, `DashboardController` (KPI + tabel + CSV), `AdminVehicleData` (daftar & detail unit), dan `InventoryController` otomatis mengikuti status toggle di server.

### B. Perlindungan Data Historis saat Toggle OFF
- **Buat unit baru (`InventoryController::store`):** saat toggle OFF, `purchase_cost` disimpan `null` dan `reconditioning_cost` disimpan `0` (sama seperti perilaku role non-keuangan).
- **Edit unit lama (`InventoryController::update`):** saat toggle OFF, field `purchase_cost` dan `reconditioning_cost` **tidak disentuh/tidak ditimpa**, sehingga nilai HPP & rekondisi historis unit lama tetap aman.
- **Tandai Terjual (`MarkVehicleSoldAction`):** tetap membaca snapshot `purchase_cost` & `reconditioning_cost` dari `vehicles` (bila unit baru dibuat saat OFF maka `purchase_cost = null` dan `net_margin = null`, tidak menghasilkan profit palsu).

### C. Pengaturan Admin & Audit Trail
- **`SettingController` & `UpdateSettingsRequest`:**
  - Tambahkan `enable_financial_costs` (`sometimes|boolean`) ke validasi dan `AUDITED_FIELDS` sehingga setiap perubahan ON/OFF otomatis tercatat di `audit_logs` dengan aktor Owner dan nilai sebelum/sesudah.
  - Cache `ShowroomSetting::clearCache()` langsung menyegarkan status ke seluruh sesi admin.
- **`HandleInertiaRequests`:**
  - Tambahkan shared prop khusus admin (hanya saat `$user !== null`):
    ```php
    'adminFeatures' => $user ? [
        'financialCostsEnabled' => (bool) ShowroomSetting::current()->enable_financial_costs,
    ] : null,
    ```
- **`AdminSettingsPage.tsx`:**
  - Tambahkan 1 blok toggle switch **Pencatatan HPP, Biaya Rekondisi & Margin** (hanya aktif untuk Owner; role lain melihat status read-only) dengan keterangan singkat bahwa menonaktifkan fitur ini menyembunyikan input & laporan biaya tanpa menghapus data lama.

### D. Frontend Admin (`canViewFinancialCosts`)
- **`resources/js/lib/format.ts`:** perbarui helper `canViewFinancialCosts(role, enabled = true)` agar mengembalikan `enabled && (role === 'owner' || role === 'finance')`.
- **`AdminInventoryPage.tsx`, `AdminVehicleDetailPage.tsx`, `VehicleActionModals.tsx`:** baca `adminFeatures?.financialCostsEnabled ?? true` dari Inertia page props dan teruskan ke `canViewFinancialCosts(role, financialCostsEnabled)`.
- **`AdminDashboardPage.tsx`:** sudah menggunakan prop `canViewFinancialCosts` dari server (`DashboardController`), otomatis menyembunyikan kartu HPP/Rekondisi/Net Margin, kolom modal/margin di tabel, serta preview modal di modal edit transaksi.

### E. Verifikasi & Pengujian
- Test fitur di `tests/Feature/` yang membuktikan:
  1. Owner bisa toggle `enable_financial_costs` OFF/ON via `/admin/settings` dan tercatat di `audit_logs`; non-owner tetap ditolak (`403`).
  2. Saat OFF: `/admin` (KPI & tabel), `/admin/transactions/export` (header CSV), `/admin/inventory`, dan `/admin/inventory/{id}` tidak mengirim HPP, Rekondisi, maupun Net Margin — bahkan untuk Owner.
  3. Saat OFF: mengedit unit lama tidak menghapus HPP/Rekondisi yang sudah tersimpan di database, dan saat toggle dinyalakan kembali (ON), seluruh angka lama tampil utuh.
  4. Halaman publik (`/`, `/mobil/{slug}`, `/terjual`) tidak pernah menerima flag `adminFeatures` / `enable_financial_costs`.
- Jalankan `php artisan test`, `npm test`, `npm run build`, dan `vendor/bin/pint --dirty --test`.
