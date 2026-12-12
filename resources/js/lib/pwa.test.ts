import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getCurrentPushEndpoint,
  getNotificationStatus,
  notifyAdminDevice,
  readCsrfHeaders,
  registerAdminServiceWorker,
  requestNotificationPermission,
  subscribeAdminPush,
  unsubscribeAdminPush,
  urlBase64ToUint8Array,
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

  it('converts URL-safe base64 VAPID public key to Uint8Array', () => {
    // "SGVsbG8td29ybGQ_" -> base64 "SGVsbG8td29ybGQ/" -> "Hello-world?"
    const bytes = urlBase64ToUint8Array('SGVsbG8td29ybGQ');
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(Array.from(bytes)).toEqual([72, 101, 108, 108, 111, 45, 119, 111, 114, 108, 100]);
  });

  it('returns null from getCurrentPushEndpoint when pushManager is unavailable', async () => {
    expect(await getCurrentPushEndpoint({ getRegistration: async () => null })).toBeNull();
    expect(await getCurrentPushEndpoint({ getRegistration: async () => ({}) })).toBeNull();
  });

  it('falls back gracefully when subscribing without VAPID key or PushManager support', async () => {
    expect(await subscribeAdminPush(null)).toEqual({ ok: false, reason: 'missing_vapid_key' });

    const unsupported = await subscribeAdminPush('SGVsbG8td29ybGQ', {
      notifApi: { permission: 'granted' },
      getRegistration: async () => null,
    });
    expect(unsupported).toEqual({ ok: false, reason: 'unsupported' });

    const denied = await subscribeAdminPush('SGVsbG8td29ybGQ', {
      notifApi: { permission: 'denied' },
      getRegistration: async () => ({}),
    });
    expect(denied).toEqual({ ok: false, reason: 'denied' });
  });

  it('subscribes via PushManager and posts JSON subscription payload to /admin/push-subscriptions', async () => {
    const endpoint = 'https://fcm.googleapis.com/fcm/send/device-123';
    const subscribe = vi.fn().mockResolvedValue({
      endpoint,
      toJSON: () => ({
        endpoint,
        keys: { p256dh: 'test-p256dh-key', auth: 'test-auth-token' },
      }),
      unsubscribe: vi.fn().mockResolvedValue(true),
    });
    const getSubscription = vi.fn().mockResolvedValue(null);
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true } as Response);

    const result = await subscribeAdminPush('SGVsbG8td29ybGQ', {
      notifApi: { permission: 'granted' },
      getRegistration: async () => ({
        pushManager: { getSubscription, subscribe },
      }),
      fetchImpl: fetchImpl as unknown as typeof fetch,
      csrfHeaders: { 'X-CSRF-TOKEN': 'csrf-token-123' },
      contentEncoding: 'aes128gcm',
    });

    expect(result).toEqual({ ok: true, endpoint });
    expect(subscribe).toHaveBeenCalledWith(
      expect.objectContaining({
        userVisibleOnly: true,
        applicationServerKey: expect.any(Uint8Array),
      }),
    );
    expect(fetchImpl).toHaveBeenCalledWith(
      '/admin/push-subscriptions',
      expect.objectContaining({
        method: 'POST',
        credentials: 'same-origin',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          'X-CSRF-TOKEN': 'csrf-token-123',
        }),
        body: JSON.stringify({
          endpoint,
          keys: { p256dh: 'test-p256dh-key', auth: 'test-auth-token' },
          content_encoding: 'aes128gcm',
        }),
      }),
    );
  });

  it('unsubscribes active push subscription and calls DELETE /admin/push-subscriptions', async () => {
    const endpoint = 'https://fcm.googleapis.com/fcm/send/device-logout';
    const unsubscribe = vi.fn().mockResolvedValue(true);
    const getSubscription = vi.fn().mockResolvedValue({
      endpoint,
      toJSON: () => ({ endpoint }),
      unsubscribe,
    });
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true } as Response);

    const result = await unsubscribeAdminPush({
      getRegistration: async () => ({
        pushManager: { getSubscription, subscribe: vi.fn() },
      }),
      fetchImpl: fetchImpl as unknown as typeof fetch,
      csrfHeaders: { 'X-CSRF-TOKEN': 'csrf-token-123' },
    });

    expect(result).toEqual({ ok: true, endpoint });
    expect(fetchImpl).toHaveBeenCalledWith(
      '/admin/push-subscriptions',
      expect.objectContaining({
        method: 'DELETE',
        body: JSON.stringify({ endpoint }),
      }),
    );
    expect(unsubscribe).toHaveBeenCalledOnce();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('prioritizes XSRF-TOKEN cookie over stale meta csrf-token during Inertia SPA sessions', async () => {
    const fakeDocument = {
      cookie: 'other=1; XSRF-TOKEN=fresh-cookie-token%3D%3D; theme=dark',
      querySelector: vi.fn().mockReturnValue({ content: 'stale-meta-token' }),
    };

    expect(readCsrfHeaders(fakeDocument)).toEqual({
      'X-XSRF-TOKEN': 'fresh-cookie-token==',
    });

    const metaOnlyDocument = {
      cookie: 'other=1',
      querySelector: vi.fn().mockReturnValue({ content: 'meta-fallback-token' }),
    };

    expect(readCsrfHeaders(metaOnlyDocument)).toEqual({
      'X-CSRF-TOKEN': 'meta-fallback-token',
    });

    vi.stubGlobal('document', fakeDocument);

    const endpoint = 'https://fcm.googleapis.com/fcm/send/device-after-relogin';
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true } as Response);

    const result = await subscribeAdminPush('SGVsbG8td29ybGQ', {
      notifApi: { permission: 'granted' },
      getRegistration: async () => ({
        pushManager: {
          getSubscription: vi.fn().mockResolvedValue({
            endpoint,
            toJSON: () => ({
              endpoint,
              keys: { p256dh: 'p256dh-val', auth: 'auth-val' },
            }),
            unsubscribe: vi.fn().mockResolvedValue(true),
          }),
          subscribe: vi.fn(),
        },
      }),
      fetchImpl: fetchImpl as unknown as typeof fetch,
      contentEncoding: 'aes128gcm',
    });

    expect(result).toEqual({ ok: true, endpoint });
    const [, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    expect(headers['X-XSRF-TOKEN']).toBe('fresh-cookie-token==');
    expect(headers['X-CSRF-TOKEN']).toBeUndefined();
  });
});
