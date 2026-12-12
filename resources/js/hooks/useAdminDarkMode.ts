import { useCallback, useEffect, useState } from 'react';

export const ADMIN_DARK_MODE_STORAGE_KEY = 'mobilbagus_admin_dark_mode_v1';
const ADMIN_DARK_MODE_EVENT = 'mobilbagus:admin-dark-mode-change';

function readAdminDarkMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(ADMIN_DARK_MODE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeAdminDarkMode(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ADMIN_DARK_MODE_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage quota errors in private browsing mode
  }
  window.dispatchEvent(new CustomEvent(ADMIN_DARK_MODE_EVENT));
}

export function useAdminDarkMode() {
  const [adminDarkMode, setAdminDarkModeState] = useState<boolean>(() => readAdminDarkMode());

  useEffect(() => {
    const sync = () => setAdminDarkModeState(readAdminDarkMode());

    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === ADMIN_DARK_MODE_STORAGE_KEY) {
        sync();
      }
    };

    window.addEventListener(ADMIN_DARK_MODE_EVENT, sync);
    window.addEventListener('storage', handleStorage);

    return () => {
      window.removeEventListener(ADMIN_DARK_MODE_EVENT, sync);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const setAdminDarkMode = useCallback((enabled: boolean) => {
    writeAdminDarkMode(enabled);
    setAdminDarkModeState(enabled);
  }, []);

  const toggleAdminDarkMode = useCallback(() => {
    const next = !readAdminDarkMode();
    writeAdminDarkMode(next);
    setAdminDarkModeState(next);
  }, []);

  return {
    adminDarkMode,
    setAdminDarkMode,
    toggleAdminDarkMode,
  };
}
