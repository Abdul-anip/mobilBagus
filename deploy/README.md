# Panduan Deployment Produksi — MOBILBAGUS Padang (Single Linux VPS)

Dokumen ini disiapkan untuk proses deployment paket rilis **MOBILBAGUS Padang** (Laravel 12 + Inertia React 19 + PostgreSQL 17) pada **Ubuntu Linux VPS** sesuai [ADR-0004](../docs/adr/0004-single-vps-local-storage-and-database-queued-webpush.md).

> **Catatan Paket ZIP:** Paket rilis sudah menyertakan asset frontend siap pakai di `public/build/` (hasil `npm run build`), sehingga server produksi **tidak wajib** menginstal Node.js kecuali ingin melakukan rebuild frontend di server.

---

## 1. Prasyarat Server (Ubuntu 22.04 / 24.04 LTS)

- **Web Server:** Nginx + Certbot (HTTPS wajib untuk Admin PWA & Web Push)
- **PHP:** `8.2` atau `8.3` (`php-fpm` & `php-cli`) dengan ekstensi aktif:
  - `pdo_pgsql`, `pgsql`, `gd`, `dom`, `xml`, `mbstring`, `curl`, `openssl`, `fileinfo`, `zip`, `bcmath`
- **Composer:** `2.x`
- **Database:** PostgreSQL `17` (database `mobilbagus` + user khusus `mobilbagus`)
- **Node.js (opsional):** `22 LTS` (hanya jika ingin menjalankan `npm ci && npm run build` di server)

---

## 2. Ekstrak & Instal Dependensi

```bash
sudo mkdir -p /var/www/mobilbagus
sudo unzip mobilbagus-release-*.zip -d /var/www/mobilbagus
cd /var/www/mobilbagus

# Instal dependensi PHP produksi (tanpa dev dependencies)
composer install --no-dev --no-interaction --prefer-dist --optimize-autoloader
```

Set kepemilikan & izin tulis folder runtime Laravel:

```bash
sudo chown -R www-data:www-data /var/www/mobilbagus
sudo chmod -R 775 /var/www/mobilbagus/storage /var/www/mobilbagus/bootstrap/cache
```

---

## 3. Konfigurasi `.env` & Kunci Aplikasi

```bash
cp .env.production.example .env
nano .env
```

Field yang **wajib diisi** di `.env`:
- `APP_URL=https://domain-asli-anda.com`
- `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`
- `OWNER_EMAIL` & `OWNER_PASSWORD` (**wajib minimal 12 karakter**, kuat, dan bukan password bocor/default)
- `VAPID_SUBJECT=mailto:admin@domain-asli-anda.com`

Lalu generate `APP_KEY`, kunci VAPID Web Push, dan symlink storage publik:

```bash
php artisan key:generate --force
php artisan webpush:vapid
php artisan storage:link
```

---

## 4. Migrasi Database, Baseline Seeder & Cek Pra-Rilis

```bash
php artisan config:clear
php artisan migrate --force --seed
```

> `DatabaseSeeder` **hanya** memanggil `ProductionSeeder` (membuat 1 akun Owner, 1 baris `showroom_settings` resmi, dan data master `vehicle_templates` — **0 mobil dummy**). `DemoSeeder` otomatis diblokir saat `APP_ENV=production`.

Verifikasi kesiapan database sebelum go-live:

```bash
php artisan showroom:check-release
```

Pastikan semua baris berstatus **PASS**, lalu cache konfigurasi & route untuk performa produksi:

```bash
php artisan optimize
```

> **Keamanan:** Setelah akun Owner berhasil dibuat dan diverifikasi login, kosongkan nilai `OWNER_PASSWORD=` di `.env` agar password plaintext tidak tersimpan di file server. Jika suatu saat Owner lupa password, reset langsung dari CLI VPS tanpa SMTP:
> ```bash
> php artisan showroom:reset-owner-password
> ```

---

## 5. Konfigurasi PHP-FPM, Nginx (HTTPS), Queue Worker & Backup

### A. PHP-FPM Upload Limit (mendukung hingga 20 foto kendaraan)
Buat `/etc/php/8.3/fpm/conf.d/99-mobilbagus.ini` (sesuaikan `8.2` jika memakai PHP 8.2):

```ini
upload_max_filesize = 20M
post_max_size = 64M
max_file_uploads = 20
memory_limit = 256M
max_execution_time = 60
expose_php = Off
```

Reload PHP-FPM: `sudo systemctl reload php8.3-fpm`

### B. Nginx & SSL Let's Encrypt
Salin template [nginx.conf](nginx.conf), sesuaikan `server_name` & path socket `fastcgi_pass`:

```bash
sudo cp /var/www/mobilbagus/deploy/nginx.conf /etc/nginx/sites-available/mobilbagus
sudo ln -sf /etc/nginx/sites-available/mobilbagus /etc/nginx/sites-enabled/mobilbagus
sudo certbot --nginx -d mobilbaguspadang.com -d www.mobilbaguspadang.com
sudo nginx -t && sudo systemctl reload nginx
```

### C. Queue Worker (Wajib agar VAPID Web Push berjalan asynchronous)

```bash
sudo cp /var/www/mobilbagus/deploy/mobilbagus-queue.service /etc/systemd/system/mobilbagus-queue.service
sudo systemctl daemon-reload
sudo systemctl enable --now mobilbagus-queue
sudo systemctl status mobilbagus-queue
```

### D. Backup Harian PostgreSQL + Foto Kendaraan
Konfigurasikan `~/.pgpass` (`chmod 600`) lalu jadwalkan cron harian jam 02:00:

```bash
chmod +x /var/www/mobilbagus/deploy/backup.sh
# Tambahkan via `crontab -e`:
# 0 2 * * * /var/www/mobilbagus/deploy/backup.sh >> /var/log/mobilbagus-backup.log 2>&1
```

---

## 6. Checklist Verifikasi Pasca-Deploy

1. `GET https://domain-anda.com/up` mengembalikan HTTP `200 OK`.
2. `GET /`, `GET /terjual`, `GET /robots.txt`, dan `GET /sitemap.xml` merespons `200 OK` dengan HTTPS.
3. Login di `GET /admin/login` dengan akun Owner berhasil.
4. Upload 1 unit + foto di `/admin/inventory` tampil normal di `/storage/vehicles/...`.
5. Aktifkan notifikasi di `/admin/settings` → tekan **Uji Notifikasi** → notifikasi masuk dan `sudo systemctl status mobilbagus-queue` berstatus `active (running)`.
