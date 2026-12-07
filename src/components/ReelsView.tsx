import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  increment,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  ArrowLeft,
  ArrowUpRight,
  AtSign,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  ExternalLink,
  FileText,
  Heart,
  Home,
  Inbox,
  Loader2,
  MapPin,
  MessageCircle,
  Play,
  Plus,
  RefreshCw,
  Repeat2,
  RotateCcw,
  Search,
  Send,
  Share2,
  ShoppingBag,
  Sticker,
  Trash2,
  User,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { db } from '../firebase';
import {
  AppView,
  CurrencyCode,
  Product,
  ReelComment,
  ReelItem,
  Shop,
  UserProfileData,
} from '../types/marketplace';
import { formatCurrency } from '../utils/currency';
import { getEffectiveProductPrice } from '../utils/marketplaceHelpers';
import { ArtworkPreview } from './ArtworkPreview';
import {
  CREATOR_STICKERS,
  CreatorStickerArt,
  QUICK_EMOJIS,
} from './CreatorStickers';

const SEEN_YT_REELS_STORAGE_KEY = 'afro_seen_yt_reels_v1';
let cachedYouTubeReels: { items: ReelItem[]; fetchedAt: number; seed: number } | null = null;

interface ReelsViewProps {
  reels: ReelItem[];
  products: Product[];
  shops: Shop[];
  currency: CurrencyCode;
  likedReelIds: string[];
  likedCommentIds: string[];
  favorites: string[];
  followedShopIds: string[];
  currentUserUid?: string;
  userDisplayName?: string | null;
  userProfile?: UserProfileData;
  userShop?: Shop;
  initialReelId?: string;
  unreadInboxCount?: number;
  creatorOpen?: boolean;
  onBack: () => void;
  onNavigate: (view: AppView) => void;
  onRequireSignIn: (msg: string) => void;
  onOpenCreatorModal: () => void;
  onToggleLikeReel: (reel: ReelItem) => void;
  onToggleLikeComment: (reelId: string, comment: ReelComment) => void;
  onToggleFavoriteProduct: (productId: string) => void;
  onRecordReelView: (reelId: string) => void;
  onDeleteReel: (reelId: string) => void;
  onToggleFollowShop: (shopId: string) => void;
  onAddToCart: (product: Product) => void;
}

function formatRelativeCommentTime(val: unknown): string {
  if (val instanceof Timestamp) {
    const diffMs = Date.now() - val.toDate().getTime();
    const mins = Math.max(0, Math.floor(diffMs / 60000));
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h`;
    const days = Math.floor(hrs / 24);
    if (days < 7) return `${days}d`;
    return val.toDate().toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }
  return 'Just now';
}

function inferStoreCategoryFromReel(reel: ReelItem): Product['category'] {
  const txt = `${reel.caption} ${reel.creatorName}`.toLowerCase();
  if (/(procreate|brush|illustration|sticker|draw)/.test(txt)) return 'Procreate & Brushes';
  if (/(font|typography|branding|logo|typeface)/.test(txt)) return 'Fonts & Branding';
  if (/(3d|blender|mockup|render|spline)/.test(txt)) return '3D & Mockups';
  if (/(beat|audio|music|sound|synth|fl studio)/.test(txt)) return 'Audio & Beats';
  if (/(pattern|textile|print|poster|wall art)/.test(txt)) return 'Wall Art & Prints';
  if (/(figma|notion|canva|template|ui|ux|design system)/.test(txt)) return 'Templates & UI';
  if (reel.topic === 'digital_products') return 'Templates & UI';
  if (reel.topic === 'ai_news') return 'Courses & Guides';
  return 'Digital Services';
}

function findMatchingStoreProducts(
  reel: ReelItem,
  catalog: Product[],
  limit = 3
): Product[] {
  const active = catalog.filter((p) => p.status === 'active');
  if (active.length === 0) return [];
  const suggestedCat = inferStoreCategoryFromReel(reel);
  const words = `${reel.title || ''} ${reel.caption}`
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4);

  const scored = active.map((prod) => {
    let score = prod.category === suggestedCat ? 4 : 0;
    const hay = `${prod.title} ${prod.tags.join(' ')} ${prod.category}`.toLowerCase();
    for (const w of words) {
      if (hay.includes(w)) score += 2;
    }
    return { prod, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((item) => item.prod);
}

function findMatchingStoreProduct(reel: ReelItem, catalog: Product[]): Product | undefined {
  return findMatchingStoreProducts(reel, catalog, 1)[0];
}

function getNextYouTubePosterFallback(url: string): string | null {
  if (url.includes('/maxresdefault.jpg')) {
    return url.replace('/maxresdefault.jpg', '/sddefault.jpg');
  }
  if (url.includes('/sddefault.jpg')) {
    return url.replace('/sddefault.jpg', '/hqdefault.jpg');
  }
  return null;
}

function formatTopicLabel(topic?: ReelItem['topic']): string {
  if (topic === 'ai_news') return 'AI & Workflow';
  if (topic === 'tech') return 'Creative Tech';
  return 'Digital Craft';
}

export const ReelsView: React.FC<ReelsViewProps> = ({
  reels,
  products,
  shops,
  currency,
  likedReelIds,
  likedCommentIds,
  favorites,
  followedShopIds,
  currentUserUid,
  userDisplayName,
  userProfile,
  userShop,
  initialReelId,
  unreadInboxCount = 0,
  creatorOpen = false,
  onBack,
  onNavigate,
  onRequireSignIn,
  onOpenCreatorModal,
  onToggleLikeReel,
  onToggleLikeComment,
  onToggleFavoriteProduct,
  onRecordReelView,
  onDeleteReel,
  onToggleFollowShop,
  onAddToCart,
}) => {
  const shopMap = useMemo(() => new Map(shops.map((s) => [s.id, s])), [shops]);
  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const [feedTab, setFeedTab] = useState<'products' | 'following' | 'for_you'>('for_you');
  const [youtubeReels, setYoutubeReels] = useState<ReelItem[]>(
    () => cachedYouTubeReels?.items || []
  );
  const seenYtIdsRef = useRef<Set<string>>(new Set());
  if (seenYtIdsRef.current.size === 0 && typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(SEEN_YT_REELS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          parsed
            .filter((id): id is string => typeof id === 'string')
            .slice(-120)
            .forEach((id) => seenYtIdsRef.current.add(id));
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  const ytSeedRef = useRef<number>(cachedYouTubeReels?.seed ?? 0);
  const ytLoadingMoreRef = useRef(false);
  const [ytLoading, setYtLoading] = useState(false);
  const [ytLoadingMore, setYtLoadingMore] = useState(false);
  const [ytHasMore, setYtHasMore] = useState(true);
  const [searchOpen, setSearchOpen] = useState(false);
  const [reelSearchQuery, setReelSearchQuery] = useState('');
  const [expandedCaptions, setExpandedCaptions] = useState<Record<string, boolean>>({});
  const [heartBurstReelId, setHeartBurstReelId] = useState<string | null>(null);
  const [repostedIds, setRepostedIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('afro_reposted_reels_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.filter((id): id is string => typeof id === 'string');
        }
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });
  const [savedLearningIds, setSavedLearningIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('afro_saved_learning_reels_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.filter((id): id is string => typeof id === 'string');
        }
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });
  const [likedLearningIds, setLikedLearningIds] = useState<string[]>([]);

  const toggleRepostReel = (reelId: string) => {
    setRepostedIds((prev) => {
      const next = prev.includes(reelId)
        ? prev.filter((id) => id !== reelId)
        : [reelId, ...prev];
      try {
        window.localStorage.setItem('afro_reposted_reels_v1', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const toggleSaveLearningReel = (reelId: string) => {
    setSavedLearningIds((prev) => {
      const next = prev.includes(reelId)
        ? prev.filter((id) => id !== reelId)
        : [reelId, ...prev];
      try {
        window.localStorage.setItem('afro_saved_learning_reels_v1', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const markYouTubeReelSeen = (videoId?: string) => {
    if (!videoId || seenYtIdsRef.current.has(videoId)) return;
    seenYtIdsRef.current.add(videoId);
    const trimmed = Array.from(seenYtIdsRef.current).slice(-120);
    seenYtIdsRef.current = new Set(trimmed);
    try {
      window.localStorage.setItem(SEEN_YT_REELS_STORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      // ignore storage errors
    }
  };

  const prioritizeUnseenReels = (items: ReelItem[]): ReelItem[] => {
    const unseen: ReelItem[] = [];
    const seen: ReelItem[] = [];
    for (const item of items) {
      if (item.youtubeVideoId && seenYtIdsRef.current.has(item.youtubeVideoId)) {
        seen.push(item);
      } else {
        unseen.push(item);
      }
    }
    return [...unseen, ...seen];
  };

  const loadYouTubeReels = async (options?: { refresh?: boolean; append?: boolean }) => {
    const refresh = Boolean(options?.refresh);
    const append = Boolean(options?.append);

    if (append) {
      if (ytLoadingMoreRef.current || ytLoading) return;
      ytLoadingMoreRef.current = true;
      setYtLoadingMore(true);
    } else {
      if (
        !refresh &&
        cachedYouTubeReels &&
        Date.now() - cachedYouTubeReels.fetchedAt < 4 * 60 * 1000 &&
        cachedYouTubeReels.items.length > 0
      ) {
        const prioritized = prioritizeUnseenReels(cachedYouTubeReels.items);
        const hasUnseen = prioritized.some(
          (item) => !item.youtubeVideoId || !seenYtIdsRef.current.has(item.youtubeVideoId)
        );
        if (hasUnseen) {
          setYoutubeReels(prioritized);
          return;
        }
      }
      setYtLoading(true);
    }

    try {
      if (refresh || append) {
        ytSeedRef.current += 1;
      }
      const nextSeed = ytSeedRef.current;
      const excludeIds = new Set<string>(seenYtIdsRef.current);
      if (append) {
        for (const existing of youtubeReels) {
          if (existing.youtubeVideoId) excludeIds.add(existing.youtubeVideoId);
        }
      }
      const excludeParam = Array.from(excludeIds).slice(-120).join(',');
      const params = new URLSearchParams({
        topic: 'all',
        seed: String(nextSeed),
      });
      if (excludeParam) params.set('exclude', excludeParam);
      if (refresh) params.set('refresh', '1');

      const resp = await fetch(`/api/reels/youtube?${params.toString()}`);
      if (!resp.ok) throw new Error('Unable to load reels');
      const data = (await resp.json()) as {
        items?: ReelItem[];
        seed?: number;
      };
      if (Array.isArray(data.items)) {
        if (append) {
          setYoutubeReels((prev) => {
            const existingVideoIds = new Set(
              prev.map((r) => r.youtubeVideoId || r.id)
            );
            const fresh = data.items!.filter(
              (item) => !existingVideoIds.has(item.youtubeVideoId || item.id)
            );
            if (fresh.length === 0) {
              setYtHasMore(false);
              return prev;
            }
            const nextList = [...prev, ...fresh];
            cachedYouTubeReels = {
              items: nextList,
              fetchedAt: Date.now(),
              seed: nextSeed,
            };
            return nextList;
          });
        } else {
          const freshList = prioritizeUnseenReels(data.items);
          setYtHasMore(freshList.length > 0);
          cachedYouTubeReels = {
            items: freshList,
            fetchedAt: Date.now(),
            seed: nextSeed,
          };
          setYoutubeReels(freshList);
          if (refresh) {
            setActiveIndex(0);
            if (containerRef.current) {
              containerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
            }
          }
        }
      }
    } catch {
      // Keep existing feed items cleanly if offline
    } finally {
      if (append) {
        ytLoadingMoreRef.current = false;
        setYtLoadingMore(false);
      } else {
        setYtLoading(false);
      }
    }
  };

  useEffect(() => {
    void loadYouTubeReels();
  }, []);

  // Combine real Firestore reels + product showcase clips
  const studioReels = useMemo(() => {
    const existingUrls = new Set(reels.map((r) => r.videoUrl));
    const derivedProductVideos: ReelItem[] = products
      .filter((p) => p.status === 'active' && p.previewVideoUrl && !existingUrls.has(p.previewVideoUrl))
      .map((p) => {
        const shop = shopMap.get(p.shopId);
        return {
          id: `showcase-prod-${p.id}`,
          ownerUid: p.ownerUid,
          shopId: p.shopId,
          productId: p.id,
          source: 'studio',
          creatorName: shop?.name || 'Creator Studio',
          creatorHandle: shop?.slug || 'creator',
          creatorAvatarUrl: shop?.avatarUrl,
          caption: `${p.title} — ${p.highlights[0] || p.category}`,
          videoUrl: p.previewVideoUrl!,
          posterUrl: p.previewVideoPosterUrl || p.imageUrl,
          likesCount: p.favoritesCount || 0,
          commentsCount: 0,
          viewsCount: p.viewsCount || 0,
          createdAt: p.createdAt,
        };
      });

    const visibleCloudReels = reels
      .filter((r) => {
        if (r.visibility === 'private') {
          return Boolean(currentUserUid && currentUserUid === r.ownerUid);
        }
        if (r.visibility === 'followers') {
          return Boolean(
            (currentUserUid && currentUserUid === r.ownerUid) ||
              (r.shopId && followedShopIds.includes(r.shopId))
          );
        }
        return true;
      })
      .map((r) => ({ ...r, source: r.source ?? ('studio' as const) }));

    const combined: ReelItem[] = [...visibleCloudReels, ...derivedProductVideos];
    if (initialReelId) {
      const idx = combined.findIndex((r) => r.id === initialReelId);
      if (idx > 0) {
        const [chosen] = combined.splice(idx, 1);
        combined.unshift(chosen);
      }
    }
    return combined;
  }, [reels, products, shopMap, initialReelId, currentUserUid, followedShopIds]);

  const feedReels = useMemo(() => {
    let base: ReelItem[];
    if (feedTab === 'products') {
      base = studioReels;
    } else if (feedTab === 'following') {
      base = studioReels.filter((r) => r.shopId && followedShopIds.includes(r.shopId));
    } else if (studioReels.length === 0) {
      base = youtubeReels;
    } else {
      // For You: unified store-first stream weaving store product reels with playable AI, Tech & Craft Shorts
      const merged: ReelItem[] = [];
      let ytIdx = 0;
      for (let i = 0; i < studioReels.length; i++) {
        merged.push(studioReels[i]);
        if ((i + 1) % 2 === 0 && ytIdx < youtubeReels.length) {
          merged.push(youtubeReels[ytIdx]);
          ytIdx += 1;
        }
      }
      while (ytIdx < youtubeReels.length) {
        merged.push(youtubeReels[ytIdx]);
        ytIdx += 1;
      }
      base = merged;
    }

    const q = reelSearchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (r) =>
        (r.title && r.title.toLowerCase().includes(q)) ||
        r.caption.toLowerCase().includes(q) ||
        r.creatorName.toLowerCase().includes(q) ||
        r.creatorHandle.toLowerCase().includes(q) ||
        (r.location && r.location.toLowerCase().includes(q))
    );
  }, [studioReels, youtubeReels, feedTab, followedShopIds, reelSearchQuery]);

  const [platformPrefs] = useState<{ autoplayReels: boolean; dataSaverMode: boolean }>(() => {
    try {
      const raw = window.localStorage.getItem('afro_digitals_platform_prefs_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as { autoplayReels?: boolean; dataSaverMode?: boolean };
        return {
          autoplayReels: parsed.autoplayReels !== false,
          dataSaverMode: Boolean(parsed.dataSaverMode),
        };
      }
    } catch {
      // ignore storage errors
    }
    return { autoplayReels: true, dataSaverMode: false };
  });

  const [activeIndex, setActiveIndex] = useState(0);
  const [muted, setMuted] = useState(true);
  const [paused, setPaused] = useState(!platformPrefs.autoplayReels);
  const [sharedId, setSharedId] = useState<string | null>(null);
  const [commentsSheetOpen, setCommentsSheetOpen] = useState(false);
  const [desktopSideTab, setDesktopSideTab] = useState<'comments' | 'product'>('comments');

  // Live comments state for active reel
  const [comments, setComments] = useState<ReelComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);
  const [stickerTrayOpen, setStickerTrayOpen] = useState(false);
  const [replyTarget, setReplyTarget] = useState<ReelComment | null>(null);
  const [submittingComment, setSubmittingComment] = useState(false);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const viewedIdsRef = useRef<Set<string>>(new Set());
  const commentInputRef = useRef<HTMLInputElement>(null);

  const safeIndex = Math.min(activeIndex, Math.max(0, feedReels.length - 1));
  const activeReel = feedReels[safeIndex];
  const isActiveYouTubeReel = activeReel?.source === 'youtube';
  const isActiveRealReel = Boolean(
    activeReel && !activeReel.id.startsWith('showcase-') && !isActiveYouTubeReel
  );

  useEffect(() => {
    setActiveIndex(0);
    if (containerRef.current) {
      containerRef.current.scrollTo({ top: 0 });
    }
  }, [feedTab]);

  useEffect(() => {
    if (!initialReelId) return;
    setFeedTab('for_you');
    setActiveIndex(0);
    setPaused(false);
    if (containerRef.current) {
      containerRef.current.scrollTo({ top: 0 });
    }
  }, [initialReelId]);

  useEffect(() => {
    if (!activeReel) return;
    if (activeReel.source === 'youtube' && activeReel.youtubeVideoId) {
      markYouTubeReelSeen(activeReel.youtubeVideoId);
      return;
    }
    if (activeReel.id.startsWith('showcase-')) return;
    if (!viewedIdsRef.current.has(activeReel.id)) {
      viewedIdsRef.current.add(activeReel.id);
      onRecordReelView(activeReel.id);
    }
  }, [activeReel, onRecordReelView]);

  useEffect(() => {
    if (
      feedTab === 'for_you' &&
      feedReels.length > 0 &&
      safeIndex >= Math.max(0, feedReels.length - 4) &&
      ytHasMore &&
      !ytLoading &&
      !ytLoadingMore &&
      !reelSearchQuery.trim()
    ) {
      void loadYouTubeReels({ append: true });
    }
  }, [feedTab, safeIndex, feedReels.length, ytHasMore, ytLoading, ytLoadingMore, reelSearchQuery]);

  // Listen to live comments on active reel
  useEffect(() => {
    setReplyTarget(null);
    setSelectedStickerId(null);
    setStickerTrayOpen(false);
    setMentionQuery(null);
    if (!activeReel || activeReel.id.startsWith('showcase-') || activeReel.source === 'youtube') {
      setComments([]);
      setCommentsLoading(false);
      return;
    }

    setCommentsLoading(true);
    const unsub = onSnapshot(
      query(
        collection(db, 'reels', activeReel.id, 'comments'),
        orderBy('createdAt', 'desc')
      ),
      (snap) => {
        const list: ReelComment[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            reelId: activeReel.id,
            authorUid: String(data.authorUid ?? ''),
            authorName: String(data.authorName ?? 'Member'),
            authorHandle: String(data.authorHandle ?? 'member'),
            authorAvatarUrl:
              typeof data.authorAvatarUrl === 'string' ? data.authorAvatarUrl : undefined,
            text: String(data.text ?? ''),
            stickerId: typeof data.stickerId === 'string' ? data.stickerId : undefined,
            mentions: Array.isArray(data.mentions)
              ? data.mentions.filter((m): m is string => typeof m === 'string')
              : [],
            replyToId: typeof data.replyToId === 'string' ? data.replyToId : undefined,
            replyToHandle:
              typeof data.replyToHandle === 'string' ? data.replyToHandle : undefined,
            likesCount: Number(data.likesCount ?? 0),
            createdAt: formatRelativeCommentTime(data.createdAt),
          };
        });
        setComments(list);
        setCommentsLoading(false);
      },
      () => {
        setComments([]);
        setCommentsLoading(false);
      }
    );

    return () => unsub();
  }, [activeReel?.id]);

  const scrollToIndex = (index: number) => {
    const clamped = Math.max(0, Math.min(feedReels.length - 1, index));
    setActiveIndex(clamped);
    setPaused(!platformPrefs.autoplayReels);
    const el = containerRef.current;
    if (el) {
      el.scrollTo({
        top: clamped * el.clientHeight,
        behavior: 'smooth',
      });
    }
  };

  useEffect(() => {
    if (creatorOpen) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        scrollToIndex(safeIndex + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        scrollToIndex(safeIndex - 1);
      } else if (e.key === 'Escape' && commentsSheetOpen) {
        setCommentsSheetOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [safeIndex, feedReels.length, commentsSheetOpen, creatorOpen]);

  const handleDoubleTapLike = (reel: ReelItem, isYouTube: boolean) => {
    setHeartBurstReelId(reel.id);
    window.setTimeout(() => {
      setHeartBurstReelId((cur) => (cur === reel.id ? null : cur));
    }, 750);

    if (isYouTube) {
      setLikedLearningIds((prev) => (prev.includes(reel.id) ? prev : [...prev, reel.id]));
    } else if (!likedReelIds.includes(reel.id)) {
      onToggleLikeReel(reel);
    }
  };

  const handleScroll = () => {
    const el = containerRef.current;
    if (!el || el.clientHeight === 0) return;
    const idx = Math.round(el.scrollTop / el.clientHeight);
    if (idx !== safeIndex && idx >= 0 && idx < feedReels.length) {
      setActiveIndex(idx);
      setPaused(!platformPrefs.autoplayReels);
    }
  };

  const handleShare = (reel: ReelItem) => {
    const url = new URL(window.location.href);
    url.searchParams.set('view', 'reels');
    url.searchParams.set('reel', reel.id);
    navigator.clipboard?.writeText(url.toString()).catch(() => {});
    setSharedId(reel.id);
    setTimeout(() => setSharedId(null), 1800);
  };

  const mentionCandidates = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.toLowerCase();
    return shops
      .filter(
        (s) =>
          s.slug.toLowerCase().includes(q) ||
          s.name.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [mentionQuery, shops]);

  const handleCommentTextChange = (value: string) => {
    setCommentText(value);
    const match = value.match(/(?:^|\s)@([a-zA-Z0-9_-]*)$/);
    if (match) {
      setMentionQuery(match[1]);
    } else {
      setMentionQuery(null);
    }
  };

  const insertMentionHandle = (handleSlug: string) => {
    const replaced = commentText.replace(
      /(?:^|\s)@[a-zA-Z0-9_-]*$/,
      (full) => (full.startsWith(' ') ? ` @${handleSlug} ` : `@${handleSlug} `)
    );
    const nextText =
      replaced === commentText
        ? `${commentText}${commentText && !commentText.endsWith(' ') ? ' ' : ''}@${handleSlug} `
        : replaced;
    setCommentText(nextText);
    setMentionQuery(null);
    commentInputRef.current?.focus();
  };

  const handleSendComment = async (
    e?: React.FormEvent,
    overrideStickerId?: string
  ) => {
    e?.preventDefault();
    if (!activeReel || !isActiveRealReel) return;
    if (!currentUserUid) {
      onRequireSignIn('Sign in to Afro Digitals to comment, mention studios & send stickers.');
      return;
    }

    const stickerToUse = overrideStickerId ?? selectedStickerId ?? undefined;
    const cleanText = commentText.trim().slice(0, 500);
    if (!cleanText && !stickerToUse) return;

    const extractedMentions = Array.from(
      new Set(
        (cleanText.match(/@[a-zA-Z0-9_.-]+/g) ?? []).map((m) => m.slice(0, 60))
      )
    ).slice(0, 8);

    const authorName = (
      userProfile?.displayName ||
      userShop?.name ||
      userDisplayName ||
      'Creator'
    ).slice(0, 80);
    const rawHandle = (
      userProfile?.handle ||
      userShop?.slug ||
      authorName.toLowerCase().replace(/[^a-z0-9]/g, '') ||
      'member'
    )
      .replace(/^@+/, '')
      .slice(0, 58);

    const commentId = `cmt-${Date.now()}`;
    setSubmittingComment(true);
    try {
      const payload: Record<string, unknown> = {
        authorUid: currentUserUid,
        authorName,
        authorHandle: rawHandle,
        text: cleanText,
        likesCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      const avatar = userProfile?.avatarUrl || userShop?.avatarUrl || '';
      if (avatar && avatar.length <= 245000) {
        payload.authorAvatarUrl = avatar;
      }
      if (stickerToUse) {
        payload.stickerId = stickerToUse;
      }
      if (extractedMentions.length > 0) {
        payload.mentions = extractedMentions;
      }
      if (replyTarget) {
        payload.replyToId = replyTarget.id;
        payload.replyToHandle = replyTarget.authorHandle.slice(0, 60);
      }

      await setDoc(doc(db, 'reels', activeReel.id, 'comments', commentId), payload);
      await updateDoc(doc(db, 'reels', activeReel.id), {
        commentsCount: increment(1),
        updatedAt: serverTimestamp(),
      }).catch(() => {});

      setCommentText('');
      setSelectedStickerId(null);
      setStickerTrayOpen(false);
      setReplyTarget(null);
      setMentionQuery(null);
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleDeleteComment = async (comment: ReelComment) => {
    if (!activeReel || !currentUserUid) return;
    if (comment.authorUid !== currentUserUid && activeReel.ownerUid !== currentUserUid) {
      return;
    }
    try {
      await deleteDoc(doc(db, 'reels', activeReel.id, 'comments', comment.id));
      await updateDoc(doc(db, 'reels', activeReel.id), {
        commentsCount: increment(-1),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    } catch {
      // ignore permission mismatch
    }
  };

  const renderCaptionWithMentions = (text: string) => {
    const parts = text.split(/(@[a-zA-Z0-9_.-]+)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('@') && part.length > 1) {
        const cleanSlug = part.slice(1).toLowerCase();
        const matchedShop = shops.find((s) => s.slug.toLowerCase() === cleanSlug);
        return (
          <button
            key={`${part}-${idx}`}
            type="button"
            onClick={(ev) => {
              ev.stopPropagation();
              if (matchedShop) {
                onNavigate({ type: 'shop', shopId: matchedShop.id });
              }
            }}
            className="font-semibold text-[#F5C27A] hover:underline cursor-pointer"
          >
            {part}
          </button>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };

  const activeLinkedProduct = activeReel?.productId ? productMap.get(activeReel.productId) : undefined;
  const activeLinkedShop = activeReel?.shopId ? shopMap.get(activeReel.shopId) : undefined;
  const activePriced = activeLinkedProduct
    ? getEffectiveProductPrice(activeLinkedProduct, activeLinkedShop, { currency })
    : null;
  const activeSuggestedStoreCategory = activeReel ? inferStoreCategoryFromReel(activeReel) : 'Templates & UI';
  const activeMatchedProducts = useMemo(
    () =>
      activeReel && isActiveYouTubeReel
        ? findMatchingStoreProducts(activeReel, products, 3)
        : [],
    [activeReel, isActiveYouTubeReel, products]
  );
  const activeMatchedStoreProduct = activeMatchedProducts[0];
  const activeMatchedShop = activeMatchedStoreProduct
    ? shopMap.get(activeMatchedStoreProduct.shopId)
    : undefined;
  const activeMatchedPriced = activeMatchedStoreProduct
    ? getEffectiveProductPrice(activeMatchedStoreProduct, activeMatchedShop, { currency })
    : null;
  const isActiveFollowed = Boolean(
    activeReel?.shopId && followedShopIds.includes(activeReel.shopId)
  );
  const displayedCommentCount = isActiveRealReel
    ? Math.max(comments.length, activeReel?.commentsCount ?? 0)
    : 0;

  // Reusable Comments UI (shared between mobile slide-up sheet & desktop right panel)
  const renderCommentsContent = (isSheet: boolean) => (
    <div className="flex flex-col h-full bg-white text-[#222222]">
      {/* Comments Header */}
      <div className="px-4 py-3 border-b border-[#EFEFEF] flex items-center justify-between gap-2 shrink-0">
        <span className="text-xs font-bold uppercase tracking-wider text-[#767676]">
          Studio Discussion
        </span>
        <span className="text-sm font-bold text-[#222222] tabular-nums">
          {displayedCommentCount} {displayedCommentCount === 1 ? 'comment' : 'comments'}
        </span>
        {isSheet ? (
          <button
            type="button"
            onClick={() => setCommentsSheetOpen(false)}
            aria-label="Close comments"
            className="p-1.5 rounded-full hover:bg-[#F4F4F4] text-[#222222] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <span className="w-6" />
        )}
      </div>

      {/* Comments List */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
        {!isActiveRealReel ? (
          <div className="py-10 text-center space-y-2.5">
            <Video className="w-7 h-7 text-[#F1641E] mx-auto" />
            <p className="text-sm font-semibold text-[#222222]">Product Showcase Clip</p>
            <p className="text-xs text-[#595959] max-w-xs mx-auto leading-relaxed">
              Published directly from a product listing gallery. Publish an Afro Reel to enable live replies and stickers.
            </p>
          </div>
        ) : commentsLoading ? (
          <p className="text-xs text-[#767676] text-center py-8">Loading conversation...</p>
        ) : comments.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <MessageCircle className="w-8 h-8 text-[#D4D4D4] mx-auto" />
            <p className="text-sm font-semibold text-[#222222]">No comments yet</p>
            <p className="text-xs text-[#595959]">
              Drop a cute sticker, @mention a studio, or ask about the files!
            </p>
          </div>
        ) : (
          comments.map((c) => {
            const isLikedCmt = likedCommentIds.includes(c.id);
            const isCreator = activeReel && c.authorUid === activeReel.ownerUid;
            const canDelete =
              currentUserUid &&
              (currentUserUid === c.authorUid || currentUserUid === activeReel?.ownerUid);

            return (
              <div key={c.id} className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-full overflow-hidden bg-[#222222] text-white flex items-center justify-center text-xs font-bold shrink-0">
                  {c.authorAvatarUrl ? (
                    <img
                      src={c.authorAvatarUrl}
                      alt={c.authorName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    c.authorName.charAt(0).toUpperCase()
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-semibold text-[#595959]">
                      @{c.authorHandle}
                    </span>
                    {isCreator && (
                      <span className="text-[10px] font-bold text-[#FE2C55] bg-[#FE2C55]/10 px-1.5 py-0.5 rounded">
                        Creator
                      </span>
                    )}
                    {c.replyToHandle && (
                      <span className="text-[11px] text-[#767676]">
                        ▸ @{c.replyToHandle}
                      </span>
                    )}
                  </div>

                  {c.text && (
                    <p className="text-[13px] text-[#222222] leading-snug break-words">
                      {renderCaptionWithMentions(c.text)}
                    </p>
                  )}

                  {c.stickerId && (
                    <div className="pt-0.5">
                      <CreatorStickerArt stickerId={c.stickerId} size="md" />
                    </div>
                  )}

                  <div className="flex items-center gap-3 text-[11px] text-[#767676] pt-0.5">
                    <span>{c.createdAt}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setReplyTarget(c);
                        setCommentText((prev) =>
                          prev.startsWith(`@${c.authorHandle}`) ? prev : prev
                        );
                        commentInputRef.current?.focus();
                      }}
                      className="font-semibold hover:text-[#222222] cursor-pointer"
                    >
                      Reply
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteComment(c)}
                        className="text-red-500 hover:underline cursor-pointer"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => activeReel && onToggleLikeComment(activeReel.id, c)}
                  className="flex flex-col items-center gap-0.5 pt-1 text-[#767676] hover:text-[#FE2C55] shrink-0 cursor-pointer"
                  aria-label="Like comment"
                >
                  <Heart
                    className={`w-4 h-4 ${
                      isLikedCmt ? 'fill-[#FE2C55] text-[#FE2C55]' : ''
                    }`}
                  />
                  {c.likesCount > 0 && (
                    <span className="text-[10px] font-semibold tabular-nums">
                      {c.likesCount}
                    </span>
                  )}
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Bottom Studio Composer (Emojis, Stickers, @Mentions, Input) */}
      {isActiveRealReel && (
        activeReel?.allowComments === false ? (
          <div className="border-t border-[#EFEFEF] bg-[#FAFAFA] px-4 py-3 text-center text-xs font-medium text-[#767676] shrink-0">
            Comments are turned off for this reel
          </div>
        ) : (
        <div className="border-t border-[#EFEFEF] bg-white p-3 space-y-2 shrink-0 relative">
          {/* Live @mention Autocomplete Popover */}
          {mentionCandidates.length > 0 && (
            <div className="absolute bottom-full left-3 right-3 mb-2 bg-white border border-[#E5E5E5] rounded-2xl shadow-xl p-1.5 max-h-44 overflow-y-auto z-20">
              <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#767676]">
                Mention a Creator Studio
              </p>
              {mentionCandidates.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => insertMentionHandle(s.slug)}
                  className="w-full px-2.5 py-2 rounded-xl hover:bg-[#FAF3E8] flex items-center gap-2.5 text-left cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-full overflow-hidden bg-[#222222] text-white flex items-center justify-center text-[11px] font-bold shrink-0">
                    {s.avatarUrl ? (
                      <img src={s.avatarUrl} alt="" className="w-full h-full object-cover" />
                    ) : (
                      s.name.charAt(0).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#222222] truncate">{s.name}</p>
                    <p className="text-[11px] text-[#595959] truncate">@{s.slug}</p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Reply Indicator */}
          {replyTarget && (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#FAF3E8] text-xs">
              <span className="text-[#4A4A4A] truncate">
                Replying to <strong className="text-[#222222]">@{replyTarget.authorHandle}</strong>
              </span>
              <button
                type="button"
                onClick={() => setReplyTarget(null)}
                className="text-[#595959] hover:text-[#222222] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Cute Creator Sticker Picker Tray */}
          {stickerTrayOpen && (
            <div className="p-2.5 rounded-2xl bg-[#FAFAFA] border border-[#EAEAEA] grid grid-cols-4 gap-2">
              {CREATOR_STICKERS.map((st) => {
                const chosen = selectedStickerId === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      if (!commentText.trim()) {
                        void handleSendComment(undefined, st.id);
                      } else {
                        setSelectedStickerId(chosen ? null : st.id);
                        setStickerTrayOpen(false);
                      }
                    }}
                    className={`flex flex-col items-center justify-center p-1 rounded-xl transition-transform hover:scale-105 cursor-pointer ${
                      chosen ? 'ring-2 ring-[#F1641E]' : ''
                    }`}
                  >
                    <CreatorStickerArt stickerId={st.id} size="sm" />
                  </button>
                );
              })}
            </div>
          )}

          {/* Selected Sticker Preview */}
          {selectedStickerId && (
            <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[#FAF8F5] border border-[#E5E5E5]">
              <div className="flex items-center gap-2">
                <CreatorStickerArt stickerId={selectedStickerId} size="sm" />
                <span className="text-xs font-medium text-[#595959]">Sticker attached</span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStickerId(null)}
                className="p-1 text-[#767676] hover:text-[#222222] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Quick Emoji Strip */}
          <div className="flex items-center justify-between gap-1 overflow-x-auto no-scrollbar pb-0.5">
            {QUICK_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => {
                  setCommentText((prev) => `${prev}${em}`);
                  commentInputRef.current?.focus();
                }}
                className="w-8 h-8 rounded-full hover:bg-[#F4F4F4] flex items-center justify-center text-base shrink-0 cursor-pointer"
              >
                {em}
              </button>
            ))}
          </div>

          {/* Input Row */}
          <form onSubmit={(e) => void handleSendComment(e)} className="flex items-center gap-2">
            <div className="flex-1 flex items-center gap-1.5 bg-[#F4F4F4] rounded-full px-3.5 py-2 border border-transparent focus-within:border-[#222222] focus-within:bg-white transition-colors">
              <input
                ref={commentInputRef}
                type="text"
                maxLength={500}
                value={commentText}
                onChange={(e) => handleCommentTextChange(e.target.value)}
                placeholder={
                  replyTarget
                    ? `Reply to @${replyTarget.authorHandle}...`
                    : 'Add comment, @mention or sticker...'
                }
                className="flex-1 text-sm bg-transparent text-[#222222] placeholder:text-[#767676] focus:outline-none min-w-0"
              />
              <button
                type="button"
                onClick={() => {
                  setCommentText((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}@`);
                  setMentionQuery('');
                  commentInputRef.current?.focus();
                }}
                aria-label="Mention a studio"
                className="p-1 text-[#595959] hover:text-[#F1641E] cursor-pointer"
              >
                <AtSign className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setStickerTrayOpen((v) => !v)}
                aria-label="Open cute stickers"
                className={`p-1 rounded-full transition-colors cursor-pointer ${
                  stickerTrayOpen || selectedStickerId
                    ? 'text-[#F1641E]'
                    : 'text-[#595959] hover:text-[#F1641E]'
                }`}
              >
                <Sticker className="w-4 h-4" />
              </button>
            </div>
            <button
              type="submit"
              disabled={submittingComment || (!commentText.trim() && !selectedStickerId)}
              aria-label="Send comment"
              className="w-10 h-10 rounded-full bg-[#FE2C55] hover:bg-[#E02449] disabled:opacity-40 text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
        )
      )}
    </div>
  );

  return (
    <div className="fixed inset-0 z-30 bg-black text-white flex flex-col overflow-hidden">
      {/* Minimal Translucent Top Navigation Overlay */}
      <header className="absolute top-0 inset-x-0 z-40 px-3 sm:px-6 pt-3 pb-2 flex flex-col gap-2 bg-gradient-to-b from-black/75 via-black/30 to-transparent pointer-events-none">
        <div className="h-11 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to marketplace"
              className="w-10 h-10 rounded-full bg-black/30 hover:bg-black/50 backdrop-blur-sm flex items-center justify-center text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? 'Unmute reels' : 'Mute reels'}
              className="w-10 h-10 rounded-full bg-black/30 hover:bg-black/50 backdrop-blur-sm flex items-center justify-center text-white transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>

          {/* Centered Clean Single-Row Tabs: Shop Reels | Following | For You */}
          <div className="flex items-center gap-5 sm:gap-7 pointer-events-auto">
            <button
              type="button"
              onClick={() => setFeedTab('products')}
              className={`relative py-2 text-[14px] sm:text-[15px] font-semibold tracking-tight transition-opacity whitespace-nowrap cursor-pointer ${
                feedTab === 'products'
                  ? 'text-white drop-shadow'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              Shop Reels
              {feedTab === 'products' && (
                <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-5 h-[2.5px] rounded-full bg-white" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setFeedTab('following')}
              className={`relative py-2 text-[14px] sm:text-[15px] font-semibold tracking-tight transition-opacity whitespace-nowrap cursor-pointer ${
                feedTab === 'following'
                  ? 'text-white drop-shadow'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              Following
              {feedTab === 'following' && (
                <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-5 h-[2.5px] rounded-full bg-white" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setFeedTab('for_you')}
              className={`relative py-2 text-[14px] sm:text-[15px] font-semibold tracking-tight transition-opacity whitespace-nowrap cursor-pointer ${
                feedTab === 'for_you'
                  ? 'text-white drop-shadow'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              For You
              {feedTab === 'for_you' && (
                <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-5 h-[2.5px] rounded-full bg-white" />
              )}
            </button>
          </div>

          {/* Right Controls: Refresh Feed, Search Toggle, Desktop Create CTA */}
          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              onClick={() => void loadYouTubeReels({ refresh: true })}
              disabled={ytLoading}
              aria-label="Load fresh HD reels"
              title="Refresh feed with new HD reels"
              className="w-10 h-10 rounded-full bg-black/30 hover:bg-black/50 backdrop-blur-sm flex items-center justify-center text-white transition-colors disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${ytLoading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => {
                setSearchOpen((v) => !v);
                if (searchOpen) setReelSearchQuery('');
              }}
              aria-label="Search reels"
              className="w-10 h-10 rounded-full bg-black/30 hover:bg-black/50 backdrop-blur-sm flex items-center justify-center text-white transition-colors cursor-pointer"
            >
              {searchOpen ? <X className="w-5 h-5" /> : <Search className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={onOpenCreatorModal}
              className="hidden lg:inline-flex h-10 px-4 rounded-full bg-[#F1641E] hover:bg-[#D9531E] text-white text-xs font-bold items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-lg transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Create</span>
            </button>
          </div>
        </div>

        {/* Inline Reel Search Bar (when Search toggled) */}
        {searchOpen && (
          <div className="max-w-md mx-auto w-full flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/75 border border-white/20 backdrop-blur-md pointer-events-auto">
            <Search className="w-4 h-4 text-white/60 shrink-0" />
            <input
              type="text"
              autoFocus
              value={reelSearchQuery}
              onChange={(ev) => setReelSearchQuery(ev.target.value)}
              placeholder="Search products, AI & tech reels..."
              className="flex-1 bg-transparent text-xs text-white placeholder:text-white/50 focus:outline-none min-w-0"
            />
            {reelSearchQuery && (
              <button
                type="button"
                onClick={() => setReelSearchQuery('')}
                className="text-white/70 hover:text-white text-[11px] font-semibold cursor-pointer"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate({ type: 'explore' })}
              className="px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 text-[11px] font-semibold text-white whitespace-nowrap cursor-pointer"
            >
              Shop All
            </button>
          </div>
        )}
      </header>

      {feedReels.length === 0 ? (
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-3xl bg-[#141416] border border-white/10 p-8 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-[#F1641E]/15 text-[#F1641E] flex items-center justify-center mx-auto">
              {feedTab === 'for_you' && ytLoading ? (
                <Loader2 className="w-7 h-7 animate-spin" />
              ) : (
                <Video className="w-7 h-7" />
              )}
            </div>
            <h2 className="font-display text-2xl font-semibold text-white">
              {reelSearchQuery
                ? 'No matching reels'
                : feedTab === 'for_you' && ytLoading
                ? 'Loading Afro Digitals Reels...'
                : feedTab === 'products'
                ? 'No product showcase reels yet'
                : feedTab === 'following'
                ? 'No Reels from followed studios yet'
                : 'Be the first creator on Afro Reels'}
            </h2>
            <p className="text-sm text-white/70 leading-relaxed">
              {reelSearchQuery
                ? 'Try clearing your search filter or jump into the marketplace.'
                : feedTab === 'products'
                ? 'Upload a digital product with a preview clip or film a reel to showcase items right here.'
                : feedTab === 'following'
                ? 'Follow any studio or creator to fill this feed with their latest digital drops.'
                : 'Record a product preview clip or upload a reel and tag your digital products.'}
            </p>
            <div className="flex items-center justify-center gap-2.5 flex-wrap">
              {reelSearchQuery ? (
                <button
                  type="button"
                  onClick={() => setReelSearchQuery('')}
                  className="px-6 py-2.5 rounded-full bg-white text-[#111111] text-sm font-semibold cursor-pointer"
                >
                  Reset Search
                </button>
              ) : (
                <>
                  {(feedTab === 'following' || feedTab === 'products') && (
                    <button
                      type="button"
                      onClick={() => setFeedTab('for_you')}
                      className="px-5 py-2.5 rounded-full bg-white text-[#111111] text-sm font-semibold cursor-pointer"
                    >
                      Watch For You
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onOpenCreatorModal}
                    className="px-6 py-2.5 rounded-full bg-[#F1641E] hover:bg-[#D9531E] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create Reel</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 w-full lg:max-w-[1160px] lg:mx-auto lg:pt-20 lg:pb-8 lg:px-6 grid grid-cols-1 lg:grid-cols-[minmax(0,440px)_400px] lg:justify-center lg:gap-6">
          {/* Full-Bleed Vertical Snap Video Stage */}
          <div className="relative flex items-center justify-center h-full min-h-0">
            <div
              ref={containerRef}
              onScroll={handleScroll}
              className="w-full h-full lg:h-[calc(100vh-112px)] lg:max-h-[780px] lg:rounded-3xl lg:border lg:border-white/10 overflow-y-auto snap-y snap-mandatory no-scrollbar bg-black"
            >
              {feedReels.map((reel, idx) => {
                const isCurrent = idx === safeIndex;
                const shouldMount = Math.abs(idx - safeIndex) <= 1;
                const isYouTube = reel.source === 'youtube' && Boolean(reel.youtubeVideoId);
                const linkedProduct = reel.productId ? productMap.get(reel.productId) : undefined;
                const linkedShop = reel.shopId ? shopMap.get(reel.shopId) : undefined;
                const priced = linkedProduct
                  ? getEffectiveProductPrice(linkedProduct, linkedShop, { currency })
                  : null;
                const matchedStoreProduct =
                  !linkedProduct && isYouTube ? findMatchingStoreProduct(reel, products) : undefined;
                const matchedShop = matchedStoreProduct
                  ? shopMap.get(matchedStoreProduct.shopId)
                  : undefined;
                const matchedPriced = matchedStoreProduct
                  ? getEffectiveProductPrice(matchedStoreProduct, matchedShop, { currency })
                  : null;
                const suggestedCategory = inferStoreCategoryFromReel(reel);
                const isLiked = isYouTube
                  ? likedLearningIds.includes(reel.id)
                  : likedReelIds.includes(reel.id);
                const isProductFav = isYouTube
                  ? savedLearningIds.includes(reel.id)
                  : linkedProduct
                  ? favorites.includes(linkedProduct.id)
                  : false;
                const isFollowed = Boolean(reel.shopId && followedShopIds.includes(reel.shopId));
                const isReposted = repostedIds.includes(reel.id);
                const isCaptionExpanded = Boolean(expandedCaptions[reel.id]);
                const isReal = !reel.id.startsWith('showcase-') && !isYouTube;
                const reelCommentsCount = isCurrent
                  ? Math.max(comments.length, reel.commentsCount ?? 0)
                  : reel.commentsCount ?? 0;

                return (
                  <section
                    key={reel.id}
                    className="relative w-full h-full lg:h-[calc(100vh-112px)] lg:max-h-[780px] snap-start flex items-center justify-center bg-black overflow-hidden"
                  >
                    {isYouTube && reel.youtubeVideoId ? (
                      <YouTubeReelEmbedPlayer
                        videoId={reel.youtubeVideoId}
                        title={reel.caption}
                        posterUrl={reel.posterUrl}
                        active={isCurrent}
                        shouldMount={shouldMount}
                        isVertical={reel.isVertical !== false}
                        muted={muted}
                        paused={(paused && isCurrent) || creatorOpen}
                        showHeartBurst={heartBurstReelId === reel.id}
                        onTogglePause={() => setPaused((p) => !p)}
                        onDoubleTapLike={() => handleDoubleTapLike(reel, true)}
                        onSkipNext={
                          idx < feedReels.length - 1 ? () => scrollToIndex(idx + 1) : undefined
                        }
                      />
                    ) : (
                      <ReelVideoPlayer
                        videoUrl={reel.videoUrl}
                        posterUrl={reel.posterUrl}
                        active={isCurrent}
                        muted={muted}
                        paused={(paused && isCurrent) || creatorOpen}
                        dataSaverMode={platformPrefs.dataSaverMode}
                        showHeartBurst={heartBurstReelId === reel.id}
                        onTogglePause={() => setPaused((p) => !p)}
                        onDoubleTapLike={() => handleDoubleTapLike(reel, false)}
                        onForceMute={() => setMuted(true)}
                      />
                    )}

                    {/* Clean Bottom Scrim, Editorial Metadata & Unboxed Right Action Rail */}
                    <div className="absolute inset-x-0 bottom-0 pt-24 pb-4 px-3.5 sm:px-5 bg-gradient-to-t from-black/85 via-black/35 to-transparent pointer-events-none flex items-end justify-between gap-3">
                      {/* Bottom-Left: Creator Metadata, Title/Caption, Single Shoppable Anchor */}
                      <div className="min-w-0 flex-1 space-y-2 pointer-events-auto">
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap max-w-full">
                            <button
                              type="button"
                              onClick={() => {
                                if (isYouTube) {
                                  if (window.innerWidth < 1024) {
                                    setCommentsSheetOpen(true);
                                  } else {
                                    setDesktopSideTab('product');
                                  }
                                } else if (reel.shopId) {
                                  onNavigate({ type: 'profile', shopId: reel.shopId });
                                }
                              }}
                              className="text-left cursor-pointer group flex items-baseline gap-1.5 max-w-full"
                            >
                              <span className="text-[15px] font-bold text-white drop-shadow group-hover:underline truncate">
                                {reel.creatorName}
                              </span>
                              <span className="text-[11px] font-medium text-white/75 truncate">
                                @{reel.creatorHandle}
                              </span>
                            </button>
                            {reel.location && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-white/80 drop-shadow">
                                <span aria-hidden="true">·</span>
                                <MapPin className="w-3 h-3 text-[#F5C27A] shrink-0" />
                                <span className="truncate max-w-[130px]">{reel.location}</span>
                              </span>
                            )}
                          </div>

                          {reel.title && (
                            <p className="mt-1 text-sm font-bold text-white leading-snug drop-shadow line-clamp-1">
                              {reel.title}
                            </p>
                          )}

                          <div className="mt-0.5 text-[13px] sm:text-sm text-white/95 leading-snug drop-shadow">
                            <p className={isCaptionExpanded ? '' : 'line-clamp-2'}>
                              {renderCaptionWithMentions(reel.caption)}
                            </p>
                            {reel.caption.length > 72 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedCaptions((prev) => ({
                                    ...prev,
                                    [reel.id]: !prev[reel.id],
                                  }))
                                }
                                className="text-xs font-bold text-white/85 hover:text-white mt-0.5 cursor-pointer"
                              >
                                {isCaptionExpanded ? 'less' : '...more'}
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Single Shoppable Product Card OR Quiet Unboxed Action */}
                        {linkedProduct && priced ? (
                          <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-black/65 border border-white/15 backdrop-blur-md max-w-[310px]">
                            <button
                              type="button"
                              onClick={() =>
                                onNavigate({ type: 'product', productId: linkedProduct.id })
                              }
                              className="flex items-center gap-2 min-w-0 text-left flex-1 cursor-pointer"
                            >
                              <div className="w-9 h-9 rounded-lg overflow-hidden bg-white shrink-0">
                                <ArtworkPreview
                                  imageUrl={linkedProduct.imageUrl}
                                  artworkTheme={linkedProduct.artworkTheme}
                                  title={linkedProduct.title}
                                />
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-white truncate">
                                  {linkedProduct.title}
                                </p>
                                <p className="text-xs font-bold text-[#FDE047] tabular-nums">
                                  {formatCurrency(priced.unitPrice, currency)}
                                </p>
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() => onAddToCart(linkedProduct)}
                              className="px-3 py-1.5 rounded-full bg-[#F1641E] hover:bg-[#D9531E] text-white text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Get It
                            </button>
                          </div>
                        ) : isYouTube && matchedStoreProduct && matchedPriced ? (
                          <div className="flex items-center justify-between gap-2 p-2 rounded-xl bg-black/65 border border-white/15 backdrop-blur-md max-w-[310px]">
                            <button
                              type="button"
                              onClick={() =>
                                onNavigate({ type: 'product', productId: matchedStoreProduct.id })
                              }
                              className="flex items-center gap-2 min-w-0 text-left flex-1 cursor-pointer"
                            >
                              <div className="w-8 h-8 rounded-lg overflow-hidden bg-white shrink-0">
                                <ArtworkPreview
                                  imageUrl={matchedStoreProduct.imageUrl}
                                  artworkTheme={matchedStoreProduct.artworkTheme}
                                  title={matchedStoreProduct.title}
                                />
                              </div>
                              <div className="min-w-0">
                                <p className="text-[10px] font-semibold text-white/75 truncate">
                                  {matchedStoreProduct.category}
                                </p>
                                <p className="text-xs font-semibold text-white truncate">
                                  {matchedStoreProduct.title} ·{' '}
                                  <span className="text-[#FDE047] tabular-nums">
                                    {formatCurrency(matchedPriced.unitPrice, currency)}
                                  </span>
                                </p>
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() => onAddToCart(matchedStoreProduct)}
                              className="px-3 py-1.5 rounded-full bg-[#F1641E] hover:bg-[#D9531E] text-white text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Get It
                            </button>
                          </div>
                        ) : isYouTube ? (
                          <button
                            type="button"
                            onClick={() => onNavigate({ type: 'explore' })}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-white/90 hover:text-white hover:underline drop-shadow cursor-pointer"
                          >
                            <span>Explore {suggestedCategory}</span>
                            <ArrowUpRight className="w-3.5 h-3.5 text-[#F5C27A]" />
                          </button>
                        ) : (
                          <p className="text-xs font-medium text-white/80 drop-shadow truncate">
                            Original Studio · {reel.creatorName}
                          </p>
                        )}
                      </div>

                      {/* Right-Side Clean Action Rail (Unboxed Icons + 44px Hitboxes) */}
                      <div className="flex flex-col items-center gap-3.5 pointer-events-auto pb-0.5 shrink-0">
                        {/* Creator Avatar with Bottom '+' Follow Badge */}
                        <div className="relative mb-1">
                          <button
                            type="button"
                            onClick={() => {
                              if (isYouTube) {
                                if (window.innerWidth < 1024) {
                                  setCommentsSheetOpen(true);
                                } else {
                                  setDesktopSideTab('product');
                                }
                              } else if (reel.shopId) {
                                onNavigate({ type: 'profile', shopId: reel.shopId });
                              }
                            }}
                            className="w-11 h-11 rounded-full overflow-hidden border-2 border-white bg-[#222222] flex items-center justify-center text-sm font-bold cursor-pointer shadow-lg"
                            aria-label={`Open ${reel.creatorName}`}
                          >
                            {reel.creatorAvatarUrl ? (
                              <img
                                src={reel.creatorAvatarUrl}
                                alt={reel.creatorName}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              reel.creatorName.charAt(0).toUpperCase()
                            )}
                          </button>
                          {reel.shopId && !isYouTube && (
                            <button
                              type="button"
                              onClick={() => onToggleFollowShop(reel.shopId!)}
                              aria-label={
                                isFollowed
                                  ? `Following ${reel.creatorName}`
                                  : `Follow ${reel.creatorName}`
                              }
                              className={`absolute -bottom-2 left-1/2 -translate-x-1/2 w-5 h-5 rounded-full text-white flex items-center justify-center shadow cursor-pointer ${
                                isFollowed ? 'bg-[#1F5E45]' : 'bg-[#FE2C55]'
                              }`}
                            >
                              {isFollowed ? (
                                <Check className="w-3 h-3 stroke-[2.5]" />
                              ) : (
                                <Plus className="w-3 h-3 stroke-[2.8]" />
                              )}
                            </button>
                          )}
                        </div>

                        {/* Heart / Like */}
                        {(isReal || isYouTube) && (
                          <button
                            type="button"
                            onClick={() => {
                              if (isYouTube) {
                                setLikedLearningIds((prev) =>
                                  prev.includes(reel.id)
                                    ? prev.filter((id) => id !== reel.id)
                                    : [...prev, reel.id]
                                );
                              } else {
                                onToggleLikeReel(reel);
                              }
                            }}
                            className="min-w-[44px] flex flex-col items-center gap-0.5 cursor-pointer"
                          >
                            <Heart
                              className={`w-7 h-7 transition-transform active:scale-125 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)] ${
                                isLiked
                                  ? 'fill-[#FE2C55] text-[#FE2C55]'
                                  : 'fill-white/95 text-white'
                              }`}
                            />
                            <span className="text-[11px] font-semibold tabular-nums drop-shadow">
                              {reel.likesCount + (isYouTube && isLiked ? 1 : 0)}
                            </span>
                          </button>
                        )}

                        {/* Comments / Details */}
                        <button
                          type="button"
                          onClick={() => {
                            if (window.innerWidth < 1024) {
                              setCommentsSheetOpen(true);
                            } else {
                              setDesktopSideTab(isYouTube ? 'product' : 'comments');
                              if (!isYouTube) commentInputRef.current?.focus();
                            }
                          }}
                          className="min-w-[44px] flex flex-col items-center gap-0.5 cursor-pointer"
                        >
                          {isYouTube ? (
                            <FileText className="w-6 h-6 text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]" />
                          ) : (
                            <MessageCircle className="w-7 h-7 text-white fill-white/95 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]" />
                          )}
                          <span className="text-[11px] font-semibold tabular-nums drop-shadow">
                            {isYouTube ? 'Details' : reelCommentsCount}
                          </span>
                        </button>

                        {/* Bookmark / Save */}
                        {(linkedProduct || isYouTube) && (
                          <button
                            type="button"
                            onClick={() => {
                              if (isYouTube) {
                                toggleSaveLearningReel(reel.id);
                              } else if (linkedProduct) {
                                onToggleFavoriteProduct(linkedProduct.id);
                              }
                            }}
                            className="min-w-[44px] flex flex-col items-center gap-0.5 cursor-pointer"
                          >
                            <Bookmark
                              className={`w-7 h-7 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)] ${
                                isProductFav
                                  ? 'fill-[#FACC15] text-[#FACC15]'
                                  : 'fill-white/95 text-white'
                              }`}
                            />
                            <span className="text-[11px] font-semibold drop-shadow">
                              {isProductFav ? 'Saved' : 'Save'}
                            </span>
                          </button>
                        )}

                        {/* Repost */}
                        <button
                          type="button"
                          onClick={() => toggleRepostReel(reel.id)}
                          aria-label={isReposted ? 'Remove repost' : 'Repost reel'}
                          className="min-w-[44px] flex flex-col items-center gap-0.5 cursor-pointer"
                        >
                          <Repeat2
                            className={`w-6 h-6 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)] ${
                              isReposted ? 'text-[#4ADE80]' : 'text-white'
                            }`}
                          />
                          <span className="text-[11px] font-semibold drop-shadow">
                            {isReposted ? 'Reposted' : 'Repost'}
                          </span>
                        </button>

                        {/* Share */}
                        <button
                          type="button"
                          onClick={() => handleShare(reel)}
                          className="min-w-[44px] flex flex-col items-center gap-0.5 cursor-pointer"
                        >
                          <Share2 className="w-6 h-6 text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]" />
                          <span className="text-[11px] font-semibold drop-shadow">
                            {sharedId === reel.id ? 'Copied' : 'Share'}
                          </span>
                        </button>

                        {/* Delete (Owner only) */}
                        {currentUserUid === reel.ownerUid && isReal && (
                          <button
                            type="button"
                            onClick={() => onDeleteReel(reel.id)}
                            aria-label="Delete reel"
                            className="w-10 h-10 flex items-center justify-center text-red-300 hover:text-red-200 drop-shadow cursor-pointer"
                          >
                            <Trash2 className="w-5 h-5" />
                          </button>
                        )}

                        {/* Studio Disc */}
                        <button
                          type="button"
                          onClick={() => {
                            if (isYouTube) {
                              if (matchedStoreProduct) {
                                onNavigate({ type: 'product', productId: matchedStoreProduct.id });
                              } else {
                                onNavigate({ type: 'explore' });
                              }
                            } else if (linkedProduct) {
                              onNavigate({ type: 'product', productId: linkedProduct.id });
                            } else if (reel.shopId) {
                              onNavigate({ type: 'shop', shopId: reel.shopId });
                            }
                          }}
                          aria-label="Open featured asset"
                          className={`w-10 h-10 rounded-full bg-[#161618] border-[5px] border-[#2C2C30] flex items-center justify-center shadow-lg cursor-pointer ${
                            isCurrent && !paused ? 'animate-spin' : ''
                          }`}
                          style={{ animationDuration: '6s' }}
                        >
                          <span className="w-2.5 h-2.5 rounded-full bg-[#F5C27A]" />
                        </button>
                      </div>
                    </div>
                  </section>
                );
              })}
            </div>

            {/* Desktop Vertical Stepper */}
            <div className="hidden lg:flex flex-col gap-2 ml-3">
              <button
                type="button"
                disabled={safeIndex === 0}
                onClick={() => scrollToIndex(safeIndex - 1)}
                aria-label="Previous reel"
                className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 flex items-center justify-center text-white cursor-pointer"
              >
                <ChevronUp className="w-5 h-5" />
              </button>
              <span className="text-[11px] text-center text-white/60 tabular-nums">
                {safeIndex + 1}/{feedReels.length}
              </span>
              <button
                type="button"
                disabled={safeIndex >= feedReels.length - 1}
                onClick={() => scrollToIndex(safeIndex + 1)}
                aria-label="Next reel"
                className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30 flex items-center justify-center text-white cursor-pointer"
              >
                <ChevronDown className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Desktop Right Panel: Learning Brief for YouTube Reels OR Comments + Tagged Product for Studio Reels */}
          {activeReel && (
            <aside className="hidden lg:flex flex-col rounded-3xl bg-white text-[#222222] overflow-hidden shadow-2xl h-[calc(100vh-112px)] max-h-[780px]">
              {/* Top Creator Header & Tab Switch */}
              <div className="px-5 pt-4 pb-3 border-b border-[#EFEFEF] space-y-3 shrink-0">
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (isActiveYouTubeReel) {
                        onNavigate({ type: 'explore' });
                      } else if (activeReel.shopId) {
                        onNavigate({ type: 'shop', shopId: activeReel.shopId });
                      }
                    }}
                    className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
                  >
                    <div className="w-10 h-10 rounded-full overflow-hidden bg-[#222222] text-white flex items-center justify-center font-bold shrink-0">
                      {activeReel.creatorAvatarUrl ? (
                        <img
                          src={activeReel.creatorAvatarUrl}
                          alt={activeReel.creatorName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        activeReel.creatorName.charAt(0).toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#222222] truncate">
                        {activeReel.creatorName}
                      </p>
                      <p className="text-xs text-[#595959] truncate">@{activeReel.creatorHandle}</p>
                    </div>
                  </button>

                  {isActiveYouTubeReel ? (
                    <a
                      href={activeReel.externalUrl || activeReel.videoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-1.5 rounded-full bg-[#1C1C1F] hover:bg-black text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Source</span>
                    </a>
                  ) : activeReel.shopId ? (
                    <button
                      type="button"
                      onClick={() => onToggleFollowShop(activeReel.shopId!)}
                      className={`px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                        isActiveFollowed
                          ? 'bg-[#F4F4F4] text-[#222222]'
                          : 'bg-[#FE2C55] hover:bg-[#E02449] text-white'
                      }`}
                    >
                      {isActiveFollowed ? 'Following' : 'Follow'}
                    </button>
                  ) : null}
                </div>

                {!isActiveYouTubeReel ? (
                  <div className="flex items-center gap-6 border-t border-[#F4F4F4] pt-2.5 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setDesktopSideTab('comments')}
                      className={`pb-1 border-b-2 transition-colors cursor-pointer ${
                        desktopSideTab === 'comments'
                          ? 'border-[#222222] text-[#222222]'
                          : 'border-transparent text-[#767676] hover:text-[#222222]'
                      }`}
                    >
                      Comments ({displayedCommentCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setDesktopSideTab('product')}
                      className={`pb-1 border-b-2 transition-colors cursor-pointer ${
                        desktopSideTab === 'product'
                          ? 'border-[#F1641E] text-[#222222]'
                          : 'border-transparent text-[#767676] hover:text-[#222222]'
                      }`}
                    >
                      {activeLinkedProduct ? 'Featured Product' : 'Studio Info'}
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between border-t border-[#F4F4F4] pt-2.5 text-[11px] font-medium text-[#595959]">
                    <span className="font-semibold text-[#222222]">
                      {formatTopicLabel(activeReel.topic)}
                    </span>
                    <span className="tabular-nums">
                      {activeReel.viewsCount > 0
                        ? `${activeReel.viewsCount.toLocaleString()} views · ${activeReel.createdAt}`
                        : activeReel.createdAt}
                    </span>
                  </div>
                )}
              </div>

              {isActiveYouTubeReel ? (
                <div className="flex-1 overflow-y-auto p-5 space-y-5">
                  <p className="text-[15px] text-[#1A1A1A] leading-relaxed font-medium">
                    {activeReel.caption}
                  </p>

                  {activeMatchedProducts.length > 0 && (
                    <div className="rounded-2xl border border-[#EAE6DF] bg-[#FAF8F5] overflow-hidden">
                      <div className="px-4 py-2.5 border-b border-[#EAE6DF] flex items-center justify-between">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#595959]">
                          Related in Store
                        </p>
                        <button
                          type="button"
                          onClick={() => onNavigate({ type: 'explore' })}
                          className="text-[11px] font-semibold text-[#F1641E] hover:underline cursor-pointer"
                        >
                          See All
                        </button>
                      </div>
                      <div className="divide-y divide-[#EAE6DF]">
                        {activeMatchedProducts.map((item) => {
                          const itemShop = shopMap.get(item.shopId);
                          const itemPriced = getEffectiveProductPrice(item, itemShop, { currency });
                          return (
                            <div key={item.id} className="p-3.5 flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() =>
                                  onNavigate({ type: 'product', productId: item.id })
                                }
                                className="flex items-center gap-3 min-w-0 flex-1 text-left group cursor-pointer"
                              >
                                <div className="w-12 h-12 rounded-xl overflow-hidden bg-white border border-[#E5E5E5] shrink-0">
                                  <ArtworkPreview
                                    imageUrl={item.imageUrl}
                                    artworkTheme={item.artworkTheme}
                                    title={item.title}
                                  />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-semibold text-[#222222] group-hover:underline truncate">
                                    {item.title}
                                  </p>
                                  <p className="text-[11px] text-[#595959] truncate">
                                    {item.category}
                                  </p>
                                  <p className="text-xs font-bold text-[#F1641E] tabular-nums mt-0.5">
                                    {formatCurrency(itemPriced.unitPrice, currency)}
                                  </p>
                                </div>
                              </button>
                              <button
                                type="button"
                                onClick={() => onAddToCart(item)}
                                className="px-3 py-1.5 rounded-full bg-[#222222] hover:bg-black text-white text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                Add
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => toggleSaveLearningReel(activeReel.id)}
                      className="py-2.5 px-3 rounded-full border border-[#D4D4D4] hover:border-[#222222] text-xs font-semibold text-[#222222] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Bookmark
                        className={`w-3.5 h-3.5 ${
                          savedLearningIds.includes(activeReel.id)
                            ? 'fill-[#FACC15] text-[#FACC15]'
                            : ''
                        }`}
                      />
                      <span>{savedLearningIds.includes(activeReel.id) ? 'Saved' : 'Save Reel'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate({ type: 'sell' })}
                      className="py-2.5 px-3 rounded-full bg-[#F1641E] hover:bg-[#D9531E] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>List Product</span>
                    </button>
                  </div>
                </div>
              ) : desktopSideTab === 'comments' ? (
                <div className="flex-1 min-h-0">{renderCommentsContent(false)}</div>
              ) : (
                <div className="flex-1 overflow-y-auto p-5 space-y-5">
                  <p className="text-sm text-[#333333] leading-relaxed">
                    {renderCaptionWithMentions(activeReel.caption)}
                  </p>

                  {activeLinkedProduct && activePriced ? (
                    <div className="rounded-2xl bg-[#FAF8F5] border border-[#E5E5E5] p-4 space-y-3">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#F1641E]">
                        Shoppable Creation
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate({ type: 'product', productId: activeLinkedProduct.id })
                        }
                        className="w-full text-left flex items-center gap-3 group cursor-pointer"
                      >
                        <div className="w-20 h-20 rounded-xl overflow-hidden bg-white border border-[#E5E5E5] shrink-0">
                          <ArtworkPreview
                            imageUrl={activeLinkedProduct.imageUrl}
                            artworkTheme={activeLinkedProduct.artworkTheme}
                            title={activeLinkedProduct.title}
                          />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-sm font-semibold text-[#222222] group-hover:underline line-clamp-2">
                            {activeLinkedProduct.title}
                          </p>
                          <p className="text-xs text-[#595959] truncate">
                            {activeLinkedProduct.category} ·{' '}
                            {activeLinkedProduct.fileFormats.slice(0, 2).join(', ')}
                          </p>
                          <p className="text-base font-bold text-[#F1641E] tabular-nums">
                            {formatCurrency(activePriced.unitPrice, currency)}
                          </p>
                        </div>
                      </button>
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            onNavigate({ type: 'product', productId: activeLinkedProduct.id })
                          }
                          className="py-2.5 px-3 rounded-full border border-[#D4D4D4] hover:border-[#222222] text-xs font-semibold text-[#222222] text-center whitespace-nowrap cursor-pointer"
                        >
                          View Details
                        </button>
                        <button
                          type="button"
                          onClick={() => onAddToCart(activeLinkedProduct)}
                          className="py-2.5 px-3 rounded-full bg-[#F1641E] hover:bg-[#D9531E] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <ShoppingBag className="w-3.5 h-3.5" />
                          <span>Add to Bag</span>
                        </button>
                      </div>
                    </div>
                  ) : activeLinkedShop ? (
                    <div className="rounded-2xl bg-[#FAF8F5] border border-[#E5E5E5] p-4 space-y-3">
                      <p className="text-xs text-[#4A4A4A]">{activeLinkedShop.tagline}</p>
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate({ type: 'shop', shopId: activeLinkedShop.id })
                        }
                        className="w-full py-2.5 rounded-full bg-[#222222] text-white text-xs font-semibold cursor-pointer"
                      >
                        Visit {activeLinkedShop.name}
                      </button>
                    </div>
                  ) : null}

                  <div className="pt-2 text-xs text-[#767676] flex items-center justify-between">
                    <span className="tabular-nums">{activeReel.viewsCount} views</span>
                    <span>Instant digital download</span>
                  </div>
                </div>
              )}
            </aside>
          )}
        </div>
      )}

      {/* Sleek Black Mobile Bottom Dock Matching Full-Bleed Reels Stage */}
      <nav
        aria-label="Reels bottom navigation"
        className="lg:hidden h-14 bg-black border-t border-white/10 px-2 flex items-center justify-around shrink-0 z-40"
      >
        <button
          type="button"
          onClick={() => onNavigate({ type: 'home' })}
          className="flex flex-col items-center justify-center gap-0.5 min-w-[56px] text-white cursor-pointer"
        >
          <Home className="w-5 h-5" />
          <span className="text-[10px] font-medium">Home</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate({ type: 'explore' })}
          className="flex flex-col items-center justify-center gap-0.5 min-w-[56px] text-white/75 hover:text-white cursor-pointer"
        >
          <Compass className="w-5 h-5" />
          <span className="text-[10px] font-medium">Explore</span>
        </button>

        {/* Center Signature '+' Create Reel Button */}
        <button
          type="button"
          onClick={onOpenCreatorModal}
          aria-label="Create new Reel"
          className="relative flex items-center justify-center w-12 h-8 cursor-pointer active:scale-95 transition-transform"
        >
          <span
            aria-hidden="true"
            className="absolute inset-y-0 left-0 w-7 rounded-lg bg-[#1F5E45]"
          />
          <span
            aria-hidden="true"
            className="absolute inset-y-0 right-0 w-7 rounded-lg bg-[#F1641E]"
          />
          <span className="relative z-10 w-10 h-8 rounded-lg bg-white text-[#161823] flex items-center justify-center shadow-sm">
            <Plus className="w-5 h-5 stroke-[2.6]" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate({ type: 'notifications' })}
          className="relative flex flex-col items-center justify-center gap-0.5 min-w-[56px] text-white/75 hover:text-white cursor-pointer"
        >
          <Inbox className="w-5 h-5" />
          <span className="text-[10px] font-medium">Inbox</span>
          {unreadInboxCount > 0 && (
            <span className="absolute top-0 right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#FE2C55] text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
              {unreadInboxCount > 99 ? '99+' : unreadInboxCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => onNavigate({ type: 'profile' })}
          className="flex flex-col items-center justify-center gap-0.5 min-w-[56px] text-white/75 hover:text-white cursor-pointer"
        >
          <User className="w-5 h-5" />
          <span className="text-[10px] font-medium">Profile</span>
        </button>
      </nav>

      {/* Mobile Slide-Up Comments OR Clean Editorial Details Sheet */}
      {commentsSheetOpen && activeReel && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex flex-col justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={isActiveYouTubeReel ? 'Reel details' : 'Reel comments'}
        >
          <div
            className="fixed inset-0 bg-black/55"
            onClick={() => setCommentsSheetOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 h-[72dvh] max-h-[620px] rounded-t-3xl overflow-hidden shadow-2xl bg-white text-[#222222]">
            {isActiveYouTubeReel ? (
              <div className="flex flex-col h-full p-5 space-y-4 overflow-y-auto">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EFEFEF]">
                  <div>
                    <p className="text-sm font-bold text-[#222222]">{activeReel.creatorName}</p>
                    <p className="text-xs text-[#595959]">
                      @{activeReel.creatorHandle} · {formatTopicLabel(activeReel.topic)} ·{' '}
                      {activeReel.createdAt}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCommentsSheetOpen(false)}
                    aria-label="Close details"
                    className="w-9 h-9 rounded-full hover:bg-[#F4F4F4] flex items-center justify-center text-[#222222] cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <p className="text-sm text-[#1A1A1A] leading-relaxed font-medium">
                  {activeReel.caption}
                </p>

                {activeMatchedProducts.length > 0 && (
                  <div className="rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] divide-y divide-[#EAE6DF]">
                    <div className="px-4 py-2.5 flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#595959]">
                        Related in Store
                      </span>
                      <span className="text-[11px] text-[#767676]">
                        {activeSuggestedStoreCategory}
                      </span>
                    </div>
                    {activeMatchedProducts.map((item) => {
                      const itemShop = shopMap.get(item.shopId);
                      const itemPriced = getEffectiveProductPrice(item, itemShop, { currency });
                      return (
                        <div key={item.id} className="p-3.5 flex items-center gap-3">
                          <div className="w-12 h-12 rounded-xl overflow-hidden bg-white border border-[#E5E5E5] shrink-0">
                            <ArtworkPreview
                              imageUrl={item.imageUrl}
                              artworkTheme={item.artworkTheme}
                              title={item.title}
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-[#222222] truncate">
                              {item.title}
                            </p>
                            <p className="text-xs font-bold text-[#F1641E] tabular-nums">
                              {formatCurrency(itemPriced.unitPrice, currency)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setCommentsSheetOpen(false);
                              onNavigate({ type: 'product', productId: item.id });
                            }}
                            className="px-3 py-1.5 rounded-full bg-[#222222] text-white text-[11px] font-semibold cursor-pointer shrink-0"
                          >
                            View
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCommentsSheetOpen(false);
                      onNavigate({ type: 'explore' });
                    }}
                    className="py-3 px-4 rounded-full bg-[#1C1C1F] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>Browse Store</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCommentsSheetOpen(false);
                      onNavigate({ type: 'sell' });
                    }}
                    className="py-3 px-4 rounded-full bg-[#F1641E] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>List Product</span>
                  </button>
                </div>
              </div>
            ) : (
              renderCommentsContent(true)
            )}
          </div>
        </div>
      )}
    </div>
  );
};

interface YouTubeReelEmbedPlayerProps {
  videoId: string;
  title: string;
  posterUrl?: string;
  active: boolean;
  shouldMount: boolean;
  isVertical: boolean;
  muted: boolean;
  paused: boolean;
  showHeartBurst?: boolean;
  onTogglePause: () => void;
  onDoubleTapLike: () => void;
  onSkipNext?: () => void;
}

const YouTubeReelEmbedPlayer: React.FC<YouTubeReelEmbedPlayerProps> = ({
  videoId,
  title,
  posterUrl,
  active,
  shouldMount,
  isVertical,
  muted,
  paused,
  showHeartBurst = false,
  onTogglePause,
  onDoubleTapLike,
  onSkipNext,
}) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const tapTimerRef = useRef<number | null>(null);
  const lastTapRef = useRef(0);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [embedBlocked, setEmbedBlocked] = useState(false);
  const [posterSrc, setPosterSrc] = useState(posterUrl || '');

  useEffect(() => {
    setPosterSrc(posterUrl || '');
    setIframeLoaded(false);
    setEmbedBlocked(false);
  }, [posterUrl, videoId]);

  const sendPlayerCommand = (func: 'playVideo' | 'pauseVideo' | 'mute' | 'unMute') => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    try {
      win.postMessage(
        JSON.stringify({
          event: 'command',
          func,
          args: [],
        }),
        '*'
      );
    } catch {
      // Ignore cross-origin postMessage race prior to iframe ready
    }
  };

  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (typeof ev.data !== 'string' || !ev.data.includes('{')) return;
      if (ev.source !== iframeRef.current?.contentWindow) return;
      try {
        const payload = JSON.parse(ev.data) as { event?: string };
        if (payload.event === 'onError') {
          setEmbedBlocked(true);
        }
      } catch {
        // Ignore unrelated postMessage frames
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [videoId]);

  useEffect(() => {
    if (!iframeLoaded) return;
    sendPlayerCommand(muted ? 'mute' : 'unMute');
  }, [muted, iframeLoaded]);

  useEffect(() => {
    if (!iframeLoaded) return;
    if (active && !paused) {
      sendPlayerCommand(muted ? 'mute' : 'unMute');
      sendPlayerCommand('playVideo');
    } else {
      sendPlayerCommand('pauseVideo');
    }
  }, [active, paused, muted, iframeLoaded]);

  const initialSrc = useMemo(() => {
    const origin =
      typeof window !== 'undefined' && window.location.origin ? window.location.origin : '';
    const params = new URLSearchParams({
      enablejsapi: '1',
      playsinline: '1',
      rel: '0',
      modestbranding: '1',
      controls: '0',
      iv_load_policy: '3',
      vq: 'hd1080',
      loop: '1',
      playlist: videoId,
      autoplay: active && !paused ? '1' : '0',
      mute: muted ? '1' : '0',
    });
    if (origin) {
      params.set('origin', origin);
    }
    return `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?${params.toString()}`;
  }, [videoId]);

  const handleStageTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 260) {
      if (tapTimerRef.current !== null) {
        window.clearTimeout(tapTimerRef.current);
        tapTimerRef.current = null;
      }
      lastTapRef.current = 0;
      onDoubleTapLike();
      return;
    }
    lastTapRef.current = now;
    tapTimerRef.current = window.setTimeout(() => {
      tapTimerRef.current = null;
      onTogglePause();
    }, 220);
  };

  return (
    <div
      onClick={handleStageTap}
      className="relative w-full h-full flex items-center justify-center bg-[#09090B] overflow-hidden cursor-pointer select-none"
    >
      {/* Crisp HD Poster while stream initializes */}
      {posterSrc && (
        <img
          src={posterSrc}
          alt={title}
          onError={() => {
            const fallback = getNextYouTubePosterFallback(posterSrc);
            if (fallback) {
              setPosterSrc(fallback);
            } else {
              setPosterSrc('');
            }
          }}
          className={`absolute inset-0 w-full h-full transition-opacity duration-300 ${
            isVertical ? 'object-cover' : 'object-contain bg-[#09090B]'
          } ${iframeLoaded && !embedBlocked ? 'opacity-0 pointer-events-none' : 'opacity-95'}`}
        />
      )}

      {shouldMount && !embedBlocked && (
        <div
          className={
            isVertical
              ? 'relative h-full w-full flex items-center justify-center overflow-hidden pointer-events-none'
              : 'relative w-full aspect-video max-h-[68vh] overflow-hidden rounded-xl shadow-2xl pointer-events-none'
          }
        >
          <iframe
            ref={iframeRef}
            src={initialSrc}
            title={title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            onLoad={() => {
              setIframeLoaded(true);
              if (active && !paused) {
                sendPlayerCommand(muted ? 'mute' : 'unMute');
                sendPlayerCommand('playVideo');
              } else {
                sendPlayerCommand('pauseVideo');
              }
            }}
            className={
              isVertical
                ? 'h-full aspect-[9/16] min-w-full border-0 bg-black'
                : 'w-full h-full border-0 bg-black'
            }
          />
        </div>
      )}

      {embedBlocked && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/75 p-6 text-center z-20"
        >
          <p className="text-xs font-medium text-white/90 max-w-[240px] leading-relaxed">
            This external clip cannot embed right now.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setEmbedBlocked(false);
                setIframeLoaded(false);
              }}
              className="px-4 py-2 rounded-full bg-white text-[#111111] text-xs font-semibold cursor-pointer"
            >
              Retry
            </button>
            {onSkipNext && (
              <button
                type="button"
                onClick={onSkipNext}
                className="px-4 py-2 rounded-full bg-[#FE2C55] text-white text-xs font-semibold cursor-pointer"
              >
                Next Reel
              </button>
            )}
          </div>
        </div>
      )}

      {showHeartBurst && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
          <Heart className="w-24 h-24 fill-[#FE2C55] text-[#FE2C55] animate-ping opacity-90 drop-shadow-2xl" />
        </div>
      )}

      {/* Tap-to-Pause / Play Overlay Matching Native Reels */}
      {paused && !embedBlocked && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/25 pointer-events-none z-10">
          <span className="w-16 h-16 rounded-full bg-black/65 backdrop-blur-md flex items-center justify-center text-white shadow-lg ring-1 ring-white/20">
            <Play className="w-7 h-7 ml-0.5 fill-white" />
          </span>
        </div>
      )}
    </div>
  );
};

interface ReelVideoPlayerProps {
  videoUrl: string;
  posterUrl?: string;
  active: boolean;
  muted: boolean;
  paused: boolean;
  dataSaverMode?: boolean;
  showHeartBurst?: boolean;
  onTogglePause: () => void;
  onDoubleTapLike: () => void;
  onForceMute?: () => void;
}

const ReelVideoPlayer: React.FC<ReelVideoPlayerProps> = ({
  videoUrl,
  posterUrl,
  active,
  muted,
  paused,
  dataSaverMode = false,
  showHeartBurst = false,
  onTogglePause,
  onDoubleTapLike,
  onForceMute,
}) => {
  const tapTimerRef = useRef<number | null>(null);
  const lastTapRef = useRef(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const autoRetryRef = useRef(0);
  const [isBuffering, setIsBuffering] = useState(true);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [useNativeControls, setUseNativeControls] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    autoRetryRef.current = 0;
    setIsBuffering(true);
    setVideoError(false);
    setAutoplayBlocked(false);
    setUseNativeControls(false);
    setProgressPct(0);
  }, [videoUrl, reloadNonce]);

  const attemptPlay = (vid: HTMLVideoElement, preferMuted: boolean) => {
    vid.muted = preferMuted;
    const playPromise = vid.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          setAutoplayBlocked(false);
          setIsBuffering(false);
        })
        .catch((err: unknown) => {
          const name = err instanceof Error ? err.name : '';
          // Ignore harmless interruption when active reel changes rapidly
          if (name === 'AbortError') return;
          if (!vid.muted) {
            vid.muted = true;
            onForceMute?.();
            vid
              .play()
              .then(() => {
                setAutoplayBlocked(false);
                setIsBuffering(false);
              })
              .catch(() => setAutoplayBlocked(true));
          } else {
            setAutoplayBlocked(true);
            setIsBuffering(false);
          }
        });
    }
  };

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.muted = muted;
    if (active && !paused && !videoError) {
      attemptPlay(vid, muted);
    } else {
      vid.pause();
    }
  }, [active, muted, paused, videoUrl, videoError, reloadNonce]);

  const handleSingleClickAction = () => {
    const vid = videoRef.current;
    if (videoError) {
      setVideoError(false);
      setIsBuffering(true);
      setReloadNonce((n) => n + 1);
      return;
    }
    if (!vid) {
      onTogglePause();
      return;
    }

    // Synchronous user-gesture playback unlock: works across mobile Safari, Chrome & Opera
    if (vid.paused || paused || autoplayBlocked) {
      vid.muted = muted;
      const playPromise = vid.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            setAutoplayBlocked(false);
            setIsBuffering(false);
            if (paused) onTogglePause();
          })
          .catch(() => {
            vid.muted = true;
            onForceMute?.();
            vid
              .play()
              .then(() => {
                setAutoplayBlocked(false);
                setIsBuffering(false);
                if (paused) onTogglePause();
              })
              .catch(() => {
                setUseNativeControls(true);
              });
          });
      } else {
        setAutoplayBlocked(false);
        if (paused) onTogglePause();
      }
      return;
    }

    onTogglePause();
  };

  const handleStageClick = () => {
    if (useNativeControls) return;
    const now = Date.now();
    if (now - lastTapRef.current < 260) {
      if (tapTimerRef.current !== null) {
        window.clearTimeout(tapTimerRef.current);
        tapTimerRef.current = null;
      }
      lastTapRef.current = 0;
      onDoubleTapLike();
      return;
    }
    lastTapRef.current = now;
    tapTimerRef.current = window.setTimeout(() => {
      tapTimerRef.current = null;
      handleSingleClickAction();
    }, 220);
  };

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const vid = videoRef.current;
    if (!vid || !Number.isFinite(vid.duration) || vid.duration <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    vid.currentTime = ratio * vid.duration;
    setProgressPct(ratio * 100);
  };

  return (
    <div
      onClick={handleStageClick}
      className="relative w-full h-full flex items-center justify-center cursor-pointer bg-black select-none"
    >
      <video
        key={`${videoUrl}-${reloadNonce}`}
        ref={videoRef}
        src={videoUrl}
        poster={posterUrl || undefined}
        controls={useNativeControls}
        autoPlay={active && !paused}
        loop
        playsInline
        muted={muted}
        preload={active ? 'auto' : dataSaverMode ? 'none' : 'metadata'}
        onLoadStart={() => {
          setIsBuffering(true);
          setVideoError(false);
        }}
        onLoadedMetadata={() => {
          const vid = videoRef.current;
          if (vid && active && !paused && vid.paused) {
            attemptPlay(vid, muted);
          }
        }}
        onLoadedData={() => setIsBuffering(false)}
        onCanPlay={() => {
          setIsBuffering(false);
          const vid = videoRef.current;
          if (vid && active && !paused && vid.paused && !autoplayBlocked) {
            attemptPlay(vid, muted);
          }
        }}
        onPlaying={() => {
          setIsBuffering(false);
          setAutoplayBlocked(false);
          setVideoError(false);
        }}
        onWaiting={() => {
          const vid = videoRef.current;
          if (!vid || vid.readyState < 3) {
            setIsBuffering(true);
          }
        }}
        onTimeUpdate={() => {
          const vid = videoRef.current;
          if (vid && Number.isFinite(vid.duration) && vid.duration > 0) {
            setProgressPct(Math.min(100, (vid.currentTime / vid.duration) * 100));
          }
        }}
        onError={() => {
          if (autoRetryRef.current < 1) {
            autoRetryRef.current += 1;
            window.setTimeout(() => {
              setReloadNonce((n) => n + 1);
            }, 350);
            return;
          }
          setIsBuffering(false);
          setVideoError(true);
        }}
        className="w-full h-full object-cover"
      />

      {isBuffering && active && !paused && !videoError && !autoplayBlocked && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
          <span className="w-12 h-12 rounded-full bg-black/50 backdrop-blur-md flex items-center justify-center text-white">
            <Loader2 className="w-6 h-6 animate-spin" />
          </span>
        </div>
      )}

      {videoError && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/80 p-6 text-center z-20"
        >
          <span className="w-14 h-14 rounded-full bg-white/15 flex items-center justify-center text-white">
            <RotateCcw className="w-6 h-6" />
          </span>
          <p className="text-xs font-medium text-white/90 max-w-[240px] leading-relaxed">
            This video format needs direct playback or a quick reload on this browser.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                autoRetryRef.current = 0;
                setVideoError(false);
                setIsBuffering(true);
                setReloadNonce((n) => n + 1);
              }}
              className="px-4 py-2 rounded-full bg-white text-[#111111] text-xs font-semibold cursor-pointer"
            >
              Reload Clip
            </button>
            <button
              type="button"
              onClick={() => {
                setVideoError(false);
                setUseNativeControls(true);
              }}
              className="px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold cursor-pointer"
            >
              Native Controls
            </button>
            <a
              href={videoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 rounded-full bg-[#F1641E] hover:bg-[#D9531E] text-white text-xs font-semibold"
            >
              Open Video
            </a>
          </div>
        </div>
      )}

      {showHeartBurst && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
          <Heart className="w-24 h-24 fill-[#FE2C55] text-[#FE2C55] animate-ping opacity-90 drop-shadow-2xl" />
        </div>
      )}

      {(paused || autoplayBlocked) && !videoError && !useNativeControls && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-black/25 pointer-events-none z-10">
          <span className="w-16 h-16 rounded-full bg-black/65 backdrop-blur-md flex items-center justify-center text-white shadow-lg ring-1 ring-white/20">
            <Play className="w-7 h-7 ml-0.5 fill-white" />
          </span>
          {autoplayBlocked && (
            <span className="px-3 py-1 rounded-full bg-black/70 text-white text-[11px] font-semibold">
              Tap to play reel
            </span>
          )}
        </div>
      )}

      {/* Interactive Bottom Playback Scrubber */}
      {!useNativeControls && (
        <div
          onClick={handleSeek}
          role="slider"
          aria-label="Video playback progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progressPct)}
          className="absolute bottom-0 inset-x-0 h-3 z-20 flex items-end group/seek cursor-pointer"
        >
          <div className="w-full h-[3px] group-hover/seek:h-1.5 transition-all bg-white/25 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#FE2C55] to-[#F1641E] transition-[width] duration-150"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
