import React, { useMemo, useState } from 'react';
import {
  BadgeCheck,
  Bookmark,
  Film,
  MapPin,
  MessageCircle,
  Pin,
  Plus,
  Search,
  Sparkles,
  Star,
  Store,
  Tag,
} from 'lucide-react';
import {
  AppView,
  CurrencyCode,
  DeliverableType,
  Product,
  PublicCollection,
  ReelItem,
  Review,
  Shop,
} from '../types/marketplace';
import {
  getDisplayShopStats,
  getEffectiveProductPrice,
  isShopSaleActive,
  isStarSeller,
} from '../utils/marketplaceHelpers';
import { compressAvatarFile, CoverMediaType } from '../utils/mediaUpload';
import { getShareUrl } from '../utils/seo';
import { CoverMediaModal } from './CoverMediaModal';
import { MediaCoverBanner } from './MediaCoverBanner';
import { ProductCard } from './ProductCard';

interface ShopProfileViewProps {
  shop: Shop;
  allShops: Shop[];
  products: Product[];
  reviews: Review[];
  reels?: ReelItem[];
  publicCollections?: PublicCollection[];
  currency: CurrencyCode;
  favorites: string[];
  isFollowing: boolean;
  currentUserUid?: string;
  onToggleFollow: (shopId: string) => void;
  onToggleFavorite: (productId: string) => void;
  onQuickAdd: (product: Product) => void;
  onUpdateShopDetails?: (patch: Partial<Shop>) => Promise<void> | void;
  onReplyToReview?: (reviewId: string, replyText: string) => Promise<void> | void;
  onOpenReelCreator?: () => void;
  onBack?: () => void;
  onNavigate: (view: AppView) => void;
}

type ShopSortOption = 'featured' | 'bestsellers' | 'rating' | 'price-asc' | 'price-desc';

export const ShopProfileView: React.FC<ShopProfileViewProps> = ({
  shop,
  allShops,
  products,
  reviews,
  reels = [],
  publicCollections = [],
  currency,
  favorites,
  isFollowing,
  currentUserUid,
  onToggleFollow,
  onToggleFavorite,
  onQuickAdd,
  onUpdateShopDetails,
  onReplyToReview,
  onOpenReelCreator,
  onBack,
  onNavigate,
}) => {
  const isOwner = Boolean(currentUserUid && shop.ownerUid === currentUserUid);

  const [selectedSection, setSelectedSection] = useState<string>('All');
  const [formatFilter, setFormatFilter] = useState<'all' | DeliverableType>('all');
  const [sortBy, setSortBy] = useState<ShopSortOption>('featured');
  const [shopSearch, setShopSearch] = useState('');
  const [activeTab, setActiveTab] = useState<'items' | 'reels' | 'moodboards' | 'reviews' | 'about'>('items');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [coverModalOpen, setCoverModalOpen] = useState(false);
  const [replyOpenId, setReplyOpenId] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const pinnedIds = shop.pinnedProductIds ?? [];
  const shopStats = getDisplayShopStats(shop, reviews);
  const starSeller = isStarSeller(shop, reviews);
  const saleActive = isShopSaleActive(shop);
  const bundleActive =
    (shop.bundleDiscountMinQty ?? 0) >= 2 && (shop.bundleDiscountPercent ?? 0) > 0;

  const shopReels = useMemo(
    () => reels.filter((r) => r.shopId === shop.id || r.ownerUid === shop.ownerUid),
    [reels, shop.id, shop.ownerUid]
  );

  const shopMoodboards = useMemo(
    () => publicCollections.filter((c) => c.ownerUid === shop.ownerUid),
    [publicCollections, shop.ownerUid]
  );

  const activeShopListings = useMemo(
    () => products.filter((p) => p.shopId === shop.id && p.status === 'active'),
    [products, shop.id]
  );

  const shopProducts = useMemo(() => {
    const q = shopSearch.trim().toLowerCase();
    const list = activeShopListings.filter((p) => {
      if (selectedSection !== 'All' && p.shopSection !== selectedSection) return false;
      if (formatFilter !== 'all' && (p.deliverableType ?? 'file_download') !== formatFilter) {
        return false;
      }
      if (q && !p.title.toLowerCase().includes(q) && !p.tags.some((t) => t.includes(q))) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      const aPrice = getEffectiveProductPrice(a, shop).unitPrice;
      const bPrice = getEffectiveProductPrice(b, shop).unitPrice;
      if (sortBy === 'price-asc') return aPrice - bPrice;
      if (sortBy === 'price-desc') return bPrice - aPrice;
      if (sortBy === 'rating') return b.rating - a.rating || b.reviewCount - a.reviewCount;
      if (sortBy === 'bestsellers') return b.salesCount - a.salesCount || b.favoritesCount - a.favoritesCount;
      const aPinned = pinnedIds.includes(a.id) ? 1 : 0;
      const bPinned = pinnedIds.includes(b.id) ? 1 : 0;
      if (aPinned !== bPinned) return bPinned - aPinned;
      return b.salesCount - a.salesCount || b.favoritesCount - a.favoritesCount;
    });
  }, [activeShopListings, shop, selectedSection, formatFilter, shopSearch, sortBy, pinnedIds]);

  const handleShareShop = async () => {
    const url = getShareUrl({ type: 'shop', shopId: shop.id }, allShops);
    try {
      if (navigator.share) {
        await navigator.share({ title: `${shop.name} · Afro Digitals`, url });
      } else {
        await navigator.clipboard.writeText(url);
      }
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      try {
        await navigator.clipboard.writeText(url);
        setCopiedUrl(true);
        setTimeout(() => setCopiedUrl(false), 2000);
      } catch {
        // ignore clipboard errors
      }
    }
  };

  const handleSaveShopCover = async (media: {
    coverMediaUrl: string;
    coverMediaType: CoverMediaType | '';
    coverPosterUrl: string;
  }) => {
    if (!onUpdateShopDetails) return;
    await onUpdateShopDetails(media);
  };

  const handleShopAvatarUpload = async (file: File) => {
    if (!onUpdateShopDetails) return;
    const avatarUrl = await compressAvatarFile(file);
    await onUpdateShopDetails({ avatarUrl });
  };

  const paymentSummary =
    shop.acceptedPaymentMethods.length > 0
      ? shop.acceptedPaymentMethods.join(' · ')
      : 'Yoco Checkout Ready';

  return (
    <div className="max-w-[1360px] mx-auto px-0 sm:px-6 pt-0 sm:pt-6 space-y-8">
      {/* Shared TikTok-Style Photo / Looping Video Shop Cover & Overlapping Avatar Header */}
      <div>
        <MediaCoverBanner
          title={shop.name}
          subtitle={shop.tagline}
          metaLine={`${starSeller ? 'Star Seller · ' : ''}${shop.location} · ${shop.region} · ${shop.totalSales.toLocaleString()} sales · ★ ${shopStats.rating.toFixed(1)} (${shopStats.reviewCount}) · ${paymentSummary}`}
          verified
          coverMediaUrl={shop.coverMediaUrl}
          coverMediaType={shop.coverMediaType}
          coverPosterUrl={shop.coverPosterUrl}
          fallbackPattern={shop.bannerPattern}
          avatarUrl={shop.avatarUrl}
          isOwner={isOwner}
          isFollowing={isFollowing}
          copiedShare={copiedUrl}
          primaryOwnerLabel="Manage Shop"
          onPrimaryOwnerAction={() => onNavigate({ type: 'sell', tab: 'settings' })}
          onFollowToggle={() => onToggleFollow(shop.id)}
          onBack={onBack ?? (() => onNavigate({ type: 'shops' }))}
          onShare={handleShareShop}
          onEditCover={isOwner ? () => setCoverModalOpen(true) : undefined}
          onAvatarFileSelected={isOwner ? handleShopAvatarUpload : undefined}
          extraMenuActions={[
            {
              label: 'View Showcase Profile',
              icon: Sparkles,
              onClick: () => onNavigate({ type: 'profile', shopId: shop.id }),
            },
            ...(isOwner
              ? [
                  {
                    label: 'Open Shop Manager',
                    icon: Store,
                    onClick: () => onNavigate({ type: 'sell' }),
                  },
                ]
              : []),
          ]}
          secondaryAction={
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate({ type: 'profile', shopId: shop.id })}
                className="px-3.5 py-2 rounded-full border border-[#D4D4D4] bg-white hover:border-[#222222] text-xs font-semibold text-[#222222] whitespace-nowrap cursor-pointer"
              >
                Showcase
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ type: 'messages', shopId: shop.id })}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#222222] hover:bg-[#3A3A3A] text-white text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Contact</span>
              </button>
            </div>
          }
        />

        {/* Shop Announcement, Star Seller Trust Line, Active Sale & Contact Drawer */}
        <div className="bg-white border-x sm:border border-[#E5E5E5] sm:rounded-2xl sm:mt-3 overflow-hidden">
          {saleActive && (
            <div className="px-4 sm:px-6 py-2.5 bg-[#FAF3E8] border-b border-[#EFE4D4] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-[#1F5E45] font-semibold">
                <Tag className="w-3.5 h-3.5" />
                <span>
                  {shop.saleDiscountPercent}% off everything in this studio
                  {shop.saleLabel ? ` · ${shop.saleLabel}` : ''}
                </span>
              </div>
              {shop.saleEndsAt && (
                <span className="text-[#595959] tabular-nums">
                  Ends {shop.saleEndsAt}
                </span>
              )}
            </div>
          )}

          {bundleActive && (
            <div className="px-4 sm:px-6 py-2 bg-[#FAFAFA] border-b border-[#EFEFEF] flex flex-wrap items-center justify-between gap-2 text-xs text-[#222222]">
              <span className="font-semibold text-[#1F5E45]">
                Studio Bundle Savings: Buy {shop.bundleDiscountMinQty}+ items from this studio &amp; save {shop.bundleDiscountPercent}% automatically in your bag
              </span>
            </div>
          )}

          <div className="px-4 sm:px-6 py-3.5 bg-[#FAFAFA] text-xs sm:text-sm text-[#4A4A4A] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="font-semibold text-[#222222]">Shop Announcement: </span>
              {shop.announcement}
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0 text-xs text-[#595959]">
              {starSeller && (
                <span className="inline-flex items-center gap-1 font-semibold text-[#6F42C1]">
                  <BadgeCheck className="w-3.5 h-3.5" />
                  <span>Star Seller</span>
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#F1641E]" />
                Replies {shop.responseTime.toLowerCase()}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Storefront Navigation Tabs */}
      <div className="px-4 sm:px-0 flex items-center gap-2 border-b border-[#E5E5E5] pb-3 overflow-x-auto no-scrollbar">
        {(
          [
            ['items', `Items (${activeShopListings.length})`],
            ...(shopReels.length > 0 || isOwner ? [['reels', `Reels (${shopReels.length})`] as const] : []),
            ...(shopMoodboards.length > 0 ? [['moodboards', `Moodboards (${shopMoodboards.length})`] as const] : []),
            ['reviews', `Reviews (${shopStats.reviewCount})`],
            ['about', 'About & Policies'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`px-4 py-2 rounded-full text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === key
                ? 'bg-[#222222] text-white'
                : 'text-[#595959] hover:bg-[#F4F4F4]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {activeTab === 'items' && (
        <div className="px-4 sm:px-0 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <aside className="lg:col-span-3 bg-white border border-[#E5E5E5] rounded-2xl p-5 space-y-5">
            <div className="relative">
              <Search className="w-4 h-4 text-[#595959] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={shopSearch}
                onChange={(e) => setShopSearch(e.target.value)}
                placeholder="Search in this shop"
                className="w-full pl-9 pr-3 py-2 rounded-full border border-[#D4D4D4] bg-[#FAFAFA] text-sm focus:outline-none focus:border-[#222222]"
              />
            </div>

            <div className="space-y-1">
              <h3 className="text-xs font-semibold text-[#595959] mb-2">Shop Sections</h3>
              {['All', ...shop.sections].map((sec) => {
                const count =
                  sec === 'All'
                    ? activeShopListings.length
                    : activeShopListings.filter((p) => p.shopSection === sec).length;
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setSelectedSection(sec)}
                    className={`w-full flex items-center justify-between text-left px-3 py-2 rounded-lg text-sm transition-colors cursor-pointer ${
                      selectedSection === sec
                        ? 'bg-[#FDEBD2] text-[#222222] font-semibold'
                        : 'text-[#4A4A4A] hover:bg-[#F4F4F4]'
                    }`}
                  >
                    <span className="truncate">{sec}</span>
                    <span className="text-xs text-[#737373] tabular-nums ml-2 shrink-0">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2 pt-3 border-t border-[#EFEFEF]">
              <h3 className="text-xs font-semibold text-[#595959]">Format</h3>
              <div className="flex flex-wrap gap-1.5">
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
                    className={`px-3 py-1 rounded-full text-xs font-medium cursor-pointer ${
                      formatFilter === key
                        ? 'bg-[#222222] text-white'
                        : 'bg-[#F4F4F4] text-[#4A4A4A] hover:bg-[#EAEAEA]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </aside>

          <div className="lg:col-span-9 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-[#595959] tabular-nums">
                Showing {shopProducts.length}{' '}
                {shopProducts.length === 1 ? 'listing' : 'listings'}
                {selectedSection !== 'All' ? ` in ${selectedSection}` : ''}
              </p>
              <select
                aria-label="Sort shop listings"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as ShopSortOption)}
                className="px-3.5 py-2 rounded-full border border-[#D4D4D4] bg-white text-xs font-medium text-[#222222] cursor-pointer"
              >
                <option value="featured">Featured &amp; Pinned</option>
                <option value="bestsellers">Bestsellers</option>
                <option value="rating">Highest Rated</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
              </select>
            </div>

            {shopProducts.length === 0 ? (
              <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-2xl p-10 text-center text-sm text-[#595959]">
                No active listings in this shop section yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                {shopProducts.map((product) => {
                  const isPinned = pinnedIds.includes(product.id);
                  return (
                    <div key={product.id} className="space-y-1.5">
                      {isPinned && (
                        <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#F1641E]">
                          <Pin className="w-3 h-3" />
                          <span>Pinned by Studio</span>
                        </div>
                      )}
                      <ProductCard
                        product={product}
                        shop={shop}
                        currency={currency}
                        isFavorite={favorites.includes(product.id)}
                        onToggleFavorite={onToggleFavorite}
                        onOpenProduct={(id) => onNavigate({ type: 'product', productId: id })}
                        onOpenShop={(shopId) => onNavigate({ type: 'shop', shopId })}
                        onQuickAdd={onQuickAdd}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'reels' && (
        <div className="px-4 sm:px-0 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#222222]">
                Studio Video Reels
              </h2>
              <p className="text-xs text-[#595959]">
                Short vertical demos, brushstrokes, beat breakdowns &amp; studio previews
              </p>
            </div>
            {isOwner && onOpenReelCreator && (
              <button
                type="button"
                onClick={onOpenReelCreator}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F1641E] hover:bg-[#D9531E] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Record or Post Reel</span>
              </button>
            )}
          </div>

          {shopReels.length === 0 ? (
            <div className="bg-white border border-[#E5E5E5] rounded-2xl p-10 text-center space-y-3">
              <Film className="w-8 h-8 text-[#9E9E9E] mx-auto" />
              <p className="text-sm font-medium text-[#222222]">No reels shared by {shop.name} yet</p>
              {isOwner && onOpenReelCreator && (
                <button
                  type="button"
                  onClick={onOpenReelCreator}
                  className="px-5 py-2.5 rounded-full bg-[#F1641E] text-white text-xs font-semibold cursor-pointer"
                >
                  Record Your First Studio Reel
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {shopReels.map((reel) => (
                <button
                  key={reel.id}
                  type="button"
                  onClick={() => onNavigate({ type: 'reels', initialReelId: reel.id })}
                  className="group relative aspect-[9/16] rounded-2xl overflow-hidden bg-[#1A1A1A] border border-[#E5E5E5] text-left cursor-pointer"
                >
                  {reel.posterUrl ? (
                    <img
                      src={reel.posterUrl}
                      alt={reel.caption}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <video
                      src={reel.videoUrl}
                      muted
                      playsInline
                      preload="metadata"
                      className="w-full h-full object-cover"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/15 p-3 flex flex-col justify-between text-white">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold">
                      <Film className="w-3.5 h-3.5 text-[#F1641E]" />
                      {reel.viewsCount} views
                    </span>
                    <p className="text-xs font-medium line-clamp-2 leading-snug">
                      {reel.caption}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'moodboards' && (
        <div className="px-4 sm:px-0 space-y-4">
          <h2 className="font-display text-2xl font-semibold text-[#222222]">
            Public Curated Moodboards
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {shopMoodboards.map((board) => {
              const boardItems = products
                .filter((p) => board.productIds.includes(p.id) && p.status === 'active')
                .slice(0, 4);
              return (
                <div
                  key={board.id}
                  className="bg-white border border-[#E5E5E5] rounded-2xl p-5 space-y-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-xl font-semibold text-[#222222]">
                        {board.title}
                      </h3>
                      {board.description && (
                        <p className="text-xs text-[#595959] mt-0.5">{board.description}</p>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs text-[#595959] shrink-0">
                      <Bookmark className="w-3.5 h-3.5 text-[#F1641E]" />
                      {board.productIds.length} items
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {boardItems.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onNavigate({ type: 'product', productId: item.id })}
                        className="aspect-square rounded-xl overflow-hidden bg-[#F7F5F2] border border-[#E5E5E5] cursor-pointer"
                        title={item.title}
                      >
                        <img
                          src={item.imageUrl || ''}
                          alt={item.title}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === 'reviews' && (
        <div className="px-4 sm:px-0">
          <div className="bg-white border border-[#E5E5E5] rounded-2xl p-6 space-y-5">
            <h2 className="font-display text-2xl font-semibold text-[#222222]">
              Shop Reviews
            </h2>
            {reviews.length === 0 ? (
              <p className="text-sm text-[#595959]">
                No reviews submitted for this shop yet.
              </p>
            ) : (
              <div className="space-y-5">
                {reviews.map((rev) => (
                  <div key={rev.id} className="pb-5 border-b border-[#EFEFEF] last:border-b-0 space-y-2">
                    <div className="flex items-center justify-between text-xs text-[#595959]">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <strong className="text-[#222222] text-sm">{rev.authorName}</strong>
                        <span>· {rev.purchasedLicense}</span>
                        {rev.verifiedPurchase && (
                          <span className="inline-flex items-center gap-1 text-[#1F5E45] font-medium">
                            · <BadgeCheck className="w-3.5 h-3.5" /> Verified Buyer
                          </span>
                        )}
                      </span>
                      <span className="tabular-nums">{rev.date}</span>
                    </div>
                    <div className="flex items-center gap-0.5">
                      {Array.from({ length: rev.rating }).map((_, idx) => (
                        <Star key={idx} className="w-3.5 h-3.5 fill-[#222222] text-[#222222]" />
                      ))}
                    </div>
                    <p className="text-sm text-[#333333] leading-relaxed">{rev.comment}</p>
                    {rev.photoUrl && (
                      <img
                        src={rev.photoUrl}
                        alt={`Buyer review by ${rev.authorName}`}
                        className="w-24 h-24 rounded-xl object-cover border border-[#E5E5E5]"
                      />
                    )}
                    {rev.sellerReply && (
                      <div className="mt-2 p-3.5 rounded-xl bg-[#FAFAFA] border-l-2 border-[#222222] space-y-1">
                        <div className="flex items-center justify-between text-xs text-[#595959]">
                          <strong className="text-[#222222]">Response from {shop.name}</strong>
                          {rev.sellerReplyDate && (
                            <span className="tabular-nums">{rev.sellerReplyDate}</span>
                          )}
                        </div>
                        <p className="text-xs sm:text-sm text-[#333333]">{rev.sellerReply}</p>
                      </div>
                    )}
                    {isOwner && !rev.sellerReply && onReplyToReview && (
                      <div className="pt-1">
                        {replyOpenId === rev.id ? (
                          <form
                            onSubmit={async (e) => {
                              e.preventDefault();
                              const text = (replyDrafts[rev.id] ?? '').trim();
                              if (!text) return;
                              await onReplyToReview(rev.id, text);
                              setReplyOpenId(null);
                            }}
                            className="flex flex-col sm:flex-row gap-2"
                          >
                            <input
                              type="text"
                              value={replyDrafts[rev.id] ?? ''}
                              onChange={(e) =>
                                setReplyDrafts((prev) => ({
                                  ...prev,
                                  [rev.id]: e.target.value,
                                }))
                              }
                              placeholder="Write a public studio thank-you or response..."
                              className="flex-1 px-3.5 py-2 rounded-full border border-[#D4D4D4] bg-[#FAFAFA] text-xs focus:outline-none focus:border-[#222222]"
                            />
                            <div className="flex items-center gap-2">
                              <button
                                type="submit"
                                className="px-4 py-2 rounded-full bg-[#222222] text-white text-xs font-semibold cursor-pointer"
                              >
                                Post Reply
                              </button>
                              <button
                                type="button"
                                onClick={() => setReplyOpenId(null)}
                                className="px-3 py-2 text-xs text-[#595959] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </form>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setReplyOpenId(rev.id)}
                            className="text-xs font-semibold text-[#F1641E] hover:underline cursor-pointer"
                          >
                            Reply publicly
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'about' && (
        <div className="px-4 sm:px-0 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white border border-[#E5E5E5] rounded-2xl p-6 space-y-3">
            <h2 className="font-display text-2xl font-semibold text-[#222222]">Shop Story</h2>
            <p className="text-sm text-[#4A4A4A] leading-relaxed">{shop.story}</p>
            <p className="text-xs text-[#595959] pt-2">
              Owner: {shop.ownerName} · Joined {shop.joinedYear}
            </p>
          </div>
          <div className="bg-white border border-[#E5E5E5] rounded-2xl p-6 space-y-3">
            <h2 className="font-display text-2xl font-semibold text-[#222222]">Shop Policies</h2>
            <div className="space-y-3 text-sm text-[#4A4A4A]">
              <p>
                <strong className="text-[#222222]">Instant Downloads:</strong> {shop.policies.downloads}
              </p>
              <p>
                <strong className="text-[#222222]">Refunds &amp; Support:</strong> {shop.policies.refunds}
              </p>
              <p>
                <strong className="text-[#222222]">Custom Commissions:</strong> {shop.policies.customOrders}
              </p>
            </div>
          </div>
        </div>
      )}

      <CoverMediaModal
        isOpen={coverModalOpen}
        title="Upload Shop Cover Photo or Video"
        initialUrl={shop.coverMediaUrl}
        initialType={shop.coverMediaType}
        initialPosterUrl={shop.coverPosterUrl}
        onClose={() => setCoverModalOpen(false)}
        onSave={handleSaveShopCover}
      />
    </div>
  );
};
