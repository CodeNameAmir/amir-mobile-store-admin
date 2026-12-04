import type { PushSubscriptionPayload } from '../types/admin';

export type BrowserPushPermission = NotificationPermission | 'unsupported';

export interface PushSupportInfo {
  notificationApiSupported: boolean;
  serviceWorkerSupported: boolean;
  pushManagerSupported: boolean;
  isSupported: boolean;
  permission: BrowserPushPermission;
  hasActiveSubscription: boolean;
  unsupportedReason?: string;
}

function arrayBufferToBase64Url(buffer: ArrayBuffer | null): string | undefined {
  if (!buffer) return undefined;
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function getPushSupportInfo(): Promise<PushSupportInfo> {
  if (typeof window === 'undefined') {
    return {
      notificationApiSupported: false,
      serviceWorkerSupported: false,
      pushManagerSupported: false,
      isSupported: false,
      permission: 'unsupported',
      hasActiveSubscription: false,
      unsupportedReason: 'محیط اجرا مرورگر نیست.',
    };
  }

  const notificationApiSupported = 'Notification' in window;
  const serviceWorkerSupported = 'serviceWorker' in navigator;
  const pushManagerSupported = 'PushManager' in window;

  if (!notificationApiSupported) {
    return {
      notificationApiSupported: false,
      serviceWorkerSupported,
      pushManagerSupported,
      isSupported: false,
      permission: 'unsupported',
      hasActiveSubscription: false,
      unsupportedReason: 'مرورگر فعلی از Web Notification API پشتیبانی نمی‌کند.',
    };
  }

  let hasActiveSubscription = false;
  if (serviceWorkerSupported && pushManagerSupported) {
    try {
      const reg = await navigator.serviceWorker.getRegistration('/sw.js');
      if (reg) {
        const sub = await reg.pushManager.getSubscription();
        hasActiveSubscription = Boolean(sub);
      }
    } catch {
      hasActiveSubscription = false;
    }
  }

  return {
    notificationApiSupported,
    serviceWorkerSupported,
    pushManagerSupported,
    isSupported: notificationApiSupported,
    permission: Notification.permission,
    hasActiveSubscription,
    unsupportedReason:
      Notification.permission === 'denied'
        ? 'دسترسی نمایش اعلان در تنظیمات مرورگر مسدود شده است.'
        : undefined,
  };
}

export async function requestPushPermissionAndSubscribe(
  vapidPublicKey?: string
): Promise<{
  permission: BrowserPushPermission;
  subscription: PushSubscriptionPayload | null;
}> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { permission: 'unsupported', subscription: null };
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }

  if (permission !== 'granted') {
    return { permission, subscription: null };
  }

  let subscription: PushSubscriptionPayload | null = null;
  if ('serviceWorker' in navigator) {
    try {
      const registration = await navigator.serviceWorker.register('/sw.js');
      if ('PushManager' in window) {
        const existing = await registration.pushManager.getSubscription();
        let activeSub = existing;
        if (!activeSub && vapidPublicKey) {
          activeSub = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
          });
        }
        if (activeSub) {
          subscription = {
            endpoint: activeSub.endpoint,
            keys: {
              p256dh: arrayBufferToBase64Url(activeSub.getKey('p256dh')),
              auth: arrayBufferToBase64Url(activeSub.getKey('auth')),
            },
            userAgent: navigator.userAgent,
          };
        }
      }
    } catch {
      // Service worker / PushManager registration can be restricted in sandboxed iframes;
      // Notification API still functions directly when permission is granted.
    }
  }

  return { permission, subscription };
}

export async function showBrowserPushNotification(params: {
  title: string;
  body: string;
  link?: string | null;
  tag?: string;
}): Promise<{ delivered: boolean; reason?: string }> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { delivered: false, reason: 'unsupported' };
  }
  if (Notification.permission !== 'granted') {
    return { delivered: false, reason: Notification.permission };
  }

  const targetLink = params.link
    ? params.link.startsWith('#') || params.link.startsWith('http')
      ? params.link
      : `/#${params.link.startsWith('/') ? params.link : `/${params.link}`}`
    : '/#/notifications';

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration('/sw.js');
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(params.title, {
          body: params.body,
          dir: 'rtl',
          lang: 'fa',
          tag: params.tag,
          data: { link: targetLink },
        });
        return { delivered: true };
      }
    }

    const notif = new Notification(params.title, {
      body: params.body,
      dir: 'rtl',
      lang: 'fa',
      tag: params.tag,
    });
    notif.onclick = () => {
      window.focus();
      if (params.link) {
        window.location.hash = params.link.startsWith('/') ? params.link : `/${params.link}`;
      }
      notif.close();
    };
    return { delivered: true };
  } catch (err) {
    return {
      delivered: false,
      reason: err instanceof Error ? err.message : 'push_error',
    };
  }
}
