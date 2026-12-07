import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Film,
  Heart,
  ImagePlus,
  Loader2,
  MapPin,
  MessageCircle,
  Play,
  Scissors,
  Share2,
  ShoppingBag,
  Sparkles,
  Trash2,
  Type,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import { CurrencyCode, Product } from '../types/marketplace';
import { formatCurrency } from '../utils/currency';
import {
  compileVerticalReel,
  deleteReelDraft,
  extractVideoFrameAtTime,
  listReelDrafts,
  ReelDraftRecord,
  ReelPhotoFilter,
  ReelTemplateStyle,
} from '../utils/reelStudio';
import { ArtworkPreview } from './ArtworkPreview';

export interface ReelTemplatePreset {
  id: string;
  title: string;
  category: 'for_you' | 'product_drops' | 'trending' | 'design_ai' | 'tutorials';
  clipsLabel: string;
  style: ReelTemplateStyle;
  filter: ReelPhotoFilter;
  defaultHeadline: string;
  defaultSubline: string;
  defaultBadge: string;
  accentFrom: string;
  accentTo: string;
}

export const REEL_TEMPLATES: ReelTemplatePreset[] = [
  {
    id: 'tpl-product-drop',
    title: '5-Shot Product Drop',
    category: 'product_drops',
    clipsLabel: '1–5 photos',
    style: 'product_showcase',
    filter: 'vivid',
    defaultHeadline: 'New Digital Release',
    defaultSubline: 'INSTANT DOWNLOAD · AFRO DIGITALS',
    defaultBadge: '✨ New Digital Drop',
    accentFrom: '#2C1810',
    accentTo: '#F1641E',
  },
  {
    id: 'tpl-aesthetic-frame',
    title: 'Aesthetic Editorial Frame',
    category: 'for_you',
    clipsLabel: '1–4 shots',
    style: 'split_story',
    filter: 'warm',
    defaultHeadline: 'Crafted in Detail',
    defaultSubline: 'CURATED CREATOR ASSET',
    defaultBadge: '🎨 Studio Process',
    accentFrom: '#1C1917',
    accentTo: '#D97706',
  },
  {
    id: 'tpl-kinetic-launch',
    title: 'Kinetic Launch Card',
    category: 'trending',
    clipsLabel: 'Fast cuts',
    style: 'kinetic_launch',
    filter: 'natural',
    defaultHeadline: 'Live in the Shop Now',
    defaultSubline: 'DIGITAL CREATOR PACK',
    defaultBadge: '⚡ Instant Download',
    accentFrom: '#0F172A',
    accentTo: '#FE2C55',
  },
  {
    id: 'tpl-ai-workflow',
    title: 'Design & AI Walkthrough',
    category: 'design_ai',
    clipsLabel: 'Clean pan',
    style: 'clean_pan',
    filter: 'noir',
    defaultHeadline: 'Inside the Workflow',
    defaultSubline: 'DESIGN · PROMPT · DELIVERABLE',
    defaultBadge: '🤖 AI & Design Notes',
    accentFrom: '#111827',
    accentTo: '#1F5E45',
  },
  {
    id: 'tpl-autocut-montage',
    title: 'AutoCut Lookbook Reel',
    category: 'tutorials',
    clipsLabel: 'Multi-slide',
    style: 'auto_cut',
    filter: 'vivid',
    defaultHeadline: 'Step-by-Step Build',
    defaultSubline: 'AFRO DIGITALS STUDIO',
    defaultBadge: '📐 Creator Tutorial',
    accentFrom: '#2E1065',
    accentTo: '#E02449',
  },
  {
    id: 'tpl-clean-showcase',
    title: 'Minimal Studio Spotlight',
    category: 'product_drops',
    clipsLabel: '1–3 shots',
    style: 'split_story',
    filter: 'natural',
    defaultHeadline: 'High-Craft Digital Kit',
    defaultSubline: 'COMMERCIAL LICENSE INCLUDED',
    defaultBadge: '✨ Studio Choice',
    accentFrom: '#18181B',
    accentTo: '#F59E0B',
  },
];

const BADGE_CHOICES = [
  '',
  '✨ New Digital Drop',
  '🎨 Studio Process',
  '⚡ Instant Download',
  '📐 Creator Tutorial',
];

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });
}

async function compressCoverImageFile(file: File): Promise<string> {
  const raw = await fileToDataUrl(file);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const targetW = 450;
      const targetH = 800;
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Image processing unavailable.'));
        return;
      }
      const scale = Math.max(targetW / img.width, targetH / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, (targetW - dw) / 2, (targetH - dh) / 2, dw, dh);
      let url = canvas.toDataURL('image/jpeg', 0.72);
      if (url.length > 135000) {
        url = canvas.toDataURL('image/jpeg', 0.54);
      }
      resolve(url);
    };
    img.onerror = () => reject(new Error('Invalid cover image file.'));
    img.src = raw;
  });
}

/* ============================================================================
 * 1. PHOTO EDITOR & AUTOCUT / TEMPLATE COMPILER TOOL
 * ========================================================================== */
interface AutoCutBuilderToolProps {
  mode: 'photo_editor' | 'autocut' | 'product_reel' | 'template';
  template?: ReelTemplatePreset | null;
  userProducts: Product[];
  currency: CurrencyCode;
  onCancel: () => void;
  onCompiled: (result: {
    blob: Blob;
    posterUrl: string;
    title: string;
    badge: string;
    overlayCaption: string;
    productId?: string;
  }) => void;
}

export const ReelVisualBuilderTool: React.FC<AutoCutBuilderToolProps> = ({
  mode,
  template,
  userProducts,
  currency,
  onCancel,
  onCompiled,
}) => {
  const initialProduct = userProducts[0];
  const [selectedProductId, setSelectedProductId] = useState<string>(
    mode === 'product_reel' && initialProduct ? initialProduct.id : ''
  );
  const [customImages, setCustomImages] = useState<string[]>([]);
  const [selectedProdImageIds, setSelectedProdImageIds] = useState<string[]>(() =>
    mode === 'product_reel' && initialProduct?.imageUrl ? [initialProduct.id] : []
  );

  const [headline, setHeadline] = useState<string>(() => {
    if (template) return template.defaultHeadline;
    if (mode === 'product_reel' && initialProduct) return initialProduct.title;
    if (mode === 'photo_editor') return 'Crafted Digital Art';
    return 'Studio Spotlight';
  });
  const [subline, setSubline] = useState<string>(() => {
    if (template) return template.defaultSubline;
    if (mode === 'product_reel' && initialProduct) {
      return `${formatCurrency(initialProduct.price, currency)} · INSTANT DOWNLOAD`;
    }
    return 'AFRO DIGITALS STUDIO';
  });
  const [filter, setFilter] = useState<ReelPhotoFilter>(template?.filter || 'natural');
  const [style, setStyle] = useState<ReelTemplateStyle>(
    template?.style ||
      (mode === 'photo_editor'
        ? 'clean_pan'
        : mode === 'product_reel'
        ? 'product_showcase'
        : 'auto_cut')
  );
  const [badge, setBadge] = useState<string>(template?.defaultBadge || '');
  const [overlayCaption, setOverlayCaption] = useState<string>('');
  const [rendering, setRendering] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const imageInputRef = useRef<HTMLInputElement>(null);

  const handleProductPick = (p: Product) => {
    setSelectedProductId(p.id);
    if (mode === 'product_reel') {
      setHeadline(p.title);
      setSubline(`${formatCurrency(p.price, currency)} · ${p.category.toUpperCase()}`);
      if (p.imageUrl) {
        setSelectedProdImageIds([p.id]);
      }
    } else if (p.imageUrl) {
      setSelectedProdImageIds((prev) =>
        prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id].slice(0, 5)
      );
    }
  };

  const handleImageFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    try {
      const urls = await Promise.all(files.slice(0, 6).map(fileToDataUrl));
      setCustomImages((prev) =>
        mode === 'photo_editor' ? urls.slice(0, 1) : [...prev, ...urls].slice(0, 6)
      );
      setErrorMsg('');
    } catch {
      setErrorMsg('Could not read one of the chosen images.');
    }
  };

  const productAssetSources: string[] = userProducts
    .filter((p): p is Product & { imageUrl: string } =>
      Boolean(selectedProdImageIds.includes(p.id) && p.imageUrl)
    )
    .map((p) => p.imageUrl);
  const combinedSources: string[] = [...customImages, ...productAssetSources];

  const handleCompile = async () => {
    setRendering(true);
    setProgress(0);
    setErrorMsg('');
    try {
      const result = await compileVerticalReel({
        imageSources: combinedSources,
        style,
        filter,
        headline,
        subline,
        badge,
        overlayCaption,
        secondsPerSlide: mode === 'photo_editor' ? 3.2 : 1.7,
        onProgress: setProgress,
      });
      onCompiled({
        blob: result.blob,
        posterUrl: result.posterUrl,
        title: headline.trim(),
        badge,
        overlayCaption: overlayCaption.trim(),
        productId: selectedProductId || undefined,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to generate reel video.');
    } finally {
      setRendering(false);
    }
  };

  const toolHeading =
    mode === 'photo_editor'
      ? 'Photo Editor Reel'
      : mode === 'product_reel'
      ? 'Product Spotlight Generator'
      : template
      ? template.title
      : 'AutoCut Multi-Clip Reel';

  return (
    <div className="fixed inset-0 z-[60] bg-[#0B0B0E] text-white flex flex-col">
      <header className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
        <button
          type="button"
          onClick={onCancel}
          disabled={rendering}
          className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
          aria-label="Back to Create"
        >
          <X className="w-5 h-5" />
        </button>
        <h2 className="text-sm font-bold tracking-tight truncate">{toolHeading}</h2>
        <button
          type="button"
          onClick={handleCompile}
          disabled={rendering}
          className="px-4 py-1.5 rounded-full bg-[#FE2C55] hover:bg-[#E02449] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          {rendering ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>{progress}%</span>
            </>
          ) : (
            <>
              <Check className="w-3.5 h-3.5" />
              <span>Next</span>
            </>
          )}
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-5 space-y-5 max-w-2xl mx-auto w-full">
        {/* Live Visual Stage Card */}
        <div className="mx-auto w-56 aspect-[9/16] rounded-3xl overflow-hidden bg-gradient-to-br from-[#231915] via-[#3A1E11] to-[#121216] border border-white/15 relative flex flex-col justify-between p-4 shadow-2xl">
          {combinedSources[0] && (
            <img
              src={combinedSources[0]}
              alt="Reel frame"
              className="absolute inset-0 w-full h-full object-cover"
              style={{
                filter:
                  filter === 'warm'
                    ? 'contrast(1.06) saturate(1.18) sepia(0.14)'
                    : filter === 'vivid'
                    ? 'contrast(1.12) saturate(1.32) brightness(1.03)'
                    : filter === 'noir'
                    ? 'grayscale(1) contrast(1.22)'
                    : 'none',
              }}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-transparent to-black/80" />

          <div className="relative z-10">
            {badge && (
              <span className="inline-block px-2.5 py-1 rounded-full bg-white/95 text-[#161823] text-[10px] font-bold shadow">
                {badge}
              </span>
            )}
          </div>

          <div className="relative z-10 space-y-2">
            {overlayCaption && (
              <div className="px-2.5 py-1.5 rounded-lg bg-[#FE2C55]/90 text-white text-[11px] font-bold text-center">
                {overlayCaption}
              </div>
            )}
            <div className="rounded-xl bg-black/75 border border-white/15 p-2.5">
              <p className="text-[9px] font-bold uppercase tracking-wider text-[#F5C27A] truncate">
                {subline || 'AFRO DIGITALS STUDIO'}
              </p>
              <p className="text-xs font-bold text-white truncate mt-0.5">
                {headline || 'Digital Creation'}
              </p>
            </div>
          </div>

          {rendering && (
            <div className="absolute inset-0 z-20 bg-black/75 backdrop-blur-sm flex flex-col items-center justify-center gap-2 p-4 text-center">
              <Loader2 className="w-7 h-7 animate-spin text-[#FE2C55]" />
              <p className="text-xs font-bold text-white">Rendering 9:16 Video...</p>
              <p className="text-[11px] text-white/75 tabular-nums">{progress}%</p>
            </div>
          )}
        </div>

        {/* Media Picker */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-white/75">
              Photos &amp; Product Artworks ({combinedSources.length} selected)
            </p>
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              className="px-3 py-1.5 rounded-full bg-white text-[#111111] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              <span>{mode === 'photo_editor' ? 'Pick Photo' : 'Add Photos'}</span>
            </button>
          </div>
          <input
            ref={imageInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            multiple={mode !== 'photo_editor'}
            onChange={handleImageFiles}
            className="hidden"
          />

          {customImages.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {customImages.map((src, i) => (
                <div
                  key={i}
                  className="relative w-16 h-20 rounded-xl overflow-hidden border border-white/25 shrink-0"
                >
                  <img src={src} alt="" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setCustomImages((prev) => prev.filter((_, idx) => idx !== i))}
                    className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/75 text-white flex items-center justify-center cursor-pointer"
                    aria-label="Remove photo"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {userProducts.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] text-white/65">
                {mode === 'product_reel'
                  ? 'Select a listing to promote:'
                  : 'Or pull artwork straight from your listings:'}
              </p>
              <div className="flex items-stretch gap-2 overflow-x-auto no-scrollbar pb-1">
                {userProducts.map((p) => {
                  const chosen =
                    mode === 'product_reel'
                      ? selectedProductId === p.id
                      : selectedProdImageIds.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleProductPick(p)}
                      className={`w-40 shrink-0 rounded-xl border p-2 text-left flex items-center gap-2 transition-colors cursor-pointer ${
                        chosen
                          ? 'border-[#F1641E] bg-[#F1641E]/20'
                          : 'border-white/15 bg-white/5 hover:border-white/35'
                      }`}
                    >
                      <div className="w-10 h-10 rounded-lg overflow-hidden bg-white shrink-0">
                        <ArtworkPreview
                          imageUrl={p.imageUrl}
                          artworkTheme={p.artworkTheme}
                          title={p.title}
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-white truncate">{p.title}</p>
                        <p className="text-[11px] font-bold text-[#F5C27A] tabular-nums">
                          {formatCurrency(p.price, currency)}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Look & Motion */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-white/75">Headline Text</label>
            <input
              type="text"
              maxLength={70}
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder="e.g. Afro-Futurism Brush Pack"
              className="w-full rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-sm text-white focus:outline-none focus:border-white"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-white/75">Subline / Price Tag</label>
            <input
              type="text"
              maxLength={60}
              value={subline}
              onChange={(e) => setSubline(e.target.value)}
              placeholder="e.g. INSTANT DOWNLOAD · PROCREATE"
              className="w-full rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-sm text-white focus:outline-none focus:border-white"
            />
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-[11px] font-semibold text-white/75">Filter Tone</p>
          <div className="flex items-center gap-2 flex-wrap">
            {(['natural', 'warm', 'vivid', 'noir'] as ReelPhotoFilter[]).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold capitalize cursor-pointer ${
                  filter === f
                    ? 'bg-white text-[#111111]'
                    : 'bg-white/10 text-white/80 hover:bg-white/20'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-[11px] font-semibold text-white/75">Motion Layout</p>
          <div className="flex items-center gap-2 flex-wrap">
            {(
              [
                ['product_showcase', 'Showcase'],
                ['auto_cut', 'AutoCut'],
                ['kinetic_launch', 'Kinetic'],
                ['clean_pan', 'Slow Pan'],
                ['split_story', 'Framed'],
              ] as const
            ).map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStyle(val)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                  style === val
                    ? 'bg-[#F1641E] text-white'
                    : 'bg-white/10 text-white/80 hover:bg-white/20'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-white/75">On-Screen Caption</label>
            <input
              type="text"
              maxLength={60}
              value={overlayCaption}
              onChange={(e) => setOverlayCaption(e.target.value)}
              placeholder="Optional timed text banner..."
              className="w-full rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-sm text-white focus:outline-none focus:border-white"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-white/75">Corner Sticker</label>
            <select
              value={badge}
              onChange={(e) => setBadge(e.target.value)}
              className="w-full rounded-xl bg-[#1A1A20] border border-white/15 px-3 py-2 text-sm text-white focus:outline-none focus:border-white"
            >
              {BADGE_CHOICES.map((b) => (
                <option key={b || 'clean'} value={b}>
                  {b || 'None (Clean)'}
                </option>
              ))}
            </select>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-500/20 border border-red-400/40 text-xs text-red-200">
            {errorMsg}
          </div>
        )}
      </div>

      <footer className="px-4 py-3.5 border-t border-white/10 bg-[#0B0B0E] flex items-center justify-between gap-3 shrink-0">
        <p className="text-[11px] text-white/60">
          Compiles a real 720x1280 MP4/WebM reel in your browser
        </p>
        <button
          type="button"
          onClick={handleCompile}
          disabled={rendering}
          className="px-6 py-2.5 rounded-full bg-gradient-to-r from-[#FE2C55] to-[#F1641E] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          {rendering ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Building ({progress}%)</span>
            </>
          ) : (
            <>
              <Wand2 className="w-4 h-4" />
              <span>Create Reel Clip</span>
            </>
          )}
        </button>
      </footer>
    </div>
  );
};

/* ============================================================================
 * 2. DRAFTS LIBRARY MODAL
 * ========================================================================== */
interface ReelDraftsViewProps {
  onClose: () => void;
  onSelectDraft: (draft: ReelDraftRecord) => void;
  onDraftsChanged: (count: number) => void;
}

export const ReelDraftsView: React.FC<ReelDraftsViewProps> = ({
  onClose,
  onSelectDraft,
  onDraftsChanged,
}) => {
  const [drafts, setDrafts] = useState<ReelDraftRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    listReelDrafts().then((list) => {
      if (!mounted) return;
      setDrafts(list);
      onDraftsChanged(list.length);
      setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const handleDelete = async (id: string) => {
    await deleteReelDraft(id);
    const next = drafts.filter((d) => d.id !== id);
    setDrafts(next);
    onDraftsChanged(next.length);
  };

  return (
    <div className="fixed inset-0 z-[60] bg-[#0B0B0E] text-white flex flex-col">
      <header className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between">
        <button
          type="button"
          onClick={onClose}
          className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
          aria-label="Close drafts"
        >
          <X className="w-5 h-5" />
        </button>
        <h2 className="text-sm font-bold">Saved Reel Drafts ({drafts.length})</h2>
        <span className="w-9" />
      </header>

      <div className="flex-1 overflow-y-auto p-4 max-w-2xl mx-auto w-full">
        {loading ? (
          <div className="py-16 flex flex-col items-center gap-2 text-white/70">
            <Loader2 className="w-6 h-6 animate-spin" />
            <p className="text-xs">Loading device drafts...</p>
          </div>
        ) : drafts.length === 0 ? (
          <div className="py-16 text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-white/10 flex items-center justify-center mx-auto text-white/70">
              <Film className="w-7 h-7" />
            </div>
            <p className="text-sm font-bold text-white">No reel drafts saved yet</p>
            <p className="text-xs text-white/65 max-w-xs mx-auto">
              When editing a post, tap Drafts in the bottom bar to save your video clip, cover, and details for later.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {drafts.map((d) => (
              <div
                key={d.id}
                className="rounded-2xl overflow-hidden bg-[#18181D] border border-white/10 flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => onSelectDraft(d)}
                  className="relative aspect-[9/16] bg-black text-left group cursor-pointer"
                >
                  {d.posterUrl ? (
                    <img
                      src={d.posterUrl}
                      alt={d.title || 'Draft'}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-white/40">
                      <Film className="w-8 h-8" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent flex flex-col justify-end p-2.5">
                    <p className="text-xs font-bold text-white truncate">
                      {d.title || d.caption || 'Untitled Reel'}
                    </p>
                    <p className="text-[10px] text-white/70 inline-flex items-center gap-1 mt-0.5">
                      <Clock className="w-3 h-3" />
                      <span>{new Date(d.updatedAt).toLocaleDateString()}</span>
                    </p>
                  </div>
                </button>
                <div className="p-2 flex items-center justify-between gap-2 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => onSelectDraft(d)}
                    className="flex-1 py-1.5 rounded-lg bg-white text-[#111111] text-[11px] font-bold cursor-pointer"
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(d.id)}
                    aria-label="Delete draft"
                    className="p-1.5 rounded-lg bg-white/10 hover:bg-red-500/30 text-white/80 hover:text-red-200 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
 * 3. CAPTIONS & FRAMING OVERLAY EDITORS (LIVE CLIP PREVIEW TOOLS)
 * ========================================================================== */
interface ClipOverlaySheetProps {
  tool: 'captions' | 'cutout';
  overlayCaption: string;
  badge: string;
  videoFit: 'cover' | 'contain';
  mutedPreview: boolean;
  onChangeOverlayCaption: (v: string) => void;
  onChangeBadge: (v: string) => void;
  onChangeVideoFit: (v: 'cover' | 'contain') => void;
  onChangeMutedPreview: (v: boolean) => void;
  onClose: () => void;
}

export const ClipOverlaySheet: React.FC<ClipOverlaySheetProps> = ({
  tool,
  overlayCaption,
  badge,
  videoFit,
  mutedPreview,
  onChangeOverlayCaption,
  onChangeBadge,
  onChangeVideoFit,
  onChangeMutedPreview,
  onClose,
}) => {
  return (
    <div className="fixed inset-x-0 bottom-0 z-[70] rounded-t-3xl bg-[#16161B] border-t border-white/15 text-white p-5 space-y-4 shadow-2xl">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold flex items-center gap-2">
          {tool === 'captions' ? (
            <>
              <Type className="w-4 h-4 text-[#FE2C55]" />
              <span>Captions &amp; Badges</span>
            </>
          ) : (
            <>
              <Scissors className="w-4 h-4 text-[#F1641E]" />
              <span>Cutout Framing &amp; Audio</span>
            </>
          )}
        </h3>
        <button
          type="button"
          onClick={onClose}
          className="px-3.5 py-1.5 rounded-full bg-white text-[#111111] text-xs font-bold cursor-pointer"
        >
          Done
        </button>
      </div>

      {tool === 'captions' ? (
        <div className="space-y-3">
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-white/75">
              On-Screen Caption Banner
            </label>
            <input
              type="text"
              maxLength={64}
              value={overlayCaption}
              onChange={(e) => onChangeOverlayCaption(e.target.value)}
              placeholder="e.g. Watch how I export 300 DPI mockups..."
              className="w-full rounded-xl bg-white/10 border border-white/20 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-white"
            />
          </div>
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold text-white/75">Studio Sticker Tag</p>
            <div className="flex items-center gap-1.5 flex-wrap">
              {BADGE_CHOICES.map((b) => (
                <button
                  key={b || 'none'}
                  type="button"
                  onClick={() => onChangeBadge(b)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                    badge === b
                      ? 'bg-[#FE2C55] text-white'
                      : 'bg-white/10 text-white/80 hover:bg-white/20'
                  }`}
                >
                  {b || 'Clean'}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onChangeVideoFit('cover')}
              className={`p-3 rounded-2xl border text-left cursor-pointer ${
                videoFit === 'cover'
                  ? 'border-[#F1641E] bg-[#F1641E]/20'
                  : 'border-white/15 bg-white/5'
              }`}
            >
              <p className="text-xs font-bold">Full 9:16 Fill</p>
              <p className="text-[11px] text-white/70 mt-0.5">Edge-to-edge portrait crop</p>
            </button>
            <button
              type="button"
              onClick={() => onChangeVideoFit('contain')}
              className={`p-3 rounded-2xl border text-left cursor-pointer ${
                videoFit === 'contain'
                  ? 'border-[#F1641E] bg-[#F1641E]/20'
                  : 'border-white/15 bg-white/5'
              }`}
            >
              <p className="text-xs font-bold">Cutout Backdrop</p>
              <p className="text-[11px] text-white/70 mt-0.5">Show full clip frame cleanly</p>
            </button>
          </div>
          <button
            type="button"
            onClick={() => onChangeMutedPreview(!mutedPreview)}
            className="w-full p-3 rounded-2xl border border-white/15 bg-white/5 flex items-center justify-between text-xs font-semibold cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              {mutedPreview ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              <span>{mutedPreview ? 'Preview muted' : 'Preview sound active'}</span>
            </span>
            <span className="text-[#F5C27A]">{mutedPreview ? 'Unmute' : 'Mute'}</span>
          </button>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 4. INTERACTIVE COVER FRAME SCRUBBER + CUSTOM COVER UPLOADER
 * ========================================================================== */
interface CoverScrubberModalProps {
  videoBlob: Blob;
  currentPosterUrl: string;
  onApplyCover: (posterUrl: string) => void;
  onClose: () => void;
}

export const CoverScrubberModal: React.FC<CoverScrubberModalProps> = ({
  videoBlob,
  currentPosterUrl,
  onApplyCover,
  onClose,
}) => {
  const [duration, setDuration] = useState(5);
  const [scrubTime, setScrubTime] = useState(0.2);
  const [previewPoster, setPreviewPoster] = useState(currentPosterUrl);
  const [extracting, setExtracting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const uploadCoverRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    extractVideoFrameAtTime(videoBlob, 0.2).then((res) => {
      if (cancelled) return;
      if (res.duration > 0) setDuration(Math.max(1, res.duration));
      if (!previewPoster && res.posterUrl) setPreviewPoster(res.posterUrl);
    });
    return () => {
      cancelled = true;
    };
  }, [videoBlob]);

  const handleScrubChange = async (nextSec: number) => {
    setScrubTime(nextSec);
    setExtracting(true);
    setErrorMsg('');
    const res = await extractVideoFrameAtTime(videoBlob, nextSec);
    setExtracting(false);
    if (res.duration > 0) setDuration(res.duration);
    if (res.posterUrl) {
      setPreviewPoster(res.posterUrl);
    }
  };

  const handleUploadCustomCover = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setExtracting(true);
    setErrorMsg('');
    try {
      const compressed = await compressCoverImageFile(file);
      setPreviewPoster(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to use this cover image.');
    } finally {
      setExtracting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/90 text-white flex flex-col">
      <header className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between">
        <button
          type="button"
          onClick={onClose}
          className="text-xs font-semibold text-white/80 hover:text-white cursor-pointer"
        >
          Cancel
        </button>
        <h3 className="text-sm font-bold">Select Cover</h3>
        <button
          type="button"
          onClick={() => {
            if (previewPoster) onApplyCover(previewPoster);
            onClose();
          }}
          className="text-xs font-bold text-[#FE2C55] hover:underline cursor-pointer"
        >
          Save
        </button>
      </header>

      <div className="flex-1 flex flex-col items-center justify-center p-6 gap-5 max-w-md mx-auto w-full">
        <div className="w-52 aspect-[9/16] rounded-2xl overflow-hidden bg-[#18181D] border border-white/15 relative shadow-2xl">
          {previewPoster ? (
            <img src={previewPoster} alt="Selected cover" className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-white/50 text-xs">
              Drag slider below to pick frame
            </div>
          )}
          {extracting && (
            <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin" />
            </div>
          )}
        </div>

        <div className="w-full space-y-2">
          <div className="flex items-center justify-between text-[11px] text-white/75">
            <span>Scrub Video Frame</span>
            <span className="tabular-nums">
              {scrubTime.toFixed(1)}s / {duration.toFixed(1)}s
            </span>
          </div>
          <input
            type="range"
            min={0.05}
            max={Math.max(0.5, duration - 0.05)}
            step={0.1}
            value={Math.min(scrubTime, Math.max(0.5, duration - 0.05))}
            onChange={(e) => void handleScrubChange(Number(e.target.value))}
            className="w-full accent-[#FE2C55]"
          />
        </div>

        <input
          ref={uploadCoverRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleUploadCustomCover}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => uploadCoverRef.current?.click()}
          className="px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>Upload Custom Cover Photo</span>
        </button>

        {errorMsg && <p className="text-xs text-red-300">{errorMsg}</p>}
      </div>
    </div>
  );
};

/* ============================================================================
 * 5. FULL-SCREEN BUYER PREVIEW MODAL (POST PAGE "Preview" CTA)
 * ========================================================================== */
interface ReelBuyerPreviewModalProps {
  videoUrl: string;
  title: string;
  caption: string;
  location: string;
  badge: string;
  overlayCaption: string;
  creatorName: string;
  creatorHandle: string;
  creatorAvatarUrl?: string;
  linkedProduct?: Product;
  currency: CurrencyCode;
  onClose: () => void;
}

export const ReelBuyerPreviewModal: React.FC<ReelBuyerPreviewModalProps> = ({
  videoUrl,
  title,
  caption,
  location,
  badge,
  overlayCaption,
  creatorName,
  creatorHandle,
  creatorAvatarUrl,
  linkedProduct,
  currency,
  onClose,
}) => {
  const [paused, setPaused] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  return (
    <div className="fixed inset-0 z-[75] bg-black text-white flex flex-col">
      <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between">
        <button
          type="button"
          onClick={onClose}
          className="px-3.5 py-1.5 rounded-full bg-black/55 backdrop-blur-md text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <X className="w-4 h-4" />
          <span>Exit Preview</span>
        </button>
        <span className="px-3 py-1 rounded-full bg-black/55 text-[11px] font-semibold text-white/85">
          Buyer View
        </span>
      </div>

      <div
        onClick={() => {
          const vid = videoRef.current;
          if (!vid) return;
          if (vid.paused) {
            void vid.play().catch(() => {});
            setPaused(false);
          } else {
            vid.pause();
            setPaused(true);
          }
        }}
        className="relative flex-1 flex items-center justify-center bg-black overflow-hidden cursor-pointer"
      >
        <video
          ref={videoRef}
          src={videoUrl}
          autoPlay
          loop
          playsInline
          className="w-full h-full max-w-[440px] object-cover"
        />

        {badge && (
          <span className="absolute top-16 left-5 px-3 py-1 rounded-full bg-white/90 text-[#161823] text-xs font-bold shadow">
            {badge}
          </span>
        )}

        {overlayCaption && (
          <div className="absolute top-1/2 -translate-y-1/2 px-4 py-2 rounded-xl bg-[#FE2C55]/90 text-white text-sm font-bold shadow-lg max-w-xs text-center">
            {overlayCaption}
          </div>
        )}

        {paused && (
          <span className="absolute w-16 h-16 rounded-full bg-black/60 flex items-center justify-center">
            <Play className="w-7 h-7 fill-white ml-0.5" />
          </span>
        )}

        <div className="absolute inset-x-0 bottom-0 max-w-[440px] mx-auto p-4 pt-20 bg-gradient-to-t from-black/85 via-black/40 to-transparent flex items-end justify-between gap-3 pointer-events-none">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-white truncate">{creatorName}</span>
              <span className="text-[11px] text-white/75 truncate">
                @{creatorHandle.replace(/^@+/, '')}
              </span>
            </div>
            {location && (
              <p className="text-[11px] text-white/80 inline-flex items-center gap-1">
                <MapPin className="w-3 h-3 text-[#F5C27A]" />
                <span>{location}</span>
              </p>
            )}
            {title && <p className="text-sm font-bold text-white leading-snug">{title}</p>}
            <p className="text-xs text-white/90 line-clamp-2">
              {caption || 'Your reel description appears here.'}
            </p>
            {linkedProduct && (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-black/60 border border-white/15 text-xs">
                <ShoppingBag className="w-3.5 h-3.5 text-[#F1641E]" />
                <span className="font-semibold truncate max-w-[160px]">
                  {linkedProduct.title}
                </span>
                <span className="font-bold text-[#FDE047]">
                  {formatCurrency(linkedProduct.price, currency)}
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-col items-center gap-3.5 shrink-0 pb-1">
            <div className="w-10 h-10 rounded-full overflow-hidden border-2 border-white bg-[#222222] flex items-center justify-center text-xs font-bold">
              {creatorAvatarUrl ? (
                <img src={creatorAvatarUrl} alt="" className="w-full h-full object-cover" />
              ) : (
                creatorName.charAt(0).toUpperCase()
              )}
            </div>
            <Heart className="w-6 h-6 fill-white text-white" />
            <MessageCircle className="w-6 h-6 fill-white text-white" />
            <Share2 className="w-6 h-6 text-white" />
          </div>
        </div>
      </div>
    </div>
  );
};
