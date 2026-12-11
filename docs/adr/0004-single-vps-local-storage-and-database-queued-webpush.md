# ADR-0004: Deploy on Single Linux VPS with Local Storage & Database-Queued Web Push

**Date**: 2026-12-11  
**Status**: accepted  
**Deciders**: Owner / Project Lead, Engineering Assistant

## Context

MOBILBAGUS Padang needs a cost-effective, low-maintenance production setup that supports HTTPS (mandatory for Admin PWA installability and VAPID Web Push), real multi-photo uploads (up to 6 photos per car, replacing the ~5 MB `localStorage` data-URL ceiling), and asynchronous push delivery so customer inquiry/test-drive forms respond immediately.

## Decision

We deploy the entire stack (Nginx + Let's Encrypt HTTPS, PHP-FPM 8.2+, PostgreSQL 17, and `Storage::disk('public')` at `storage/app/public/vehicles/`) on a **single Linux VPS**, run VAPID Web Push (`laravel-notification-channels/webpush`) via Laravel's **`database` queue driver** supervised by systemd, and enforce automated daily backups of PostgreSQL (`pg_dump`) and uploaded vehicle photos.

## Alternatives Considered

### Alternative 1: External Object Storage (Cloudflare R2 / S3) + Managed Postgres + Redis Queue
- **Pros**: Decouples storage from VPS disk and provides higher queue throughput.
- **Cons**: Adds multiple third-party accounts, billing/credentials, and operational complexity unnecessary for a single showroom's traffic volume.
- **Why not**: Overkill for v1; using Laravel's `Storage` and `Queue` abstractions preserves a 1-config-change upgrade path to R2/S3 and Redis later.

### Alternative 2: Synchronous VAPID Push Sending (No Queue Worker)
- **Pros**: No systemd queue worker process to monitor.
- **Cons**: Slow or failing external Web Push endpoints (FCM/Mozilla/Apple) block or fail customer form submissions.
- **Why not**: Customer lead capture must never fail or feel sluggish due to push network latency.

## Consequences

### Positive
- Lowest hosting cost and minimal moving parts (no Redis or external storage credentials needed to launch).
- Fast customer form submission with automatic push retries via Laravel's queue worker.
- Seamless future migration to Cloudflare R2/S3 by changing `FILESYSTEM_DISK` only.

### Negative
- VPS disk becomes the primary store for both PostgreSQL and uploaded car photos, making offsite backup discipline mandatory.
- Requires systemd supervision for `php artisan queue:work` on the VPS.

### Risks
- **Disk failure or accidental server wipe**: Mitigated by automated daily cron backups (`pg_dump` + photo archive) with 14–30 day retention and offsite sync (`rclone` to Google Drive/Backblaze) included in deployment templates.
- **Orphaned photo files accumulating on disk**: Mitigated by explicitly deleting physical files from `Storage` whenever photos are removed during unit edit (while retaining files for soft-deleted units until force-delete).
