# ADR-0001: Use Laravel 12 + Inertia.js (React) 1-Repo Monolith

**Date**: 2026-12-11  
**Status**: accepted  
**Deciders**: Owner / Project Lead, Engineering Assistant

## Context

MOBILBAGUS Padang has a completed 9-page React 19 + TypeScript + Tailwind CSS v4 frontend prototype (3 customer showroom pages + 6 Owner Panel pages + Admin PWA) backed only by browser `localStorage`. Moving to daily showroom production requires a real backend, database, file uploads, authentication, and WhatsApp OpenGraph previews without redesigning or rewriting the existing UI.

## Decision

We use a single-repository **Laravel 12 + Inertia.js (React)** monolith where Laravel controllers return Inertia props directly to the existing React pages via `laravel-vite-plugin`, replacing `react-router-dom` and `ShowroomContext` while preserving 100% of the UI components and Tailwind v4 styling.

## Alternatives Considered

### Alternative 1: Laravel 1-Repo (REST API + React SPA)
- **Pros**: Keeps `react-router-dom` intact and exposes `/api/*` from day one.
- **Cons**: Requires maintaining a separate REST API layer, client HTTP wrapper, Sanctum SPA CSRF choreography, and manual client-side state synchronization.
- **Why not**: Unnecessary API boilerplate for a 9-page web application with no mobile native app planned in v1.

### Alternative 2: Two Separate Repos/Deployments (`frontend/` on Vercel + `backend/` on VPS)
- **Pros**: Frontend stays on Vercel CDN with minimal structural changes.
- **Cons**: Two deployments, cross-origin CORS/cookie setup, and no simple server-injected OpenGraph meta tags for `/mobil/{slug}` WhatsApp link previews.
- **Why not**: Higher operational overhead and weaker WhatsApp sharing UX for showroom listings.

### Alternative 3: Full Laravel Blade / Livewire / Filament
- **Pros**: Native PHP/Blade stack without React build coupling.
- **Cons**: Discards 100% of the existing custom React UI, Framer Motion interactions, and Recharts visualizations.
- **Why not**: Rewriting 9 polished pages wastes existing work with no business gain.

## Consequences

### Positive
- Zero REST API/CORS boilerplate; validation errors, redirects, flash toasts, and multipart photo uploads work natively through Inertia `useForm`.
- Dynamic OpenGraph meta tags for `/mobil/{slug}` are injected directly in `app.blade.php` for rich WhatsApp previews.
- Single codebase, single build pipeline, and single VPS deployment simplify long-term maintenance.

### Negative
- Requires a one-time refactor of navigation (`react-router-dom` -> `@inertiajs/react`) and data flow (`ShowroomContext` -> Inertia page props) across 9 pages and 2 layouts.
- A future native mobile app would require adding dedicated `/api/*` controllers later.

### Risks
- **Client state vs. server props drift**: Mitigated by keeping only non-critical UI preferences (`wishlistIds`, `adminDarkMode`) in `localStorage` and treating PostgreSQL via Inertia props as the single source of truth.
