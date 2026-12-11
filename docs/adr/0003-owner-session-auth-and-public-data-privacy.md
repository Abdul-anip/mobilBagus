# ADR-0003: Use Persistent Laravel Session Auth & Public Price/Cost Privacy

**Date**: 2026-12-11  
**Status**: accepted  
**Deciders**: Owner / Project Lead, Engineering Assistant

## Context

The prototype has no login gate, exposes an `AppModeSwitcher` button to all public visitors, and displays negotiated sale prices publicly on sold unit pages. In daily production, only the Owner operates the Admin Panel (primarily via an installed mobile Admin PWA opened from push notifications), while HPP (`purchase_cost`), reconditioning costs, net margin, buyer phone numbers, and sold deal prices are commercially sensitive.

## Decision

We protect all `/admin/*` routes with standard Laravel session authentication (`auth` + `is_active` middleware) using persistent `remember = true` login for seamless Admin PWA deep-linking, manage the single `owner` account via `ProductionSeeder` and an Artisan CLI password-reset command (no SMTP or staff-CRUD UI in v1), hide `AppModeSwitcher` from unauthenticated visitors, and strictly omit financial costs, `buyer_phone`, and `SOLD` vehicle prices from all public Inertia props and OpenGraph tags.

## Alternatives Considered

### Alternative 1: Token-Based API Auth + Self-Service Email Password Reset + Staff Management UI
- **Pros**: Supports self-service reset and immediate multi-staff onboarding via UI.
- **Cons**: Requires SMTP/transactional email infrastructure, extra UI screens not needed for a single-owner launch, and less natural integration with Inertia SSR/Blade shell.
- **Why not**: Violates YAGNI for v1 when only the Owner uses `/admin`; keeping `users.role` and `canViewFinancialCosts()` preserves the upgrade path when staff are added later.

### Alternative 2: Show Sold Deal Price Publicly on `/mobil/{slug}`
- **Pros**: Matches prototype behavior with zero UI change on sold detail cards.
- **Cons**: Exposes private buyer negotiation outcomes and showroom discounting patterns to future buyers and competitors.
- **Why not**: Owner explicitly chose to hide prices on `SOLD` units publicly while keeping photos, specs, and buyer testimonials visible.

## Consequences

### Positive
- Zero risk of leaking HPP, reconditioning costs, net margin, or negotiated `deal_price` in public HTML `data-page` JSON.
- Tapping a VAPID push notification days later lands the Owner straight on `/admin/leads` without repeated logins; logging out cleanly revokes that device's push subscription.
- Zero third-party SMTP dependency in v1.

### Negative
- Forgotten passwords require running `php artisan showroom:reset-owner-password` via SSH on the VPS.
- Adding future staff roles (`sales`, `qc`, `finance`) will require seeding/CLI creation or adding a staff management screen in v2.

### Risks
- **Accidental inclusion of sensitive columns in public Inertia props**: Mitigated by dedicated public vs. admin DTO/Resource mappers and automated Feature tests asserting sensitive keys are absent from `/`, `/mobil/{slug}`, and `/terjual` responses.
