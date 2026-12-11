export type NotificationStatus = 'unsupported' | NotificationPermission;

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export interface AdminNotificationPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

export interface PushSubscribeResult {
  ok: boolean;
  endpoint?: string;
  reason?: 'unsupported' | 'missing_vapid_key' | 'denied' | 'invalid_subscription' | 'server_error';
}

export interface PushUnsubscribeResult {
  ok: boolean;
  endpoint: string | null;
}

interface NotificationLike {
  permission: NotificationPermission;
  requestPermission?: () => Promise<NotificationPermission>;
}

interface ServiceWorkerContainerLike {
  register: (scriptURL: string, options?: RegistrationOptions) => Promise<ServiceWorkerRegistration>;
}

interface PushSubscriptionLike {
  endpoint: string;
  toJSON: () => {
    endpoint?: string;
    keys?: {
      p256dh?: string;
      auth?: string;
    };
  };
  unsubscribe: () => Promise<boolean>;
}

interface PushManagerLike {
  getSubscription: () => Promise<PushSubscriptionLike | null>;
  subscribe: (options: PushSubscriptionOptionsInit) => Promise<PushSubscriptionLike>;
}

interface RegistrationWithPushLike {
  pushManager?: PushManagerLike;
  showNotification?: (title: string, options?: NotificationOptions) => Promise<void>;
}

let deferredInstallPrompt: BeforeInstallPromptEvent | null = null;
const installListeners = new Set<() => void>();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event as BeforeInstallPromptEvent;
    installListeners.forEach((cb) => cb());
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    installListeners.forEach((cb) => cb());
  });
}

export function getDeferredInstallPrompt(): BeforeInstallPromptEvent | null {
  return deferredInstallPrompt;
}

export function subscribeInstallPrompt(listener: () => void): () => void {
  installListeners.add(listener);
  return () => installListeners.delete(listener);
}

export async function triggerPwaInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  if (!deferredInstallPrompt) return 'unavailable';
  await deferredInstallPrompt.prompt();
  const choice = await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  installListeners.forEach((cb) => cb());
  return choice.outcome;
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return window.matchMedia?.('(display-mode: standalone)').matches === true || nav.standalone === true;
}

export function getNotificationStatus(
  notifApi: Pick<NotificationLike, 'permission'> | undefined =
    typeof window !== 'undefined' && 'Notification' in window ? window.Notification : undefined,
): NotificationStatus {
  if (!notifApi) return 'unsupported';
  return notifApi.permission;
}

export async function requestNotificationPermission(
  notifApi: NotificationLike | undefined =
    typeof window !== 'undefined' && 'Notification' in window ? window.Notification : undefined,
): Promise<NotificationStatus> {
  if (!notifApi?.requestPermission) return 'unsupported';
  return notifApi.requestPermission();
}

export async function registerAdminServiceWorker(
  swContainer: ServiceWorkerContainerLike | undefined =
    typeof navigator !== 'undefined' && 'serviceWorker' in navigator ? navigator.serviceWorker : undefined,
): Promise<ServiceWorkerRegistration | null> {
  if (!swContainer) return null;
  try {
    return await swContainer.register('/sw.js', { scope: '/' });
  } catch {
    return null;
  }
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = globalThis.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);

  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }

  return outputArray;
}

interface DocumentCsrfLike {
  cookie: string;
  querySelector: (selectors: string) => { content?: string } | null;
}

export function readCsrfHeaders(
  doc: DocumentCsrfLike | undefined = typeof document !== 'undefined' ? document : undefined,
): Record<string, string> {
  if (!doc) return {};

  const xsrfMatch = doc.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
  if (xsrfMatch?.[1]) {
    return { 'X-XSRF-TOKEN': decodeURIComponent(xsrfMatch[1]) };
  }

  const metaToken = doc.querySelector('meta[name="csrf-token"]')?.content;
  if (metaToken) {
    return { 'X-CSRF-TOKEN': metaToken };
  }

  return {};
}

function detectSupportedContentEncoding(): 'aes128gcm' | 'aesgcm' {
  if (typeof window !== 'undefined' && 'PushManager' in window) {
    const pushManagerCtor = window.PushManager as typeof PushManager & {
      supportedContentEncodings?: string[];
    };
    const first = pushManagerCtor.supportedContentEncodings?.[0];
    if (first === 'aes128gcm' || first === 'aesgcm') {
      return first;
    }
  }
  return 'aesgcm';
}

async function resolveServiceWorkerRegistration(
  getRegistration?: () => Promise<RegistrationWithPushLike | null | undefined>,
): Promise<RegistrationWithPushLike | null> {
  if (getRegistration) {
    return (await getRegistration()) ?? null;
  }

  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }

  try {
    const existing = await navigator.serviceWorker.getRegistration('/');
    if (existing) return existing;
    const registered = await registerAdminServiceWorker();
    if (registered) return registered;
    return await navigator.serviceWorker.ready;
  } catch {
    return null;
  }
}

export async function getCurrentPushEndpoint(deps?: {
  getRegistration?: () => Promise<RegistrationWithPushLike | null | undefined>;
}): Promise<string | null> {
  try {
    const registration = await resolveServiceWorkerRegistration(deps?.getRegistration);
    if (!registration?.pushManager) return null;
    const subscription = await registration.pushManager.getSubscription();
    return subscription?.endpoint ?? null;
  } catch {
    return null;
  }
}

export async function subscribeAdminPush(
  vapidPublicKey: string | null | undefined,
  deps?: {
    notifApi?: NotificationLike;
    getRegistration?: () => Promise<RegistrationWithPushLike | null | undefined>;
    fetchImpl?: typeof fetch;
    csrfHeaders?: Record<string, string>;
    contentEncoding?: 'aes128gcm' | 'aesgcm';
  },
): Promise<PushSubscribeResult> {
  if (!vapidPublicKey || !vapidPublicKey.trim()) {
    return { ok: false, reason: 'missing_vapid_key' };
  }

  const notifApi =
    deps && 'notifApi' in deps
      ? deps.notifApi
      : typeof window !== 'undefined' && 'Notification' in window
        ? window.Notification
        : undefined;

  let permission = getNotificationStatus(notifApi);
  if (permission === 'unsupported') {
    return { ok: false, reason: 'unsupported' };
  }
  if (permission === 'default') {
    permission = await requestNotificationPermission(notifApi);
  }
  if (permission !== 'granted') {
    return { ok: false, reason: 'denied' };
  }

  const registration = await resolveServiceWorkerRegistration(deps?.getRegistration);
  if (!registration?.pushManager) {
    return { ok: false, reason: 'unsupported' };
  }

  try {
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey.trim()),
      });
    }

    const json = subscription.toJSON();
    const endpoint = json.endpoint ?? subscription.endpoint;
    const p256dh = json.keys?.p256dh;
    const auth = json.keys?.auth;

    if (!endpoint || !p256dh || !auth) {
      return { ok: false, reason: 'invalid_subscription' };
    }

    const fetchFn = deps?.fetchImpl ?? globalThis.fetch;
    const response = await fetchFn('/admin/push-subscriptions', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        ...(deps?.csrfHeaders ?? readCsrfHeaders()),
      },
      body: JSON.stringify({
        endpoint,
        keys: { p256dh, auth },
        content_encoding: deps?.contentEncoding ?? detectSupportedContentEncoding(),
      }),
    });

    if (!response.ok) {
      return { ok: false, reason: 'server_error' };
    }

    return { ok: true, endpoint };
  } catch {
    return { ok: false, reason: 'server_error' };
  }
}

export async function unsubscribeAdminPush(deps?: {
  getRegistration?: () => Promise<RegistrationWithPushLike | null | undefined>;
  fetchImpl?: typeof fetch;
  csrfHeaders?: Record<string, string>;
}): Promise<PushUnsubscribeResult> {
  try {
    const registration = await resolveServiceWorkerRegistration(deps?.getRegistration);
    if (!registration?.pushManager) {
      return { ok: true, endpoint: null };
    }

    const subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      return { ok: true, endpoint: null };
    }

    const endpoint = subscription.endpoint;
    const fetchFn = deps?.fetchImpl ?? globalThis.fetch;

    try {
      await fetchFn('/admin/push-subscriptions', {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
          ...(deps?.csrfHeaders ?? readCsrfHeaders()),
        },
        body: JSON.stringify({ endpoint }),
      });
    } finally {
      await subscription.unsubscribe();
    }

    return { ok: true, endpoint };
  } catch {
    return { ok: false, endpoint: null };
  }
}

export async function notifyAdminDevice(
  payload: AdminNotificationPayload,
  deps?: {
    permission?: NotificationStatus;
    getRegistration?: () => Promise<ServiceWorkerRegistration | null | undefined>;
  },
): Promise<boolean> {
  const permission = deps?.permission ?? getNotificationStatus();
  if (permission !== 'granted') return false;

  const options: NotificationOptions = {
    body: payload.body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: payload.tag,
    data: { url: payload.url ?? '/admin/leads' },
  };

  try {
    const registration = deps?.getRegistration
      ? await deps.getRegistration()
      : typeof navigator !== 'undefined' && 'serviceWorker' in navigator
        ? await navigator.serviceWorker.ready
        : null;

    if (registration && typeof registration.showNotification === 'function') {
      await registration.showNotification(payload.title, options);
      return true;
    }

    if (typeof window !== 'undefined' && 'Notification' in window) {
      new window.Notification(payload.title, options);
      return true;
    }
  } catch {
    return false;
  }

  return false;
}
