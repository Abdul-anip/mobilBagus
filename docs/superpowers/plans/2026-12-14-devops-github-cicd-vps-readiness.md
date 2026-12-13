# MOBILBAGUS Padang DevOps — GitHub Hygiene, CI & Push Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prepare the private MOBILBAGUS Padang GitHub repository (`Abdul-anip/mobilBagus`) for disciplined solo trunk-based DevOps—untracking stray local archives/PII filenames safely, adding a 2-job GitHub Actions CI workflow with PostgreSQL 17 and non-blocking security audits, adding a concise root `README.md`, and pushing cleanly to `origin/main` after a full local verification gate.

**Architecture:** Focus strictly on GitHub-side DevOps for Phase 1 while keeping existing ADR-0004 single-VPS templates (`deploy/nginx.conf`, `deploy/mobilbagus-queue.service`, `deploy/backup.sh`) untouched and deferring new VPS release scripts (`deploy.sh`, `99-mobilbagus.ini`, `.env.production.example`, `deploy/README.md`) to Phase 2 once the server is provisioned. GitHub Actions runs two parallel jobs on every push/PR to `main` (`backend` on PHP 8.2 + PostgreSQL 17; `frontend` on Node 22 LTS) with zero local Git hooks or extra dependencies.

**Tech Stack:** Git & GitHub Actions (`ubuntu-latest`, `postgres:17`, `shivammathur/setup-php@v2`, `actions/setup-node@v4`), PHP 8.2 (`laravel/pint`, `phpunit`, `composer audit`), Node 22 LTS (`vitest`, `tsc`, `vite`, `npm audit`), Bash (`bash -n`).

**Spec & Supporting Docs:**
- Design Spec (Section 5.6 Kesiapan Operasional VPS): `docs/superpowers/specs/2026-12-11-mobilbagus-laravel-inertia-postgres-design.md`
- ADR-0004 (Single Linux VPS, Local Storage & Database-Queued Web Push): `docs/adr/0004-single-vps-local-storage-and-database-queued-webpush.md`
- Project Operational Invariants: `AGENTS.md`

---

## Global Constraints

- Repository `Abdul-anip/mobilBagus` is **Private**; do **not** rewrite Git history or force-push (`git rm --cached` only).
- Never delete the owner's local raw photo/archive files on disk (`katalog/`, `+62 811-6606-7776.zip`) — only remove them from Git tracking (`git rm --cached`) and ignore them.
- Keep Phase 1 strictly **GitHub-only**: do **not** add new VPS deploy scripts, Docker/Kubernetes configs, local Git hooks (Husky), or extra npm/composer dependencies.
- Leave existing `deploy/{nginx.conf,mobilbagus-queue.service,backup.sh}` untouched while validating `deploy/*.sh` syntax in CI.
- Match local PHP 8.2 in CI (`composer.json` requires `^8.2`) and run full dependency security audits (`composer audit`, `npm audit --audit-level=high`) as **non-blocking** (`continue-on-error: true`) so devDependency advisories (`laravel/pint`, `vitest`) stay visible without breaking pushes.
- Support solo trunk-based workflow (`main` for small changes, feature branch + PR for bigger features); document Branch Protection only as optional (requires GitHub Pro on Private repos).

---

## Review Focus

1. **Local asset safety when cleaning tracked bloat (`+62 811-6606-7776.zip`, `katalog/`)**: Running `git rm` without `--cached` would erase raw showroom files from the owner's Windows disk — pinned in **Task 1** (`Test-Path` confirms local files remain while `git ls-files` is empty).
2. **`.gitignore` precision around `.env*` & DB dumps**: Weak ignore rules could leak `.env` or `.dump`/`.sql` files, while overly broad `.env.*` rules would hide `.env.example` — pinned in **Task 1** (`git check-ignore -v` on `.env`, `.env.production`, `.env.example`).
3. **CI parity with `phpunit.xml` & `InventoryAndPhotoTest`**: `phpunit.xml` sets `DB_CONNECTION=pgsql` and `DB_DATABASE=mobilbagus_test` without DB credentials or `APP_KEY`, and `InventoryAndPhotoTest` generates fake `.jpg`/`.png`/`.webp` images via PHP `gd` — pinned in **Task 2** (`postgres:17` DB `mobilbagus_test`, PHP 8.2 with `pdo_pgsql, pgsql, gd, mbstring, xml, curl, openssl, fileinfo, zip`, `php artisan key:generate`, and YAML assertion check).
4. **Non-blocking security audit configuration**: `composer audit` (fails on dev `laravel/pint <1.32.2`) and `npm audit --audit-level=high` (fails on dev `vitest` / `tinypool`) would immediately turn CI red if blocking — pinned in **Task 2** (both audit steps explicitly declare `continue-on-error: true`).
5. **Windows CRLF safety & verified push to `origin/main`**: `*.sh` files must stay LF for Linux (`deploy/backup.sh`), and pushing without passing Pint, PHPUnit, Vitest, Vite build, and secret-file scan risks breaking `main` — pinned in **Task 1** (`.gitattributes` `*.sh text eol=lf` + LF verification) & **Task 4** (full local verification gate before `git push origin main`).

---

## File Structure Overview

- **Modify:**
  - `.gitignore` — ignore local raw showroom assets (`katalog/`, `New folder/`, `+62*.zip`), DB dumps (`*.dump`, `*.sql`), and local env variants (`.env.*.local`) while keeping `!.env.example` tracked (`storage/app/public/.gitignore` already ignores uploaded photos).
  - `.gitattributes` — explicitly pin `*.sh text eol=lf` so shell scripts never gain CRLF on Windows.
- **Remove from Git index only (`git rm --cached`, preserve on local disk):**
  - `+62 811-6606-7776.zip`
  - `katalog/` (`katalog/katalog-1/*`, `katalog/katalog-2/*`)
- **Create:**
  - `.github/workflows/ci.yml` — GitHub Actions CI (`backend`: PHP 8.2 + PostgreSQL 17 + Pint + PHPUnit + `bash -n deploy/*.sh` + non-blocking `composer audit`; `frontend`: Node 22 LTS + Vitest + TypeScript + Vite build + non-blocking `npm audit --audit-level=high`).
  - `README.md` — Concise repository overview, CI badge, local setup, verification commands, solo trunk-based GitHub workflow, and pointer to ADR-0004 / Phase 2 VPS roadmap.

---

### Task 1: Repository Hygiene, `.gitignore` / `.gitattributes` Hardening & Safe Untracking

**Files:**
- Modify: `.gitignore`
- Modify: `.gitattributes`
- Untrack only (`git rm --cached`): `+62 811-6606-7776.zip`, `katalog/`

**Interfaces:**
- Consumes: Existing `.gitignore` and `.gitattributes` on `main` (`36d07a2`).
- Produces: Clean Git index free of unreferenced local raw photos/phone-named zips (~14 MB bloat untracked), explicit `*.sh text eol=lf` rule, and merged local branch `feat/laravel-inertia-postgres` removed.

- [ ] **Step 1: Verify stray tracked files and merged local branch**

Run:
```powershell
git ls-files "+62*" "katalog"
git branch --merged main
```
Expected: Lists `+62 811-6606-7776.zip`, `katalog/katalog-1/*.jpeg`, `katalog/katalog-2/WhatsApp Unknown 2026-12-11 at 00.43.45.zip`; `feat/laravel-inertia-postgres` appears in merged branches.

- [ ] **Step 2: Untrack `+62 811-6606-7776.zip` and `katalog/` from Git index without deleting local files**

Run:
```powershell
git rm --cached "+62 811-6606-7776.zip"
git rm -r --cached "katalog"
```
Expected: Files staged as deleted from index (`D`), while still present on disk.

- [ ] **Step 3: Harden `.gitignore` and `.gitattributes`**

Update `.gitignore`:
- Under `# Local env, keys & caches`, add:
  - `.env.*.local`
  - `!.env.example`
  - `*.dump`
  - `*.sql`
- Add `# Local raw showroom assets & scratch` section ignoring:
  - `katalog/`
  - `New folder/`
  - `+62*.zip`

Update `.gitattributes`:
- Add `*.sh text eol=lf` line so shell scripts always preserve Unix LF line endings.

- [ ] **Step 4: Run hygiene, ignore-precision, and LF checks (pins Review Focus #1, #2, #5)**

Run:
```powershell
Test-Path "+62 811-6606-7776.zip"
Test-Path "katalog/katalog-1/IMG_6039.JPG.jpeg"
git ls-files "+62*" "katalog"
git check-ignore -v .env .env.production .env.example
if ([System.IO.File]::ReadAllText('deploy/backup.sh').Contains("`r")) { throw "CRLF found in deploy/backup.sh" }
& "C:\Program Files\Git\bin\bash.exe" -n deploy/backup.sh
```
Expected:
- Both `Test-Path` commands return `True` (local files preserved on disk).
- `git ls-files "+62*" "katalog"` returns empty output.
- `.env` and `.env.production` are ignored; `.env.example` matches `!.env.example` (not ignored).
- `deploy/backup.sh` has zero `\r` bytes and passes `bash -n`.

- [ ] **Step 5: Delete already-merged local branch `feat/laravel-inertia-postgres` (safe `-d` flag only)**

Run:
```powershell
git branch -d feat/laravel-inertia-postgres
```
Expected: `Deleted branch feat/laravel-inertia-postgres (was 1533382).`

- [ ] **Step 6: Commit**

```powershell
git add .gitignore .gitattributes
git commit -m "chore(devops): untrack local raw assets and harden gitignore and eol rules"
```

---

### Task 2: GitHub Actions CI Pipeline (`.github/workflows/ci.yml`)

**Files:**
- Create: `.github/workflows/ci.yml`

**Interfaces:**
- Consumes: `phpunit.xml` (`DB_CONNECTION=pgsql`, `DB_DATABASE=mobilbagus_test`), `composer.json` (`php: ^8.2`, `laravel/pint`, `phpunit`), `package.json` (`npm test`, `npm run build`), `deploy/*.sh`.
- Produces: GitHub Actions workflow `CI` with two parallel jobs: `Backend (PHP 8.2 + PostgreSQL 17)` (`backend`) and `Frontend (Vitest + TypeScript + Vite)` (`frontend`), each with non-blocking security audit steps.

- [ ] **Step 1: Create `.github/workflows/ci.yml`**

Workflow specification:
- `name: CI`
- `on`: `push` (`branches: [main]`), `pull_request` (`branches: [main]`), `workflow_dispatch`
- `concurrency`: `group: ci-${{ github.ref }}`, `cancel-in-progress: true`
- `permissions`: `contents: read`
- Job 1: `backend` (`name: Backend (PHP 8.2 + PostgreSQL 17)`, `runs-on: ubuntu-latest`)
  - `services.postgres`:
    - `image: postgres:17`
    - `env`: `POSTGRES_DB: mobilbagus_test`, `POSTGRES_USER: postgres`, `POSTGRES_PASSWORD: password`
    - `ports: ['5432:5432']`
    - `options: --health-cmd="pg_isready -U postgres -d mobilbagus_test" --health-interval=10s --health-timeout=5s --health-retries=5`
  - Steps:
    1. `actions/checkout@v4`
    2. `shivammathur/setup-php@v2` with `php-version: '8.2'`, `extensions: pdo_pgsql, pgsql, gd, mbstring, xml, curl, openssl, fileinfo, zip`, `coverage: none`
    3. `actions/cache@v4` for Composer cache (`~/.composer/cache`, keyed on `composer.lock`)
    4. `composer install --no-interaction --prefer-dist --optimize-autoloader`
    5. `vendor/bin/pint --test`
    6. Prepare testing `.env` (`cp .env.example .env && php artisan key:generate --ansi`)
    7. Run `php artisan test --ansi` with step `env`:
       - `DB_CONNECTION: pgsql`
       - `DB_HOST: 127.0.0.1`
       - `DB_PORT: 5432`
       - `DB_DATABASE: mobilbagus_test`
       - `DB_USERNAME: postgres`
       - `DB_PASSWORD: password`
    8. Validate deploy shell scripts syntax: `bash -n deploy/*.sh`
    9. Security audit (non-blocking): `composer audit --no-interaction --abandoned=report` with `continue-on-error: true`
- Job 2: `frontend` (`name: Frontend (Vitest + TypeScript + Vite)`, `runs-on: ubuntu-latest`)
  - Steps:
    1. `actions/checkout@v4`
    2. `actions/setup-node@v4` with `node-version: '22'`, `cache: 'npm'`
    3. `npm ci`
    4. `npm test`
    5. `npm run build`
    6. Security audit (non-blocking): `npm audit --audit-level=high` with `continue-on-error: true`

- [ ] **Step 2: Validate `.github/workflows/ci.yml` content and non-blocking audit config (pins Review Focus #3 and #4)**

Run:
```powershell
$yaml = Get-Content .github/workflows/ci.yml -Raw
$required = @(
    "php-version: '8.2'",
    'postgres:17',
    'POSTGRES_DB: mobilbagus_test',
    'pdo_pgsql',
    'gd',
    'vendor/bin/pint --test',
    'php artisan key:generate',
    'php artisan test',
    'bash -n deploy/*.sh',
    'composer audit --no-interaction',
    'npm ci',
    'npm test',
    'npm run build',
    'npm audit --audit-level=high',
    'continue-on-error: true'
)
$missing = $required | Where-Object { -not $yaml.Contains($_) }
if ($missing) { throw "Missing in ci.yml: $($missing -join ', ')" }
$auditNonBlockingCount = ([regex]::Matches($yaml, 'continue-on-error:\s*true')).Count
if ($auditNonBlockingCount -ne 2) { throw "Expected 2 continue-on-error: true steps, found $auditNonBlockingCount" }
Write-Host "CI workflow assertions passed."
```
Expected: `CI workflow assertions passed.` (exit code 0).

- [ ] **Step 3: Commit**

```powershell
git add .github/workflows/ci.yml
git commit -m "ci: add GitHub Actions workflow for PHP 8.2 Postgres tests, Vite build, and non-blocking audits"
```

---

### Task 3: Root `README.md`

**Files:**
- Create: `README.md`

**Interfaces:**
- Consumes: CI workflow filename (`.github/workflows/ci.yml`) and job names (`Backend (PHP 8.2 + PostgreSQL 17)`, `Frontend (Vitest + TypeScript + Vite)`) from Task 2; existing `AGENTS.md`, `docs/adr/README.md`, and `deploy/{nginx.conf,mobilbagus-queue.service,backup.sh}`.
- Produces: Clear repository front page on GitHub covering setup, verification, solo trunk-based GitHub workflow, and Phase 2 VPS roadmap.

- [ ] **Step 1: Create root `README.md`**

Keep concise, accurate, and aligned with settled decisions:
- Project summary: **MOBILBAGUS Padang** (Laravel 12 + Inertia React 19 + TypeScript + Tailwind CSS v4 + PostgreSQL 17).
- GitHub Actions CI status badge pointing to `https://github.com/Abdul-anip/mobilBagus/actions/workflows/ci.yml`.
- Prerequisites & Local Development Setup (PHP 8.2+, Composer, Node 22+, PostgreSQL 17; copy `.env.example`, create DB, `composer install`, `npm install`, `php artisan key:generate`, `php artisan migrate --seed --seeder=DemoSeeder`, `php artisan storage:link`, `composer dev`).
- Verification Commands (`vendor/bin/pint --test`, `php artisan test`, `npm test`, `npm run build`).
- GitHub DevOps & Workflow:
  - Solo trunk-based (`main` for small changes, feature branch + PR for bigger features; no local Git hooks).
  - CI runs automatically on push/PR to `main` (including non-blocking `composer audit` & `npm audit --audit-level=high`).
  - Optional Branch Protection note (available if upgraded to GitHub Pro on private repos, requiring `Backend (PHP 8.2 + PostgreSQL 17)` and `Frontend (Vitest + TypeScript + Vite)`).
- Phase 2 (VPS Deployment Roadmap): link to `docs/adr/0004-single-vps-local-storage-and-database-queued-webpush.md`, `AGENTS.md`, and existing templates in `deploy/` (`nginx.conf`, `mobilbagus-queue.service`, `backup.sh`).

- [ ] **Step 2: Verify all file paths referenced in `README.md` exist**

Run:
```powershell
$paths = @(
    'README.md', '.github/workflows/ci.yml', 'AGENTS.md',
    'docs/adr/README.md', 'docs/adr/0004-single-vps-local-storage-and-database-queued-webpush.md',
    'deploy/nginx.conf', 'deploy/mobilbagus-queue.service', 'deploy/backup.sh'
)
$missing = $paths | Where-Object { -not (Test-Path $_) }
if ($missing) { throw "Missing files: $($missing -join ', ')" }
Write-Host "All referenced README paths exist."
```
Expected: `All referenced README paths exist.` (exit 0).

- [ ] **Step 3: Commit**

```powershell
git add README.md docs/superpowers/plans/2026-12-14-devops-github-cicd-vps-readiness.md
git commit -m "docs(devops): add root README and DevOps GitHub plan"
```

---

### Task 4: Full Local Verification Gate & Clean Push to GitHub

**Files:**
- None (verification and `git push origin main` only)

**Interfaces:**
- Consumes: All commits from Tasks 1–3 on local `main`.
- Produces: Verified green local test/lint/build suite and synced `origin/main` triggering the first GitHub Actions CI run at `https://github.com/Abdul-anip/mobilBagus/actions`.

- [ ] **Step 1: Run full local verification suite (pins Review Focus #5)**

Run:
```powershell
vendor/bin/pint --test
php artisan test
npm test
npm run build
```
Expected:
- `vendor/bin/pint --test`: PASS (0 style issues).
- `php artisan test`: all Feature & Unit tests PASS against PostgreSQL `mobilbagus_test`.
- `npm test`: all Vitest tests PASS.
- `npm run build`: `tsc --noEmit` + `vite build` exit 0 with zero errors.

- [ ] **Step 2: Run final pre-push security & diff audit**

Run:
```powershell
git status
git log origin/main..HEAD --oneline
git diff --stat origin/main..HEAD
git ls-files "*.env*" "*.key" "*.pem" "*.dump" "*.sql" "+62*" "katalog"
```
Expected:
- Working tree clean (`nothing to commit`).
- Only expected DevOps commits listed in `origin/main..HEAD`.
- `git ls-files` sensitive pattern check returns **only** `.env.example`.

- [ ] **Step 3: Push `main` to GitHub (`origin`)**

Run:
```powershell
git push origin main
```
Expected: Fast-forward push succeeds (`36d07a2..<new-sha>  main -> main`).

- [ ] **Step 4: Confirm local/remote sync and surface CI link**

Run:
```powershell
git status -sb
```
Expected: `## main...origin/main` (zero ahead/behind).
Direct user to verify the first CI run at `https://github.com/Abdul-anip/mobilBagus/actions` (`Backend (PHP 8.2 + PostgreSQL 17)` and `Frontend (Vitest + TypeScript + Vite)`).
