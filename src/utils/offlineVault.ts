import { Order, OrderItem } from '../types/marketplace';
import { getSignedAssetDownloadUrl, buildOrderCertificateHtml } from './downloadAsset';

const VAULT_CACHE_NAME = 'afro-digitals-offline-vault-v1';
const VAULT_META_KEY = 'afro_digitals_offline_vault_meta_v1';

export interface OfflineVaultEntry {
  key: string;
  orderId: string;
  orderNumber: string;
  title: string;
  shopName: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  savedAt: string;
  kind: 'asset' | 'certificate';
}

function safeParseMeta(): Record<string, OfflineVaultEntry> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(VAULT_META_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, OfflineVaultEntry>) : {};
  } catch {
    return {};
  }
}

function saveMetaMap(map: Record<string, OfflineVaultEntry>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VAULT_META_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota issues cleanly
  }
}

export function buildVaultEntryKey(orderId: string, suffix: string): string {
  return `${orderId}__${suffix}`;
}

export function listOfflineVaultEntries(): OfflineVaultEntry[] {
  const map = safeParseMeta();
  return Object.values(map).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export function isSavedInOfflineVault(key: string): boolean {
  const map = safeParseMeta();
  return Boolean(map[key]);
}

export async function saveOrderItemOffline(
  order: Order,
  item: OrderItem,
  options?: { overrideFileUrl?: string; overrideFileName?: string }
): Promise<OfflineVaultEntry> {
  if (typeof window === 'undefined' || !('caches' in window)) {
    throw new Error('Offline storage is unavailable in this browser.');
  }

  const key = buildVaultEntryKey(order.id, item.productId);
  const rawAssetUrl = options?.overrideFileUrl || item.deliverableFileUrl || '';
  const fileName =
    options?.overrideFileName ||
    item.deliverableFileName ||
    `${item.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'release'}.svg`;

  let blob: Blob;
  let mimeType = 'application/octet-stream';

  if (rawAssetUrl && /^\/api\/assets\/[a-zA-Z0-9._-]+$/.test(rawAssetUrl.trim())) {
    const signedUrl = await getSignedAssetDownloadUrl({
      assetPath: rawAssetUrl.trim(),
      orderId: order.id,
      productId: item.productId,
      downloadName: fileName,
    });
    const resp = await fetch(signedUrl);
    if (!resp.ok) {
      throw new Error('Could not download digital package for offline storage.');
    }
    blob = await resp.blob();
    mimeType = resp.headers.get('content-type') || 'application/octet-stream';
  } else {
    const html = buildOrderCertificateHtml(order);
    blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    mimeType = 'text/html;charset=utf-8';
  }

  const cache = await window.caches.open(VAULT_CACHE_NAME);
  const cacheUrl = `/offline-vault/${encodeURIComponent(key)}`;
  await cache.put(
    cacheUrl,
    new Response(blob, {
      headers: {
        'Content-Type': mimeType,
        'X-Offline-File-Name': encodeURIComponent(fileName),
      },
    })
  );

  const entry: OfflineVaultEntry = {
    key,
    orderId: order.id,
    orderNumber: order.orderNumber,
    title: item.title,
    shopName: item.shopName,
    fileName,
    mimeType,
    sizeBytes: blob.size,
    savedAt: new Date().toISOString(),
    kind: rawAssetUrl ? 'asset' : 'certificate',
  };

  const map = safeParseMeta();
  map[key] = entry;
  saveMetaMap(map);
  return entry;
}

export async function saveOrderCertificateOffline(order: Order): Promise<OfflineVaultEntry> {
  if (typeof window === 'undefined' || !('caches' in window)) {
    throw new Error('Offline storage is unavailable in this browser.');
  }
  const key = buildVaultEntryKey(order.id, 'certificate');
  const html = buildOrderCertificateHtml(order);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const fileName = `afro-digitals-license-${order.orderNumber}.html`;

  const cache = await window.caches.open(VAULT_CACHE_NAME);
  await cache.put(
    `/offline-vault/${encodeURIComponent(key)}`,
    new Response(blob, {
      headers: {
        'Content-Type': 'text/html;charset=utf-8',
        'X-Offline-File-Name': encodeURIComponent(fileName),
      },
    })
  );

  const entry: OfflineVaultEntry = {
    key,
    orderId: order.id,
    orderNumber: order.orderNumber,
    title: `License Certificate · ${order.orderNumber}`,
    shopName: order.items[0]?.shopName || 'Afro Digitals',
    fileName,
    mimeType: 'text/html;charset=utf-8',
    sizeBytes: blob.size,
    savedAt: new Date().toISOString(),
    kind: 'certificate',
  };
  const map = safeParseMeta();
  map[key] = entry;
  saveMetaMap(map);
  return entry;
}

export async function openOfflineVaultEntry(entry: OfflineVaultEntry): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) {
    throw new Error('Offline storage is unavailable in this browser.');
  }
  const cache = await window.caches.open(VAULT_CACHE_NAME);
  const matched = await cache.match(`/offline-vault/${encodeURIComponent(entry.key)}`);
  if (!matched) {
    throw new Error('Offline file missing from local cache. Re-save while online.');
  }
  const blob = await matched.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = entry.fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function removeOfflineVaultEntry(key: string): Promise<void> {
  if (typeof window !== 'undefined' && 'caches' in window) {
    const cache = await window.caches.open(VAULT_CACHE_NAME);
    await cache.delete(`/offline-vault/${encodeURIComponent(key)}`);
  }
  const map = safeParseMeta();
  delete map[key];
  saveMetaMap(map);
}
