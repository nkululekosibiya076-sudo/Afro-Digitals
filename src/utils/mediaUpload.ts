export type CoverMediaType = 'image' | 'video';

export interface UploadedCoverResult {
  url: string;
  mediaType: CoverMediaType;
  posterUrl: string;
}

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const ALLOWED_VIDEO_TYPES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-m4v',
  'video/x-matroska',
  'video/3gpp',
]);

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 25 * 1024 * 1024;
export const MAX_AUDIO_BYTES = 15 * 1024 * 1024;
export const MAX_FONT_BYTES = 8 * 1024 * 1024;

function normalizeMime(mime: string): string {
  return mime.split(';')[0].trim().toLowerCase();
}

function inferMimeFromFilename(name: string, fallback: string): string {
  const normalized = normalizeMime(fallback);
  if (normalized && normalized !== 'application/octet-stream') {
    return normalized;
  }
  const lower = name.toLowerCase();
  if (lower.endsWith('.mp4') || lower.endsWith('.m4v')) return 'video/mp4';
  if (lower.endsWith('.mov')) return 'video/quicktime';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.mkv')) return 'video/x-matroska';
  if (lower.endsWith('.3gp')) return 'video/3gpp';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  return normalized || 'application/octet-stream';
}

export function inferMediaTypeFromUrl(url: string): CoverMediaType {
  const clean = url.split('?')[0].split('#')[0].toLowerCase();
  if (
    clean.endsWith('.mp4') ||
    clean.endsWith('.webm') ||
    clean.endsWith('.mov') ||
    clean.endsWith('.m4v') ||
    clean.endsWith('.mkv') ||
    clean.endsWith('.3gp')
  ) {
    return 'video';
  }
  return 'image';
}

export function validateSafeMediaUrl(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (/^\/api\/media\/[a-zA-Z0-9._-]+$/.test(trimmed)) {
    return trimmed;
  }
  if (/^data:image\/(jpeg|jpg|png|webp|gif);base64,/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export async function compressAvatarFile(file: File): Promise<string> {
  if (!ALLOWED_IMAGE_TYPES.has(normalizeMime(file.type))) {
    throw new Error('Please choose a JPG, PNG, or WebP image for your avatar.');
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error('Avatar image must be under 10 MB.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read avatar image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const size = 320;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Image processing unavailable.'));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        let dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        if (dataUrl.length > 180000) {
          canvas.width = 220;
          canvas.height = 220;
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, 220, 220);
          dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function compressWideImageFile(
  file: File,
  maxWidth = 1280,
  quality = 0.76
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Unable to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported image format.'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length > 260000) {
          const shrink = 860 / Math.max(860, width);
          canvas.width = Math.max(1, Math.round(width * shrink));
          canvas.height = Math.max(1, Math.round(height * shrink));
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          dataUrl = canvas.toDataURL('image/jpeg', 0.68);
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function captureVideoPoster(blob: Blob): Promise<string> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(blob);
    const video = document.createElement('video');
    let settled = false;

    const finish = (poster: string) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(objectUrl);
      video.removeAttribute('src');
      video.load();
      resolve(poster);
    };

    const timer = window.setTimeout(() => finish(''), 4500);

    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    const tryDraw = () => {
      window.clearTimeout(timer);
      try {
        const vw = video.videoWidth || 640;
        const vh = video.videoHeight || 360;
        const targetW = Math.min(720, vw);
        const targetH = Math.max(1, Math.round((vh / vw) * targetW));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish('');
          return;
        }
        ctx.drawImage(video, 0, 0, targetW, targetH);
        const poster = canvas.toDataURL('image/jpeg', 0.68);
        finish(poster.length <= 120000 ? poster : '');
      } catch {
        finish('');
      }
    };

    video.onloadeddata = () => {
      try {
        const seekTarget = video.duration && video.duration > 0.2 ? 0.15 : 0;
        video.currentTime = seekTarget;
      } catch {
        tryDraw();
      }
    };

    video.onseeked = tryDraw;
    video.onerror = () => {
      window.clearTimeout(timer);
      finish('');
    };

    video.src = objectUrl;
  });
}

async function postBinaryToMediaEndpoint(
  blob: Blob,
  explicitMime?: string,
  fileName?: string
): Promise<{
  url: string;
  mediaType: string;
}> {
  const cleanMime = normalizeMime(explicitMime || blob.type || 'application/octet-stream');
  const resolvedName =
    fileName || (blob instanceof File ? blob.name : `media.${cleanMime.split('/')[1] || 'webm'}`);
  const resp = await fetch('/api/media/upload', {
    method: 'POST',
    headers: {
      'Content-Type': cleanMime,
      'X-File-Name': encodeURIComponent(resolvedName),
    },
    body: blob,
  });
  const data = (await resp.json().catch(() => ({}))) as {
    url?: string;
    mediaType?: string;
    error?: string;
  };
  if (!resp.ok || !data.url) {
    throw new Error(data.error || 'Could not upload media file.');
  }
  return {
    url: data.url,
    mediaType: data.mediaType || 'image',
  };
}

export async function uploadCoverMediaFile(file: File): Promise<UploadedCoverResult> {
  const mime = inferMimeFromFilename(file.name, file.type);

  if (ALLOWED_VIDEO_TYPES.has(mime)) {
    if (file.size > MAX_VIDEO_BYTES) {
      throw new Error('Cover video must be 25 MB or smaller (MP4, WebM, MOV, or MKV).');
    }
    const [uploaded, posterUrl] = await Promise.all([
      postBinaryToMediaEndpoint(file, mime, file.name),
      captureVideoPoster(file),
    ]);
    return {
      url: uploaded.url,
      mediaType: 'video',
      posterUrl,
    };
  }

  if (ALLOWED_IMAGE_TYPES.has(mime)) {
    if (file.size > MAX_IMAGE_BYTES) {
      throw new Error('Cover image must be 10 MB or smaller.');
    }
    if (mime === 'image/gif') {
      const uploaded = await postBinaryToMediaEndpoint(file, mime, file.name);
      return { url: uploaded.url, mediaType: 'image', posterUrl: '' };
    }
    const dataUrl = await compressWideImageFile(file, 1280, 0.78);
    if (dataUrl.length <= 280000) {
      return { url: dataUrl, mediaType: 'image', posterUrl: '' };
    }
    const uploaded = await postBinaryToMediaEndpoint(file, mime, file.name);
    return { url: uploaded.url, mediaType: 'image', posterUrl: '' };
  }

  throw new Error('Please choose a video (MP4, WebM, MOV, MKV) or image (JPG, PNG, WebP, GIF).');
}

export async function uploadProductImageWithFallback(
  file: File,
  maxWidth = 900,
  quality = 0.76
): Promise<string> {
  const mime = inferMimeFromFilename(file.name, file.type);
  if (!ALLOWED_IMAGE_TYPES.has(mime)) {
    throw new Error('Please choose a JPG, PNG, WebP, or GIF image.');
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error('Image must be 10 MB or smaller.');
  }
  if (mime === 'image/gif') {
    const uploaded = await postBinaryToMediaEndpoint(file, mime, file.name);
    return uploaded.url;
  }
  // Try progressive JPEG compression first for snappy loading; fall back to /api/media/upload if still large
  let dataUrl = await compressWideImageFile(file, maxWidth, quality);
  if (dataUrl.length > 220000) {
    dataUrl = await compressWideImageFile(file, 640, 0.58);
  }
  if (dataUrl.length <= 220000) {
    return dataUrl;
  }
  const uploaded = await postBinaryToMediaEndpoint(file, mime, file.name);
  return uploaded.url;
}

export const MAX_DELIVERABLE_BYTES = 50 * 1024 * 1024;

export const ALLOWED_DELIVERABLE_EXTENSIONS = new Set([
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

export interface UploadedDeliverableResult {
  url: string;
  fileName: string;
  fileSize: string;
}

export async function uploadDigitalDeliverableFile(
  file: File
): Promise<UploadedDeliverableResult> {
  const dotIdx = file.name.lastIndexOf('.');
  const ext = dotIdx >= 0 ? file.name.slice(dotIdx).toLowerCase() : '';
  if (!ext || !ALLOWED_DELIVERABLE_EXTENSIONS.has(ext)) {
    throw new Error(
      'Unsupported deliverable format. Executables/scripts are blocked; standard creative archives, art, audio, video, 3D, font, and document files are supported.'
    );
  }
  if (file.size === 0) {
    throw new Error('Selected file is empty.');
  }
  if (file.size > MAX_DELIVERABLE_BYTES) {
    throw new Error('Digital deliverable package must be 50 MB or smaller.');
  }

  const resp = await fetch('/api/assets/upload', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/octet-stream',
      'X-File-Name': encodeURIComponent(file.name),
    },
    body: file,
  });

  const data = (await resp.json().catch(() => ({}))) as {
    url?: string;
    fileName?: string;
    fileSize?: string;
    error?: string;
  };
  if (!resp.ok || !data.url || !data.fileName) {
    throw new Error(data.error || 'Could not upload digital deliverable package.');
  }
  return {
    url: data.url,
    fileName: data.fileName,
    fileSize: data.fileSize || 'Digital Release',
  };
}

export async function uploadProductPreviewVideo(file: File): Promise<UploadedCoverResult> {
  const mime = inferMimeFromFilename(file.name, file.type);
  if (!ALLOWED_VIDEO_TYPES.has(mime)) {
    throw new Error('Listing preview video must be MP4, WebM, MOV, or MKV.');
  }
  if (file.size > MAX_VIDEO_BYTES) {
    throw new Error('Preview video must be 25 MB or smaller.');
  }
  const [uploaded, posterUrl] = await Promise.all([
    postBinaryToMediaEndpoint(file, mime, file.name),
    captureVideoPoster(file),
  ]);
  return {
    url: uploaded.url,
    mediaType: 'video',
    posterUrl,
  };
}

/**
 * Supports uploading either a recorded camera Blob (e.g. video/webm;codecs=vp8,opus)
 * or a local MP4/WebM/MOV/MKV file for full-screen vertical Afro Reels.
 */
export async function uploadReelVideo(blobOrFile: Blob): Promise<UploadedCoverResult> {
  const fileName = blobOrFile instanceof File ? blobOrFile.name : 'afro-reel.webm';
  const mime = inferMimeFromFilename(fileName, blobOrFile.type || 'video/webm');
  if (!ALLOWED_VIDEO_TYPES.has(mime)) {
    throw new Error('Reel video must be MP4, WebM, MOV, or MKV.');
  }
  if (blobOrFile.size === 0) {
    throw new Error('Recorded video clip is empty.');
  }
  if (blobOrFile.size > MAX_VIDEO_BYTES) {
    throw new Error('Reel video must be 25 MB or smaller.');
  }

  const [uploaded, posterUrl] = await Promise.all([
    postBinaryToMediaEndpoint(blobOrFile, mime, fileName),
    captureVideoPoster(blobOrFile),
  ]);

  return {
    url: uploaded.url,
    mediaType: 'video',
    posterUrl,
  };
}

export async function uploadProductPreviewAudio(file: File): Promise<string> {
  const lower = file.name.toLowerCase();
  let mime = normalizeMime(file.type);
  if (!mime || mime === 'application/octet-stream') {
    if (lower.endsWith('.mp3')) mime = 'audio/mpeg';
    else if (lower.endsWith('.wav')) mime = 'audio/wav';
    else if (lower.endsWith('.ogg')) mime = 'audio/ogg';
    else if (lower.endsWith('.m4a')) mime = 'audio/mp4';
  }
  if (!['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/mp4'].includes(mime)) {
    throw new Error('Audio snippet preview must be MP3, WAV, OGG, or M4A.');
  }
  if (file.size > MAX_AUDIO_BYTES) {
    throw new Error('Audio preview snippet must be 15 MB or smaller.');
  }
  const uploaded = await postBinaryToMediaEndpoint(file, mime);
  return uploaded.url;
}

export async function uploadProductPreviewFont(file: File): Promise<string> {
  const lower = file.name.toLowerCase();
  let mime = normalizeMime(file.type);
  if (lower.endsWith('.woff2')) mime = 'font/woff2';
  else if (lower.endsWith('.ttf')) mime = 'font/ttf';
  else if (lower.endsWith('.otf')) mime = 'font/otf';

  if (
    ![
      'font/ttf',
      'application/x-font-ttf',
      'font/otf',
      'application/vnd.ms-opentype',
      'font/woff2',
      'application/font-woff2',
    ].includes(mime)
  ) {
    throw new Error('Font specimen preview must be TTF, OTF, or WOFF2.');
  }
  if (file.size > MAX_FONT_BYTES) {
    throw new Error('Font specimen file must be 8 MB or smaller.');
  }
  const uploaded = await postBinaryToMediaEndpoint(file, mime);
  return uploaded.url;
}
