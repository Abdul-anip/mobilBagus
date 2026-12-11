# ADR-0002: Use PostgreSQL with Audit-Safe Editable & Reversible Sales

**Date**: 2026-12-11  
**Status**: accepted  
**Deciders**: Owner / Project Lead, Engineering Assistant

## Context

Showroom daily operations involve high-value Rupiah amounts, structured 5-category QC inspection checklists, vehicle catalog filtering, and sale closings where real-world mistakes (typos in deal price/buyer name, wrong car marked sold, or cancelled financing deals) must be correctable without losing financial audit history or allowing duplicate active sales.

## Decision

We use **PostgreSQL 17** with 6 core domain tables (`users`, `vehicles`, `vehicle_photos`, `leads`, `sale_transactions`, `showroom_settings`), storing money as `BIGINT`, statuses as `VARCHAR` backed by PHP Enums, checklists/highlights as `JSONB`, keeping `vehicles.price_cash` immutable as the asking price, and enforcing one active sale per vehicle via a partial unique index `UNIQUE(vehicle_id) WHERE voided_at IS NULL` so transactions can be edited or voided/reverted safely.

## Alternatives Considered

### Alternative 1: Immutable `SOLD` with Plain `UNIQUE(vehicle_id)`
- **Pros**: Simpler migration and fewer admin modals.
- **Cons**: Any typo or cancelled financing deal requires manual SQL intervention on the VPS and prevents cleanly re-selling the same vehicle while keeping void history.
- **Why not**: Too brittle for real daily showroom operations.

### Alternative 2: MySQL / MariaDB
- **Pros**: Common on budget cPanel hosting.
- **Cons**: Lacks native partial unique indexes (`WHERE voided_at IS NULL`) and native `JSONB` / `ILIKE` ergonomics; local environment already runs PostgreSQL 17.11.
- **Why not**: PostgreSQL natively enforces our audit-safe unique sale invariant at the database level.

## Consequences

### Positive
- Database-enforced anti-double-sold guarantee (`DB::transaction` + `lockForUpdate()` + partial unique index) while preserving full audit records for voided deals.
- `vehicles.price_cash` remains intact as original asking price, enabling asking-vs-deal comparison and clean revert from `SOLD` to `READY`.
- Avoiding native Postgres `ENUM` types allows adding new vehicle or lead stages without `ALTER TYPE` migration friction.

### Negative
- Local PHP 8.2.12 currently has `pdo_pgsql` and `pgsql` disabled in `php.ini` and must be enabled before running migrations.
- All financial KPIs, analytics queries, and CSV exports must consistently filter `WHERE voided_at IS NULL`.

### Risks
- **Forgotten `voided_at IS NULL` filter in a query**: Mitigated via a reusable Eloquent scope (`SaleTransaction::active()`) tested in Feature tests for dashboard KPIs, analytics, and CSV export.
