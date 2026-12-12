import type { FormEvent } from 'react';
import { useState } from 'react';
import { Head, Link, useForm, usePage } from '@inertiajs/react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { Logo3D } from '../../components/shared/Logo3D';
import { Button, Input } from '../../components/ui/primitives';
import type { ShowroomSettings } from '../../types/showroom';

interface LoginPageProps {
  [key: string]: unknown;
  settings?: ShowroomSettings | null;
  flash?: {
    success?: string | null;
    error?: string | null;
  };
}

export default function AdminLoginPage() {
  const { props } = usePage<LoginPageProps>();
  const brandName = props.settings?.brandName ?? 'MOBILBAGUS';
  const [showPassword, setShowPassword] = useState(false);

  const { data, setData, post, processing, errors, reset } = useForm({
    email: '',
    password: '',
  });

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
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

            {props.flash?.error && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                <span>{props.flash.error}</span>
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
                    aria-invalid={errors.email ? 'true' : undefined}
                    aria-describedby={errors.email ? 'email-error' : undefined}
                    className="pl-9"
                  />
                </div>
                {errors.email && (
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
                    placeholder="Masukkan kata sandi"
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

              <Button type="submit" size="lg" disabled={processing} className="mt-2 w-full">
                {processing ? 'Memverifikasi...' : 'Masuk ke Panel Admin'}
              </Button>
            </form>

            <div className="mt-5 flex items-center gap-2 border-t border-zinc-100 pt-4 text-[11px] leading-snug text-zinc-500">
              <ShieldCheck className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden="true" />
              <span>Sesi disimpan otomatis di perangkat ini untuk akses cepat notifikasi admin.</span>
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
