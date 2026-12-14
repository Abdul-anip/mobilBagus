import type { FormEvent } from 'react';
import { useEffect, useState } from 'react';
import { Head, Link, useForm, usePage } from '@inertiajs/react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { Logo3D } from '../../components/shared/Logo3D';
import { Button, Input } from '../../components/ui/primitives';
import type { SharedFlash, ShowroomSettings } from '../../types/showroom';

interface LoginPageProps {
  [key: string]: unknown;
  settings?: ShowroomSettings | null;
  flash?: SharedFlash;
}

function formatCooldown(seconds: number): string {
  if (seconds < 60) {
    return `${seconds} detik`;
  }
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return secs > 0 ? `${mins} menit ${secs} detik` : `${mins} menit`;
}

export default function AdminLoginPage() {
  const { props } = usePage<LoginPageProps>();
  const brandName = props.settings?.brandName ?? 'MOBILBAGUS';
  const [showPassword, setShowPassword] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState<number>(() =>
    typeof props.flash?.retryAfter === 'number' && props.flash.retryAfter > 0
      ? Math.ceil(props.flash.retryAfter)
      : 0,
  );
  const [cooldownFinished, setCooldownFinished] = useState(false);

  const { data, setData, post, processing, errors, reset } = useForm({
    email: '',
    password: '',
    remember: false,
  });

  const isEmailRateLimitError = Boolean(errors.email && /terlalu banyak percobaan/i.test(errors.email));

  useEffect(() => {
    const incoming = props.flash?.retryAfter;
    if (typeof incoming === 'number' && incoming > 0) {
      setCooldownSeconds(Math.ceil(incoming));
      setCooldownFinished(false);
      reset('password');
    }
  }, [props.flash?.retryAfter, props.flash?.error, errors.email]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => {
        if (prev <= 1) {
          setCooldownFinished(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds > 0]);

  const isLockedOut = cooldownSeconds > 0;
  const showGenericFlashError =
    Boolean(props.flash?.error) && !isLockedOut && !cooldownFinished && !props.flash?.retryAfter;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isLockedOut) return;
    setCooldownFinished(false);
    post('/admin/login', {
      onError: () => reset('password'),
    });
  };

  return (
    <>
      <Head title={`Masuk Admin — ${brandName} Padang`} />

      <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-[#0D0D0F] px-4 py-10 text-white">
        {/* Ambient showroom spotlight glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-40 left-1/2 h-96 w-[36rem] -translate-x-1/2 rounded-full bg-white/[0.06] blur-3xl"
        />

        <div className="relative z-10 w-full max-w-[420px]">
          {/* Showroom Brand Header */}
          <div className="mb-6 flex flex-col items-center text-center">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/15 bg-zinc-900/90 shadow-lg">
              <Logo3D className="h-9" alt={`${brandName} Logo`} spinOnScroll={false} />
            </div>
            <p className="font-display text-base font-bold tracking-[0.14em] text-white">
              {brandName}
            </p>
            <p className="mt-1 text-[11px] font-medium tracking-[0.2em] text-[#C8CCD0]">
              PANEL PEMILIK SHOWROOM
            </p>
          </div>

          {/* White Login Card */}
          <div className="rounded-2xl border border-zinc-200/80 bg-white p-6 text-[#111827] shadow-[0_24px_64px_-16px_rgba(0,0,0,0.65)] sm:p-8">
            <div className="mb-5">
              <h1 className="font-display text-xl font-bold tracking-tight text-[#0D0D0F]">
                Masuk ke Panel Admin
              </h1>
              <p className="mt-1 text-[13px] leading-relaxed text-[#52525B]">
                Kelola stok unit, inspeksi QC, leads pelanggan, dan analitik showroom Padang.
              </p>
            </div>

            {isLockedOut && (
              <div
                role="alert"
                aria-live="polite"
                className="mb-4 flex items-start gap-3 rounded-xl border border-amber-300/90 bg-amber-50/90 p-3.5 text-amber-950"
              >
                <span
                  aria-hidden="true"
                  className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700"
                >
                  <Clock className="h-4 w-4" />
                </span>
                <div className="min-w-0 space-y-1">
                  <p className="font-display text-xs font-bold text-amber-950">
                    Terlalu Banyak Percobaan Masuk
                  </p>
                  <p className="text-xs leading-relaxed text-amber-900">
                    Demi keamanan panel pemilik, akses dibatasi sementara. Silakan coba lagi dalam{' '}
                    <strong className="font-semibold tabular-nums">{formatCooldown(cooldownSeconds)}</strong>.
                  </p>
                  <p className="text-[11px] leading-snug text-amber-800/90">
                    Pastikan email dan kata sandi sudah benar sebelum mencoba kembali.
                  </p>
                </div>
              </div>
            )}

            {!isLockedOut && cooldownFinished && (
              <div
                role="status"
                aria-live="polite"
                className="mb-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>Waktu tunggu selesai. Anda dapat mencoba masuk kembali sekarang.</span>
              </div>
            )}

            {showGenericFlashError && (
              <div
                role="alert"
                aria-live="polite"
                className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                <span>{props.flash?.error}</span>
              </div>
            )}

            {props.flash?.success && (
              <div
                role="status"
                className="mb-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>{props.flash.success}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="email" className="block">
                  Email Pemilik
                </label>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                    aria-hidden="true"
                  />
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    autoFocus
                    required
                    value={data.email}
                    onChange={(e) => setData('email', e.target.value)}
                    placeholder="owner@mobilbaguspadang.com"
                    aria-invalid={errors.email && !isEmailRateLimitError ? 'true' : undefined}
                    aria-describedby={errors.email && !isEmailRateLimitError ? 'email-error' : undefined}
                    className="pl-9"
                  />
                </div>
                {errors.email && !isEmailRateLimitError && (
                  <p id="email-error" role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626]">
                    {errors.email}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="password" className="block">
                  Kata Sandi
                </label>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                    aria-hidden="true"
                  />
                  <Input
                    id="password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={data.password}
                    onChange={(e) => setData('password', e.target.value)}
                    placeholder="Masukkan kata sandi…"
                    aria-invalid={errors.password ? 'true' : undefined}
                    aria-describedby={errors.password ? 'password-error' : undefined}
                    className="pl-9 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                    className="absolute right-1.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {errors.password && (
                  <p id="password-error" role="alert" className="mt-1.5 text-xs font-medium text-[#DC2626]">
                    {errors.password}
                  </p>
                )}
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-zinc-700 cursor-pointer select-none">
                <input
                  id="remember"
                  name="remember"
                  type="checkbox"
                  checked={data.remember}
                  onChange={(e) => setData('remember', e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-300 accent-[#0D0D0F]"
                />
                <span>Ingat saya di perangkat ini</span>
              </label>

              <Button
                type="submit"
                size="lg"
                disabled={processing || isLockedOut}
                className="mt-2 w-full tabular-nums"
              >
                {processing
                  ? 'Memverifikasi…'
                  : isLockedOut
                    ? `Coba Lagi dalam ${formatCooldown(cooldownSeconds)}…`
                    : 'Masuk ke Panel Admin'}
              </Button>
            </form>

            <div className="mt-5 flex items-center gap-2 border-t border-zinc-100 pt-4 text-[11px] leading-snug text-zinc-500">
              <ShieldCheck className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden="true" />
              <span>Centang &ldquo;Ingat saya&rdquo; jika ingin sesi tetap aktif di perangkat ini.</span>
            </div>
          </div>

          {/* Subtle Back Link */}
          <div className="mt-6 text-center">
            <Link
              href="/"
              className="inline-flex items-center text-xs font-medium text-[#C8CCD0] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 rounded-lg px-2 py-1"
            >
              ← Kembali ke Katalog
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
