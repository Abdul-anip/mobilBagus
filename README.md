# MOBILBAGUS Padang

[![CI](https://github.com/Abdul-anip/mobilBagus/actions/workflows/ci.yml/badge.svg)](https://github.com/Abdul-anip/mobilBagus/actions/workflows/ci.yml)

Monolith web katalog publik & Admin PWA showroom mobil bekas **MOBILBAGUS Padang** menggunakan **Laravel 12 + Inertia.js (React 19 + TypeScript + Tailwind CSS v4) + PostgreSQL 17**.

## Prasyarat Lokal

- PHP `>= 8.2` (ekstensi aktif: `pdo_pgsql`, `pgsql`, `gd`, `mbstring`, `xml`, `curl`, `openssl`, `fileinfo`, `zip`)
- Composer 2.x
- Node.js `>= 22` & npm
- PostgreSQL 17 (buat database `mobilbagus` untuk dev dan `mobilbagus_test` untuk test)

## Setup Pengembangan Lokal

```bash
cp .env.example .env
composer install
npm install
php artisan key:generate
php artisan migrate --seed --seeder=DemoSeeder
php artisan storage:link
```

Jalankan seluruh stack lokal (Laravel server, database queue worker, Pail logs, dan Vite dev server):

```bash
composer dev
```

Atau jalankan terpisah dengan `php artisan serve` dan `npm run dev`.

## Perintah Verifikasi

```bash
vendor/bin/pint --test   # Cek gaya kode PHP (Laravel Pint)
php artisan test         # Suite PHPUnit Feature & Unit (PostgreSQL mobilbagus_test)
npm test                 # Unit test frontend (Vitest)
npm run build            # TypeScript check (tsc --noEmit) + production Vite bundle
```

## GitHub DevOps & Alur Kerja

- **Alur kerja:** Solo trunk-based — perubahan kecil dapat langsung di-push ke `main`, sedangkan fitur besar dikerjakan di feature branch lalu di-merge lewat PR. Tidak menggunakan local Git hook tambahan.
- **GitHub Actions CI (`.github/workflows/ci.yml`):** Berjalan otomatis pada setiap `push` dan `pull_request` ke `main` (serta `workflow_dispatch`) dengan 2 job paralel:
  - `Backend (PHP 8.2 + PostgreSQL 17)`: `vendor/bin/pint --test`, `php artisan test`, `bash -n deploy/*.sh`, dan `composer audit` (non-blocking).
  - `Frontend (Vitest + TypeScript + Vite)`: `npm test`, `npm run build`, dan `npm audit --audit-level=high` (non-blocking).
- **Branch Protection (Opsional):** Jika repo Private ini menggunakan GitHub Pro/Team, aktifkan Branch Protection di `main` dengan required status checks `Backend (PHP 8.2 + PostgreSQL 17)` dan `Frontend (Vitest + TypeScript + Vite)`.

## Roadmap Deployment VPS (Phase 2)

Target produksi mengikuti [ADR-0004](docs/adr/0004-single-vps-local-storage-and-database-queued-webpush.md) (**Single Linux VPS**: Ubuntu + Nginx + Certbot HTTPS + PHP-FPM + PostgreSQL 17 + systemd database queue worker untuk VAPID Web Push).

Template dasar VPS yang sudah tersedia di repo:
- `deploy/nginx.conf` — Nginx server block (HTTPS, `client_max_body_size 35M`, cache header PWA & Vite)
- `deploy/mobilbagus-queue.service` — systemd unit untuk `php artisan queue:work database`
- `deploy/backup.sh` — skrip backup harian `pg_dump` + arsip foto kendaraan

Skrip rilis otomatis VPS (`deploy.sh`, konfigurasi PHP-FPM `99-mobilbagus.ini`, `.env.production.example`, dan runbook provisioning) akan dilengkapi pada Phase 2 saat server VPS siap.

## Dokumentasi Utama

- [AGENTS.md](AGENTS.md) — Invarian arsitektur & perintah operasional penting
- [docs/adr/README.md](docs/adr/README.md) — Architecture Decision Records (`0001`–`0004`)
- [Design Spec](docs/superpowers/specs/2026-12-11-mobilbagus-laravel-inertia-postgres-design.md) — Spesifikasi sistem lengkap
