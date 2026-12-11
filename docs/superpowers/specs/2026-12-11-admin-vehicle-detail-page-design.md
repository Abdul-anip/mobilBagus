# Desain: Halaman Khusus Detail Unit Admin (`/admin/inventory/:id`)

## Tujuan & Alasan
Mengganti panel slide-over `Drawer` pada Detail Unit di Admin dengan halaman khusus `/admin/inventory/:id` agar selaras dengan pola halaman detail pelanggan (`/mobil/:slug`), mendukung tombol Back native HP/PWA dan deep-linking, serta menampilkan modal **Edit Spesifikasi** dan **Tandai SOLD** langsung di atas halaman detail tanpa menumpuk di atas slide-over.

## Pendekatan yang Dipertimbangkan
1. **Opsi 1 — Halaman Khusus `/admin/inventory/:id` + Modal Bersama *(Dipilih + Kartu A)***
   - Route `/admin/inventory/:id` (`AdminVehicleDetailPage.tsx`), link asli `<Link>` dari daftar stok (mobile card, desktop table, desktop grid).
   - Kartu stok tetap mempertahankan aksi cepat (ubah status & tombol Edit langsung di kartu).
   - Ekstrak modal Wizard 3-langkah (`VehicleFormModal`) dan modal Closing (`VehicleSaleModal`) ke `src/components/admin/VehicleActionModals.tsx` agar dipakai bersama tanpa duplikasi.
   - Hapus komponen `Drawer` yang sudah tidak terpakai di `src/components/ui/primitives.tsx`.
2. **Opsi 2 — Mengganti `Drawer` menjadi `Modal` di dalam `AdminInventoryPage` *(Tidak dipilih)***
   - Diff lebih kecil, tetapi tidak punya URL/tombol Back HP, ruang baca detail (foto + HPP + QC + leads) lebih sempit, dan modal detail harus ditutup dulu saat membuka modal edit.

## Ruang Lingkup & Non-Goals
- **Goals:**
  - Route baru `/admin/inventory/:id` di bawah `AdminLayout` (`Stok Unit` di sidebar & floating dock tetap aktif otomatis karena `NavLink` tanpa `end`).
  - Layout halaman detail: navigasi `← Kembali ke Stok`, header judul + badge status, galeri foto unit (dengan thumbnail switcher jika >1 foto), ringkasan **Harga Jual Cash & Lama di Showroom**, tombol 1 baris **Edit Spesifikasi** & **Tandai SOLD** tepat di bawah harga (bila belum `SOLD`), rincian HPP & Margin (terkunci sesuai role), skor/checklist QC (`InspectionScorecard`), dan daftar **Leads Terkait**.
  - State fallback bersih (`EmptyState` + tombol kembali) jika `:id` tidak ditemukan.
  - Aksi cepat pada daftar stok (`/admin/inventory`) tetap dipertahankan (select status, tombol pensil Edit, FAB `+ Unit`).
- **Non-Goals:**
  - Tidak mengubah halaman detail pelanggan (`/mobil/:slug`), skema data `Vehicle`, atau alur reducer `ShowroomContext`.
  - Tidak menambah dependency baru.

## File yang Disentuh
- **Baru:** `src/components/admin/VehicleActionModals.tsx` (modal Wizard Tambah/Edit + modal Konfirmasi SOLD bersama).
- **Baru:** `src/pages/admin/AdminVehicleDetailPage.tsx` (halaman detail unit admin).
- **Edit:** `src/App.tsx` (tambah route `inventory/:id`).
- **Edit:** `src/pages/admin/AdminInventoryPage.tsx` (ganti `setDetailVehicleId` menjadi `<Link to={/admin/inventory/${v.id}}>`, hapus `Drawer` & inline modal, pakai `VehicleActionModals`).
- **Edit:** `src/components/ui/primitives.tsx` (hapus komponen `Drawer` yang tidak lagi dipakai).
