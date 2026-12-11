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

interface NotificationLike {
  permission: NotificationPermission;
  requestPermission?: () => Promise<NotificationPermission>;
}

interface ServiceWorkerContainerLike {
  register: (scriptURL: string, options?: RegistrationOptions) => Promise<ServiceWorkerRegistration>;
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
