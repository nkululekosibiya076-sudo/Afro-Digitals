export type CategoryName =
  | 'All'
  | 'Wall Art & Prints'
  | 'Procreate & Brushes'
  | 'Fonts & Branding'
  | 'Patterns & Textiles'
  | '3D & Mockups'
  | 'Templates & UI'
  | 'Audio & Beats'
  | 'Digital Services'
  | 'Courses & Guides';

export type DeliverableType = 'file_download' | 'external_link' | 'digital_service';

export type LicenseTier = 'Personal' | 'Commercial' | 'Extended';

export type CurrencyCode = 'USD' | 'ZAR' | 'NGN' | 'GHS' | 'KES' | 'UGX' | 'TZS' | 'RWF';

export type AfricaRegion = 'SA' | 'West Africa' | 'East Africa' | 'Global Diaspora';

export type PayoutMethod = 'Yoco Checkout' | 'Yoco + Local Bank';

export type OrderFulfillmentStatus =
  | 'instant_ready'
  | 'pending_brief'
  | 'in_progress'
  | 'proof_submitted'
  | 'delivered';

export type ArtworkTheme =
  | 'adinkra_poster'
  | 'afro_type_specimen'
  | 'notion_creator_os'
  | 'wax_textile_repeat'
  | 'highlife_beat_tape'
  | 'sahara_editorial_kit'
  | 'botanical_sticker_sheet';

export type AppView =
  | { type: 'home' }
  | { type: 'explore' }
  | { type: 'reels'; initialReelId?: string }
  | { type: 'notifications' }
  | { type: 'product'; productId: string }
  | { type: 'shop'; shopId: string }
  | { type: 'shops' }
  | { type: 'favorites' }
  | { type: 'checkout' }
  | { type: 'orders'; tab?: 'purchases' | 'messages' }
  | { type: 'messages'; threadId?: string; shopId?: string; productId?: string; buyerUid?: string }
  | { type: 'wallet'; tab?: 'overview' | 'analytics' | 'payouts' | 'transactions' }
  | { type: 'settings' }
  | { type: 'sell'; tab?: 'create' | 'listings' | 'orders' | 'payments' | 'settings' }
  | { type: 'profile'; shopId?: string };

export interface UserProfileData {
  displayName: string;
  handle: string;
  bio: string;
  location: string;
  websiteUrl: string;
  avatarUrl: string;
  businessCategory: string;
  coverMediaUrl: string;
  coverMediaType: 'image' | 'video' | '';
  coverPosterUrl: string;
  setupComplete: boolean;
}

export interface OnboardingPrefs {
  role?: 'buyer' | 'seller' | 'both';
  crafts?: string[];
  tools?: string[];
  currency?: CurrencyCode;
  licenseStyle?: 'Personal' | 'Commercial' | 'Extended' | 'Mixed';
  deliveryStyle?: 'instant_download' | 'offline_vault' | 'cloud_links' | 'commissions';
  alertFocus?: 'all' | 'orders_messages' | 'drops' | 'minimal';
  dataSaverMode?: boolean;
  skipped?: boolean;
  completedAt?: string;
}

export interface Coupon {
  id?: string;
  code: string;
  discountPercent: number;
  shopId: string;
  ownerUid?: string;
  active: boolean;
  description: string;
}

export interface ShopPayoutSettings {
  ownerUid: string;
  payoutMethod: PayoutMethod;
  settlementCurrency: CurrencyCode;
  accountLabel: string;
  yocoPublicKey?: string;
  yocoCheckoutUrl?: string;
  merchantCode?: string;
  bankCountry?: string;
  bankName?: string;
  bankAccountHolder?: string;
  bankAccountLast4?: string;
  bankBranchCode?: string;
  bankAccountType?: 'Cheque / Current' | 'Savings' | 'Business';
}

export type PaymentProviderType = 'yoco';

export interface SellerPaymentAccount {
  id: string;
  provider: PaymentProviderType;
  label: string;
  region: AfricaRegion;
  currency: CurrencyCode;
  accountHandle: string;
  secondaryCode?: string;
  checkoutUrl?: string;
  bankCountry?: string;
  bankName?: string;
  bankAccountLast4?: string;
  bankBranchCode?: string;
  accountType?: string;
  enabled: boolean;
}

export interface Shop {
  id: string;
  ownerUid: string;
  slug: string;
  name: string;
  ownerName: string;
  location: string;
  region: AfricaRegion;
  tagline: string;
  announcement: string;
  story: string;
  rating: number;
  reviewCount: number;
  totalSales: number;
  followers: number;
  responseTime: string;
  joinedYear: number;
  accentColor: string;
  bannerPattern: ArtworkTheme;
  coverMediaUrl?: string;
  coverMediaType?: 'image' | 'video' | '';
  coverPosterUrl?: string;
  avatarUrl?: string;
  pinnedProductIds?: string[];
  acceptedPaymentMethods: string[];
  payoutCurrency: CurrencyCode;
  connectedAccounts?: SellerPaymentAccount[];
  sections: string[];
  saleDiscountPercent?: number;
  saleLabel?: string;
  saleEndsAt?: string;
  bundleDiscountMinQty?: number;
  bundleDiscountPercent?: number;
  policies: {
    downloads: string;
    refunds: string;
    customOrders: string;
  };
  isUserShop?: boolean;
}

export interface ProductVariationOption {
  label: string;
  priceDelta: number;
}

export interface ProductVariationGroup {
  name: string;
  options: ProductVariationOption[];
}

export interface Product {
  id: string;
  shopId: string;
  ownerUid: string;
  title: string;
  category: Exclude<CategoryName, 'All'>;
  shopSection: string;
  price: number;
  listingCurrency?: CurrencyCode;
  originalPrice?: number;
  regionalPrices?: Partial<Record<CurrencyCode, number>>;
  imageUrl?: string;
  thumbnails?: string[];
  previewVideoUrl?: string;
  previewVideoPosterUrl?: string;
  previewAudioUrl?: string;
  audioBpm?: number;
  audioKey?: string;
  previewFontUrl?: string;
  roomPreviewEnabled?: boolean;
  artworkTheme?: ArtworkTheme;
  deliverableType?: DeliverableType;
  deliverableUrl?: string;
  deliverableFileUrl?: string;
  deliverableFileName?: string;
  deliverableFileSize?: string;
  deliverableNote?: string;
  assetVersion?: number;
  assetUpdatedAt?: string;
  serviceTurnaround?: string;
  variations?: ProductVariationGroup[];
  availableSlots?: number;
  rating: number;
  reviewCount: number;
  favoritesCount: number;
  salesCount: number;
  viewsCount?: number;
  bagAddsCount?: number;
  fileFormats: string[];
  fileSize: string;
  dimensions: string;
  description: string;
  highlights: string[];
  tags: string[];
  personalizable: boolean;
  personalizationPrompt?: string;
  licenseMultipliers: Record<LicenseTier, number>;
  createdAt: string;
  status: 'active' | 'paused';
  bestseller?: boolean;
}

export interface ProductDeliverablePrivate {
  ownerUid: string;
  shopId: string;
  deliverableUrl?: string;
  deliverableFileUrl?: string;
  deliverableFileName?: string;
  deliverableFileSize?: string;
  deliverableNote?: string;
  assetVersion?: number;
  updatedAt?: string;
}

export interface Review {
  id: string;
  productId: string;
  shopId: string;
  authorUid: string;
  authorName: string;
  authorLocation: string;
  rating: number;
  comment: string;
  date: string;
  purchasedLicense: LicenseTier;
  verifiedPurchase?: boolean;
  photoUrl?: string;
  sellerReply?: string;
  sellerReplyDate?: string;
}

export interface CartItem {
  id: string;
  productId: string;
  shopId: string;
  license: LicenseTier;
  quantity: number;
  personalization?: string;
  selectedVariations?: Record<string, string>;
  variationPriceDelta?: number;
}

export interface ShopCartPreferences {
  isGift: boolean;
  giftNote: string;
  couponCode?: string;
}

export interface UserCollection {
  id: string;
  name: string;
  description: string;
  productIds: string[];
  isPublic?: boolean;
  createdAt: string;
}

export interface PublicCollection {
  id: string;
  ownerUid: string;
  ownerName: string;
  ownerHandle: string;
  ownerAvatarUrl?: string;
  title: string;
  description: string;
  productIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ReelItem {
  id: string;
  ownerUid: string;
  shopId?: string;
  productId?: string;
  creatorName: string;
  creatorHandle: string;
  creatorAvatarUrl?: string;
  title?: string;
  caption: string;
  location?: string;
  visibility?: 'everyone' | 'followers' | 'private';
  allowComments?: boolean;
  videoUrl: string;
  posterUrl?: string;
  likesCount: number;
  commentsCount?: number;
  viewsCount: number;
  createdAt: string;
  source?: 'studio' | 'youtube';
  youtubeVideoId?: string;
  topic?: 'ai_news' | 'tech' | 'digital_products';
  externalUrl?: string;
  isVertical?: boolean;
}

export interface ReelComment {
  id: string;
  reelId: string;
  authorUid: string;
  authorName: string;
  authorHandle: string;
  authorAvatarUrl?: string;
  text: string;
  stickerId?: string;
  mentions?: string[];
  replyToId?: string;
  replyToHandle?: string;
  likesCount: number;
  createdAt: string;
}

export interface OrderItem {
  productId: string;
  shopId: string;
  sellerUid: string;
  title: string;
  shopName: string;
  pricePaid: number;
  license: LicenseTier;
  quantity: number;
  personalization?: string;
  selectedVariations?: Record<string, string>;
  variationPriceDelta?: number;
  fileFormats: string[];
  imageUrl?: string;
  artworkTheme?: ArtworkTheme;
  deliverableType?: DeliverableType;
  deliverableUrl?: string;
  deliverableFileUrl?: string;
  deliverableFileName?: string;
  deliverableNote?: string;
  serviceTurnaround?: string;
  assetVersionAtPurchase?: number;
}

export interface Order {
  id: string;
  buyerUid: string;
  sellerUid: string;
  orderNumber: string;
  createdAt: string;
  buyerEmail: string;
  paymentMethod: string;
  paymentProvider: string;
  paymentReference?: string;
  currency: CurrencyCode;
  subtotal: number;
  discount: number;
  total: number;
  commissionRate?: number;
  platformFee?: number;
  sellerNet?: number;
  status: 'Confirmed — Instant Download Ready';
  fulfillmentStatus?: OrderFulfillmentStatus;
  deliveredFileUrl?: string;
  deliveredFileName?: string;
  deliveredNote?: string;
  proofImageUrl?: string;
  proofNote?: string;
  revisionRequestNote?: string;
  updatedAt?: string;
  items: OrderItem[];
}

export interface MessageItem {
  id: string;
  senderUid: string;
  sender: 'buyer' | 'seller';
  text: string;
  stickerId?: string;
  sharedProductId?: string;
  reaction?: string;
  timestamp: string;
}

export interface MessageThread {
  id: string;
  shopId: string;
  productId?: string;
  buyerUid: string;
  sellerUid: string;
  subject: string;
  lastMessage?: string;
  lastSenderUid?: string;
  unread: boolean;
  messages: MessageItem[];
}

export interface NotificationItem {
  id: string;
  kind: 'sale' | 'listing' | 'order' | 'message' | 'reel';
  title: string;
  subtitle: string;
  timestamp: string;
  unread: boolean;
  avatarUrl?: string;
  actionLabel?: string;
  actionView: AppView;
}
