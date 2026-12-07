import { Product } from '../types/marketplace';

export type ReelVisibility = 'everyone' | 'followers' | 'private';

export type ReelPhotoFilter = 'natural' | 'warm' | 'vivid' | 'noir';

export type ReelTemplateStyle =
  | 'product_showcase'
  | 'auto_cut'
  | 'kinetic_launch'
  | 'clean_pan'
  | 'split_story';

export interface ReelDraftRecord {
  id: string;
  title: string;
  caption: string;
  location: string;
  productId: string;
  visibility: ReelVisibility;
  allowComments: boolean;
  badge: string;
  overlayCaption: string;
  posterUrl: string;
  videoBlob: Blob;
  updatedAt: number;
}

const DB_NAME = 'afro_digitals_reel_drafts_v1';
const STORE_NAME = 'drafts';

function openDraftsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Draft storage is unavailable in this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Could not open reel drafts store.'));
  });
}

export async function saveReelDraft(draft: ReelDraftRecord): Promise<void> {
  const db = await openDraftsDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(draft);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Unable to save draft.'));
    };
  });
}

export async function listReelDrafts(): Promise<ReelDraftRecord[]> {
  try {
    const db = await openDraftsDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        db.close();
        const items = Array.isArray(req.result) ? (req.result as ReelDraftRecord[]) : [];
        items.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        resolve(items);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return [];
  }
}

export async function deleteReelDraft(id: string): Promise<void> {
  const db = await openDraftsDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Unable to delete draft.'));
    };
  });
}

export async function extractVideoFrameAtTime(
  source: Blob | string,
  timeSec: number
): Promise<{ posterUrl: string; duration: number }> {
  return new Promise((resolve) => {
    const isBlob = source instanceof Blob;
    const objectUrl = isBlob ? URL.createObjectURL(source) : source;
    const video = document.createElement('video');
    let done = false;

    const finish = (posterUrl: string, duration: number) => {
      if (done) return;
      done = true;
      if (isBlob) URL.revokeObjectURL(objectUrl);
      video.removeAttribute('src');
      video.load();
      resolve({ posterUrl, duration });
    };

    const guard = window.setTimeout(() => finish('', 0), 5000);
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    video.crossOrigin = 'anonymous';

    const capture = () => {
      window.clearTimeout(guard);
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      try {
        const vw = video.videoWidth || 720;
        const vh = video.videoHeight || 1280;
        const targetW = Math.min(540, vw);
        const targetH = Math.max(1, Math.round((vh / vw) * targetW));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish('', duration);
          return;
        }
        ctx.drawImage(video, 0, 0, targetW, targetH);
        let dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        if (dataUrl.length > 130000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.52);
        }
        finish(dataUrl.length <= 145000 ? dataUrl : '', duration);
      } catch {
        finish('', duration);
      }
    };

    video.onloadedmetadata = () => {
      const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
      const clamped = Math.max(0.05, Math.min(dur - 0.05, timeSec));
      try {
        video.currentTime = clamped;
      } catch {
        capture();
      }
    };

    video.onseeked = capture;
    video.onerror = () => {
      window.clearTimeout(guard);
      finish('', 0);
    };
    video.src = objectUrl;
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unable to load image asset for reel rendering.'));
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function applyCanvasFilter(ctx: CanvasRenderingContext2D, filter: ReelPhotoFilter) {
  if (filter === 'warm') {
    ctx.filter = 'contrast(1.06) saturate(1.18) sepia(0.14)';
  } else if (filter === 'vivid') {
    ctx.filter = 'contrast(1.12) saturate(1.32) brightness(1.03)';
  } else if (filter === 'noir') {
    ctx.filter = 'grayscale(1) contrast(1.22) brightness(0.98)';
  } else {
    ctx.filter = 'none';
  }
}

export async function compileVerticalReel(options: {
  imageSources: string[];
  style: ReelTemplateStyle;
  filter?: ReelPhotoFilter;
  headline?: string;
  subline?: string;
  badge?: string;
  overlayCaption?: string;
  secondsPerSlide?: number;
  onProgress?: (pct: number) => void;
}): Promise<{ blob: Blob; posterUrl: string }> {
  const {
    imageSources,
    style,
    filter = 'natural',
    headline = '',
    subline = '',
    badge = '',
    overlayCaption = '',
    secondsPerSlide = 1.8,
    onProgress,
  } = options;

  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video compilation is not supported in this browser.');
  }

  const loadedImages: HTMLImageElement[] = [];
  for (const src of imageSources) {
    if (!src) continue;
    try {
      const img = await loadImage(src);
      loadedImages.push(img);
    } catch {
      // Skip invalid image entries cleanly
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 1280;
  const ctx = canvas.getContext('2d');
  if (!ctx || typeof canvas.captureStream !== 'function') {
    throw new Error('Canvas stream export is unavailable in this browser.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const slideCount = Math.max(1, loadedImages.length);
  const totalDurationMs = Math.min(12000, Math.max(3200, slideCount * secondsPerSlide * 1000));
  const stream = canvas.captureStream(30);

  const preferredTypes = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
    'video/mp4',
  ];
  const supportedType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';
  const recorder = supportedType
    ? new MediaRecorder(stream, { mimeType: supportedType, videoBitsPerSecond: 4_800_000 })
    : new MediaRecorder(stream);

  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  let capturedPoster = '';

  const renderFrameAt = (elapsedMs: number) => {
    const progress = Math.min(1, Math.max(0, elapsedMs / totalDurationMs));
    const slideDur = totalDurationMs / slideCount;
    const rawIdx = Math.min(slideCount - 1, Math.floor(elapsedMs / slideDur));
    const localProgress = Math.min(1, (elapsedMs - rawIdx * slideDur) / slideDur);
    const img = loadedImages[rawIdx];

    ctx.save();
    ctx.filter = 'none';
    ctx.fillStyle = '#0D0D10';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (img) {
      applyCanvasFilter(ctx, filter);
      const scaleCover = Math.max(canvas.width / img.width, canvas.height / img.height);
      const motionScale =
        style === 'clean_pan' || style === 'auto_cut'
          ? 1.03 + localProgress * 0.08
          : 1.04 + Math.sin(localProgress * Math.PI) * 0.04;
      const drawW = img.width * scaleCover * motionScale;
      const drawH = img.height * scaleCover * motionScale;
      const dx = (canvas.width - drawW) / 2;
      const dy = (canvas.height - drawH) / 2;

      if (style === 'split_story') {
        // Blurred ambient backdrop + framed center hero card
        ctx.save();
        ctx.filter = 'blur(26px) brightness(0.45)';
        ctx.drawImage(img, dx, dy, drawW, drawH);
        ctx.restore();

        ctx.save();
        applyCanvasFilter(ctx, filter);
        const cardW = 580;
        const cardH = 780;
        const cardX = (canvas.width - cardW) / 2;
        const cardY = 210 - Math.sin(localProgress * Math.PI) * 10;
        drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 32);
        ctx.clip();
        const cardScale = Math.max(cardW / img.width, cardH / img.height) * (1 + localProgress * 0.04);
        const cw = img.width * cardScale;
        const ch = img.height * cardScale;
        ctx.drawImage(img, cardX + (cardW - cw) / 2, cardY + (cardH - ch) / 2, cw, ch);
        ctx.restore();
      } else {
        ctx.drawImage(img, dx, dy, drawW, drawH);
      }

      // Smooth flash/crossfade transition between slides
      if (slideCount > 1 && localProgress < 0.16) {
        const fadeAlpha = (1 - localProgress / 0.16) * 0.35;
        ctx.filter = 'none';
        ctx.fillStyle = `rgba(0,0,0,${fadeAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
    } else {
      // Rich Afro Digitals warm editorial gradient backdrop when building a typography-only product reel
      const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
      grad.addColorStop(0, '#181412');
      grad.addColorStop(0.55, '#341A0F');
      grad.addColorStop(1, '#101014');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    ctx.filter = 'none';

    // Top + bottom contrast scrims
    const topGrad = ctx.createLinearGradient(0, 0, 0, 260);
    topGrad.addColorStop(0, 'rgba(0,0,0,0.65)');
    topGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, canvas.width, 260);

    const botGrad = ctx.createLinearGradient(0, 820, 0, 1280);
    botGrad.addColorStop(0, 'rgba(0,0,0,0)');
    botGrad.addColorStop(1, 'rgba(0,0,0,0.82)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, 820, canvas.width, 460);

    // Optional top sticker badge
    if (badge.trim()) {
      ctx.save();
      ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
      const label = badge.trim();
      const tw = Math.min(540, ctx.measureText(label).width + 44);
      drawRoundedRectPath(ctx, 48, 86, tw, 52, 26);
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fill();
      ctx.fillStyle = '#161823';
      ctx.fillText(label, 70, 121);
      ctx.restore();
    }

    // Showcase / kinetic headline card
    if (headline.trim() && (style === 'product_showcase' || style === 'kinetic_launch' || style === 'split_story')) {
      ctx.save();
      const boxY = style === 'kinetic_launch' ? 520 : 940;
      drawRoundedRectPath(ctx, 48, boxY, canvas.width - 96, 150, 28);
      ctx.fillStyle = 'rgba(18,18,22,0.78)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#F5C27A';
      ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
      ctx.fillText(subline.trim() || 'AFRO DIGITALS STUDIO', 76, boxY + 50, canvas.width - 152);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
      ctx.fillText(headline.trim(), 76, boxY + 105, canvas.width - 152);
      ctx.restore();
    }

    // Optional timed / styled overlay caption
    if (overlayCaption.trim()) {
      ctx.save();
      ctx.font = 'bold 32px system-ui, -apple-system, sans-serif';
      const capText = overlayCaption.trim().slice(0, 64);
      const cw = Math.min(canvas.width - 96, ctx.measureText(capText).width + 52);
      const cx = (canvas.width - cw) / 2;
      drawRoundedRectPath(ctx, cx, 780, cw, 64, 18);
      ctx.fillStyle = 'rgba(254,44,85,0.92)';
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(capText, cx + 26, 822, cw - 52);
      ctx.restore();
    }

    // Progress indicator hairline
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(48, 1220, canvas.width - 96, 5);
    ctx.fillStyle = '#F1641E';
    ctx.fillRect(48, 1220, (canvas.width - 96) * progress, 5);

    ctx.restore();
  };

  return new Promise((resolve, reject) => {
    recorder.onstop = () => {
      const mime = recorder.mimeType || supportedType || 'video/webm';
      const blob = new Blob(chunks, { type: mime });
      if (blob.size === 0) {
        reject(new Error('Rendered video clip was empty. Try selecting a different photo or uploading a video file.'));
        return;
      }
      resolve({ blob, posterUrl: capturedPoster });
    };

    recorder.onerror = () => {
      reject(new Error('Could not finish compiling reel clip.'));
    };

    recorder.start(200);
    const startTs = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTs;
      renderFrameAt(elapsed);
      if (!capturedPoster && elapsed >= Math.min(350, totalDurationMs * 0.25)) {
        try {
          const posterCanvas = document.createElement('canvas');
          posterCanvas.width = 450;
          posterCanvas.height = 800;
          const pCtx = posterCanvas.getContext('2d');
          if (pCtx) {
            pCtx.drawImage(canvas, 0, 0, 450, 800);
            const url = posterCanvas.toDataURL('image/jpeg', 0.7);
            if (url.length <= 140000) capturedPoster = url;
          }
        } catch {
          // ignore poster snapshot errors
        }
      }
      onProgress?.(Math.min(100, Math.round((elapsed / totalDurationMs) * 100)));
      if (elapsed < totalDurationMs) {
        requestAnimationFrame(step);
      } else {
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
      }
    };

    requestAnimationFrame(step);
  });
}

export function generateReelDescriptionIdeas(params: {
  title: string;
  product?: Product;
  location?: string;
}): string[] {
  const { title, product, location } = params;
  const cleanTitle = title.trim();
  const ideas: string[] = [];

  if (product) {
    const formats = product.fileFormats.slice(0, 3).join(', ') || 'instant digital files';
    const highlight = product.highlights[0] || `${product.category} release`;
    ideas.push(
      `${cleanTitle || product.title} — Built with ${formats} (${highlight}). Grab instant access in our Afro Digitals shop! #afrodigitals #digitalproducts`
    );
    ideas.push(
      `Inside the craft: how I created ${product.title} for creators & designers. Tap the linked product card below to download! ✨ #designcraft`
    );
  } else {
    ideas.push(
      `${cleanTitle ? `${cleanTitle} — ` : ''}Behind the scenes in the studio building high-craft digital assets${location ? ` from ${location}` : ''}. #afrodigitals #creatorworkflow`
    );
    ideas.push(
      `Quick walkthrough of our latest release! Save this reel and explore our shop for downloadable files & templates. ⚡ #digitaldesign`
    );
  }

  ideas.push(
    `${cleanTitle ? `${cleanTitle}: ` : ''}Step-by-step workflow breakdown + creator tips you can use right away. Drop questions in the comments! 👇 #tech #craft`
  );

  return ideas.map((s) => s.slice(0, 260));
}
