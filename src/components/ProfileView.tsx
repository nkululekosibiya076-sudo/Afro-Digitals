import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Bookmark,
  Briefcase,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  Copy,
  ExternalLink,
  Eye,
  Film,
  Grid3X3,
  Heart,
  ImagePlus,
  LayoutGrid,
  Layers,
  Link2,
  Lock,
  MapPin,
  Menu,
  MessageCircle,
  Pencil,
  Play,
  Plus,
  QrCode,
  Share2,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import {
  AppView,
  CurrencyCode,
  OnboardingPrefs,
  Product,
  PublicCollection,
  ReelItem,
  Review,
  Shop,
  UserCollection,
  UserProfileData,
} from '../types/marketplace';
import { formatCurrency } from '../utils/currency';
import {
  getDisplayShopStats,
  getEffectiveProductPrice,
  isShopSaleActive,
  isStarSeller,
} from '../utils/marketplaceHelpers';
import { compressAvatarFile, CoverMediaType } from '../utils/mediaUpload';
import { getShareUrl } from '../utils/seo';
import { ArtworkPreview } from './ArtworkPreview';
import { BrandLogo } from './BrandLogo';
import { CoverMediaModal } from './CoverMediaModal';

interface ProfileViewProps {
  viewingShop?: Shop;
  ownShop?: Shop;
  allShops: Shop[];
  products: Product[];
  reviews: Review[];
  reels?: ReelItem[];
  publicCollections?: PublicCollection[];
  collections: UserCollection[];
  favorites: string[];
  followedShopIds: string[];
  currency: CurrencyCode;
  isAuthenticated: boolean;
  userEmail?: string | null;
  userDisplayName?: string | null;
  userProfile: UserProfileData;
  onboardingPrefs?: OnboardingPrefs;
  ordersCount: number;
  onUpdateProfile: (next: UserProfileData) => Promise<void>;
  onUpdateShopDetails?: (patch: Partial<Shop>) => Promise<void> | void;
  onToggleFavorite: (productId: string) => void;
  onToggleFollowShop: (shopId: string) => void;
  onQuickAdd: (product: Product) => void;
  onOpenReelCreator?: () => void;
  onOpenAppMenu: () => void;
  onSignIn: () => void;
  onBack: () => void;
  onNavigate: (view: AppView) => void;
}

const BUSINESS_CATEGORIES = [
  'Digital Creator',
  'Digital Art & Prints',
  'Procreate & Design Assets',
  'Fonts & Brand Studio',
  'Templates & Workspace Systems',
  'Digital Services & Agency',
  'Audio & Beat Store',
  'Courses & Guides',
];

type ProfileSortOption = 'featured' | 'newest' | 'rating' | 'price-asc' | 'price-desc';

function safeHttpsUrl(url?: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  viewingShop,
  ownShop,
  allShops,
  products,
  reviews,
  reels = [],
  publicCollections = [],
  collections,
  favorites,
  followedShopIds,
  currency,
  isAuthenticated,
  userEmail,
  userDisplayName,
  userProfile,
  onboardingPrefs,
  ordersCount,
  onUpdateProfile,
  onUpdateShopDetails,
  onToggleFavorite,
  onToggleFollowShop,
  onQuickAdd,
  onOpenReelCreator,
  onOpenAppMenu,
  onSignIn,
  onBack,
  onNavigate,
}) => {
  const isOwnProfile = !viewingShop || Boolean(ownShop && viewingShop.id === ownShop.id);
  const activeShop = viewingShop ?? ownShop;

  const [previewAsVisitor, setPreviewAsVisitor] = useState(false);
  const [activeTab, setActiveTab] = useState<'catalog' | 'reels' | 'saved' | 'about'>('catalog');
  const [catalogMode, setCatalogMode] = useState<'grid' | 'cards'>('grid');
  const [formatFilter, setFormatFilter] = useState<'all' | 'file_download' | 'external_link' | 'digital_service'>('all');
  const [sortBy, setSortBy] = useState<ProfileSortOption>('featured');
  const [isEditing, setIsEditing] = useState(false);
  const [coverModalOpen, setCoverModalOpen] = useState(false);
  const [shareCardOpen, setShareCardOpen] = useState(false);
  const [copiedHandle, setCopiedHandle] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);

  // Editable / setup profile draft state
  const defaultSuggestedName =
    userProfile.displayName || ownShop?.name || userDisplayName || '';
  const defaultSuggestedHandle =
    userProfile.handle ||
    ownShop?.slug ||
    (userEmail ? userEmail.split('@')[0].toLowerCase().replace(/[^a-z0-9._]/g, '') : '');

  const [draftName, setDraftName] = useState(defaultSuggestedName);
  const [draftHandle, setDraftHandle] = useState(defaultSuggestedHandle);
  const [draftBio, setDraftBio] = useState(userProfile.bio || ownShop?.tagline || '');
  const [draftLocation, setDraftLocation] = useState(userProfile.location || ownShop?.location || '');
  const [draftWebsite, setDraftWebsite] = useState(userProfile.websiteUrl || '');
  const [draftCategory, setDraftCategory] = useState(
    userProfile.businessCategory || 'Digital Creator'
  );
  const [draftAvatar, setDraftAvatar] = useState(userProfile.avatarUrl || '');
  const [draftCoverUrl, setDraftCoverUrl] = useState(userProfile.coverMediaUrl || '');
  const [draftCoverType, setDraftCoverType] = useState<CoverMediaType | ''>(
    userProfile.coverMediaType || ''
  );
  const [draftCoverPoster, setDraftCoverPoster] = useState(userProfile.coverPosterUrl || '');

  const setupAvatarInputRef = useRef<HTMLInputElement>(null);
  const bannerAvatarInputRef = useRef<HTMLInputElement>(null);

  const [statusNote, setStatusNote] = useState<string>(() => {
    try {
      const key = `afro_profile_note_${userProfile.handle || ownShop?.slug || 'creator'}`;
      return window.localStorage.getItem(key) || '';
    } catch {
      return '';
    }
  });
  const [editingStatusNote, setEditingStatusNote] = useState(false);
  const [draftStatusNote, setDraftStatusNote] = useState('');
  const [avatarActionOpen, setAvatarActionOpen] = useState(false);
  const [nameMenuOpen, setNameMenuOpen] = useState(false);

  const showOwnerControls = Boolean(isOwnProfile && isAuthenticated && !previewAsVisitor);

  const displayName = isOwnProfile
    ? userProfile.displayName || activeShop?.name || userDisplayName || 'Afro Digitals Member'
    : activeShop?.name || 'Creative Studio';

  const handle = isOwnProfile
    ? userProfile.handle ||
      activeShop?.slug ||
      (userEmail ? userEmail.split('@')[0].toLowerCase().replace(/[^a-z0-9._]/g, '') : 'creator')
    : activeShop?.slug || 'studio';

  const bioText = isOwnProfile
    ? userProfile.bio ||
      activeShop?.tagline ||
      'Independent digital creator & collector on Afro Digitals.'
    : activeShop?.tagline || 'Independent digital craft studio.';

  const locationText = isOwnProfile
    ? userProfile.location || activeShop?.location || 'South, East & West Africa'
    : `${activeShop?.location ?? 'Africa'} · ${activeShop?.region ?? ''}`;

  const businessCategory = isOwnProfile
    ? userProfile.businessCategory || (activeShop ? 'Digital Product Studio' : 'Buyer & Creator')
    : 'Digital Product Studio';

  const websiteLink = isOwnProfile ? safeHttpsUrl(userProfile.websiteUrl) : null;
  const avatarSrc = isOwnProfile
    ? userProfile.avatarUrl || ownShop?.avatarUrl || ''
    : activeShop?.avatarUrl || '';
  const coverSrc = isOwnProfile
    ? userProfile.coverMediaUrl || ownShop?.coverMediaUrl || ''
    : activeShop?.coverMediaUrl || '';
  const coverType: CoverMediaType | '' = isOwnProfile
    ? userProfile.coverMediaType || ownShop?.coverMediaType || ''
    : activeShop?.coverMediaType || '';
  const coverPoster = isOwnProfile
    ? userProfile.coverPosterUrl || ownShop?.coverPosterUrl || ''
    : activeShop?.coverPosterUrl || '';

  const pinnedIds = activeShop?.pinnedProductIds ?? [];

  const shopCatalog = useMemo(() => {
    if (!activeShop) return [];
    return products.filter((p) => p.shopId === activeShop.id && p.status === 'active');
  }, [products, activeShop]);

  const filteredCatalog = useMemo(() => {
    const base =
      formatFilter === 'all'
        ? shopCatalog
        : shopCatalog.filter((p) => (p.deliverableType ?? 'file_download') === formatFilter);

    return [...base].sort((a, b) => {
      if (sortBy === 'price-asc') return a.price - b.price;
      if (sortBy === 'price-desc') return b.price - a.price;
      if (sortBy === 'rating') return b.rating - a.rating || b.reviewCount - a.reviewCount;
      if (sortBy === 'newest') return b.createdAt.localeCompare(a.createdAt);
      const aPinned = pinnedIds.includes(a.id) ? 1 : 0;
      const bPinned = pinnedIds.includes(b.id) ? 1 : 0;
      if (aPinned !== bPinned) return bPinned - aPinned;
      return b.salesCount - a.salesCount || b.favoritesCount - a.favoritesCount;
    });
  }, [shopCatalog, formatFilter, sortBy, pinnedIds]);

  const savedProducts = useMemo(
    () => products.filter((p) => favorites.includes(p.id) && p.status === 'active'),
    [products, favorites]
  );

  const followedShops = useMemo(
    () => allShops.filter((s) => followedShopIds.includes(s.id)),
    [allShops, followedShopIds]
  );

  const shopReviews = useMemo(
    () => (activeShop ? reviews.filter((r) => r.shopId === activeShop.id) : []),
    [reviews, activeShop]
  );

  const profileReels = useMemo(() => {
    if (!activeShop) return [];
    return reels.filter(
      (r) => r.shopId === activeShop.id || r.ownerUid === activeShop.ownerUid
    );
  }, [reels, activeShop]);

  const visitorMoodboards = useMemo(() => {
    if (isOwnProfile || !activeShop) return [];
    return publicCollections.filter((c) => c.ownerUid === activeShop.ownerUid);
  }, [publicCollections, isOwnProfile, activeShop]);

  const totalLikesCount = useMemo(() => {
    if (activeShop && shopCatalog.length > 0) {
      return shopCatalog.reduce((sum, p) => sum + p.favoritesCount, 0) + activeShop.totalSales;
    }
    return favorites.length + ordersCount;
  }, [activeShop, shopCatalog, favorites.length, ordersCount]);

  const shopStats = activeShop ? getDisplayShopStats(activeShop, reviews) : null;
  const starSeller = isStarSeller(activeShop, reviews);
  const shopSaleActive = isShopSaleActive(activeShop);

  const isFollowingViewedShop = activeShop ? followedShopIds.includes(activeShop.id) : false;

  // GATE 1: Own Profile requires Sign-In first
  if (isOwnProfile && !isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] pb-16">
        <header className="sticky top-0 z-30 h-14 bg-white border-b border-[#EFEFEF]">
          <div className="max-w-[980px] mx-auto h-full px-4 flex items-center justify-between">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#222222] hover:text-[#F1641E] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Marketplace</span>
            </button>
            <button
              type="button"
              onClick={onOpenAppMenu}
              aria-label="Open app menu"
              className="p-2 rounded-full hover:bg-[#F4F4F4] text-[#222222] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </header>

        <div className="max-w-xl mx-auto px-4 pt-12">
          <div className="bg-white border border-[#E5E5E5] rounded-2xl p-9 sm:p-10 text-center space-y-5 shadow-sm">
            <div className="relative inline-flex">
              <BrandLogo size="xl" className="rounded-[18px] shadow-sm" />
              <span className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#222222] text-white flex items-center justify-center border-2 border-white">
                <Lock className="w-3.5 h-3.5" />
              </span>
            </div>
            <div className="space-y-2">
              <h1 className="font-display text-3xl font-semibold text-[#222222]">
                Sign in to access your profile
              </h1>
              <p className="text-sm text-[#595959] leading-relaxed">
                Customers can browse listings, explore studios, and shop freely without an account. Sign in to Afro Digitals and complete your profile setup to unlock your Creator Showcase page.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#F1641E] hover:bg-[#D9531E] text-white text-sm font-semibold cursor-pointer"
              >
                <BrandLogo size="sm" className="rounded-md ring-1 ring-white/40" />
                <span>Sign in to Afro Digitals</span>
              </button>
              <button
                type="button"
                onClick={onBack}
                className="px-5 py-3 rounded-full border border-[#222222] text-sm font-semibold text-[#222222] hover:bg-[#F4F4F4] cursor-pointer"
              >
                Browse as Customer
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // GATE 2: Signed-in user MUST complete mandatory profile setup before viewing/using Profile
  if (isOwnProfile && isAuthenticated && !userProfile.setupComplete) {
    const handleSetupAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      setEditError(null);
      try {
        const compressed = await compressAvatarFile(file);
        setDraftAvatar(compressed);
      } catch (err) {
        setEditError(err instanceof Error ? err.message : 'Could not load avatar image.');
      }
    };

    const handleCompleteSetup = async (e: React.FormEvent) => {
      e.preventDefault();
      setEditError(null);
      const cleanName = draftName.trim().slice(0, 80);
      const cleanHandle = draftHandle
        .trim()
        .toLowerCase()
        .replace(/^@+/, '')
        .replace(/[^a-z0-9._-]/g, '')
        .slice(0, 40);
      const cleanBio = draftBio.trim().slice(0, 200);
      const cleanedWebsite = draftWebsite.trim();

      if (cleanName.length < 2) {
        setEditError('Enter your display or business name (at least 2 characters).');
        return;
      }
      if (cleanHandle.length < 2) {
        setEditError('Choose a valid @handle (letters, numbers, dots, or dashes).');
        return;
      }
      if (cleanedWebsite && !safeHttpsUrl(cleanedWebsite)) {
        setEditError('Website link must start with https://');
        return;
      }

      setSavingProfile(true);
      try {
        await onUpdateProfile({
          displayName: cleanName,
          handle: cleanHandle,
          bio: cleanBio || 'Independent digital creator & collector on Afro Digitals.',
          location: draftLocation.trim().slice(0, 80) || 'Africa & Diaspora',
          websiteUrl: cleanedWebsite.slice(0, 280),
          businessCategory: draftCategory || 'Digital Creator',
          avatarUrl: draftAvatar,
          coverMediaUrl: draftCoverUrl,
          coverMediaType: draftCoverUrl ? draftCoverType || 'image' : '',
          coverPosterUrl: draftCoverType === 'video' ? draftCoverPoster : '',
          setupComplete: true,
        });
      } catch (err) {
        setEditError(err instanceof Error ? err.message : 'Could not save profile setup.');
      } finally {
        setSavingProfile(false);
      }
    };

    return (
      <div className="min-h-screen bg-[#FAFAFA] pb-16">
        <header className="sticky top-0 z-30 h-14 bg-white border-b border-[#EFEFEF]">
          <div className="max-w-[980px] mx-auto h-full px-4 flex items-center justify-between">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#222222] hover:text-[#F1641E] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Marketplace</span>
            </button>
            <div className="flex items-center gap-2">
              <BrandLogo size="sm" />
              <span className="text-xs font-semibold text-[#595959]">Profile Setup Required</span>
            </div>
          </div>
        </header>

        <div className="max-w-2xl mx-auto px-4 pt-8 space-y-6">
          <div className="bg-white border border-[#E5E5E5] rounded-2xl overflow-hidden shadow-sm">
            {/* Interactive Live Preview of the Studio Cover Banner */}
            <div className="relative h-40 sm:h-48 bg-[#EFE8DC] overflow-hidden">
              {draftCoverUrl && draftCoverType === 'video' ? (
                <video
                  src={draftCoverUrl}
                  poster={draftCoverPoster || undefined}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="w-full h-full object-cover"
                />
              ) : draftCoverUrl ? (
                <img
                  src={draftCoverUrl}
                  alt="Cover preview"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <ArtworkPreview
                  artworkTheme="adinkra_poster"
                  title={draftName || 'Afro Digitals Profile'}
                  className="w-full h-full"
                />
              )}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 to-transparent" />
              <button
                type="button"
                onClick={() => setCoverModalOpen(true)}
                className="absolute top-3 right-3 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/90 hover:bg-white text-[#222222] text-xs font-semibold shadow-sm cursor-pointer"
              >
                <Film className="w-3.5 h-3.5 text-[#F1641E]" />
                <span>{draftCoverUrl ? 'Change Cover Media' : 'Add Cover Photo / Video'}</span>
              </button>
            </div>

            <div className="px-6 pb-7">
              <div className="flex items-end justify-between gap-4 -mt-10 mb-5">
                <div className="relative">
                  <div className="w-20 h-20 rounded-full overflow-hidden border-4 border-white bg-[#FAF3E8] shadow-md flex items-center justify-center">
                    {draftAvatar ? (
                      <img
                        src={draftAvatar}
                        alt="Avatar preview"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <BrandLogo size="xl" className="!w-full !h-full rounded-full" />
                    )}
                  </div>
                  <input
                    ref={setupAvatarInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleSetupAvatar}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => setupAvatarInputRef.current?.click()}
                    aria-label="Upload profile photo"
                    className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-[#222222] hover:bg-[#F1641E] text-white border-2 border-white flex items-center justify-center cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                  </button>
                </div>

                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1F5E45]">
                  <Sparkles className="w-3.5 h-3.5" />
                  Step 1 of 1 — Unlock Profile
                </span>
              </div>

              <div className="space-y-1 mb-5">
                <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#222222]">
                  Set up your Afro Digitals profile
                </h1>
                <p className="text-sm text-[#595959]">
                  Complete your profile card, handle, and optional photo or looping video cover to unlock your showcase page.
                </p>
              </div>

              <form onSubmit={handleCompleteSetup} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#222222] block">
                      Display or Business Name *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      placeholder="e.g. Kora & Ink Studio"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] focus:bg-white text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#222222] block">
                      Username Handle *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={40}
                      value={draftHandle}
                      onChange={(e) => setDraftHandle(e.target.value)}
                      placeholder="yourstudio"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] focus:bg-white text-sm font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#222222] block">
                      Focus / Category
                    </label>
                    <select
                      value={draftCategory}
                      onChange={(e) => setDraftCategory(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] text-sm"
                    >
                      {BUSINESS_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#222222] block">
                      City &amp; Country
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={draftLocation}
                      onChange={(e) => setDraftLocation(e.target.value)}
                      placeholder="e.g. Cape Town, South Africa"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] focus:bg-white text-sm"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#222222] block">
                    Bio / Tagline
                  </label>
                  <textarea
                    rows={2}
                    maxLength={200}
                    value={draftBio}
                    onChange={(e) => setDraftBio(e.target.value)}
                    placeholder="What do you design, sell, or collect on Afro Digitals?"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] focus:bg-white text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#222222] block">
                    Portfolio or Link (optional https://...)
                  </label>
                  <input
                    type="url"
                    maxLength={280}
                    value={draftWebsite}
                    onChange={(e) => setDraftWebsite(e.target.value)}
                    placeholder="https://yourportfolio.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] focus:bg-white text-sm font-mono"
                  />
                </div>

                {editError && (
                  <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    {editError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={savingProfile}
                  className="w-full py-3.5 rounded-full bg-[#F1641E] hover:bg-[#D9531E] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  {savingProfile ? 'Saving & Unlocking...' : 'Complete Setup & Unlock Profile'}
                </button>
              </form>
            </div>
          </div>
        </div>

        <CoverMediaModal
          isOpen={coverModalOpen}
          title="Upload Profile Cover Photo or Video"
          initialUrl={draftCoverUrl}
          initialType={draftCoverType}
          initialPosterUrl={draftCoverPoster}
          onClose={() => setCoverModalOpen(false)}
          onSave={({ coverMediaUrl, coverMediaType, coverPosterUrl }) => {
            setDraftCoverUrl(coverMediaUrl);
            setDraftCoverType(coverMediaType);
            setDraftCoverPoster(coverPosterUrl);
          }}
        />
      </div>
    );
  }

  // GATE 3: Visiting a non-existent shop showcase
  if (!isOwnProfile && !activeShop) {
    return (
      <div className="max-w-lg mx-auto px-4 pt-14 text-center space-y-4">
        <h1 className="font-display text-2xl font-semibold text-[#222222]">
          Profile unavailable
        </h1>
        <p className="text-sm text-[#595959]">
          This studio showcase could not be found or has not been published yet.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="px-6 py-2.5 rounded-full bg-[#222222] text-white text-xs font-semibold cursor-pointer"
        >
          Back to Marketplace
        </button>
      </div>
    );
  }

  const openEditor = () => {
    setDraftName(userProfile.displayName || activeShop?.name || userDisplayName || '');
    setDraftHandle(
      userProfile.handle ||
        activeShop?.slug ||
        (userEmail ? userEmail.split('@')[0].toLowerCase().replace(/[^a-z0-9._]/g, '') : '')
    );
    setDraftBio(userProfile.bio || activeShop?.tagline || '');
    setDraftLocation(userProfile.location || activeShop?.location || '');
    setDraftWebsite(userProfile.websiteUrl || '');
    setDraftCategory(userProfile.businessCategory || 'Digital Creator');
    setDraftAvatar(userProfile.avatarUrl || '');
    setEditError(null);
    setIsEditing(true);
  };

  const handleBannerAvatarUpload = async (file: File) => {
    try {
      const dataUrl = await compressAvatarFile(file);
      await onUpdateProfile({
        ...userProfile,
        displayName,
        handle,
        bio: userProfile.bio || activeShop?.tagline || '',
        location: userProfile.location || activeShop?.location || '',
        websiteUrl: userProfile.websiteUrl || '',
        businessCategory,
        avatarUrl: dataUrl,
        setupComplete: true,
      });
      if (ownShop && onUpdateShopDetails) {
        await onUpdateShopDetails({ avatarUrl: dataUrl });
      }
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Could not load image.');
    }
  };

  const handleSaveCoverMedia = async ({
    coverMediaUrl,
    coverMediaType,
    coverPosterUrl,
  }: {
    coverMediaUrl: string;
    coverMediaType: CoverMediaType | '';
    coverPosterUrl: string;
  }) => {
    await onUpdateProfile({
      ...userProfile,
      displayName,
      handle,
      bio: userProfile.bio || activeShop?.tagline || '',
      location: userProfile.location || activeShop?.location || '',
      websiteUrl: userProfile.websiteUrl || '',
      businessCategory,
      coverMediaUrl,
      coverMediaType,
      coverPosterUrl,
      setupComplete: true,
    });
    if (ownShop && onUpdateShopDetails) {
      await onUpdateShopDetails({
        coverMediaUrl,
        coverMediaType,
        coverPosterUrl,
      });
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditError(null);
    const cleanedWebsite = draftWebsite.trim();
    if (cleanedWebsite && !safeHttpsUrl(cleanedWebsite)) {
      setEditError('Website link must start with https://');
      return;
    }
    const cleanHandle = draftHandle
      .trim()
      .toLowerCase()
      .replace(/^@+/, '')
      .replace(/[^a-z0-9._-]/g, '')
      .slice(0, 40);

    setSavingProfile(true);
    try {
      await onUpdateProfile({
        ...userProfile,
        displayName: draftName.trim().slice(0, 80) || displayName,
        handle: cleanHandle || handle,
        bio: draftBio.trim().slice(0, 200),
        location: draftLocation.trim().slice(0, 80),
        websiteUrl: cleanedWebsite.slice(0, 280),
        businessCategory: draftCategory.trim().slice(0, 60) || 'Digital Creator',
        avatarUrl: draftAvatar,
        setupComplete: true,
      });
      setIsEditing(false);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Could not save profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleShareProfile = async () => {
    const url = activeShop
      ? getShareUrl({ type: 'profile', shopId: activeShop.id }, allShops)
      : window.location.origin;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${displayName} (@${handle}) · Afro Digitals`,
          url,
        });
      } else {
        await navigator.clipboard.writeText(url);
      }
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2000);
    } catch {
      try {
        await navigator.clipboard.writeText(url);
        setCopiedShare(true);
        setTimeout(() => setCopiedShare(false), 2000);
      } catch {
        // ignore clipboard error
      }
    }
  };

  const extraBannerMenu = [
    {
      label: 'Open App Menu',
      icon: Menu,
      onClick: onOpenAppMenu,
    },
    ...(isOwnProfile
      ? [
          {
            label: previewAsVisitor ? 'Exit Visitor View' : 'Preview as Visitor',
            icon: Eye,
            onClick: () => setPreviewAsVisitor((v) => !v),
          },
        ]
      : []),
    ...(activeShop
      ? [
          {
            label: 'Open Shop Storefront',
            icon: Store,
            onClick: () => onNavigate({ type: 'shop', shopId: activeShop.id }),
          },
        ]
      : []),
    ...(showOwnerControls
      ? [
          {
            label: activeShop ? 'Shop Manager' : 'Open a Creator Shop',
            icon: Store,
            onClick: () => onNavigate({ type: 'sell', tab: activeShop ? 'create' : undefined }),
          },
        ]
      : []),
  ];

  const saveStatusNote = (text: string) => {
    const cleaned = text.trim().slice(0, 48);
    setStatusNote(cleaned);
    try {
      window.localStorage.setItem(`afro_profile_note_${handle}`, cleaned);
    } catch {
      // ignore storage errors
    }
    setEditingStatusNote(false);
  };

  const isCoverVideo = Boolean(coverSrc && coverType === 'video');

  return (
    <div className="min-h-screen bg-white pb-20 md:pb-12">
      <div className="max-w-[920px] mx-auto">
        {/* Clean Scenic Cover Banner with Soft Bottom Fade into White */}
        <div className="relative h-44 sm:h-56 md:h-60 bg-[#EFE8DC] sm:rounded-b-3xl overflow-hidden">
          {isCoverVideo ? (
            <video
              src={coverSrc}
              poster={coverPoster || undefined}
              autoPlay
              loop
              muted
              playsInline
              className="w-full h-full object-cover"
            />
          ) : coverSrc ? (
            <img
              src={coverSrc}
              alt={`${displayName} cover`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : (
            <ArtworkPreview
              artworkTheme={activeShop?.bannerPattern ?? 'adinkra_poster'}
              title={displayName}
              className="w-full h-full"
            />
          )}

          {/* Top Contrast + Smooth White Fade into Profile Header */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/35 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-white via-white/75 to-transparent" />

          {/* Top-Left Floating Circular Controls: Back & Owner Edit Cover/Profile */}
          <div className="absolute top-3.5 left-3.5 flex items-center gap-2 z-20">
            <button
              type="button"
              onClick={onBack}
              aria-label="Go back"
              className="w-9 h-9 rounded-full bg-black/45 hover:bg-black/65 text-white backdrop-blur-sm flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            {showOwnerControls && (
              <button
                type="button"
                onClick={openEditor}
                aria-label="Edit profile"
                title="Edit profile & cover"
                className="w-9 h-9 rounded-full bg-black/45 hover:bg-black/65 text-white backdrop-blur-sm flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
              >
                <Pencil className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Top-Right Floating Circular Controls: Activity Badge, Share/Follow, Drawer Menu */}
          <div className="absolute top-3.5 right-3.5 flex items-center gap-2 z-20">
            {showOwnerControls && (
              <button
                type="button"
                onClick={() => onNavigate({ type: 'orders', tab: 'purchases' })}
                aria-label="Orders and activity"
                className="relative w-9 h-9 rounded-full bg-black/45 hover:bg-black/65 text-white backdrop-blur-sm flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
              >
                {avatarSrc ? (
                  <img
                    src={avatarSrc}
                    alt=""
                    className="w-full h-full rounded-full object-cover opacity-90"
                  />
                ) : (
                  <ShoppingBag className="w-4 h-4" />
                )}
                {ordersCount > 0 && (
                  <span className="absolute -bottom-0.5 -right-1 min-w-[18px] h-[18px] px-1 rounded-md bg-white text-[#161823] text-[10px] font-bold flex items-center justify-center shadow tabular-nums">
                    {ordersCount > 99 ? '99+' : ordersCount}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (showOwnerControls) {
                  setShareCardOpen(true);
                } else if (activeShop) {
                  onToggleFollowShop(activeShop.id);
                } else {
                  setShareCardOpen(true);
                }
              }}
              aria-label={
                showOwnerControls
                  ? 'Share studio card'
                  : isFollowingViewedShop
                  ? 'Following studio'
                  : 'Follow studio'
              }
              className={`w-9 h-9 rounded-full backdrop-blur-sm flex items-center justify-center transition-transform active:scale-95 cursor-pointer ${
                !showOwnerControls && isFollowingViewedShop
                  ? 'bg-[#1F5E45] text-white'
                  : 'bg-black/45 hover:bg-black/65 text-white'
              }`}
            >
              {!showOwnerControls && isFollowingViewedShop ? (
                <Check className="w-4 h-4" />
              ) : (
                <UserPlus className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={onOpenAppMenu}
              aria-label="Open app menu"
              className="w-9 h-9 rounded-full bg-black/45 hover:bg-black/65 text-white backdrop-blur-sm flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Split Clean Identity Header (Left: Name / @Handle / Stats · Right: Status Note Bubble + Circular Avatar) */}
        <section className="px-4 sm:px-6 pb-4 bg-white">
          <div className="flex items-start justify-between gap-4 -mt-5 sm:-mt-6 relative z-20">
            {/* Left Column: Name + Caret + @Handle + 3 Clean Metrics */}
            <div className="min-w-0 flex-1 pt-2">
              <div className="relative inline-flex items-center gap-1 max-w-full">
                <button
                  type="button"
                  onClick={() => setNameMenuOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-left min-w-0 group cursor-pointer"
                >
                  <h1 className="font-display text-2xl sm:text-[28px] font-bold text-[#161823] leading-tight tracking-tight truncate">
                    {displayName}
                  </h1>
                  {activeShop && (
                    <BadgeCheck
                      className="w-4 h-4 text-[#1F5E45] shrink-0"
                      aria-label="Verified Studio"
                    />
                  )}
                  <ChevronDown className="w-4 h-4 text-[#161823] shrink-0 transition-transform group-hover:translate-y-0.5" />
                </button>

                {nameMenuOpen && (
                  <div className="absolute left-0 top-full mt-1.5 w-52 bg-white border border-[#E5E5E5] rounded-2xl shadow-xl py-1.5 z-40">
                    {isOwnProfile && (
                      <button
                        type="button"
                        onClick={() => {
                          setNameMenuOpen(false);
                          setPreviewAsVisitor((v) => !v);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-semibold text-[#222222] hover:bg-[#FAF8F5] flex items-center gap-2 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#F1641E]" />
                        <span>{previewAsVisitor ? 'Exit Visitor View' : 'Preview as Visitor'}</span>
                      </button>
                    )}
                    {showOwnerControls && (
                      <button
                        type="button"
                        onClick={() => {
                          setNameMenuOpen(false);
                          setCoverModalOpen(true);
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-semibold text-[#222222] hover:bg-[#FAF8F5] flex items-center gap-2 cursor-pointer"
                      >
                        <ImagePlus className="w-3.5 h-3.5 text-[#F1641E]" />
                        <span>Change Cover Media</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setNameMenuOpen(false);
                        setShareCardOpen(true);
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-semibold text-[#222222] hover:bg-[#FAF8F5] flex items-center gap-2 cursor-pointer"
                    >
                      <QrCode className="w-3.5 h-3.5 text-[#1F5E45]" />
                      <span>Share Studio Card</span>
                    </button>
                  </div>
                )}
              </div>

              <p className="text-[13px] font-medium text-[#767676] truncate mt-0.5">@{handle}</p>

              {/* 3 Bold Inline Stats: Following · Followers · Likes */}
              <div className="flex items-center gap-6 sm:gap-8 pt-3 tabular-nums">
                <button
                  type="button"
                  onClick={() => setActiveTab('about')}
                  className="text-left group cursor-pointer"
                >
                  <span className="block text-[18px] font-bold text-[#161823] leading-none group-hover:text-[#F1641E]">
                    {followedShopIds.length}
                  </span>
                  <span className="text-[12px] text-[#767676] mt-1 block">Following</span>
                </button>

                <div className="text-left">
                  <span className="block text-[18px] font-bold text-[#161823] leading-none">
                    {activeShop?.followers ?? 0}
                  </span>
                  <span className="text-[12px] text-[#767676] mt-1 block">
                    {(activeShop?.followers ?? 0) === 1 ? 'Follower' : 'Followers'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab(activeShop ? 'catalog' : 'saved')}
                  className="text-left group cursor-pointer"
                >
                  <span className="block text-[18px] font-bold text-[#161823] leading-none group-hover:text-[#F1641E]">
                    {totalLikesCount}
                  </span>
                  <span className="text-[12px] text-[#767676] mt-1 block">
                    {totalLikesCount === 1 ? 'Like' : 'Likes'}
                  </span>
                </button>
              </div>
            </div>

            {/* Right Column: Floating Status Bubble + Circular Avatar + '+' Quick Badge */}
            <div className="relative shrink-0 -mt-10 sm:-mt-12 flex flex-col items-end">
              {/* Floating Speech Bubble ("On your mind...") */}
              {(showOwnerControls || statusNote) && (
                <div className="relative mb-1.5 mr-1 z-30">
                  {editingStatusNote && showOwnerControls ? (
                    <form
                      onSubmit={(ev) => {
                        ev.preventDefault();
                        saveStatusNote(draftStatusNote);
                      }}
                      className="flex items-center gap-1 bg-white border border-[#D4D4D4] rounded-2xl px-2.5 py-1 shadow-lg"
                    >
                      <input
                        type="text"
                        autoFocus
                        maxLength={48}
                        value={draftStatusNote}
                        onChange={(ev) => setDraftStatusNote(ev.target.value)}
                        placeholder="On your mind..."
                        className="w-28 sm:w-36 text-xs text-[#222222] bg-transparent focus:outline-none"
                      />
                      <button
                        type="submit"
                        aria-label="Save note"
                        className="p-0.5 text-[#1F5E45] hover:text-[#161823] cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingStatusNote(false)}
                        aria-label="Cancel note"
                        className="p-0.5 text-[#767676] hover:text-[#222222] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      disabled={!showOwnerControls}
                      onClick={() => {
                        if (!showOwnerControls) return;
                        setDraftStatusNote(statusNote);
                        setEditingStatusNote(true);
                      }}
                      className={`relative px-3.5 py-1.5 rounded-2xl bg-white border border-[#EFEFEF] shadow-[0_3px_12px_rgba(0,0,0,0.08)] text-[12px] font-medium max-w-[155px] truncate ${
                        statusNote ? 'text-[#222222]' : 'text-[#8C8C8C]'
                      } ${showOwnerControls ? 'hover:border-[#F1641E]/50 cursor-pointer' : 'cursor-default'}`}
                    >
                      {statusNote || 'On your mind...'}
                      <span
                        aria-hidden="true"
                        className="absolute -bottom-1 right-6 w-2.5 h-2.5 bg-white border-r border-b border-[#EFEFEF] rotate-45"
                      />
                    </button>
                  )}
                </div>
              )}

              {/* Circular Avatar + Cute Bottom-Right '+' Action Badge */}
              <div className="relative">
                <div className="w-[84px] h-[84px] sm:w-24 sm:h-24 rounded-full overflow-hidden border-[3.5px] border-white bg-[#FAF3E8] shadow-md flex items-center justify-center">
                  {avatarSrc ? (
                    <img
                      src={avatarSrc}
                      alt={displayName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : displayName ? (
                    <span className="font-display text-2xl sm:text-3xl font-bold text-[#F1641E]">
                      {displayName.charAt(0).toUpperCase()}
                    </span>
                  ) : (
                    <BrandLogo size="xl" className="!w-full !h-full rounded-full" />
                  )}
                </div>

                {showOwnerControls && (
                  <>
                    <input
                      ref={bannerAvatarInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (file) void handleBannerAvatarUpload(file);
                      }}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => setAvatarActionOpen((v) => !v)}
                      aria-label="Quick create or update photo"
                      className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-[#F1641E] hover:bg-[#D9531E] text-white border-2 border-white flex items-center justify-center shadow-sm transition-transform active:scale-95 cursor-pointer"
                    >
                      <Plus className="w-4 h-4 stroke-[2.6]" />
                    </button>

                    {avatarActionOpen && (
                      <div className="absolute right-0 top-full mt-2 w-48 bg-white border border-[#E5E5E5] rounded-2xl shadow-xl py-1.5 z-40">
                        <button
                          type="button"
                          onClick={() => {
                            setAvatarActionOpen(false);
                            bannerAvatarInputRef.current?.click();
                          }}
                          className="w-full px-3.5 py-2 text-left text-xs font-semibold text-[#222222] hover:bg-[#FAF8F5] flex items-center gap-2 cursor-pointer"
                        >
                          <Camera className="w-3.5 h-3.5 text-[#F1641E]" />
                          <span>Update Profile Photo</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAvatarActionOpen(false);
                            setCoverModalOpen(true);
                          }}
                          className="w-full px-3.5 py-2 text-left text-xs font-semibold text-[#222222] hover:bg-[#FAF8F5] flex items-center gap-2 cursor-pointer"
                        >
                          <ImagePlus className="w-3.5 h-3.5 text-[#F1641E]" />
                          <span>Change Cover Media</span>
                        </button>
                        {onOpenReelCreator && (
                          <button
                            type="button"
                            onClick={() => {
                              setAvatarActionOpen(false);
                              onOpenReelCreator();
                            }}
                            className="w-full px-3.5 py-2 text-left text-xs font-semibold text-[#222222] hover:bg-[#FAF8F5] flex items-center gap-2 cursor-pointer"
                          >
                            <Film className="w-3.5 h-3.5 text-[#1F5E45]" />
                            <span>Post a New Reel</span>
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Clean Compact Bio, Rating & Website Strip */}
          <div className="mt-3.5 space-y-2">
            {bioText && (
              <p className="text-[13px] sm:text-sm text-[#3A3A3A] leading-relaxed max-w-2xl">
                {bioText}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#595959]">
              {starSeller && (
                <span className="inline-flex items-center gap-1 font-semibold text-[#6F42C1]">
                  <BadgeCheck className="w-3.5 h-3.5" />
                  Star Seller
                </span>
              )}
              {shopStats && shopStats.reviewCount > 0 && (
                <span className="inline-flex items-center gap-1 font-semibold text-[#161823] tabular-nums">
                  <Star className="w-3.5 h-3.5 fill-[#161823]" />
                  {shopStats.rating.toFixed(1)} ({shopStats.reviewCount})
                </span>
              )}
              {shopSaleActive && activeShop && (
                <span className="font-semibold text-[#1F5E45]">
                  {activeShop.saleDiscountPercent}% off sale
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#F1641E]" />
                {locationText}
              </span>
              {websiteLink && (
                <a
                  href={websiteLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#161823] hover:text-[#F1641E]"
                >
                  <Link2 className="w-3.5 h-3.5 text-[#F1641E]" />
                  <span className="truncate max-w-[190px]">
                    {websiteLink.replace(/^https?:\/\//, '')}
                  </span>
                </a>
              )}
            </div>

            {isOwnProfile &&
              ((onboardingPrefs?.crafts && onboardingPrefs.crafts.length > 0) ||
                (onboardingPrefs?.tools && onboardingPrefs.tools.length > 0)) && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {[...(onboardingPrefs.crafts ?? []), ...(onboardingPrefs.tools ?? [])]
                    .slice(0, 4)
                    .map((tag) => (
                      <span
                        key={tag}
                        className="px-2.5 py-0.5 rounded-full bg-[#FAF8F5] border border-[#EAE6DF] text-[11px] font-medium text-[#4A4A4A]"
                      >
                        {tag}
                      </span>
                    ))}
                </div>
              )}

            {/* Clean Action Row */}
            <div className="pt-1.5 flex items-center gap-2 overflow-x-auto no-scrollbar">
              {showOwnerControls ? (
                <>
                  <button
                    type="button"
                    onClick={openEditor}
                    className="px-4 py-2 rounded-lg bg-[#F1F1F2] hover:bg-[#E7E7E9] text-[#161823] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Edit profile
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({ type: 'sell', tab: activeShop ? 'create' : undefined })
                    }
                    className="px-4 py-2 rounded-lg bg-[#F1641E] hover:bg-[#D9531E] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{activeShop ? 'Add product' : 'Open shop'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate({ type: 'wallet', tab: 'overview' })}
                    className="px-3.5 py-2 rounded-lg bg-[#F1F1F2] hover:bg-[#E7E7E9] text-[#161823] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Wallet className="w-3.5 h-3.5 text-[#1F5E45]" />
                    <span>Wallet</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShareCardOpen(true)}
                    aria-label="Share studio card"
                    className="px-3 py-2 rounded-lg bg-[#F1F1F2] hover:bg-[#E7E7E9] text-[#161823] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>Card</span>
                  </button>
                </>
              ) : (
                <>
                  {activeShop && (
                    <button
                      type="button"
                      onClick={() => onToggleFollowShop(activeShop.id)}
                      className={`px-5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                        isFollowingViewedShop
                          ? 'bg-[#F1F1F2] text-[#161823]'
                          : 'bg-[#F1641E] hover:bg-[#D9531E] text-white'
                      }`}
                    >
                      {isFollowingViewedShop ? 'Following' : 'Follow'}
                    </button>
                  )}
                  {activeShop && (
                    <button
                      type="button"
                      onClick={() => onNavigate({ type: 'messages', shopId: activeShop.id })}
                      className="px-4 py-2 rounded-lg bg-[#F1F1F2] hover:bg-[#E7E7E9] text-[#161823] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Message</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShareCardOpen(true)}
                    className="px-3.5 py-2 rounded-lg bg-[#F1F1F2] hover:bg-[#E7E7E9] text-[#161823] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </section>

        {/* Inline Edit Profile Panel */}
        {isEditing && showOwnerControls && (
          <section className="my-4 mx-2 sm:mx-0 p-5 rounded-2xl bg-white border border-[#E5E5E5] space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Pencil className="w-4 h-4 text-[#F1641E]" />
                <h2 className="font-display text-lg font-semibold text-[#222222]">
                  Edit Profile &amp; Cover Media
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCoverModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FAF3E8] border border-[#EFE4D4] text-xs font-semibold text-[#222222] hover:border-[#F1641E] cursor-pointer"
                >
                  <ImagePlus className="w-3.5 h-3.5 text-[#F1641E]" />
                  <span>Cover Photo / Video</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  aria-label="Close editor"
                  className="p-1.5 rounded-full hover:bg-[#F4F4F4] text-[#595959] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#222222] block">
                    Display / Business Name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    placeholder="Your name or studio name"
                    className="w-full px-3.5 py-2 rounded-xl border border-[#D4D4D4] bg-white text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#222222] block">
                    Username Handle
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={draftHandle}
                    onChange={(e) => setDraftHandle(e.target.value)}
                    placeholder="yourstudio"
                    className="w-full px-3.5 py-2 rounded-xl border border-[#D4D4D4] bg-white text-sm font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#222222] block">
                    Business Category
                  </label>
                  <select
                    value={draftCategory}
                    onChange={(e) => setDraftCategory(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#D4D4D4] bg-white text-sm"
                  >
                    {BUSINESS_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#222222] block">
                    City &amp; Country
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={draftLocation}
                    onChange={(e) => setDraftLocation(e.target.value)}
                    placeholder="e.g. Johannesburg, South Africa"
                    className="w-full px-3.5 py-2 rounded-xl border border-[#D4D4D4] bg-white text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#222222] block">
                  Bio (Digital products, services, or collector focus)
                </label>
                <textarea
                  rows={2}
                  maxLength={200}
                  value={draftBio}
                  onChange={(e) => setDraftBio(e.target.value)}
                  placeholder="Tell buyers and creators what you design, sell, or collect..."
                  className="w-full px-3.5 py-2 rounded-xl border border-[#D4D4D4] bg-white text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#222222] block">
                  Website or Portfolio Link (https://...)
                </label>
                <input
                  type="url"
                  maxLength={280}
                  value={draftWebsite}
                  onChange={(e) => setDraftWebsite(e.target.value)}
                  placeholder="https://yourportfolio.com"
                  className="w-full px-3.5 py-2 rounded-xl border border-[#D4D4D4] bg-white text-sm font-mono"
                />
              </div>

              {editError && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {editError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="px-4 py-2 rounded-full border border-[#D4D4D4] bg-white text-xs font-semibold text-[#222222] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-5 py-2 rounded-full bg-[#222222] hover:bg-[#3A3A3A] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  {savingProfile ? 'Saving...' : 'Save Profile'}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Clean 4-Tab Sticky Showcase Navigation */}
        <nav
          aria-label="Profile sections"
          className="sticky top-0 z-20 bg-white border-b border-[#E5E5E5] sm:mt-4 sm:rounded-t-2xl sm:border-x sm:border-t grid grid-cols-4"
        >
          {(
            [
              { id: 'catalog', label: 'Catalog', count: shopCatalog.length, icon: ShoppingBag },
              { id: 'reels', label: 'Reels', count: profileReels.length, icon: Film },
              { id: 'saved', label: 'Saved', count: savedProducts.length, icon: Heart },
              { id: 'about', label: 'Studio', count: null, icon: Store },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative py-3.5 flex items-center justify-center gap-1.5 text-[12px] sm:text-[13px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  active ? 'text-[#222222]' : 'text-[#767676] hover:text-[#222222]'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#F1641E]' : ''}`} />
                <span className="truncate">
                  {tab.label}
                  {tab.count !== null && tab.count > 0 ? ` (${tab.count})` : ''}
                </span>
                {active && (
                  <span className="absolute bottom-0 inset-x-4 sm:inset-x-8 h-0.5 bg-[#222222] rounded-full" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Tab Body Container */}
        <div className="bg-white sm:border-x sm:border-b sm:border-[#E5E5E5] sm:rounded-b-2xl pb-8">
          {/* TAB 1: Unified Catalog (3-Column Visual Grid + Full Storefront Cards Toggle) */}
          {activeTab === 'catalog' && (
            <section className="pt-3 px-0.5 sm:px-6 space-y-3">
              {shopCatalog.length > 0 && (
                <div className="px-3.5 sm:px-0 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    {(
                      [
                        ['all', 'All'],
                        ['file_download', 'Files'],
                        ['external_link', 'Links'],
                        ['digital_service', 'Services'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setFormatFilter(key)}
                        className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          formatFilter === key
                            ? 'bg-[#222222] text-white'
                            : 'bg-[#F4F4F4] text-[#4A4A4A] hover:bg-[#EAEAEA]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2 ml-auto">
                    <div className="inline-flex items-center p-0.5 rounded-md bg-[#F4F4F4] border border-[#E5E5E5]">
                      <button
                        type="button"
                        onClick={() => setCatalogMode('grid')}
                        aria-label="Visual grid view"
                        className={`p-1.5 rounded transition-colors cursor-pointer ${
                          catalogMode === 'grid'
                            ? 'bg-white text-[#222222] shadow-xs'
                            : 'text-[#767676] hover:text-[#222222]'
                        }`}
                      >
                        <Grid3X3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setCatalogMode('cards')}
                        aria-label="Shop cards view"
                        className={`p-1.5 rounded transition-colors cursor-pointer ${
                          catalogMode === 'cards'
                            ? 'bg-white text-[#222222] shadow-xs'
                            : 'text-[#767676] hover:text-[#222222]'
                        }`}
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <select
                      aria-label="Sort profile listings"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as ProfileSortOption)}
                      className="px-3 py-1.5 rounded-md border border-[#E5E5E5] bg-white text-xs font-semibold text-[#222222] cursor-pointer"
                    >
                      <option value="featured">Pinned &amp; Featured</option>
                      <option value="newest">Newest</option>
                      <option value="rating">Top Rated</option>
                      <option value="price-asc">Price: Low to High</option>
                      <option value="price-desc">Price: High to Low</option>
                    </select>
                  </div>
                </div>
              )}

              {filteredCatalog.length === 0 ? (
                <div className="mx-4 sm:mx-0 my-6 p-10 rounded-2xl bg-[#FAFAFA] border border-[#E5E5E5] text-center space-y-3">
                  <Grid3X3 className="w-8 h-8 text-[#9E9E9E] mx-auto" />
                  <h2 className="font-display text-xl font-semibold text-[#222222]">
                    {activeShop
                      ? 'No listings in this view yet'
                      : 'Build your Digital Showcase'}
                  </h2>
                  <p className="text-sm text-[#595959] max-w-md mx-auto">
                    {activeShop
                      ? 'Upload digital files, resource links, or custom creative services with cover photos so buyers can browse your catalog.'
                      : 'Open your Afro Digitals shop to publish digital products, resource links, or creative services right to this profile.'}
                  </p>
                  {showOwnerControls && (
                    <button
                      type="button"
                      onClick={() => onNavigate({ type: 'sell', tab: activeShop ? 'create' : undefined })}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#F1641E] hover:bg-[#D9531E] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{activeShop ? 'Upload Product' : 'Open Your Shop'}</span>
                    </button>
                  )}
                </div>
              ) : catalogMode === 'grid' ? (
                <div className="grid grid-cols-3 gap-0.5 sm:gap-2">
                  {filteredCatalog.map((product) => {
                    const hasThumbnails = Boolean(product.thumbnails && product.thumbnails.length > 0);
                    const hasVideo = Boolean(product.previewVideoUrl);
                    const isPinned = pinnedIds.includes(product.id) || product.bestseller;
                    const dType = product.deliverableType ?? 'file_download';
                    const effective = getEffectiveProductPrice(product, activeShop, { currency });
                    return (
                      <button
                        key={product.id}
                        type="button"
                        onClick={() => onNavigate({ type: 'product', productId: product.id })}
                        className="group relative aspect-[3/4] bg-[#F4F4F4] sm:rounded-lg overflow-hidden text-left cursor-pointer"
                      >
                        <ArtworkPreview
                          imageUrl={product.imageUrl}
                          artworkTheme={product.artworkTheme}
                          title={product.title}
                          className="w-full h-full transition-transform duration-300 group-hover:scale-[1.03]"
                        />

                        {isPinned && (
                          <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-[#F1641E] text-white text-[10px] font-bold">
                            Pinned
                          </span>
                        )}

                        <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/45 text-white flex items-center justify-center">
                          {hasVideo ? (
                            <Film className="w-3.5 h-3.5" />
                          ) : dType === 'external_link' ? (
                            <Link2 className="w-3.5 h-3.5" />
                          ) : dType === 'digital_service' ? (
                            <Briefcase className="w-3.5 h-3.5" />
                          ) : hasThumbnails ? (
                            <Layers className="w-3.5 h-3.5" />
                          ) : (
                            <ShoppingBag className="w-3 h-3" />
                          )}
                        </span>

                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent p-2 sm:p-2.5 flex items-end justify-between gap-1 text-white">
                          <span className="text-[11px] sm:text-xs font-bold tabular-nums truncate">
                            {formatCurrency(effective.unitPrice, currency)}
                            {effective.hasSale ? ` (-${effective.discountPercent}%)` : ''}
                          </span>
                          <span className="inline-flex items-center gap-0.5 text-[10px] sm:text-[11px] text-white/90 tabular-nums shrink-0">
                            <Heart className="w-3 h-3" />
                            <span>{product.favoritesCount + product.salesCount}</span>
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="px-3.5 sm:px-0 grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-5">
                  {filteredCatalog.map((product) => {
                    const dType = product.deliverableType ?? 'file_download';
                    const typeText =
                      dType === 'external_link'
                        ? 'Resource Link'
                        : dType === 'digital_service'
                        ? 'Digital Service'
                        : 'Instant File';
                    const effective = getEffectiveProductPrice(product, activeShop, { currency });
                    return (
                      <div
                        key={product.id}
                        className="bg-white border border-[#E5E5E5] rounded-xl overflow-hidden flex flex-col justify-between"
                      >
                        <button
                          type="button"
                          onClick={() => onNavigate({ type: 'product', productId: product.id })}
                          className="text-left cursor-pointer group"
                        >
                          <div className="aspect-square bg-[#F4F4F4] overflow-hidden relative">
                            <ArtworkPreview
                              imageUrl={product.imageUrl}
                              artworkTheme={product.artworkTheme}
                              title={product.title}
                              className="w-full h-full transition-transform duration-300 group-hover:scale-[1.03]"
                            />
                            {pinnedIds.includes(product.id) && (
                              <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[#F1641E] text-white text-[10px] font-bold">
                                Pinned
                              </span>
                            )}
                          </div>
                          <div className="p-3 space-y-1">
                            <p className="text-xs sm:text-sm font-semibold text-[#222222] line-clamp-2 leading-snug">
                              {product.title}
                            </p>
                            <div className="flex items-center gap-1.5 text-[11px] text-[#595959] tabular-nums">
                              <span className="inline-flex items-center gap-0.5 text-[#222222] font-medium">
                                <Star className="w-3 h-3 fill-[#222222]" />
                                {product.rating.toFixed(1)}
                              </span>
                              <span>·</span>
                              <span>{typeText}</span>
                            </div>
                            <div className="flex flex-wrap items-baseline gap-1.5 pt-0.5 tabular-nums">
                              <span className="text-sm sm:text-base font-bold text-[#222222]">
                                {formatCurrency(effective.unitPrice, currency)}
                              </span>
                              {effective.hasSale && effective.originalUnitPrice && (
                                <>
                                  <span className="text-[11px] text-[#767676] line-through">
                                    {formatCurrency(effective.originalUnitPrice, currency)}
                                  </span>
                                  <span className="text-[11px] font-semibold text-[#1F5E45]">
                                    {effective.discountPercent}% off
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </button>

                        <div className="px-3 pb-3 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onQuickAdd(product)}
                            className="flex-1 py-2 px-3 rounded-lg bg-[#F1641E] hover:bg-[#D9531E] text-white text-xs font-semibold transition-colors cursor-pointer"
                          >
                            Add to Bag
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleFavorite(product.id)}
                            aria-label="Favorite product"
                            className="p-2 rounded-lg border border-[#E5E5E5] hover:border-[#222222] text-[#222222] cursor-pointer"
                          >
                            <Heart
                              className={`w-3.5 h-3.5 ${
                                favorites.includes(product.id)
                                  ? 'fill-[#F1641E] text-[#F1641E]'
                                  : ''
                              }`}
                            />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* TAB 2: Vertical 9:16 Video Reels Grid */}
          {activeTab === 'reels' && (
            <section className="pt-4 px-3 sm:px-6 space-y-4">
              {showOwnerControls && onOpenReelCreator && (
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs text-[#595959]">
                    Showcase product process, brush strokes, or beat previews in 9:16 video
                  </p>
                  <button
                    type="button"
                    onClick={onOpenReelCreator}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F1641E] hover:bg-[#D9531E] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Record Reel</span>
                  </button>
                </div>
              )}

              {profileReels.length === 0 ? (
                <div className="p-10 rounded-2xl bg-[#FAFAFA] border border-[#E5E5E5] text-center space-y-3">
                  <Film className="w-8 h-8 text-[#9E9E9E] mx-auto" />
                  <h2 className="font-display text-xl font-semibold text-[#222222]">
                    No Video Reels yet
                  </h2>
                  <p className="text-xs text-[#595959] max-w-md mx-auto">
                    Record directly with your camera or upload a short vertical video linked to a product in your shop.
                  </p>
                  {showOwnerControls && onOpenReelCreator && (
                    <button
                      type="button"
                      onClick={onOpenReelCreator}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#F1641E] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Create First Reel</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-1 sm:gap-2.5">
                  {profileReels.map((reel) => (
                    <button
                      key={reel.id}
                      type="button"
                      onClick={() => onNavigate({ type: 'reels', initialReelId: reel.id })}
                      className="group relative aspect-[9/16] rounded-lg overflow-hidden bg-[#181818] text-left cursor-pointer"
                    >
                      {reel.posterUrl ? (
                        <img
                          src={reel.posterUrl}
                          alt={reel.caption}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <video
                          src={`${reel.videoUrl}#t=0.05`}
                          muted
                          playsInline
                          preload="metadata"
                          className="w-full h-full object-cover"
                        />
                      )}
                      <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/55 text-white flex items-center justify-center">
                        <Play className="w-3 h-3 ml-0.5 fill-white" />
                      </span>
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent p-2 sm:p-2.5 flex flex-col justify-end text-white">
                        <p className="text-[11px] font-medium line-clamp-2 leading-snug">
                          {reel.caption}
                        </p>
                        <span className="text-[10px] text-white/80 tabular-nums mt-0.5">
                          {reel.viewsCount} views · {reel.likesCount} likes
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* TAB 3: Saved & Collections */}
          {activeTab === 'saved' && (
            <section className="pt-4 px-0.5 sm:px-6 space-y-6">
              {savedProducts.length === 0 ? (
                <div className="mx-4 sm:mx-0 p-10 rounded-2xl bg-[#FAFAFA] border border-[#E5E5E5] text-center space-y-3">
                  <Heart className="w-8 h-8 text-[#9E9E9E] mx-auto" />
                  <p className="text-sm font-medium text-[#222222]">No saved products yet</p>
                  <p className="text-xs text-[#595959]">
                    Tap the heart on any listing across Afro Digitals to save it to your profile showcase.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate({ type: 'explore' })}
                    className="px-5 py-2.5 rounded-full bg-[#222222] text-white text-xs font-semibold cursor-pointer"
                  >
                    Explore Digital Products
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-0.5 sm:gap-2">
                  {savedProducts.map((product) => (
                    <button
                      key={product.id}
                      type="button"
                      onClick={() => onNavigate({ type: 'product', productId: product.id })}
                      className="group relative aspect-[3/4] bg-[#F4F4F4] sm:rounded-lg overflow-hidden text-left cursor-pointer"
                    >
                      <ArtworkPreview
                        imageUrl={product.imageUrl}
                        artworkTheme={product.artworkTheme}
                        title={product.title}
                        className="w-full h-full transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent p-2 flex items-end justify-between text-white">
                        <span className="text-[11px] sm:text-xs font-bold tabular-nums">
                          {formatCurrency(product.price, currency)}
                        </span>
                        <Heart className="w-3.5 h-3.5 fill-[#F1641E] text-[#F1641E]" />
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {visitorMoodboards.length > 0 && (
                <div className="px-4 sm:px-0 space-y-3">
                  <h2 className="font-display text-lg font-semibold text-[#222222]">
                    Public Moodboards ({visitorMoodboards.length})
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {visitorMoodboards.map((board) => {
                      const firstItem = products.find((p) => board.productIds.includes(p.id));
                      return (
                        <button
                          key={board.id}
                          type="button"
                          onClick={() =>
                            firstItem
                              ? onNavigate({ type: 'product', productId: firstItem.id })
                              : undefined
                          }
                          className="p-3 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] hover:border-[#222222] text-left flex items-center gap-3 cursor-pointer"
                        >
                          <div className="w-12 h-12 rounded-lg overflow-hidden bg-white border border-[#E5E5E5] shrink-0 flex items-center justify-center">
                            {firstItem ? (
                              <ArtworkPreview
                                imageUrl={firstItem.imageUrl}
                                artworkTheme={firstItem.artworkTheme}
                                title={firstItem.title}
                              />
                            ) : (
                              <Bookmark className="w-4 h-4 text-[#9E9E9E]" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#222222] truncate">{board.title}</p>
                            <p className="text-xs text-[#595959] mt-0.5 tabular-nums">
                              {board.productIds.length} curated items · Public Moodboard
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {collections.length > 0 && isOwnProfile && (
                <div className="px-4 sm:px-0 space-y-3">
                  <h2 className="font-display text-lg font-semibold text-[#222222]">
                    Curated Collections ({collections.length})
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {collections.map((col) => {
                      const previewItem = products.find((p) => col.productIds.includes(p.id));
                      return (
                        <button
                          key={col.id}
                          type="button"
                          onClick={() => onNavigate({ type: 'favorites' })}
                          className="p-3 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] hover:border-[#222222] text-left transition-colors flex items-center gap-3 cursor-pointer"
                        >
                          <div className="w-12 h-12 rounded-lg overflow-hidden bg-white border border-[#E5E5E5] shrink-0 flex items-center justify-center">
                            {previewItem ? (
                              <ArtworkPreview
                                imageUrl={previewItem.imageUrl}
                                artworkTheme={previewItem.artworkTheme}
                                title={previewItem.title}
                              />
                            ) : (
                              <Bookmark className="w-4 h-4 text-[#9E9E9E]" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#222222] truncate">{col.name}</p>
                            <p className="text-xs text-[#595959] mt-0.5 tabular-nums">
                              {col.productIds.length} saved items{col.isPublic ? ' · Public Moodboard' : ''}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* TAB 4: Business Story, Studio Readiness, Reviews & Following */}
          {activeTab === 'about' && (
            <section className="px-4 sm:px-6 pt-5 space-y-6">
              {showOwnerControls && (
                <div className="bg-[#FAF8F5] border border-[#E7E2D8] rounded-2xl p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="font-display text-lg font-semibold text-[#222222]">
                      Studio Readiness
                    </h2>
                    <span className="text-xs font-semibold text-[#1F5E45] tabular-nums">
                      {[
                        userProfile.setupComplete,
                        Boolean(coverSrc),
                        Boolean(activeShop),
                        shopCatalog.length > 0,
                      ].filter(Boolean).length}
                      /4 ready
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    {[
                      {
                        label: 'Profile complete',
                        done: userProfile.setupComplete,
                        onClick: openEditor,
                      },
                      {
                        label: 'Cover banner',
                        done: Boolean(coverSrc),
                        onClick: () => setCoverModalOpen(true),
                      },
                      {
                        label: 'Creator shop',
                        done: Boolean(activeShop),
                        onClick: () => onNavigate({ type: 'sell' }),
                      },
                      {
                        label: 'First listing',
                        done: shopCatalog.length > 0,
                        onClick: () => onNavigate({ type: 'sell', tab: activeShop ? 'create' : undefined }),
                      },
                    ].map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={item.onClick}
                        className={`px-3 py-2.5 rounded-xl border text-left flex items-center gap-2 transition-colors cursor-pointer ${
                          item.done
                            ? 'bg-white border-[#D6EAE2] text-[#1F5E45]'
                            : 'bg-white border-[#E5E5E5] hover:border-[#F1641E] text-[#222222]'
                        }`}
                      >
                        <CheckCircle2
                          className={`w-4 h-4 shrink-0 ${
                            item.done ? 'text-[#1F5E45]' : 'text-[#C8C8C8]'
                          }`}
                        />
                        <span className="font-semibold truncate">{item.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activeShop ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="bg-white border border-[#E5E5E5] rounded-2xl p-5 space-y-3">
                    <h2 className="font-display text-xl font-semibold text-[#222222]">
                      About {activeShop.name}
                    </h2>
                    <p className="text-sm text-[#4A4A4A] leading-relaxed">{activeShop.story}</p>
                    {activeShop.announcement && (
                      <div className="pt-2 border-t border-[#EFEFEF] text-xs text-[#4A4A4A]">
                        <strong className="text-[#222222]">Announcement: </strong>
                        {activeShop.announcement}
                      </div>
                    )}
                    <p className="text-xs text-[#595959]">
                      Owner: {activeShop.ownerName} · Joined {activeShop.joinedYear} · ★ {shopStats?.rating.toFixed(1)} ({shopStats?.reviewCount ?? 0} reviews) · Settles in{' '}
                      {activeShop.payoutCurrency}
                    </p>
                  </div>

                  <div className="bg-white border border-[#E5E5E5] rounded-2xl p-5 space-y-3">
                    <h2 className="font-display text-xl font-semibold text-[#222222]">
                      Delivery &amp; Policies
                    </h2>
                    <div className="space-y-2.5 text-sm text-[#4A4A4A]">
                      <p>
                        <strong className="text-[#222222]">Instant Delivery: </strong>
                        {activeShop.policies.downloads}
                      </p>
                      <p>
                        <strong className="text-[#222222]">Support &amp; Revisions: </strong>
                        {activeShop.policies.refunds}
                      </p>
                      <p>
                        <strong className="text-[#222222]">Custom Orders: </strong>
                        {activeShop.policies.customOrders}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bg-[#FAF3E8] border border-[#EFE4D4] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h2 className="font-display text-xl font-semibold text-[#222222]">
                      Turn this Profile into a Digital Product Storefront
                    </h2>
                    <p className="text-xs text-[#595959]">
                      Launch your shop in seconds and publish products straight to your studio showcase grid.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate({ type: 'sell' })}
                    className="px-5 py-2.5 rounded-full bg-[#F1641E] text-white text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    Open Your Shop
                  </button>
                </div>
              )}

              {shopReviews.length > 0 && (
                <div className="bg-white border border-[#E5E5E5] rounded-2xl p-5 space-y-4">
                  <h3 className="font-display text-lg font-semibold text-[#222222]">
                    Customer Reviews ({shopReviews.length})
                  </h3>
                  <div className="space-y-3">
                    {shopReviews.map((rev) => (
                      <div
                        key={rev.id}
                        className="pb-3 border-b border-[#EFEFEF] last:border-b-0 space-y-1"
                      >
                        <div className="flex items-center justify-between text-xs text-[#595959]">
                          <span>
                            <strong className="text-[#222222]">{rev.authorName}</strong> ·{' '}
                            {rev.purchasedLicense}
                          </span>
                          <span className="tabular-nums">{rev.date}</span>
                        </div>
                        <p className="text-sm text-[#333333]">{rev.comment}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="bg-white border border-[#E5E5E5] rounded-2xl p-5 space-y-3">
                <h3 className="font-display text-lg font-semibold text-[#222222]">
                  Studios Followed ({followedShops.length})
                </h3>
                {followedShops.length === 0 ? (
                  <p className="text-xs text-[#595959]">
                    You aren&apos;t following any studios yet. Browse independent creator shops to follow their releases.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {followedShops.map((shop) => (
                      <button
                        key={shop.id}
                        type="button"
                        onClick={() => onNavigate({ type: 'profile', shopId: shop.id })}
                        className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] hover:border-[#222222] text-left flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#222222] truncate">{shop.name}</p>
                          <p className="text-xs text-[#595959] truncate">
                            @{shop.slug} · {shop.location}
                          </p>
                        </div>
                        <span className="text-xs font-semibold text-[#F1641E] shrink-0">View</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Shareable Creator Card Modal */}
      {shareCardOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Share creator profile card"
        >
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl border border-[#E5E5E5] shadow-2xl p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold text-[#222222]">
                Studio Share Card
              </h2>
              <button
                type="button"
                onClick={() => setShareCardOpen(false)}
                aria-label="Close share card"
                className="w-9 h-9 rounded-full hover:bg-[#F4F4F4] flex items-center justify-center text-[#595959] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] p-5 text-center space-y-3">
              <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-white shadow-sm bg-[#222222] text-white mx-auto flex items-center justify-center font-display text-2xl font-bold">
                {avatarSrc ? (
                  <img src={avatarSrc} alt={displayName} className="w-full h-full object-cover" />
                ) : (
                  displayName.charAt(0).toUpperCase()
                )}
              </div>
              <div>
                <div className="flex items-center justify-center gap-1.5">
                  <p className="font-display text-xl font-semibold text-[#222222]">{displayName}</p>
                  {activeShop && <BadgeCheck className="w-4 h-4 text-[#1F5E45]" />}
                </div>
                <p className="text-xs font-mono text-[#595959] mt-0.5">@{handle}</p>
              </div>
              <p className="text-xs text-[#595959] line-clamp-2 max-w-xs mx-auto">{bioText}</p>
              <div className="pt-1 flex items-center justify-center gap-4 text-[11px] font-semibold text-[#222222] tabular-nums">
                <span>{shopCatalog.length} listings</span>
                <span>·</span>
                <span>{profileReels.length} reels</span>
                <span>·</span>
                <span>{activeShop?.followers ?? 0} followers</span>
              </div>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => void handleShareProfile()}
                className="w-full py-3 rounded-full bg-[#F1641E] hover:bg-[#D9531E] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {copiedShare ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
                <span>{copiedShare ? 'Storefront Link Copied!' : 'Share or Copy Storefront Link'}</span>
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(`@${handle}`).catch(() => {});
                    setCopiedHandle(true);
                    setTimeout(() => setCopiedHandle(false), 1800);
                  }}
                  className="py-2.5 px-3 rounded-full border border-[#D4D4D4] hover:border-[#222222] text-xs font-semibold text-[#222222] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copiedHandle ? (
                    <Check className="w-3.5 h-3.5 text-[#1F5E45]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedHandle ? 'Handle Copied' : `Copy @${handle}`}</span>
                </button>

                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `Check out ${displayName} (@${handle}) on Afro Digitals: ${
                      activeShop
                        ? getShareUrl({ type: 'profile', shopId: activeShop.id }, allShops)
                        : typeof window !== 'undefined'
                        ? window.location.origin
                        : ''
                    }`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2.5 px-3 rounded-full border border-[#D4D4D4] hover:border-[#222222] text-xs font-semibold text-[#222222] inline-flex items-center justify-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#1F5E45]" />
                  <span>WhatsApp</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      <CoverMediaModal
        isOpen={coverModalOpen}
        title="Upload Profile Cover Photo or Video"
        initialUrl={coverSrc}
        initialType={coverType}
        initialPosterUrl={coverPoster}
        onClose={() => setCoverModalOpen(false)}
        onSave={handleSaveCoverMedia}
      />
    </div>
  );
};
