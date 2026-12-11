import { useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Store } from 'lucide-react';
import { cn } from '../../lib/format';

export function AppModeSwitcher({ darkSurface = true }: { darkSurface?: boolean }) {
  const location = useLocation();
  const navigate = useNavigate();
  const isAdmin = location.pathname.startsWith('/admin');

  return (
    <div
      className={cn(
        'inline-flex items-center rounded-xl p-0.5 sm:p-1 text-[11px] sm:text-xs font-semibold border',
        darkSurface
          ? 'border-zinc-700/80 bg-zinc-900/90 text-zinc-300'
          : 'border-zinc-200 bg-zinc-100 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
      )}
    >
      <button
        type="button"
        onClick={() => navigate('/')}
        className={cn(
          'inline-flex min-h-[32px] sm:min-h-0 items-center gap-1 sm:gap-1.5 rounded-lg px-2 py-1 sm:px-2.5 sm:py-1.5 transition cursor-pointer',
          !isAdmin
            ? darkSurface
              ? 'bg-white text-[#0D0D0F] shadow-xs'
              : 'bg-[#0D0D0F] text-white dark:bg-white dark:text-[#0D0D0F]'
            : 'hover:text-white dark:hover:text-white',
        )}
      >
        <Store className="h-3.5 w-3.5" />
        <span className="sm:hidden">Web</span>
        <span className="hidden sm:inline">Web Pelanggan</span>
      </button>
      <button
        type="button"
        onClick={() => navigate('/admin')}
        className={cn(
          'inline-flex min-h-[32px] sm:min-h-0 items-center gap-1 sm:gap-1.5 rounded-lg px-2 py-1 sm:px-2.5 sm:py-1.5 transition cursor-pointer',
          isAdmin
            ? darkSurface
              ? 'bg-white text-[#0D0D0F] shadow-xs'
              : 'bg-[#0D0D0F] text-white dark:bg-white dark:text-[#0D0D0F]'
            : darkSurface
              ? 'hover:text-white'
              : 'hover:text-zinc-900 dark:hover:text-white',
        )}
      >
        <LayoutDashboard className="h-3.5 w-3.5" />
        <span>Admin</span>
      </button>
    </div>
  );
}
