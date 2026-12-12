import { useCallback, useEffect, useState } from 'react';

export const WISHLIST_STORAGE_KEY = 'mobilbagus_wishlist_v1';
const WISHLIST_CHANGE_EVENT = 'mobilbagus:wishlist-change';

function readWishlistIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(WISHLIST_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return Array.from(new Set(parsed.filter((item): item is string => typeof item === 'string' && item.length > 0)));
  } catch {
    return [];
  }
}

function writeWishlistIds(ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage quota errors in private browsing mode
  }
  window.dispatchEvent(new CustomEvent(WISHLIST_CHANGE_EVENT));
}

export function useWishlist() {
  const [wishlistIds, setWishlistIds] = useState<string[]>(() => readWishlistIds());

  useEffect(() => {
    const sync = () => setWishlistIds(readWishlistIds());

    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === WISHLIST_STORAGE_KEY) {
        sync();
      }
    };

    window.addEventListener(WISHLIST_CHANGE_EVENT, sync);
    window.addEventListener('storage', handleStorage);

    return () => {
      window.removeEventListener(WISHLIST_CHANGE_EVENT, sync);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const toggleWishlist = useCallback((id: string) => {
    const current = readWishlistIds();
    const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
    writeWishlistIds(next);
    setWishlistIds(next);
  }, []);

  const isWishlisted = useCallback(
    (id: string) => wishlistIds.includes(id),
    [wishlistIds],
  );

  return {
    wishlistIds,
    wishlistCount: wishlistIds.length,
    toggleWishlist,
    isWishlisted,
  };
}
