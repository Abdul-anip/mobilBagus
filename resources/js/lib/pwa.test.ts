import { describe, expect, it, vi } from 'vitest';
import {
  getNotificationStatus,
  notifyAdminDevice,
  registerAdminServiceWorker,
  requestNotificationPermission,
} from './pwa';

describe('pwa helpers', () => {
  it('returns unsupported when Notification API is missing', () => {
    expect(getNotificationStatus(undefined)).toBe('unsupported');
  });

  it('returns current Notification.permission when available', () => {
    expect(getNotificationStatus({ permission: 'granted' })).toBe('granted');
    expect(getNotificationStatus({ permission: 'denied' })).toBe('denied');
  });

  it('requests notification permission and returns result', async () => {
    const requestPermission = vi.fn().mockResolvedValue('granted');
    const result = await requestNotificationPermission({
      permission: 'default',
      requestPermission,
    });
    expect(requestPermission).toHaveBeenCalledOnce();
    expect(result).toBe('granted');
  });

  it('registers /sw.js when serviceWorker is supported', async () => {
    const registration = { showNotification: vi.fn() } as unknown as ServiceWorkerRegistration;
    const register = vi.fn().mockResolvedValue(registration);

    const result = await registerAdminServiceWorker({ register });

    expect(register).toHaveBeenCalledWith('/sw.js', { scope: '/' });
    expect(result).toBe(registration);
  });

  it('dispatches OS notification via Service Worker when permission is granted', async () => {
    const showNotification = vi.fn().mockResolvedValue(undefined);
    const result = await notifyAdminDevice(
      {
        title: 'Pesan Baru dari Budi',
        body: 'Tertarik Honda CR-V Turbo 2021',
        url: '/admin/leads',
      },
      {
        permission: 'granted',
        getRegistration: async () => ({ showNotification } as unknown as ServiceWorkerRegistration),
      },
    );

    expect(result).toBe(true);
    expect(showNotification).toHaveBeenCalledWith(
      'Pesan Baru dari Budi',
      expect.objectContaining({
        body: 'Tertarik Honda CR-V Turbo 2021',
        icon: '/icons/icon-192.png',
        data: { url: '/admin/leads' },
      }),
    );
  });

  it('does not dispatch notification when permission is not granted', async () => {
    const showNotification = vi.fn();
    const result = await notifyAdminDevice(
      { title: 'Test', body: 'Body' },
      {
        permission: 'denied',
        getRegistration: async () => ({ showNotification } as unknown as ServiceWorkerRegistration),
      },
    );

    expect(result).toBe(false);
    expect(showNotification).not.toHaveBeenCalled();
  });
});
