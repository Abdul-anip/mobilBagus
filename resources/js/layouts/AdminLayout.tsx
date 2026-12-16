import { useEffect, useState } from 'react';
import { Link, usePage } from '@inertiajs/react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  BarChart3,
  Car,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  Moon,
  Settings,
  Sun,
  Users,
} from 'lucide-react';
import { cn } from '../lib/format';
import { registerAdminServiceWorker } from '../lib/pwa';
import { useAdminDarkMode } from '../hooks/useAdminDarkMode';
import type { InertiaSharedProps } from '../types/showroom';
import { AppModeSwitcher } from '../components/shared/AppModeSwitcher';
import { FlashToaster } from '../components/shared/FlashToaster';
import { Logo3D } from '../components/shared/Logo3D';
import { PageTransition } from '../components/shared/PageTransition';

interface AdminNavItem {
  to: string;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
  end?: boolean;
  badge?: number;
}

export function AdminLayout({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const { url, props } = usePage<InertiaSharedProps>();
  const { settings, navCounts } = props;
  const { adminDarkMode, toggleAdminDarkMode } = useAdminDarkMode();
  const prefersReducedMotion = useReducedMotion();

  const pathname = url.split('?')[0] || '/admin';
  const pillTransition = prefersReducedMotion
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 420, damping: 32 };

  useEffect(() => {
    void registerAdminServiceWorker();
  }, []);

  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) return;
    meta.content = adminDarkMode ? '#121215' : '#FFFFFF';
    return () => {
      meta.content = '#0D0D0F';
    };
  }, [adminDarkMode]);

  const canAccessLeads = props.auth.user?.role !== 'qc';

  const navItems: AdminNavItem[] = [
    { to: '/admin', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard, end: true },
    {
      to: '/admin/inventory',
      label: 'Stok Unit',
      shortLabel: 'Stok',
      icon: Car,
      badge: navCounts?.readyVehiclesCount,
    },
    ...(canAccessLeads
      ? [
          {
            to: '/admin/leads',
            label: 'Leads & Minat',
            shortLabel: 'Leads',
            icon: Users,
            badge: navCounts?.activeLeadsCount,
          },
        ]
      : []),
    { to: '/admin/analitik', label: 'Analitik', shortLabel: 'Analitik', icon: BarChart3 },
    { to: '/admin/settings', label: 'Pengaturan', shortLabel: 'Setelan', icon: Settings },
  ];

  const isNavActive = (item: AdminNavItem): boolean => {
    if (item.end) {
      return pathname === item.to || pathname === `${item.to}/`;
    }
    return pathname === item.to || pathname.startsWith(`${item.to}/`);
  };

  // Mobile floating dock: Home emphasized in the center
  const mobileDockItems = canAccessLeads
    ? [
        { ...navItems[1], isCenter: false },
        { ...navItems[2], isCenter: false },
        { ...navItems[0], isCenter: true },
        { ...navItems[3], isCenter: false },
        { ...navItems[4], isCenter: false },
      ]
    : [
        { ...navItems[1], isCenter: false },
        { ...navItems[0], isCenter: true },
        { ...navItems[2], isCenter: false },
        { ...navItems[3], isCenter: false },
      ];

  return (
    <div className={cn(adminDarkMode && 'dark')}>
      <FlashToaster />
      <div className="flex min-h-dvh bg-[#F6F7F9] text-zinc-900 transition-colors dark:bg-[#0B0B0D] dark:text-zinc-100">
        {/* Desktop Collapsible Obsidian Sidebar */}
        <aside
          className={cn(
            'hidden shrink-0 flex-col border-r border-zinc-800 bg-[#0D0D0F] text-white transition-[width] duration-200 lg:sticky lg:top-0 lg:flex lg:h-screen',
            collapsed ? 'w-[74px]' : 'w-64',
          )}
        >
          <div className="flex h-16 items-center justify-between border-b border-zinc-800 px-3.5">
            <Link href="/admin" className="flex items-center gap-2.5">
              <Logo3D className={collapsed ? 'h-4' : 'h-8'} alt="MOBILBAGUS" />
              {!collapsed && (
                <div className="leading-tight truncate">
                  <span className="font-display text-xs font-bold tracking-wider text-white">
                    {settings.brandName}
                  </span>
                  <span className="block text-[10px] text-zinc-400">Panel Pemilik</span>
                </div>
              )}
            </Link>
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              aria-label="Toggle sidebar"
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white cursor-pointer"
            >
              {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </button>
          </div>

          <nav className="flex-1 space-y-1 overflow-y-auto overscroll-contain px-3 py-4">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = isNavActive(item);
              return (
                <Link
                  key={item.to}
                  href={item.to}
                  prefetch
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'group flex min-h-[42px] items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition',
                    isActive
                      ? 'bg-white text-[#0D0D0F] shadow-xs'
                      : 'text-zinc-400 hover:bg-zinc-800/80 hover:text-white',
                  )}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon
                      className={cn(
                        'h-4 w-4 shrink-0',
                        isActive ? 'text-[#0D0D0F]' : 'text-zinc-400 group-hover:text-white',
                      )}
                    />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </span>
                  {!collapsed && item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
                        isActive ? 'bg-[#0D0D0F] text-white' : 'bg-zinc-800 text-zinc-300',
                      )}
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          {!collapsed && (
            <div className="border-t border-zinc-800 p-3.5">
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 p-3">
                <p className="text-[11px] font-semibold text-white">Showroom Padang</p>
                <p className="mt-0.5 text-[10px] text-zinc-400 truncate">{settings.address}</p>
              </div>
            </div>
          )}
        </aside>

        {/* Main Workspace */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/95 pt-safe px-safe backdrop-blur-md dark:border-zinc-800 dark:bg-[#121215]/95">
            <div className="flex h-14 items-center justify-between gap-2 px-3 sm:px-6 lg:h-16">
              <Link href="/admin" className="flex min-w-0 items-center gap-2 lg:hidden">
                <Logo3D className="h-7 shrink-0" alt="MOBILBAGUS" />
                <span className="hidden truncate font-display text-xs font-bold tracking-wider text-zinc-900 dark:text-white min-[380px]:inline">
                  {settings.brandName}
                </span>
              </Link>
              <div className="hidden lg:block text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Panel Pemilik Showroom
              </div>

              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={toggleAdminDarkMode}
                  aria-label="Ganti tema Admin"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 sm:h-10 sm:w-10 cursor-pointer"
                >
                  {adminDarkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                </button>

                <AppModeSwitcher darkSurface={false} />
              </div>
            </div>
          </header>

          <main className="mx-auto w-full max-w-[1440px] flex-1 pt-4 pb-[calc(7.5rem+env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:p-6 lg:pb-6">
            <PageTransition transitionKey={pathname}>
              {children}
            </PageTransition>
          </main>

          {/* Subtle bottom fade behind mobile floating dock */}
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-x-0 bottom-0 z-20 h-20 bg-gradient-to-t from-[#F6F7F9]/90 via-[#F6F7F9]/45 to-transparent dark:from-[#0B0B0D]/90 dark:via-[#0B0B0D]/45 lg:hidden"
          />

          {/* Admin Mobile Floating Frosted-Glass Capsule Navigation Dock */}
          <nav
            aria-label="Navigasi Admin Mobile"
            className="fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom))] left-1/2 z-30 w-max max-w-[calc(100vw-1rem)] -translate-x-1/2 rounded-full border border-white/80 bg-white/75 p-1.5 max-[360px]:p-1 ring-1 ring-black/[0.06] shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_14px_34px_-6px_rgba(13,13,15,0.18),0_4px_12px_-2px_rgba(13,13,15,0.08)] backdrop-blur-xl backdrop-saturate-150 dark:border-white/15 dark:bg-[#18181B]/75 dark:ring-black/40 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_14px_34px_-6px_rgba(0,0,0,0.55)] lg:hidden"
          >
            <div className="flex items-center gap-1 max-[360px]:gap-0.5">
              {mobileDockItems.map((item) => {
                const Icon = item.icon;
                const isActive = isNavActive(item);
                return (
                  <Link
                    key={item.to}
                    href={item.to}
                    prefetch
                    aria-label={item.label}
                    aria-current={isActive ? 'page' : undefined}
                    className={cn(
                      'relative inline-flex items-center justify-center gap-2 max-[360px]:gap-1.5 rounded-full touch-manipulation transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/35 dark:focus-visible:ring-white/40',
                      item.isCenter ? 'h-[50px] max-[360px]:h-11' : 'h-11 max-[360px]:h-10',
                      isActive
                        ? cn(
                            'text-white dark:text-[#0D0D0F]',
                            item.isCenter ? 'px-4 max-[360px]:px-3' : 'px-3.5 max-[360px]:px-2.5',
                          )
                        : item.isCenter
                          ? 'w-[50px] max-[360px]:w-11 bg-white/90 text-zinc-900 ring-1 ring-black/[0.08] shadow-sm hover:bg-white dark:bg-zinc-800/90 dark:text-zinc-100 dark:ring-white/10 dark:hover:bg-zinc-700'
                          : 'w-11 max-[360px]:w-10 text-zinc-600 hover:bg-black/[0.05] hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-white/10 dark:hover:text-white',
                    )}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="admin-dock-pill"
                        transition={pillTransition}
                        className="absolute inset-0 rounded-full bg-[#0D0D0F] shadow-[0_4px_12px_rgba(13,13,15,0.22)] dark:bg-white dark:shadow-[0_4px_12px_rgba(0,0,0,0.4)]"
                      />
                    )}
                    <span className="relative z-10 flex items-center justify-center">
                      <Icon
                        className={cn(
                          'shrink-0',
                          item.isCenter ? 'h-5 w-5' : 'h-[18px] w-[18px]',
                          isActive && 'stroke-[2.25]',
                        )}
                        aria-hidden="true"
                      />
                      {!isActive && item.badge !== undefined && item.badge > 0 && (
                        <span className="absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#0D0D0F] px-1 text-[9px] font-bold text-white ring-2 ring-white dark:bg-white dark:text-[#0D0D0F] dark:ring-[#18181B] tabular-nums">
                          {item.badge}
                        </span>
                      )}
                    </span>
                    {isActive && (
                      <span className="relative z-10 whitespace-nowrap text-xs max-[360px]:text-[11px] font-semibold leading-none">
                        {item.shortLabel}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </nav>
        </div>
      </div>
    </div>
  );
}
