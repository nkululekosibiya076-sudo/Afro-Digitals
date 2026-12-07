import React, { useEffect, useState } from 'react';
import {
  BadgeCheck,
  BookmarkPlus,
  Briefcase,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Expand,
  Film,
  Heart,
  Link2,
  MapPin,
  MessageCircle,
  Play,
  Plus,
  Share2,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import {
  AppView,
  CategoryName,
  CurrencyCode,
  LicenseTier,
  Product,
  Review,
  Shop,
  UserCollection,
} from '../types/marketplace';
import { formatCurrency } from '../utils/currency';
import {
  getEffectiveProductPrice,
  isStarSeller,
} from '../utils/marketplaceHelpers';
import { compressWideImageFile } from '../utils/mediaUpload';
import { getShareUrl } from '../utils/seo';
import { ArtworkPreview } from './ArtworkPreview';
import { InteractiveProductStudio } from './InteractiveProductStudio';
import { ProductCard } from './ProductCard';

interface ProductDetailViewProps {
  product: Product;
  shop: Shop;
  relatedProducts: Product[];
  allShops: Shop[];
  reviews: Review[];
  currency: CurrencyCode;
  favorites: string[];
  isFavorite: boolean;
  isFollowingShop: boolean;
  collections: UserCollection[];
  isAuthenticated: boolean;
  currentUserUid?: string;
  onSignIn: () => void;
  onToggleFavorite: (productId: string) => void;
  onToggleFollowShop: (shopId: string) => void;
  onAddToCollection: (collectionId: string, productId: string) => void;
  onCreateCollection?: (name: string, description: string, initialProductId?: string) => void;
  onAddToCart: (
    product: Product,
    license: LicenseTier,
    personalization?: string,
    buyNow?: boolean,
    selectedVariations?: Record<string, string>,
    variationPriceDelta?: number
  ) => void;
  onSubmitReview: (
    productId: string,
    shopId: string,
    rating: number,
    comment: string,
    license: LicenseTier,
    photoUrl?: string
  ) => void;
  onReplyToReview?: (reviewId: string, replyText: string) => Promise<void> | void;
  onSearchTag?: (tag: string) => void;
  onSelectCategory?: (cat: CategoryName) => void;
  onNavigate: (view: AppView) => void;
}

function buildDefaultVariations(product: Product): Record<string, string> {
  const init: Record<string, string> = {};
  (product.variations ?? []).forEach((group) => {
    if (group.options.length > 0) {
      init[group.name] = group.options[0].label;
    }
  });
  return init;
}

export const ProductDetailView: React.FC<ProductDetailViewProps> = ({
  product,
  shop,
  relatedProducts,
  allShops,
  reviews,
  currency,
  favorites,
  isFavorite,
  isFollowingShop,
  collections,
  isAuthenticated,
  currentUserUid,
  onSignIn,
  onToggleFavorite,
  onToggleFollowShop,
  onAddToCollection,
  onCreateCollection,
  onAddToCart,
  onSubmitReview,
  onReplyToReview,
  onSearchTag,
  onSelectCategory,
  onNavigate,
}) => {
  const galleryPhotos = [
    ...(product.imageUrl ? [product.imageUrl] : []),
    ...(product.thumbnails ?? []),
  ];
  const hasPreviewVideo = Boolean(product.previewVideoUrl);
  const hasRealGallery = galleryPhotos.length > 1 || hasPreviewVideo;

  const [selectedPhotoIdx, setSelectedPhotoIdx] = useState(0);
  const [showingVideo, setShowingVideo] = useState(false);
  const [selectedFrame, setSelectedFrame] = useState<'main' | 'detail' | 'spec'>('main');
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const [selectedLicense, setSelectedLicense] = useState<LicenseTier>('Personal');
  const [selectedVariations, setSelectedVariations] = useState<Record<string, string>>(() =>
    buildDefaultVariations(product)
  );
  const [personalization, setPersonalization] = useState('');
  const [activeTab, setActiveTab] = useState<'details' | 'specs' | 'policies'>('details');
  const [showCollectionPicker, setShowCollectionPicker] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  const [reviewRating, setReviewRating] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [reviewPhotoUrl, setReviewPhotoUrl] = useState('');
  const [reviewPhotoError, setReviewPhotoError] = useState<string | null>(null);
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<'all' | '5' | '4plus' | 'photos'>('all');
  const [replyOpenId, setReplyOpenId] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    setSelectedPhotoIdx(0);
    setShowingVideo(false);
    setSelectedFrame('main');
    setLightboxOpen(false);
    setSelectedLicense('Personal');
    setSelectedVariations(buildDefaultVariations(product));
    setPersonalization('');
    setShowCollectionPicker(false);
    setNewCollectionName('');
    setReviewSubmitted(false);
    setReviewPhotoUrl('');
    setReviewPhotoError(null);
  }, [product.id]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false);
      if (hasRealGallery && e.key === 'ArrowRight') {
        setSelectedPhotoIdx((prev) => (prev + 1) % galleryPhotos.length);
      }
      if (hasRealGallery && e.key === 'ArrowLeft') {
        setSelectedPhotoIdx((prev) => (prev - 1 + galleryPhotos.length) % galleryPhotos.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxOpen, hasRealGallery, galleryPhotos.length]);

  const variationPriceDelta = (product.variations ?? []).reduce((sum, group) => {
    const chosenLabel = selectedVariations[group.name];
    const match = group.options.find((o) => o.label === chosenLabel);
    return sum + (match?.priceDelta ?? 0);
  }, 0);

  const effective = getEffectiveProductPrice(product, shop, {
    license: selectedLicense,
    variationDelta: variationPriceDelta,
    currency,
  });
  const finalUsdPrice = effective.unitPrice;
  const starSeller = isStarSeller(shop);
  const isShopOwner = Boolean(currentUserUid && shop.ownerUid === currentUserUid);
  const shopMap = new Map(allShops.map((s) => [s.id, s]));

  const licenseDescriptions: Record<LicenseTier, string> = {
    Personal: 'For personal art prints, study, and non-commercial creative projects.',
    Commercial: 'Up to 5,000 end products, client branding, or commercial digital releases.',
    Extended: 'Unlimited commercial production, web apps, and agency client seats.',
  };

  const deliverableMeta =
    product.deliverableType === 'external_link'
      ? {
          icon: Link2,
          shortLabel: 'Verified Resource Link',
          specLabel: 'Direct https:// Portal / Template Link',
        }
      : product.deliverableType === 'digital_service'
      ? {
          icon: Briefcase,
          shortLabel: product.serviceTurnaround
            ? `Digital Service · ${product.serviceTurnaround}`
            : 'Custom Digital Service',
          specLabel: 'Custom Digital Service & Brief Delivery',
        }
      : {
          icon: Download,
          shortLabel: 'Instant Download',
          specLabel: 'Instant Digital Download',
        };
  const DeliverableIcon = deliverableMeta.icon;

  const handleReviewPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setReviewPhotoError(null);
    try {
      const compressed = await compressWideImageFile(file, 720, 0.7);
      if (compressed.length > 245000) {
        setReviewPhotoError('Review photo is slightly too large after compression.');
        return;
      }
      setReviewPhotoUrl(compressed);
    } catch (err) {
      setReviewPhotoError(err instanceof Error ? err.message : 'Unable to process image.');
    }
  };

  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onSignIn();
      return;
    }
    if (!reviewText.trim()) return;
    onSubmitReview(
      product.id,
      shop.id,
      reviewRating,
      reviewText.trim(),
      selectedLicense,
      reviewPhotoUrl || undefined
    );
    setReviewText('');
    setReviewPhotoUrl('');
    setReviewPhotoError(null);
    setReviewSubmitted(true);
  };

  const handleShare = async () => {
    const url = getShareUrl({ type: 'product', productId: product.id }, allShops);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore clipboard restriction
    }
  };

  const activeMainPhoto = hasRealGallery
    ? galleryPhotos[selectedPhotoIdx] || product.imageUrl
    : product.imageUrl;

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 pt-6 space-y-14">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-[#595959] overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => onNavigate({ type: 'home' })}
            className="hover:text-[#222222] cursor-pointer whitespace-nowrap"
          >
            Marketplace
          </button>
          <span>/</span>
          <button
            type="button"
            onClick={() => {
              onSelectCategory?.(product.category);
              onNavigate({ type: 'explore' });
            }}
            className="hover:text-[#222222] cursor-pointer whitespace-nowrap"
          >
            {product.category}
          </button>
          <span>/</span>
          <span className="text-[#222222] font-medium truncate">{product.title}</span>
        </nav>

        <button
          type="button"
          onClick={handleShare}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#D4D4D4] text-xs font-medium text-[#222222] hover:border-[#222222] cursor-pointer"
        >
          <Share2 className="w-3.5 h-3.5 text-[#F1641E]" />
          <span>{copiedLink ? 'Share link copied' : 'Share listing'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-7 space-y-10">
          <div className="space-y-3">
            <div className="aspect-[4/3] bg-[#F7F5F2] border border-[#EAEAEA] rounded-2xl overflow-hidden relative group">
              {showingVideo && product.previewVideoUrl ? (
                <video
                  src={product.previewVideoUrl}
                  poster={product.previewVideoPosterUrl || product.imageUrl || undefined}
                  controls
                  autoPlay
                  loop
                  playsInline
                  className="w-full h-full object-cover bg-black"
                />
              ) : (
                <ArtworkPreview
                  imageUrl={activeMainPhoto}
                  artworkTheme={product.artworkTheme}
                  title={product.title}
                  variant={galleryPhotos.length > 1 ? 'main' : selectedFrame}
                />
              )}

              {activeMainPhoto && !showingVideo && (
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  aria-label="Zoom listing gallery photo"
                  className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/90 hover:bg-white text-xs font-semibold text-[#222222] shadow-sm border border-black/10 cursor-pointer"
                >
                  <Expand className="w-3.5 h-3.5" />
                  <span>Zoom</span>
                </button>
              )}

              {galleryPhotos.length > 1 && !showingVideo && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedPhotoIdx((prev) => (prev - 1 + galleryPhotos.length) % galleryPhotos.length)
                    }
                    aria-label="Previous photo"
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-[#222222] flex items-center justify-center shadow-sm border border-black/10 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedPhotoIdx((prev) => (prev + 1) % galleryPhotos.length)
                    }
                    aria-label="Next photo"
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-[#222222] flex items-center justify-center shadow-sm border border-black/10 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>

            {hasRealGallery ? (
              <div className="grid grid-cols-5 sm:grid-cols-6 gap-2.5">
                {galleryPhotos.map((photoUrl, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setShowingVideo(false);
                      setSelectedPhotoIdx(idx);
                    }}
                    className={`rounded-xl overflow-hidden border text-left transition-all cursor-pointer ${
                      !showingVideo && selectedPhotoIdx === idx
                        ? 'border-[#F1641E] ring-2 ring-[#F1641E]/25'
                        : 'border-[#E5E5E5] hover:border-[#222222]'
                    }`}
                  >
                    <div className="aspect-[4/3] bg-[#F7F5F2]">
                      <img
                        src={photoUrl}
                        alt={`${product.title} thumbnail ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  </button>
                ))}

                {hasPreviewVideo && (
                  <button
                    type="button"
                    onClick={() => setShowingVideo(true)}
                    className={`rounded-xl overflow-hidden border text-left transition-all cursor-pointer relative bg-[#1F1F1F] ${
                      showingVideo
                        ? 'border-[#F1641E] ring-2 ring-[#F1641E]/25'
                        : 'border-[#E5E5E5] hover:border-[#222222]'
                    }`}
                  >
                    <div className="aspect-[4/3] relative flex items-center justify-center">
                      {(product.previewVideoPosterUrl || product.imageUrl) && (
                        <img
                          src={product.previewVideoPosterUrl || product.imageUrl}
                          alt="Product video preview"
                          className="w-full h-full object-cover opacity-65"
                        />
                      )}
                      <span className="absolute inset-0 flex flex-col items-center justify-center text-white">
                        <Play className="w-4 h-4 fill-white" />
                        <span className="text-[10px] font-semibold mt-0.5 flex items-center gap-0.5">
                          <Film className="w-2.5 h-2.5" />
                          Video
                        </span>
                      </span>
                    </div>
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-3">
                {(
                  [
                    ['main', 'Cover Preview'],
                    ['detail', 'Close-Up Detail'],
                    ['spec', 'Spec Sheet'],
                  ] as const
                ).map(([frameKey, label]) => (
                  <button
                    key={frameKey}
                    type="button"
                    onClick={() => setSelectedFrame(frameKey)}
                    className={`rounded-xl overflow-hidden border text-left transition-all cursor-pointer ${
                      selectedFrame === frameKey
                        ? 'border-[#F1641E] ring-2 ring-[#F1641E]/20'
                        : 'border-[#E5E5E5] hover:border-[#222222]'
                    }`}
                  >
                    <div className="aspect-[4/3] bg-[#F7F5F2]">
                      <ArtworkPreview
                        imageUrl={product.imageUrl}
                        artworkTheme={product.artworkTheme}
                        title={product.title}
                        variant={frameKey}
                      />
                    </div>
                    <div className="px-2.5 py-1.5 bg-white text-[11px] font-medium text-[#222222] truncate">
                      {label}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <InteractiveProductStudio product={product} />

          <div className="bg-white border border-[#E5E5E5] rounded-2xl p-6 space-y-5">
            <div className="flex items-center gap-2 border-b border-[#EFEFEF] pb-3 overflow-x-auto no-scrollbar">
              {(
                [
                  ['details', 'Item Details'],
                  ['specs', 'Specs & Delivery'],
                  ['policies', 'Shop Policies'],
                ] as const
              ).map(([tabKey, label]) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setActiveTab(tabKey)}
                  className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    activeTab === tabKey
                      ? 'bg-[#222222] text-white'
                      : 'text-[#595959] hover:bg-[#F4F4F4]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {activeTab === 'details' && (
              <div className="space-y-4">
                <p className="text-[15px] text-[#333333] leading-relaxed">
                  {product.description}
                </p>
                {product.deliverableNote && (
                  <div className="p-3.5 rounded-xl bg-[#FAF3E8] border border-[#EFE4D4] text-xs text-[#222222]">
                    <span className="font-semibold">Delivery Note: </span>
                    {product.deliverableNote}
                  </div>
                )}
                <div className="space-y-2 pt-2">
                  <h3 className="text-sm font-semibold text-[#222222]">Included in this release</h3>
                  <ul className="space-y-2">
                    {product.highlights.map((h) => (
                      <li key={h} className="flex items-start gap-2.5 text-sm text-[#4A4A4A]">
                        <Check className="w-4 h-4 text-[#1F5E45] mt-0.5 shrink-0" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                {product.tags.length > 0 && (
                  <div className="pt-2 space-y-2">
                    <p className="text-xs font-semibold text-[#595959]">Searchable Tags</p>
                    <div className="flex flex-wrap gap-1.5">
                      {product.tags.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => onSearchTag?.(tag)}
                          className="px-3 py-1 rounded-full bg-[#F4F4F4] hover:bg-[#222222] hover:text-white text-xs text-[#222222] transition-colors cursor-pointer"
                        >
                          {tag}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'specs' && (
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="bg-[#FAFAFA] p-3.5 rounded-xl border border-[#EFEFEF]">
                  <dt className="text-xs text-[#595959]">Formats / Tools</dt>
                  <dd className="font-medium text-[#222222] mt-1">{product.fileFormats.join(', ')}</dd>
                </div>
                <div className="bg-[#FAFAFA] p-3.5 rounded-xl border border-[#EFEFEF]">
                  <dt className="text-xs text-[#595959]">Dimensions &amp; Scope</dt>
                  <dd className="font-medium text-[#222222] mt-1">{product.dimensions}</dd>
                </div>
                <div className="bg-[#FAFAFA] p-3.5 rounded-xl border border-[#EFEFEF]">
                  <dt className="text-xs text-[#595959]">Package / Turnaround</dt>
                  <dd className="font-medium text-[#222222] mt-1 tabular-nums">
                    {product.serviceTurnaround || product.fileSize}
                  </dd>
                </div>
                <div className="bg-[#FAFAFA] p-3.5 rounded-xl border border-[#EFEFEF]">
                  <dt className="text-xs text-[#595959]">Delivery Method</dt>
                  <dd className="font-medium text-[#1F5E45] mt-1">{deliverableMeta.specLabel}</dd>
                </div>
              </dl>
            )}

            {activeTab === 'policies' && (
              <div className="space-y-3 text-sm text-[#4A4A4A]">
                <p>
                  <strong className="text-[#222222]">Digital Delivery:</strong> {shop.policies.downloads}
                </p>
                <p>
                  <strong className="text-[#222222]">Support &amp; Refunds:</strong> {shop.policies.refunds}
                </p>
                <p>
                  <strong className="text-[#222222]">Custom Requests:</strong> {shop.policies.customOrders}
                </p>
              </div>
            )}
          </div>

          <section className="bg-white border border-[#E5E5E5] rounded-2xl p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EFEFEF] pb-4">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#222222]">
                  Reviews ({reviews.length})
                </h2>
                <div className="flex items-center gap-2 text-sm text-[#595959] mt-1">
                  <span className="inline-flex items-center gap-1 font-semibold text-[#222222] tabular-nums">
                    <Star className="w-4 h-4 fill-[#222222] text-[#222222]" />
                    {product.rating.toFixed(1)} out of 5
                  </span>
                </div>
              </div>

              {reviews.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      ['all', 'All'],
                      ['5', '5 Stars'],
                      ['4plus', '4+ Stars'],
                      ['photos', 'With Photos'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setReviewFilter(val)}
                      className={`px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                        reviewFilter === val
                          ? 'bg-[#222222] text-white'
                          : 'bg-[#F4F4F4] text-[#595959] hover:text-[#222222]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {(() => {
              const photoReviews = reviews.filter((r) => Boolean(r.photoUrl));
              if (photoReviews.length === 0) return null;
              return (
                <div className="space-y-2 pb-2 border-b border-[#EFEFEF]">
                  <p className="text-xs font-semibold text-[#222222]">
                    Photos from buyers ({photoReviews.length})
                  </p>
                  <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1">
                    {photoReviews.map((pr) => (
                      <button
                        key={pr.id}
                        type="button"
                        onClick={() => setReviewFilter('photos')}
                        className="w-16 h-16 rounded-xl overflow-hidden border border-[#E5E5E5] hover:border-[#222222] shrink-0 cursor-pointer"
                      >
                        <img
                          src={pr.photoUrl}
                          alt={`Buyer project by ${pr.authorName}`}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}

            <div className="space-y-4">
              {(() => {
                const visibleReviews = reviews.filter((r) => {
                  if (reviewFilter === '5') return r.rating === 5;
                  if (reviewFilter === '4plus') return r.rating >= 4;
                  if (reviewFilter === 'photos') return Boolean(r.photoUrl);
                  return true;
                });
                if (visibleReviews.length === 0) {
                  return (
                    <p className="text-sm text-[#595959]">
                      {reviews.length === 0
                        ? 'No reviews yet. Be the first buyer to leave a review on this release.'
                        : 'No reviews match this filter.'}
                    </p>
                  );
                }
                return visibleReviews.map((rev) => (
                  <div key={rev.id} className="pb-4 border-b border-[#F3F3F3] last:border-b-0 last:pb-0 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#595959]">
                        <span className="font-semibold text-[#222222] text-sm">{rev.authorName}</span>
                        <span>·</span>
                        <span>{rev.purchasedLicense} License</span>
                        {rev.verifiedPurchase && (
                          <span className="inline-flex items-center gap-1 text-[#1F5E45] font-medium">
                            · <BadgeCheck className="w-3.5 h-3.5" /> Verified Buyer
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-[#767676] tabular-nums">{rev.date}</span>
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
                      <div className="p-3.5 rounded-xl bg-[#FAFAFA] border-l-2 border-[#222222] space-y-1">
                        <div className="flex items-center justify-between text-xs text-[#595959]">
                          <strong className="text-[#222222]">Response from {shop.name}</strong>
                          {rev.sellerReplyDate && (
                            <span className="tabular-nums">{rev.sellerReplyDate}</span>
                          )}
                        </div>
                        <p className="text-xs sm:text-sm text-[#333333]">{rev.sellerReply}</p>
                      </div>
                    )}
                    {isShopOwner && !rev.sellerReply && onReplyToReview && (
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
                              placeholder="Write a public studio response..."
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
                ));
              })()}
            </div>

            <form onSubmit={handleReviewSubmit} className="pt-4 border-t border-[#EFEFEF] space-y-3">
              <h3 className="text-sm font-semibold text-[#222222]">Write a Review</h3>
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#595959]">Rating:</span>
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setReviewRating(star)}
                    aria-label={`Rate ${star} stars`}
                    className="p-1 cursor-pointer"
                  >
                    <Star
                      className={`w-4 h-4 ${
                        star <= reviewRating
                          ? 'fill-[#F1641E] text-[#F1641E]'
                          : 'text-[#D4D4D4]'
                      }`}
                    />
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                value={reviewText}
                onChange={(e) => setReviewText(e.target.value)}
                placeholder="Share how you used this digital release..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] text-sm text-[#222222] focus:outline-none focus:border-[#222222]"
              />
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#D4D4D4] bg-white hover:border-[#222222] text-xs font-medium text-[#222222] cursor-pointer">
                  <Camera className="w-3.5 h-3.5 text-[#F1641E]" />
                  <span>{reviewPhotoUrl ? 'Change Photo' : 'Add Buyer Photo (optional)'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleReviewPhotoUpload}
                    className="hidden"
                  />
                </label>
                {reviewPhotoUrl && (
                  <div className="relative w-10 h-10 rounded-lg overflow-hidden border border-[#E5E5E5]">
                    <img
                      src={reviewPhotoUrl}
                      alt="Review upload preview"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setReviewPhotoUrl('')}
                      aria-label="Remove review photo"
                      className="absolute inset-0 bg-black/50 text-white flex items-center justify-center opacity-0 hover:opacity-100 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                {reviewPhotoError && (
                  <span className="text-xs text-red-600">{reviewPhotoError}</span>
                )}
              </div>
              <div className="flex items-center justify-between gap-3">
                {reviewSubmitted ? (
                  <span className="text-xs font-medium text-[#1F5E45]">
                    Thank you! Review published to Afro Digitals.
                  </span>
                ) : (
                  <span className="text-xs text-[#595959]">
                    {isAuthenticated ? 'Published directly to live listing' : 'Sign in to post a review'}
                  </span>
                )}
                <button
                  type="submit"
                  className="px-4 py-2 rounded-full bg-[#222222] text-white text-xs font-semibold hover:bg-[#3A3A3A] cursor-pointer"
                >
                  {isAuthenticated ? 'Post Review' : 'Sign in to Afro Digitals'}
                </button>
              </div>
            </form>
          </section>
        </div>

        <aside className="lg:col-span-5 lg:sticky lg:top-32 space-y-6">
          <div className="bg-white border border-[#E5E5E5] rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => onNavigate({ type: 'shop', shopId: shop.id })}
                className="inline-flex items-center gap-1 font-semibold text-[#F1641E] hover:underline cursor-pointer"
              >
                {starSeller && (
                  <BadgeCheck
                    aria-label="Star Seller"
                    className="w-3.5 h-3.5 text-[#6F42C1]"
                  />
                )}
                <span>{shop.name}</span>
              </button>
              <span className="text-[#595959] tabular-nums">
                {starSeller ? 'Star Seller · ' : ''}
                {shop.region} · ★ {product.rating.toFixed(1)}
              </span>
            </div>

            <div className="space-y-1.5">
              <h1 className="font-display text-2xl sm:text-[26px] font-semibold leading-snug text-[#222222]">
                {product.title}
              </h1>
              {(product.favoritesCount > 0 || (product.availableSlots && product.availableSlots > 0)) && (
                <p className="text-xs font-medium text-[#D9531E] tabular-nums">
                  {product.availableSlots && product.availableSlots > 0
                    ? `Only ${product.availableSlots} service slots available`
                    : ''}
                  {product.availableSlots && product.availableSlots > 0 && product.favoritesCount > 0
                    ? ' · '
                    : ''}
                  {product.favoritesCount > 0
                    ? `In demand — saved by ${product.favoritesCount} shoppers`
                    : ''}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-baseline gap-2.5">
              <span className="text-3xl font-bold text-[#222222] tabular-nums">
                {formatCurrency(finalUsdPrice, currency)}
              </span>
              {effective.hasSale && effective.originalUnitPrice && (
                <>
                  <span className="text-base text-[#767676] line-through tabular-nums">
                    {formatCurrency(effective.originalUnitPrice, currency)}
                  </span>
                  <span className="text-xs font-semibold text-[#1F5E45] tabular-nums">
                    ({effective.discountPercent}% off{effective.saleLabel ? ` · ${effective.saleLabel}` : ''})
                  </span>
                </>
              )}
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#1F5E45]">
                <DeliverableIcon className="w-3.5 h-3.5" />
                {deliverableMeta.shortLabel}
              </span>
            </div>

            {(effective.isRegionalOverride ||
              (product.assetVersion ?? 1) > 1 ||
              (shop.bundleDiscountMinQty &&
                shop.bundleDiscountMinQty >= 2 &&
                shop.bundleDiscountPercent &&
                shop.bundleDiscountPercent > 0)) && (
              <div className="text-xs text-[#1F5E45] space-y-1">
                {shop.bundleDiscountMinQty &&
                  shop.bundleDiscountMinQty >= 2 &&
                  shop.bundleDiscountPercent &&
                  shop.bundleDiscountPercent > 0 && (
                    <p className="font-medium">
                      Studio bundle: Buy {shop.bundleDiscountMinQty}+ items from {shop.name} for{' '}
                      {shop.bundleDiscountPercent}% off
                    </p>
                  )}
                {effective.isRegionalOverride && (
                  <p className="text-[#595959]">Local studio pricing active in {currency}</p>
                )}
                {(product.assetVersion ?? 1) > 1 && (
                  <p className="text-[#595959]">
                    Updated Release v{product.assetVersion} · Free lifetime updates for buyers
                  </p>
                )}
              </div>
            )}

            {product.variations && product.variations.length > 0 && (
              <div className="space-y-3 pt-2 border-t border-[#EFEFEF]">
                {product.variations.map((group) => (
                  <div key={group.name} className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#222222] block">
                      {group.name}
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {group.options.map((opt) => {
                        const selected = selectedVariations[group.name] === opt.label;
                        return (
                          <button
                            key={opt.label}
                            type="button"
                            onClick={() =>
                              setSelectedVariations((prev) => ({
                                ...prev,
                                [group.name]: opt.label,
                              }))
                            }
                            className={`px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                              selected
                                ? 'border-[#222222] bg-[#222222] text-white'
                                : 'border-[#D4D4D4] bg-[#FAFAFA] text-[#222222] hover:border-[#222222]'
                            }`}
                          >
                            {opt.label}
                            {opt.priceDelta > 0
                              ? ` (+${formatCurrency(opt.priceDelta, currency)})`
                              : ''}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2 pt-2 border-t border-[#EFEFEF]">
              <label className="text-xs font-semibold text-[#222222] block">
                Select License Tier
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['Personal', 'Commercial', 'Extended'] as LicenseTier[]).map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setSelectedLicense(tier)}
                    className={`py-2 px-2.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                      selectedLicense === tier
                        ? 'border-[#222222] bg-[#222222] text-white'
                        : 'border-[#D4D4D4] bg-[#FAFAFA] text-[#222222] hover:border-[#222222]'
                    }`}
                  >
                    {tier}
                  </button>
                ))}
              </div>
              <p className="text-xs text-[#595959] leading-relaxed">
                {licenseDescriptions[selectedLicense]}
              </p>
              <ul className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 pt-1 text-[11px] text-[#333333]">
                <li className="flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-[#1F5E45] shrink-0" />
                  <span>
                    {selectedLicense === 'Personal'
                      ? 'Personal & study use'
                      : selectedLicense === 'Commercial'
                      ? 'Up to 5,000 end sales'
                      : 'Unlimited end sales'}
                  </span>
                </li>
                <li className="flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-[#1F5E45] shrink-0" />
                  <span>
                    {selectedLicense === 'Personal'
                      ? 'Non-commercial only'
                      : selectedLicense === 'Commercial'
                      ? 'Client campaigns allowed'
                      : 'Agency & app seats'}
                  </span>
                </li>
                <li className="flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-[#1F5E45] shrink-0" />
                  <span>Lifetime free updates</span>
                </li>
              </ul>
            </div>

            {product.personalizable && (
              <div className="space-y-1.5 pt-2 border-t border-[#EFEFEF]">
                <label htmlFor="pdp-personalization" className="text-xs font-semibold text-[#222222] block">
                  {product.deliverableType === 'digital_service'
                    ? 'Project Brief / Service Request (optional)'
                    : 'Add your personalization (optional)'}
                </label>
                <p className="text-xs text-[#595959]">{product.personalizationPrompt}</p>
                <input
                  id="pdp-personalization"
                  type="text"
                  value={personalization}
                  onChange={(e) => setPersonalization(e.target.value)}
                  placeholder="Enter custom name, brand brief, or colorway note..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] text-sm text-[#222222] focus:outline-none focus:border-[#222222]"
                />
              </div>
            )}

            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                onClick={() =>
                  onAddToCart(
                    product,
                    selectedLicense,
                    personalization.trim() || undefined,
                    false,
                    Object.keys(selectedVariations).length > 0 ? selectedVariations : undefined,
                    variationPriceDelta
                  )
                }
                className="w-full py-3.5 px-5 rounded-full bg-[#222222] hover:bg-[#3A3A3A] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                Add to Bag — {formatCurrency(finalUsdPrice, currency)}
              </button>
              <button
                type="button"
                onClick={() =>
                  onAddToCart(
                    product,
                    selectedLicense,
                    personalization.trim() || undefined,
                    true,
                    Object.keys(selectedVariations).length > 0 ? selectedVariations : undefined,
                    variationPriceDelta
                  )
                }
                className="w-full py-3 px-5 rounded-full bg-[#F1641E] hover:bg-[#D9531E] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                Buy It Now
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1 relative">
              <button
                type="button"
                onClick={() => onToggleFavorite(product.id)}
                className={`py-2.5 px-3 rounded-full border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  isFavorite
                    ? 'border-[#F1641E] bg-[#F1641E]/10 text-[#F1641E]'
                    : 'border-[#D4D4D4] bg-white text-[#222222] hover:border-[#222222]'
                }`}
              >
                <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
                <span>{isFavorite ? 'Favorited' : 'Favorite'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowCollectionPicker((v) => !v)}
                className="py-2.5 px-3 rounded-full border border-[#D4D4D4] bg-white hover:border-[#222222] text-xs font-semibold text-[#222222] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <BookmarkPlus className="w-4 h-4" />
                <span>Add to List</span>
              </button>

              {showCollectionPicker && (
                <div className="col-span-2 bg-[#FAFAFA] border border-[#D4D4D4] rounded-xl p-3 space-y-2.5">
                  <p className="text-xs font-semibold text-[#222222]">Save to Collection</p>
                  {collections.map((col) => {
                    const saved = col.productIds.includes(product.id);
                    return (
                      <button
                        key={col.id}
                        type="button"
                        onClick={() => {
                          onAddToCollection(col.id, product.id);
                          setShowCollectionPicker(false);
                        }}
                        className="w-full text-left px-3 py-2 rounded-lg bg-white border border-[#E5E5E5] hover:border-[#F1641E] text-xs flex items-center justify-between cursor-pointer"
                      >
                        <span className="font-medium text-[#222222]">{col.name}</span>
                        <span className="text-[#595959]">{saved ? 'Saved' : 'Add'}</span>
                      </button>
                    );
                  })}

                  {onCreateCollection && (
                    <div className="flex gap-1.5 pt-1 border-t border-[#E5E5E5]">
                      <input
                        type="text"
                        value={newCollectionName}
                        onChange={(e) => setNewCollectionName(e.target.value)}
                        placeholder="New list name..."
                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#D4D4D4] bg-white text-xs focus:outline-none focus:border-[#222222]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newCollectionName.trim()) return;
                          onCreateCollection(
                            newCollectionName.trim(),
                            'Curated Afro Digitals list',
                            product.id
                          );
                          setNewCollectionName('');
                          setShowCollectionPicker(false);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#222222] text-white text-xs font-semibold cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Create</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 text-xs text-[#595959] pt-2 border-t border-[#EFEFEF]">
              <ShieldCheck className="w-4 h-4 text-[#1F5E45] shrink-0" />
              <span>Yoco Checkout · Instant delivery after payment</span>
            </div>
          </div>

          <div className="bg-white border border-[#E5E5E5] rounded-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-[#595959]">Created by</p>
                <button
                  type="button"
                  onClick={() => onNavigate({ type: 'shop', shopId: shop.id })}
                  className="font-display text-xl font-semibold text-[#222222] hover:text-[#F1641E] cursor-pointer text-left"
                >
                  {shop.name}
                </button>
                <p className="text-xs text-[#595959] inline-flex items-center gap-1 mt-0.5">
                  <MapPin className="w-3.5 h-3.5 text-[#F1641E]" />
                  {shop.ownerName} · {shop.location}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onToggleFollowShop(shop.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                  isFollowingShop
                    ? 'bg-[#222222] border-[#222222] text-white'
                    : 'bg-white border-[#D4D4D4] text-[#222222] hover:border-[#222222]'
                }`}
              >
                {isFollowingShop ? 'Following' : 'Follow Shop'}
              </button>
            </div>

            <p className="text-xs text-[#4A4A4A] leading-relaxed">{shop.story}</p>

            <div className="flex items-center justify-between text-xs text-[#595959] pt-2 border-t border-[#EFEFEF]">
              <span>Replies {shop.responseTime.toLowerCase()}</span>
              <button
                type="button"
                onClick={() =>
                  onNavigate({ type: 'messages', shopId: shop.id, productId: product.id })
                }
                className="inline-flex items-center gap-1.5 font-semibold text-[#F1641E] hover:underline cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Message {shop.ownerName.split(' ')[0]}</span>
              </button>
            </div>
          </div>
        </aside>
      </div>

      {relatedProducts.length > 0 && (
        <section className="space-y-5 pt-6 border-t border-[#EAEAEA]">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-semibold text-[#222222]">
              More from {shop.name} &amp; similar studios
            </h2>
            <button
              type="button"
              onClick={() => onNavigate({ type: 'shop', shopId: shop.id })}
              className="text-sm font-semibold text-[#F1641E] hover:underline cursor-pointer"
            >
              Visit {shop.name}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {relatedProducts.slice(0, 4).map((item) => (
              <ProductCard
                key={item.id}
                product={item}
                shop={shopMap.get(item.shopId)}
                currency={currency}
                isFavorite={favorites.includes(item.id)}
                onToggleFavorite={onToggleFavorite}
                onOpenProduct={(id) => onNavigate({ type: 'product', productId: id })}
                onOpenShop={(shopId) => onNavigate({ type: 'shop', shopId })}
                onQuickAdd={(p) => onAddToCart(p, 'Personal')}
              />
            ))}
          </div>
        </section>
      )}

      {lightboxOpen && activeMainPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${product.title} enlarged preview`}
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Close enlarged image"
            className="absolute top-4 right-4 p-2.5 rounded-full bg-white/15 hover:bg-white/25 text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          {hasRealGallery && (
            <>
              <button
                type="button"
                onClick={() =>
                  setSelectedPhotoIdx((prev) => (prev - 1 + galleryPhotos.length) % galleryPhotos.length)
                }
                aria-label="Previous gallery photo"
                className="absolute left-4 top-1/2 -translate-y-1/2 p-3 rounded-full bg-white/15 hover:bg-white/25 text-white cursor-pointer"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <button
                type="button"
                onClick={() => setSelectedPhotoIdx((prev) => (prev + 1) % galleryPhotos.length)}
                aria-label="Next gallery photo"
                className="absolute right-4 top-1/2 -translate-y-1/2 p-3 rounded-full bg-white/15 hover:bg-white/25 text-white cursor-pointer"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            </>
          )}

          <img
            src={activeMainPhoto}
            alt={product.title}
            className="max-w-full max-h-[85vh] rounded-xl object-contain"
          />
        </div>
      )}
    </div>
  );
};
