import { useEffect, useMemo, useRef, useState } from 'react';
import { getRedirectResult, onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  increment,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { Check } from 'lucide-react';
import {
  auth,
  completePendingEmailLinkSignIn,
  db,
  handleFirestoreError,
  OperationType,
  reloadCurrentUser,
  resendVerificationEmail,
  sendRecoveryEmail,
} from './firebase';
import {
  AfricaRegion,
  AppView,
  CartItem,
  CategoryName,
  Coupon,
  CurrencyCode,
  DeliverableType,
  LicenseTier,
  MessageItem,
  MessageThread,
  OnboardingPrefs,
  Order,
  OrderFulfillmentStatus,
  OrderItem,
  Product,
  ProductDeliverablePrivate,
  ProductVariationGroup,
  PublicCollection,
  ReelComment,
  ReelItem,
  Review,
  SellerPaymentAccount,
  Shop,
  ShopCartPreferences,
  ShopPayoutSettings,
  UserCollection,
  UserProfileData,
} from './types/marketplace';
import {
  buildMarketplaceNotifications,
  computeShopBundleDiscount,
  getDisplayProductStats,
  getDisplayShopStats,
  getEffectiveProductPrice,
} from './utils/marketplaceHelpers';
import { syncDiscoverabilityMetadata } from './utils/seo';
import {
  DEFAULT_PUSH_PREFS,
  dispatchPushNotification,
  getPushEnvironmentState,
  getPushServiceWorkerRegistration,
  isEmbeddedIframe,
  loadStoredPushPrefs,
  PushCategoryPrefs,
  PushEnvironmentState,
  sendTestPushNotification,
  showLocalSystemNotification,
  subscribeToBackgroundPush,
  toggleNtfyRelay,
  unsubscribeFromBackgroundPush,
  updatePushPreferences,
} from './utils/webPush';
import { Header } from './components/Header';
import { HomeView } from './components/HomeView';
import { ExploreView } from './components/ExploreView';
import { ProductDetailView } from './components/ProductDetailView';
import { ShopProfileView } from './components/ShopProfileView';
import { ShopsDirectoryView } from './components/ShopsDirectoryView';
import { FavoritesView } from './components/FavoritesView';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutView } from './components/CheckoutView';
import { OrdersAndMessagesView } from './components/OrdersAndMessagesView';
import { SellerStudioView } from './components/SellerStudioView';
import { ProfileView } from './components/ProfileView';
import { ReelsView } from './components/ReelsView';
import { ReelCreatorModal } from './components/ReelCreatorModal';
import { NotificationsView } from './components/NotificationsView';
import { SettingsView } from './components/SettingsView';
import { MessagesView } from './components/MessagesView';
import { WalletDashboardView } from './components/WalletDashboardView';
import { AppMenuDrawer } from './components/AppMenuDrawer';
import { Footer } from './components/Footer';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  OnboardingCompletionResult,
  OnboardingWizardModal,
} from './components/OnboardingWizardModal';
import { SignInModal } from './components/SignInModal';
import { MobileAppBar } from './components/MobileAppBar';

const GUEST_STORAGE_KEY = 'afro_digitals_guest_prefs_v1';

const EMPTY_PROFILE: UserProfileData = {
  displayName: '',
  handle: '',
  bio: '',
  location: '',
  websiteUrl: '',
  avatarUrl: '',
  businessCategory: 'Digital Creator',
  coverMediaUrl: '',
  coverMediaType: '',
  coverPosterUrl: '',
  setupComplete: false,
};

interface GuestWorkspace {
  preferredCurrency: CurrencyCode;
  cart: CartItem[];
  savedForLater: CartItem[];
  notificationsReadAt?: string;
  shopPrefs: Record<string, ShopCartPreferences>;
  favorites: string[];
  followedShopIds: string[];
  likedReelIds: string[];
  likedCommentIds: string[];
  collections: UserCollection[];
  recentlyViewedIds: string[];
  profile: UserProfileData;
  onboardingComplete?: boolean;
  onboardingPrefs?: OnboardingPrefs;
}

function loadGuestWorkspace(): GuestWorkspace {
  try {
    const raw = localStorage.getItem(GUEST_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GuestWorkspace>;
      return {
        preferredCurrency: parsed.preferredCurrency ?? 'ZAR',
        cart: parsed.cart ?? [],
        savedForLater: parsed.savedForLater ?? [],
        notificationsReadAt:
          typeof parsed.notificationsReadAt === 'string' ? parsed.notificationsReadAt : undefined,
        shopPrefs: parsed.shopPrefs ?? {},
        favorites: parsed.favorites ?? [],
        followedShopIds: parsed.followedShopIds ?? [],
        likedReelIds: parsed.likedReelIds ?? [],
        likedCommentIds: parsed.likedCommentIds ?? [],
        collections: parsed.collections ?? [],
        recentlyViewedIds: parsed.recentlyViewedIds ?? [],
        profile: { ...EMPTY_PROFILE, ...(parsed.profile ?? {}) },
        onboardingComplete: Boolean(parsed.onboardingComplete),
        onboardingPrefs: parsed.onboardingPrefs,
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    preferredCurrency: 'ZAR',
    cart: [],
    savedForLater: [],
    shopPrefs: {},
    favorites: [],
    followedShopIds: [],
    likedReelIds: [],
    likedCommentIds: [],
    collections: [],
    recentlyViewedIds: [],
    profile: EMPTY_PROFILE,
    onboardingComplete: false,
  };
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  Object.entries(obj).forEach(([k, v]) => {
    if (v !== undefined) {
      out[k] = v;
    }
  });
  return out;
}

function slugifyShopName(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  const safeBase = base.length >= 2 ? base : 'studio';
  return `${safeBase}-${Date.now().toString(36).slice(-4)}`;
}

function formatDateValue(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString().slice(0, 10);
  }
  if (typeof val === 'string') return val.slice(0, 10);
  return new Date().toISOString().slice(0, 10);
}

function formatTimeValue(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return 'Just now';
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [shops, setShops] = useState<Shop[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [reels, setReels] = useState<ReelItem[]>([]);
  const [publicCollections, setPublicCollections] = useState<PublicCollection[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [threads, setThreads] = useState<MessageThread[]>([]);
  const [payoutSettings, setPayoutSettings] = useState<ShopPayoutSettings | null>(null);

  const [workspace, setWorkspace] = useState<GuestWorkspace>(loadGuestWorkspace);
  const [currentView, setCurrentView] = useState<AppView>({ type: 'home' });
  const [previousNonProfileView, setPreviousNonProfileView] = useState<AppView>({ type: 'home' });
  const [selectedCategory, setSelectedCategory] = useState<CategoryName>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isAppMenuOpen, setIsAppMenuOpen] = useState(false);
  const [isSignInModalOpen, setIsSignInModalOpen] = useState(false);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  const [hasLoadedUserDoc, setHasLoadedUserDoc] = useState(false);
  const [isReelCreatorOpen, setIsReelCreatorOpen] = useState(false);
  const [signInContextMsg, setSignInContextMsg] = useState<string | undefined>(undefined);
  const [readThreadIds, setReadThreadIds] = useState<string[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [pushState, setPushState] = useState<PushEnvironmentState>(() => ({
    supported: false,
    permission: 'default',
    isSubscribed: false,
    isStandalone: false,
    isIOS: false,
    iosNeedsInstall: false,
    inIframe: isEmbeddedIframe(),
    prefs: loadStoredPushPrefs(),
    currentEndpoint: null,
    ntfy: null,
  }));
  const [pushBusy, setPushBusy] = useState(false);
  const [pushFeedback, setPushFeedback] = useState<string | null>(null);

  const deepLinkHandledRef = useRef(false);
  const viewedProductsSessionRef = useRef<Set<string>>(new Set());
  const viewedReelsSessionRef = useRef<Set<string>>(new Set());
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const notifBaselineSeededRef = useRef(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2600);
  };

  // Persist guest workspace locally
  useEffect(() => {
    try {
      localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(workspace));
    } catch {
      // ignore storage errors
    }
  }, [workspace]);

  // Isolate document body scroll whenever Reels or Creator Studio is full-screen
  useEffect(() => {
    if (currentView.type !== 'reels' && !isReelCreatorOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [currentView.type, isReelCreatorOpen]);

  // Listen for Firebase Auth user state
  useEffect(() => {
    void getRedirectResult(auth).catch(() => undefined);
    void completePendingEmailLinkSignIn()
      .then((signedInViaLink) => {
        if (signedInViaLink) {
          showToast('Signed in via email link');
        }
      })
      .catch(() => undefined);
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        setHasLoadedUserDoc(false);
        setIsOnboardingOpen(false);
      }
    });
    return () => unsub();
  }, []);

  // Register background Web Push Service Worker & sync device notification state
  useEffect(() => {
    let active = true;
    void (async () => {
      await getPushServiceWorkerRegistration();
      const next = await getPushEnvironmentState();
      if (active) setPushState(next);
    })();
    return () => {
      active = false;
    };
  }, [user?.uid]);

  // Handle Service Worker postMessage when user taps a lock-screen notification or subscription rotates
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const onSwMessage = (event: MessageEvent) => {
      const payload = event.data as { type?: string; url?: string; subscription?: { endpoint?: string; keys?: { p256dh?: string; auth?: string } } } | undefined;
      if (payload?.type === 'PUSH_SUBSCRIPTION_ROTATED' && payload.subscription?.endpoint && auth.currentUser) {
        void auth.currentUser.getIdToken().then((idToken) =>
          fetch('/api/push/subscribe', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({
              subscription: payload.subscription,
              prefs: loadStoredPushPrefs(),
              deviceLabel: /iphone|ipad|android/i.test(navigator.userAgent)
                ? 'Mobile Phone'
                : 'Desktop Browser',
            }),
          })
        ).catch(() => {});
        return;
      }
      if (payload?.type !== 'NAVIGATE_FROM_PUSH' || typeof payload.url !== 'string') return;
      try {
        const parsed = new URL(payload.url, window.location.origin);
        const view = parsed.searchParams.get('view');
        const tab = parsed.searchParams.get('tab');
        const threadId = parsed.searchParams.get('threadId') || undefined;
        const reelId = parsed.searchParams.get('reel') || undefined;
        if (view === 'messages') {
          setCurrentView({ type: 'messages', threadId });
        } else if (view === 'orders') {
          setCurrentView({
            type: 'orders',
            tab: tab === 'messages' ? 'messages' : 'purchases',
          });
        } else if (view === 'sell') {
          setCurrentView({
            type: 'sell',
            tab: tab === 'orders' ? 'orders' : 'listings',
          });
        } else if (view === 'reels') {
          setCurrentView({ type: 'reels', initialReelId: reelId });
        } else if (view === 'wallet') {
          setCurrentView({ type: 'wallet', tab: 'overview' });
        } else if (view === 'settings') {
          setCurrentView({ type: 'settings' });
        } else {
          setCurrentView({ type: 'notifications' });
        }
      } catch {
        setCurrentView({ type: 'notifications' });
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onSwMessage);
  }, []);

  // Public real-time Firestore listeners (shops, products, reviews, coupons)
  useEffect(() => {
    const unsubShops = onSnapshot(
      collection(db, 'shops'),
      (snap) => {
        const list: Shop[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerUid: String(data.ownerUid ?? ''),
            slug: String(data.slug ?? d.id),
            name: String(data.name ?? 'Studio'),
            ownerName: String(data.ownerName ?? ''),
            location: String(data.location ?? ''),
            region: (data.region as AfricaRegion) ?? 'SA',
            tagline: String(data.tagline ?? ''),
            announcement: String(data.announcement ?? ''),
            story: String(data.story ?? ''),
            rating: Number(data.rating ?? 5.0),
            reviewCount: Number(data.reviewCount ?? 0),
            totalSales: Number(data.totalSales ?? 0),
            followers: Number(data.followers ?? 0),
            responseTime: String(data.responseTime ?? 'Within 1 hour'),
            joinedYear: Number(data.joinedYear ?? 2026),
            accentColor: String(data.accentColor ?? '#F1641E'),
            bannerPattern: data.bannerPattern ?? 'adinkra_poster',
            coverMediaUrl: typeof data.coverMediaUrl === 'string' ? data.coverMediaUrl : '',
            coverMediaType:
              data.coverMediaType === 'video' || data.coverMediaType === 'image'
                ? data.coverMediaType
                : '',
            coverPosterUrl: typeof data.coverPosterUrl === 'string' ? data.coverPosterUrl : '',
            avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : '',
            pinnedProductIds: Array.isArray(data.pinnedProductIds)
              ? data.pinnedProductIds.filter((id): id is string => typeof id === 'string')
              : [],
            acceptedPaymentMethods: Array.isArray(data.acceptedPaymentMethods)
              ? data.acceptedPaymentMethods
              : [],
            payoutCurrency: (data.payoutCurrency as CurrencyCode) ?? 'ZAR',
            connectedAccounts: Array.isArray(data.connectedAccounts)
              ? (data.connectedAccounts as SellerPaymentAccount[])
              : [],
            sections: Array.isArray(data.sections) ? data.sections : ['Featured'],
            saleDiscountPercent:
              typeof data.saleDiscountPercent === 'number' ? data.saleDiscountPercent : undefined,
            saleLabel: typeof data.saleLabel === 'string' ? data.saleLabel : undefined,
            saleEndsAt: typeof data.saleEndsAt === 'string' ? data.saleEndsAt : undefined,
            bundleDiscountMinQty:
              typeof data.bundleDiscountMinQty === 'number'
                ? data.bundleDiscountMinQty
                : undefined,
            bundleDiscountPercent:
              typeof data.bundleDiscountPercent === 'number'
                ? data.bundleDiscountPercent
                : undefined,
            policies: data.policies ?? {
              downloads: 'Instant digital delivery immediately after checkout.',
              refunds: 'Reach out anytime for formatting or sizing assistance.',
              customOrders: 'Custom commissions open via studio messages.',
            },
          };
        });
        setShops(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'shops');
      }
    );

    const unsubProducts = onSnapshot(
      collection(db, 'products'),
      (snap) => {
        const list: Product[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            shopId: String(data.shopId ?? ''),
            ownerUid: String(data.ownerUid ?? ''),
            title: String(data.title ?? ''),
            category: data.category ?? 'Wall Art & Prints',
            shopSection: String(data.shopSection ?? 'Featured'),
            price: Number(data.price ?? 0),
            listingCurrency:
              typeof data.listingCurrency === 'string'
                ? (data.listingCurrency as CurrencyCode)
                : undefined,
            originalPrice:
              typeof data.originalPrice === 'number' ? data.originalPrice : undefined,
            regionalPrices:
              data.regionalPrices && typeof data.regionalPrices === 'object'
                ? (data.regionalPrices as Partial<Record<CurrencyCode, number>>)
                : undefined,
            imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : undefined,
            thumbnails: Array.isArray(data.thumbnails)
              ? data.thumbnails.filter((t): t is string => typeof t === 'string')
              : undefined,
            previewVideoUrl:
              typeof data.previewVideoUrl === 'string' ? data.previewVideoUrl : undefined,
            previewVideoPosterUrl:
              typeof data.previewVideoPosterUrl === 'string' ? data.previewVideoPosterUrl : undefined,
            previewAudioUrl:
              typeof data.previewAudioUrl === 'string' ? data.previewAudioUrl : undefined,
            audioBpm: typeof data.audioBpm === 'number' ? data.audioBpm : undefined,
            audioKey: typeof data.audioKey === 'string' ? data.audioKey : undefined,
            previewFontUrl:
              typeof data.previewFontUrl === 'string' ? data.previewFontUrl : undefined,
            roomPreviewEnabled:
              typeof data.roomPreviewEnabled === 'boolean' ? data.roomPreviewEnabled : undefined,
            artworkTheme: data.artworkTheme ?? 'adinkra_poster',
            deliverableType:
              data.deliverableType === 'external_link' ||
              data.deliverableType === 'digital_service' ||
              data.deliverableType === 'file_download'
                ? (data.deliverableType as DeliverableType)
                : 'file_download',
            deliverableUrl:
              typeof data.deliverableUrl === 'string' ? data.deliverableUrl : undefined,
            deliverableFileUrl:
              typeof data.deliverableFileUrl === 'string' ? data.deliverableFileUrl : undefined,
            deliverableFileName:
              typeof data.deliverableFileName === 'string' ? data.deliverableFileName : undefined,
            deliverableFileSize:
              typeof data.deliverableFileSize === 'string' ? data.deliverableFileSize : undefined,
            deliverableNote:
              typeof data.deliverableNote === 'string' ? data.deliverableNote : undefined,
            assetVersion: typeof data.assetVersion === 'number' ? data.assetVersion : 1,
            assetUpdatedAt:
              typeof data.assetUpdatedAt === 'string' ? data.assetUpdatedAt : undefined,
            serviceTurnaround:
              typeof data.serviceTurnaround === 'string' ? data.serviceTurnaround : undefined,
            variations: Array.isArray(data.variations)
              ? (data.variations as ProductVariationGroup[])
              : undefined,
            availableSlots:
              typeof data.availableSlots === 'number' ? data.availableSlots : undefined,
            rating: Number(data.rating ?? 5.0),
            reviewCount: Number(data.reviewCount ?? 0),
            favoritesCount: Number(data.favoritesCount ?? 0),
            salesCount: Number(data.salesCount ?? 0),
            viewsCount: typeof data.viewsCount === 'number' ? data.viewsCount : 0,
            bagAddsCount: typeof data.bagAddsCount === 'number' ? data.bagAddsCount : 0,
            fileFormats: Array.isArray(data.fileFormats) ? data.fileFormats : ['PDF', 'PNG'],
            fileSize: String(data.fileSize ?? '48 MB'),
            dimensions: String(data.dimensions ?? 'High Resolution Digital'),
            description: String(data.description ?? ''),
            highlights: Array.isArray(data.highlights) ? data.highlights : [],
            tags: Array.isArray(data.tags) ? data.tags : [],
            personalizable: Boolean(data.personalizable),
            personalizationPrompt:
              typeof data.personalizationPrompt === 'string'
                ? data.personalizationPrompt
                : undefined,
            licenseMultipliers: data.licenseMultipliers ?? {
              Personal: 1,
              Commercial: 1.8,
              Extended: 3.0,
            },
            createdAt: formatDateValue(data.createdAt),
            status: data.status === 'paused' ? 'paused' : 'active',
            bestseller: Boolean(data.bestseller),
          };
        });
        setProducts(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'products');
      }
    );

    const unsubReviews = onSnapshot(
      collection(db, 'reviews'),
      (snap) => {
        const list: Review[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            productId: String(data.productId ?? ''),
            shopId: String(data.shopId ?? ''),
            authorUid: String(data.authorUid ?? ''),
            authorName: String(data.authorName ?? 'Collector'),
            authorLocation: String(data.authorLocation ?? 'Afro Digitals Buyer'),
            rating: Number(data.rating ?? 5),
            comment: String(data.comment ?? ''),
            date: formatDateValue(data.createdAt),
            purchasedLicense: (data.purchasedLicense as LicenseTier) ?? 'Personal',
            verifiedPurchase: Boolean(data.verifiedPurchase),
            photoUrl: typeof data.photoUrl === 'string' ? data.photoUrl : undefined,
            sellerReply: typeof data.sellerReply === 'string' ? data.sellerReply : undefined,
            sellerReplyDate:
              typeof data.sellerReplyDate === 'string' ? data.sellerReplyDate : undefined,
          };
        });
        setReviews(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'reviews');
      }
    );

    const unsubCoupons = onSnapshot(
      collection(db, 'coupons'),
      (snap) => {
        const list: Coupon[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            code: String(data.code ?? ''),
            discountPercent: Number(data.discountPercent ?? 10),
            shopId: String(data.shopId ?? ''),
            ownerUid: String(data.ownerUid ?? ''),
            active: Boolean(data.active),
            description: String(data.description ?? ''),
          };
        });
        setCoupons(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'coupons');
      }
    );

    const unsubReels = onSnapshot(
      query(collection(db, 'reels'), orderBy('createdAt', 'desc')),
      (snap) => {
        const list: ReelItem[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerUid: String(data.ownerUid ?? ''),
            shopId: typeof data.shopId === 'string' ? data.shopId : undefined,
            productId: typeof data.productId === 'string' ? data.productId : undefined,
            creatorName: String(data.creatorName ?? 'Creator'),
            creatorHandle: String(data.creatorHandle ?? '@creator'),
            creatorAvatarUrl:
              typeof data.creatorAvatarUrl === 'string' ? data.creatorAvatarUrl : undefined,
            title: typeof data.title === 'string' ? data.title : undefined,
            caption: String(data.caption ?? ''),
            location: typeof data.location === 'string' ? data.location : undefined,
            visibility:
              data.visibility === 'everyone' ||
              data.visibility === 'followers' ||
              data.visibility === 'private'
                ? data.visibility
                : undefined,
            allowComments:
              typeof data.allowComments === 'boolean' ? data.allowComments : undefined,
            videoUrl: String(data.videoUrl ?? ''),
            posterUrl: typeof data.posterUrl === 'string' ? data.posterUrl : undefined,
            likesCount: Number(data.likesCount ?? 0),
            commentsCount: Number(data.commentsCount ?? 0),
            viewsCount: Number(data.viewsCount ?? 0),
            createdAt: formatDateValue(data.createdAt),
          };
        });
        setReels(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'reels');
      }
    );

    const unsubPublicCollections = onSnapshot(
      query(collection(db, 'publicCollections'), orderBy('updatedAt', 'desc')),
      (snap) => {
        const list: PublicCollection[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerUid: String(data.ownerUid ?? ''),
            ownerName: String(data.ownerName ?? 'Curator'),
            ownerHandle: String(data.ownerHandle ?? '@curator'),
            ownerAvatarUrl:
              typeof data.ownerAvatarUrl === 'string' ? data.ownerAvatarUrl : undefined,
            title: String(data.title ?? 'Moodboard'),
            description: String(data.description ?? ''),
            productIds: Array.isArray(data.productIds)
              ? data.productIds.filter((id): id is string => typeof id === 'string')
              : [],
            createdAt: formatDateValue(data.createdAt),
            updatedAt: formatDateValue(data.updatedAt),
          };
        });
        setPublicCollections(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'publicCollections');
      }
    );

    return () => {
      unsubShops();
      unsubProducts();
      unsubReviews();
      unsubCoupons();
      unsubReels();
      unsubPublicCollections();
    };
  }, []);

  // Authenticated user workspace, orders, and message threads listeners
  useEffect(() => {
    if (!user) {
      setOrders([]);
      setThreads([]);
      setPayoutSettings(null);
      return;
    }

    const uid = user.uid;

    const unsubUserDoc = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setWorkspace((prev) => ({
            ...prev,
            preferredCurrency:
              (data.preferredCurrency as CurrencyCode) ?? prev.preferredCurrency,
            favorites: Array.isArray(data.favorites) ? data.favorites : prev.favorites,
            followedShopIds: Array.isArray(data.followedShopIds)
              ? data.followedShopIds
              : prev.followedShopIds,
            likedReelIds: Array.isArray(data.likedReelIds)
              ? data.likedReelIds
              : prev.likedReelIds,
            likedCommentIds: Array.isArray(data.likedCommentIds)
              ? data.likedCommentIds
              : prev.likedCommentIds,
            collections: Array.isArray(data.collections)
              ? data.collections
              : prev.collections,
            cart: Array.isArray(data.cart) ? data.cart : prev.cart,
            savedForLater: Array.isArray(data.savedForLater)
              ? data.savedForLater
              : prev.savedForLater,
            notificationsReadAt:
              typeof data.notificationsReadAt === 'string'
                ? data.notificationsReadAt
                : prev.notificationsReadAt,
            profile: {
              displayName:
                typeof data.profileDisplayName === 'string'
                  ? data.profileDisplayName
                  : prev.profile.displayName,
              handle:
                typeof data.profileHandle === 'string'
                  ? data.profileHandle
                  : prev.profile.handle,
              bio:
                typeof data.profileBio === 'string'
                  ? data.profileBio
                  : prev.profile.bio,
              location:
                typeof data.profileLocation === 'string'
                  ? data.profileLocation
                  : prev.profile.location,
              websiteUrl:
                typeof data.profileWebsite === 'string'
                  ? data.profileWebsite
                  : prev.profile.websiteUrl,
              avatarUrl:
                typeof data.profileAvatarUrl === 'string'
                  ? data.profileAvatarUrl
                  : prev.profile.avatarUrl,
              businessCategory:
                typeof data.profileBusinessCategory === 'string'
                  ? data.profileBusinessCategory
                  : prev.profile.businessCategory,
              coverMediaUrl:
                typeof data.profileCoverUrl === 'string'
                  ? data.profileCoverUrl
                  : prev.profile.coverMediaUrl,
              coverMediaType:
                data.profileCoverType === 'video' || data.profileCoverType === 'image'
                  ? data.profileCoverType
                  : prev.profile.coverMediaType,
              coverPosterUrl:
                typeof data.profileCoverPosterUrl === 'string'
                  ? data.profileCoverPosterUrl
                  : prev.profile.coverPosterUrl,
              setupComplete: Boolean(
                data.profileSetupComplete ||
                  (typeof data.profileDisplayName === 'string' &&
                    data.profileDisplayName.trim().length > 0 &&
                    typeof data.profileHandle === 'string' &&
                    data.profileHandle.trim().length > 0)
              ),
            },
            onboardingComplete: Boolean(data.onboardingComplete),
            onboardingPrefs:
              data.onboardingPrefs && typeof data.onboardingPrefs === 'object'
                ? (data.onboardingPrefs as OnboardingPrefs)
                : prev.onboardingPrefs,
          }));
          setHasLoadedUserDoc(true);
        } else {
          // New signed-in user without a saved cloud profile yet
          setWorkspace((prev) => ({
            ...prev,
            profile: { ...EMPTY_PROFILE, setupComplete: false },
            onboardingComplete: false,
            onboardingPrefs: undefined,
          }));
          setHasLoadedUserDoc(true);
        }
      },
      (err) => {
        setHasLoadedUserDoc(true);
        handleFirestoreError(err, OperationType.GET, `users/${uid}`);
      }
    );

    let buyerOrders: Order[] = [];
    let sellerOrders: Order[] = [];
    const syncMergedOrders = () => {
      const merged = new Map<string, Order>();
      [...buyerOrders, ...sellerOrders].forEach((o) => merged.set(o.id, o));
      setOrders(
        Array.from(merged.values()).sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt)
        )
      );
    };

    const mapOrderDoc = (d: { id: string; data: () => Record<string, unknown> }): Order => {
      const data = d.data();
      return {
        id: d.id,
        buyerUid: String(data.buyerUid ?? ''),
        sellerUid: String(data.sellerUid ?? ''),
        orderNumber: String(data.orderNumber ?? d.id),
        createdAt: formatDateValue(data.createdAt),
        buyerEmail: String(data.buyerEmail ?? ''),
        paymentMethod: String(data.paymentProvider ?? 'Digital Payment'),
        paymentProvider: String(data.paymentProvider ?? 'Digital Payment'),
        paymentReference:
          typeof data.paymentReference === 'string' ? data.paymentReference : undefined,
        currency: (data.currency as CurrencyCode) ?? 'USD',
        subtotal: Number(data.subtotal ?? 0),
        discount: Number(data.discount ?? 0),
        commissionRate:
          typeof data.commissionRate === 'number' ? data.commissionRate : 0.01,
        platformFee:
          typeof data.platformFee === 'number' ? data.platformFee : undefined,
        sellerNet:
          typeof data.sellerNet === 'number' ? data.sellerNet : undefined,
        total: Number(data.total ?? 0),
        status: 'Confirmed — Instant Download Ready',
        fulfillmentStatus:
          data.fulfillmentStatus === 'pending_brief' ||
          data.fulfillmentStatus === 'in_progress' ||
          data.fulfillmentStatus === 'proof_submitted' ||
          data.fulfillmentStatus === 'delivered' ||
          data.fulfillmentStatus === 'instant_ready'
            ? (data.fulfillmentStatus as OrderFulfillmentStatus)
            : undefined,
        deliveredFileUrl:
          typeof data.deliveredFileUrl === 'string' ? data.deliveredFileUrl : undefined,
        deliveredFileName:
          typeof data.deliveredFileName === 'string' ? data.deliveredFileName : undefined,
        deliveredNote:
          typeof data.deliveredNote === 'string' ? data.deliveredNote : undefined,
        proofImageUrl:
          typeof data.proofImageUrl === 'string' ? data.proofImageUrl : undefined,
        proofNote: typeof data.proofNote === 'string' ? data.proofNote : undefined,
        revisionRequestNote:
          typeof data.revisionRequestNote === 'string' ? data.revisionRequestNote : undefined,
        updatedAt: data.updatedAt ? formatDateValue(data.updatedAt) : undefined,
        items: Array.isArray(data.items) ? (data.items as OrderItem[]) : [],
      };
    };

    const unsubBuyerOrders = onSnapshot(
      query(collection(db, 'orders'), where('buyerUid', '==', uid)),
      (snap) => {
        buyerOrders = snap.docs.map(mapOrderDoc);
        syncMergedOrders();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );

    const unsubSellerOrders = onSnapshot(
      query(collection(db, 'orders'), where('sellerUid', '==', uid)),
      (snap) => {
        sellerOrders = snap.docs.map(mapOrderDoc);
        syncMergedOrders();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );

    let buyerThreads: MessageThread[] = [];
    let sellerThreads: MessageThread[] = [];
    const syncMergedThreads = () => {
      const merged = new Map<string, MessageThread>();
      [...buyerThreads, ...sellerThreads].forEach((t) => merged.set(t.id, t));
      setThreads((prev) =>
        Array.from(merged.values()).map((t) => ({
          ...t,
          messages: prev.find((old) => old.id === t.id)?.messages ?? [],
        }))
      );
    };

    const mapThreadDoc = (d: {
      id: string;
      data: () => Record<string, unknown>;
    }): MessageThread => {
      const data = d.data();
      const lastSenderUid =
        typeof data.lastSenderUid === 'string' ? data.lastSenderUid : undefined;
      return {
        id: d.id,
        shopId: String(data.shopId ?? ''),
        productId: typeof data.productId === 'string' ? data.productId : undefined,
        buyerUid: String(data.buyerUid ?? ''),
        sellerUid: String(data.sellerUid ?? ''),
        subject: String(data.subject ?? 'Studio Conversation'),
        lastMessage:
          typeof data.lastMessage === 'string' ? data.lastMessage : undefined,
        lastSenderUid,
        unread: Boolean(lastSenderUid && lastSenderUid !== uid),
        messages: [],
      };
    };

    const unsubBuyerThreads = onSnapshot(
      query(collection(db, 'threads'), where('buyerUid', '==', uid)),
      (snap) => {
        buyerThreads = snap.docs.map(mapThreadDoc);
        syncMergedThreads();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'threads')
    );

    const unsubSellerThreads = onSnapshot(
      query(collection(db, 'threads'), where('sellerUid', '==', uid)),
      (snap) => {
        sellerThreads = snap.docs.map(mapThreadDoc);
        syncMergedThreads();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'threads')
    );

    return () => {
      unsubUserDoc();
      unsubBuyerOrders();
      unsubSellerOrders();
      unsubBuyerThreads();
      unsubSellerThreads();
    };
  }, [user]);

  // Track the signed-in user's shop
  const userShop = user ? shops.find((s) => s.ownerUid === user.uid) : undefined;

  const threadIdsKey = threads
    .map((t) => t.id)
    .sort()
    .join(',');

  // Listen to message subcollections for all active threads when viewing orders/messages
  useEffect(() => {
    if (!user || !threadIdsKey) return;
    const ids = threadIdsKey.split(',').filter(Boolean);
    const unsubs = ids.map((threadId) =>
      onSnapshot(
        query(collection(db, 'threads', threadId, 'messages'), orderBy('createdAt', 'asc')),
        (snap) => {
          const msgs: MessageItem[] = snap.docs.map((m) => {
            const data = m.data();
            return {
              id: m.id,
              senderUid: String(data.senderUid ?? ''),
              sender: data.senderRole === 'seller' ? 'seller' : 'buyer',
              text: String(data.text ?? ''),
              stickerId: typeof data.stickerId === 'string' ? data.stickerId : undefined,
              sharedProductId:
                typeof data.sharedProductId === 'string' ? data.sharedProductId : undefined,
              reaction: typeof data.reaction === 'string' ? data.reaction : undefined,
              timestamp: formatTimeValue(data.createdAt),
            };
          });
          setThreads((prev) =>
            prev.map((t) => (t.id === threadId ? { ...t, messages: msgs } : t))
          );
        },
        (err) =>
          handleFirestoreError(err, OperationType.LIST, `threads/${threadId}/messages`)
      )
    );
    return () => unsubs.forEach((fn) => fn());
  }, [user, threadIdsKey]);

  // Resolve URL deep links (?shop=slug|id, ?product=id, ?view=explore|shops|sell|profile)
  useEffect(() => {
    if (deepLinkHandledRef.current || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const shopParam = params.get('shop');
    const productParam = params.get('product');
    const profileParam = params.get('profile');
    const viewParam = params.get('view');

    if (profileParam && shops.length > 0) {
      const matched = shops.find((s) => s.slug === profileParam || s.id === profileParam);
      if (matched) {
        setCurrentView({ type: 'profile', shopId: matched.id });
        deepLinkHandledRef.current = true;
        return;
      }
    }
    if (shopParam && shops.length > 0) {
      const matched = shops.find((s) => s.slug === shopParam || s.id === shopParam);
      if (matched) {
        setCurrentView({ type: 'shop', shopId: matched.id });
        deepLinkHandledRef.current = true;
        return;
      }
    }
    if (productParam && products.length > 0) {
      const matched = products.find((p) => p.id === productParam);
      if (matched) {
        setCurrentView({ type: 'product', productId: matched.id });
        deepLinkHandledRef.current = true;
        return;
      }
    }
    if (
      viewParam === 'explore' ||
      viewParam === 'shops' ||
      viewParam === 'sell' ||
      viewParam === 'profile' ||
      viewParam === 'reels' ||
      viewParam === 'notifications' ||
      viewParam === 'messages' ||
      viewParam === 'orders' ||
      viewParam === 'wallet' ||
      viewParam === 'settings'
    ) {
      if (viewParam === 'reels') {
        const reelParam = params.get('reel') || undefined;
        setCurrentView({ type: 'reels', initialReelId: reelParam });
      } else if (viewParam === 'messages') {
        const threadParam = params.get('threadId') || undefined;
        setCurrentView({ type: 'messages', threadId: threadParam });
      } else if (viewParam === 'orders') {
        const tabParam = params.get('tab') === 'messages' ? 'messages' : 'purchases';
        setCurrentView({ type: 'orders', tab: tabParam });
      } else if (viewParam === 'sell') {
        const sellTab = params.get('tab');
        setCurrentView({
          type: 'sell',
          tab:
            sellTab === 'orders' || sellTab === 'listings' || sellTab === 'settings'
              ? sellTab
              : 'create',
        });
      } else {
        setCurrentView({ type: viewParam });
      }
      deepLinkHandledRef.current = true;
    }
  }, [shops, products]);

  // Live-derived ratings & review counts for shops & products from /reviews snapshot
  const liveShops = useMemo(() => {
    return shops.map((s) => {
      const stats = getDisplayShopStats(s, reviews);
      return { ...s, rating: stats.rating, reviewCount: stats.reviewCount };
    });
  }, [shops, reviews]);

  const liveProducts = useMemo(() => {
    return products.map((p) => {
      const stats = getDisplayProductStats(p, reviews);
      return { ...p, rating: stats.rating, reviewCount: stats.reviewCount };
    });
  }, [products, reviews]);

  // Track the signed-in user's shop (enriched with live rating stats)
  const liveUserShop = user ? liveShops.find((s) => s.ownerUid === user.uid) : undefined;

  // Subscribe to private Yoco & local bank payout settings for the shop owner
  useEffect(() => {
    if (!user || !liveUserShop || liveUserShop.ownerUid !== user.uid) {
      setPayoutSettings(null);
      return;
    }
    const unsubPayout = onSnapshot(
      doc(db, 'shops', liveUserShop.id, 'private', 'payout'),
      (snap) => {
        if (!snap.exists()) {
          setPayoutSettings(null);
          return;
        }
        const data = snap.data();
        setPayoutSettings({
          ownerUid: String(data.ownerUid ?? user.uid),
          payoutMethod:
            data.payoutMethod === 'Yoco Checkout' ? 'Yoco Checkout' : 'Yoco + Local Bank',
          settlementCurrency: (data.settlementCurrency as CurrencyCode) ?? 'ZAR',
          accountLabel: String(data.accountLabel ?? ''),
          yocoPublicKey:
            typeof data.yocoPublicKey === 'string' ? data.yocoPublicKey : undefined,
          yocoCheckoutUrl:
            typeof data.yocoCheckoutUrl === 'string' ? data.yocoCheckoutUrl : undefined,
          merchantCode:
            typeof data.merchantCode === 'string' ? data.merchantCode : undefined,
          bankCountry: typeof data.bankCountry === 'string' ? data.bankCountry : undefined,
          bankName: typeof data.bankName === 'string' ? data.bankName : undefined,
          bankAccountHolder:
            typeof data.bankAccountHolder === 'string' ? data.bankAccountHolder : undefined,
          bankAccountLast4:
            typeof data.bankAccountLast4 === 'string' ? data.bankAccountLast4 : undefined,
          bankBranchCode:
            typeof data.bankBranchCode === 'string' ? data.bankBranchCode : undefined,
          bankAccountType:
            data.bankAccountType === 'Savings' ||
            data.bankAccountType === 'Business' ||
            data.bankAccountType === 'Cheque / Current'
              ? data.bankAccountType
              : undefined,
        });
      },
      (err) => {
        handleFirestoreError(
          err,
          OperationType.GET,
          `shops/${liveUserShop.id}/private/payout`
        );
      }
    );
    return () => unsubPayout();
  }, [user, liveUserShop?.id, liveUserShop?.ownerUid]);

  // Sync SEO / OpenGraph / JSON-LD metadata dynamically on navigation
  useEffect(() => {
    syncDiscoverabilityMetadata(currentView, liveShops, liveProducts);
  }, [currentView, liveShops, liveProducts]);

  // Auto-open cute 10-step onboarding wizard once for brand-new accounts (unless skipped)
  useEffect(() => {
    if (!user || !hasLoadedUserDoc) return;
    if (workspace.onboardingComplete) return;
    try {
      if (localStorage.getItem(`afro_onboarding_skipped_${user.uid}`) === '1') {
        return;
      }
    } catch {
      // ignore storage errors
    }
    const timer = window.setTimeout(() => {
      setIsOnboardingOpen(true);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [user, hasLoadedUserDoc, workspace.onboardingComplete]);

  const syncUserWorkspaceToCloud = async (next: GuestWorkspace) => {
    if (!user) return;
    const cleanCart = next.cart.map((c) => stripUndefined({ ...c }));
    const cleanSaved = next.savedForLater.map((c) => stripUndefined({ ...c }));
    const cleanCollections = next.collections.map((col) => stripUndefined({ ...col }));
    const website = next.profile.websiteUrl.trim();
    const validWebsite = website.startsWith('https://') ? website.slice(0, 300) : '';
    const cleanOnboardingPrefs = next.onboardingPrefs
      ? stripUndefined({ ...next.onboardingPrefs })
      : undefined;
    try {
      await setDoc(
        doc(db, 'users', user.uid),
        stripUndefined({
          uid: user.uid,
          preferredCurrency: next.preferredCurrency,
          favorites: next.favorites.slice(0, 200),
          followedShopIds: next.followedShopIds.slice(0, 200),
          likedReelIds: next.likedReelIds.slice(0, 300),
          likedCommentIds: next.likedCommentIds.slice(0, 300),
          collections: cleanCollections.slice(0, 50),
          cart: cleanCart.slice(0, 50),
          savedForLater: cleanSaved.slice(0, 50),
          notificationsReadAt: (next.notificationsReadAt || '').slice(0, 40),
          profileDisplayName: next.profile.displayName.slice(0, 80),
          profileHandle: next.profile.handle.slice(0, 48),
          profileBio: next.profile.bio.slice(0, 220),
          profileLocation: next.profile.location.slice(0, 80),
          profileWebsite: validWebsite,
          profileAvatarUrl:
            next.profile.avatarUrl.length <= 245000 ? next.profile.avatarUrl : '',
          profileBusinessCategory: next.profile.businessCategory.slice(0, 60),
          profileCoverUrl:
            next.profile.coverMediaUrl.length <= 345000 ? next.profile.coverMediaUrl : '',
          profileCoverType: next.profile.coverMediaType || '',
          profileCoverPosterUrl:
            next.profile.coverPosterUrl.length <= 145000 ? next.profile.coverPosterUrl : '',
          profileSetupComplete: Boolean(next.profile.setupComplete),
          onboardingComplete:
            typeof next.onboardingComplete === 'boolean' ? next.onboardingComplete : undefined,
          onboardingPrefs: cleanOnboardingPrefs,
          updatedAt: serverTimestamp(),
        })
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
    }
  };

  const handleCompleteOnboarding = async (result: OnboardingCompletionResult) => {
    const nextProfile: UserProfileData = {
      ...workspace.profile,
      displayName: result.displayName ?? workspace.profile.displayName,
      handle: result.handle ?? workspace.profile.handle,
      setupComplete: Boolean(
        workspace.profile.setupComplete ||
          ((result.displayName ?? workspace.profile.displayName).trim() &&
            (result.handle ?? workspace.profile.handle).trim())
      ),
    };
    const nextWorkspace: GuestWorkspace = {
      ...workspace,
      preferredCurrency: result.currency,
      profile: nextProfile,
      onboardingComplete: true,
      onboardingPrefs: result.prefs,
    };
    try {
      const existingPrefsRaw = localStorage.getItem('afro_digitals_platform_prefs_v1');
      const existingPrefs = existingPrefsRaw ? JSON.parse(existingPrefsRaw) : {};
      localStorage.setItem(
        'afro_digitals_platform_prefs_v1',
        JSON.stringify({
          ...existingPrefs,
          dataSaverMode: Boolean(result.prefs.dataSaverMode),
        })
      );
    } catch {
      // ignore local storage issues
    }
    if (result.prefs.crafts && result.prefs.crafts.length === 1) {
      setSelectedCategory(result.prefs.crafts[0] as CategoryName);
    }
    setWorkspace(nextWorkspace);
    setIsOnboardingOpen(false);
    if (user) {
      try {
        localStorage.removeItem(`afro_onboarding_skipped_${user.uid}`);
      } catch {
        // ignore
      }
      await syncUserWorkspaceToCloud(nextWorkspace);
    }
    showToast('Preferences saved — welcome to Afro Digitals!');
    if (result.openStudioAfter) {
      navigateTo({ type: 'sell' });
    }
  };

  const handleSkipOnboarding = async () => {
    setIsOnboardingOpen(false);
    if (user) {
      try {
        localStorage.setItem(`afro_onboarding_skipped_${user.uid}`, '1');
      } catch {
        // ignore
      }
      const nextWorkspace: GuestWorkspace = {
        ...workspace,
        onboardingComplete: true,
        onboardingPrefs: {
          ...(workspace.onboardingPrefs ?? {}),
          skipped: true,
          completedAt: new Date().toISOString().slice(0, 10),
        },
      };
      setWorkspace(nextWorkspace);
      await syncUserWorkspaceToCloud(nextWorkspace).catch(() => undefined);
    }
    showToast('Skipped setup — enjoy browsing & instant checkout');
  };

  const handleExportAccountBackup = () => {
    if (!user) return;
    const backup = {
      exportedAt: new Date().toISOString(),
      platform: 'Afro Digitals',
      account: {
        uid: user.uid,
        email: user.email,
        displayName: workspace.profile.displayName || user.displayName,
        handle: workspace.profile.handle,
        preferredCurrency: workspace.preferredCurrency,
        onboardingPrefs: workspace.onboardingPrefs ?? null,
      },
      shop: liveUserShop
        ? {
            id: liveUserShop.id,
            name: liveUserShop.name,
            slug: liveUserShop.slug,
            location: liveUserShop.location,
            payoutCurrency: liveUserShop.payoutCurrency,
          }
        : null,
      favorites: workspace.favorites,
      followedShopIds: workspace.followedShopIds,
      collections: workspace.collections,
      orders: orders.map((o) => ({
        orderNumber: o.orderNumber,
        createdAt: o.createdAt,
        currency: o.currency,
        total: o.total,
        status: o.status,
        items: o.items.map((item) => ({
          title: item.title,
          license: item.license,
          quantity: item.quantity,
          deliverableUrl: item.deliverableUrl ?? null,
          deliverableFileName: item.deliverableFileName ?? null,
        })),
      })),
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `afro-digitals-account-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast('Account & library backup downloaded');
  };

  const handleUpdateUserProfile = async (nextProfile: UserProfileData) => {
    if (!user) {
      openSignInModal('Sign in to Afro Digitals to set up and save your profile.');
      return;
    }
    const nextWorkspace: GuestWorkspace = { ...workspace, profile: nextProfile };
    setWorkspace(nextWorkspace);
    await syncUserWorkspaceToCloud(nextWorkspace);
    showToast(nextProfile.setupComplete && !workspace.profile.setupComplete ? 'Profile unlocked!' : 'Profile saved');
  };

  const handleShareApp = async () => {
    if (typeof window === 'undefined') return;
    const url = window.location.origin;
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'Afro Digitals — Creative Digital Marketplace',
          url,
        });
      } else {
        await navigator.clipboard.writeText(url);
      }
      showToast('Marketplace link copied');
    } catch {
      try {
        await navigator.clipboard.writeText(url);
        showToast('Marketplace link copied');
      } catch {
        // ignore clipboard restriction
      }
    }
  };

  const openSignInModal = (contextMessage?: string) => {
    setSignInContextMsg(contextMessage);
    setIsSignInModalOpen(true);
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setHasLoadedUserDoc(false);
    setIsOnboardingOpen(false);
    setWorkspace((prev) => ({
      ...prev,
      favorites: [],
      followedShopIds: [],
      likedReelIds: [],
      likedCommentIds: [],
      collections: [],
      profile: EMPTY_PROFILE,
      onboardingComplete: undefined,
      onboardingPrefs: undefined,
    }));
    setReadThreadIds([]);
    showToast('Signed out');
  };

  const navigateTo = (view: AppView) => {
    if (
      (view.type === 'profile' ||
        view.type === 'reels' ||
        view.type === 'notifications' ||
        view.type === 'messages' ||
        view.type === 'wallet' ||
        view.type === 'settings') &&
      currentView.type !== 'profile' &&
      currentView.type !== 'reels' &&
      currentView.type !== 'notifications' &&
      currentView.type !== 'messages' &&
      currentView.type !== 'wallet' &&
      currentView.type !== 'settings'
    ) {
      setPreviousNonProfileView(currentView);
    }
    if (view.type === 'product') {
      setWorkspace((prev) => ({
        ...prev,
        recentlyViewedIds: [
          view.productId,
          ...prev.recentlyViewedIds.filter((id) => id !== view.productId),
        ].slice(0, 8),
      }));
      if (user && !viewedProductsSessionRef.current.has(view.productId)) {
        viewedProductsSessionRef.current.add(view.productId);
        updateDoc(doc(db, 'products', view.productId), {
          viewsCount: increment(1),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    }
    setCurrentView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCurrencyChange = (currency: CurrencyCode) => {
    setWorkspace((prev) => {
      const next = { ...prev, preferredCurrency: currency };
      void syncUserWorkspaceToCloud(next);
      return next;
    });
  };

  const handleSelectCategory = (cat: CategoryName) => {
    setSelectedCategory(cat);
    if (cat !== 'All' && currentView.type !== 'explore') {
      navigateTo({ type: 'explore' });
    } else if (currentView.type !== 'home' && currentView.type !== 'explore') {
      navigateTo({ type: 'explore' });
    }
  };

  const handleToggleFavorite = (productId: string) => {
    if (!user) {
      openSignInModal('Sign in to Afro Digitals to save items to your favorites.');
      return;
    }
    const exists = workspace.favorites.includes(productId);
    const prod = products.find((p) => p.id === productId);
    setWorkspace((prev) => {
      const favorites = exists
        ? prev.favorites.filter((id) => id !== productId)
        : [productId, ...prev.favorites];
      showToast(exists ? 'Removed from Favorites' : 'Saved to Favorites');
      const next = { ...prev, favorites };
      void syncUserWorkspaceToCloud(next);
      return next;
    });
    if (user && prod && !(exists && (prod.favoritesCount ?? 0) <= 0)) {
      updateDoc(doc(db, 'products', productId), {
        favoritesCount: increment(exists ? -1 : 1),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  };

  const handleToggleFollowShop = (shopId: string) => {
    if (!user) {
      openSignInModal('Sign in to Afro Digitals to follow independent studios.');
      return;
    }
    const exists = workspace.followedShopIds.includes(shopId);
    const shop = shops.find((s) => s.id === shopId);
    setWorkspace((prev) => {
      const followedShopIds = exists
        ? prev.followedShopIds.filter((id) => id !== shopId)
        : [...prev.followedShopIds, shopId];
      showToast(exists ? 'Unfollowed shop' : 'Following shop');
      const next = { ...prev, followedShopIds };
      void syncUserWorkspaceToCloud(next);
      return next;
    });
    if (user && shop && !(exists && (shop.followers ?? 0) <= 0)) {
      updateDoc(doc(db, 'shops', shopId), {
        followers: increment(exists ? -1 : 1),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  };

  const handleAddToCart = (
    product: Product,
    license: LicenseTier = 'Personal',
    personalization?: string,
    buyNow = false,
    selectedVariations?: Record<string, string>,
    variationPriceDelta = 0
  ) => {
    const varKey = JSON.stringify(selectedVariations ?? {});
    setWorkspace((prev) => {
      const existing = prev.cart.find(
        (c) =>
          c.productId === product.id &&
          c.license === license &&
          (c.personalization ?? '') === (personalization ?? '') &&
          JSON.stringify(c.selectedVariations ?? {}) === varKey
      );
      const cart = existing
        ? prev.cart.map((c) =>
            c.id === existing.id ? { ...c, quantity: c.quantity + 1 } : c
          )
        : [
            ...prev.cart,
            {
              id: `ci-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              productId: product.id,
              shopId: product.shopId,
              license,
              quantity: 1,
              ...(personalization ? { personalization } : {}),
              ...(selectedVariations && Object.keys(selectedVariations).length > 0
                ? { selectedVariations }
                : {}),
              ...(variationPriceDelta !== 0 ? { variationPriceDelta } : {}),
            },
          ];
      const next = { ...prev, cart };
      void syncUserWorkspaceToCloud(next);
      return next;
    });

    if (user) {
      updateDoc(doc(db, 'products', product.id), {
        bagAddsCount: increment(1),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }

    if (buyNow) {
      navigateTo({ type: 'checkout' });
    } else {
      showToast('Added to Bag');
      setIsCartOpen(true);
    }
  };

  const handleUpdateCartQty = (cartItemId: string, delta: number) => {
    setWorkspace((prev) => {
      const next = {
        ...prev,
        cart: prev.cart
          .map((c) => (c.id === cartItemId ? { ...c, quantity: c.quantity + delta } : c))
          .filter((c) => c.quantity > 0),
      };
      void syncUserWorkspaceToCloud(next);
      return next;
    });
  };

  const handleRemoveCartItem = (cartItemId: string) => {
    setWorkspace((prev) => {
      const next = {
        ...prev,
        cart: prev.cart.filter((c) => c.id !== cartItemId),
      };
      void syncUserWorkspaceToCloud(next);
      return next;
    });
  };

  const handleSaveForLater = (cartItemId: string) => {
    setWorkspace((prev) => {
      const target = prev.cart.find((c) => c.id === cartItemId);
      if (!target) return prev;
      const next: GuestWorkspace = {
        ...prev,
        cart: prev.cart.filter((c) => c.id !== cartItemId),
        savedForLater: [
          target,
          ...prev.savedForLater.filter((s) => s.id !== cartItemId),
        ].slice(0, 50),
      };
      void syncUserWorkspaceToCloud(next);
      return next;
    });
    showToast('Saved for later');
  };

  const handleMoveSavedToCart = (savedItemId: string) => {
    setWorkspace((prev) => {
      const target = prev.savedForLater.find((s) => s.id === savedItemId);
      if (!target) return prev;
      const next: GuestWorkspace = {
        ...prev,
        savedForLater: prev.savedForLater.filter((s) => s.id !== savedItemId),
        cart: [...prev.cart, target].slice(0, 50),
      };
      void syncUserWorkspaceToCloud(next);
      return next;
    });
    showToast('Moved back to Bag');
  };

  const handleRemoveSavedItem = (savedItemId: string) => {
    setWorkspace((prev) => {
      const next: GuestWorkspace = {
        ...prev,
        savedForLater: prev.savedForLater.filter((s) => s.id !== savedItemId),
      };
      void syncUserWorkspaceToCloud(next);
      return next;
    });
  };

  const handleMarkNotificationsRead = () => {
    const readStamp = new Date().toISOString();
    setWorkspace((prev) => {
      const next: GuestWorkspace = { ...prev, notificationsReadAt: readStamp };
      void syncUserWorkspaceToCloud(next);
      return next;
    });
  };

  const handleSearchTag = (tag: string) => {
    setSelectedCategory('All');
    setSearchQuery(tag);
    navigateTo({ type: 'explore' });
  };

  const handleUpdateShopPref = (
    shopId: string,
    patch: Partial<ShopCartPreferences>
  ) => {
    setWorkspace((prev) => ({
      ...prev,
      shopPrefs: {
        ...prev.shopPrefs,
        [shopId]: {
          isGift: prev.shopPrefs[shopId]?.isGift ?? false,
          giftNote: prev.shopPrefs[shopId]?.giftNote ?? '',
          couponCode: prev.shopPrefs[shopId]?.couponCode,
          ...patch,
        },
      },
    }));
  };

  const handleCreateCollection = (
    name: string,
    description: string,
    initialProductId?: string
  ) => {
    if (!user) {
      openSignInModal('Sign in to Afro Digitals to create and save curated collections.');
      return;
    }
    const col: UserCollection = {
      id: `col-${Date.now()}`,
      name,
      description,
      productIds: initialProductId ? [initialProductId] : [],
      createdAt: new Date().toISOString().slice(0, 10),
    };
    setWorkspace((prev) => {
      const next = { ...prev, collections: [col, ...prev.collections] };
      void syncUserWorkspaceToCloud(next);
      return next;
    });
    showToast(`Created collection "${name}"`);
  };

  const syncPublicCollectionDoc = async (col: UserCollection) => {
    if (!user) return;
    const existsRemote = publicCollections.some((pc) => pc.id === col.id);
    const title = col.name.trim().length >= 2 ? col.name.trim().slice(0, 80) : 'Moodboard';
    const description = col.description.trim().slice(0, 240);
    const ownerName = (
      workspace.profile.displayName ||
      user.displayName ||
      'Collector'
    ).slice(0, 80);
    const ownerHandle = (workspace.profile.handle || '@collector').slice(0, 60);
    const ownerAvatarUrl =
      workspace.profile.avatarUrl && workspace.profile.avatarUrl.length <= 245000
        ? workspace.profile.avatarUrl
        : undefined;

    if (!col.isPublic) {
      if (existsRemote) {
        await deleteDoc(doc(db, 'publicCollections', col.id)).catch(() => {});
      }
      return;
    }

    if (existsRemote) {
      await updateDoc(
        doc(db, 'publicCollections', col.id),
        stripUndefined({
          title,
          description,
          productIds: col.productIds.slice(0, 60),
          ownerName,
          ownerHandle,
          ownerAvatarUrl,
          updatedAt: serverTimestamp(),
        })
      ).catch(() => {});
    } else {
      await setDoc(
        doc(db, 'publicCollections', col.id),
        stripUndefined({
          ownerUid: user.uid,
          ownerName,
          ownerHandle,
          ownerAvatarUrl,
          title,
          description,
          productIds: col.productIds.slice(0, 60),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      ).catch(() => {});
    }
  };

  const handleToggleCollectionPublic = async (collectionId: string) => {
    if (!user) {
      openSignInModal('Sign in to Afro Digitals to publish a moodboard.');
      return;
    }
    const target = workspace.collections.find((c) => c.id === collectionId);
    if (!target) return;
    const updatedCol: UserCollection = { ...target, isPublic: !target.isPublic };
    const nextCollections = workspace.collections.map((c) =>
      c.id === collectionId ? updatedCol : c
    );
    const nextWorkspace = { ...workspace, collections: nextCollections };
    setWorkspace(nextWorkspace);
    void syncUserWorkspaceToCloud(nextWorkspace);
    await syncPublicCollectionDoc(updatedCol);
    showToast(
      updatedCol.isPublic ? 'Moodboard published to profile' : 'Moodboard set to private'
    );
  };

  const handleAddToCollection = (collectionId: string, productId: string) => {
    if (!user) {
      openSignInModal('Sign in to Afro Digitals to save items to collections.');
      return;
    }
    let updatedPublicCol: UserCollection | undefined;
    setWorkspace((prev) => {
      const collections = prev.collections.map((c) => {
        if (c.id === collectionId && !c.productIds.includes(productId)) {
          const updated = { ...c, productIds: [...c.productIds, productId] };
          if (updated.isPublic) updatedPublicCol = updated;
          return updated;
        }
        return c;
      });
      const next = { ...prev, collections };
      void syncUserWorkspaceToCloud(next);
      return next;
    });
    if (updatedPublicCol) {
      void syncPublicCollectionDoc(updatedPublicCol);
    }
    showToast('Saved to collection');
  };

  const handleRemoveFromCollection = (collectionId: string, productId: string) => {
    if (!user) {
      openSignInModal('Sign in to Afro Digitals to manage collections.');
      return;
    }
    let updatedPublicCol: UserCollection | undefined;
    setWorkspace((prev) => {
      const collections = prev.collections.map((c) => {
        if (c.id === collectionId) {
          const updated = {
            ...c,
            productIds: c.productIds.filter((id) => id !== productId),
          };
          if (updated.isPublic) updatedPublicCol = updated;
          return updated;
        }
        return c;
      });
      const next = { ...prev, collections };
      void syncUserWorkspaceToCloud(next);
      return next;
    });
    if (updatedPublicCol) {
      void syncPublicCollectionDoc(updatedPublicCol);
    }
  };

  const handleLoadPrivateDeliverable = async (
    productId: string
  ): Promise<ProductDeliverablePrivate | null> => {
    if (!user) return null;
    try {
      const snap = await getDoc(doc(db, 'products', productId, 'private', 'deliverable'));
      if (!snap.exists()) {
        const fallbackProd = products.find((p) => p.id === productId);
        if (fallbackProd?.deliverableUrl || fallbackProd?.deliverableFileUrl) {
          return {
            ownerUid: fallbackProd.ownerUid,
            shopId: fallbackProd.shopId,
            deliverableUrl: fallbackProd.deliverableUrl,
            deliverableFileUrl: fallbackProd.deliverableFileUrl,
            deliverableFileName: fallbackProd.deliverableFileName,
            deliverableFileSize: fallbackProd.deliverableFileSize,
            deliverableNote: fallbackProd.deliverableNote,
            assetVersion: fallbackProd.assetVersion ?? 1,
          };
        }
        return null;
      }
      const data = snap.data();
      return {
        ownerUid: String(data.ownerUid ?? ''),
        shopId: String(data.shopId ?? ''),
        deliverableUrl:
          typeof data.deliverableUrl === 'string' ? data.deliverableUrl : undefined,
        deliverableFileUrl:
          typeof data.deliverableFileUrl === 'string' ? data.deliverableFileUrl : undefined,
        deliverableFileName:
          typeof data.deliverableFileName === 'string' ? data.deliverableFileName : undefined,
        deliverableFileSize:
          typeof data.deliverableFileSize === 'string' ? data.deliverableFileSize : undefined,
        deliverableNote:
          typeof data.deliverableNote === 'string' ? data.deliverableNote : undefined,
        assetVersion: typeof data.assetVersion === 'number' ? data.assetVersion : 1,
      };
    } catch {
      return null;
    }
  };

  const handleCompleteOrder = async (params: {
    buyerEmail: string;
    paymentMethod: string;
    paymentProvider: string;
    paymentReference?: string;
  }): Promise<Order> => {
    if (!user) {
      throw new Error('Authentication required to place order.');
    }

    const productMap = new Map(liveProducts.map((p) => [p.id, p]));
    const shopMap = new Map(liveShops.map((s) => [s.id, s]));

    // Group cart items per sellerUid so every seller receives their own Firestore order
    const sellerGroups = new Map<
      string,
      {
        items: OrderItem[];
        shopItemsMap: Map<string, CartItem[]>;
        shopTotals: Map<string, number>;
      }
    >();
    const allOrderItems: OrderItem[] = [];
    const productQtyBought = new Map<string, number>();
    const shopQtySold = new Map<string, number>();

    let grandSubtotal = 0;
    let grandDiscount = 0;

    workspace.cart.forEach((ci) => {
      const p = productMap.get(ci.productId);
      const s = shopMap.get(ci.shopId);
      if (!p || !s) return;
      const sellerUid = s.ownerUid || p.ownerUid;
      const effective = getEffectiveProductPrice(p, s, {
        license: ci.license,
        variationDelta: ci.variationPriceDelta ?? 0,
        currency: workspace.preferredCurrency,
      });
      const unitPrice = effective.unitPrice;
      const lineTotal = unitPrice * ci.quantity;
      grandSubtotal += lineTotal;

      productQtyBought.set(p.id, (productQtyBought.get(p.id) ?? 0) + ci.quantity);
      shopQtySold.set(s.id, (shopQtySold.get(s.id) ?? 0) + ci.quantity);

      const orderItem: OrderItem = {
        productId: p.id,
        shopId: p.shopId,
        sellerUid,
        title: p.title,
        shopName: s.name,
        pricePaid: unitPrice,
        license: ci.license,
        quantity: ci.quantity,
        ...(ci.personalization ? { personalization: ci.personalization } : {}),
        ...(ci.selectedVariations ? { selectedVariations: ci.selectedVariations } : {}),
        ...(ci.variationPriceDelta ? { variationPriceDelta: ci.variationPriceDelta } : {}),
        fileFormats: p.fileFormats,
        ...(p.imageUrl ? { imageUrl: p.imageUrl } : {}),
        ...(p.artworkTheme ? { artworkTheme: p.artworkTheme } : {}),
        ...(p.deliverableType ? { deliverableType: p.deliverableType } : {}),
        ...(p.deliverableFileName ? { deliverableFileName: p.deliverableFileName } : {}),
        ...(p.deliverableNote ? { deliverableNote: p.deliverableNote } : {}),
        ...(p.serviceTurnaround ? { serviceTurnaround: p.serviceTurnaround } : {}),
        assetVersionAtPurchase: p.assetVersion ?? 1,
      };
      allOrderItems.push(orderItem);

      const group = sellerGroups.get(sellerUid) ?? {
        items: [],
        shopItemsMap: new Map<string, CartItem[]>(),
        shopTotals: new Map<string, number>(),
      };
      group.items.push(orderItem);
      const existingShopCart = group.shopItemsMap.get(ci.shopId) ?? [];
      existingShopCart.push(ci);
      group.shopItemsMap.set(ci.shopId, existingShopCart);
      group.shopTotals.set(ci.shopId, (group.shopTotals.get(ci.shopId) ?? 0) + lineTotal);
      sellerGroups.set(sellerUid, group);
    });

    if (allOrderItems.length === 0) {
      throw new Error('The items in your bag are no longer available. Please refresh your bag.');
    }

    const baseOrderNumber = `AFRO-${Math.floor(1050 + Math.random() * 8900)}`;
    const createdOrderIds: string[] = [];

    for (const [sellerUid, group] of sellerGroups.entries()) {
      let groupSub = 0;
      let groupDisc = 0;
      group.shopTotals.forEach((shopSub, shopId) => {
        groupSub += shopSub;
        const shop = shopMap.get(shopId);
        const shopCartItems = group.shopItemsMap.get(shopId) ?? [];
        const bundle = computeShopBundleDiscount({
          items: shopCartItems,
          shop,
          shopSubtotal: shopSub,
        });
        const bundleDisc = bundle.discountAmount;
        const postBundleSub = Math.max(0, shopSub - bundleDisc);

        let couponDisc = 0;
        const code = workspace.shopPrefs[shopId]?.couponCode;
        if (code) {
          const coupon = coupons.find(
            (c) =>
              c.shopId === shopId &&
              c.active &&
              c.code.toUpperCase() === code.toUpperCase()
          );
          if (coupon) {
            couponDisc = (postBundleSub * coupon.discountPercent) / 100;
          }
        }
        groupDisc += bundleDisc + couponDisc;
      });
      grandDiscount += groupDisc;

      const hasService = group.items.some((i) => i.deliverableType === 'digital_service');
      const initialFulfillment: OrderFulfillmentStatus = hasService
        ? 'pending_brief'
        : 'instant_ready';

      const commissionRate = 0.01;
      const groupTotal = Number(Math.max(0, groupSub - groupDisc).toFixed(2));
      const platformFee = Number((groupTotal * commissionRate).toFixed(2));
      const sellerNet = Number(Math.max(0, groupTotal - platformFee).toFixed(2));

      const orderId = `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      try {
        await setDoc(
          doc(db, 'orders', orderId),
          stripUndefined({
            buyerUid: user.uid,
            sellerUid,
            orderNumber: baseOrderNumber,
            buyerEmail: params.buyerEmail,
            paymentProvider: params.paymentProvider,
            paymentReference: params.paymentReference,
            currency: workspace.preferredCurrency,
            subtotal: Number(groupSub.toFixed(2)),
            discount: Number(groupDisc.toFixed(2)),
            commissionRate,
            platformFee,
            sellerNet,
            total: groupTotal,
            status: 'Confirmed — Instant Download Ready',
            fulfillmentStatus: initialFulfillment,
            items: group.items.map((item) => stripUndefined({ ...item })),
            createdAt: serverTimestamp(),
          })
        );
        createdOrderIds.push(orderId);

        if (sellerUid !== user.uid) {
          const itemTitles = group.items
            .map((i) => i.title)
            .slice(0, 2)
            .join(', ');
          void dispatchPushNotification({
            recipientUid: sellerUid,
            kind: 'sale',
            title: `New Studio Sale · ${baseOrderNumber}`,
            body: itemTitles || 'A buyer just completed Yoco checkout in your studio.',
            url: '/?view=sell&tab=orders',
          });
        }

        // Grant verified buyer entitlement records immediately after order creation
        const uniqueProductIds = Array.from(new Set(group.items.map((i) => i.productId)));
        await Promise.all(
          uniqueProductIds.map((pid) =>
            setDoc(doc(db, 'entitlements', `${user.uid}_${pid}`), {
              buyerUid: user.uid,
              productId: pid,
              orderId,
              createdAt: serverTimestamp(),
            }).catch(() => {})
          )
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `orders/${orderId}`);
      }
    }

    // Increment sales & decrement limited slots cleanly within Firestore counter bounds
    if (user) {
      productQtyBought.forEach((qty, pid) => {
        const prod = productMap.get(pid);
        const boundedQty = Math.min(25, Math.max(1, Math.round(qty)));
        if (prod && typeof prod.availableSlots === 'number') {
          updateDoc(doc(db, 'products', pid), {
            salesCount: increment(boundedQty),
            availableSlots: Math.max(0, prod.availableSlots - boundedQty),
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        } else {
          updateDoc(doc(db, 'products', pid), {
            salesCount: increment(boundedQty),
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
      });

      shopQtySold.forEach((qty, sid) => {
        const boundedQty = Math.min(25, Math.max(1, Math.round(qty)));
        updateDoc(doc(db, 'shops', sid), {
          totalSales: increment(boundedQty),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      });
    }

    // Enrich instant receipt items with unlocked private deliverable links for immediate CheckoutView download
    const enrichedItems = await Promise.all(
      allOrderItems.map(async (item) => {
        const resolved = await handleLoadPrivateDeliverable(item.productId);
        if (!resolved) return item;
        return {
          ...item,
          ...(resolved.deliverableUrl ? { deliverableUrl: resolved.deliverableUrl } : {}),
          ...(resolved.deliverableFileUrl ? { deliverableFileUrl: resolved.deliverableFileUrl } : {}),
          ...(resolved.deliverableFileName ? { deliverableFileName: resolved.deliverableFileName } : {}),
          ...(resolved.deliverableNote ? { deliverableNote: resolved.deliverableNote } : {}),
        };
      })
    );

    const clearedWorkspace: GuestWorkspace = {
      ...workspace,
      cart: [],
      shopPrefs: {},
    };
    setWorkspace(clearedWorkspace);
    void syncUserWorkspaceToCloud(clearedWorkspace);

    const receiptTotal = Number(Math.max(0, grandSubtotal - grandDiscount).toFixed(2));
    const receiptFee = Number((receiptTotal * 0.01).toFixed(2));
    const receiptSellerNet = Number(Math.max(0, receiptTotal - receiptFee).toFixed(2));

    return {
      id: createdOrderIds[0] ?? `receipt-${Date.now()}`,
      buyerUid: user.uid,
      sellerUid: enrichedItems[0]?.sellerUid ?? user.uid,
      orderNumber: baseOrderNumber,
      createdAt: new Date().toISOString().slice(0, 10),
      buyerEmail: params.buyerEmail,
      paymentMethod: params.paymentMethod,
      paymentProvider: params.paymentProvider,
      paymentReference: params.paymentReference,
      currency: workspace.preferredCurrency,
      subtotal: Number(grandSubtotal.toFixed(2)),
      discount: Number(grandDiscount.toFixed(2)),
      commissionRate: 0.01,
      platformFee: receiptFee,
      sellerNet: receiptSellerNet,
      total: receiptTotal,
      status: 'Confirmed — Instant Download Ready',
      fulfillmentStatus: enrichedItems.some((i) => i.deliverableType === 'digital_service')
        ? 'pending_brief'
        : 'instant_ready',
      items: enrichedItems,
    };
  };

  const handleUpdateOrderFulfillment = async (
    orderId: string,
    patch: {
      fulfillmentStatus: OrderFulfillmentStatus;
      deliveredFileUrl?: string;
      deliveredFileName?: string;
      deliveredNote?: string;
      proofImageUrl?: string;
      proofNote?: string;
    }
  ) => {
    if (!user) return;
    try {
      await updateDoc(
        doc(db, 'orders', orderId),
        stripUndefined({
          fulfillmentStatus: patch.fulfillmentStatus,
          deliveredFileUrl: patch.deliveredFileUrl ? patch.deliveredFileUrl : deleteField(),
          deliveredFileName: patch.deliveredFileName ? patch.deliveredFileName : deleteField(),
          deliveredNote: patch.deliveredNote ? patch.deliveredNote.slice(0, 1000) : deleteField(),
          proofImageUrl:
            patch.proofImageUrl && patch.proofImageUrl.length <= 345000
              ? patch.proofImageUrl
              : 'proofImageUrl' in patch
                ? deleteField()
                : undefined,
          proofNote:
            patch.proofNote
              ? patch.proofNote.slice(0, 600)
              : 'proofNote' in patch
                ? deleteField()
                : undefined,
          updatedAt: serverTimestamp(),
        })
      );
      showToast(
        patch.fulfillmentStatus === 'proof_submitted'
          ? 'Proof sent to buyer for approval'
          : 'Order delivery updated'
      );
      const targetOrder = orders.find((o) => o.id === orderId);
      if (targetOrder && targetOrder.buyerUid !== user.uid) {
        void dispatchPushNotification({
          recipientUid: targetOrder.buyerUid,
          kind: 'order',
          title:
            patch.fulfillmentStatus === 'proof_submitted'
              ? `Proof Ready · ${targetOrder.orderNumber}`
              : `Order Updated · ${targetOrder.orderNumber}`,
          body:
            patch.fulfillmentStatus === 'proof_submitted'
              ? 'Review and approve your creative proof in Orders.'
              : 'Your digital order status or file delivery was updated.',
          url: '/?view=orders&tab=purchases',
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    }
  };

  const handleRespondToProof = async (
    orderId: string,
    decision: 'approve' | 'revision',
    revisionNote?: string
  ) => {
    if (!user) return;
    try {
      await updateDoc(
        doc(db, 'orders', orderId),
        decision === 'approve'
          ? {
              fulfillmentStatus: 'delivered',
              revisionRequestNote: deleteField(),
              updatedAt: serverTimestamp(),
            }
          : {
              fulfillmentStatus: 'in_progress',
              revisionRequestNote:
                revisionNote?.trim().slice(0, 600) || 'Revision requested by buyer.',
              updatedAt: serverTimestamp(),
            }
      );
      showToast(
        decision === 'approve'
          ? 'Proof approved — order marked delivered!'
          : 'Revision note sent to studio'
      );
      const targetOrder = orders.find((o) => o.id === orderId);
      if (targetOrder && targetOrder.sellerUid !== user.uid) {
        void dispatchPushNotification({
          recipientUid: targetOrder.sellerUid,
          kind: 'order',
          title:
            decision === 'approve'
              ? `Proof Approved · ${targetOrder.orderNumber}`
              : `Revision Requested · ${targetOrder.orderNumber}`,
          body:
            decision === 'approve'
              ? 'Buyer approved your proof and marked the order delivered.'
              : (revisionNote?.trim() || 'Buyer requested a revision on your proof.').slice(0, 140),
          url: '/?view=sell&tab=orders',
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    }
  };

  const handleSubmitReview = async (
    productId: string,
    shopId: string,
    rating: number,
    comment: string,
    license: LicenseTier,
    photoUrl?: string
  ) => {
    if (!user) {
      openSignInModal('Sign in to Afro Digitals to publish your review.');
      return;
    }
    const verifiedPurchase = orders.some(
      (ord) => ord.buyerUid === user.uid && ord.items.some((i) => i.productId === productId)
    );
    const reviewId = `rev-${Date.now()}`;
    try {
      await setDoc(
        doc(db, 'reviews', reviewId),
        stripUndefined({
          productId,
          shopId,
          authorUid: user.uid,
          authorName: workspace.profile.displayName || user.displayName || 'Collector',
          authorLocation: workspace.profile.location || 'Afro Digitals Buyer',
          rating: Math.min(5, Math.max(1, Math.round(rating))),
          comment: comment.trim().slice(0, 1000),
          purchasedLicense: license,
          verifiedPurchase,
          photoUrl: photoUrl && photoUrl.length <= 245000 ? photoUrl : undefined,
          createdAt: serverTimestamp(),
        })
      );
      showToast('Review published');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `reviews/${reviewId}`);
    }
  };

  const handleReplyToReview = async (reviewId: string, replyText: string) => {
    if (!user || !userShop) return;
    const cleaned = replyText.trim().slice(0, 800);
    if (!cleaned) return;
    try {
      await updateDoc(doc(db, 'reviews', reviewId), {
        sellerReply: cleaned,
        sellerReplyDate: new Date().toISOString().slice(0, 10),
      });
      showToast('Seller reply published');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `reviews/${reviewId}`);
    }
  };

  const handleSendRichMessage = async (params: {
    threadId?: string;
    shopId: string;
    productId?: string;
    buyerUid?: string;
    text: string;
    stickerId?: string;
    sharedProductId?: string;
  }): Promise<string | undefined> => {
    if (!user) {
      openSignInModal('Sign in to Afro Digitals to message creative studios.');
      return undefined;
    }
    const shop = liveShops.find((s) => s.id === params.shopId);
    const prod = params.productId ? liveProducts.find((p) => p.id === params.productId) : undefined;
    const sellerUid = shop?.ownerUid ?? user.uid;
    const trimmedText = params.text.trim().slice(0, 1500);
    const lastMessagePreview =
      trimmedText ||
      (params.stickerId
        ? 'Sent a sticker ✨'
        : params.sharedProductId
          ? 'Shared a digital listing 🛍️'
          : '');

    const targetBuyerUid = params.buyerUid ?? user.uid;
    const existingThread =
      (params.threadId ? threads.find((t) => t.id === params.threadId) : undefined) ??
      threads.find((t) => t.shopId === params.shopId && t.buyerUid === targetBuyerUid);

    const resolvedBuyerUid = existingThread?.buyerUid ?? targetBuyerUid;
    const threadId = existingThread?.id ?? `thread-${Date.now()}`;
    const messageId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const senderRole =
      (existingThread?.sellerUid ?? sellerUid) === user.uid && resolvedBuyerUid !== user.uid
        ? 'seller'
        : 'buyer';

    try {
      if (existingThread) {
        await updateDoc(doc(db, 'threads', threadId), {
          lastMessage: lastMessagePreview.slice(0, 500),
          lastSenderUid: user.uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(
          doc(db, 'threads', threadId),
          stripUndefined({
            shopId: params.shopId,
            productId: params.productId,
            buyerUid: resolvedBuyerUid,
            sellerUid,
            subject: (
              prod
                ? `Question about ${prod.title}`
                : `Conversation with ${shop?.name ?? 'Studio'}`
            ).slice(0, 160),
            lastMessage: lastMessagePreview.slice(0, 500),
            lastSenderUid: user.uid,
            updatedAt: serverTimestamp(),
          })
        );
      }

      await setDoc(
        doc(db, 'threads', threadId, 'messages', messageId),
        stripUndefined({
          senderUid: user.uid,
          senderRole,
          text: trimmedText,
          stickerId: params.stickerId,
          sharedProductId: params.sharedProductId,
          createdAt: serverTimestamp(),
        })
      );

      setReadThreadIds((prev) => (prev.includes(threadId) ? prev : [...prev, threadId]));

      const recipientUid = senderRole === 'seller' ? resolvedBuyerUid : sellerUid;
      if (recipientUid && recipientUid !== user.uid) {
        const senderTitle =
          senderRole === 'seller'
            ? `${shop?.name ?? 'Creative Studio'} sent a message`
            : `Message from ${workspace.profile.displayName || user.displayName || 'Collector'}`;
        void dispatchPushNotification({
          recipientUid,
          kind: 'message',
          title: senderTitle,
          body: lastMessagePreview.slice(0, 140) || 'Open Afro Digitals Messages to reply.',
          url: `/?view=messages&threadId=${encodeURIComponent(threadId)}`,
        });
      }
      return threadId;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `threads/${threadId}`);
    }
  };

  const handleReactToMessage = async (
    threadId: string,
    messageId: string,
    reaction: string
  ) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'threads', threadId, 'messages', messageId), {
        reaction: reaction ? reaction.slice(0, 16) : deleteField(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `threads/${threadId}/messages/${messageId}`);
    }
  };

  const handleSendThreadMessage = async (threadId: string, text: string) => {
    if (!user) return;
    const thread = threads.find((t) => t.id === threadId);
    if (!thread) return;
    await handleSendRichMessage({
      threadId: thread.id,
      shopId: thread.shopId,
      productId: thread.productId,
      text,
    });
  };

  const handleMarkThreadRead = (threadId: string) => {
    setReadThreadIds((prev) => (prev.includes(threadId) ? prev : [...prev, threadId]));
    setThreads((prev) =>
      prev.map((t) => (t.id === threadId ? { ...t, unread: false } : t))
    );
  };

  // Seller Studio Cloud Handlers
  const handleCreateShop = async (shopData: {
    name: string;
    ownerName: string;
    location: string;
    region: AfricaRegion;
    payoutCurrency: CurrencyCode;
    acceptedPaymentMethods: string[];
    tagline: string;
    announcement: string;
    story: string;
  }) => {
    if (!user) {
      openSignInModal('Sign in to Afro Digitals to launch your creator shop.');
      return;
    }
    const cleanName = shopData.name.trim().slice(0, 80);
    const cleanOwner = shopData.ownerName.trim().slice(0, 80);
    const cleanLocation = (shopData.location.trim() || 'Johannesburg, South Africa').slice(0, 100);
    const cleanTagline = (
      shopData.tagline.trim() || 'Original digital artwork, templates, links & creative services'
    ).slice(0, 180);
    if (cleanName.length < 2 || cleanOwner.length < 2) {
      throw new Error('Shop name and creator name must each be at least 2 characters.');
    }
    const shopId = `shop-${Date.now()}`;
    const slug = slugifyShopName(cleanName);
    try {
      await setDoc(doc(db, 'shops', shopId), {
        ownerUid: user.uid,
        slug,
        name: cleanName,
        ownerName: cleanOwner,
        location: cleanLocation,
        region: shopData.region,
        tagline: cleanTagline,
        announcement: shopData.announcement.trim().slice(0, 400),
        story: shopData.story.trim().slice(0, 2000),
        rating: 5.0,
        reviewCount: 0,
        totalSales: 0,
        followers: 0,
        responseTime: 'Within 1 hour',
        joinedYear: new Date().getFullYear(),
        accentColor: '#F1641E',
        bannerPattern: 'adinkra_poster',
        acceptedPaymentMethods: shopData.acceptedPaymentMethods.slice(0, 10),
        payoutCurrency: shopData.payoutCurrency,
        connectedAccounts: [],
        sections: ['Featured', 'Digital Downloads'],
        policies: {
          downloads: 'Instant digital delivery immediately after checkout.',
          refunds: 'Reach out anytime for formatting or sizing assistance.',
          customOrders: 'Custom commissions open via studio messages.',
        },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast(`${cleanName} is now live!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `shops/${shopId}`);
    }
  };

  const handleUpdateConnectedAccounts = async (accounts: SellerPaymentAccount[]) => {
    if (!user || !userShop) return;
    const cleanAccounts = accounts.slice(0, 8).map((acc) => stripUndefined({ ...acc }));
    const activeLabels = accounts
      .filter((a) => a.enabled)
      .slice(0, 10)
      .map((a) => `${a.label} (${a.currency})`);
    try {
      await updateDoc(doc(db, 'shops', userShop.id), {
        connectedAccounts: cleanAccounts,
        acceptedPaymentMethods: activeLabels,
        updatedAt: serverTimestamp(),
      });
      showToast('Connected Yoco & bank accounts updated');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `shops/${userShop.id}`);
    }
  };

  const handleSavePayoutSettings = async (settings: ShopPayoutSettings) => {
    if (!user || !userShop) return;
    const pk = (settings.yocoPublicKey ?? '').trim().slice(0, 120);
    if (pk.toLowerCase().includes('sk_')) {
      throw new Error('Secret keys (sk_...) cannot be saved to Firestore.');
    }
    const checkoutUrl = (settings.yocoCheckoutUrl ?? '').trim().slice(0, 300);
    if (checkoutUrl && !checkoutUrl.startsWith('https://')) {
      throw new Error('Yoco payment URL must start with https://');
    }
    const payload = stripUndefined({
      ownerUid: user.uid,
      payoutMethod: settings.payoutMethod,
      settlementCurrency: settings.settlementCurrency,
      accountLabel: settings.accountLabel.trim().slice(0, 120),
      yocoPublicKey: pk || undefined,
      yocoCheckoutUrl: checkoutUrl || undefined,
      merchantCode: settings.merchantCode?.trim().slice(0, 80) || undefined,
      bankName: settings.bankName?.trim().slice(0, 100) || undefined,
      bankCountry: settings.bankCountry?.trim().slice(0, 60) || undefined,
      bankBranchCode: settings.bankBranchCode?.trim().slice(0, 40) || undefined,
      bankAccountHolder: settings.bankAccountHolder?.trim().slice(0, 100) || undefined,
      bankAccountLast4: settings.bankAccountLast4?.replace(/\D/g, '').slice(-4).slice(0, 10) || undefined,
      bankAccountType: settings.bankAccountType || undefined,
      updatedAt: serverTimestamp(),
    });
    try {
      await setDoc(doc(db, 'shops', userShop.id, 'private', 'payout'), payload);
      await updateDoc(doc(db, 'shops', userShop.id), {
        payoutCurrency: settings.settlementCurrency,
        updatedAt: serverTimestamp(),
      });
      showToast('Yoco & local bank payout settings saved');
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `shops/${userShop.id}/private/payout`
      );
    }
  };

  const handleCreateListing = async (
    draft: Omit<
      Product,
      'id' | 'ownerUid' | 'createdAt' | 'rating' | 'reviewCount' | 'favoritesCount' | 'salesCount'
    >
  ) => {
    if (!user) return;
    const productId = `prod-${Date.now()}`;
    const version = Math.max(1, Math.min(1000, Math.round(draft.assetVersion ?? 1)));
    const versionDate = (draft.assetUpdatedAt ?? new Date().toISOString().slice(0, 10)).slice(0, 40);
    const boundedTitle = draft.title.trim().slice(0, 140);
    const boundedDescription = draft.description.trim().slice(0, 3000);
    const boundedPrice = Number(Math.min(100000, Math.max(0.1, Number(draft.price) || 12)).toFixed(2));
    const boundedImageUrl =
      draft.imageUrl && draft.imageUrl.length <= 440000 ? draft.imageUrl : undefined;
    const boundedThumbnails = (draft.thumbnails ?? [])
      .filter((t) => typeof t === 'string' && t.length <= 245000)
      .slice(0, 4);
    try {
      await setDoc(
        doc(db, 'products', productId),
        stripUndefined({
          shopId: draft.shopId,
          ownerUid: user.uid,
          title: boundedTitle,
          category: draft.category,
          shopSection: (draft.shopSection || 'Featured').slice(0, 60),
          price: boundedPrice,
          originalPrice:
            typeof draft.originalPrice === 'number' && draft.originalPrice > boundedPrice
              ? Number(Math.min(200000, draft.originalPrice).toFixed(2))
              : undefined,
          listingCurrency: draft.listingCurrency,
          regionalPrices:
            draft.regionalPrices && Object.keys(draft.regionalPrices).length > 0
              ? draft.regionalPrices
              : undefined,
          imageUrl: boundedImageUrl,
          thumbnails: boundedThumbnails,
          previewVideoUrl:
            draft.previewVideoUrl && draft.previewVideoUrl.length <= 500
              ? draft.previewVideoUrl
              : undefined,
          previewVideoPosterUrl:
            draft.previewVideoPosterUrl && draft.previewVideoPosterUrl.length <= 145000
              ? draft.previewVideoPosterUrl
              : undefined,
          previewAudioUrl:
            draft.previewAudioUrl && draft.previewAudioUrl.length <= 500
              ? draft.previewAudioUrl
              : undefined,
          audioBpm:
            typeof draft.audioBpm === 'number' && draft.audioBpm >= 40 && draft.audioBpm <= 260
              ? Math.round(draft.audioBpm)
              : undefined,
          audioKey: draft.audioKey ? draft.audioKey.slice(0, 24) : undefined,
          previewFontUrl:
            draft.previewFontUrl && draft.previewFontUrl.length <= 500
              ? draft.previewFontUrl
              : undefined,
          roomPreviewEnabled: draft.roomPreviewEnabled,
          artworkTheme: draft.artworkTheme,
          deliverableType: draft.deliverableType,
          deliverableFileName: draft.deliverableFileName?.slice(0, 150),
          deliverableFileSize: draft.deliverableFileSize?.slice(0, 40),
          deliverableNote: draft.deliverableNote?.slice(0, 1000),
          assetVersion: version,
          assetUpdatedAt: versionDate,
          serviceTurnaround: draft.serviceTurnaround?.slice(0, 120),
          variations: draft.variations?.slice(0, 2),
          availableSlots:
            typeof draft.availableSlots === 'number'
              ? Math.min(1000, Math.max(0, Math.round(draft.availableSlots)))
              : undefined,
          rating: 5.0,
          reviewCount: 0,
          favoritesCount: 0,
          salesCount: 0,
          viewsCount: 0,
          bagAddsCount: 0,
          fileFormats: (draft.fileFormats.length > 0 ? draft.fileFormats : ['Digital Release']).slice(0, 10),
          fileSize: (draft.fileSize || 'Digital File').slice(0, 40),
          dimensions: (draft.dimensions || 'High Resolution Digital').slice(0, 120),
          description: boundedDescription,
          highlights: (draft.highlights ?? []).slice(0, 10),
          tags: (draft.tags ?? []).slice(0, 13),
          personalizable: draft.personalizable,
          personalizationPrompt: draft.personalizationPrompt?.slice(0, 200),
          licenseMultipliers: draft.licenseMultipliers,
          status: draft.status,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      await setDoc(
        doc(db, 'products', productId, 'private', 'deliverable'),
        stripUndefined({
          ownerUid: user.uid,
          shopId: draft.shopId,
          deliverableUrl: draft.deliverableUrl ? draft.deliverableUrl.slice(0, 500) : undefined,
          deliverableFileUrl:
            draft.deliverableFileUrl && draft.deliverableFileUrl.length <= 245
              ? draft.deliverableFileUrl
              : undefined,
          deliverableFileName: draft.deliverableFileName?.slice(0, 150) || undefined,
          deliverableFileSize: draft.deliverableFileSize?.slice(0, 40) || undefined,
          deliverableNote: draft.deliverableNote?.slice(0, 1000) || undefined,
          assetVersion: version,
          updatedAt: serverTimestamp(),
        })
      );
      showToast('Listing published to Afro Digitals');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `products/${productId}`);
    }
  };

  const handleUpdateListing = async (productId: string, patch: Partial<Product>) => {
    if (!user) return;
    const existingProd = liveProducts.find((p) => p.id === productId);
    const boundedThumbnails =
      'thumbnails' in patch
        ? (patch.thumbnails ?? []).filter((t) => typeof t === 'string' && t.length <= 245000).slice(0, 4)
        : undefined;
    const boundedPrice =
      typeof patch.price === 'number'
        ? Number(Math.min(100000, Math.max(0.1, patch.price)).toFixed(2))
        : undefined;
    const allowedPatch = stripUndefined({
      title: patch.title ? patch.title.trim().slice(0, 140) : undefined,
      category: patch.category,
      shopSection: patch.shopSection ? patch.shopSection.slice(0, 60) : undefined,
      price: boundedPrice,
      originalPrice:
        'originalPrice' in patch
          ? typeof patch.originalPrice === 'number' &&
            patch.originalPrice > (boundedPrice ?? existingProd?.price ?? 0)
            ? Number(Math.min(200000, patch.originalPrice).toFixed(2))
            : deleteField()
          : undefined,
      listingCurrency: 'listingCurrency' in patch ? patch.listingCurrency || deleteField() : undefined,
      regionalPrices:
        'regionalPrices' in patch
          ? patch.regionalPrices && Object.keys(patch.regionalPrices).length > 0
            ? patch.regionalPrices
            : deleteField()
          : undefined,
      imageUrl:
        patch.imageUrl && patch.imageUrl.length <= 440000 ? patch.imageUrl : deleteField(),
      thumbnails: boundedThumbnails ?? [],
      previewVideoUrl:
        patch.previewVideoUrl && patch.previewVideoUrl.length <= 500
          ? patch.previewVideoUrl
          : deleteField(),
      previewVideoPosterUrl:
        patch.previewVideoPosterUrl && patch.previewVideoPosterUrl.length <= 145000
          ? patch.previewVideoPosterUrl
          : deleteField(),
      previewAudioUrl:
        'previewAudioUrl' in patch
          ? patch.previewAudioUrl && patch.previewAudioUrl.length <= 500
            ? patch.previewAudioUrl
            : deleteField()
          : undefined,
      audioBpm:
        'audioBpm' in patch
          ? typeof patch.audioBpm === 'number' && patch.audioBpm >= 40 && patch.audioBpm <= 260
            ? Math.round(patch.audioBpm)
            : deleteField()
          : undefined,
      audioKey: 'audioKey' in patch ? patch.audioKey?.slice(0, 24) || deleteField() : undefined,
      previewFontUrl:
        'previewFontUrl' in patch
          ? patch.previewFontUrl && patch.previewFontUrl.length <= 500
            ? patch.previewFontUrl
            : deleteField()
          : undefined,
      roomPreviewEnabled:
        'roomPreviewEnabled' in patch ? Boolean(patch.roomPreviewEnabled) : undefined,
      artworkTheme: patch.artworkTheme,
      deliverableType: patch.deliverableType,
      deliverableUrl: deleteField(),
      deliverableFileUrl: deleteField(),
      deliverableFileName: patch.deliverableFileName?.slice(0, 150) ?? deleteField(),
      deliverableFileSize: patch.deliverableFileSize?.slice(0, 40) ?? deleteField(),
      deliverableNote: patch.deliverableNote?.slice(0, 1000) ?? deleteField(),
      assetVersion:
        typeof patch.assetVersion === 'number'
          ? Math.max(1, Math.min(1000, Math.round(patch.assetVersion)))
          : undefined,
      assetUpdatedAt:
        'assetUpdatedAt' in patch ? patch.assetUpdatedAt?.slice(0, 40) || deleteField() : undefined,
      serviceTurnaround: patch.serviceTurnaround?.slice(0, 120) ?? deleteField(),
      variations: patch.variations?.slice(0, 2) ?? [],
      availableSlots:
        typeof patch.availableSlots === 'number'
          ? Math.max(0, Math.min(1000, Math.round(patch.availableSlots)))
          : deleteField(),
      fileFormats: patch.fileFormats?.slice(0, 10),
      fileSize: patch.fileSize?.slice(0, 40),
      dimensions: patch.dimensions?.slice(0, 120),
      description: patch.description?.trim().slice(0, 3000),
      highlights: patch.highlights?.slice(0, 10),
      tags: patch.tags?.slice(0, 13),
      personalizable: patch.personalizable,
      personalizationPrompt: patch.personalizationPrompt?.slice(0, 200) ?? deleteField(),
      licenseMultipliers: patch.licenseMultipliers,
      status: patch.status,
      updatedAt: serverTimestamp(),
    });
    try {
      await updateDoc(doc(db, 'products', productId), allowedPatch);

      if (
        'deliverableUrl' in patch ||
        'deliverableFileUrl' in patch ||
        'deliverableFileName' in patch ||
        'deliverableNote' in patch ||
        'assetVersion' in patch
      ) {
        const version = Math.max(
          1,
          Math.min(1000, Math.round(patch.assetVersion ?? existingProd?.assetVersion ?? 1))
        );
        await setDoc(
          doc(db, 'products', productId, 'private', 'deliverable'),
          stripUndefined({
            ownerUid: user.uid,
            shopId: existingProd?.shopId ?? userShop?.id ?? '',
            deliverableUrl: patch.deliverableUrl ? patch.deliverableUrl.slice(0, 500) : undefined,
            deliverableFileUrl:
              patch.deliverableFileUrl && patch.deliverableFileUrl.length <= 245
                ? patch.deliverableFileUrl
                : undefined,
            deliverableFileName: patch.deliverableFileName?.slice(0, 150) || undefined,
            deliverableFileSize: patch.deliverableFileSize?.slice(0, 40) || undefined,
            deliverableNote: patch.deliverableNote?.slice(0, 1000) || undefined,
            assetVersion: version,
            updatedAt: serverTimestamp(),
          })
        );
      }

      showToast(
        patch.assetVersion && existingProd && patch.assetVersion > (existingProd.assetVersion ?? 1)
          ? `Release updated to v${patch.assetVersion} — past buyers notified`
          : 'Listing updated'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `products/${productId}`);
    }
  };

  const handleToggleListingStatus = async (productId: string) => {
    const target = liveProducts.find((p) => p.id === productId);
    if (!target) return;
    const nextStatus = target.status === 'active' ? 'paused' : 'active';
    try {
      await updateDoc(doc(db, 'products', productId), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      showToast(nextStatus === 'active' ? 'Listing is now live' : 'Listing paused');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `products/${productId}`);
    }
  };

  const handleDeleteListing = async (productId: string) => {
    try {
      await deleteDoc(doc(db, 'products', productId, 'private', 'deliverable')).catch(() => {});
      await deleteDoc(doc(db, 'products', productId));
      showToast('Listing removed');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `products/${productId}`);
    }
  };

  const handleUpdateShopDetails = async (patch: Partial<Shop>) => {
    if (!userShop) return;
    const allowedPatch = stripUndefined({
      name: patch.name !== undefined ? patch.name.trim().slice(0, 80) : undefined,
      location: patch.location !== undefined ? patch.location.trim().slice(0, 100) : undefined,
      region: patch.region,
      tagline: patch.tagline !== undefined ? patch.tagline.trim().slice(0, 180) : undefined,
      announcement:
        patch.announcement !== undefined ? patch.announcement.trim().slice(0, 400) : undefined,
      story: patch.story !== undefined ? patch.story.trim().slice(0, 2000) : undefined,
      coverMediaUrl:
        patch.coverMediaUrl !== undefined
          ? patch.coverMediaUrl.length <= 345000
            ? patch.coverMediaUrl
            : undefined
          : undefined,
      coverMediaType: patch.coverMediaType,
      coverPosterUrl:
        patch.coverPosterUrl !== undefined
          ? patch.coverPosterUrl.length <= 145000
            ? patch.coverPosterUrl
            : undefined
          : undefined,
      avatarUrl:
        patch.avatarUrl !== undefined
          ? patch.avatarUrl.length <= 245000
            ? patch.avatarUrl
            : undefined
          : undefined,
      sections: patch.sections?.slice(0, 15),
      pinnedProductIds: patch.pinnedProductIds?.slice(0, 6),
      saleDiscountPercent:
        'saleDiscountPercent' in patch
          ? Math.min(75, Math.max(0, Math.round(patch.saleDiscountPercent ?? 0)))
          : undefined,
      saleLabel:
        'saleLabel' in patch
          ? patch.saleLabel?.trim().slice(0, 60) || deleteField()
          : undefined,
      saleEndsAt:
        'saleEndsAt' in patch
          ? patch.saleEndsAt?.trim().slice(0, 32) || deleteField()
          : undefined,
      bundleDiscountMinQty:
        'bundleDiscountMinQty' in patch
          ? typeof patch.bundleDiscountMinQty === 'number'
            ? Math.min(20, Math.max(2, Math.round(patch.bundleDiscountMinQty)))
            : deleteField()
          : undefined,
      bundleDiscountPercent:
        'bundleDiscountPercent' in patch
          ? typeof patch.bundleDiscountPercent === 'number'
            ? Math.min(60, Math.max(0, Math.round(patch.bundleDiscountPercent)))
            : deleteField()
          : undefined,
      updatedAt: serverTimestamp(),
    });
    try {
      await updateDoc(doc(db, 'shops', userShop.id), allowedPatch);
      showToast('Shop profile updated');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `shops/${userShop.id}`);
    }
  };

  const handleTogglePinListing = async (productId: string) => {
    if (!userShop) return;
    const currentPinned = userShop.pinnedProductIds ?? [];
    const exists = currentPinned.includes(productId);
    if (!exists && currentPinned.length >= 3) {
      showToast('Up to 3 pinned listings allowed in a shop');
      return;
    }
    const nextPinned = exists
      ? currentPinned.filter((id) => id !== productId)
      : [productId, ...currentPinned];
    try {
      await updateDoc(doc(db, 'shops', userShop.id), {
        pinnedProductIds: nextPinned,
        updatedAt: serverTimestamp(),
      });
      showToast(exists ? 'Listing unpinned' : 'Pinned to top of shop');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `shops/${userShop.id}`);
    }
  };

  const handleCreateCoupon = async (code: string, discountPercent: number) => {
    if (!user || !userShop) return;
    const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 32);
    if (cleanCode.length < 2) {
      throw new Error('Promo code must have at least 2 letters or numbers.');
    }
    const pct = Math.min(90, Math.max(1, Math.round(discountPercent)));
    const couponId = `cpn-${Date.now()}`;
    try {
      await setDoc(doc(db, 'coupons', couponId), {
        code: cleanCode,
        discountPercent: pct,
        shopId: userShop.id,
        ownerUid: user.uid,
        active: true,
        description: `${pct}% off ${userShop.name}`.slice(0, 160),
        createdAt: serverTimestamp(),
      });
      showToast(`Promo code ${cleanCode} created`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `coupons/${couponId}`);
    }
  };

  const handleToggleCoupon = async (code: string) => {
    const target = coupons.find((c) => c.code === code && c.shopId === userShop?.id);
    if (!target || !target.id) return;
    try {
      await updateDoc(doc(db, 'coupons', target.id), {
        active: !target.active,
      });
      showToast(target.active ? `Promo code ${target.code} paused` : `Promo code ${target.code} active`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `coupons/${target.id}`);
    }
  };

  // Creator Reels Cloud Handlers
  const handlePublishReel = async (data: {
    videoUrl: string;
    posterUrl: string;
    title?: string;
    caption: string;
    location?: string;
    visibility?: 'everyone' | 'followers' | 'private';
    allowComments?: boolean;
    productId?: string;
  }) => {
    if (!user) {
      openSignInModal('Sign in to Afro Digitals to publish a vertical video reel.');
      return;
    }
    const reelId = `reel-${Date.now()}`;
    const avatar =
      workspace.profile.avatarUrl || liveUserShop?.avatarUrl || '';
    const cleanTitle = data.title?.trim().slice(0, 100) || undefined;
    const cleanLocation = data.location?.trim().slice(0, 80) || undefined;
    const cleanCaption =
      data.caption.trim().slice(0, 300) || cleanTitle || 'Digital craft showcase';
    try {
      await setDoc(
        doc(db, 'reels', reelId),
        stripUndefined({
          ownerUid: user.uid,
          shopId: liveUserShop?.id || undefined,
          productId: data.productId || undefined,
          creatorName: (
            workspace.profile.displayName ||
            liveUserShop?.name ||
            user.displayName ||
            'Creator'
          ).slice(0, 80),
          creatorHandle: (
            workspace.profile.handle ||
            (liveUserShop ? `@${liveUserShop.slug}` : '@creator')
          ).slice(0, 60),
          creatorAvatarUrl: avatar.length <= 245000 ? avatar : undefined,
          title: cleanTitle,
          caption: cleanCaption,
          location: cleanLocation,
          visibility: data.visibility || 'everyone',
          allowComments: typeof data.allowComments === 'boolean' ? data.allowComments : true,
          videoUrl: data.videoUrl,
          posterUrl:
            data.posterUrl && data.posterUrl.length <= 145000
              ? data.posterUrl
              : undefined,
          likesCount: 0,
          viewsCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      showToast('Reel published to Afro Digitals!');
      navigateTo({ type: 'reels', initialReelId: reelId });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `reels/${reelId}`);
    }
  };

  const handleToggleLikeReel = (reel: ReelItem) => {
    if (!user) {
      openSignInModal('Sign in to Afro Digitals to like creator reels.');
      return;
    }
    const wasLiked = workspace.likedReelIds.includes(reel.id);
    setWorkspace((prev) => {
      const likedReelIds = wasLiked
        ? prev.likedReelIds.filter((id) => id !== reel.id)
        : [reel.id, ...prev.likedReelIds];
      const next = { ...prev, likedReelIds };
      void syncUserWorkspaceToCloud(next);
      return next;
    });
    if (
      user &&
      !reel.id.startsWith('showcase-prod-') &&
      !(wasLiked && reel.likesCount <= 0)
    ) {
      updateDoc(doc(db, 'reels', reel.id), {
        likesCount: increment(wasLiked ? -1 : 1),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  };

  const handleToggleLikeComment = (reelId: string, comment: ReelComment) => {
    if (!user) {
      openSignInModal('Sign in to Afro Digitals to like reel comments.');
      return;
    }
    const wasLiked = workspace.likedCommentIds.includes(comment.id);
    setWorkspace((prev) => {
      const likedCommentIds = wasLiked
        ? prev.likedCommentIds.filter((id) => id !== comment.id)
        : [comment.id, ...prev.likedCommentIds];
      const next = { ...prev, likedCommentIds };
      void syncUserWorkspaceToCloud(next);
      return next;
    });
    if (
      user &&
      !reelId.startsWith('showcase-prod-') &&
      !(wasLiked && comment.likesCount <= 0)
    ) {
      updateDoc(doc(db, 'reels', reelId, 'comments', comment.id), {
        likesCount: increment(wasLiked ? -1 : 1),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  };

  const handleRecordReelView = (reelId: string) => {
    if (
      !user ||
      reelId.startsWith('showcase-prod-') ||
      viewedReelsSessionRef.current.has(reelId)
    ) {
      return;
    }
    viewedReelsSessionRef.current.add(reelId);
    updateDoc(doc(db, 'reels', reelId), {
      viewsCount: increment(1),
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  };

  const handleDeleteReel = async (reelId: string) => {
    if (!user || reelId.startsWith('showcase-prod-')) return;
    try {
      await deleteDoc(doc(db, 'reels', reelId));
      showToast('Reel removed');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `reels/${reelId}`);
    }
  };

  const liveThreads = useMemo(
    () =>
      threads.map((t) => ({
        ...t,
        unread: Boolean(
          t.lastSenderUid &&
            user &&
            t.lastSenderUid !== user.uid &&
            !readThreadIds.includes(t.id)
        ),
      })),
    [threads, user, readThreadIds]
  );

  const estimatedBalanceUsd = useMemo(() => {
    if (!user) return 0;
    return orders.reduce((sum, ord) => {
      const isSeller =
        ord.sellerUid === user.uid ||
        (liveUserShop && ord.items.some((i) => i.shopId === liveUserShop.id));
      if (!isSeller) return sum;
      const items = liveUserShop
        ? ord.items.filter((i) => i.shopId === liveUserShop.id)
        : ord.items;
      const amt =
        items.length > 0
          ? items.reduce((s, i) => s + i.pricePaid * i.quantity, 0)
          : ord.total;
      const netRatio =
        typeof ord.sellerNet === 'number' && ord.total > 0
          ? ord.sellerNet / ord.total
          : 1 - (ord.commissionRate ?? 0.01);
      return sum + Number((amt * netRatio).toFixed(2));
    }, 0);
  }, [orders, user, liveUserShop]);

  const cartCount = workspace.cart.reduce((sum, item) => sum + item.quantity, 0);
  const currency = workspace.preferredCurrency;
  const notifications = buildMarketplaceNotifications({
    products: liveProducts,
    shops: liveShops,
    orders,
    threads: liveThreads,
    reels,
    favorites: workspace.favorites,
    followedShopIds: workspace.followedShopIds,
    currentUserUid: user?.uid,
    notificationsReadAt: workspace.notificationsReadAt,
  });
  const unreadNotificationsCount = notifications.filter((n) => n.unread).length;

  // Deliver live OS/Service-Worker + in-app alerts when brand new unread notifications arrive while running or backgrounded
  useEffect(() => {
    if (!user) {
      seenNotifIdsRef.current.clear();
      notifBaselineSeededRef.current = false;
      return;
    }
    if (!notifBaselineSeededRef.current) {
      notifications.forEach((n) => seenNotifIdsRef.current.add(n.id));
      notifBaselineSeededRef.current = true;
      return;
    }

    const freshUnread = notifications.filter(
      (n) => n.unread && !seenNotifIdsRef.current.has(n.id)
    );
    if (freshUnread.length === 0) return;

    freshUnread.forEach((n) => seenNotifIdsRef.current.add(n.id));

    const prefKeyMap: Record<string, keyof PushCategoryPrefs> = {
      message: 'messages',
      order: 'orders',
      sale: 'sales',
      reel: 'drops',
      listing: 'drops',
    };

    const allowed = freshUnread.filter((n) => {
      const k = prefKeyMap[n.kind];
      return !k || pushState.prefs[k] !== false;
    });

    if (allowed.length === 0) return;
    const newest = allowed[0];
    showToast(`${newest.title}: ${newest.subtitle}`);

    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      const urlTarget =
        newest.kind === 'message'
          ? '/?view=messages'
          : newest.kind === 'order'
          ? '/?view=orders'
          : newest.kind === 'sale'
          ? '/?view=sell&tab=orders'
          : newest.kind === 'reel'
          ? '/?view=reels'
          : '/?view=notifications';
      void showLocalSystemNotification({
        title: newest.title,
        body: newest.subtitle,
        url: urlTarget,
        tag: `afro-notif-${newest.id}`,
        kind: newest.kind,
      });
    }
  }, [notifications, user, pushState.prefs]);

  const renderView = () => {
    switch (currentView.type) {
      case 'home':
        return (
          <HomeView
            products={liveProducts}
            shops={liveShops}
            currency={currency}
            selectedCategory={selectedCategory}
            searchQuery={searchQuery}
            favorites={workspace.favorites}
            followedShopIds={workspace.followedShopIds}
            recentlyViewedIds={workspace.recentlyViewedIds}
            onToggleFavorite={handleToggleFavorite}
            onQuickAdd={(p) => handleAddToCart(p, 'Personal')}
            onNavigate={navigateTo}
            onSelectCategory={handleSelectCategory}
          />
        );

      case 'explore':
        return (
          <ExploreView
            products={liveProducts}
            shops={liveShops}
            currency={currency}
            searchQuery={searchQuery}
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
            onClearSearch={() => setSearchQuery('')}
            onSearchTag={handleSearchTag}
            favorites={workspace.favorites}
            onToggleFavorite={handleToggleFavorite}
            onQuickAdd={(p) => handleAddToCart(p, 'Personal')}
            onNavigate={navigateTo}
          />
        );

      case 'reels':
        return (
          <ReelsView
            reels={reels}
            products={liveProducts}
            shops={liveShops}
            currency={currency}
            likedReelIds={workspace.likedReelIds}
            likedCommentIds={workspace.likedCommentIds}
            favorites={workspace.favorites}
            followedShopIds={workspace.followedShopIds}
            currentUserUid={user?.uid}
            userDisplayName={user?.displayName}
            userProfile={workspace.profile}
            userShop={liveUserShop}
            initialReelId={currentView.initialReelId}
            unreadInboxCount={
              unreadNotificationsCount + liveThreads.filter((t) => t.unread).length
            }
            creatorOpen={isReelCreatorOpen}
            onBack={() => navigateTo(previousNonProfileView)}
            onNavigate={navigateTo}
            onRequireSignIn={(msg) => openSignInModal(msg)}
            onOpenCreatorModal={() => {
              if (!user) {
                openSignInModal('Sign in to Afro Digitals to record or upload a Reel.');
                return;
              }
              setIsReelCreatorOpen(true);
            }}
            onToggleLikeReel={handleToggleLikeReel}
            onToggleLikeComment={handleToggleLikeComment}
            onToggleFavoriteProduct={handleToggleFavorite}
            onRecordReelView={handleRecordReelView}
            onDeleteReel={handleDeleteReel}
            onToggleFollowShop={handleToggleFollowShop}
            onAddToCart={(p) => handleAddToCart(p, 'Personal')}
          />
        );

      case 'messages':
        return (
          <MessagesView
            threads={liveThreads}
            shops={liveShops}
            products={liveProducts}
            orders={orders}
            currency={currency}
            isAuthenticated={Boolean(user)}
            userUid={user?.uid}
            initialThreadId={currentView.threadId}
            initialShopId={currentView.shopId}
            initialProductId={currentView.productId}
            initialBuyerUid={currentView.buyerUid}
            onBack={() => navigateTo(previousNonProfileView)}
            onSignIn={() =>
              openSignInModal(
                'Sign in to Afro Digitals to message independent studios and share custom briefs.'
              )
            }
            onNavigate={navigateTo}
            onMarkThreadRead={handleMarkThreadRead}
            onSendMessage={handleSendRichMessage}
            onReactToMessage={handleReactToMessage}
          />
        );

      case 'notifications':
        return (
          <NotificationsView
            notifications={notifications}
            unreadCount={unreadNotificationsCount}
            isSignedIn={Boolean(user)}
            onBack={() => navigateTo(previousNonProfileView)}
            onNavigate={navigateTo}
            onMarkAllRead={handleMarkNotificationsRead}
            onSignIn={() =>
              openSignInModal('Sign in to Afro Digitals to view live activity and updates.')
            }
          />
        );

      case 'settings':
        return (
          <SettingsView
            isSignedIn={Boolean(user)}
            userEmail={user?.email}
            userDisplayName={user?.displayName}
            userUid={user?.uid}
            emailVerified={Boolean(user?.emailVerified)}
            authProviders={user?.providerData?.map((p) => p.providerId) ?? []}
            userProfile={workspace.profile}
            userShop={liveUserShop}
            payoutSettings={payoutSettings}
            estimatedBalanceUsd={estimatedBalanceUsd}
            currency={currency}
            onCurrencyChange={handleCurrencyChange}
            pushState={pushState}
            pushBusy={pushBusy}
            pushFeedback={pushFeedback}
            onTogglePush={() => {
              if (!user) {
                openSignInModal('Sign in to enable phone background notifications.');
                return;
              }
              void (async () => {
                setPushBusy(true);
                setPushFeedback(null);
                try {
                  if (pushState.isSubscribed && pushState.permission === 'granted') {
                    await unsubscribeFromBackgroundPush();
                    const next = await getPushEnvironmentState();
                    setPushState(next);
                    setPushFeedback('Phone background alerts paused for this device.');
                  } else {
                    const res = await subscribeToBackgroundPush(pushState.prefs ?? DEFAULT_PUSH_PREFS);
                    const next = await getPushEnvironmentState();
                    setPushState(next);
                    if (res.ok) {
                      setPushFeedback('Background push notifications enabled for this phone.');
                      showToast('Phone background alerts active!');
                    } else if (res.error) {
                      setPushFeedback(res.error);
                    }
                  }
                } finally {
                  setPushBusy(false);
                }
              })();
            }}
            onToggleNtfyRelay={() => {
              if (!user) {
                openSignInModal('Sign in to enable mobile background notifications.');
                return;
              }
              void (async () => {
                setPushBusy(true);
                setPushFeedback(null);
                try {
                  const nextEnabled = !Boolean(pushState.ntfy?.enabled);
                  const res = await toggleNtfyRelay({
                    enabled: nextEnabled,
                    prefs: pushState.prefs,
                  });
                  if (res.ok && res.ntfy) {
                    setPushState((prev) => ({ ...prev, ntfy: res.ntfy ?? null }));
                    setPushFeedback(
                      nextEnabled
                        ? 'Mobile Push Relay active — background phone notifications are ready.'
                        : 'Mobile Push Relay paused.'
                    );
                    if (nextEnabled) showToast('Mobile Push Relay active!');
                  } else if (res.error) {
                    setPushFeedback(res.error);
                  }
                } finally {
                  setPushBusy(false);
                }
              })();
            }}
            onRegenerateNtfyTopic={() => {
              if (!user) return;
              void (async () => {
                setPushBusy(true);
                setPushFeedback(null);
                try {
                  const res = await toggleNtfyRelay({ regenerate: true });
                  if (res.ok && res.ntfy) {
                    setPushState((prev) => ({ ...prev, ntfy: res.ntfy ?? null }));
                    setPushFeedback('Private phone channel rotated cleanly.');
                    showToast('Private channel rotated');
                  } else if (res.error) {
                    setPushFeedback(res.error);
                  }
                } finally {
                  setPushBusy(false);
                }
              })();
            }}
            onUpdatePushPrefs={(nextPrefs: PushCategoryPrefs) => {
              setPushState((prev) => ({ ...prev, prefs: nextPrefs }));
              void updatePushPreferences(nextPrefs).then((ok) => {
                if (ok) showToast('Alert preferences updated');
              });
            }}
            onSendTestPush={() => {
              void (async () => {
                setPushBusy(true);
                setPushFeedback(null);
                try {
                  const localShown = await showLocalSystemNotification({
                    title: 'Afro Digitals Alerts Active',
                    body: 'Live browser and background notifications are working properly.',
                    url: '/?view=notifications',
                    tag: `afro-local-test-${Date.now()}`,
                    kind: 'listing',
                  });
                  const res = await sendTestPushNotification();
                  if (res.ok) {
                    const browserCount = res.sent ?? 0;
                    const ntfyCount = res.ntfySent ?? 0;
                    if (browserCount > 0 && ntfyCount > 0) {
                      setPushFeedback(
                        `Test alert sent to ${browserCount} browser device${browserCount > 1 ? 's' : ''} and your mobile push channel.`
                      );
                    } else if (ntfyCount > 0 && localShown) {
                      setPushFeedback(
                        'Test alert popped up in this browser and delivered to your mobile push channel.'
                      );
                    } else if (ntfyCount > 0) {
                      setPushFeedback('Test alert sent directly to your mobile push channel.');
                    } else if (browserCount > 0) {
                      setPushFeedback(
                        `Test alert sent to ${browserCount} subscribed browser device${browserCount > 1 ? 's' : ''}.`
                      );
                    } else if (localShown) {
                      setPushFeedback(
                        'Live browser notification delivered! Open in a standalone tab or turn on Mobile Push Relay for lock-screen delivery when closed.'
                      );
                    } else {
                      setPushFeedback(
                        'Test alert queued — enable Browser Push (in full browser tab) or Mobile Push Relay above to receive alerts.'
                      );
                    }
                  } else if (localShown) {
                    setPushFeedback('Live browser notification delivered!');
                  } else if (res.error) {
                    setPushFeedback(res.error);
                  }
                } finally {
                  setPushBusy(false);
                }
              })();
            }}
            onRefreshAuth={async () => {
              const verified = await reloadCurrentUser();
              if (auth.currentUser) setUser({ ...auth.currentUser } as User);
              showToast(verified ? 'Email verified!' : 'Verification not confirmed yet');
            }}
            onResendVerification={async () => {
              await resendVerificationEmail();
              showToast('Verification email sent');
            }}
            onSendPasswordReset={async () => {
              if (!user?.email) return;
              await sendRecoveryEmail(user.email);
              showToast(`Password reset email sent to ${user.email}`);
            }}
            onExportAccountBackup={handleExportAccountBackup}
            onOpenOnboarding={() => setIsOnboardingOpen(true)}
            onBack={() => navigateTo(previousNonProfileView)}
            onNavigate={navigateTo}
            onSignIn={() =>
              openSignInModal('Sign in to Afro Digitals to manage your account and notification settings.')
            }
            onSignOut={handleSignOut}
            onShareApp={handleShareApp}
          />
        );

      case 'product': {
        const product = liveProducts.find((p) => p.id === currentView.productId);
        if (!product) {
          return (
            <HomeView
              products={liveProducts}
              shops={liveShops}
              currency={currency}
              selectedCategory={selectedCategory}
              searchQuery={searchQuery}
              favorites={workspace.favorites}
              followedShopIds={workspace.followedShopIds}
              recentlyViewedIds={workspace.recentlyViewedIds}
              onToggleFavorite={handleToggleFavorite}
              onQuickAdd={(p) => handleAddToCart(p, 'Personal')}
              onNavigate={navigateTo}
              onSelectCategory={handleSelectCategory}
            />
          );
        }
        const shop = liveShops.find((s) => s.id === product.shopId) ?? {
          id: product.shopId,
          ownerUid: product.ownerUid,
          slug: product.shopId,
          name: 'Creative Studio',
          ownerName: 'Studio Creator',
          location: 'Africa',
          region: 'SA' as AfricaRegion,
          tagline: 'Independent digital craft',
          announcement: '',
          story: '',
          rating: 5.0,
          reviewCount: 0,
          totalSales: 0,
          followers: 0,
          responseTime: 'Within 1 hour',
          joinedYear: 2026,
          accentColor: '#F1641E',
          bannerPattern: 'adinkra_poster' as const,
          acceptedPaymentMethods: ['Yoco Checkout'],
          payoutCurrency: 'ZAR' as CurrencyCode,
          sections: ['Featured'],
          policies: {
            downloads: 'Instant digital delivery immediately after checkout.',
            refunds: 'Reach out anytime for formatting or sizing assistance.',
            customOrders: 'Custom commissions open via studio messages.',
          },
        };
        const related = liveProducts.filter(
          (p) =>
            p.id !== product.id &&
            p.status === 'active' &&
            (p.shopId === product.shopId || p.category === product.category)
        );
        const prodReviews = reviews.filter((r) => r.productId === product.id);
        return (
          <ProductDetailView
            product={product}
            shop={shop}
            relatedProducts={related}
            allShops={liveShops}
            reviews={prodReviews}
            currency={currency}
            favorites={workspace.favorites}
            isFavorite={workspace.favorites.includes(product.id)}
            isFollowingShop={workspace.followedShopIds.includes(shop.id)}
            collections={workspace.collections}
            isAuthenticated={Boolean(user)}
            onSignIn={() =>
              openSignInModal('Sign in to Afro Digitals to leave a review or message studios.')
            }
            onToggleFavorite={handleToggleFavorite}
            onToggleFollowShop={handleToggleFollowShop}
            onAddToCollection={handleAddToCollection}
            onCreateCollection={handleCreateCollection}
            onAddToCart={handleAddToCart}
            onSubmitReview={handleSubmitReview}
            onReplyToReview={handleReplyToReview}
            onSearchTag={handleSearchTag}
            currentUserUid={user?.uid}
            onSelectCategory={setSelectedCategory}
            onNavigate={navigateTo}
          />
        );
      }

      case 'shop': {
        const shop = liveShops.find((s) => s.id === currentView.shopId);
        if (!shop) {
          return (
            <ShopsDirectoryView
              shops={liveShops}
              products={liveProducts}
              followedShopIds={workspace.followedShopIds}
              onToggleFollowShop={handleToggleFollowShop}
              onNavigate={navigateTo}
            />
          );
        }
        const shopReviews = reviews.filter((r) => r.shopId === shop.id);
        return (
          <ShopProfileView
            shop={shop}
            allShops={liveShops}
            products={liveProducts}
            reviews={shopReviews}
            reels={reels}
            publicCollections={publicCollections}
            currency={currency}
            favorites={workspace.favorites}
            isFollowing={workspace.followedShopIds.includes(shop.id)}
            currentUserUid={user?.uid}
            onToggleFollow={handleToggleFollowShop}
            onToggleFavorite={handleToggleFavorite}
            onQuickAdd={(p) => handleAddToCart(p, 'Personal')}
            onUpdateShopDetails={handleUpdateShopDetails}
            onReplyToReview={handleReplyToReview}
            onOpenReelCreator={() => setIsReelCreatorOpen(true)}
            onBack={() => navigateTo({ type: 'shops' })}
            onNavigate={navigateTo}
          />
        );
      }

      case 'shops':
        return (
          <ShopsDirectoryView
            shops={liveShops}
            products={liveProducts}
            followedShopIds={workspace.followedShopIds}
            onToggleFollowShop={handleToggleFollowShop}
            onNavigate={navigateTo}
          />
        );

      case 'favorites':
        return (
          <FavoritesView
            products={liveProducts}
            shops={liveShops}
            currency={currency}
            favorites={workspace.favorites}
            collections={workspace.collections}
            followedShopIds={workspace.followedShopIds}
            isAuthenticated={Boolean(user)}
            onSignIn={() =>
              openSignInModal(
                'Sign in to Afro Digitals to view your saved items, collections, and followed studios.'
              )
            }
            onToggleFavorite={handleToggleFavorite}
            onToggleFollowShop={handleToggleFollowShop}
            onCreateCollection={handleCreateCollection}
            onAddToCollection={handleAddToCollection}
            onRemoveFromCollection={handleRemoveFromCollection}
            onToggleCollectionPublic={handleToggleCollectionPublic}
            onQuickAdd={(p) => handleAddToCart(p, 'Personal')}
            onNavigate={navigateTo}
          />
        );

      case 'checkout':
        return (
          <CheckoutView
            cartItems={workspace.cart}
            products={liveProducts}
            shops={liveShops}
            coupons={coupons}
            currency={currency}
            shopPrefs={workspace.shopPrefs}
            isAuthenticated={Boolean(user)}
            userEmail={user?.email}
            userDisplayName={user?.displayName}
            onSignIn={() =>
              openSignInModal(
                'Sign in to Afro Digitals to complete checkout and save your purchases.'
              )
            }
            onCompleteOrder={handleCompleteOrder}
            onNavigate={navigateTo}
          />
        );

      case 'orders':
        return (
          <OrdersAndMessagesView
            initialTab={currentView.tab ?? 'purchases'}
            orders={orders}
            products={liveProducts}
            threads={liveThreads}
            shops={liveShops}
            currency={currency}
            isAuthenticated={Boolean(user)}
            userUid={user?.uid}
            onSignIn={() =>
              openSignInModal(
                'Sign in to Afro Digitals to view your purchases, links & messages.'
              )
            }
            onSendMessage={handleSendThreadMessage}
            onMarkThreadRead={handleMarkThreadRead}
            onRespondToProof={handleRespondToProof}
            onResolveLatestAsset={handleLoadPrivateDeliverable}
            onNavigate={navigateTo}
          />
        );

      case 'wallet':
        return (
          <WalletDashboardView
            initialTab={currentView.tab ?? 'overview'}
            currency={currency}
            onCurrencyChange={handleCurrencyChange}
            isAuthenticated={Boolean(user)}
            userUid={user?.uid}
            userDisplayName={user?.displayName}
            userEmail={user?.email}
            userProfile={workspace.profile}
            userShop={liveUserShop}
            payoutSettings={payoutSettings}
            orders={orders}
            products={liveProducts}
            onUpdateConnectedAccounts={handleUpdateConnectedAccounts}
            onSavePayoutSettings={handleSavePayoutSettings}
            onSignIn={() =>
              openSignInModal(
                'Sign in to Afro Digitals to view your wallet balance, Yoco Checkout, and local bank payouts.'
              )
            }
            onBack={() => navigateTo(previousNonProfileView)}
            onNavigate={navigateTo}
          />
        );

      case 'sell':
        if (currentView.tab === 'payments') {
          return (
            <WalletDashboardView
              initialTab="payouts"
              currency={currency}
              onCurrencyChange={handleCurrencyChange}
              isAuthenticated={Boolean(user)}
              userUid={user?.uid}
              userDisplayName={user?.displayName}
              userEmail={user?.email}
              userProfile={workspace.profile}
              userShop={liveUserShop}
              payoutSettings={payoutSettings}
              orders={orders}
              products={liveProducts}
              onUpdateConnectedAccounts={handleUpdateConnectedAccounts}
              onSavePayoutSettings={handleSavePayoutSettings}
              onSignIn={() =>
                openSignInModal(
                  'Sign in to Afro Digitals to link Yoco Checkout and your local bank payouts.'
                )
              }
              onBack={() => navigateTo(previousNonProfileView)}
              onNavigate={navigateTo}
            />
          );
        }
        return (
          <SellerStudioView
            initialTab={currentView.tab}
            isAuthenticated={Boolean(user)}
            onSignIn={() =>
              openSignInModal(
                'Sign in to Afro Digitals to open your studio and publish products.'
              )
            }
            userDisplayName={user?.displayName}
            userShop={liveUserShop}
            shopProducts={
              liveUserShop ? liveProducts.filter((p) => p.shopId === liveUserShop.id) : []
            }
            shopCoupons={
              liveUserShop ? coupons.filter((c) => c.shopId === liveUserShop.id) : []
            }
            orders={orders}
            threads={liveThreads}
            reviews={reviews}
            currency={currency}
            onCreateShop={handleCreateShop}
            onCreateListing={handleCreateListing}
            onUpdateListing={handleUpdateListing}
            onToggleListingStatus={handleToggleListingStatus}
            onTogglePinListing={handleTogglePinListing}
            onDeleteListing={handleDeleteListing}
            onUpdateShopDetails={handleUpdateShopDetails}
            onUpdateOrderFulfillment={handleUpdateOrderFulfillment}
            onCreateCoupon={handleCreateCoupon}
            onToggleCoupon={handleToggleCoupon}
            onOpenReelCreator={() => setIsReelCreatorOpen(true)}
            onLoadPrivateDeliverable={handleLoadPrivateDeliverable}
            onNavigate={navigateTo}
          />
        );

      case 'profile': {
        const viewingShop = currentView.shopId
          ? liveShops.find((s) => s.id === currentView.shopId)
          : undefined;
        return (
          <ProfileView
            viewingShop={viewingShop}
            ownShop={liveUserShop}
            allShops={liveShops}
            products={liveProducts}
            reviews={reviews}
            reels={reels}
            publicCollections={publicCollections}
            collections={workspace.collections}
            favorites={workspace.favorites}
            followedShopIds={workspace.followedShopIds}
            currency={currency}
            isAuthenticated={Boolean(user)}
            userEmail={user?.email}
            userDisplayName={user?.displayName}
            userProfile={workspace.profile}
            onboardingPrefs={workspace.onboardingPrefs}
            ordersCount={orders.length}
            onUpdateProfile={handleUpdateUserProfile}
            onUpdateShopDetails={handleUpdateShopDetails}
            onToggleFavorite={handleToggleFavorite}
            onToggleFollowShop={handleToggleFollowShop}
            onQuickAdd={(p) => handleAddToCart(p, 'Personal')}
            onOpenReelCreator={() => setIsReelCreatorOpen(true)}
            onOpenAppMenu={() => setIsAppMenuOpen(true)}
            onSignIn={() =>
              openSignInModal('Sign in to Afro Digitals to set up and unlock your profile.')
            }
            onBack={() => navigateTo(previousNonProfileView)}
            onNavigate={navigateTo}
          />
        );
      }
    }
  };

  const isImmersiveView =
    currentView.type === 'profile' ||
    currentView.type === 'reels' ||
    currentView.type === 'notifications' ||
    currentView.type === 'messages' ||
    currentView.type === 'wallet' ||
    currentView.type === 'settings';

  return (
    <div
      className={`min-h-screen flex flex-col bg-white text-[#222222] ${
        currentView.type === 'messages' ||
        currentView.type === 'wallet' ||
        currentView.type === 'settings' ||
        currentView.type === 'reels'
          ? ''
          : 'pb-16 md:pb-0'
      }`}
    >
      {!isImmersiveView && (
        <Header
          currentView={currentView}
          onNavigate={navigateTo}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onSubmitSearch={(q) => {
            setSearchQuery(q);
            navigateTo({ type: 'explore' });
          }}
          selectedCategory={selectedCategory}
          onSelectCategory={handleSelectCategory}
          products={liveProducts}
          shops={liveShops}
          currency={currency}
          onCurrencyChange={handleCurrencyChange}
          favoritesCount={workspace.favorites.length}
          cartCount={cartCount}
          notifications={notifications}
          unreadNotificationsCount={unreadNotificationsCount}
          onMarkNotificationsRead={handleMarkNotificationsRead}
          onOpenCart={() => setIsCartOpen(true)}
          userEmail={user?.email}
          userDisplayName={user?.displayName}
          onSignIn={() => openSignInModal()}
          onSignOut={handleSignOut}
          onOpenAppMenu={() => setIsAppMenuOpen(true)}
        />
      )}

      <main className="flex-1">{renderView()}</main>

      {!isImmersiveView && (
        <Footer
          onNavigate={navigateTo}
          onSelectCategory={(cat) => {
            setSelectedCategory(cat);
          }}
        />
      )}

      <AppMenuDrawer
        isOpen={isAppMenuOpen}
        onClose={() => setIsAppMenuOpen(false)}
        onNavigate={navigateTo}
        userEmail={user?.email}
        userDisplayName={user?.displayName}
        userProfile={workspace.profile}
        userShop={liveUserShop}
        shops={liveShops}
        products={liveProducts}
        recentlyViewedIds={workspace.recentlyViewedIds}
        notifications={notifications}
        unreadNotificationsCount={unreadNotificationsCount}
        onMarkNotificationsRead={handleMarkNotificationsRead}
        favoritesCount={workspace.favorites.length}
        followedCount={workspace.followedShopIds.length}
        unreadMessagesCount={liveThreads.filter((t) => t.unread).length}
        backgroundPushEnabled={
          (pushState.isSubscribed && pushState.permission === 'granted') ||
          Boolean(pushState.ntfy?.enabled)
        }
        estimatedBalanceUsd={estimatedBalanceUsd}
        currency={currency}
        onCurrencyChange={handleCurrencyChange}
        onSignIn={() => openSignInModal()}
        onSignOut={handleSignOut}
        onShareApp={handleShareApp}
      />

      {currentView.type !== 'messages' &&
        currentView.type !== 'wallet' &&
        currentView.type !== 'settings' &&
        currentView.type !== 'reels' && (
        <MobileAppBar
          currentView={currentView}
          onNavigate={navigateTo}
          favoritesCount={workspace.favorites.length}
        />
      )}

      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        cartItems={workspace.cart}
        savedForLater={workspace.savedForLater}
        products={liveProducts}
        shops={liveShops}
        coupons={coupons}
        currency={currency}
        shopPrefs={workspace.shopPrefs}
        onUpdateQty={handleUpdateCartQty}
        onRemoveItem={handleRemoveCartItem}
        onSaveForLater={handleSaveForLater}
        onMoveSavedToCart={handleMoveSavedToCart}
        onRemoveSavedItem={handleRemoveSavedItem}
        onUpdateShopPref={handleUpdateShopPref}
        onCheckout={() => navigateTo({ type: 'checkout' })}
        onOpenProduct={(id) => navigateTo({ type: 'product', productId: id })}
      />

      <ReelCreatorModal
        isOpen={isReelCreatorOpen}
        onClose={() => setIsReelCreatorOpen(false)}
        userProducts={
          liveUserShop ? liveProducts.filter((p) => p.shopId === liveUserShop.id) : []
        }
        shops={liveShops}
        currency={currency}
        userLocation={workspace.profile.location}
        creatorName={
          workspace.profile.displayName ||
          liveUserShop?.name ||
          user?.displayName ||
          'Afro Digitals Creator'
        }
        creatorHandle={workspace.profile.handle || liveUserShop?.slug || 'creator'}
        creatorAvatarUrl={workspace.profile.avatarUrl || liveUserShop?.avatarUrl}
        onPublishReel={handlePublishReel}
      />

      <SignInModal
        isOpen={isSignInModalOpen}
        onClose={() => setIsSignInModalOpen(false)}
        onSuccess={() => showToast('Signed in to Afro Digitals')}
        contextMessage={signInContextMsg}
      />

      <OnboardingWizardModal
        isOpen={isOnboardingOpen}
        initialCurrency={currency}
        initialProfile={workspace.profile}
        initialPrefs={workspace.onboardingPrefs}
        userDisplayName={user?.displayName}
        onComplete={handleCompleteOnboarding}
        onSkipAll={handleSkipOnboarding}
      />

      <OfflineIndicator />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-5 right-5 z-50 bg-[#222222] text-white px-4 py-2.5 rounded-full shadow-lg text-xs font-medium inline-flex items-center gap-2"
        >
          <Check className="w-3.5 h-3.5 text-[#F1641E]" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
