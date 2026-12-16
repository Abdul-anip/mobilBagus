import { useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import { motion, useReducedMotion } from 'framer-motion';
import { Award, Car, ExternalLink, Heart, Lock, MapPin, MessageCircle, Move } from 'lucide-react';
import { cn } from '../lib/format';
import { useWishlist } from '../hooks/useWishlist';
import type { InertiaSharedProps } from '../types/showroom';
import { AppModeSwitcher } from '../components/shared/AppModeSwitcher';
import { AdminInquiryModal } from '../components/shared/AdminInquiryModal';
import { FlashToaster } from '../components/shared/FlashToaster';
import { Logo3D } from '../components/shared/Logo3D';
import { PageTransition } from '../components/shared/PageTransition';

export function CustomerLayout({ children }: { children: React.ReactNode }) {
  const [inquiryOpen, setInquiryOpen] = useState(false);
  const [mapInteractive, setMapInteractive] = useState(false);
  const { url, props } = usePage<InertiaSharedProps>();
  const { auth, settings } = props;
  const { wishlistCount } = useWishlist();
  const prefersReducedMotion = useReducedMotion();

  const [pathname, search = ''] = url.split('?');
  const isVehicleDetail = pathname.startsWith('/mobil/');
  const isWishlistView = pathname === '/' && new URLSearchParams(search).get('wishlist') === '1';
  const isCatalogActive = pathname === '/' && !isWishlistView;
  const isSoldActive = pathname === '/terjual';
  const pageKey = isWishlistView ? '/?wishlist=1' : pathname;
  const isAdminAuthenticated = Boolean(auth?.user);

  const pillTransition = prefersReducedMotion
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 420, damping: 32 };

  const handleToggleWishlistView = () => {
    const target = isWishlistView ? '/' : '/?wishlist=1';
    router.visit(target, {
      preserveState: pathname === '/',
      preserveScroll: pathname === '/',
    });
  };

  const instagramSlug = settings.instagramHandle.replace(/^@/, '');
  const tiktokHandle = settings.tiktokHandle.startsWith('@')
    ? settings.tiktokHandle
    : `@${settings.tiktokHandle}`;
  const mapsEmbedQuery = settings.address.trim() || `${settings.brandName} Padang`;
  const mapsEmbedSrc = `https://www.google.com/maps?q=${encodeURIComponent(mapsEmbedQuery)}&z=16&output=embed`;

  return (
    <div className="flex min-h-dvh flex-col bg-[#F6F7F9] text-[#111827]">
      <FlashToaster />

      {/* Mobile Sticky Obsidian Header (< md) */}
      <header className="sticky top-0 z-40 border-b border-zinc-800/90 bg-[#0D0D0F]/95 text-white backdrop-blur-md pt-safe px-safe md:hidden">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2.5 px-3.5 sm:px-6">
          <Link href="/" className="flex min-w-0 items-center gap-2 shrink-0">
            <Logo3D className="h-7 sm:h-8" alt="MOBILBAGUS Logo" />
            <div className="hidden min-[360px]:block leading-tight">
              <span className="font-display text-xs sm:text-sm font-bold tracking-wider text-white">
                {settings.brandName}
              </span>
              <span className="hidden sm:block text-[10px] tracking-widest text-zinc-400">
                PADANG SHOWROOM
              </span>
            </div>
          </Link>

          {isAdminAuthenticated && <AppModeSwitcher darkSurface />}
        </div>
      </header>

      {/* Desktop Floating Top Dynamic Island Navbar (md+) */}
      <header className="pointer-events-none fixed inset-x-0 top-4 z-40 hidden justify-center px-4 md:flex">
        <div className="pointer-events-auto flex w-max max-w-full items-center gap-1.5 rounded-full border border-white/15 bg-[#0D0D0F]/82 px-2 py-1.5 text-white ring-1 ring-black/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_16px_40px_-8px_rgba(0,0,0,0.42),0_4px_12px_-2px_rgba(0,0,0,0.2)] backdrop-blur-xl backdrop-saturate-150">
          {/* Brand */}
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2 rounded-full py-1 pl-2 pr-2.5 transition-colors hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
          >
            <Logo3D className="h-7" alt="MOBILBAGUS Logo" />
            <span className="hidden font-display text-xs font-bold tracking-wider text-white lg:inline">
              {settings.brandName}
            </span>
          </Link>

          <span aria-hidden="true" className="h-5 w-px shrink-0 bg-white/12" />

          {/* Desktop Dynamic Island Nav Pills (Gaya B: Icon + Label Always Visible, Sliding Active Pill) */}
          <nav aria-label="Navigasi Utama" className="flex items-center gap-1">
            <Link
              href="/"
              prefetch
              aria-current={isCatalogActive ? 'page' : undefined}
              className={cn(
                'relative inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50',
                isCatalogActive ? 'text-[#0D0D0F]' : 'text-zinc-300 hover:bg-white/8 hover:text-white',
              )}
            >
              {isCatalogActive && (
                <motion.span
                  layoutId="customer-island-pill"
                  transition={pillTransition}
                  className="absolute inset-0 rounded-full bg-white shadow-xs"
                />
              )}
              <Car className="relative z-10 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="relative z-10 whitespace-nowrap">Katalog</span>
            </Link>

            <Link
              href="/terjual"
              prefetch
              aria-current={isSoldActive ? 'page' : undefined}
              className={cn(
                'relative inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50',
                isSoldActive ? 'text-[#0D0D0F]' : 'text-zinc-300 hover:bg-white/8 hover:text-white',
              )}
            >
              {isSoldActive && (
                <motion.span
                  layoutId="customer-island-pill"
                  transition={pillTransition}
                  className="absolute inset-0 rounded-full bg-white shadow-xs"
                />
              )}
              <Award className="relative z-10 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="relative z-10 whitespace-nowrap">Terjual</span>
            </Link>

            <button
              type="button"
              onClick={handleToggleWishlistView}
              aria-label="Favorit"
              aria-pressed={isWishlistView}
              className={cn(
                'relative inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 cursor-pointer',
                isWishlistView ? 'text-[#0D0D0F]' : 'text-zinc-300 hover:bg-white/8 hover:text-white',
              )}
            >
              {isWishlistView && (
                <motion.span
                  layoutId="customer-island-pill"
                  transition={pillTransition}
                  className="absolute inset-0 rounded-full bg-white shadow-xs"
                />
              )}
              <Heart
                className={cn('relative z-10 h-3.5 w-3.5 shrink-0', isWishlistView && 'fill-current')}
                aria-hidden="true"
              />
              <span className="relative z-10 whitespace-nowrap">Favorit</span>
              {wishlistCount > 0 && (
                <span
                  className={cn(
                    'relative z-10 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold tabular-nums',
                    isWishlistView ? 'bg-[#0D0D0F] text-white' : 'bg-white/15 text-white',
                  )}
                >
                  {wishlistCount}
                </span>
              )}
            </button>
          </nav>

          <span aria-hidden="true" className="h-5 w-px shrink-0 bg-white/12" />

          {/* Right Actions */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setInquiryOpen(true)}
              aria-label="Hubungi Admin"
              className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-white/12 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 cursor-pointer"
            >
              <MessageCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Hubungi Admin</span>
            </button>

            {isAdminAuthenticated && <AppModeSwitcher darkSurface />}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="min-w-0 flex-1">
        <PageTransition transitionKey={pageKey}>
          {children}
        </PageTransition>
      </main>

      {/* Mobile Floating Frosted-Glass Navigation Dock (hidden on Vehicle Detail where sticky CTA lives) */}
      {!isVehicleDetail && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-x-0 bottom-0 z-20 h-20 bg-gradient-to-t from-[#F6F7F9]/90 via-[#F6F7F9]/45 to-transparent md:hidden"
          />
          <nav
            aria-label="Navigasi Mobile"
            className="fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom))] left-1/2 z-30 w-max max-w-[calc(100vw-1rem)] -translate-x-1/2 rounded-full border border-white/80 bg-white/75 p-1.5 max-[360px]:p-1 ring-1 ring-black/[0.06] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_14px_34px_-6px_rgba(13,13,15,0.18),0_4px_12px_-2px_rgba(13,13,15,0.08)] backdrop-blur-xl backdrop-saturate-150 md:hidden"
          >
          <div className="flex items-center gap-1 max-[360px]:gap-0.5">
            <Link
              href="/"
              prefetch
              aria-label="Katalog Mobil"
              aria-current={isCatalogActive ? 'page' : undefined}
              className={cn(
                'relative inline-flex h-11 max-[360px]:h-10 items-center justify-center gap-2 max-[360px]:gap-1.5 rounded-full touch-manipulation transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/35',
                isCatalogActive
                  ? 'px-3.5 max-[360px]:px-2.5 text-white'
                  : 'w-11 max-[360px]:w-10 text-zinc-600 hover:bg-black/[0.05] hover:text-zinc-900',
              )}
            >
              {isCatalogActive && (
                <motion.span
                  layoutId="customer-dock-pill"
                  transition={pillTransition}
                  className="absolute inset-0 rounded-full bg-[#0D0D0F] shadow-[0_4px_12px_rgba(13,13,15,0.22)]"
                />
              )}
              <Car
                className={cn('relative z-10 h-[18px] w-[18px] shrink-0', isCatalogActive && 'stroke-[2.25]')}
                aria-hidden="true"
              />
              {isCatalogActive && (
                <span className="relative z-10 whitespace-nowrap text-xs max-[360px]:text-[11px] font-semibold leading-none">
                  Katalog
                </span>
              )}
            </Link>

            <Link
              href="/terjual"
              prefetch
              aria-label="Unit Terjual"
              aria-current={isSoldActive ? 'page' : undefined}
              className={cn(
                'relative inline-flex h-11 max-[360px]:h-10 items-center justify-center gap-2 max-[360px]:gap-1.5 rounded-full touch-manipulation transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/35',
                isSoldActive
                  ? 'px-3.5 max-[360px]:px-2.5 text-white'
                  : 'w-11 max-[360px]:w-10 text-zinc-600 hover:bg-black/[0.05] hover:text-zinc-900',
              )}
            >
              {isSoldActive && (
                <motion.span
                  layoutId="customer-dock-pill"
                  transition={pillTransition}
                  className="absolute inset-0 rounded-full bg-[#0D0D0F] shadow-[0_4px_12px_rgba(13,13,15,0.22)]"
                />
              )}
              <Award
                className={cn('relative z-10 h-[18px] w-[18px] shrink-0', isSoldActive && 'stroke-[2.25]')}
                aria-hidden="true"
              />
              {isSoldActive && (
                <span className="relative z-10 whitespace-nowrap text-xs max-[360px]:text-[11px] font-semibold leading-none">
                  Terjual
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={handleToggleWishlistView}
              aria-label="Favorit"
              aria-pressed={isWishlistView}
              className={cn(
                'relative inline-flex h-11 max-[360px]:h-10 items-center justify-center gap-2 max-[360px]:gap-1.5 rounded-full touch-manipulation transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/35 cursor-pointer',
                isWishlistView
                  ? 'px-3.5 max-[360px]:px-2.5 text-white'
                  : 'w-11 max-[360px]:w-10 text-zinc-600 hover:bg-black/[0.05] hover:text-zinc-900',
              )}
            >
              {isWishlistView && (
                <motion.span
                  layoutId="customer-dock-pill"
                  transition={pillTransition}
                  className="absolute inset-0 rounded-full bg-[#0D0D0F] shadow-[0_4px_12px_rgba(13,13,15,0.22)]"
                />
              )}
              <span className="relative z-10 flex items-center justify-center">
                <Heart
                  className={cn('h-[18px] w-[18px] shrink-0', isWishlistView && 'fill-current')}
                  aria-hidden="true"
                />
                {!isWishlistView && wishlistCount > 0 && (
                  <span className="absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#0D0D0F] px-1 text-[9px] font-bold text-white ring-2 ring-white tabular-nums">
                    {wishlistCount}
                  </span>
                )}
              </span>
              {isWishlistView && (
                <span className="relative z-10 whitespace-nowrap text-xs max-[360px]:text-[11px] font-semibold leading-none">
                  Favorit
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setInquiryOpen(true)}
              aria-label="Hubungi Admin"
              className="inline-flex h-11 max-[360px]:h-10 items-center justify-center gap-1.5 rounded-full bg-white/90 px-3.5 max-[360px]:px-2.5 text-xs max-[360px]:text-[11px] font-semibold text-zinc-900 ring-1 ring-black/[0.08] shadow-xs touch-manipulation transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/35 cursor-pointer"
            >
              <MessageCircle className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap leading-none">Admin</span>
            </button>
          </div>
          </nav>
        </>
      )}

      {/* Minimalist Obsidian Footer */}
      <footer
        className={cn(
          'mt-8 sm:mt-12 border-t border-zinc-800 bg-[#0D0D0F] text-zinc-400',
          isVehicleDetail
            ? 'pb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:pb-0'
            : 'pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:pb-0',
        )}
      >
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 sm:py-12 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-4">
            <div className="flex items-center gap-3">
              <img src="/mobilbagus-logo.png" alt="MOBILBAGUS" className="h-10 w-auto object-contain" />
              <div>
                <p className="font-display text-base font-bold text-white">{settings.brandName}</p>
                <p className="text-xs text-zinc-400">Showroom Mobil Bekas Berkualitas & Terinspeksi</p>
              </div>
            </div>
            <p className="mt-4 max-w-md text-xs leading-relaxed text-zinc-400">
              Pilihan mobil bekas terkurasi di Kota Padang dengan kondisi transparan,
              dokumen lengkap, serta kemudahan transaksi Cash dan Kredit.
            </p>
          </div>

          {/* Interactive + Tap-Safe Google Maps Location Preview */}
          <div className="lg:order-3 lg:col-span-4">
            <h4 className="font-display text-xs font-semibold uppercase tracking-wider text-white">
              Lokasi Showroom
            </h4>
            <div className="mt-3 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/90">
              <div className="relative aspect-[16/9] w-full bg-zinc-900">
                <iframe
                  title={`Peta lokasi ${settings.brandName} Padang`}
                  src={mapsEmbedSrc}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  className={cn(
                    'h-full w-full border-0',
                    mapInteractive ? 'pointer-events-auto' : 'pointer-events-none lg:pointer-events-auto',
                  )}
                />

                {!mapInteractive ? (
                  <button
                    type="button"
                    onClick={() => setMapInteractive(true)}
                    aria-label="Ketuk untuk mengaktifkan interaksi zoom dan geser peta"
                    className="absolute inset-0 flex items-end justify-start bg-gradient-to-t from-black/45 via-transparent to-transparent p-2.5 text-left transition-opacity hover:from-black/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/60 lg:hidden cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-[#0D0D0F]/85 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-md">
                      <Move className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>Ketuk untuk geser peta</span>
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setMapInteractive(false)}
                    aria-label="Kunci peta agar scroll halaman kembali mulus"
                    className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full border border-white/20 bg-[#0D0D0F]/85 px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm backdrop-blur-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 lg:hidden cursor-pointer"
                  >
                    <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>Kunci scroll</span>
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between gap-2.5 border-t border-zinc-800 bg-[#121215] px-3 py-2.5">
                <span className="min-w-0 truncate text-[11px] text-zinc-400">
                  {settings.address}
                </span>
                <a
                  href={settings.mapsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0D0D0F] transition-colors hover:bg-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
                >
                  <span>Buka Maps</span>
                  <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-6 lg:order-2 lg:col-span-4">
            <div>
              <h4 className="font-display text-xs font-semibold uppercase tracking-wider text-white">
                Showroom Padang
              </h4>
              <ul className="mt-3 space-y-2 text-xs">
                <li className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
                  <span className="break-words">{settings.address}</span>
                </li>
                <li>{settings.operatingHours}</li>
                <li className="flex items-start gap-2 pt-0.5">
                  <MessageCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                  <span className="break-words">
                    WhatsApp: <span className="font-semibold text-white">{settings.whatsappDisplay}</span> ({settings.picName})
                  </span>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="font-display text-xs font-semibold uppercase tracking-wider text-white">
                Kanal Resmi
              </h4>
              <ul className="mt-3 space-y-2 text-xs">
                <li>
                  <a
                    href={`https://www.instagram.com/${instagramSlug}/`}
                    target="_blank"
                    rel="noreferrer"
                    className="transition-colors hover:text-white"
                  >
                    Instagram {settings.instagramHandle}
                  </a>
                </li>
                <li>
                  <a
                    href={`https://www.tiktok.com/${tiktokHandle}`}
                    target="_blank"
                    rel="noreferrer"
                    className="transition-colors hover:text-white"
                  >
                    TikTok {settings.tiktokHandle}
                  </a>
                </li>
                <li>
                  <a
                    href={settings.mapsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="transition-colors hover:text-white"
                  >
                    Google Maps Lokasi Showroom
                  </a>
                </li>
                <li>
                  <Link href="/terjual" className="transition-colors hover:text-white">
                    Galeri Unit Terjual
                  </Link>
                </li>
                {isAdminAuthenticated && (
                  <li>
                    <Link href="/admin" className="text-zinc-300 underline-offset-4 hover:underline">
                      Buka Panel Pemilik →
                    </Link>
                  </li>
                )}
              </ul>
            </div>
          </div>
        </div>
        <div className="border-t border-zinc-800/80 py-4 text-center text-[11px] text-zinc-500">
          © 2026 {settings.brandName} Padang
        </div>
      </footer>

      <AdminInquiryModal open={inquiryOpen} onClose={() => setInquiryOpen(false)} />
    </div>
  );
}
