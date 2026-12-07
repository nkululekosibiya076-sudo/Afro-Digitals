import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  AtSign,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Film,
  FlipHorizontal,
  Globe,
  Hash,
  ImagePlus,
  Lightbulb,
  Loader2,
  Lock,
  MapPin,
  Maximize2,
  MessageSquareOff,
  Minimize2,
  Plus,
  PlusSquare,
  RotateCcw,
  Scissors,
  Search,
  Settings2,
  Share2,
  Sparkles,
  Square,
  Type,
  Upload,
  Users,
  Video,
  Wand2,
  X,
} from 'lucide-react';
import { CurrencyCode, Product, Shop } from '../types/marketplace';
import { formatCurrency } from '../utils/currency';
import { uploadReelVideo } from '../utils/mediaUpload';
import {
  deleteReelDraft,
  extractVideoFrameAtTime,
  generateReelDescriptionIdeas,
  listReelDrafts,
  ReelDraftRecord,
  ReelVisibility,
  saveReelDraft,
} from '../utils/reelStudio';
import { ArtworkPreview } from './ArtworkPreview';
import {
  ClipOverlaySheet,
  CoverScrubberModal,
  REEL_TEMPLATES,
  ReelBuyerPreviewModal,
  ReelDraftsView,
  ReelTemplatePreset,
  ReelVisualBuilderTool,
} from './ReelStudioTools';

export interface ReelCreatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  userProducts: Product[];
  shops?: Shop[];
  currency?: CurrencyCode;
  userLocation?: string;
  creatorName?: string;
  creatorHandle?: string;
  creatorAvatarUrl?: string;
  onPublishReel: (data: {
    videoUrl: string;
    posterUrl: string;
    title?: string;
    caption: string;
    location?: string;
    visibility?: ReelVisibility;
    allowComments?: boolean;
    productId?: string;
  }) => Promise<void>;
}

type StudioStage = 'create' | 'camera' | 'preview' | 'post';
type TemplateCategory = 'for_you' | 'product_drops' | 'trending' | 'design_ai' | 'tutorials';

const QUICK_CITY_CHIPS = [
  'Johannesburg',
  'Cape Town',
  'Lagos',
  'Nairobi',
  'Accra',
  'London',
];

export const ReelCreatorModal: React.FC<ReelCreatorModalProps> = ({
  isOpen,
  onClose,
  userProducts,
  shops = [],
  currency = 'USD',
  userLocation = '',
  creatorName = 'Afro Digitals Creator',
  creatorHandle = 'creator',
  creatorAvatarUrl = '',
  onPublishReel,
}) => {
  // Stage & Studio Tool states
  const [stage, setStage] = useState<StudioStage>('create');
  const [activeToolModal, setActiveToolModal] = useState<
    null | { kind: 'photo_editor' | 'autocut' | 'product_reel' | 'template'; template?: ReelTemplatePreset }
  >(null);
  const [draftsOpen, setDraftsOpen] = useState(false);
  const [draftCount, setDraftCount] = useState(0);
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);

  // Create Hub Template states
  const [templateTab, setTemplateTab] = useState<TemplateCategory>('for_you');
  const [templateSearchOpen, setTemplateSearchOpen] = useState(false);
  const [templateSearchQuery, setTemplateSearchQuery] = useState('');

  // Camera & Recording states
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('environment');
  const [durationLimit, setDurationLimit] = useState<15 | 30 | 60>(60);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [recording, setRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  // Active Video Clip + Preview Editing states
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);
  const [previewObjectUrl, setPreviewObjectUrl] = useState('');
  const [coverPosterUrl, setCoverPosterUrl] = useState('');
  const [badge, setBadge] = useState('');
  const [overlayCaption, setOverlayCaption] = useState('');
  const [videoFit, setVideoFit] = useState<'cover' | 'contain'>('cover');
  const [mutedPreview, setMutedPreview] = useState(false);
  const [overlayEditorTool, setOverlayEditorTool] = useState<'captions' | 'cutout' | null>(null);

  // Post Page Details state
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [ideasOpen, setIdeasOpen] = useState(false);
  const [mentionPickerOpen, setMentionPickerOpen] = useState(false);
  const [location, setLocation] = useState('');
  const [locationEditorOpen, setLocationEditorOpen] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [productPickerOpen, setProductPickerOpen] = useState(false);
  const [visibility, setVisibility] = useState<ReelVisibility>('everyone');
  const [visibilityPickerOpen, setVisibilityPickerOpen] = useState(false);
  const [allowComments, setAllowComments] = useState(true);
  const [moreOptionsOpen, setMoreOptionsOpen] = useState(false);
  const [coverScrubberOpen, setCoverScrubberOpen] = useState(false);
  const [buyerPreviewOpen, setBuyerPreviewOpen] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [draftStatusMsg, setDraftStatusMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const liveVideoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const captionTextareaRef = useRef<HTMLTextAreaElement>(null);

  const stopCameraTracks = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore stop race
      }
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
    setRecording(false);
  };

  // Load saved IndexedDB draft count on open, and clean reset on close
  useEffect(() => {
    if (!isOpen) {
      stopCameraTracks();
      if (previewObjectUrl) {
        URL.revokeObjectURL(previewObjectUrl);
        setPreviewObjectUrl('');
      }
      setStage('create');
      setActiveToolModal(null);
      setDraftsOpen(false);
      setActiveDraftId(null);
      setCapturedBlob(null);
      setCoverPosterUrl('');
      setTitle('');
      setCaption('');
      setBadge('');
      setOverlayCaption('');
      setLocation('');
      setSelectedProductId('');
      setVisibility('everyone');
      setAllowComments(true);
      setErrorMsg('');
      setDraftStatusMsg('');
      setElapsedSec(0);
      setCoverScrubberOpen(false);
      setBuyerPreviewOpen(false);
      setMoreOptionsOpen(false);
      setProductPickerOpen(false);
      setVisibilityPickerOpen(false);
      setOverlayEditorTool(null);
      return;
    }

    listReelDrafts().then((list) => setDraftCount(list.length));
  }, [isOpen]);

  // Camera stream lifecycle
  useEffect(() => {
    if (!isOpen || stage !== 'camera') {
      stopCameraTracks();
      return;
    }

    let cancelled = false;
    setCameraError('');
    setCameraReady(false);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Live camera recording is unavailable in this browser. Tap Upload to pick a clip.');
      return;
    }

    navigator.mediaDevices
      .getUserMedia({
        video: {
          facingMode,
          width: { ideal: 1080 },
          height: { ideal: 1920 },
        },
        audio: true,
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (liveVideoRef.current) {
          liveVideoRef.current.srcObject = stream;
          void liveVideoRef.current.play().catch(() => {});
        }
        setCameraReady(true);
      })
      .catch((err) => {
        if (cancelled) return;
        const msg =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Camera/microphone permission was denied. Allow access or tap Upload below.'
            : 'Could not open camera on this device. Tap Upload below to select a video.';
        setCameraError(msg);
      });

    return () => {
      cancelled = true;
      stopCameraTracks();
    };
  }, [isOpen, stage, facingMode]);

  useEffect(() => {
    return () => {
      if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
    };
  }, [previewObjectUrl]);

  const filteredTemplates = useMemo(() => {
    const q = templateSearchQuery.trim().toLowerCase();
    return REEL_TEMPLATES.filter((t) => {
      if (templateTab !== 'for_you' && t.category !== templateTab) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.defaultHeadline.toLowerCase().includes(q) ||
        t.clipsLabel.toLowerCase().includes(q)
      );
    });
  }, [templateTab, templateSearchQuery]);

  const linkedProduct = useMemo(
    () => userProducts.find((p) => p.id === selectedProductId),
    [userProducts, selectedProductId]
  );

  const citySuggestions = useMemo(() => {
    const list = [...QUICK_CITY_CHIPS];
    const cleanUserLoc = userLocation.trim();
    if (cleanUserLoc && !list.some((c) => c.toLowerCase() === cleanUserLoc.toLowerCase())) {
      list.unshift(cleanUserLoc);
    }
    return list.slice(0, 6);
  }, [userLocation]);

  const descriptionIdeas = useMemo(
    () =>
      generateReelDescriptionIdeas({
        title,
        product: linkedProduct,
        location,
      }),
    [title, linkedProduct, location]
  );

  if (!isOpen) return null;

  const setActiveClip = async (blob: Blob, explicitPoster?: string, targetStage: StudioStage = 'preview') => {
    if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
    const nextUrl = URL.createObjectURL(blob);
    setCapturedBlob(blob);
    setPreviewObjectUrl(nextUrl);
    setErrorMsg('');
    setStage(targetStage);
    if (explicitPoster) {
      setCoverPosterUrl(explicitPoster);
    } else {
      const frame = await extractVideoFrameAtTime(blob, 0.25);
      if (frame.posterUrl) setCoverPosterUrl(frame.posterUrl);
    }
  };

  const startRecording = () => {
    if (!streamRef.current || typeof MediaRecorder === 'undefined') {
      setCameraError('Video recording is not supported here. Choose Upload instead.');
      return;
    }
    setErrorMsg('');
    chunksRef.current = [];
    setElapsedSec(0);

    const preferred = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
      'video/mp4',
    ];
    const mimeType = preferred.find((t) => MediaRecorder.isTypeSupported(t)) || '';
    const recorder = mimeType
      ? new MediaRecorder(streamRef.current, { mimeType })
      : new MediaRecorder(streamRef.current);

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
    };

    recorder.onstop = () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setRecording(false);
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType || mimeType || 'video/webm' });
      if (blob.size > 0) {
        void setActiveClip(blob, undefined, 'preview');
      }
    };

    recorderRef.current = recorder;
    recorder.start(250);
    setRecording(true);

    const limit = durationLimit;
    timerRef.current = window.setInterval(() => {
      setElapsedSec((prev) => {
        if (prev + 1 >= limit) {
          stopRecording();
          return limit;
        }
        return prev + 1;
      });
    }, 1000);
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  const handleVideoFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void setActiveClip(file, undefined, stage === 'post' ? 'post' : 'preview');
  };

  const handleSaveToDrafts = async () => {
    if (!capturedBlob) {
      setErrorMsg('Record or generate a clip before saving a draft.');
      return;
    }
    const id = activeDraftId || `draft-${Date.now()}`;
    try {
      let poster = coverPosterUrl;
      if (!poster) {
        const res = await extractVideoFrameAtTime(capturedBlob, 0.25);
        poster = res.posterUrl;
      }
      await saveReelDraft({
        id,
        title: title.trim(),
        caption: caption.trim(),
        location: location.trim(),
        productId: selectedProductId,
        visibility,
        allowComments,
        badge,
        overlayCaption: overlayCaption.trim(),
        posterUrl: poster,
        videoBlob: capturedBlob,
        updatedAt: Date.now(),
      });
      setActiveDraftId(id);
      const list = await listReelDrafts();
      setDraftCount(list.length);
      setDraftStatusMsg('Saved to Drafts');
      window.setTimeout(() => setDraftStatusMsg(''), 2200);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save draft.');
    }
  };

  const handleOpenDraft = (draft: ReelDraftRecord) => {
    setDraftsOpen(false);
    setActiveDraftId(draft.id);
    setTitle(draft.title || '');
    setCaption(draft.caption || '');
    setLocation(draft.location || '');
    setSelectedProductId(draft.productId || '');
    setVisibility(draft.visibility || 'everyone');
    setAllowComments(draft.allowComments !== false);
    setBadge(draft.badge || '');
    setOverlayCaption(draft.overlayCaption || '');
    void setActiveClip(draft.videoBlob, draft.posterUrl, 'post');
  };

  const handleDownloadCopy = () => {
    if (!previewObjectUrl) return;
    const a = document.createElement('a');
    a.href = previewObjectUrl;
    a.download = `afro-reel-${Date.now()}.webm`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handlePolishDescription = () => {
    const trimmed = caption.trim();
    if (!trimmed) {
      setCaption(descriptionIdeas[0] || '');
      return;
    }
    let polished = trimmed.replace(/\s+/g, ' ');
    if (!polished.endsWith('.') && !polished.endsWith('!') && !polished.endsWith('?')) {
      polished += '.';
    }
    if (!polished.toLowerCase().includes('#afrodigitals')) {
      polished += ' #afrodigitals';
    }
    setCaption(polished.slice(0, 280));
  };

  const handlePublish = async () => {
    if (!capturedBlob) {
      setErrorMsg('Record, generate, or upload a video clip first.');
      return;
    }
    const cleanTitle = title.trim().slice(0, 100);
    const rawCaption = caption.trim() || overlayCaption.trim() || cleanTitle || 'Digital craft showcase';
    const finalCaption =
      badge && !rawCaption.startsWith(badge)
        ? `${badge} · ${rawCaption}`.slice(0, 295)
        : rawCaption.slice(0, 295);

    setSubmitting(true);
    setErrorMsg('');
    try {
      const uploaded = await uploadReelVideo(capturedBlob);
      const chosenPoster =
        coverPosterUrl && coverPosterUrl.length <= 145000
          ? coverPosterUrl
          : uploaded.posterUrl;
      await onPublishReel({
        videoUrl: uploaded.url,
        posterUrl: chosenPoster,
        title: cleanTitle || undefined,
        caption: finalCaption,
        location: location.trim().slice(0, 80) || undefined,
        visibility,
        allowComments,
        productId: selectedProductId || undefined,
      });
      if (activeDraftId) {
        await deleteReelDraft(activeDraftId).catch(() => {});
      }
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to post reel.');
    } finally {
      setSubmitting(false);
    }
  };

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  const progressPct = Math.min(100, Math.round((elapsedSec / durationLimit) * 100));

  const visibilityLabel =
    visibility === 'everyone'
      ? 'Everyone can view this post'
      : visibility === 'followers'
      ? 'Followers only can view'
      : 'Only you (Private)';

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Afro Reels Creator Studio"
    >
      {/* Hidden shared video picker across Create / Camera / Preview / Post */}
      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,video/x-m4v,video/x-matroska,video/3gpp,video/*"
        onChange={handleVideoFilePick}
        className="hidden"
      />

      {/* =====================================================================
          STAGE 1: FULL-SCREEN CREATE HUB (Matching attached CREATE screenshot)
         ===================================================================== */}
      {stage === 'create' && (
        <div className="flex-1 flex flex-col bg-[#08080A] text-white overflow-hidden">
          {/* Top Header */}
          <header className="px-4 pt-3.5 pb-2.5 flex items-center justify-between shrink-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Create Hub"
              className="w-9 h-9 rounded-full hover:bg-white/10 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-6 h-6" />
            </button>
            <h1 className="text-[17px] font-extrabold tracking-wide uppercase">CREATE</h1>
            <span className="w-9" />
          </header>

          <div className="flex-1 overflow-y-auto px-4 pb-6 space-y-5 max-w-2xl mx-auto w-full">
            {/* 5 Working Studio Tool Icons */}
            <div className="grid grid-cols-5 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setActiveToolModal({ kind: 'photo_editor' })}
                className="flex flex-col items-center gap-1.5 group cursor-pointer"
              >
                <span className="w-11 h-11 rounded-2xl bg-white/10 group-hover:bg-white/20 flex items-center justify-center text-white transition-colors">
                  <ImagePlus className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-medium text-white/90 text-center leading-tight">
                  Photo editor
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveToolModal({ kind: 'autocut' })}
                className="flex flex-col items-center gap-1.5 group cursor-pointer"
              >
                <span className="w-11 h-11 rounded-2xl bg-white/10 group-hover:bg-white/20 flex items-center justify-center text-white transition-colors">
                  <Film className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-medium text-white/90 text-center leading-tight">
                  AutoCut
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (capturedBlob) {
                    setStage('preview');
                    setOverlayEditorTool('captions');
                  } else {
                    setActiveToolModal({ kind: 'autocut' });
                  }
                }}
                className="flex flex-col items-center gap-1.5 group cursor-pointer"
              >
                <span className="w-11 h-11 rounded-2xl bg-white/10 group-hover:bg-white/20 flex items-center justify-center text-white transition-colors">
                  <Type className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-medium text-white/90 text-center leading-tight">
                  Captions
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveToolModal({ kind: 'product_reel' })}
                className="flex flex-col items-center gap-1.5 group cursor-pointer"
              >
                <span className="w-11 h-11 rounded-2xl bg-white/10 group-hover:bg-white/20 flex items-center justify-center text-[#F5C27A] transition-colors">
                  <Sparkles className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-medium text-white/90 text-center leading-tight">
                  Product Reel
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (capturedBlob) {
                    setStage('preview');
                    setOverlayEditorTool('cutout');
                  } else {
                    fileInputRef.current?.click();
                  }
                }}
                className="flex flex-col items-center gap-1.5 group cursor-pointer"
              >
                <span className="w-11 h-11 rounded-2xl bg-white/10 group-hover:bg-white/20 flex items-center justify-center text-white transition-colors">
                  <Scissors className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-medium text-white/90 text-center leading-tight">
                  Cutout
                </span>
              </button>
            </div>

            {/* + New video & Drafts Split Row */}
            <div className="grid grid-cols-[1fr_104px] gap-2.5">
              <button
                type="button"
                onClick={() => setStage('camera')}
                className="h-24 rounded-2xl bg-gradient-to-r from-[#FFF3EA] via-[#F2FBF7] to-[#E6F9F5] hover:opacity-95 text-[#111111] flex flex-col items-center justify-center gap-1.5 shadow-lg transition-transform active:scale-[0.99] cursor-pointer"
              >
                <span className="w-7 h-7 rounded-full bg-[#111111] text-white flex items-center justify-center">
                  <Plus className="w-4 h-4 stroke-[2.8]" />
                </span>
                <span className="text-[15px] font-bold tracking-tight">New video</span>
              </button>

              <button
                type="button"
                onClick={() => setDraftsOpen(true)}
                className="relative h-24 rounded-2xl bg-[#27272A] hover:bg-[#323236] text-white flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Archive className="w-5 h-5" />
                <span className="text-sm font-semibold">Drafts</span>
                {draftCount > 0 && (
                  <span className="absolute top-2 right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FE2C55] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {draftCount}
                  </span>
                )}
              </button>
            </div>

            {/* Templates Section Header + Inline Search */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-white">Templates</h2>
                <button
                  type="button"
                  onClick={() => {
                    setTemplateSearchOpen((v) => !v);
                    if (templateSearchOpen) setTemplateSearchQuery('');
                  }}
                  aria-label="Search templates"
                  className="w-9 h-9 rounded-full bg-[#222226] hover:bg-[#2F2F35] text-white flex items-center justify-center cursor-pointer"
                >
                  {templateSearchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
                </button>
              </div>

              {templateSearchOpen && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#18181D] border border-white/15">
                  <Search className="w-4 h-4 text-white/50 shrink-0" />
                  <input
                    type="text"
                    autoFocus
                    value={templateSearchQuery}
                    onChange={(e) => setTemplateSearchQuery(e.target.value)}
                    placeholder="Search reel templates..."
                    className="flex-1 bg-transparent text-xs text-white placeholder:text-white/50 focus:outline-none"
                  />
                </div>
              )}

              {/* Category Filter Tabs */}
              <div className="flex items-center gap-5 overflow-x-auto no-scrollbar border-b border-white/10">
                {(
                  [
                    ['for_you', 'For You'],
                    ['product_drops', 'Product Drops'],
                    ['trending', 'Trending'],
                    ['design_ai', 'Design & AI'],
                    ['tutorials', 'Tutorials'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setTemplateTab(key)}
                    className={`relative pb-2.5 text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      templateTab === key ? 'text-white' : 'text-white/55 hover:text-white/85'
                    }`}
                  >
                    {label}
                    {templateTab === key && (
                      <span className="absolute bottom-0 left-0 right-0 h-[2.5px] rounded-full bg-white" />
                    )}
                  </button>
                ))}
              </div>

              {/* 2-Column Vertical 9:16 Template Cards */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                {filteredTemplates.map((tpl, idx) => {
                  const sampleProduct = userProducts[idx % Math.max(1, userProducts.length)];
                  return (
                    <div key={tpl.id} className="space-y-1.5">
                      <button
                        type="button"
                        onClick={() => setActiveToolModal({ kind: 'template', template: tpl })}
                        className="w-full aspect-[9/16] rounded-2xl overflow-hidden relative text-left group border border-white/10 shadow-lg cursor-pointer"
                        style={{
                          background: `linear-gradient(155deg, ${tpl.accentFrom} 0%, #141418 55%, ${tpl.accentTo} 135%)`,
                        }}
                      >
                        {sampleProduct?.imageUrl && (
                          <img
                            src={sampleProduct.imageUrl}
                            alt=""
                            className="absolute inset-0 w-full h-full object-cover opacity-35 group-hover:scale-105 transition-transform duration-500"
                          />
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/35 p-3 flex flex-col justify-between">
                          <span className="self-start px-2 py-0.5 rounded-full bg-white/90 text-[#111111] text-[10px] font-bold">
                            {tpl.defaultBadge}
                          </span>
                          <div className="space-y-1">
                            <p className="text-[9px] font-bold uppercase tracking-wider text-[#F5C27A]">
                              {tpl.defaultSubline}
                            </p>
                            <p className="text-sm font-bold text-white leading-snug">
                              {tpl.defaultHeadline}
                            </p>
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-white/80 pt-1">
                              <Wand2 className="w-3 h-3 text-[#FE2C55]" />
                              <span>Use Template</span>
                            </span>
                          </div>
                        </div>
                      </button>
                      <div>
                        <p className="text-xs font-bold text-white truncate">{tpl.title}</p>
                        <p className="text-[11px] text-white/55">{tpl.clipsLabel}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bottom Mode Switcher: CAMERA | CREATE | UPLOAD */}
          <nav
            aria-label="Creator mode switcher"
            className="h-14 border-t border-white/10 bg-[#08080A] px-6 flex items-center justify-center gap-9 shrink-0"
          >
            <button
              type="button"
              onClick={() => setStage('camera')}
              className="text-xs font-bold tracking-wider uppercase text-white/55 hover:text-white cursor-pointer"
            >
              CAMERA
            </button>
            <span className="relative py-1 text-xs font-extrabold tracking-wider uppercase text-white">
              CREATE
              <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-5 h-0.5 rounded-full bg-white" />
            </span>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="text-xs font-bold tracking-wider uppercase text-white/55 hover:text-white cursor-pointer"
            >
              UPLOAD
            </button>
          </nav>
        </div>
      )}

      {/* =====================================================================
          STAGE 2A: FULL-SCREEN CAMERA STUDIO
         ===================================================================== */}
      {stage === 'camera' && (
        <div className="flex-1 flex flex-col bg-black text-white relative overflow-hidden">
          {recording && (
            <div className="absolute top-0 inset-x-0 z-30 h-1.5 bg-white/20">
              <div
                className="h-full bg-[#FE2C55] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          )}

          {/* Top Bar */}
          <div className="relative z-20 px-4 pt-4 pb-3 flex items-center justify-between bg-gradient-to-b from-black/75 to-transparent">
            <button
              type="button"
              onClick={() => {
                stopCameraTracks();
                setStage('create');
              }}
              aria-label="Close camera"
              className="w-9 h-9 rounded-full bg-black/40 hover:bg-black/60 flex items-center justify-center text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <span className="px-3 py-1 rounded-full bg-black/45 backdrop-blur-md text-xs font-bold">
              {recording ? `${formatTimer(elapsedSec)} / ${formatTimer(durationLimit)}` : 'Afro Reels Camera'}
            </span>

            {cameraReady && !recording ? (
              <button
                type="button"
                onClick={() => setFacingMode((m) => (m === 'user' ? 'environment' : 'user'))}
                aria-label="Flip camera"
                className="w-9 h-9 rounded-full bg-black/40 hover:bg-black/60 flex items-center justify-center text-white cursor-pointer"
              >
                <FlipHorizontal className="w-4 h-4" />
              </button>
            ) : (
              <span className="w-9" />
            )}
          </div>

          {/* Camera Feed Stage */}
          <div className="absolute inset-0 flex items-center justify-center bg-black">
            {cameraError ? (
              <div className="p-6 text-center space-y-3 max-w-xs z-10">
                <Video className="w-10 h-10 text-white/60 mx-auto" />
                <p className="text-xs text-white/80 leading-relaxed">{cameraError}</p>
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setStage('create')}
                    className="px-4 py-2 rounded-full bg-white/15 text-white text-xs font-semibold cursor-pointer"
                  >
                    Use Templates
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-4 py-2 rounded-full bg-[#FE2C55] text-white text-xs font-semibold cursor-pointer"
                  >
                    Upload Video
                  </button>
                </div>
              </div>
            ) : (
              <video
                ref={liveVideoRef}
                autoPlay
                muted
                playsInline
                className={`w-full h-full object-cover ${
                  facingMode === 'user' ? '-scale-x-100' : ''
                }`}
              />
            )}
          </div>

          {/* Bottom Shutter + Mode Bar */}
          <div className="mt-auto relative z-20 flex flex-col">
            <div className="px-4 pb-4 pt-10 bg-gradient-to-t from-black/85 to-transparent flex flex-col items-center gap-4">
              {!recording && (
                <div className="flex items-center gap-3 text-xs font-bold">
                  {([15, 30, 60] as const).map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setDurationLimit(sec)}
                      className={`px-2.5 py-0.5 rounded-full transition-colors cursor-pointer ${
                        durationLimit === sec
                          ? 'bg-white text-[#111111]'
                          : 'text-white/70 hover:text-white'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              )}

              <div className="w-full max-w-xs flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setActiveToolModal({ kind: 'product_reel' })}
                  className="flex flex-col items-center gap-1 text-[10px] font-semibold text-white/85 hover:text-white cursor-pointer"
                >
                  <span className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center">
                    <Sparkles className="w-4 h-4 text-[#F5C27A]" />
                  </span>
                  <span>Product</span>
                </button>

                <button
                  type="button"
                  disabled={!cameraReady}
                  onClick={recording ? stopRecording : startRecording}
                  aria-label={recording ? 'Stop recording' : 'Start recording'}
                  className={`w-[72px] h-[72px] rounded-full border-4 border-white flex items-center justify-center transition-transform cursor-pointer disabled:opacity-40 ${
                    recording ? 'scale-95 bg-black/30' : 'hover:scale-105'
                  }`}
                >
                  {recording ? (
                    <Square className="w-6 h-6 text-[#FE2C55] fill-[#FE2C55]" />
                  ) : (
                    <span className="w-[56px] h-[56px] rounded-full bg-[#FE2C55]" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex flex-col items-center gap-1 text-[10px] font-semibold text-white/85 hover:text-white cursor-pointer"
                >
                  <span className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center">
                    <Upload className="w-4 h-4" />
                  </span>
                  <span>Upload</span>
                </button>
              </div>
            </div>

            <nav className="h-14 border-t border-white/10 bg-black/90 px-6 flex items-center justify-center gap-9">
              <span className="relative py-1 text-xs font-extrabold tracking-wider uppercase text-white">
                CAMERA
                <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-5 h-0.5 rounded-full bg-white" />
              </span>
              <button
                type="button"
                onClick={() => setStage('create')}
                className="text-xs font-bold tracking-wider uppercase text-white/55 hover:text-white cursor-pointer"
              >
                CREATE
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-xs font-bold tracking-wider uppercase text-white/55 hover:text-white cursor-pointer"
              >
                UPLOAD
              </button>
            </nav>
          </div>
        </div>
      )}

      {/* =====================================================================
          STAGE 2B: FULL-SCREEN CLIP PREVIEW & OVERLAY EDITOR
         ===================================================================== */}
      {stage === 'preview' && previewObjectUrl && (
        <div className="flex-1 flex flex-col bg-black text-white relative overflow-hidden">
          <div className="relative z-20 px-4 pt-3.5 pb-2 flex items-center justify-between bg-gradient-to-b from-black/75 to-transparent">
            <button
              type="button"
              onClick={() => setStage('create')}
              aria-label="Back to Create"
              className="w-9 h-9 rounded-full bg-black/45 hover:bg-black/65 flex items-center justify-center text-white cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setOverlayEditorTool('captions')}
                className="px-3 py-1.5 rounded-full bg-black/55 hover:bg-black/75 border border-white/15 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Type className="w-3.5 h-3.5 text-[#FE2C55]" />
                <span>Captions</span>
              </button>
              <button
                type="button"
                onClick={() => setOverlayEditorTool('cutout')}
                className="px-3 py-1.5 rounded-full bg-black/55 hover:bg-black/75 border border-white/15 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Scissors className="w-3.5 h-3.5 text-[#F5C27A]" />
                <span>Framing</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setStage('camera')}
              aria-label="Retake clip"
              className="w-9 h-9 rounded-full bg-black/45 hover:bg-black/65 flex items-center justify-center text-white cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 flex items-center justify-center relative overflow-hidden">
            <video
              key={previewObjectUrl}
              src={previewObjectUrl}
              autoPlay
              loop
              muted={mutedPreview}
              playsInline
              className={`w-full h-full max-w-[460px] ${
                videoFit === 'contain' ? 'object-contain' : 'object-cover'
              }`}
            />

            {badge && (
              <span className="absolute top-6 left-5 px-3 py-1 rounded-full bg-white/95 text-[#161823] text-xs font-bold shadow">
                {badge}
              </span>
            )}
            {overlayCaption && (
              <div className="absolute bottom-24 px-4 py-2 rounded-xl bg-[#FE2C55]/90 text-white text-sm font-bold shadow-lg max-w-xs text-center">
                {overlayCaption}
              </div>
            )}
          </div>

          <footer className="relative z-20 p-4 bg-gradient-to-t from-black/95 to-transparent flex items-center justify-between gap-3 max-w-md mx-auto w-full">
            <button
              type="button"
              onClick={() => void handleSaveToDrafts()}
              className="px-4 py-2.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Archive className="w-4 h-4" />
              <span>{draftStatusMsg || 'Save Draft'}</span>
            </button>
            <button
              type="button"
              onClick={() => setStage('post')}
              className="px-7 py-2.5 rounded-full bg-[#FE2C55] hover:bg-[#E02449] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-lg cursor-pointer"
            >
              <span>Next</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </footer>
        </div>
      )}

      {/* =====================================================================
          STAGE 3: FULL-SCREEN POST DETAILS PAGE (Matching attached Post screen)
         ===================================================================== */}
      {stage === 'post' && (
        <div className="flex-1 flex flex-col bg-white text-[#161823] overflow-hidden">
          {/* Top White Header: Back + Preview */}
          <header className="px-4 py-3 flex items-center justify-between border-b border-[#F2F2F2] shrink-0">
            <button
              type="button"
              onClick={() => setStage(previewObjectUrl ? 'preview' : 'create')}
              aria-label="Back to clip preview"
              className="w-9 h-9 rounded-full hover:bg-[#F4F4F5] flex items-center justify-center text-[#161823] cursor-pointer"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>

            <button
              type="button"
              onClick={() => setBuyerPreviewOpen(true)}
              disabled={!previewObjectUrl}
              className="text-sm font-bold text-[#161823] hover:text-[#F1641E] disabled:opacity-40 px-2 py-1 cursor-pointer"
            >
              Preview
            </button>
          </header>

          {/* Main Scrollable Form Content */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 max-w-xl mx-auto w-full">
            {/* Cover Thumbnail + Replace/Add Clip Tile */}
            <div className="flex items-start gap-3">
              <button
                type="button"
                onClick={() => capturedBlob && setCoverScrubberOpen(true)}
                className="relative w-24 aspect-[3/4] rounded-xl overflow-hidden bg-[#18181D] border border-[#E5E5E5] shrink-0 group cursor-pointer shadow-sm"
              >
                {coverPosterUrl ? (
                  <img
                    src={coverPosterUrl}
                    alt="Reel cover"
                    className="w-full h-full object-cover"
                  />
                ) : previewObjectUrl ? (
                  <video
                    src={previewObjectUrl}
                    muted
                    playsInline
                    className="w-full h-full object-cover"
                  />
                ) : null}
                <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-md bg-black/65 text-white text-[10px] font-bold">
                  Cover
                </span>
                <span className="absolute inset-x-0 bottom-0 py-1 bg-black/55 text-white text-[10px] font-semibold text-center opacity-0 group-hover:opacity-100 transition-opacity">
                  Edit cover
                </span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Swap or pick video clip"
                className="w-24 aspect-[3/4] rounded-xl bg-[#F4F4F5] hover:bg-[#EAEAEB] border border-dashed border-[#D4D4D8] flex flex-col items-center justify-center gap-1 text-[#161823] shrink-0 cursor-pointer transition-colors"
              >
                <Plus className="w-6 h-6 text-[#3F3F46]" />
                <span className="text-[10px] font-semibold text-[#71717A]">Change clip</span>
              </button>
            </div>

            {/* Catchy Title */}
            <div className="border-b border-[#EFEFEF] pb-2">
              <input
                type="text"
                maxLength={100}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Add a catchy title"
                className="w-full text-[16px] font-semibold text-[#161823] placeholder:text-[#A1A1AA] focus:outline-none bg-transparent"
              />
            </div>

            {/* Description Textarea */}
            <div>
              <textarea
                ref={captionTextareaRef}
                rows={descriptionExpanded ? 6 : 3}
                maxLength={280}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Writing a longer description can help buyers discover your digital craft."
                className="w-full text-sm text-[#161823] placeholder:text-[#A1A1AA] focus:outline-none bg-transparent resize-none leading-relaxed"
              />
            </div>

            {/* Helper Action Bar: #  @  [Description ideas]  [Polish]  [Expand] */}
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EFEFEF]">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => {
                    setCaption((c) => `${c}${c && !c.endsWith(' ') ? ' ' : ''}#`);
                    captionTextareaRef.current?.focus();
                  }}
                  aria-label="Insert hashtag"
                  className="w-8 h-8 rounded-lg bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#161823] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Hash className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setMentionPickerOpen((v) => !v)}
                  aria-label="Mention a studio"
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 cursor-pointer ${
                    mentionPickerOpen
                      ? 'bg-[#222222] text-white'
                      : 'bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#161823]'
                  }`}
                >
                  <AtSign className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIdeasOpen((v) => !v)}
                  className={`px-2.5 h-8 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer ${
                    ideasOpen
                      ? 'bg-[#222222] text-white'
                      : 'bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#161823]'
                  }`}
                >
                  <Lightbulb className="w-3.5 h-3.5 text-[#F1641E]" />
                  <span>Description ideas</span>
                </button>
                <button
                  type="button"
                  onClick={handlePolishDescription}
                  title="Polish description"
                  aria-label="Polish description"
                  className="w-8 h-8 rounded-lg bg-[#E6F8FC] hover:bg-[#D2F2FA] text-[#0891B2] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Wand2 className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setDescriptionExpanded((v) => !v)}
                aria-label="Toggle description height"
                className="w-8 h-8 rounded-lg bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#52525B] flex items-center justify-center shrink-0 cursor-pointer"
              >
                {descriptionExpanded ? (
                  <Minimize2 className="w-4 h-4" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </button>
            </div>

            {/* Inline Studio @Mentions Picker */}
            {mentionPickerOpen && (
              <div className="p-2.5 rounded-2xl bg-[#FAFAFA] border border-[#E5E5E5] space-y-2">
                <p className="text-[11px] font-bold text-[#52525B] uppercase tracking-wider">
                  Tap a Studio to @Mention
                </p>
                {shops.length === 0 ? (
                  <p className="text-xs text-[#71717A]">
                    No creator shops available yet — type any @handle directly.
                  </p>
                ) : (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {shops.slice(0, 10).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          setCaption((c) => `${c}${c && !c.endsWith(' ') ? ' ' : ''}@${s.slug} `);
                          setMentionPickerOpen(false);
                        }}
                        className="px-2.5 py-1 rounded-full bg-white border border-[#E4E4E7] hover:border-[#222222] text-xs font-semibold text-[#161823] cursor-pointer"
                      >
                        @{s.slug}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Inline Smart Description Ideas */}
            {ideasOpen && (
              <div className="p-3 rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold text-[#F1641E] uppercase tracking-wider">
                    Tap an idea to fill description
                  </p>
                  <button
                    type="button"
                    onClick={() => setIdeasOpen(false)}
                    className="text-xs text-[#71717A] hover:text-[#161823] cursor-pointer"
                  >
                    Close
                  </button>
                </div>
                <div className="space-y-1.5">
                  {descriptionIdeas.map((idea, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setCaption(idea);
                        setIdeasOpen(false);
                      }}
                      className="w-full text-left p-2.5 rounded-xl bg-white border border-[#E5E5E5] hover:border-[#F1641E] text-xs text-[#27272A] leading-snug cursor-pointer"
                    >
                      {idea}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Location Row + Quick City Chips */}
            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={() => setLocationEditorOpen((v) => !v)}
                className="w-full flex items-center justify-between py-1.5 text-left cursor-pointer"
              >
                <span className="inline-flex items-center gap-2.5 text-sm font-semibold text-[#161823]">
                  <MapPin className="w-4 h-4 text-[#52525B]" />
                  <span>{location ? `Location · ${location}` : 'Location'}</span>
                </span>
                <ChevronRight className="w-4 h-4 text-[#A1A1AA]" />
              </button>

              {locationEditorOpen && (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={80}
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Enter city or studio location..."
                    className="flex-1 rounded-xl bg-[#F4F4F5] border border-[#E4E4E7] px-3 py-2 text-xs text-[#161823] focus:outline-none focus:border-[#161823]"
                  />
                  {location && (
                    <button
                      type="button"
                      onClick={() => setLocation('')}
                      className="px-3 py-2 rounded-xl bg-[#F4F4F5] text-xs font-semibold text-[#52525B] cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              )}

              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                {citySuggestions.map((city) => {
                  const chosen = location === city;
                  return (
                    <button
                      key={city}
                      type="button"
                      onClick={() => setLocation(chosen ? '' : city)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        chosen
                          ? 'bg-[#222222] text-white'
                          : 'bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#3F3F46]'
                      }`}
                    >
                      {city}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Settings Navigation Rows matching Screenshot 3 */}
            <div className="divide-y divide-[#F2F2F2] border-t border-b border-[#F2F2F2]">
              {/* Add link (Digital Product Link) */}
              <button
                type="button"
                onClick={() => setProductPickerOpen(true)}
                className="w-full py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#FAFAFA] cursor-pointer"
              >
                <span className="inline-flex items-center gap-2.5 text-sm font-semibold text-[#161823] min-w-0">
                  <PlusSquare className="w-4 h-4 text-[#52525B] shrink-0" />
                  <span>Add link</span>
                </span>
                <span className="inline-flex items-center gap-1 text-xs text-[#71717A] truncate max-w-[180px]">
                  <span className="truncate">
                    {linkedProduct ? linkedProduct.title : 'Tag digital product'}
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#A1A1AA] shrink-0" />
                </span>
              </button>

              {/* Visibility */}
              <button
                type="button"
                onClick={() => setVisibilityPickerOpen(true)}
                className="w-full py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#FAFAFA] cursor-pointer"
              >
                <span className="inline-flex items-center gap-2.5 text-sm font-semibold text-[#161823]">
                  {visibility === 'everyone' ? (
                    <Globe className="w-4 h-4 text-[#52525B]" />
                  ) : visibility === 'followers' ? (
                    <Users className="w-4 h-4 text-[#52525B]" />
                  ) : (
                    <Lock className="w-4 h-4 text-[#52525B]" />
                  )}
                  <span>{visibilityLabel}</span>
                </span>
                <ChevronRight className="w-4 h-4 text-[#A1A1AA]" />
              </button>

              {/* More options */}
              <button
                type="button"
                onClick={() => setMoreOptionsOpen(true)}
                className="w-full py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#FAFAFA] cursor-pointer"
              >
                <span className="inline-flex items-center gap-2.5 text-sm font-semibold text-[#161823]">
                  <Settings2 className="w-4 h-4 text-[#52525B]" />
                  <span>More options</span>
                </span>
                <span className="inline-flex items-center gap-1 text-xs text-[#71717A]">
                  <span>{allowComments ? 'Comments on' : 'Comments off'}</span>
                  <ChevronRight className="w-4 h-4 text-[#A1A1AA]" />
                </span>
              </button>

              {/* Share to */}
              <button
                type="button"
                onClick={() => {
                  const shareUrl = `${window.location.origin}/?view=reels`;
                  if (navigator.share) {
                    void navigator
                      .share({
                        title: title.trim() || 'Afro Digitals Reel',
                        text: caption.trim() || 'Watch this release on Afro Digitals Reels',
                        url: shareUrl,
                      })
                      .catch(() => {});
                  } else {
                    navigator.clipboard?.writeText(shareUrl).catch(() => {});
                    setShareCopied(true);
                    window.setTimeout(() => setShareCopied(false), 1800);
                  }
                }}
                className="w-full py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#FAFAFA] cursor-pointer"
              >
                <span className="inline-flex items-center gap-2.5 text-sm font-semibold text-[#161823]">
                  <Share2 className="w-4 h-4 text-[#52525B]" />
                  <span>Share to</span>
                </span>
                <span className="inline-flex items-center gap-1 text-xs text-[#71717A]">
                  <span>{shareCopied ? 'Link copied' : 'Copy reel link'}</span>
                  <ChevronRight className="w-4 h-4 text-[#A1A1AA]" />
                </span>
              </button>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                {errorMsg}
              </div>
            )}
          </div>

          {/* Sticky Bottom Drafts & Post Bar */}
          <footer className="px-4 py-3 border-t border-[#EFEFEF] bg-white shrink-0">
            <div className="max-w-xl mx-auto grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={submitting || !capturedBlob}
                onClick={() => void handleSaveToDrafts()}
                className="h-11 rounded-xl bg-[#F4F4F5] hover:bg-[#E4E4E7] disabled:opacity-45 text-[#161823] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Archive className="w-4 h-4" />
                <span>{draftStatusMsg || 'Drafts'}</span>
              </button>

              <button
                type="button"
                disabled={submitting || !capturedBlob}
                onClick={() => void handlePublish()}
                className="h-11 rounded-xl bg-[#FE2C55] hover:bg-[#E02449] disabled:opacity-45 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Posting...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4" />
                    <span>Post</span>
                  </>
                )}
              </button>
            </div>
          </footer>
        </div>
      )}

      {/* =====================================================================
          WORKING STUDIO SUB-MODALS & SHEETS
         ===================================================================== */}
      {activeToolModal && (
        <ReelVisualBuilderTool
          mode={activeToolModal.kind}
          template={activeToolModal.template}
          userProducts={userProducts}
          currency={currency}
          onCancel={() => setActiveToolModal(null)}
          onCompiled={(res) => {
            setActiveToolModal(null);
            if (res.title && !title) setTitle(res.title);
            if (res.badge) setBadge(res.badge);
            if (res.overlayCaption) setOverlayCaption(res.overlayCaption);
            if (res.productId) setSelectedProductId(res.productId);
            void setActiveClip(res.blob, res.posterUrl, 'preview');
          }}
        />
      )}

      {draftsOpen && (
        <ReelDraftsView
          onClose={() => setDraftsOpen(false)}
          onSelectDraft={handleOpenDraft}
          onDraftsChanged={setDraftCount}
        />
      )}

      {overlayEditorTool && (
        <ClipOverlaySheet
          tool={overlayEditorTool}
          overlayCaption={overlayCaption}
          badge={badge}
          videoFit={videoFit}
          mutedPreview={mutedPreview}
          onChangeOverlayCaption={setOverlayCaption}
          onChangeBadge={setBadge}
          onChangeVideoFit={setVideoFit}
          onChangeMutedPreview={setMutedPreview}
          onClose={() => setOverlayEditorTool(null)}
        />
      )}

      {coverScrubberOpen && capturedBlob && (
        <CoverScrubberModal
          videoBlob={capturedBlob}
          currentPosterUrl={coverPosterUrl}
          onApplyCover={setCoverPosterUrl}
          onClose={() => setCoverScrubberOpen(false)}
        />
      )}

      {buyerPreviewOpen && previewObjectUrl && (
        <ReelBuyerPreviewModal
          videoUrl={previewObjectUrl}
          title={title}
          caption={caption}
          location={location}
          badge={badge}
          overlayCaption={overlayCaption}
          creatorName={creatorName}
          creatorHandle={creatorHandle}
          creatorAvatarUrl={creatorAvatarUrl}
          linkedProduct={linkedProduct}
          currency={currency}
          onClose={() => setBuyerPreviewOpen(false)}
        />
      )}

      {/* Product Link Selector Sheet */}
      {productPickerOpen && (
        <div className="fixed inset-0 z-[70] flex flex-col justify-end">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setProductPickerOpen(false)}
          />
          <div className="relative z-10 bg-white text-[#161823] rounded-t-3xl p-5 max-h-[70dvh] flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Tag a Digital Product Link</h3>
              <button
                type="button"
                onClick={() => setProductPickerOpen(false)}
                className="p-1.5 rounded-full hover:bg-[#F4F4F5] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="overflow-y-auto space-y-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedProductId('');
                  setProductPickerOpen(false);
                }}
                className={`w-full p-3 rounded-2xl border text-left text-xs font-semibold cursor-pointer ${
                  selectedProductId === ''
                    ? 'border-[#161823] bg-[#FAF8F5]'
                    : 'border-[#E5E5E5]'
                }`}
              >
                No product linked
              </button>
              {userProducts.length === 0 ? (
                <p className="text-xs text-[#71717A] p-3">
                  Publish listings in Sell &amp; Studio anytime to attach shoppable links to your reels.
                </p>
              ) : (
                userProducts.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setSelectedProductId(p.id);
                      setProductPickerOpen(false);
                    }}
                    className={`w-full p-2.5 rounded-2xl border flex items-center justify-between gap-3 text-left cursor-pointer ${
                      selectedProductId === p.id
                        ? 'border-[#F1641E] bg-[#FFF5EF]'
                        : 'border-[#E5E5E5] hover:border-[#161823]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl overflow-hidden bg-[#F4F4F5] shrink-0">
                        <ArtworkPreview
                          imageUrl={p.imageUrl}
                          artworkTheme={p.artworkTheme}
                          title={p.title}
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#161823] truncate">{p.title}</p>
                        <p className="text-[11px] text-[#71717A] truncate">{p.category}</p>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-[#F1641E] shrink-0 tabular-nums">
                      {formatCurrency(p.price, currency)}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Visibility Picker Sheet */}
      {visibilityPickerOpen && (
        <div className="fixed inset-0 z-[70] flex flex-col justify-end">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setVisibilityPickerOpen(false)}
          />
          <div className="relative z-10 bg-white text-[#161823] rounded-t-3xl p-5 space-y-2.5">
            <div className="flex items-center justify-between pb-1">
              <h3 className="text-sm font-bold">Who can view this reel</h3>
              <button
                type="button"
                onClick={() => setVisibilityPickerOpen(false)}
                className="p-1.5 rounded-full hover:bg-[#F4F4F5] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {(
              [
                ['everyone', 'Everyone', 'Visible to all visitors in Afro Reels', Globe],
                ['followers', 'Followers only', 'Visible to people following your shop', Users],
                ['private', 'Only you', 'Saved privately to your account only', Lock],
              ] as const
            ).map(([val, lbl, sub, IconComp]) => (
              <button
                key={val}
                type="button"
                onClick={() => {
                  setVisibility(val);
                  setVisibilityPickerOpen(false);
                }}
                className={`w-full p-3.5 rounded-2xl border flex items-center justify-between gap-3 text-left cursor-pointer ${
                  visibility === val
                    ? 'border-[#FE2C55] bg-[#FFF1F3]'
                    : 'border-[#E5E5E5] hover:border-[#161823]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <IconComp className="w-4 h-4 text-[#161823]" />
                  <div>
                    <p className="text-xs font-bold">{lbl}</p>
                    <p className="text-[11px] text-[#71717A]">{sub}</p>
                  </div>
                </div>
                {visibility === val && <Check className="w-4 h-4 text-[#FE2C55]" />}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* More Options Sheet */}
      {moreOptionsOpen && (
        <div className="fixed inset-0 z-[70] flex flex-col justify-end">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMoreOptionsOpen(false)}
          />
          <div className="relative z-10 bg-white text-[#161823] rounded-t-3xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">More options</h3>
              <button
                type="button"
                onClick={() => setMoreOptionsOpen(false)}
                className="px-3 py-1 rounded-full bg-[#161823] text-white text-xs font-bold cursor-pointer"
              >
                Done
              </button>
            </div>

            <div className="flex items-center justify-between p-3 rounded-2xl bg-[#FAFAFA] border border-[#EFEFEF]">
              <div className="flex items-center gap-2.5">
                <MessageSquareOff className="w-4 h-4 text-[#52525B]" />
                <div>
                  <p className="text-xs font-bold">Allow comments</p>
                  <p className="text-[11px] text-[#71717A]">
                    Let buyers &amp; creators reply with notes or stickers
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAllowComments((v) => !v)}
                className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer ${
                  allowComments ? 'bg-[#1F5E45]' : 'bg-[#D4D4D8]'
                }`}
                aria-label="Toggle comments"
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    allowComments ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#161823]">
                On-Screen Caption Overlay
              </label>
              <input
                type="text"
                maxLength={64}
                value={overlayCaption}
                onChange={(e) => setOverlayCaption(e.target.value)}
                placeholder="Shown inside reel stage..."
                className="w-full rounded-xl bg-[#F4F4F5] border border-[#E4E4E7] px-3 py-2 text-xs text-[#161823] focus:outline-none focus:border-[#161823]"
              />
            </div>

            <button
              type="button"
              disabled={!previewObjectUrl}
              onClick={handleDownloadCopy}
              className="w-full py-2.5 rounded-xl border border-[#E4E4E7] hover:border-[#161823] text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40"
            >
              <Download className="w-4 h-4" />
              <span>Save copy of video to device</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
