import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import type { Request, Response } from 'express';
import * as webpush from 'web-push';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_CURRENCIES = new Set(['USD', 'ZAR', 'NGN', 'GHS', 'KES', 'UGX', 'TZS', 'RWF']);
const CURRENCY_RATE_FROM_USD: Record<string, number> = {
  USD: 1,
  ZAR: 18.2,
  KES: 129.0,
  NGN: 1580.0,
  GHS: 15.6,
  UGX: 3680.0,
  TZS: 2650.0,
  RWF: 1360.0,
};
const PLATFORM_COMMISSION_RATE = 0.01; // 1% Afro Digitals marketplace commission

// Yoco API keys (secret key stays strictly server-side in process.env; never exposed to browser)
const YOCO_SECRET_KEY = (process.env.YOCO_SECRET_KEY || '').trim();
const RAW_YOCO_PUBLIC_KEY = (
  process.env.YOCO_PUBLIC_KEY ||
  process.env.VITE_YOCO_PUBLIC_KEY ||
  ''
).trim();
const YOCO_PUBLIC_KEY =
  RAW_YOCO_PUBLIC_KEY && !RAW_YOCO_PUBLIC_KEY.startsWith('sk_') ? RAW_YOCO_PUBLIC_KEY : '';

function ensureWritableDir(primaryDir: string, fallbackName: string): string {
  try {
    fs.mkdirSync(primaryDir, { recursive: true });
    return primaryDir;
  } catch {
    const tmpDir = path.resolve('/tmp', 'afro-digitals', fallbackName);
    fs.mkdirSync(tmpDir, { recursive: true });
    return tmpDir;
  }
}

const UPLOADS_DIR = ensureWritableDir(path.resolve(process.cwd(), 'uploads'), 'uploads');
const ASSETS_DIR = ensureWritableDir(path.resolve(UPLOADS_DIR, 'assets'), 'uploads-assets');
const DATA_DIR = ensureWritableDir(path.resolve(process.cwd(), '.data'), 'data');
const VAPID_KEYS_FILE = path.resolve(DATA_DIR, 'vapid-keys.json');
const PUSH_SUBS_FILE = path.resolve(DATA_DIR, 'push-subscriptions.json');
const NTFY_CHANNELS_FILE = path.resolve(DATA_DIR, 'ntfy-channels.json');

const RAW_NTFY_BASE = (process.env.NTFY_BASE_URL || 'https://ntfy.sh').trim().replace(/\/$/, '');
const NTFY_BASE_URL = /^https:\/\/[a-z0-9.-]+$/i.test(RAW_NTFY_BASE)
  ? RAW_NTFY_BASE
  : 'https://ntfy.sh';

// Server-side HMAC secret (ephemeral random fallback if env var not set; never hardcoded)
const DOWNLOAD_TOKEN_SECRET =
  process.env.DOWNLOAD_TOKEN_SECRET || crypto.randomBytes(32).toString('hex');

interface VapidKeyPair {
  publicKey: string;
  privateKey: string;
}

function loadOrCreateVapidKeys(): VapidKeyPair {
  const envPublic = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const envPrivate = (process.env.VAPID_PRIVATE_KEY || '').trim();
  if (envPublic && envPrivate) {
    return { publicKey: envPublic, privateKey: envPrivate };
  }
  try {
    if (fs.existsSync(VAPID_KEYS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(VAPID_KEYS_FILE, 'utf8')) as Partial<VapidKeyPair>;
      if (typeof parsed.publicKey === 'string' && typeof parsed.privateKey === 'string') {
        return { publicKey: parsed.publicKey, privateKey: parsed.privateKey };
      }
    }
  } catch {
    // Regenerate clean keypair below if file cannot be parsed
  }
  const generated = webpush.generateVAPIDKeys();
  try {
    fs.writeFileSync(
      VAPID_KEYS_FILE,
      JSON.stringify({ publicKey: generated.publicKey, privateKey: generated.privateKey }, null, 2),
      { mode: 0o600 }
    );
  } catch {
    // Continue cleanly in-memory if filesystem write fails
  }
  return { publicKey: generated.publicKey, privateKey: generated.privateKey };
}

const VAPID_KEYS = loadOrCreateVapidKeys();
const VAPID_SUBJECT = (process.env.VAPID_SUBJECT || 'mailto:hello@afrodigitals.app').trim();
let webPushConfigured = false;
try {
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_KEYS.publicKey, VAPID_KEYS.privateKey);
  webPushConfigured = true;
} catch {
  webPushConfigured = false;
}

interface PushCategoryPrefs {
  messages: boolean;
  orders: boolean;
  sales: boolean;
  drops: boolean;
}

interface StoredPushSubscription {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  prefs: PushCategoryPrefs;
  deviceLabel: string;
  updatedAt: string;
}

type PushSubscriptionStore = Record<string, StoredPushSubscription[]>;

function readPushStore(): PushSubscriptionStore {
  try {
    if (!fs.existsSync(PUSH_SUBS_FILE)) return {};
    const parsed = JSON.parse(fs.readFileSync(PUSH_SUBS_FILE, 'utf8')) as PushSubscriptionStore;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writePushStore(store: PushSubscriptionStore): void {
  try {
    fs.writeFileSync(PUSH_SUBS_FILE, JSON.stringify(store, null, 2), { mode: 0o600 });
  } catch {
    // Non-fatal in ephemeral read-only environments
  }
}

function normalizePushPrefs(raw: unknown): PushCategoryPrefs {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Partial<PushCategoryPrefs>;
  return {
    messages: input.messages !== false,
    orders: input.orders !== false,
    sales: input.sales !== false,
    drops: input.drops !== false,
  };
}

function isSafePushEndpoint(rawUrl: string): boolean {
  if (!rawUrl || rawUrl.length > 1000) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

const pushRateWindow = new Map<string, number[]>();
function allowPushRateLimit(key: string, maxPerMin: number): boolean {
  const now = Date.now();
  const cutoff = now - 60_000;
  const recent = (pushRateWindow.get(key) ?? []).filter((ts) => ts > cutoff);
  if (recent.length >= maxPerMin) {
    pushRateWindow.set(key, recent);
    return false;
  }
  recent.push(now);
  pushRateWindow.set(key, recent);
  return true;
}

interface StoredNtfyChannel {
  topic: string;
  enabled: boolean;
  prefs: PushCategoryPrefs;
  updatedAt: string;
}

type NtfyChannelStore = Record<string, StoredNtfyChannel>;

function readNtfyStore(): NtfyChannelStore {
  try {
    if (!fs.existsSync(NTFY_CHANNELS_FILE)) return {};
    const parsed = JSON.parse(fs.readFileSync(NTFY_CHANNELS_FILE, 'utf8')) as NtfyChannelStore;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeNtfyStore(store: NtfyChannelStore): void {
  try {
    fs.writeFileSync(NTFY_CHANNELS_FILE, JSON.stringify(store, null, 2), { mode: 0o600 });
  } catch {
    // Non-fatal in ephemeral read-only environments
  }
}

function generatePrivateNtfyTopic(): string {
  return `afrodigitals-${crypto.randomBytes(10).toString('hex')}`;
}

function getOrCreateNtfyChannel(
  ntfyStore: NtfyChannelStore,
  uid: string
): { channel: StoredNtfyChannel; created: boolean } {
  const existing = ntfyStore[uid];
  if (existing && /^afrodigitals-[a-f0-9]{16,32}$/.test(existing.topic)) {
    return {
      channel: {
        topic: existing.topic,
        enabled: Boolean(existing.enabled),
        prefs: normalizePushPrefs(existing.prefs),
        updatedAt: existing.updatedAt || new Date().toISOString(),
      },
      created: false,
    };
  }
  const createdChannel: StoredNtfyChannel = {
    topic: generatePrivateNtfyTopic(),
    enabled: false,
    prefs: normalizePushPrefs(undefined),
    updatedAt: new Date().toISOString(),
  };
  ntfyStore[uid] = createdChannel;
  return { channel: createdChannel, created: true };
}

function serializeNtfyChannel(channel: StoredNtfyChannel) {
  return {
    enabled: channel.enabled,
    topic: channel.topic,
    subscribeUrl: `${NTFY_BASE_URL}/${channel.topic}`,
    appLinkUrl: `ntfy://${new URL(NTFY_BASE_URL).host}/${channel.topic}`,
  };
}

function ntfyTagForKind(kind: string): string {
  switch (kind) {
    case 'sale':
      return 'moneybag';
    case 'message':
      return 'speech_balloon';
    case 'order':
      return 'package';
    case 'reel':
      return 'clapper';
    default:
      return 'sparkles';
  }
}

async function sendNtfyNotification(
  channel: StoredNtfyChannel,
  payload: { title: string; body: string; url: string; kind: string },
  publicAppBaseUrl?: string
): Promise<boolean> {
  const safePath = payload.url.startsWith('/') ? payload.url : '/?view=notifications';
  const base = (publicAppBaseUrl || process.env.APP_URL || '').trim().replace(/\/$/, '');
  const clickUrl = base && /^https?:\/\//i.test(base) ? `${base}${safePath}` : undefined;

  try {
    const resp = await fetch(`${NTFY_BASE_URL}/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        topic: channel.topic,
        title: payload.title.slice(0, 80),
        message: payload.body.slice(0, 200),
        priority: payload.kind === 'message' || payload.kind === 'sale' || payload.kind === 'order' ? 4 : 3,
        tags: [ntfyTagForKind(payload.kind)],
        ...(clickUrl
          ? {
              click: clickUrl,
              actions: [
                {
                  action: 'view',
                  label: 'Open Afro Digitals',
                  url: clickUrl,
                  clear: true,
                },
              ],
            }
          : {}),
      }),
      signal: AbortSignal.timeout(4000),
    });
    return resp.ok;
  } catch {
    return false;
  }
}

async function deliverPushToUser(
  store: PushSubscriptionStore,
  uid: string,
  payload: { title: string; body: string; url: string; tag: string; kind: string },
  prefKey?: keyof PushCategoryPrefs,
  options?: { ntfyStore?: NtfyChannelStore; publicAppBaseUrl?: string }
): Promise<{ sent: number; ntfySent: number; total: number; pruned: boolean }> {
  const list = store[uid] ?? [];
  let sent = 0;
  let pruned = false;

  if (webPushConfigured && list.length > 0) {
    const remaining: StoredPushSubscription[] = [];
    const encoded = JSON.stringify(payload);

    for (const sub of list) {
      if (prefKey && sub.prefs[prefKey] === false) {
        remaining.push(sub);
        continue;
      }
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: sub.keys,
          },
          encoded,
          { TTL: 86400, urgency: 'high' }
        );
        sent += 1;
        remaining.push(sub);
      } catch (err) {
        const statusCode = (err as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          pruned = true;
        } else {
          remaining.push(sub);
        }
      }
    }

    if (pruned) {
      if (remaining.length > 0) {
        store[uid] = remaining;
      } else {
        delete store[uid];
      }
    }
  }

  let ntfySent = 0;
  const ntfyStore = options?.ntfyStore ?? readNtfyStore();
  const ntfyChannel = ntfyStore[uid];
  if (
    ntfyChannel &&
    ntfyChannel.enabled &&
    (!prefKey || ntfyChannel.prefs[prefKey] !== false)
  ) {
    const delivered = await sendNtfyNotification(ntfyChannel, payload, options?.publicAppBaseUrl);
    if (delivered) {
      ntfySent = 1;
    }
  }

  return { sent, ntfySent, total: list.length, pruned };
}

interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseConfig(): { projectId: string; databaseId: string } {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as FirebaseAppletConfig;
    return {
      projectId: raw.projectId || process.env.FIREBASE_PROJECT_ID || '',
      databaseId: raw.firestoreDatabaseId || '(default)',
    };
  } catch {
    return {
      projectId: process.env.FIREBASE_PROJECT_ID || '',
      databaseId: '(default)',
    };
  }
}

const FIREBASE_CFG = loadFirebaseConfig();

let cachedGoogleCerts: { certs: Record<string, string>; expiresAt: number } = {
  certs: {},
  expiresAt: 0,
};

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  if (Date.now() < cachedGoogleCerts.expiresAt && Object.keys(cachedGoogleCerts.certs).length > 0) {
    return cachedGoogleCerts.certs;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error('Unable to fetch Firebase verification certificates.');
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
  const certs = (await resp.json()) as Record<string, string>;
  cachedGoogleCerts = {
    certs,
    expiresAt: Date.now() + Math.max(60000, ttlMs),
  };
  return certs;
}

function base64UrlToBuffer(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
  return Buffer.from(padded, 'base64');
}

interface VerifiedTokenClaims {
  uid: string;
  emailVerified: boolean;
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedTokenClaims> {
  if (!FIREBASE_CFG.projectId) {
    throw new Error('Firebase project ID unavailable.');
  }
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed authentication token.');
  }
  const [headerB64, payloadB64, signatureB64] = parts;
  const header = JSON.parse(base64UrlToBuffer(headerB64).toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(base64UrlToBuffer(payloadB64).toString('utf8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    email_verified?: boolean;
  };

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token algorithm.');
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (
    !payload.sub ||
    payload.aud !== FIREBASE_CFG.projectId ||
    payload.iss !== `https://securetoken.google.com/${FIREBASE_CFG.projectId}` ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec
  ) {
    throw new Error('Expired or invalid session token.');
  }

  const certs = await getFirebasePublicCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Signing certificate not found.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const signature = base64UrlToBuffer(signatureB64);
  if (!verifier.verify(certPem, signature)) {
    throw new Error('Invalid token signature.');
  }

  return {
    uid: payload.sub,
    emailVerified: Boolean(payload.email_verified),
  };
}

interface FirestoreFieldValue {
  stringValue?: string;
  arrayValue?: { values?: FirestoreFieldValue[] };
  mapValue?: { fields?: Record<string, FirestoreFieldValue> };
}

interface FirestoreDocumentJson {
  fields?: Record<string, FirestoreFieldValue>;
}

async function fetchFirestoreDoc(
  docPath: string,
  idToken: string
): Promise<FirestoreDocumentJson | null> {
  const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_CFG.projectId}/databases/${encodeURIComponent(
    FIREBASE_CFG.databaseId
  )}/documents/${docPath}`;
  const resp = await fetch(url, {
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  if (!resp.ok) return null;
  return (await resp.json()) as FirestoreDocumentJson;
}

function collectFirestoreStrings(value: FirestoreFieldValue | undefined, out: Set<string>): void {
  if (!value) return;
  if (typeof value.stringValue === 'string') {
    out.add(value.stringValue);
  }
  if (value.arrayValue?.values) {
    for (const item of value.arrayValue.values) {
      collectFirestoreStrings(item, out);
    }
  }
  if (value.mapValue?.fields) {
    for (const fieldVal of Object.values(value.mapValue.fields)) {
      collectFirestoreStrings(fieldVal, out);
    }
  }
}

function computeDownloadToken(filename: string, expMs: number): string {
  return crypto
    .createHmac('sha256', DOWNLOAD_TOKEN_SECRET)
    .update(`${filename}:${expMs}`)
    .digest('hex');
}

function verifyDownloadToken(filename: string, expStr: string, tokenHex: string): boolean {
  const expMs = Number(expStr);
  if (!Number.isFinite(expMs) || expMs < Date.now()) {
    return false;
  }
  if (!/^[a-f0-9]{64}$/i.test(tokenHex)) {
    return false;
  }
  const expectedHex = computeDownloadToken(filename, expMs);
  const providedBuf = Buffer.from(tokenHex, 'hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

const MEDIA_MIME_TO_EXT: Record<string, { ext: string; mediaType: 'image' | 'video' | 'audio' | 'font' }> = {
  'image/jpeg': { ext: 'jpg', mediaType: 'image' },
  'image/jpg': { ext: 'jpg', mediaType: 'image' },
  'image/png': { ext: 'png', mediaType: 'image' },
  'image/webp': { ext: 'webp', mediaType: 'image' },
  'image/gif': { ext: 'gif', mediaType: 'image' },
  'video/mp4': { ext: 'mp4', mediaType: 'video' },
  'video/webm': { ext: 'webm', mediaType: 'video' },
  'video/quicktime': { ext: 'mov', mediaType: 'video' },
  'video/x-m4v': { ext: 'm4v', mediaType: 'video' },
  'video/x-matroska': { ext: 'mkv', mediaType: 'video' },
  'video/3gpp': { ext: '3gp', mediaType: 'video' },
  'audio/mpeg': { ext: 'mp3', mediaType: 'audio' },
  'audio/mp3': { ext: 'mp3', mediaType: 'audio' },
  'audio/wav': { ext: 'wav', mediaType: 'audio' },
  'audio/x-wav': { ext: 'wav', mediaType: 'audio' },
  'audio/ogg': { ext: 'ogg', mediaType: 'audio' },
  'audio/mp4': { ext: 'm4a', mediaType: 'audio' },
  'font/ttf': { ext: 'ttf', mediaType: 'font' },
  'application/x-font-ttf': { ext: 'ttf', mediaType: 'font' },
  'font/otf': { ext: 'otf', mediaType: 'font' },
  'application/vnd.ms-opentype': { ext: 'otf', mediaType: 'font' },
  'font/woff2': { ext: 'woff2', mediaType: 'font' },
  'application/font-woff2': { ext: 'woff2', mediaType: 'font' },
};

const EXT_TO_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.m4v': 'video/mp4',
  '.mkv': 'video/x-matroska',
  '.3gp': 'video/3gpp',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff2': 'font/woff2',
};

const ALLOWED_ASSET_EXTENSIONS = new Set([
  '.zip',
  '.rar',
  '.7z',
  '.tar',
  '.gz',
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.svg',
  '.brushset',
  '.procreate',
  '.swatches',
  '.abr',
  '.afdesign',
  '.afphoto',
  '.afpub',
  '.blend',
  '.obj',
  '.glb',
  '.gltf',
  '.fbx',
  '.stl',
  '.ttf',
  '.otf',
  '.woff2',
  '.mp3',
  '.wav',
  '.m4a',
  '.ogg',
  '.flac',
  '.mp4',
  '.mov',
  '.webm',
  '.psd',
  '.ai',
  '.fig',
  '.sketch',
  '.xd',
  '.eps',
  '.indd',
  '.idml',
  '.xmp',
  '.lrtemplate',
  '.cube',
  '.pptx',
  '.docx',
  '.xlsx',
  '.epub',
  '.json',
  '.txt',
  '.md',
  '.csv',
  '.srt',
]);

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
const MAX_ASSET_BYTES = 50 * 1024 * 1024;

function formatAssetBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

interface YocoCheckoutBody {
  amount?: number;
  currency?: string;
  email?: string;
  orderNumber?: string;
  sellerYocoPublicKey?: string;
  sellerShopName?: string;
}

interface YocoVerifyBody {
  checkoutId?: string;
}

interface SignAssetBody {
  assetPath?: string;
  orderId?: string;
  productId?: string;
  downloadName?: string;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 160;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.use((req, res, next) => {
    if (req.path === '/push-sw.js' || req.path === '/sw.js') {
      res.setHeader('Service-Worker-Allowed', '/');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    }
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'afro-digitals' });
  });

  // Upload real digital product deliverables & custom service final packages (up to 50 MB)
  app.post(
    '/api/assets/upload',
    express.raw({
      type: '*/*',
      limit: '51mb',
    }),
    (req: Request, res: Response) => {
      const rawHeaderName = String(req.headers['x-file-name'] ?? 'digital-release.zip');
      let decodedName = rawHeaderName;
      try {
        decodedName = decodeURIComponent(rawHeaderName);
      } catch {
        decodedName = rawHeaderName;
      }
      const cleanBase = path
        .basename(decodedName)
        .replace(/[^\w.\-() ]+/g, '_')
        .trim()
        .slice(0, 120);
      const ext = path.extname(cleanBase).toLowerCase();

      if (!ext || !ALLOWED_ASSET_EXTENSIONS.has(ext)) {
        res.status(400).json({
          error:
            'Unsupported deliverable format. Scripts/executables are blocked; standard creative archives, art, audio, video, 3D, font, and document files are supported.',
        });
        return;
      }

      const bodyBuffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (bodyBuffer.length === 0) {
        res.status(400).json({ error: 'Empty digital file received.' });
        return;
      }
      if (bodyBuffer.length > MAX_ASSET_BYTES) {
        res.status(413).json({ error: 'Digital deliverable exceeds the 50 MB maximum size.' });
        return;
      }

      const diskName = `asset-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
      const targetPath = path.resolve(ASSETS_DIR, diskName);
      if (!targetPath.startsWith(ASSETS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid upload destination.' });
        return;
      }
      fs.writeFileSync(targetPath, bodyBuffer);

      res.status(201).json({
        url: `/api/assets/${diskName}`,
        fileName: cleanBase || `deliverable${ext}`,
        fileSize: formatAssetBytes(bodyBuffer.length),
        size: bodyBuffer.length,
      });
    }
  );

  // Issue short-lived HMAC-signed download URLs strictly for verified buyers & listing owners
  app.post('/api/assets/sign', async (req: Request, res: Response) => {
    try {
      const authHeader = String(req.headers.authorization ?? '');
      const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!idToken) {
        res.status(401).json({ error: 'Authentication required for digital downloads.' });
        return;
      }

      const claims = await verifyFirebaseIdToken(idToken);
      const body = (req.body ?? {}) as SignAssetBody;
      const assetPath = String(body.assetPath ?? '').trim();
      const match = /^\/api\/assets\/([a-zA-Z0-9._-]+)$/.exec(assetPath);
      if (!match) {
        res.status(400).json({ error: 'Invalid digital asset reference.' });
        return;
      }
      const filename = match[1];
      const filePath = path.resolve(ASSETS_DIR, filename);
      if (!filePath.startsWith(ASSETS_DIR + path.sep) || !fs.existsSync(filePath)) {
        res.status(404).json({ error: 'Digital deliverable file not found.' });
        return;
      }

      let authorized = false;

      if (body.orderId && /^[a-zA-Z0-9_-]{1,128}$/.test(body.orderId)) {
        const orderDoc = await fetchFirestoreDoc(`orders/${body.orderId}`, idToken);
        const fields = orderDoc?.fields;
        if (fields) {
          const buyerUid = fields.buyerUid?.stringValue;
          const sellerUid = fields.sellerUid?.stringValue;
          if (buyerUid === claims.uid || sellerUid === claims.uid) {
            const strings = new Set<string>();
            Object.values(fields).forEach((v) => collectFirestoreStrings(v, strings));
            if (strings.has(assetPath)) {
              authorized = true;
            } else if (body.productId && /^[a-zA-Z0-9_-]{1,128}$/.test(body.productId)) {
              // Also allow downloading updated asset versions for purchased products
              const privateDoc = await fetchFirestoreDoc(
                `products/${body.productId}/private/deliverable`,
                idToken
              );
              const publicDoc = await fetchFirestoreDoc(`products/${body.productId}`, idToken);
              const docStrings = new Set<string>();
              Object.values(privateDoc?.fields ?? {}).forEach((v) =>
                collectFirestoreStrings(v, docStrings)
              );
              Object.values(publicDoc?.fields ?? {}).forEach((v) =>
                collectFirestoreStrings(v, docStrings)
              );
              if (docStrings.has(assetPath) && strings.has(body.productId)) {
                authorized = true;
              }
            }
          }
        }
      }

      if (!authorized && body.productId && /^[a-zA-Z0-9_-]{1,128}$/.test(body.productId)) {
        const productDoc = await fetchFirestoreDoc(`products/${body.productId}`, idToken);
        const ownerUid = productDoc?.fields?.ownerUid?.stringValue;
        if (ownerUid === claims.uid) {
          const strings = new Set<string>();
          Object.values(productDoc?.fields ?? {}).forEach((v) =>
            collectFirestoreStrings(v, strings)
          );
          const privateDoc = await fetchFirestoreDoc(
            `products/${body.productId}/private/deliverable`,
            idToken
          );
          Object.values(privateDoc?.fields ?? {}).forEach((v) =>
            collectFirestoreStrings(v, strings)
          );
          if (strings.has(assetPath)) {
            authorized = true;
          }
        }
      }

      if (!authorized) {
        res.status(403).json({
          error: 'Download restricted to the verified buyer or studio creator for this release.',
        });
        return;
      }

      const exp = Date.now() + 15 * 60 * 1000;
      const token = computeDownloadToken(filename, exp);
      const downloadName = encodeURIComponent(
        String(body.downloadName || filename).slice(0, 120)
      );
      res.json({
        signedUrl: `/api/assets/${filename}?token=${token}&exp=${exp}&downloadName=${downloadName}`,
        expiresAt: new Date(exp).toISOString(),
      });
    } catch (error) {
      res.status(401).json({
        error: error instanceof Error ? error.message : 'Unable to authorize digital download.',
      });
    }
  });

  // Serve real digital deliverables strictly with valid HMAC-signed expiring download token
  app.get('/api/assets/:filename', (req: Request, res: Response) => {
    const rawName = String(req.params.filename ?? '');
    if (!/^[a-zA-Z0-9._-]+$/.test(rawName)) {
      res.status(400).json({ error: 'Invalid deliverable identifier.' });
      return;
    }

    const token = String(req.query.token ?? '');
    const exp = String(req.query.exp ?? '');
    if (!verifyDownloadToken(rawName, exp, token)) {
      res.status(403).json({
        error: 'Valid signed download token required. Request a fresh link from your Purchases library.',
      });
      return;
    }

    const filePath = path.resolve(ASSETS_DIR, rawName);
    if (!filePath.startsWith(ASSETS_DIR + path.sep) || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Digital deliverable not found.' });
      return;
    }

    const rawDownloadName = String(req.query.downloadName ?? rawName);
    const safeDownloadName =
      path
        .basename(rawDownloadName)
        .replace(/[^\w.\-() ]+/g, '_')
        .trim()
        .slice(0, 120) || rawName;

    const stat = fs.statSync(filePath);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('Content-Disposition', `attachment; filename="${safeDownloadName}"`);
    fs.createReadStream(filePath).pipe(res);
  });

  // Upload cover media, Reels videos, audio preview snippets, or font specimens (up to 25 MB)
  app.post(
    '/api/media/upload',
    express.raw({
      type: ['video/*', 'image/*', 'audio/*', 'font/*', 'application/*'],
      limit: '26mb',
    }),
    (req: Request, res: Response) => {
      let contentTypeRaw = String(req.headers['content-type'] ?? '')
        .split(';')[0]
        .trim()
        .toLowerCase();
      let spec = MEDIA_MIME_TO_EXT[contentTypeRaw];

      // Inspect X-File-Name extension fallback when mobile pickers send application/octet-stream
      if (!spec) {
        const rawHeaderName = String(req.headers['x-file-name'] ?? '');
        let decodedName = rawHeaderName;
        try {
          decodedName = decodeURIComponent(rawHeaderName);
        } catch {
          decodedName = rawHeaderName;
        }
        const ext = path.extname(path.basename(decodedName)).toLowerCase();
        const inferredMime = EXT_TO_MIME[ext];
        if (inferredMime && MEDIA_MIME_TO_EXT[inferredMime]) {
          contentTypeRaw = inferredMime;
          spec = MEDIA_MIME_TO_EXT[inferredMime];
        }
      }

      if (!spec) {
        res.status(400).json({
          error:
            'Unsupported media type. Upload MP4/WebM/MOV/MKV video, JPG/PNG/WebP/GIF image, MP3/WAV audio snippet, or TTF/OTF/WOFF2 font.',
        });
        return;
      }

      const bodyBuffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (bodyBuffer.length === 0) {
        res.status(400).json({ error: 'Empty media file received.' });
        return;
      }
      if (bodyBuffer.length > MAX_UPLOAD_BYTES) {
        res.status(413).json({ error: 'Media file exceeds the 25 MB maximum size.' });
        return;
      }

      const filename = `media-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${spec.ext}`;
      const targetPath = path.resolve(UPLOADS_DIR, filename);
      if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid upload destination.' });
        return;
      }
      fs.writeFileSync(targetPath, bodyBuffer);

      res.status(201).json({
        url: `/api/media/${filename}`,
        mediaType: spec.mediaType,
        mimeType: contentTypeRaw,
        size: bodyBuffer.length,
      });
    }
  );

  // Serve uploaded media with HTTP 206 Range streaming for smooth mobile/desktop video & audio playback
  app.get('/api/media/:filename', (req: Request, res: Response) => {
    const rawName = String(req.params.filename ?? '');
    if (!/^[a-zA-Z0-9._-]+$/.test(rawName)) {
      res.status(400).json({ error: 'Invalid media identifier.' });
      return;
    }

    const filePath = path.resolve(UPLOADS_DIR, rawName);
    if (!filePath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Media not found.' });
      return;
    }

    const stat = fs.statSync(filePath);
    const total = stat.size;
    const ext = path.extname(rawName).toLowerCase();
    const mimeType = EXT_TO_MIME[ext] ?? 'application/octet-stream';

    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Range');
    res.setHeader(
      'Access-Control-Expose-Headers',
      'Content-Range, Accept-Ranges, Content-Length, Content-Type'
    );
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');

    if (req.method === 'HEAD') {
      res.setHeader('Content-Length', String(total));
      res.status(200).end();
      return;
    }

    const range = req.headers.range;
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
        return;
      }
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Math.min(total - 1, Number(match[2])) : total - 1;
      if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
        return;
      }

      const chunkSize = end - start + 1;
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
      res.setHeader('Content-Length', String(chunkSize));
      const stream = fs.createReadStream(filePath, { start, end });
      stream.on('error', () => {
        if (!res.headersSent) res.status(500).end();
        else res.end();
      });
      stream.pipe(res);
      return;
    }

    res.setHeader('Content-Length', String(total));
    const stream = fs.createReadStream(filePath);
    stream.on('error', () => {
      if (!res.headersSent) res.status(500).end();
      else res.end();
    });
    stream.pipe(res);
  });

  // Public Yoco gateway metadata (never returns secret keys)
  app.get('/api/payments/config', (_req: Request, res: Response) => {
    res.json({
      provider: 'yoco',
      name: 'Yoco Checkout',
      commissionRate: PLATFORM_COMMISSION_RATE,
      publicKey: YOCO_PUBLIC_KEY,
      platformKeyReady: Boolean(YOCO_PUBLIC_KEY),
      serverCheckoutEnabled: Boolean(YOCO_SECRET_KEY),
      inlinePopupEnabled: Boolean(YOCO_PUBLIC_KEY),
      settlementCurrency: 'ZAR',
      supportedBanks: [
        'FNB (First National Bank)',
        'Standard Bank',
        'Capitec Bank',
        'Absa Bank',
        'Nedbank',
        'TymeBank',
        'Discovery Bank',
        'GTBank',
        'Zenith Bank',
        'Access Bank',
        'KCB Bank',
        'Equity Bank',
        'Stanbic Bank',
      ],
    });
  });

  // Create authenticated Yoco Checkout session (server secret Hosted API -> inline SDK public key -> direct studio fallback)
  app.post('/api/payments/yoco/checkout', async (req: Request, res: Response) => {
    try {
      const authHeader = String(req.headers.authorization ?? '');
      const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!idToken) {
        res.status(401).json({ error: 'Authentication required to initiate Yoco checkout.' });
        return;
      }

      const claims = await verifyFirebaseIdToken(idToken);
      const body = (req.body ?? {}) as YocoCheckoutBody;
      const currency = String(body.currency ?? 'USD').trim().toUpperCase();
      const amount = Number(body.amount);
      const email = String(body.email ?? '').trim();
      const orderNumber = String(body.orderNumber ?? `AFRO-${Date.now()}`)
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 32);

      if (!Number.isFinite(amount) || amount <= 0 || amount > 10000000) {
        res.status(400).json({ error: 'Invalid payment amount.' });
        return;
      }
      if (!ALLOWED_CURRENCIES.has(currency)) {
        res.status(400).json({ error: 'Unsupported currency.' });
        return;
      }
      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'Valid buyer email is required.' });
        return;
      }

      // Compute exact 1% platform commission and ZAR amount in cents for Yoco Checkout
      const rateFromUsd = CURRENCY_RATE_FROM_USD[currency] ?? 1;
      const amountUsd = amount / rateFromUsd;
      const zarAmount = Number((amountUsd * CURRENCY_RATE_FROM_USD.ZAR).toFixed(2));
      const amountInCents = Math.max(200, Math.round(zarAmount * 100));

      const platformFee = Number((amount * PLATFORM_COMMISSION_RATE).toFixed(2));
      const sellerNet = Number(Math.max(0, amount - platformFee).toFixed(2));

      const rawSellerPk = String(body.sellerYocoPublicKey ?? '').trim();
      if (rawSellerPk.startsWith('sk_')) {
        res.status(400).json({ error: 'Secret keys are not permitted in public key fields.' });
        return;
      }
      const sellerPublicKey =
        rawSellerPk.startsWith('pk_') && rawSellerPk.length >= 10 && rawSellerPk.length <= 120
          ? rawSellerPk
          : '';
      const effectivePublicKey = sellerPublicKey || YOCO_PUBLIC_KEY;

      const localReference = `YOCO-${orderNumber}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

      // When YOCO_SECRET_KEY is provisioned on server, create a real Yoco Hosted Checkout session
      if (YOCO_SECRET_KEY) {
        const baseUrl = (
          process.env.APP_URL || `${req.protocol}://${req.get('host') || 'localhost:3000'}`
        ).replace(/\/$/, '');

        const yocoResp = await fetch('https://payments.yoco.com/api/checkouts', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${YOCO_SECRET_KEY}`,
            'Content-Type': 'application/json',
            'Idempotency-Key': localReference,
          },
          body: JSON.stringify({
            amount: amountInCents,
            currency: 'ZAR',
            successUrl: `${baseUrl}/?view=checkout&yoco_status=success&ref=${encodeURIComponent(localReference)}`,
            cancelUrl: `${baseUrl}/?view=checkout&yoco_status=cancelled`,
            failureUrl: `${baseUrl}/?view=checkout&yoco_status=failed`,
            metadata: {
              orderNumber,
              localReference,
              buyerUid: claims.uid,
              originalCurrency: currency,
              originalAmount: String(amount),
              commissionRate: String(PLATFORM_COMMISSION_RATE),
              platformFee: String(platformFee),
              sellerNet: String(sellerNet),
              sellerShopName: String(body.sellerShopName ?? 'Afro Digitals').slice(0, 64),
            },
          }),
        });

        const yocoJson = (await yocoResp.json().catch(() => ({}))) as {
          id?: string;
          redirectUrl?: string;
          message?: string;
          displayMessage?: string;
        };

        if (yocoResp.ok && yocoJson.id && yocoJson.redirectUrl) {
          res.json({
            provider: 'yoco',
            mode: 'hosted_redirect',
            checkoutId: yocoJson.id,
            redirectUrl: yocoJson.redirectUrl,
            reference: yocoJson.id,
            publicKey: effectivePublicKey,
            currency,
            amount,
            zarAmount,
            amountInCents,
            commissionRate: PLATFORM_COMMISSION_RATE,
            platformFee,
            sellerNet,
          });
          return;
        }
      }

      // If a Yoco public key (platform or seller-linked) is present, return inline SDK session parameters
      if (effectivePublicKey) {
        res.json({
          provider: 'yoco',
          mode: 'inline_sdk',
          reference: localReference,
          publicKey: effectivePublicKey,
          currency,
          amount,
          zarAmount,
          amountInCents,
          commissionRate: PLATFORM_COMMISSION_RATE,
          platformFee,
          sellerNet,
        });
        return;
      }

      // Preview-safe direct completion descriptor when no Yoco keys are configured yet
      res.json({
        provider: 'yoco',
        mode: 'studio_direct',
        reference: localReference,
        publicKey: '',
        currency,
        amount,
        zarAmount,
        amountInCents,
        commissionRate: PLATFORM_COMMISSION_RATE,
        platformFee,
        sellerNet,
      });
    } catch (error) {
      res.status(401).json({
        error: error instanceof Error ? error.message : 'Unable to start Yoco checkout.',
      });
    }
  });

  // Verify completed Yoco Hosted Checkout status using server-side secret key
  app.post('/api/payments/yoco/verify', async (req: Request, res: Response) => {
    try {
      const authHeader = String(req.headers.authorization ?? '');
      const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!idToken) {
        res.status(401).json({ error: 'Authentication required to verify payment.' });
        return;
      }

      await verifyFirebaseIdToken(idToken);
      const body = (req.body ?? {}) as YocoVerifyBody;
      const checkoutId = String(body.checkoutId ?? '').trim();

      if (!/^[a-zA-Z0-9_-]{4,120}$/.test(checkoutId)) {
        res.status(400).json({ error: 'Invalid Yoco checkout reference.' });
        return;
      }

      if (!YOCO_SECRET_KEY) {
        res.json({ verified: true, status: 'completed', checkoutId });
        return;
      }

      const verifyResp = await fetch(
        `https://payments.yoco.com/api/checkouts/${encodeURIComponent(checkoutId)}`,
        {
          headers: {
            Authorization: `Bearer ${YOCO_SECRET_KEY}`,
          },
        }
      );

      if (!verifyResp.ok) {
        res.status(400).json({ error: 'Unable to confirm Yoco checkout receipt.' });
        return;
      }

      const details = (await verifyResp.json()) as {
        id?: string;
        status?: string;
        amount?: number;
        currency?: string;
      };
      const status = String(details.status ?? '').toLowerCase();
      const verified = status === 'completed' || status === 'successful' || status === 'paid';

      res.json({
        verified,
        status: details.status ?? 'unknown',
        checkoutId: details.id ?? checkoutId,
        amount: details.amount,
        currency: details.currency ?? 'ZAR',
      });
    } catch (error) {
      res.status(401).json({
        error: error instanceof Error ? error.message : 'Unable to verify Yoco payment.',
      });
    }
  });

  // Public Web Push VAPID public key config (private key never leaves server)
  app.get('/api/push/config', (_req: Request, res: Response) => {
    res.json({
      enabled: webPushConfigured,
      publicKey: webPushConfigured ? VAPID_KEYS.publicKey : '',
    });
  });

  // Return authenticated user's synced background push subscription status, ntfy relay & preferences
  app.get('/api/push/status', async (req: Request, res: Response) => {
    try {
      const authHeader = String(req.headers.authorization ?? '');
      const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!idToken) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const claims = await verifyFirebaseIdToken(idToken);
      const store = readPushStore();
      const subs = store[claims.uid] ?? [];
      const endpoint = String(req.query.endpoint ?? '').trim();
      const matched = endpoint ? subs.find((s) => s.endpoint === endpoint) : subs[subs.length - 1];

      const ntfyStore = readNtfyStore();
      const { channel, created } = getOrCreateNtfyChannel(ntfyStore, claims.uid);
      if (created) {
        writeNtfyStore(ntfyStore);
      }

      res.json({
        subscribedCount: subs.length,
        hasMatchingEndpoint: Boolean(matched),
        prefs: matched?.prefs ?? channel.prefs ?? normalizePushPrefs(undefined),
        ntfy: serializeNtfyChannel(channel),
      });
    } catch (error) {
      res.status(401).json({
        error: error instanceof Error ? error.message : 'Unable to verify push status.',
      });
    }
  });

  // Enable, disable, or rotate free keyless ntfy.sh mobile push relay channel
  app.post('/api/push/ntfy', async (req: Request, res: Response) => {
    try {
      const authHeader = String(req.headers.authorization ?? '');
      const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!idToken) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const claims = await verifyFirebaseIdToken(idToken);
      const body = (req.body ?? {}) as {
        enabled?: unknown;
        regenerate?: unknown;
        prefs?: unknown;
      };

      const ntfyStore = readNtfyStore();
      const { channel } = getOrCreateNtfyChannel(ntfyStore, claims.uid);
      const nextChannel: StoredNtfyChannel = {
        topic: body.regenerate === true ? generatePrivateNtfyTopic() : channel.topic,
        enabled: typeof body.enabled === 'boolean' ? body.enabled : channel.enabled,
        prefs: body.prefs ? normalizePushPrefs(body.prefs) : channel.prefs,
        updatedAt: new Date().toISOString(),
      };
      ntfyStore[claims.uid] = nextChannel;
      writeNtfyStore(ntfyStore);

      res.json({
        ok: true,
        ntfy: serializeNtfyChannel(nextChannel),
      });
    } catch (error) {
      res.status(401).json({
        error: error instanceof Error ? error.message : 'Unable to update mobile push relay.',
      });
    }
  });

  // Register or refresh a device's Web Push subscription for background lock-screen delivery
  app.post('/api/push/subscribe', async (req: Request, res: Response) => {
    try {
      const authHeader = String(req.headers.authorization ?? '');
      const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!idToken) {
        res.status(401).json({ error: 'Authentication required to enable phone push alerts.' });
        return;
      }
      const claims = await verifyFirebaseIdToken(idToken);
      const body = (req.body ?? {}) as {
        subscription?: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
        prefs?: unknown;
        deviceLabel?: unknown;
      };

      const endpoint = String(body.subscription?.endpoint ?? '').trim();
      const p256dh = String(body.subscription?.keys?.p256dh ?? '').trim();
      const authKey = String(body.subscription?.keys?.auth ?? '').trim();

      if (!isSafePushEndpoint(endpoint) || p256dh.length < 16 || authKey.length < 8) {
        res.status(400).json({ error: 'Invalid browser push subscription credentials.' });
        return;
      }

      const store = readPushStore();
      const prefs = normalizePushPrefs(body.prefs);
      const deviceLabel = String(body.deviceLabel ?? 'Web Browser').slice(0, 64);
      const existing = (store[claims.uid] ?? []).filter((s) => s.endpoint !== endpoint);
      existing.push({
        endpoint,
        keys: { p256dh, auth: authKey },
        prefs,
        deviceLabel,
        updatedAt: new Date().toISOString(),
      });
      store[claims.uid] = existing.slice(-8);
      writePushStore(store);

      res.json({
        ok: true,
        subscribedCount: store[claims.uid].length,
        prefs,
      });
    } catch (error) {
      res.status(401).json({
        error: error instanceof Error ? error.message : 'Unable to save push subscription.',
      });
    }
  });

  // Update push alert category preferences for an authenticated user (Web Push + ntfy relay)
  app.post('/api/push/preferences', async (req: Request, res: Response) => {
    try {
      const authHeader = String(req.headers.authorization ?? '');
      const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!idToken) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const claims = await verifyFirebaseIdToken(idToken);
      const body = (req.body ?? {}) as { endpoint?: unknown; prefs?: unknown };
      const prefs = normalizePushPrefs(body.prefs);
      const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : '';

      const store = readPushStore();
      const current = store[claims.uid] ?? [];
      if (current.length > 0) {
        store[claims.uid] = current.map((sub) =>
          !endpoint || sub.endpoint === endpoint
            ? { ...sub, prefs, updatedAt: new Date().toISOString() }
            : sub
        );
        writePushStore(store);
      }

      const ntfyStore = readNtfyStore();
      if (ntfyStore[claims.uid]) {
        ntfyStore[claims.uid] = {
          ...ntfyStore[claims.uid],
          prefs,
          updatedAt: new Date().toISOString(),
        };
        writeNtfyStore(ntfyStore);
      }
      res.json({ ok: true, prefs });
    } catch (error) {
      res.status(401).json({
        error: error instanceof Error ? error.message : 'Unable to update preferences.',
      });
    }
  });

  // Unsubscribe this browser/device from background Web Push alerts
  app.post('/api/push/unsubscribe', async (req: Request, res: Response) => {
    try {
      const authHeader = String(req.headers.authorization ?? '');
      const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!idToken) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const claims = await verifyFirebaseIdToken(idToken);
      const body = (req.body ?? {}) as { endpoint?: unknown };
      const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : '';

      const store = readPushStore();
      const current = store[claims.uid] ?? [];
      const next = endpoint ? current.filter((s) => s.endpoint !== endpoint) : [];
      if (next.length > 0) {
        store[claims.uid] = next;
      } else {
        delete store[claims.uid];
      }
      writePushStore(store);

      res.json({ ok: true, subscribedCount: next.length });
    } catch (error) {
      res.status(401).json({
        error: error instanceof Error ? error.message : 'Unable to unsubscribe.',
      });
    }
  });

  // Send an instant test push notification across Web Push & ntfy mobile relay
  app.post('/api/push/test', async (req: Request, res: Response) => {
    try {
      const authHeader = String(req.headers.authorization ?? '');
      const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!idToken) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const claims = await verifyFirebaseIdToken(idToken);
      if (!allowPushRateLimit(`test:${claims.uid}`, 10)) {
        res.status(429).json({ error: 'Please wait a moment before sending another test alert.' });
        return;
      }
      const store = readPushStore();
      const ntfyStore = readNtfyStore();
      const baseUrl = (
        process.env.APP_URL || `${req.protocol}://${req.get('host') || 'localhost:3000'}`
      ).replace(/\/$/, '');
      const result = await deliverPushToUser(
        store,
        claims.uid,
        {
          title: 'Afro Digitals Alerts Active',
          body: 'Background notifications are connected. New messages, sales, and proof updates will arrive here.',
          url: '/?view=notifications',
          tag: `afro-test-${Date.now()}`,
          kind: 'listing',
        },
        undefined,
        { ntfyStore, publicAppBaseUrl: baseUrl }
      );
      if (result.pruned) {
        writePushStore(store);
      }
      res.json({
        ok: true,
        sent: result.sent,
        ntfySent: result.ntfySent,
        total: result.total,
      });
    } catch (error) {
      res.status(401).json({
        error: error instanceof Error ? error.message : 'Unable to send test notification.',
      });
    }
  });

  // Dispatch a background push alert to another marketplace user for real messages, sales, or order proofs
  app.post('/api/push/dispatch', async (req: Request, res: Response) => {
    try {
      const authHeader = String(req.headers.authorization ?? '');
      const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!idToken) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const claims = await verifyFirebaseIdToken(idToken);
      if (!allowPushRateLimit(`dispatch:${claims.uid}`, 30)) {
        res.status(429).json({ error: 'Notification rate limit reached.' });
        return;
      }

      const body = (req.body ?? {}) as {
        recipientUid?: unknown;
        recipientUids?: unknown;
        kind?: unknown;
        title?: unknown;
        body?: unknown;
        url?: unknown;
      };

      const rawTargets = Array.isArray(body.recipientUids)
        ? body.recipientUids.slice(0, 20).map((v) => String(v ?? '').trim())
        : [String(body.recipientUid ?? '').trim()];
      const targets = Array.from(
        new Set(rawTargets.filter((uid) => uid && uid !== claims.uid && uid.length <= 128))
      );

      const kind = String(body.kind ?? 'listing');
      if (!['message', 'order', 'sale', 'reel', 'listing'].includes(kind)) {
        res.status(400).json({ error: 'Unsupported notification kind.' });
        return;
      }

      const prefMap: Record<string, keyof PushCategoryPrefs> = {
        message: 'messages',
        order: 'orders',
        sale: 'sales',
        reel: 'drops',
        listing: 'drops',
      };
      const prefKey = prefMap[kind];

      const title = String(body.title ?? 'Afro Digitals').trim().slice(0, 80) || 'Afro Digitals';
      const msgBody =
        String(body.body ?? 'Open Afro Digitals to view this update.').trim().slice(0, 200) ||
        'Open Afro Digitals to view this update.';
      const rawUrl = String(body.url ?? '/?view=notifications').trim();
      const safeUrl = rawUrl.startsWith('/') && !rawUrl.startsWith('//') ? rawUrl : '/?view=notifications';

      if (targets.length === 0) {
        res.json({ ok: true, sent: 0, ntfySent: 0 });
        return;
      }

      const store = readPushStore();
      const ntfyStore = readNtfyStore();
      const baseUrl = (
        process.env.APP_URL || `${req.protocol}://${req.get('host') || 'localhost:3000'}`
      ).replace(/\/$/, '');
      let sentTotal = 0;
      let ntfySentTotal = 0;
      let anyPruned = false;

      for (const targetUid of targets) {
        const resDeliver = await deliverPushToUser(
          store,
          targetUid,
          {
            title,
            body: msgBody,
            url: safeUrl,
            tag: `afro-${kind}-${targetUid.slice(0, 8)}`,
            kind,
          },
          prefKey,
          { ntfyStore, publicAppBaseUrl: baseUrl }
        );
        sentTotal += resDeliver.sent;
        ntfySentTotal += resDeliver.ntfySent;
        if (resDeliver.pruned) anyPruned = true;
      }

      if (anyPruned) {
        writePushStore(store);
      }

      res.json({ ok: true, sent: sentTotal, ntfySent: ntfySentTotal });
    } catch (error) {
      res.status(401).json({
        error: error instanceof Error ? error.message : 'Unable to dispatch push notification.',
      });
    }
  });

  // Curated Short-Form Digital Craft, Creative Tech & AI Workflow Reels Endpoint
  type YouTubeReelTopic = 'ai_news' | 'tech' | 'digital_products';
  type YouTubeTopicFilter = 'all' | YouTubeReelTopic;

  interface YouTubeReelPayload {
    id: string;
    ownerUid: string;
    source: 'youtube';
    youtubeVideoId: string;
    topic: YouTubeReelTopic;
    externalUrl: string;
    creatorName: string;
    creatorHandle: string;
    caption: string;
    videoUrl: string;
    posterUrl: string;
    likesCount: number;
    commentsCount: number;
    viewsCount: number;
    createdAt: string;
    isVertical: boolean;
  }

  interface CuratedYouTubeChannel {
    channelId: string;
    handle: string;
    defaultTopic: YouTubeReelTopic;
    strictKeywordRequired?: boolean;
  }

  const CURATED_YT_CHANNELS: CuratedYouTubeChannel[] = [
    { channelId: 'UCQsVmhSa4X-G3lHlUtejzLA', handle: 'Figma', defaultTopic: 'digital_products' },
    { channelId: 'UCoSvlWS5XcwaSzIcbuJ-Ysg', handle: 'Notion', defaultTopic: 'digital_products' },
    { channelId: 'UCEDLeLo3HNQZiJOTR2svg2A', handle: 'Canva', defaultTopic: 'digital_products' },
    { channelId: 'UCU88WY0qX2bzDjjOLOj-Gng', handle: 'Procreate', defaultTopic: 'digital_products' },
    { channelId: 'UC-b3c7kxa5vU-bnmaROgvog', handle: 'TheFutur', defaultTopic: 'digital_products' },
    { channelId: 'UCSpFnDQr88xCZ80N-X7t0nQ', handle: 'BlenderFoundation', defaultTopic: 'digital_products' },
    { channelId: 'UCW5YeuERMmlnqo4oq8vwUpg', handle: 'NetNinja', defaultTopic: 'tech' },
    { channelId: 'UCXZCJLdBC09xxGZ6gcdrc6A', handle: 'OpenAI', defaultTopic: 'ai_news' },
    { channelId: 'UCrDwWp7EBBv4NwvScIpBDOA', handle: 'AnthropicAI', defaultTopic: 'ai_news' },
    { channelId: 'UCP7jMXSY2xbc3KCAE0MHQ-A', handle: 'GoogleDeepMind', defaultTopic: 'ai_news' },
    { channelId: 'UCbfYPyITQ-7l4upoX8nvctg', handle: 'TwoMinutePapers', defaultTopic: 'ai_news' },
    { channelId: 'UCawZsQWqfGSbCI5yjkdVkTA', handle: 'MatthewBerman', defaultTopic: 'ai_news' },
    { channelId: 'UCsBjURrPoezykLs9EqgamOA', handle: 'Fireship', defaultTopic: 'ai_news' },
    { channelId: 'UC_x5XG1OV2P6uZZ5FSM9Ttw', handle: 'GoogleDevelopers', defaultTopic: 'tech' },
    { channelId: 'UC8butISFwT-Wl7EV0hUK0BQ', handle: 'freeCodeCamp', defaultTopic: 'tech' },
    { channelId: 'UC29ju8bIPH5as8OGnQzwJyA', handle: 'TraversyMedia', defaultTopic: 'tech' },
    { channelId: 'UCJZv4d5rbIKd4QHMPkcABCw', handle: 'KevinPowell', defaultTopic: 'tech' },
    {
      channelId: 'UCBJycsmduvYEL83R_U4JriQ',
      handle: 'MKBHD',
      defaultTopic: 'tech',
      strictKeywordRequired: true,
    },
    {
      channelId: 'UCddiUEpeqJcYeBxX1IVBKvQ',
      handle: 'TheVerge',
      defaultTopic: 'tech',
      strictKeywordRequired: true,
    },
    {
      channelId: 'UCvjgXvBlbQiydffZU7m1_aw',
      handle: 'CodingTrain',
      defaultTopic: 'digital_products',
      strictKeywordRequired: true,
    },
  ];

  const QUERY_ROTATIONS: Record<YouTubeReelTopic, string[]> = {
    digital_products: [
      'Figma UI design tips components microinteractions #shorts',
      'Procreate digital illustration brush lettering process #shorts',
      'Blender 3D product render lighting shader #shorts',
      'Notion template aesthetic productivity dashboard build #shorts',
      'typography branding logo grid graphic design #shorts',
      'music producer beat making synthesizer FL Studio #shorts',
    ],
    ai_news: [
      'AI design tools creative workflow update #shorts',
      'artificial intelligence multimodal video image model news #shorts',
      'Gemini Claude GPT developer AI agents demo #shorts',
      'generative AI 3D texture audio synthesis #shorts',
    ],
    tech: [
      'CSS Tailwind frontend UI animation engineering #shorts',
      'TypeScript React web app performance tips #shorts',
      'creative coding shader WebGL Three.js #shorts',
      'developer desk setup hardware industrial design #shorts',
    ],
  };

  const AI_KEYWORDS = [
    'ai',
    'artificial intelligence',
    'llm',
    'gpt',
    'gemini',
    'claude',
    'openai',
    'deepmind',
    'anthropic',
    'neural',
    'machine learning',
    'agent',
    'agents',
    'diffusion',
    'copilot',
    'generative',
    'multimodal',
    'prompt',
    'model release',
    'sora',
    'veo',
    'benchmark',
  ];

  const DIGITAL_PRODUCT_KEYWORDS = [
    'digital product',
    'digital download',
    'template',
    'templates',
    'figma',
    'notion',
    'canva',
    'procreate',
    'ui kit',
    'ux',
    'ui',
    'design system',
    'typography',
    'font',
    'brush',
    'brushes',
    'mockup',
    'illustration',
    'printable',
    'branding',
    'logo',
    'creator',
    'svg',
    'vector',
    '3d',
    'blender',
    'shader',
    'beat',
    'synth',
    'portfolio',
    'ebook',
    'preset',
    'sticker',
    'craft',
    'design',
  ];

  const TECH_KEYWORDS = [
    'tech',
    'technology',
    'software',
    'developer',
    'code',
    'coding',
    'programming',
    'typescript',
    'javascript',
    'react',
    'python',
    'linux',
    'api',
    'app',
    'web',
    'mobile',
    'cloud',
    'startup',
    'chip',
    'gpu',
    'nvidia',
    'apple',
    'android',
    'google',
    'browser',
    'tailwind',
    'css',
    'webgl',
    'threejs',
    'database',
    'security',
    'engineering',
    'release',
    'update',
    'hardware',
    'laptop',
    'smartphone',
  ];

  const OFF_TOPIC_EXCLUSIONS = [
    'prank',
    'mukbang',
    'gossip',
    'reaction drama',
    'football highlights',
    'soccer',
    'horoscope',
    'unboxing toys',
    'youtube recap',
    'youtubepartner',
    'giveaway',
    'clickbait',
    'subscribe now',
    'part 1 of',
  ];

  function decodeXmlEntities(input: string): string {
    return input
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&#x27;/g, "'");
  }

  function classifyTopicStrict(
    title: string,
    description: string,
    fallbackTopic?: YouTubeReelTopic,
    strictKeywordRequired = false
  ): YouTubeReelTopic | null {
    const combined = ` ${title} ${description} `.toLowerCase();
    if (OFF_TOPIC_EXCLUSIONS.some((bad) => combined.includes(bad))) {
      return null;
    }

    const hasAi = AI_KEYWORDS.some((kw) =>
      kw.length <= 3
        ? new RegExp(`\\b${kw}\\b`, 'i').test(combined)
        : combined.includes(kw)
    );
    const hasDigitalProduct = DIGITAL_PRODUCT_KEYWORDS.some((kw) =>
      kw.length <= 2
        ? new RegExp(`\\b${kw}\\b`, 'i').test(combined)
        : combined.includes(kw)
    );
    const hasTech = TECH_KEYWORDS.some((kw) =>
      kw.length <= 3
        ? new RegExp(`\\b${kw}\\b`, 'i').test(combined)
        : combined.includes(kw)
    );

    if (hasDigitalProduct && !hasAi) return 'digital_products';
    if (hasAi && !hasDigitalProduct) return 'ai_news';
    if (hasDigitalProduct) return 'digital_products';
    if (hasAi) return 'ai_news';
    if (hasTech) return 'tech';
    if (strictKeywordRequired) return null;
    return fallbackTopic ?? null;
  }

  function formatCompactDate(isoDate: string): string {
    const parsed = Date.parse(isoDate);
    if (!Number.isFinite(parsed)) return 'Recent';
    const diffHrs = Math.max(1, Math.floor((Date.now() - parsed) / 3600000));
    if (diffHrs < 24) return `${diffHrs}h ago`;
    const diffDays = Math.floor(diffHrs / 24);
    if (diffDays < 30) return `${diffDays}d ago`;
    return new Date(parsed).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }

  function parseIsoDurationSeconds(isoDuration: string): number {
    const m = isoDuration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
    if (!m) return 0;
    return Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0);
  }

  function shuffleArray<T>(items: T[], seedOffset = 0): T[] {
    const arr = [...items];
    for (let i = arr.length - 1; i > 0; i--) {
      const rand = Math.abs(Math.sin(seedOffset + i * 19.37 + Date.now() * 0.0001));
      const j = Math.floor(rand * (i + 1)) % (i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function pickBestThumbnail(
    thumbs:
      | {
          maxres?: { url?: string };
          standard?: { url?: string };
          high?: { url?: string };
          medium?: { url?: string };
        }
      | undefined,
    videoId: string
  ): string {
    return (
      thumbs?.maxres?.url ||
      thumbs?.standard?.url ||
      `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`
    );
  }

  function interleaveBalancedReels(
    entries: Array<{ item: YouTubeReelPayload; ts: number }>,
    excludedIds: Set<string>,
    seedOffset: number
  ): YouTubeReelPayload[] {
    const freshEntries = entries.filter((e) => !excludedIds.has(e.item.youtubeVideoId));
    const activePool = freshEntries.length >= 6 ? freshEntries : entries;

    const buckets: Record<YouTubeReelTopic, Array<{ item: YouTubeReelPayload; ts: number }>> = {
      digital_products: [],
      ai_news: [],
      tech: [],
    };
    for (const entry of activePool) {
      buckets[entry.item.topic].push(entry);
    }
    (Object.keys(buckets) as YouTubeReelTopic[]).forEach((k) => {
      buckets[k].sort((a, b) => b.ts - a.ts);
      // Keep top fresh clips at the front, gently rotate order within recent clusters so refreshes deliver fresh openers
      const head = shuffleArray(buckets[k].slice(0, 10), seedOffset);
      const tail = shuffleArray(buckets[k].slice(10), seedOffset + 7);
      buckets[k] = [...head, ...tail];
    });

    const order: YouTubeReelTopic[] = ['digital_products', 'tech', 'ai_news'];
    const result: YouTubeReelPayload[] = [];
    let added = true;
    while (added && result.length < 24) {
      added = false;
      for (const topic of order) {
        const next = buckets[topic].shift();
        if (next) {
          result.push(next.item);
          added = true;
          if (result.length >= 24) break;
        }
      }
    }
    return result;
  }

  function parseYouTubeAtomFeed(
    xml: string,
    channel: CuratedYouTubeChannel,
    fromShortsPlaylist: boolean
  ): { items: YouTubeReelPayload[]; latestTs: number[] } {
    const items: YouTubeReelPayload[] = [];
    const latestTs: number[] = [];
    const entryMatches = xml.match(/<entry>[\s\S]*?<\/entry>/g) ?? [];

    for (const entry of entryMatches.slice(0, 12)) {
      const videoIdMatch = entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/);
      const titleMatch = entry.match(/<title>([\s\S]*?)<\/title>/);
      const authorMatch = entry.match(/<author>\s*<name>([\s\S]*?)<\/name>/);
      const publishedMatch = entry.match(/<published>([^<]+)<\/published>/);
      const descMatch = entry.match(/<media:description>([\s\S]*?)<\/media:description>/);
      const viewsMatch = entry.match(/<media:statistics[^>]*views="(\d+)"/);
      const linkMatch = entry.match(/<link[^>]*href="([^"]+)"/);

      const videoId = videoIdMatch?.[1]?.trim() ?? '';
      if (!/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) continue;

      const rawTitle = decodeXmlEntities(titleMatch?.[1]?.trim() ?? '');
      if (!rawTitle) continue;

      const rawDesc = decodeXmlEntities(descMatch?.[1]?.trim() ?? '').replace(/\s+/g, ' ');
      const topic = classifyTopicStrict(
        rawTitle,
        rawDesc.slice(0, 400),
        channel.defaultTopic,
        Boolean(channel.strictKeywordRequired)
      );
      if (!topic) continue;

      const creatorName =
        decodeXmlEntities(authorMatch?.[1]?.trim() ?? '') || channel.handle;
      const publishedIso = publishedMatch?.[1]?.trim() ?? '';
      const ts = Date.parse(publishedIso) || 0;
      const viewsCount = Number(viewsMatch?.[1] ?? 0);
      const cleanSnippet = rawDesc.slice(0, 110).trim();
      const caption =
        cleanSnippet && cleanSnippet.toLowerCase() !== rawTitle.toLowerCase()
          ? `${rawTitle} — ${cleanSnippet}${rawDesc.length > 110 ? '…' : ''}`
          : rawTitle;
      const linkHref = linkMatch?.[1] ?? '';
      const isShort = fromShortsPlaylist || linkHref.includes('/shorts/') || /#shorts\b/i.test(rawTitle);

      items.push({
        id: `yt-${videoId}`,
        ownerUid: `youtube:${channel.channelId}`,
        source: 'youtube',
        youtubeVideoId: videoId,
        topic,
        externalUrl: isShort
          ? `https://www.youtube.com/shorts/${videoId}`
          : `https://www.youtube.com/watch?v=${videoId}`,
        creatorName,
        creatorHandle: channel.handle,
        caption,
        videoUrl: `https://www.youtube.com/embed/${videoId}`,
        posterUrl: `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`,
        likesCount: Math.max(0, Math.round(viewsCount * 0.035)),
        commentsCount: 0,
        viewsCount,
        createdAt: formatCompactDate(publishedIso),
        isVertical: isShort,
      });
      latestTs.push(ts);
    }
    return { items, latestTs };
  }

  async function verifyEmbeddableYouTubeBatch(
    candidates: Array<{ item: YouTubeReelPayload; ts: number }>
  ): Promise<Array<{ item: YouTubeReelPayload; ts: number }>> {
    const subset = candidates.slice(0, 32);
    const verified = await Promise.all(
      subset.map(async (entry) => {
        try {
          const probeUrl = entry.item.externalUrl;
          const resp = await fetch(
            `https://www.youtube.com/oembed?url=${encodeURIComponent(probeUrl)}&format=json`,
            { signal: AbortSignal.timeout(2800) }
          );
          if (!resp.ok) return null;
          const meta = (await resp.json()) as {
            width?: number;
            height?: number;
            thumbnail_url?: string;
          };
          const w = Number(meta.width ?? 0);
          const h = Number(meta.height ?? 0);
          return {
            ts: entry.ts,
            item: {
              ...entry.item,
              posterUrl: `https://i.ytimg.com/vi/${entry.item.youtubeVideoId}/maxresdefault.jpg`,
              isVertical: h > w ? true : entry.item.isVertical,
            },
          };
        } catch {
          return null;
        }
      })
    );
    return verified.filter(
      (v): v is { item: YouTubeReelPayload; ts: number } => v !== null
    );
  }

  async function fetchYouTubeFromDataApiV3(
    apiKey: string,
    topicFilter: YouTubeTopicFilter,
    seedOffset: number,
    excludedIds: Set<string>
  ): Promise<YouTubeReelPayload[]> {
    const pickQuery = (t: YouTubeReelTopic, offset: number) => {
      const list = QUERY_ROTATIONS[t];
      return list[(seedOffset + offset) % list.length];
    };

    const queryConfigs: Array<{ topic: YouTubeReelTopic; q: string; order: 'date' | 'viewCount' | 'relevance' }> =
      topicFilter === 'all'
        ? [
            { topic: 'digital_products', q: pickQuery('digital_products', 0), order: 'date' },
            { topic: 'digital_products', q: pickQuery('digital_products', 1), order: seedOffset % 2 === 0 ? 'relevance' : 'viewCount' },
            { topic: 'ai_news', q: pickQuery('ai_news', 0), order: 'date' },
            { topic: 'tech', q: pickQuery('tech', 0), order: seedOffset % 2 === 0 ? 'date' : 'relevance' },
          ]
        : [
            { topic: topicFilter, q: pickQuery(topicFilter, 0), order: 'date' },
            { topic: topicFilter, q: pickQuery(topicFilter, 1), order: 'relevance' },
          ];

    // Rotate 14-day to 90-day freshness window so pagination/refreshes surface distinct video waves
    const daysBack = [14, 30, 60, 120][seedOffset % 4];
    const publishedAfterIso = new Date(Date.now() - daysBack * 24 * 60 * 60 * 1000).toISOString();

    const collected: Array<YouTubeReelPayload & { _ts: number }> = [];
    const seenIds = new Set<string>();

    await Promise.all(
      queryConfigs.map(async (cfg) => {
        const params = new URLSearchParams({
          part: 'snippet',
          type: 'video',
          videoDuration: 'short',
          videoDefinition: 'high',
          videoEmbeddable: 'true',
          safeSearch: 'strict',
          order: cfg.order,
          publishedAfter: publishedAfterIso,
          maxResults: '14',
          q: cfg.q,
          key: apiKey,
        });
        const resp = await fetch(`https://www.googleapis.com/youtube/v3/search?${params.toString()}`, {
          signal: AbortSignal.timeout(8000),
        });
        if (!resp.ok) {
          throw new Error(`YouTube Data API v3 HTTP ${resp.status}`);
        }
        const json = (await resp.json()) as {
          items?: Array<{
            id?: { videoId?: string };
            snippet?: {
              title?: string;
              description?: string;
              channelTitle?: string;
              publishedAt?: string;
              thumbnails?: {
                maxres?: { url?: string };
                standard?: { url?: string };
                high?: { url?: string };
                medium?: { url?: string };
              };
            };
          }>;
        };

        for (const row of json.items ?? []) {
          const videoId = String(row.id?.videoId ?? '').trim();
          if (!videoId || seenIds.has(videoId)) continue;
          const title = decodeXmlEntities(String(row.snippet?.title ?? '').trim());
          const desc = decodeXmlEntities(String(row.snippet?.description ?? '').trim());
          const classified = classifyTopicStrict(title, desc, cfg.topic, true);
          if (!classified) continue;

          seenIds.add(videoId);
          const creatorName = decodeXmlEntities(
            String(row.snippet?.channelTitle ?? 'Creator').trim()
          );
          const handle =
            creatorName.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 28) || 'StudioCreator';
          const publishedAt = String(row.snippet?.publishedAt ?? '');
          const poster = pickBestThumbnail(row.snippet?.thumbnails, videoId);

          collected.push({
            id: `yt-${videoId}`,
            ownerUid: `youtube:${handle}`,
            source: 'youtube',
            youtubeVideoId: videoId,
            topic: classified,
            externalUrl: `https://www.youtube.com/shorts/${videoId}`,
            creatorName,
            creatorHandle: handle,
            caption: desc ? `${title} — ${desc.slice(0, 110)}` : title,
            videoUrl: `https://www.youtube.com/embed/${videoId}`,
            posterUrl: poster,
            likesCount: 0,
            commentsCount: 0,
            viewsCount: 0,
            createdAt: formatCompactDate(publishedAt),
            isVertical: true,
            _ts: Date.parse(publishedAt) || 0,
          });
        }
      })
    );

    let playable = collected;
    if (collected.length > 0) {
      try {
        const idBatch = collected
          .slice(0, 48)
          .map((item) => item.youtubeVideoId)
          .join(',');
        const statsResp = await fetch(
          `https://www.googleapis.com/youtube/v3/videos?part=contentDetails,statistics,status,snippet&id=${encodeURIComponent(
            idBatch
          )}&key=${encodeURIComponent(apiKey)}`,
          { signal: AbortSignal.timeout(6500) }
        );
        if (statsResp.ok) {
          const statsJson = (await statsResp.json()) as {
            items?: Array<{
              id?: string;
              snippet?: {
                thumbnails?: {
                  maxres?: { url?: string };
                  standard?: { url?: string };
                  high?: { url?: string };
                };
              };
              contentDetails?: { duration?: string; definition?: 'hd' | 'sd' };
              status?: { embeddable?: boolean; privacyStatus?: string };
              statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
            }>;
          };
          const detailsMap = new Map(
            (statsJson.items ?? []).map((entry) => [String(entry.id ?? ''), entry])
          );
          playable = collected.filter((item) => {
            const detail = detailsMap.get(item.youtubeVideoId);
            if (!detail) return true;
            if (detail.status?.embeddable === false) return false;
            if (detail.contentDetails?.definition === 'sd') return false;
            const secs = parseIsoDurationSeconds(String(detail.contentDetails?.duration ?? ''));
            if (secs > 185 || (secs > 0 && secs < 6)) return false;
            if (detail.snippet?.thumbnails) {
              item.posterUrl = pickBestThumbnail(detail.snippet.thumbnails, item.youtubeVideoId);
            }
            if (detail.statistics) {
              item.viewsCount = Number(detail.statistics.viewCount ?? 0);
              item.likesCount = Number(detail.statistics.likeCount ?? 0);
              item.commentsCount = Number(detail.statistics.commentCount ?? 0);
            }
            return true;
          });
        }
      } catch {
        // Metadata enrichment optional; keep collected HD search items
      }
    }

    return interleaveBalancedReels(
      playable.map(({ _ts, ...rest }) => ({ item: rest, ts: _ts })),
      excludedIds,
      seedOffset
    );
  }

  async function fetchYouTubeFromCuratedFeeds(
    topicFilter: YouTubeTopicFilter,
    seedOffset: number,
    excludedIds: Set<string>,
    ytApiKey?: string
  ): Promise<YouTubeReelPayload[]> {
    const filteredChannels =
      topicFilter === 'all'
        ? CURATED_YT_CHANNELS
        : CURATED_YT_CHANNELS.filter((ch) => {
            if (topicFilter === 'ai_news') return ch.defaultTopic === 'ai_news' || ch.handle === 'GoogleDevelopers';
            if (topicFilter === 'tech') return ch.defaultTopic === 'tech' || ch.handle === 'Fireship';
            return ch.defaultTopic === 'digital_products';
          });

    // Rotate channel subset smoothly across pulls so fresh creators surface first
    const rotatedChannels = shuffleArray(filteredChannels, seedOffset);

    const settled = await Promise.allSettled(
      rotatedChannels.map(async (channel) => {
        const shortsPlaylistId = channel.channelId.startsWith('UC')
          ? `UUSH${channel.channelId.slice(2)}`
          : '';
        if (shortsPlaylistId) {
          const shortsResp = await fetch(
            `https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(
              shortsPlaylistId
            )}`,
            { signal: AbortSignal.timeout(5500) }
          );
          if (shortsResp.ok) {
            const xml = await shortsResp.text();
            const parsed = parseYouTubeAtomFeed(xml, channel, true);
            if (parsed.items.length > 0) return parsed;
          }
        }

        const resp = await fetch(
          `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(
            channel.channelId
          )}`,
          { signal: AbortSignal.timeout(5500) }
        );
        if (!resp.ok) return { items: [], latestTs: [] };
        const xml = await resp.text();
        return parseYouTubeAtomFeed(xml, channel, false);
      })
    );

    const rawCombined: Array<{ item: YouTubeReelPayload; ts: number }> = [];
    const seenVideoIds = new Set<string>();

    for (const res of settled) {
      if (res.status !== 'fulfilled') continue;
      res.value.items.forEach((item, idx) => {
        if (seenVideoIds.has(item.youtubeVideoId)) return;
        if (topicFilter !== 'all' && item.topic !== topicFilter) return;
        seenVideoIds.add(item.youtubeVideoId);
        rawCombined.push({ item, ts: res.value.latestTs[idx] ?? 0 });
      });
    }

    rawCombined.sort((a, b) => b.ts - a.ts);

    // If YOUTUBE_API_KEY is available, filter strictly for HD (720p+) definition as well
    let hdChecked = rawCombined;
    if (ytApiKey && rawCombined.length > 0) {
      try {
        const idBatch = rawCombined.slice(0, 45).map((e) => e.item.youtubeVideoId).join(',');
        const statsResp = await fetch(
          `https://www.googleapis.com/youtube/v3/videos?part=contentDetails,status,snippet&id=${encodeURIComponent(
            idBatch
          )}&key=${encodeURIComponent(ytApiKey)}`,
          { signal: AbortSignal.timeout(5000) }
        );
        if (statsResp.ok) {
          const statsJson = (await statsResp.json()) as {
            items?: Array<{
              id?: string;
              contentDetails?: { definition?: 'hd' | 'sd' };
              status?: { embeddable?: boolean };
              snippet?: { thumbnails?: { maxres?: { url?: string }; standard?: { url?: string } } };
            }>;
          };
          const map = new Map((statsJson.items ?? []).map((x) => [String(x.id ?? ''), x]));
          hdChecked = rawCombined
            .filter((entry) => {
              const info = map.get(entry.item.youtubeVideoId);
              if (!info) return true;
              if (info.status?.embeddable === false) return false;
              return info.contentDetails?.definition !== 'sd';
            })
            .map((entry) => {
              const info = map.get(entry.item.youtubeVideoId);
              if (info?.snippet?.thumbnails) {
                entry.item.posterUrl = pickBestThumbnail(info.snippet.thumbnails, entry.item.youtubeVideoId);
              }
              return entry;
            });
        }
      } catch {
        // Keep rawCombined if stats enrichment fails
      }
    }

    const verified = await verifyEmbeddableYouTubeBatch(hdChecked);
    const pool = verified.length > 0 ? verified : hdChecked;
    return interleaveBalancedReels(pool, excludedIds, seedOffset);
  }

  const youtubeReelsCache = new Map<
    string,
    { expiresAt: number; sourceMode: 'youtube_api_v3' | 'youtube_live_feeds'; items: YouTubeReelPayload[] }
  >();
  const YOUTUBE_CACHE_TTL_MS = 8 * 60 * 1000;

  app.get('/api/reels/youtube', async (req: Request, res: Response) => {
    const rawTopic = String(req.query.topic ?? 'all').trim();
    const allowedTopics = new Set<YouTubeTopicFilter>([
      'all',
      'ai_news',
      'tech',
      'digital_products',
    ]);
    const topic: YouTubeTopicFilter = allowedTopics.has(rawTopic as YouTubeTopicFilter)
      ? (rawTopic as YouTubeTopicFilter)
      : 'all';
    const forceRefresh = req.query.refresh === '1';
    const seedParam = Math.max(0, Number.parseInt(String(req.query.seed ?? '0'), 10) || 0);
    const excludeRaw = String(req.query.exclude ?? '');
    const excludedIds = new Set(
      excludeRaw
        .split(',')
        .map((id) => id.trim())
        .filter((id) => /^[a-zA-Z0-9_-]{6,20}$/.test(id))
        .slice(0, 140)
    );

    const cacheKey = `${topic}:${seedParam}`;
    const cached = youtubeReelsCache.get(cacheKey);
    if (!forceRefresh && excludedIds.size === 0 && cached && cached.expiresAt > Date.now()) {
      res.json({
        sourceMode: cached.sourceMode,
        topic,
        seed: seedParam,
        items: cached.items,
      });
      return;
    }

    const ytApiKey = (process.env.YOUTUBE_API_KEY || '').trim();
    const effectiveSeed = forceRefresh ? seedParam + Math.floor(Date.now() / 1000) % 97 : seedParam;
    let sourceMode: 'youtube_api_v3' | 'youtube_live_feeds' = 'youtube_live_feeds';
    let items: YouTubeReelPayload[] = [];

    if (ytApiKey) {
      try {
        items = await fetchYouTubeFromDataApiV3(ytApiKey, topic, effectiveSeed, excludedIds);
        if (items.length > 0) {
          sourceMode = 'youtube_api_v3';
        }
      } catch (err) {
        console.warn('YouTube Data API v3 request fell back to curated live feeds:', err);
      }
    }

    if (items.length < 10) {
      const feedItems = await fetchYouTubeFromCuratedFeeds(topic, effectiveSeed, excludedIds, ytApiKey);
      const seen = new Set(items.map((x) => x.youtubeVideoId));
      for (const f of feedItems) {
        if (!seen.has(f.youtubeVideoId)) {
          items.push(f);
          seen.add(f.youtubeVideoId);
        }
      }
      if (items.length > 0 && sourceMode !== 'youtube_api_v3') {
        sourceMode = 'youtube_live_feeds';
      }
    }

    if (excludedIds.size === 0) {
      youtubeReelsCache.set(cacheKey, {
        expiresAt: Date.now() + YOUTUBE_CACHE_TTL_MS,
        sourceMode,
        items,
      });
    }

    res.json({
      sourceMode,
      topic,
      seed: effectiveSeed,
      items,
    });
  });

  // Dynamic XML Sitemap for search engine discoverability
  app.get('/sitemap.xml', (req: Request, res: Response) => {
    const baseUrl = (
      process.env.APP_URL || `${req.protocol}://${req.get('host') || 'localhost:3000'}`
    ).replace(/\/$/, '');
    const urls = [
      `${baseUrl}/`,
      `${baseUrl}/?view=explore`,
      `${baseUrl}/?view=reels`,
      `${baseUrl}/?view=shops`,
      `${baseUrl}/?view=sell`,
    ];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (loc) => `  <url>
    <loc>${loc}</loc>
    <changefreq>daily</changefreq>
    <priority>0.8</priority>
  </url>`
  )
  .join('\n')}
</urlset>`;
    res.type('application/xml').send(xml);
  });

  const httpServer = http.createServer(app);

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Afro Digitals server running on port ${PORT}`);
  });
}

startServer();
