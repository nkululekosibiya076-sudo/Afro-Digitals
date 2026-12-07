import { auth } from '../firebase';

export interface PushCategoryPrefs {
  messages: boolean;
  orders: boolean;
  sales: boolean;
  drops: boolean;
}

export const DEFAULT_PUSH_PREFS: PushCategoryPrefs = {
  messages: true,
  orders: true,
  sales: true,
  drops: true,
};

export interface NtfyChannelInfo {
  enabled: boolean;
  topic: string;
  subscribeUrl: string;
  appLinkUrl: string;
}

export interface PushEnvironmentState {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  isSubscribed: boolean;
  isStandalone: boolean;
  isIOS: boolean;
  iosNeedsInstall: boolean;
  inIframe: boolean;
  prefs: PushCategoryPrefs;
  currentEndpoint: string | null;
  ntfy: NtfyChannelInfo | null;
}

const PUSH_PREFS_STORAGE_KEY = 'afro_digitals_push_prefs_v1';

export function isEmbeddedIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function loadStoredPushPrefs(): PushCategoryPrefs {
  try {
    const raw = localStorage.getItem(PUSH_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PUSH_PREFS;
    const parsed = JSON.parse(raw) as Partial<PushCategoryPrefs>;
    return {
      messages: parsed.messages !== false,
      orders: parsed.orders !== false,
      sales: parsed.sales !== false,
      drops: parsed.drops !== false,
    };
  } catch {
    return DEFAULT_PUSH_PREFS;
  }
}

export function saveStoredPushPrefs(prefs: PushCategoryPrefs): void {
  try {
    localStorage.setItem(PUSH_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isPushApiSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export async function getPushServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }

  try {
    const existing = await navigator.serviceWorker.getRegistration('/');
    if (existing) {
      if (existing.waiting) {
        existing.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
      await existing.update().catch(() => {});
      return existing;
    }

    const reg = await navigator.serviceWorker.register('/push-sw.js', { scope: '/' });
    return await navigator.serviceWorker.ready.catch(() => reg);
  } catch {
    return null;
  }
}

export async function syncExistingSubscriptionWithServer(
  reg: ServiceWorkerRegistration,
  prefs: PushCategoryPrefs
): Promise<string | null> {
  if (!auth.currentUser) return null;
  try {
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return null;
    const subJson = sub.toJSON();
    if (!subJson.endpoint || !subJson.keys?.p256dh || !subJson.keys?.auth) {
      return sub.endpoint;
    }
    const idToken = await auth.currentUser.getIdToken();
    const deviceLabel = /iphone|ipad|android/i.test(navigator.userAgent)
      ? 'Mobile Phone'
      : 'Desktop Browser';

    await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        subscription: {
          endpoint: subJson.endpoint,
          keys: subJson.keys,
        },
        prefs,
        deviceLabel,
      }),
    }).catch(() => {});
    return sub.endpoint;
  } catch {
    return null;
  }
}

export async function getPushEnvironmentState(): Promise<PushEnvironmentState> {
  if (typeof window === 'undefined') {
    return {
      supported: false,
      permission: 'unsupported',
      isSubscribed: false,
      isStandalone: false,
      isIOS: false,
      iosNeedsInstall: false,
      inIframe: false,
      prefs: DEFAULT_PUSH_PREFS,
      currentEndpoint: null,
      ntfy: null,
    };
  }

  const ua = window.navigator.userAgent.toLowerCase();
  const isIOS = /iphone|ipad|ipod/.test(ua);
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  const inIframe = isEmbeddedIframe();

  const supported = isPushApiSupported();
  const permission: NotificationPermission | 'unsupported' =
    'Notification' in window ? Notification.permission : 'unsupported';

  let currentEndpoint: string | null = null;
  let isSubscribed = false;
  let prefs = loadStoredPushPrefs();
  let ntfy: NtfyChannelInfo | null = null;

  if (supported) {
    try {
      const reg = await navigator.serviceWorker.getRegistration('/');
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (sub) {
        isSubscribed = true;
        currentEndpoint = sub.endpoint;
        if (auth.currentUser && permission === 'granted') {
          void syncExistingSubscriptionWithServer(reg!, prefs);
        }
      }
    } catch {
      // ignore read errors
    }
  }

  if (auth.currentUser) {
    try {
      const token = await auth.currentUser.getIdToken();
      const query = currentEndpoint
        ? `?endpoint=${encodeURIComponent(currentEndpoint)}`
        : '';
      const resp = await fetch(`/api/push/status${query}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resp.ok) {
        const data = (await resp.json()) as {
          hasMatchingEndpoint?: boolean;
          prefs?: PushCategoryPrefs;
          ntfy?: NtfyChannelInfo;
        };
        if (data.prefs) {
          prefs = data.prefs;
          saveStoredPushPrefs(prefs);
        }
        if (data.ntfy) {
          ntfy = data.ntfy;
        }
      }
    } catch {
      // keep local prefs
    }
  }

  return {
    supported,
    permission,
    isSubscribed,
    isStandalone,
    isIOS,
    iosNeedsInstall: isIOS && !isStandalone,
    inIframe,
    prefs,
    currentEndpoint,
    ntfy,
  };
}

export async function showLocalSystemNotification(params: {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  kind?: string;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  const safeUrl =
    typeof params.url === 'string' && params.url.startsWith('/')
      ? params.url
      : '/?view=notifications';
  const tag = params.tag || `afro-local-${Date.now()}`;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await getPushServiceWorkerRegistration();
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(params.title, {
          body: params.body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag,
          renotify: true,
          data: { url: safeUrl, kind: params.kind || 'listing' },
        } as NotificationOptions);
        return true;
      }
    }
  } catch {
    // Fall back to direct Notification constructor below
  }

  try {
    const note = new Notification(params.title, {
      body: params.body,
      icon: '/pwa-192x192.png',
      tag,
    });
    note.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignore focus restriction
      }
      note.close();
    };
    return true;
  } catch {
    return false;
  }
}

export async function subscribeToBackgroundPush(
  prefs: PushCategoryPrefs
): Promise<{ ok: boolean; error?: string; endpoint?: string; foregroundOnly?: boolean }> {
  if (!auth.currentUser) {
    return { ok: false, error: 'Sign in first to enable background notifications.' };
  }
  if (!isPushApiSupported()) {
    return {
      ok: false,
      error: 'Background Web Push is unsupported in this browser — enable Mobile Push Relay below.',
    };
  }

  let permission: NotificationPermission = Notification.permission;
  if (permission !== 'granted') {
    try {
      permission = await Notification.requestPermission();
    } catch {
      permission = 'denied';
    }
  }

  if (permission !== 'granted') {
    if (isEmbeddedIframe()) {
      return {
        ok: false,
        error:
          'Browsers block notification prompts inside embedded previews. Tap "Open Full Browser Tab" below to unlock Web Push, or use Mobile Push Relay.',
      };
    }
    return {
      ok: false,
      error:
        permission === 'denied'
          ? 'Notifications are blocked in browser settings. Enable Notifications for this site to receive phone alerts.'
          : 'Notification permission prompt was dismissed.',
    };
  }

  const reg = await getPushServiceWorkerRegistration();
  if (!reg) {
    return { ok: false, error: 'Could not activate the background alert service worker.' };
  }

  const cfgResp = await fetch('/api/push/config');
  if (!cfgResp.ok) {
    return { ok: false, error: 'Unable to load Web Push configuration.' };
  }
  const cfg = (await cfgResp.json()) as { enabled?: boolean; publicKey?: string };
  if (!cfg.enabled || !cfg.publicKey) {
    return { ok: false, error: 'Background Web Push is unavailable right now.' };
  }

  let sub: PushSubscription | null = null;
  try {
    sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const appServerKey = urlBase64ToUint8Array(cfg.publicKey);
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: appServerKey.buffer as ArrayBuffer,
      });
    }
  } catch {
    return {
      ok: false,
      foregroundOnly: true,
      error:
        'Browser notification permission is granted for live alerts, but background push registration was blocked by your browser engine. Enable Mobile Push Relay below for locked-screen alerts.',
    };
  }

  const subJson = sub.toJSON();
  const idToken = await auth.currentUser.getIdToken();
  const deviceLabel = /iphone|ipad|android/i.test(navigator.userAgent)
    ? 'Mobile Phone'
    : 'Desktop Browser';

  const resp = await fetch('/api/push/subscribe', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      subscription: {
        endpoint: subJson.endpoint,
        keys: subJson.keys,
      },
      prefs,
      deviceLabel,
    }),
  });

  if (!resp.ok) {
    const errJson = (await resp.json().catch(() => ({}))) as { error?: string };
    return { ok: false, error: errJson.error || 'Could not register push notifications.' };
  }

  saveStoredPushPrefs(prefs);
  return { ok: true, endpoint: sub.endpoint };
}

export async function updatePushPreferences(prefs: PushCategoryPrefs): Promise<boolean> {
  saveStoredPushPrefs(prefs);
  if (!auth.currentUser) return true;
  try {
    const reg =
      'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration('/') : null;
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    const idToken = await auth.currentUser.getIdToken();
    const resp = await fetch('/api/push/preferences', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        endpoint: sub?.endpoint ?? '',
        prefs,
      }),
    });
    return resp.ok;
  } catch {
    return false;
  }
}

export async function unsubscribeFromBackgroundPush(): Promise<boolean> {
  try {
    let endpoint = '';
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration('/');
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if (sub) {
        endpoint = sub.endpoint;
        await sub.unsubscribe().catch(() => false);
      }
    }
    if (auth.currentUser) {
      const idToken = await auth.currentUser.getIdToken();
      await fetch('/api/push/unsubscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ endpoint }),
      });
    }
    return true;
  } catch {
    return false;
  }
}

export async function toggleNtfyRelay(options: {
  enabled?: boolean;
  regenerate?: boolean;
  prefs?: PushCategoryPrefs;
}): Promise<{ ok: boolean; ntfy?: NtfyChannelInfo; error?: string }> {
  if (!auth.currentUser) {
    return { ok: false, error: 'Sign in first to enable mobile push relay.' };
  }
  try {
    const idToken = await auth.currentUser.getIdToken();
    const resp = await fetch('/api/push/ntfy', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(options),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      ntfy?: NtfyChannelInfo;
      error?: string;
    };
    if (!resp.ok || !data.ntfy) {
      return { ok: false, error: data.error || 'Could not update mobile relay.' };
    }
    return { ok: true, ntfy: data.ntfy };
  } catch {
    return { ok: false, error: 'Network error updating mobile push relay.' };
  }
}

export async function sendTestPushNotification(): Promise<{
  ok: boolean;
  sent?: number;
  ntfySent?: number;
  error?: string;
}> {
  if (!auth.currentUser) {
    return { ok: false, error: 'Sign in required.' };
  }
  try {
    const idToken = await auth.currentUser.getIdToken();
    const resp = await fetch('/api/push/test', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      sent?: number;
      ntfySent?: number;
      error?: string;
    };
    if (!resp.ok) {
      return { ok: false, error: data.error || 'Could not deliver test alert.' };
    }
    return { ok: true, sent: data.sent ?? 0, ntfySent: data.ntfySent ?? 0 };
  } catch {
    return { ok: false, error: 'Network error sending test push alert.' };
  }
}

export async function dispatchPushNotification(params: {
  recipientUid?: string;
  recipientUids?: string[];
  kind: 'message' | 'order' | 'sale' | 'reel' | 'listing';
  title: string;
  body: string;
  url: string;
}): Promise<void> {
  if (!auth.currentUser) return;
  try {
    const idToken = await auth.currentUser.getIdToken();
    await fetch('/api/push/dispatch', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(params),
    });
  } catch {
    // Best-effort delivery; UI workflows never block on push dispatch
  }
}
