import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Briefcase,
  Camera,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  Download,
  Eye,
  FileDown,
  Film,
  ImagePlus,
  Layers,
  Link2,
  MessageSquare,
  Music,
  PackageCheck,
  Pencil,
  Percent,
  Pin,
  PinOff,
  Plus,
  Share2,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  Tag,
  Trash2,
  Type,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { CATEGORIES } from '../data/marketplaceData';
import { extractFriendlyErrorMessage } from '../firebase';
import {
  AfricaRegion,
  AppView,
  ArtworkTheme,
  CategoryName,
  Coupon,
  CurrencyCode,
  DeliverableType,
  MessageThread,
  Order,
  OrderFulfillmentStatus,
  Product,
  ProductDeliverablePrivate,
  ProductVariationGroup,
  Review,
  Shop,
} from '../types/marketplace';
import {
  convertCurrencyAmount,
  CURRENCIES,
  formatCurrency,
  formatNativeCurrency,
  getCurrencyConfig,
} from '../utils/currency';
import { getDisplayShopStats } from '../utils/marketplaceHelpers';
import {
  compressAvatarFile,
  compressWideImageFile,
  uploadDigitalDeliverableFile,
  uploadProductImageWithFallback,
  uploadProductPreviewAudio,
  uploadProductPreviewFont,
  uploadProductPreviewVideo,
  validateSafeMediaUrl,
} from '../utils/mediaUpload';
import { getShareUrl } from '../utils/seo';
import { ArtworkPreview } from './ArtworkPreview';
import { BrandLogo } from './BrandLogo';
import { CoverMediaModal } from './CoverMediaModal';

const ARTWORK_THEMES: { value: ArtworkTheme; label: string }[] = [
  { value: 'adinkra_poster', label: 'Adinkra Geometric Poster' },
  { value: 'afro_type_specimen', label: 'Afro-Editorial Type Specimen' },
  { value: 'notion_creator_os', label: 'Digital Studio Workspace Kit' },
  { value: 'wax_textile_repeat', label: 'Heritage Wax Textile Repeat' },
  { value: 'highlife_beat_tape', label: 'Sunlit Highlife Audio Cover' },
  { value: 'sahara_editorial_kit', label: 'Sahara Magazine Layout' },
  { value: 'botanical_sticker_sheet', label: 'Botanical Sticker Sheet' },
];

const DELIVERABLE_OPTIONS: {
  value: DeliverableType;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    value: 'file_download',
    label: 'Digital File / Bundle',
    desc: 'Art prints, brushes, fonts, mockups, PDFs, ZIPs, audio stems',
    icon: FileDown,
  },
  {
    value: 'external_link',
    label: 'Digital Link / Access Portal',
    desc: 'Editable web template, studio workspace, design system, or course link',
    icon: Link2,
  },
  {
    value: 'digital_service',
    label: 'Digital Service / Commission',
    desc: 'Custom branding, portrait art, UI review, beat mixing, or consulting',
    icon: Briefcase,
  },
];

const CATEGORY_SUGGESTED_TAGS: Record<Exclude<CategoryName, 'All'>, string[]> = {
  'Wall Art & Prints': ['wall art', 'printable poster', '300dpi', 'afro minimal', 'gallery print', 'instant download'],
  'Procreate & Brushes': ['procreate', 'brushset', 'digital stamps', 'ipad illustration', 'color palette', 'texture brushes'],
  'Fonts & Branding': ['display font', 'typography', 'brand identity', 'opentype', 'editorial serif', 'logo font'],
  'Patterns & Textiles': ['seamless pattern', 'wax print', 'surface design', 'vector repeat', 'textile art', 'tileable'],
  '3D & Mockups': ['mockup', 'psd scene', '3d asset', 'smart object', 'packaging', 'studio render'],
  'Templates & UI': ['editable template', 'creator workspace', 'ui kit', 'social kit', 'layout system', 'brand deck'],
  'Audio & Beats': ['afrobeats', 'amapiano', 'wav stems', 'royalty free', 'vocal chops', 'drum kit'],
  'Digital Services': ['custom logo', 'commission', 'brand audit', 'portrait illustration', 'creative direction'],
  'Courses & Guides': ['ebook guide', 'video workshop', 'creator playbook', 'pdf workbook', 'masterclass'],
};

const DIMENSION_PRESETS = [
  '24×36" & A2 Printable',
  '1080×1920 + 1:1 Square',
  '4K 300 DPI Layered',
  'All-in-One ZIP + Guide',
];

const CATEGORY_DEFAULT_PRESETS: Record<
  Exclude<CategoryName, 'All'>,
  { formats: string; dimensions: string }
> = {
  'Wall Art & Prints': { formats: 'PDF, SVG, 300 DPI PNG', dimensions: '24×36" & A2 Printable' },
  'Procreate & Brushes': { formats: 'BRUSHSET, PROCREATE, SWATCHES', dimensions: '30+ Pressure Brushes + Stamp Pack' },
  'Fonts & Branding': { formats: 'TTF, OTF, WOFF2, AI', dimensions: 'Full Latin + Afro-Diacritics Glyph Set' },
  'Patterns & Textiles': { formats: 'SVG, AI, PNG, TIFF', dimensions: '3600×3600px Seamless 300 DPI Tile' },
  '3D & Mockups': { formats: 'PSD, BLEND, OBJ, GLB', dimensions: '4K Smart-Object Layered Render' },
  'Templates & UI': { formats: 'Interactive Web Link, Workspace OS, Vector UI, PDF', dimensions: '1080×1920 + Responsive Layouts' },
  'Audio & Beats': { formats: 'WAV, MP3, ZIP Trackout Stems', dimensions: '24-Bit 44.1kHz Stereo + Stems' },
  'Digital Services': { formats: 'Custom Deliverable Package', dimensions: 'Tailored to your project brief' },
  'Courses & Guides': { formats: 'PDF, EPUB, MP4 Video Workshop', dimensions: 'Step-by-step Playbook + Worksheets' },
};

const STUDIO_QUICK_PRESETS: {
  id: string;
  label: string;
  badge: string;
  category: Exclude<CategoryName, 'All'>;
  deliverableType: DeliverableType;
  theme: ArtworkTheme;
  formats: string;
  dimensions: string;
  tags: string[];
}[] = [
  {
    id: 'art_print',
    label: 'Art Print Pack',
    badge: 'Prints',
    category: 'Wall Art & Prints',
    deliverableType: 'file_download',
    theme: 'adinkra_poster',
    formats: 'PDF, SVG, 300 DPI PNG',
    dimensions: '24×36" & A2 Printable',
    tags: ['wall art', '300dpi', 'printable poster'],
  },
  {
    id: 'brush_set',
    label: 'Brush & Stamp Kit',
    badge: 'Brushes',
    category: 'Procreate & Brushes',
    deliverableType: 'file_download',
    theme: 'botanical_sticker_sheet',
    formats: 'BRUSHSET, PROCREATE, SWATCHES',
    dimensions: '30+ Pressure Brushes + Stamp Pack',
    tags: ['procreate', 'brushset', 'illustration'],
  },
  {
    id: 'link_kit',
    label: 'Editable Link Kit',
    badge: 'Templates',
    category: 'Templates & UI',
    deliverableType: 'external_link',
    theme: 'notion_creator_os',
    formats: 'Interactive Web Link, Workspace OS, PDF',
    dimensions: '1080×1920 + Responsive Layouts',
    tags: ['editable template', 'creator workspace', 'ui kit'],
  },
  {
    id: 'beat_stems',
    label: 'Beat & Stems',
    badge: 'Audio',
    category: 'Audio & Beats',
    deliverableType: 'file_download',
    theme: 'highlife_beat_tape',
    formats: 'WAV, MP3, ZIP Trackout Stems',
    dimensions: '24-Bit 44.1kHz Stereo + Stems',
    tags: ['afrobeats', 'wav stems', 'royalty free'],
  },
  {
    id: 'commission',
    label: 'Custom Service',
    badge: 'Studio',
    category: 'Digital Services',
    deliverableType: 'digital_service',
    theme: 'afro_type_specimen',
    formats: 'Custom Deliverable Package',
    dimensions: 'Tailored to your project brief',
    tags: ['custom commission', 'brand design', 'creative service'],
  },
];

function isValidHttpsLink(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

interface SellerStudioViewProps {
  initialTab?: 'create' | 'listings' | 'orders' | 'payments' | 'settings';
  isAuthenticated: boolean;
  onSignIn: () => void;
  userDisplayName?: string | null;
  userShop?: Shop;
  shopProducts: Product[];
  shopCoupons: Coupon[];
  orders: Order[];
  threads?: MessageThread[];
  reviews?: Review[];
  currency: CurrencyCode;
  onCreateShop: (shopData: {
    name: string;
    ownerName: string;
    location: string;
    region: AfricaRegion;
    payoutCurrency: CurrencyCode;
    acceptedPaymentMethods: string[];
    tagline: string;
    announcement: string;
    story: string;
  }) => Promise<void> | void;
  onCreateListing: (
    newProduct: Omit<
      Product,
      'id' | 'ownerUid' | 'createdAt' | 'rating' | 'reviewCount' | 'favoritesCount' | 'salesCount'
    >
  ) => Promise<void> | void;
  onUpdateListing: (productId: string, patch: Partial<Product>) => Promise<void> | void;
  onToggleListingStatus: (productId: string) => Promise<void> | void;
  onTogglePinListing: (productId: string) => Promise<void> | void;
  onDeleteListing: (productId: string) => Promise<void> | void;
  onUpdateShopDetails: (patch: Partial<Shop>) => Promise<void> | void;
  onUpdateOrderFulfillment?: (
    orderId: string,
    patch: {
      fulfillmentStatus: OrderFulfillmentStatus;
      deliveredFileUrl?: string;
      deliveredFileName?: string;
      deliveredNote?: string;
      proofImageUrl?: string;
      proofNote?: string;
    }
  ) => Promise<void> | void;
  onCreateCoupon: (code: string, discountPercent: number) => Promise<void> | void;
  onToggleCoupon: (code: string) => Promise<void> | void;
  onOpenReelCreator?: () => void;
  onLoadPrivateDeliverable?: (productId: string) => Promise<ProductDeliverablePrivate | null>;
  onNavigate: (view: AppView) => void;
}

export const SellerStudioView: React.FC<SellerStudioViewProps> = ({
  initialTab,
  isAuthenticated,
  onSignIn,
  userDisplayName,
  userShop,
  shopProducts,
  shopCoupons,
  orders,
  threads = [],
  reviews = [],
  currency,
  onCreateShop,
  onCreateListing,
  onUpdateListing,
  onToggleListingStatus,
  onTogglePinListing,
  onDeleteListing,
  onUpdateShopDetails,
  onUpdateOrderFulfillment,
  onCreateCoupon,
  onToggleCoupon,
  onOpenReelCreator,
  onLoadPrivateDeliverable,
  onNavigate,
}) => {
  // Onboarding state when user has not opened a shop yet
  const [setupName, setSetupName] = useState('');
  const [setupOwner, setSetupOwner] = useState(userDisplayName ?? '');
  const [setupLocation, setSetupLocation] = useState('');
  const [setupRegion, setSetupRegion] = useState<AfricaRegion>('SA');
  const [setupCurrency, setSetupCurrency] = useState<CurrencyCode>('ZAR');
  const [setupTagline, setSetupTagline] = useState('');
  const [setupStory, setSetupStory] = useState('');
  const [creatingShop, setCreatingShop] = useState(false);
  const [createShopError, setCreateShopError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'create' | 'listings' | 'orders' | 'settings'>(
    initialTab && initialTab !== 'payments'
      ? initialTab
      : shopProducts.length > 0
      ? 'listings'
      : 'create'
  );

  useEffect(() => {
    if (initialTab && initialTab !== 'payments') {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  // Create / edit listing form state (4-Step Guided Studio)
  const defaultStudioCurrency: CurrencyCode = userShop?.payoutCurrency ?? currency ?? 'ZAR';
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<Exclude<CategoryName, 'All'>>('Wall Art & Prints');
  const [shopSection, setShopSection] = useState<string>(userShop?.sections[0] || 'Featured');
  const [deliverableType, setDeliverableType] = useState<DeliverableType>('file_download');
  const [deliverableUrl, setDeliverableUrl] = useState('');
  const [deliverableFileUrl, setDeliverableFileUrl] = useState('');
  const [deliverableFileName, setDeliverableFileName] = useState('');
  const [deliverableFileSize, setDeliverableFileSize] = useState('');
  const [uploadingDeliverable, setUploadingDeliverable] = useState(false);
  const [deliverableNote, setDeliverableNote] = useState('');
  const [serviceTurnaround, setServiceTurnaround] = useState('2–3 business days · 2 revisions');
  const [availableSlotsInput, setAvailableSlotsInput] = useState('');
  const [variations, setVariations] = useState<ProductVariationGroup[]>([]);
  const [tagsList, setTagsList] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [listingCurrency, setListingCurrency] = useState<CurrencyCode>(defaultStudioCurrency);
  const [price, setPrice] = useState(
    defaultStudioCurrency === 'USD'
      ? '16'
      : String(Math.round(convertCurrencyAmount(16, 'USD', defaultStudioCurrency)))
  );
  const [compareAtPrice, setCompareAtPrice] = useState('');
  const [commercialMultiplier, setCommercialMultiplier] = useState('1.8');
  const [extendedMultiplier, setExtendedMultiplier] = useState('3.0');
  const [formats, setFormats] = useState('PDF, SVG, 300 DPI PNG');
  const [dimensions, setDimensions] = useState('24×36" & A2 Printable');
  const [description, setDescription] = useState('');
  const [uploadedCoverUrl, setUploadedCoverUrl] = useState<string>('');
  const [uploadedThumbnails, setUploadedThumbnails] = useState<string[]>([]);
  const [previewVideoUrl, setPreviewVideoUrl] = useState<string>('');
  const [previewVideoPosterUrl, setPreviewVideoPosterUrl] = useState<string>('');
  const [previewVideoLinkInput, setPreviewVideoLinkInput] = useState<string>('');
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [listingError, setListingError] = useState<string | null>(null);
  const [artworkTheme, setArtworkTheme] = useState<ArtworkTheme>('adinkra_poster');
  const [personalizable, setPersonalizable] = useState(true);
  const [personalizationPrompt, setPersonalizationPrompt] = useState(
    'Optional custom text or color palette preference'
  );
  const [previewAudioUrl, setPreviewAudioUrl] = useState('');
  const [audioBpm, setAudioBpm] = useState('112');
  const [audioKey, setAudioKey] = useState('F# Minor');
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [previewFontUrl, setPreviewFontUrl] = useState('');
  const [uploadingFont, setUploadingFont] = useState(false);
  const [roomPreviewEnabled, setRoomPreviewEnabled] = useState(true);
  const [showRegionalPrices, setShowRegionalPrices] = useState(false);
  const [regionalOverrides, setRegionalOverrides] = useState<{
    ZAR: string;
    NGN: string;
    GHS: string;
    KES: string;
  }>({ ZAR: '', NGN: '', GHS: '', KES: '' });
  const [originalDeliverableSig, setOriginalDeliverableSig] = useState('');
  const [submittingListing, setSubmittingListing] = useState(false);
  const [busyProductId, setBusyProductId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [listingsActionError, setListingsActionError] = useState<string | null>(null);
  const [publishedNotice, setPublishedNotice] = useState<string | null>(null);
  const [coverDragActive, setCoverDragActive] = useState(false);
  const [deliverableDragActive, setDeliverableDragActive] = useState(false);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [customHighlights, setCustomHighlights] = useState<string[]>([]);
  const [highlightInput, setHighlightInput] = useState('');
  const [previewViewMode, setPreviewViewMode] = useState<'card' | 'detail'>('card');
  const [openReelAfterPublish, setOpenReelAfterPublish] = useState(false);

  // Seller Order Fulfillment draft state keyed by orderId
  const [orderDrafts, setOrderDrafts] = useState<
    Record<
      string,
      {
        status: OrderFulfillmentStatus;
        fileUrl: string;
        fileName: string;
        note: string;
        proofImageUrl?: string;
        proofNote?: string;
        uploadingProof?: boolean;
        uploading?: boolean;
        saving?: boolean;
        error?: string;
        saved?: boolean;
      }
    >
  >({});

  // Shop settings & sale campaign form state
  const [shopName, setShopName] = useState(userShop?.name ?? '');
  const [shopTagline, setShopTagline] = useState(userShop?.tagline ?? '');
  const [shopLocation, setShopLocation] = useState(userShop?.location ?? '');
  const [shopRegion, setShopRegion] = useState<AfricaRegion>(userShop?.region ?? 'SA');
  const [shopAnnouncement, setShopAnnouncement] = useState(userShop?.announcement ?? '');
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [saleDiscountPercent, setSaleDiscountPercent] = useState<string>(
    String(userShop?.saleDiscountPercent ?? 0)
  );
  const [saleLabel, setSaleLabel] = useState(userShop?.saleLabel ?? '');
  const [saleEndsAt, setSaleEndsAt] = useState(userShop?.saleEndsAt ?? '');
  const [savingSale, setSavingSale] = useState(false);
  const [saleError, setSaleError] = useState<string | null>(null);
  const [saleSavedNotice, setSaleSavedNotice] = useState(false);
  const [bundleMinQty, setBundleMinQty] = useState<string>(
    String(userShop?.bundleDiscountMinQty ?? 3)
  );
  const [bundlePercent, setBundlePercent] = useState<string>(
    String(userShop?.bundleDiscountPercent ?? 0)
  );
  const [savingBundle, setSavingBundle] = useState(false);
  const [bundleError, setBundleError] = useState<string | null>(null);
  const [bundleSavedNotice, setBundleSavedNotice] = useState(false);
  const [copiedShopShareLink, setCopiedShopShareLink] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [coverModalOpen, setCoverModalOpen] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [newSectionInput, setNewSectionInput] = useState('');
  const [savingSection, setSavingSection] = useState(false);
  const [sectionError, setSectionError] = useState<string | null>(null);
  const [sectionNotice, setSectionNotice] = useState<string | null>(null);

  // Coupon form state
  const [newCode, setNewCode] = useState('');
  const [newDiscount, setNewDiscount] = useState('15');
  const [creatingCoupon, setCreatingCoupon] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);

  useEffect(() => {
    if (userDisplayName && !setupOwner) setSetupOwner(userDisplayName);
  }, [userDisplayName, setupOwner]);

  useEffect(() => {
    if (userShop) {
      setShopName(userShop.name);
      setShopTagline(userShop.tagline);
      setShopLocation(userShop.location);
      setShopRegion(userShop.region);
      setShopAnnouncement(userShop.announcement);
      setSaleDiscountPercent(String(userShop.saleDiscountPercent ?? 0));
      setSaleLabel(userShop.saleLabel ?? '');
      setSaleEndsAt(userShop.saleEndsAt ?? '');
      setBundleMinQty(String(userShop.bundleDiscountMinQty ?? 3));
      setBundlePercent(String(userShop.bundleDiscountPercent ?? 0));
      setShopSection(userShop.sections[0] || 'Featured');
    }
  }, [userShop?.id]);

  const resetListingForm = () => {
    const resetCur: CurrencyCode = userShop?.payoutCurrency ?? currency ?? 'ZAR';
    setWizardStep(1);
    setEditingProductId(null);
    setTitle('');
    setCategory('Wall Art & Prints');
    setShopSection(userShop?.sections[0] || 'Featured');
    setDeliverableType('file_download');
    setDeliverableUrl('');
    setDeliverableFileUrl('');
    setDeliverableFileName('');
    setDeliverableFileSize('');
    setDeliverableNote('');
    setServiceTurnaround('2–3 business days · 2 revisions');
    setAvailableSlotsInput('');
    setVariations([]);
    setTagsList([]);
    setTagInput('');
    setListingCurrency(resetCur);
    setPrice(
      resetCur === 'USD'
        ? '16'
        : String(Math.round(convertCurrencyAmount(16, 'USD', resetCur)))
    );
    setCompareAtPrice('');
    setCommercialMultiplier('1.8');
    setExtendedMultiplier('3.0');
    setFormats('PDF, SVG, 300 DPI PNG');
    setDimensions('24×36" & A2 Printable');
    setDescription('');
    setUploadedCoverUrl('');
    setUploadedThumbnails([]);
    setPreviewVideoUrl('');
    setPreviewVideoPosterUrl('');
    setPreviewVideoLinkInput('');
    setPreviewAudioUrl('');
    setAudioBpm('112');
    setAudioKey('F# Minor');
    setPreviewFontUrl('');
    setRoomPreviewEnabled(true);
    setShowRegionalPrices(false);
    setRegionalOverrides({ ZAR: '', NGN: '', GHS: '', KES: '' });
    setOriginalDeliverableSig('');
    setImageError(null);
    setListingError(null);
    setPersonalizable(true);
    setPersonalizationPrompt('Optional custom text or color palette preference');
    setActivePresetId(null);
    setCustomHighlights([]);
    setHighlightInput('');
    setOpenReelAfterPublish(false);
  };

  if (!isAuthenticated) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-12">
        <div className="bg-white border border-[#E5E5E5] rounded-2xl p-10 text-center space-y-5">
          <BrandLogo size="xl" className="mx-auto rounded-[18px] shadow-sm" />
          <h1 className="font-display text-3xl font-semibold text-[#222222]">
            Sign in to open your Afro Digitals shop
          </h1>
          <p className="text-sm text-[#595959] max-w-md mx-auto">
            Create your storefront, upload digital files, links, or services with multi-frame media galleries, and publish straight to the marketplace.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full bg-[#F1641E] hover:bg-[#D9531E] text-white text-sm font-semibold cursor-pointer"
          >
            <BrandLogo size="sm" className="rounded-md ring-1 ring-white/40" />
            <span>Sign in to Afro Digitals</span>
          </button>
        </div>
      </div>
    );
  }

  const handleOpenShopSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateShopError(null);
    if (setupName.trim().length < 2 || setupOwner.trim().length < 2) {
      setCreateShopError('Please enter both a Shop Name and Creator Name (at least 2 characters).');
      return;
    }
    const name = setupName.trim();
    const ownerName = setupOwner.trim();
    const location = setupLocation.trim() || 'Johannesburg, South Africa';
    const tagline =
      setupTagline.trim() || 'Original digital artwork, templates, links & creative services';
    const announcement = `Welcome to ${name} — instant digital delivery and creative services ready after checkout.`;
    const story =
      setupStory.trim() ||
      `Founded by ${ownerName} in ${location}, ${name} creates thoughtful digital craft for makers and collectors worldwide.`;

    setCreatingShop(true);
    try {
      await onCreateShop({
        name,
        ownerName,
        location,
        region: setupRegion,
        payoutCurrency: setupCurrency,
        acceptedPaymentMethods: [],
        tagline,
        announcement,
        story,
      });
    } catch (err) {
      setCreateShopError(
        extractFriendlyErrorMessage(err, 'Unable to launch shop right now. Please try again.')
      );
    } finally {
      setCreatingShop(false);
    }
  };

  if (!userShop) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-10">
        <form
          onSubmit={handleOpenShopSubmit}
          className="bg-white border border-[#E1E3DF] rounded-2xl p-7 sm:p-10 space-y-6"
        >
          <div className="space-y-2 border-b border-[#EFEFEF] pb-5">
            <div className="w-11 h-11 rounded-full bg-[#FDEBD2] text-[#F1641E] flex items-center justify-center mb-3">
              <Store className="w-5 h-5" />
            </div>
            <h1 className="font-display text-3xl font-semibold text-[#222222]">
              Open your Afro Digitals shop
            </h1>
            <p className="text-sm text-[#595959]">
              Set up your studio identity, then add digital downloads, resource links, or creative services to your catalog.
            </p>
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#222222] block">Shop Name</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={setupName}
                  onChange={(e) => setSetupName(e.target.value)}
                  placeholder="e.g. Kora & Ink Studio"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] focus:bg-white text-sm focus:outline-none focus:border-[#222222]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#222222] block">Your Name</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={setupOwner}
                  onChange={(e) => setSetupOwner(e.target.value)}
                  placeholder="e.g. Thandiwe Mokoena"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] focus:bg-white text-sm focus:outline-none focus:border-[#222222]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#222222] block">
                  City &amp; Country
                </label>
                <input
                  type="text"
                  value={setupLocation}
                  onChange={(e) => setSetupLocation(e.target.value)}
                  placeholder="e.g. Lagos, Nigeria"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] focus:bg-white text-sm focus:outline-none focus:border-[#222222]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#222222] block">Region</label>
                <select
                  value={setupRegion}
                  onChange={(e) => setSetupRegion(e.target.value as AfricaRegion)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] text-sm"
                >
                  <option value="SA">South Africa (SA)</option>
                  <option value="West Africa">West Africa</option>
                  <option value="East Africa">East Africa</option>
                  <option value="Global Diaspora">Global Diaspora</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#222222] block">
                  Default Settlement Currency
                </label>
                <select
                  value={setupCurrency}
                  onChange={(e) => setSetupCurrency(e.target.value as CurrencyCode)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] text-sm"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#222222] block">
                Short Shop Tagline
              </label>
              <input
                type="text"
                value={setupTagline}
                onChange={(e) => setSetupTagline(e.target.value)}
                placeholder="What do you create? (e.g. Afro-minimalist wall prints & Procreate brushes)"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] focus:bg-white text-sm focus:outline-none focus:border-[#222222]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#222222] block">
                About Your Craft (Optional)
              </label>
              <textarea
                rows={3}
                value={setupStory}
                onChange={(e) => setSetupStory(e.target.value)}
                placeholder="Tell buyers about your artistic inspiration and digital craft..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] focus:bg-white text-sm focus:outline-none focus:border-[#222222]"
              />
            </div>
          </div>

          {createShopError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {createShopError}
            </div>
          )}

          <button
            type="submit"
            disabled={creatingShop}
            className="w-full py-3.5 rounded-full bg-[#F1641E] hover:bg-[#D9531E] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            {creatingShop ? 'Launching Shop...' : 'Launch Creator Shop'}
          </button>
        </form>
      </div>
    );
  }

  const shopRevenueUsd = orders.reduce((acc, ord) => {
    const shopItemsTotal = ord.items
      .filter((i) => i.shopId === userShop.id)
      .reduce((sum, i) => sum + i.pricePaid * i.quantity, 0);
    return acc + shopItemsTotal;
  }, 0);

  const shopOrderCount = orders.filter((ord) =>
    ord.items.some((i) => i.shopId === userShop.id)
  ).length;

  const activeCount = shopProducts.filter((p) => p.status === 'active').length;
  const pinnedIds = userShop.pinnedProductIds ?? [];
  const topSellingProduct = [...shopProducts].sort((a, b) => b.salesCount - a.salesCount)[0];
  const shopSectionsList =
    userShop.sections && userShop.sections.length > 0 ? userShop.sections : ['Featured'];
  const availableSections = Array.from(
    new Set([...shopSectionsList, ...(shopSection ? [shopSection] : [])])
  );

  const handleDeliverableTypeChange = (nextType: DeliverableType) => {
    setDeliverableType(nextType);
    setListingError(null);
    if (nextType === 'external_link') {
      if (formats === 'PDF, SVG, 300 DPI PNG') setFormats('HTTPS Link, Cloud Workspace');
      if (dimensions === '24×36" & A2 Printable') setDimensions('Instant https:// portal link');
    } else if (nextType === 'digital_service') {
      if (formats === 'PDF, SVG, 300 DPI PNG') setFormats('Custom Deliverable Package');
      if (dimensions === '24×36" & A2 Printable') setDimensions('Tailored to your project brief');
      setPersonalizable(true);
      setPersonalizationPrompt('Share your project brief, brand style, or target timeline');
      if (category === 'Wall Art & Prints') setCategory('Digital Services');
    } else {
      if (formats === 'HTTPS Link, Cloud Workspace' || formats === 'Custom Deliverable Package') {
        setFormats('PDF, SVG, 300 DPI PNG');
      }
      if (
        dimensions === 'Instant https:// portal link' ||
        dimensions === 'Tailored to your project brief'
      ) {
        setDimensions('24×36" & A2 Printable');
      }
    }
  };

  const handleCategorySelect = (nextCategory: Exclude<CategoryName, 'All'>) => {
    const prevPreset = CATEGORY_DEFAULT_PRESETS[category];
    const nextPreset = CATEGORY_DEFAULT_PRESETS[nextCategory];
    setCategory(nextCategory);
    if (
      deliverableType === 'file_download' &&
      nextPreset &&
      (!formats.trim() || formats === prevPreset?.formats || formats === 'PDF, SVG, 300 DPI PNG')
    ) {
      setFormats(nextPreset.formats);
    }
    if (
      deliverableType === 'file_download' &&
      nextPreset &&
      (!dimensions.trim() || dimensions === prevPreset?.dimensions || dimensions === '24×36" & A2 Printable')
    ) {
      setDimensions(nextPreset.dimensions);
    }
  };

  const inlineByteLength = (url: string) => (url.startsWith('data:') ? url.length : 0);

  const checkCombinedPayloadSize = (cover: string, thumbs: string[]): boolean => {
    const total = inlineByteLength(cover) + thumbs.reduce((sum, t) => sum + inlineByteLength(t), 0);
    return total <= 680000;
  };

  const processCoverFile = async (file: File) => {
    setImageError(null);
    if (!file.type.startsWith('image/')) {
      setImageError('Please drop or choose a PNG, JPG, WebP, or GIF image for the cover photo.');
      return;
    }
    try {
      const processed = await uploadProductImageWithFallback(file, 900, 0.76);
      if (!checkCombinedPayloadSize(processed, uploadedThumbnails)) {
        setImageError('Gallery inline size limit reached. Remove an extra frame or re-upload.');
        return;
      }
      setUploadedCoverUrl(processed);
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'Failed to process cover photo.');
    }
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processCoverFile(file);
  };

  const handleThumbnailsUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;
    setImageError(null);

    const remainingSlots = Math.max(0, 4 - uploadedThumbnails.length);
    if (remainingSlots === 0) {
      setImageError('Maximum of 4 extra product thumbnails reached.');
      return;
    }

    const toProcess = files.slice(0, remainingSlots);
    const nextThumbs = [...uploadedThumbnails];

    try {
      for (const file of toProcess) {
        const processed = await uploadProductImageWithFallback(file, 680, 0.7);
        if (!checkCombinedPayloadSize(uploadedCoverUrl, [...nextThumbs, processed])) {
          setImageError('Gallery storage limit reached — saved as many thumbnails as fit comfortably.');
          break;
        }
        nextThumbs.push(processed);
      }
      setUploadedThumbnails(nextThumbs);
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'Failed to process product thumbnails.');
    }
  };

  const handleSwapCoverWithThumbnail = (thumbIdx: number) => {
    const chosen = uploadedThumbnails[thumbIdx];
    if (!chosen) return;
    const nextThumbs = uploadedThumbnails.filter((_, i) => i !== thumbIdx);
    if (uploadedCoverUrl) {
      nextThumbs.splice(thumbIdx, 0, uploadedCoverUrl);
    }
    setUploadedCoverUrl(chosen);
    setUploadedThumbnails(nextThumbs.slice(0, 4));
  };

  const handleProductVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImageError(null);
    setUploadingVideo(true);
    try {
      const result = await uploadProductPreviewVideo(file);
      setPreviewVideoUrl(result.url);
      setPreviewVideoPosterUrl(result.posterUrl);
      setPreviewVideoLinkInput('');
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'Unable to upload preview video.');
    } finally {
      setUploadingVideo(false);
    }
  };

  const handleApplyPreviewVideoLink = () => {
    setImageError(null);
    const safe = validateSafeMediaUrl(previewVideoLinkInput);
    if (!safe || !safe.startsWith('https://')) {
      setImageError('Preview video link must be a valid https:// video URL.');
      return;
    }
    setPreviewVideoUrl(safe);
    setPreviewVideoPosterUrl('');
  };

  const processDeliverableFile = async (file: File) => {
    setListingError(null);
    setUploadingDeliverable(true);
    try {
      const uploaded = await uploadDigitalDeliverableFile(file);
      setDeliverableFileUrl(uploaded.url);
      setDeliverableFileName(uploaded.fileName);
      setDeliverableFileSize(uploaded.fileSize);
    } catch (err) {
      setListingError(
        err instanceof Error ? err.message : 'Unable to upload digital deliverable package.'
      );
    } finally {
      setUploadingDeliverable(false);
    }
  };

  const handleDeliverableFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processDeliverableFile(file);
  };

  const handleAddTag = () => {
    const cleaned = tagInput
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .slice(0, 28);
    if (!cleaned || tagsList.length >= 13) return;
    if (tagsList.some((t) => t.toLowerCase() === cleaned)) {
      setTagInput('');
      return;
    }
    setTagsList((prev) => [...prev, cleaned]);
    setTagInput('');
  };

  const handleAddVariationGroup = () => {
    if (variations.length >= 2) return;
    setVariations((prev) => [
      ...prev,
      {
        name: prev.length === 0 ? 'Format / Pack Size' : 'Custom Add-On',
        options: [
          { label: 'Standard', priceDelta: 0 },
          { label: 'Deluxe Pack', priceDelta: 6 },
        ],
      },
    ]);
  };

  const handlePreviewAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImageError(null);
    setUploadingAudio(true);
    try {
      const url = await uploadProductPreviewAudio(file);
      setPreviewAudioUrl(url);
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'Unable to upload audio snippet.');
    } finally {
      setUploadingAudio(false);
    }
  };

  const handlePreviewFontUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImageError(null);
    setUploadingFont(true);
    try {
      const url = await uploadProductPreviewFont(file);
      setPreviewFontUrl(url);
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'Unable to upload font specimen.');
    } finally {
      setUploadingFont(false);
    }
  };

  const handleStartEditListing = (product: Product) => {
    const editCurrency: CurrencyCode =
      product.listingCurrency ?? userShop?.payoutCurrency ?? 'USD';
    const nativePrice =
      editCurrency !== 'USD' &&
      product.regionalPrices &&
      typeof product.regionalPrices[editCurrency] === 'number' &&
      (product.regionalPrices[editCurrency] ?? 0) > 0
        ? product.regionalPrices[editCurrency]!
        : convertCurrencyAmount(product.price, 'USD', editCurrency);

    setWizardStep(1);
    setEditingProductId(product.id);
    setTitle(product.title);
    setCategory(product.category);
    setShopSection(product.shopSection || userShop.sections[0] || 'Featured');
    setDeliverableType(product.deliverableType ?? 'file_download');
    setDeliverableUrl(product.deliverableUrl ?? '');
    setDeliverableFileUrl(product.deliverableFileUrl ?? '');
    setDeliverableFileName(product.deliverableFileName ?? '');
    setDeliverableFileSize(product.deliverableFileSize ?? '');
    setDeliverableNote(product.deliverableNote ?? '');
    setServiceTurnaround(product.serviceTurnaround ?? '2–3 business days · 2 revisions');
    setAvailableSlotsInput(
      typeof product.availableSlots === 'number' && product.availableSlots > 0
        ? String(product.availableSlots)
        : ''
    );
    setVariations(
      (product.variations ?? []).slice(0, 2).map((g) => ({
        name: g.name,
        options: g.options.map((o) => ({ ...o })),
      }))
    );
    setTagsList((product.tags ?? []).slice(0, 13));
    setTagInput('');
    setListingCurrency(editCurrency);
    setPrice(String(nativePrice));
    setCompareAtPrice(
      typeof product.originalPrice === 'number' && product.originalPrice > product.price
        ? String(convertCurrencyAmount(product.originalPrice, 'USD', editCurrency))
        : ''
    );
    setCommercialMultiplier(String(product.licenseMultipliers?.Commercial ?? 1.8));
    setExtendedMultiplier(String(product.licenseMultipliers?.Extended ?? 3.0));
    setFormats(product.fileFormats.join(', '));
    setDimensions(product.dimensions);
    setDescription(product.description);
    setUploadedCoverUrl(product.imageUrl ?? '');
    setUploadedThumbnails(product.thumbnails ?? []);
    setPreviewVideoUrl(product.previewVideoUrl ?? '');
    setPreviewVideoPosterUrl(product.previewVideoPosterUrl ?? '');
    setPreviewVideoLinkInput(
      product.previewVideoUrl?.startsWith('https://') ? product.previewVideoUrl : ''
    );
    setPreviewAudioUrl(product.previewAudioUrl ?? '');
    setAudioBpm(product.audioBpm ? String(product.audioBpm) : '112');
    setAudioKey(product.audioKey ?? 'F# Minor');
    setPreviewFontUrl(product.previewFontUrl ?? '');
    setRoomPreviewEnabled(product.roomPreviewEnabled ?? true);
    const hasReg = Boolean(product.regionalPrices && Object.keys(product.regionalPrices).length > 0);
    setShowRegionalPrices(hasReg);
    setRegionalOverrides({
      ZAR: product.regionalPrices?.ZAR ? String(product.regionalPrices.ZAR) : '',
      NGN: product.regionalPrices?.NGN ? String(product.regionalPrices.NGN) : '',
      GHS: product.regionalPrices?.GHS ? String(product.regionalPrices.GHS) : '',
      KES: product.regionalPrices?.KES ? String(product.regionalPrices.KES) : '',
    });
    setOriginalDeliverableSig(`${product.deliverableFileUrl ?? ''}|${product.deliverableUrl ?? ''}`);
    setArtworkTheme(product.artworkTheme ?? 'adinkra_poster');
    setPersonalizable(product.personalizable);
    setPersonalizationPrompt(
      product.personalizationPrompt ?? 'Optional custom text or color palette preference'
    );
    setActivePresetId(null);
    setCustomHighlights((product.highlights ?? []).slice(0, 4));
    setHighlightInput('');
    setImageError(null);
    setListingError(null);
    setPublishedNotice(null);
    setActiveTab('create');

    if (onLoadPrivateDeliverable && !product.deliverableUrl && !product.deliverableFileUrl) {
      void onLoadPrivateDeliverable(product.id).then((priv) => {
        if (!priv) return;
        const privUrl = priv.deliverableUrl ?? '';
        const privFileUrl = priv.deliverableFileUrl ?? '';
        setDeliverableUrl((curr) => curr || privUrl);
        setDeliverableFileUrl((curr) => curr || privFileUrl);
        if (priv.deliverableFileName) {
          setDeliverableFileName((curr) => curr || priv.deliverableFileName || '');
        }
        if (priv.deliverableFileSize) {
          setDeliverableFileSize((curr) => curr || priv.deliverableFileSize || '');
        }
        setOriginalDeliverableSig(`${privFileUrl}|${privUrl}`);
      });
    }
  };

  const handleSwitchListingCurrency = (nextCur: CurrencyCode) => {
    if (nextCur === listingCurrency) return;
    const currentNum = Number(price);
    if (Number.isFinite(currentNum) && currentNum > 0) {
      const converted = convertCurrencyAmount(currentNum, listingCurrency, nextCur);
      setPrice(String(converted));
    }
    const currentCompare = Number(compareAtPrice);
    if (compareAtPrice.trim() && Number.isFinite(currentCompare) && currentCompare > 0) {
      setCompareAtPrice(String(convertCurrencyAmount(currentCompare, listingCurrency, nextCur)));
    }
    setListingCurrency(nextCur);
  };

  const handlePublishListing = async (e: React.FormEvent) => {
    e.preventDefault();
    setListingError(null);
    if (uploadingDeliverable || uploadingVideo || uploadingAudio || uploadingFont) {
      setListingError('Please wait for your uploaded media or deliverable file to finish before publishing.');
      return;
    }
    const rawNativePrice = Number(price);
    if (!Number.isFinite(rawNativePrice) || rawNativePrice <= 0) {
      setListingError(`Please enter a valid price in ${listingCurrency}.`);
      setWizardStep(3);
      return;
    }
    const usdEquivPrice = convertCurrencyAmount(rawNativePrice, listingCurrency, 'USD');
    if (!Number.isFinite(usdEquivPrice) || usdEquivPrice < 0.1 || usdEquivPrice > 100000) {
      setListingError(
        `Price must convert to between $0.10 and $100,000 USD (currently ~$${usdEquivPrice.toFixed(2)} USD).`
      );
      setWizardStep(3);
      return;
    }
    const numericPrice = Number(usdEquivPrice.toFixed(2));
    const rawCompare = Number(compareAtPrice);
    let originalUsdPrice: number | undefined;
    if (compareAtPrice.trim() && Number.isFinite(rawCompare) && rawCompare > rawNativePrice) {
      const convCompare = Number(
        convertCurrencyAmount(rawCompare, listingCurrency, 'USD').toFixed(2)
      );
      if (convCompare > numericPrice) {
        originalUsdPrice = convCompare;
      }
    }

    if (title.trim().length < 3 || description.trim().length < 5) {
      setListingError('Please enter a listing title (min 3 characters) and description (min 5 characters).');
      setWizardStep(2);
      return;
    }

    const trimmedUrl = deliverableUrl.trim();
    if (deliverableType === 'external_link') {
      if (!isValidHttpsLink(trimmedUrl)) {
        setListingError('Please enter a valid https:// destination link where buyers access this release.');
        setWizardStep(4);
        return;
      }
    } else if (trimmedUrl && !isValidHttpsLink(trimmedUrl)) {
      setListingError('Optional resource links must start with https://');
      setWizardStep(4);
      return;
    }

    const parsedFormats = formats
      .split(',')
      .map((f) => f.trim())
      .filter(Boolean);

    const sanitizedVariations: ProductVariationGroup[] = variations
      .slice(0, 2)
      .map((group) => ({
        name: group.name.trim().slice(0, 50),
        options: group.options
          .map((opt) => ({
            label: opt.label.trim().slice(0, 50),
            priceDelta: Math.max(0, Math.round((Number(opt.priceDelta) || 0) * 100) / 100),
          }))
          .filter((opt) => opt.label.length > 0)
          .slice(0, 8),
      }))
      .filter((group) => group.name.length > 0 && group.options.length > 0);

    const parsedSlots =
      deliverableType === 'digital_service' && availableSlotsInput.trim() !== ''
        ? Math.min(999, Math.max(1, Math.round(Number(availableSlotsInput) || 0)))
        : undefined;

    const regionalMap: Partial<Record<CurrencyCode, number>> = {};
    (['ZAR', 'NGN', 'GHS', 'KES'] as const).forEach((curCode) => {
      const val = Number(regionalOverrides[curCode]);
      if (Number.isFinite(val) && val > 0) {
        regionalMap[curCode] = Number(val.toFixed(2));
      }
    });
    if (listingCurrency !== 'USD' && !regionalMap[listingCurrency]) {
      regionalMap[listingCurrency] = Number(rawNativePrice.toFixed(2));
    }

    const commMult = Math.min(
      10,
      Math.max(1, Number(Number(commercialMultiplier).toFixed(2)) || 1.8)
    );
    const extMult = Math.min(
      15,
      Math.max(commMult, Number(Number(extendedMultiplier).toFixed(2)) || 3.0)
    );

    const parsedBpm =
      category === 'Audio & Beats' && previewAudioUrl
        ? Math.min(260, Math.max(40, Math.round(Number(audioBpm) || 112)))
        : undefined;

    const existingEditingProduct = editingProductId
      ? shopProducts.find((p) => p.id === editingProductId)
      : undefined;
    const currentDeliverableSig = `${deliverableFileUrl}|${trimmedUrl}`;
    const didBumpAsset =
      Boolean(editingProductId) &&
      currentDeliverableSig !== originalDeliverableSig &&
      (Boolean(deliverableFileUrl) || Boolean(trimmedUrl));
    const nextAssetVersion = existingEditingProduct
      ? didBumpAsset
        ? Math.min(999, (existingEditingProduct.assetVersion ?? 1) + 1)
        : existingEditingProduct.assetVersion ?? 1
      : 1;

    const mergedTags = Array.from(
      new Set([
        ...tagsList.map((t) => t.trim().toLowerCase()).filter(Boolean),
        ...(tagsList.length === 0
          ? [
              category.toLowerCase(),
              userShop.name.toLowerCase(),
              deliverableType === 'external_link'
                ? 'digital link'
                : deliverableType === 'digital_service'
                ? 'digital service'
                : 'digital download',
            ]
          : []),
      ])
    ).slice(0, 13);

    const payload = {
      shopId: userShop.id,
      title: title.trim().slice(0, 140),
      category,
      shopSection: (shopSection.trim() || userShop.sections[0] || 'Featured').slice(0, 60),
      price: numericPrice,
      originalPrice: originalUsdPrice,
      listingCurrency,
      regionalPrices: Object.keys(regionalMap).length > 0 ? regionalMap : undefined,
      imageUrl: uploadedCoverUrl || undefined,
      thumbnails: uploadedThumbnails.length > 0 ? uploadedThumbnails : undefined,
      previewVideoUrl: previewVideoUrl || undefined,
      previewVideoPosterUrl: previewVideoUrl && previewVideoPosterUrl ? previewVideoPosterUrl : undefined,
      previewAudioUrl: category === 'Audio & Beats' && previewAudioUrl ? previewAudioUrl : undefined,
      audioBpm: parsedBpm,
      audioKey:
        category === 'Audio & Beats' && previewAudioUrl && audioKey.trim()
          ? audioKey.trim().slice(0, 24)
          : undefined,
      previewFontUrl: category === 'Fonts & Branding' && previewFontUrl ? previewFontUrl : undefined,
      roomPreviewEnabled:
        category === 'Wall Art & Prints' || category === 'Patterns & Textiles'
          ? roomPreviewEnabled
          : undefined,
      artworkTheme,
      deliverableType,
      deliverableUrl: trimmedUrl ? trimmedUrl.slice(0, 500) : undefined,
      deliverableFileUrl: deliverableFileUrl || undefined,
      deliverableFileName: deliverableFileName ? deliverableFileName.slice(0, 150) : undefined,
      deliverableFileSize: deliverableFileSize ? deliverableFileSize.slice(0, 40) : undefined,
      deliverableNote: deliverableNote.trim() ? deliverableNote.trim().slice(0, 1000) : undefined,
      assetVersion: nextAssetVersion,
      assetUpdatedAt: didBumpAsset || !editingProductId ? new Date().toISOString().slice(0, 10) : existingEditingProduct?.assetUpdatedAt,
      serviceTurnaround:
        deliverableType === 'digital_service' && serviceTurnaround.trim()
          ? serviceTurnaround.trim().slice(0, 120)
          : undefined,
      variations: sanitizedVariations.length > 0 ? sanitizedVariations : undefined,
      availableSlots: parsedSlots,
      fileFormats: (parsedFormats.length > 0 ? parsedFormats : ['Digital Release']).slice(0, 10),
      fileSize: deliverableFileSize
        ? deliverableFileSize.slice(0, 40)
        : deliverableType === 'external_link'
        ? 'Cloud Link Access'
        : deliverableType === 'digital_service'
        ? 'Custom Service'
        : '48 MB',
      dimensions: (dimensions.trim() || 'High Resolution Digital').slice(0, 120),
      description: description.trim().slice(0, 3000),
      highlights:
        customHighlights.filter((h) => h.trim().length > 0).length > 0
          ? customHighlights
              .map((h) => h.trim().slice(0, 140))
              .filter(Boolean)
              .slice(0, 6)
          : [
              deliverableFileName
                ? `Real digital package included: ${deliverableFileName} (${deliverableFileSize || 'Ready'})`
                : deliverableType === 'external_link'
                ? `Verified resource link unlocked immediately after checkout`
                : deliverableType === 'digital_service'
                ? `Custom digital service fulfilled by ${userShop.name} (${serviceTurnaround.trim().slice(0, 60) || 'Fast turnaround'})`
                : `Instant digital download packaged by ${userShop.name}`,
              'Includes Personal, Commercial, and Extended licensing options',
            ],
      tags: mergedTags,
      personalizable,
      personalizationPrompt:
        personalizable && personalizationPrompt.trim()
          ? personalizationPrompt.trim().slice(0, 200)
          : undefined,
      licenseMultipliers: { Personal: 1, Commercial: commMult, Extended: extMult },
      status: 'active' as const,
    };

    const launchReelAfter = openReelAfterPublish;
    setSubmittingListing(true);
    try {
      if (editingProductId) {
        await onUpdateListing(editingProductId, payload);
        setPublishedNotice(
          didBumpAsset
            ? `Updated release v${nextAssetVersion} saved — previous buyers notified automatically!`
            : 'Your listing changes are saved and live in the marketplace!'
        );
      } else {
        await onCreateListing(payload);
        setPublishedNotice('Your digital creation is live and discoverable in the Afro Digitals marketplace!');
      }

      resetListingForm();
      setActiveTab('listings');
      if (launchReelAfter && onOpenReelCreator) {
        onOpenReelCreator();
      }
    } catch (err) {
      setOpenReelAfterPublish(false);
      setListingError(
        extractFriendlyErrorMessage(err, 'Unable to save listing. Check your fields and try again.')
      );
    } finally {
      setSubmittingListing(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsError(null);
    setSavingSettings(true);
    try {
      await onUpdateShopDetails({
        name: shopName.trim() || userShop.name,
        tagline: shopTagline.trim() || userShop.tagline,
        location: shopLocation.trim() || userShop.location,
        region: shopRegion,
        announcement: shopAnnouncement.trim() || userShop.announcement,
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      setSettingsError(extractFriendlyErrorMessage(err, 'Unable to save shop settings.'));
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveSaleCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaleError(null);
    setSavingSale(true);
    const pct = Math.min(75, Math.max(0, Math.round(Number(saleDiscountPercent) || 0)));
    try {
      await onUpdateShopDetails({
        saleDiscountPercent: pct,
        saleLabel: pct > 0 ? saleLabel.trim().slice(0, 60) : '',
        saleEndsAt: pct > 0 ? saleEndsAt.trim().slice(0, 32) : '',
      });
      setSaleSavedNotice(true);
      setTimeout(() => setSaleSavedNotice(false), 2500);
    } catch (err) {
      setSaleError(extractFriendlyErrorMessage(err, 'Unable to update sale campaign.'));
    } finally {
      setSavingSale(false);
    }
  };

  const handleClearSaleCampaign = async () => {
    setSaleError(null);
    setSavingSale(true);
    try {
      await onUpdateShopDetails({
        saleDiscountPercent: 0,
        saleLabel: '',
        saleEndsAt: '',
      });
      setSaleDiscountPercent('0');
      setSaleLabel('');
      setSaleEndsAt('');
      setSaleSavedNotice(true);
      setTimeout(() => setSaleSavedNotice(false), 2500);
    } catch (err) {
      setSaleError(extractFriendlyErrorMessage(err, 'Unable to end sale campaign.'));
    } finally {
      setSavingSale(false);
    }
  };

  const handleSaveBundleCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setBundleError(null);
    setSavingBundle(true);
    const minQty = Math.min(20, Math.max(2, Math.round(Number(bundleMinQty) || 3)));
    const pct = Math.min(60, Math.max(0, Math.round(Number(bundlePercent) || 0)));
    try {
      await onUpdateShopDetails({
        bundleDiscountMinQty: minQty,
        bundleDiscountPercent: pct,
      });
      setBundleSavedNotice(true);
      setTimeout(() => setBundleSavedNotice(false), 2500);
    } catch (err) {
      setBundleError(extractFriendlyErrorMessage(err, 'Unable to update bundle settings.'));
    } finally {
      setSavingBundle(false);
    }
  };

  const shopStats = getDisplayShopStats(userShop, reviews);
  const studioShareUrl = getShareUrl({ type: 'shop', shopId: userShop.id }, [userShop]);

  const handleDownloadShareCardPng = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Warm cream background
    ctx.fillStyle = '#FAF6F0';
    ctx.fillRect(0, 0, 1200, 630);

    // Subtle charcoal frame
    ctx.fillStyle = '#222222';
    ctx.fillRect(48, 48, 1104, 534);
    ctx.fillStyle = '#FFFDF9';
    ctx.fillRect(54, 54, 1092, 522);

    // Terracotta accent stripe
    ctx.fillStyle = '#F1641E';
    ctx.fillRect(54, 54, 18, 522);

    // Brand eyebrow
    ctx.fillStyle = '#F1641E';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('AFRO DIGITALS STUDIO', 110, 128);

    // Shop name
    ctx.fillStyle = '#222222';
    ctx.font = 'bold 62px Georgia, serif';
    ctx.fillText(userShop.name.slice(0, 28), 110, 215);

    // Tagline
    ctx.fillStyle = '#4A4A4A';
    ctx.font = '28px sans-serif';
    ctx.fillText(userShop.tagline.slice(0, 64), 110, 275);

    // Stats & offers line
    const promoPart =
      (userShop.bundleDiscountPercent ?? 0) > 0
        ? `Bundle ${userShop.bundleDiscountMinQty}+ Save ${userShop.bundleDiscountPercent}%`
        : `${shopProducts.filter((p) => p.status === 'active').length} Instant Releases`;
    ctx.fillStyle = '#1F5E45';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(
      `★ ${shopStats.rating.toFixed(1)} (${shopStats.reviewCount})  ·  ${userShop.location}  ·  ${promoPart}`,
      110,
      365
    );

    // Share URL footer
    ctx.fillStyle = '#222222';
    ctx.font = 'bold 22px monospace';
    ctx.fillText(studioShareUrl.slice(0, 74), 110, 505);

    const pngUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = `${userShop.slug || 'studio'}-promo-card.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const getDraftForOrder = (ord: Order) =>
    orderDrafts[ord.id] ?? {
      status:
        ord.fulfillmentStatus ??
        (ord.items.some((i) => i.deliverableType === 'digital_service')
          ? 'pending_brief'
          : 'instant_ready'),
      fileUrl: ord.deliveredFileUrl ?? '',
      fileName: ord.deliveredFileName ?? '',
      note: ord.deliveredNote ?? '',
      proofImageUrl: ord.proofImageUrl ?? '',
      proofNote: ord.proofNote ?? '',
    };

  const handleUploadOrderDeliverable = async (
    ord: Order,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const base = getDraftForOrder(ord);
    setOrderDrafts((prev) => ({
      ...prev,
      [ord.id]: { ...base, uploading: true, error: undefined },
    }));
    try {
      const uploaded = await uploadDigitalDeliverableFile(file);
      setOrderDrafts((prev) => ({
        ...prev,
        [ord.id]: {
          ...base,
          status: 'delivered',
          fileUrl: uploaded.url,
          fileName: uploaded.fileName,
          uploading: false,
          error: undefined,
        },
      }));
    } catch (err) {
      setOrderDrafts((prev) => ({
        ...prev,
        [ord.id]: {
          ...base,
          uploading: false,
          error: extractFriendlyErrorMessage(err, 'Unable to upload delivery file.'),
        },
      }));
    }
  };

  const handleUploadOrderProof = async (
    ord: Order,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const base = getDraftForOrder(ord);
    setOrderDrafts((prev) => ({
      ...prev,
      [ord.id]: { ...base, uploadingProof: true, error: undefined },
    }));
    try {
      const compressed = await compressWideImageFile(file, 960, 0.72);
      setOrderDrafts((prev) => ({
        ...prev,
        [ord.id]: {
          ...base,
          status: 'proof_submitted',
          proofImageUrl: compressed,
          uploadingProof: false,
          error: undefined,
        },
      }));
    } catch (err) {
      setOrderDrafts((prev) => ({
        ...prev,
        [ord.id]: {
          ...base,
          uploadingProof: false,
          error: extractFriendlyErrorMessage(err, 'Unable to process proof image.'),
        },
      }));
    }
  };

  const handleSaveOrderFulfillment = async (ord: Order) => {
    if (!onUpdateOrderFulfillment) return;
    const draft = getDraftForOrder(ord);
    setOrderDrafts((prev) => ({
      ...prev,
      [ord.id]: { ...draft, saving: true, error: undefined, saved: false },
    }));
    try {
      await onUpdateOrderFulfillment(ord.id, {
        fulfillmentStatus: draft.status,
        deliveredFileUrl: draft.fileUrl || undefined,
        deliveredFileName: draft.fileName || undefined,
        deliveredNote: draft.note.trim() ? draft.note.trim() : undefined,
        proofImageUrl: draft.proofImageUrl || undefined,
        proofNote: draft.proofNote?.trim() ? draft.proofNote.trim() : undefined,
      });
      setOrderDrafts((prev) => ({
        ...prev,
        [ord.id]: { ...draft, saving: false, saved: true },
      }));
      setTimeout(() => {
        setOrderDrafts((prev) =>
          prev[ord.id] ? { ...prev, [ord.id]: { ...prev[ord.id], saved: false } } : prev
        );
      }, 2500);
    } catch (err) {
      setOrderDrafts((prev) => ({
        ...prev,
        [ord.id]: {
          ...draft,
          saving: false,
          error: extractFriendlyErrorMessage(err, 'Could not update delivery status.'),
        },
      }));
    }
  };

  const handleShopAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAvatarError(null);
    try {
      const avatarDataUrl = await compressAvatarFile(file);
      await onUpdateShopDetails({ avatarUrl: avatarDataUrl });
    } catch (err) {
      setAvatarError(extractFriendlyErrorMessage(err, 'Unable to upload shop avatar.'));
    }
  };

  const handleAddShopSection = async (e: React.FormEvent) => {
    e.preventDefault();
    setSectionError(null);
    const cleaned = newSectionInput.trim().slice(0, 50);
    if (cleaned.length < 2) {
      setSectionError('Section name must be at least 2 characters.');
      return;
    }
    if (shopSectionsList.length >= 15) {
      setSectionError('Maximum of 15 shop sections reached.');
      return;
    }
    if (shopSectionsList.some((s) => s.toLowerCase() === cleaned.toLowerCase())) {
      setSectionError('That section name already exists.');
      return;
    }
    setSavingSection(true);
    try {
      const nextSections = [...shopSectionsList, cleaned];
      await onUpdateShopDetails({ sections: nextSections });
      setNewSectionInput('');
      setSectionNotice(`Added section "${cleaned}".`);
      setTimeout(() => setSectionNotice(null), 2500);
    } catch (err) {
      setSectionError(extractFriendlyErrorMessage(err, 'Unable to add section.'));
    } finally {
      setSavingSection(false);
    }
  };

  const handleRemoveShopSection = async (sectionToRemove: string) => {
    if (shopSectionsList.length <= 1 || savingSection) return;
    setSectionError(null);
    setSavingSection(true);
    try {
      const nextSections = shopSectionsList.filter((s) => s !== sectionToRemove);
      await onUpdateShopDetails({ sections: nextSections });
    } catch (err) {
      setSectionError(extractFriendlyErrorMessage(err, 'Unable to remove section.'));
    } finally {
      setSavingSection(false);
    }
  };

  const handleAddCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setCouponError(null);
    const sanitized = newCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (sanitized.length < 2) {
      setCouponError('Promo code must be at least 2 letters or numbers.');
      return;
    }
    const pct = Math.min(90, Math.max(1, Math.round(Number(newDiscount) || 10)));
    setCreatingCoupon(true);
    try {
      await onCreateCoupon(sanitized, pct);
      setNewCode('');
    } catch (err) {
      setCouponError(extractFriendlyErrorMessage(err, 'Unable to create promo code.'));
    } finally {
      setCreatingCoupon(false);
    }
  };

  const handleToggleListingStatusSafe = async (productId: string) => {
    setListingsActionError(null);
    setBusyProductId(productId);
    try {
      await onToggleListingStatus(productId);
    } catch (err) {
      setListingsActionError(extractFriendlyErrorMessage(err, 'Unable to update listing status.'));
    } finally {
      setBusyProductId(null);
    }
  };

  const handleTogglePinListingSafe = async (productId: string) => {
    setListingsActionError(null);
    setBusyProductId(productId);
    try {
      await onTogglePinListing(productId);
    } catch (err) {
      setListingsActionError(extractFriendlyErrorMessage(err, 'Unable to update pin state.'));
    } finally {
      setBusyProductId(null);
    }
  };

  const handleDeleteListingConfirmed = async (productId: string) => {
    setListingsActionError(null);
    setBusyProductId(productId);
    try {
      await onDeleteListing(productId);
      setConfirmDeleteId(null);
    } catch (err) {
      setListingsActionError(extractFriendlyErrorMessage(err, 'Unable to delete listing.'));
    } finally {
      setBusyProductId(null);
    }
  };

  const handleToggleCouponSafe = async (code: string) => {
    setCouponError(null);
    try {
      await onToggleCoupon(code);
    } catch (err) {
      setCouponError(extractFriendlyErrorMessage(err, 'Unable to update promo code status.'));
    }
  };

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 pt-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E1E3DF] pb-5">
        <div>
          <p className="text-xs font-semibold text-[#F1641E]">
            Afro Digitals Shop Manager · {userShop.region}
          </p>
          <h1 className="font-display text-3xl font-semibold text-[#222222] mt-1">
            {userShop.name}
          </h1>
          <p className="text-sm text-[#595959] mt-1">
            Publish digital files, links &amp; services with rich media galleries, promo coupons &amp; instant fulfillment
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onOpenReelCreator && (
            <button
              type="button"
              onClick={onOpenReelCreator}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border border-[#222222]/25 bg-white hover:border-[#222222] text-sm font-medium text-[#222222] whitespace-nowrap cursor-pointer"
            >
              <Film className="w-4 h-4 text-[#F1641E]" />
              <span>Record Reel</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate({ type: 'shop', shopId: userShop.id })}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-[#222222]/25 bg-white hover:border-[#222222] text-sm font-medium text-[#222222] whitespace-nowrap cursor-pointer"
          >
            <Eye className="w-4 h-4" />
            <span>View Public Shop</span>
          </button>
          <button
            type="button"
            onClick={() => {
              resetListingForm();
              setPublishedNotice(null);
              setActiveTab('create');
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#F1641E] hover:bg-[#D9531E] text-white text-sm font-semibold whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Listing</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl p-5">
          <p className="text-xs text-[#595959]">Total Shop Revenue</p>
          <p className="font-display text-2xl font-semibold text-[#222222] mt-1 tabular-nums">
            {formatCurrency(shopRevenueUsd, currency)}
          </p>
          <p className="text-[11px] text-[#595959] mt-1 tabular-nums">
            {userShop.totalSales.toLocaleString()} lifetime sales
          </p>
        </div>
        <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl p-5">
          <p className="text-xs text-[#595959]">Active Listings</p>
          <p className="font-display text-2xl font-semibold text-[#222222] mt-1 tabular-nums">
            {activeCount}
          </p>
          <p className="text-[11px] text-[#595959] mt-1 tabular-nums">
            {pinnedIds.length}/3 pinned · {shopSectionsList.length} sections
          </p>
        </div>
        <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl p-5">
          <p className="text-xs text-[#595959]">Studio Rating</p>
          <p className="font-display text-2xl font-semibold text-[#222222] mt-1 tabular-nums">
            {shopStats.rating.toFixed(1)} ★
          </p>
          <p className="text-[11px] text-[#595959] mt-1 tabular-nums">
            {shopStats.reviewCount} reviews · {userShop.followers} followers
          </p>
        </div>
        <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-xl p-5">
          <p className="text-xs text-[#595959]">Orders Received</p>
          <p className="font-display text-2xl font-semibold text-[#222222] mt-1 tabular-nums">
            {shopOrderCount}
          </p>
          <p className="text-[11px] text-[#595959] mt-1 truncate">
            {topSellingProduct ? `Top: ${topSellingProduct.title}` : 'Ready for first order'}
          </p>
        </div>
      </div>

      {(() => {
        const sellerOrdersCount = orders.filter(
          (ord) =>
            ord.sellerUid === userShop.ownerUid ||
            ord.items.some((i) => i.shopId === userShop.id)
        ).length;
        return (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {(
              [
                ['create', editingProductId ? 'Edit Listing' : 'Add a Listing'],
                ['listings', `Listings (${shopProducts.length})`],
                ['orders', `Orders (${sellerOrdersCount})`],
                ['settings', 'Shop Profile, Sale & Coupons'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap cursor-pointer ${
                  activeTab === key
                    ? 'bg-[#222222] text-white'
                    : 'bg-[#F4F4F4] text-[#4A4A4A] hover:bg-[#EAEAEA]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        );
      })()}

      {publishedNotice && (
        <div className="p-4 rounded-xl bg-[#1F5E45]/10 border border-[#1F5E45]/30 text-sm text-[#1F5E45] font-medium">
          {publishedNotice}
        </div>
      )}

      {activeTab === 'orders' && (() => {
        const sellerOrders = orders.filter(
          (ord) =>
            ord.sellerUid === userShop.ownerUid ||
            ord.items.some((i) => i.shopId === userShop.id)
        );
        return (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#222222]">
                  Orders &amp; Custom Service Delivery
                </h2>
                <p className="text-xs text-[#595959]">
                  Review buyer project briefs, update fulfillment progress, and upload finished custom deliverables directly to the buyer receipt.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate({ type: 'messages' })}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#D4D4D4] hover:border-[#222222] bg-white text-xs font-semibold text-[#222222] cursor-pointer self-start"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Open Buyer Messages</span>
              </button>
            </div>

            {sellerOrders.length === 0 ? (
              <div className="bg-white border border-[#E5E5E5] rounded-2xl p-10 text-center space-y-2">
                <PackageCheck className="w-8 h-8 text-[#595959] mx-auto" />
                <p className="font-display text-xl font-semibold text-[#222222]">
                  No orders received yet
                </p>
                <p className="text-sm text-[#595959] max-w-md mx-auto">
                  When collectors purchase your downloads, links, or commission services, their order details and personalization briefs appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {sellerOrders.map((ord) => {
                  const draft = getDraftForOrder(ord);
                  const shopItems = ord.items.filter((i) => i.shopId === userShop.id);
                  return (
                    <div
                      key={ord.id}
                      className="bg-white border border-[#E5E5E5] rounded-2xl p-6 space-y-5"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EFEFEF] pb-4">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <span className="font-display text-lg font-semibold text-[#222222]">
                              Order {ord.orderNumber}
                            </span>
                            <span className="text-xs font-medium text-[#1F5E45]">
                              {draft.status === 'delivered'
                                ? 'Custom deliverables uploaded'
                                : draft.status === 'proof_submitted'
                                ? 'Watermarked proof awaiting buyer sign-off'
                                : draft.status === 'in_progress'
                                ? 'In progress'
                                : draft.status === 'pending_brief'
                                ? 'Awaiting kickoff / brief review'
                                : 'Instant delivery unlocked'}
                            </span>
                          </div>
                          <p className="text-xs text-[#595959]">
                            {ord.createdAt} · Buyer: {ord.buyerEmail} · {ord.paymentProvider}
                          </p>
                        </div>
                        <p className="font-display text-xl font-semibold text-[#222222] tabular-nums">
                          {formatCurrency(ord.total, currency)}
                        </p>
                      </div>

                      {ord.revisionRequestNote && (
                        <div className="p-3.5 rounded-xl bg-[#FFF6EC] border border-[#F3D7B6] text-xs text-[#222222]">
                          <span className="font-semibold text-[#B45309]">Buyer Revision Request: </span>
                          {ord.revisionRequestNote}
                        </div>
                      )}

                      <div className="space-y-3">
                        {(shopItems.length > 0 ? shopItems : ord.items).map((item, idx) => (
                          <div
                            key={`${ord.id}-${idx}`}
                            className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#EAEAEA] space-y-1.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-sm font-semibold text-[#222222]">
                                {item.title}{' '}
                                <span className="text-xs font-normal text-[#595959]">
                                  ({item.license} × {item.quantity})
                                </span>
                              </p>
                              <span className="text-xs font-semibold text-[#222222] tabular-nums">
                                {formatCurrency(item.pricePaid * item.quantity, currency)}
                              </span>
                            </div>
                            {item.selectedVariations &&
                              Object.keys(item.selectedVariations).length > 0 && (
                                <p className="text-xs text-[#595959]">
                                  Options:{' '}
                                  {Object.entries(item.selectedVariations)
                                    .map(([k, v]) => `${k}: ${v}`)
                                    .join(' · ')}
                                </p>
                              )}
                            {item.personalization && (
                              <div className="p-2.5 rounded-lg bg-[#FAF3E8] border border-[#EFE4D4] text-xs text-[#222222]">
                                <span className="font-semibold">Buyer Project Brief / Note:</span>{' '}
                                {item.personalization}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>

                      {/* Fulfillment & Custom Delivery Controls */}
                      <div className="pt-2 border-t border-[#EFEFEF] space-y-4">
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                          <div className="lg:col-span-4 space-y-1.5">
                            <label className="text-xs font-semibold text-[#222222] block">
                              Fulfillment Status
                            </label>
                            <select
                              value={draft.status}
                              onChange={(e) =>
                                setOrderDrafts((prev) => ({
                                  ...prev,
                                  [ord.id]: {
                                    ...draft,
                                    status: e.target.value as OrderFulfillmentStatus,
                                  },
                                }))
                              }
                              className="w-full px-3 py-2 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] text-xs font-medium text-[#222222]"
                            >
                              <option value="instant_ready">Instant Delivery Unlocked</option>
                              <option value="pending_brief">Pending Buyer Brief / Queue</option>
                              <option value="in_progress">Studio Work In Progress</option>
                              <option value="proof_submitted">Watermarked Proof Sent for Buyer Approval</option>
                              <option value="delivered">Final Deliverable Released</option>
                            </select>
                          </div>

                          <div className="lg:col-span-4 space-y-1.5">
                            <label className="text-xs font-semibold text-[#222222] block">
                              Upload Final Delivery File (up to 50 MB)
                            </label>
                            <div className="flex items-center gap-2">
                              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#222222] bg-white hover:bg-[#F4F4F4] text-xs font-semibold text-[#222222] cursor-pointer whitespace-nowrap">
                                <Upload className="w-3.5 h-3.5 text-[#F1641E]" />
                                <span>{draft.uploading ? 'Uploading...' : 'Attach Final File'}</span>
                                <input
                                  type="file"
                                  disabled={draft.uploading}
                                  onChange={(e) => handleUploadOrderDeliverable(ord, e)}
                                  className="hidden"
                                />
                              </label>
                              {draft.fileName && (
                                <div className="flex items-center gap-1 min-w-0">
                                  <span className="text-xs text-[#1F5E45] font-medium truncate">
                                    {draft.fileName}
                                  </span>
                                  <button
                                    type="button"
                                    aria-label="Remove delivery file"
                                    onClick={() =>
                                      setOrderDrafts((prev) => ({
                                        ...prev,
                                        [ord.id]: { ...draft, fileUrl: '', fileName: '' },
                                      }))
                                    }
                                    className="p-1 text-[#595959] hover:text-red-600 cursor-pointer"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="lg:col-span-4 space-y-1.5">
                            <label className="text-xs font-semibold text-[#222222] block">
                              Delivery Note for Buyer
                            </label>
                            <textarea
                              rows={2}
                              maxLength={1000}
                              value={draft.note}
                              onChange={(e) =>
                                setOrderDrafts((prev) => ({
                                  ...prev,
                                  [ord.id]: { ...draft, note: e.target.value },
                                }))
                              }
                              placeholder="Share revision notes, download tips, or final access instructions..."
                              className="w-full px-3 py-2 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] text-xs"
                            />
                          </div>
                        </div>

                        {(draft.status === 'proof_submitted' ||
                          Boolean(draft.proofImageUrl) ||
                          ord.items.some((i) => i.deliverableType === 'digital_service')) && (
                          <div className="p-4 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                            <div className="md:col-span-5 flex items-center gap-3">
                              {draft.proofImageUrl ? (
                                <img
                                  src={draft.proofImageUrl}
                                  alt="Watermarked proof preview"
                                  className="w-20 h-16 rounded-lg object-cover border border-[#D4D4D4] shrink-0"
                                />
                              ) : null}
                              <div className="space-y-1">
                                <p className="text-xs font-semibold text-[#222222]">
                                  Commission Proof Approval
                                </p>
                                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#222222] bg-white hover:bg-[#F4F4F4] text-xs font-semibold text-[#222222] cursor-pointer whitespace-nowrap">
                                  <ImagePlus className="w-3.5 h-3.5 text-[#F1641E]" />
                                  <span>
                                    {draft.uploadingProof ? 'Uploading...' : 'Attach Watermarked Proof'}
                                  </span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    disabled={draft.uploadingProof}
                                    onChange={(e) => handleUploadOrderProof(ord, e)}
                                    className="hidden"
                                  />
                                </label>
                              </div>
                            </div>
                            <div className="md:col-span-7 space-y-1">
                              <label className="text-xs font-semibold text-[#222222] block">
                                Proof Message to Buyer
                              </label>
                              <input
                                type="text"
                                maxLength={600}
                                value={draft.proofNote ?? ''}
                                onChange={(e) =>
                                  setOrderDrafts((prev) => ({
                                    ...prev,
                                    [ord.id]: { ...draft, proofNote: e.target.value },
                                  }))
                                }
                                placeholder="e.g. Here is v1 preview — let me know if colors look right before final release"
                                className="w-full px-3 py-2 rounded-xl border border-[#D4D4D4] bg-white text-xs"
                              />
                            </div>
                          </div>
                        )}
                      </div>

                      {draft.error && (
                        <p className="text-xs text-red-600">{draft.error}</p>
                      )}

                      <div className="flex items-center justify-between gap-3 pt-1">
                        {draft.saved ? (
                          <span className="text-xs font-semibold text-[#1F5E45] inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Delivery update saved to buyer order!
                          </span>
                        ) : (
                          <span className="text-[11px] text-[#595959]">
                            Buyer sees file attachments and notes immediately on their Purchases page.
                          </span>
                        )}
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const matchingThread = threads.find(
                                (t) =>
                                  t.buyerUid === ord.buyerUid &&
                                  (t.shopId === userShop.id || t.sellerUid === userShop.ownerUid)
                              );
                              onNavigate({
                                type: 'messages',
                                threadId: matchingThread?.id,
                                shopId: userShop.id,
                                buyerUid: ord.buyerUid,
                                productId: shopItems[0]?.productId ?? ord.items[0]?.productId,
                              });
                            }}
                            className="px-3.5 py-2 rounded-full border border-[#D4D4D4] hover:border-[#222222] text-xs font-semibold text-[#222222] cursor-pointer"
                          >
                            Message Buyer
                          </button>
                          <button
                            type="button"
                            disabled={draft.saving || draft.uploading}
                            onClick={() => handleSaveOrderFulfillment(ord)}
                            className="px-4 py-2 rounded-full bg-[#222222] hover:bg-[#3A3A3A] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            {draft.saving ? 'Saving...' : 'Save Delivery Update'}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {activeTab === 'listings' && (() => {
        const totalViews = shopProducts.reduce((s, p) => s + (p.viewsCount ?? 0), 0);
        const totalBagAdds = shopProducts.reduce((s, p) => s + (p.bagAddsCount ?? 0), 0);
        const totalSales = shopProducts.reduce((s, p) => s + p.salesCount, 0);
        const conversionRate =
          totalViews > 0 ? `${((totalSales / totalViews) * 100).toFixed(1)}%` : '—';
        return (
          <div className="space-y-5">
            {shopProducts.length > 0 && (
              <div className="bg-white border border-[#E5E5E5] rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#222222]">
                    <BarChart3 className="w-4 h-4 text-[#F1641E]" />
                    <span>Studio Funnel &amp; Listing Conversion</span>
                  </div>
                  <span className="text-[11px] text-[#595959]">Live buyer activity</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                  <div className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#EFEFEF]">
                    <p className="text-[11px] text-[#595959]">Listing Views</p>
                    <p className="font-display text-xl font-semibold text-[#222222] tabular-nums mt-0.5">
                      {totalViews.toLocaleString()}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#EFEFEF]">
                    <p className="text-[11px] text-[#595959]">Added to Bag</p>
                    <p className="font-display text-xl font-semibold text-[#222222] tabular-nums mt-0.5">
                      {totalBagAdds.toLocaleString()}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#EFEFEF]">
                    <p className="text-[11px] text-[#595959]">Completed Sales</p>
                    <p className="font-display text-xl font-semibold text-[#222222] tabular-nums mt-0.5">
                      {totalSales.toLocaleString()}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#EFEFEF]">
                    <p className="text-[11px] text-[#595959]">View-to-Sale Rate</p>
                    <p className="font-display text-xl font-semibold text-[#1F5E45] tabular-nums mt-0.5">
                      {conversionRate}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {listingsActionError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between gap-2">
                <span>{listingsActionError}</span>
                <button
                  type="button"
                  onClick={() => setListingsActionError(null)}
                  className="text-red-700 hover:text-red-900 font-semibold cursor-pointer shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}

            <div className="bg-white border border-[#E5E5E5] rounded-2xl overflow-hidden">
              {shopProducts.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <p className="font-display text-xl font-semibold text-[#222222]">
                    No listings in your shop yet
                  </p>
                  <p className="text-sm text-[#595959]">
                    Publish your first digital product, resource link, or creative service to appear in Marketplace search and categories.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('create')}
                    className="px-5 py-2.5 rounded-full bg-[#F1641E] text-white text-sm font-semibold cursor-pointer"
                  >
                    Create First Listing
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[#FAFAFA] border-b border-[#E5E5E5] text-xs text-[#595959]">
                      <tr>
                        <th className="py-3.5 px-5 font-semibold">Listing</th>
                        <th className="py-3.5 px-4 font-semibold">Type &amp; Category</th>
                        <th className="py-3.5 px-4 font-semibold">Price ({currency})</th>
                        <th className="py-3.5 px-4 font-semibold">Status</th>
                        <th className="py-3.5 px-5 font-semibold text-right">Actions</th>
                      </tr>
                    </thead>
                <tbody className="divide-y divide-[#EFEFEF]">
                  {shopProducts.map((p) => {
                    const isPinned = pinnedIds.includes(p.id);
                    return (
                      <tr key={p.id} className="hover:bg-[#FAFAFA]">
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-3">
                            <div className="w-14 h-11 rounded-lg overflow-hidden bg-[#F7F5F2] border border-[#E5E5E5] shrink-0">
                              <ArtworkPreview
                                imageUrl={p.imageUrl}
                                artworkTheme={p.artworkTheme}
                                title={p.title}
                              />
                            </div>
                            <div>
                              <button
                                type="button"
                                onClick={() => onNavigate({ type: 'product', productId: p.id })}
                                className="font-medium text-[#222222] hover:text-[#F1641E] text-left cursor-pointer block"
                              >
                                {p.title}
                              </button>
                              <div className="flex items-center gap-2 text-[11px] text-[#595959] mt-0.5 flex-wrap">
                                <span>
                                  {1 + (p.thumbnails?.length ?? 0)} gallery frame
                                  {(p.thumbnails?.length ?? 0) > 0 ? 's' : ''}
                                </span>
                                {p.previewVideoUrl && (
                                  <span className="inline-flex items-center gap-1 text-[#222222] font-medium">
                                    <Film className="w-3 h-3 text-[#F1641E]" />
                                    Video
                                  </span>
                                )}
                                {isPinned && (
                                  <span className="inline-flex items-center gap-1 text-[#F1641E] font-semibold">
                                    <Pin className="w-3 h-3" />
                                    Pinned
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-[#595959] whitespace-nowrap">
                          <span className="block text-xs font-medium text-[#222222]">
                            {p.category}
                          </span>
                          <span className="text-[11px]">
                            {p.shopSection} ·{' '}
                            {p.deliverableType === 'external_link'
                              ? 'Digital Link'
                              : p.deliverableType === 'digital_service'
                              ? 'Digital Service'
                              : 'File Download'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-semibold tabular-nums text-[#222222]">
                          {formatCurrency(p.price, currency)}
                        </td>
                        <td className="py-3.5 px-4">
                          <button
                            type="button"
                            disabled={busyProductId === p.id}
                            onClick={() => void handleToggleListingStatusSafe(p.id)}
                            className={`text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                              p.status === 'active' ? 'text-[#1F5E45]' : 'text-[#767676]'
                            }`}
                          >
                            {p.status === 'active' ? 'Active' : 'Paused'}
                          </button>
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={busyProductId === p.id}
                              onClick={() => void handleTogglePinListingSafe(p.id)}
                              aria-label={isPinned ? `Unpin ${p.title}` : `Pin ${p.title}`}
                              title={isPinned ? 'Unpin from top of shop' : 'Pin to top of shop (max 3)'}
                              className={`p-2 cursor-pointer disabled:opacity-50 ${
                                isPinned
                                  ? 'text-[#F1641E] hover:text-[#222222]'
                                  : 'text-[#595959] hover:text-[#F1641E]'
                              }`}
                            >
                              {isPinned ? (
                                <PinOff className="w-4 h-4" />
                              ) : (
                                <Pin className="w-4 h-4" />
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={busyProductId === p.id}
                              onClick={() => handleStartEditListing(p)}
                              aria-label={`Edit ${p.title}`}
                              className="p-2 text-[#595959] hover:text-[#222222] cursor-pointer disabled:opacity-50"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            {confirmDeleteId === p.id ? (
                              <div className="inline-flex items-center gap-1 pl-1">
                                <button
                                  type="button"
                                  disabled={busyProductId === p.id}
                                  onClick={() => void handleDeleteListingConfirmed(p.id)}
                                  className="px-2.5 py-1 rounded-full bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                                >
                                  {busyProductId === p.id ? '...' : 'Confirm'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 rounded-full bg-[#F4F4F4] text-[#595959] text-[11px] font-semibold cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={busyProductId === p.id}
                                onClick={() => setConfirmDeleteId(p.id)}
                                aria-label={`Delete ${p.title}`}
                                className="p-2 text-[#595959] hover:text-[#F1641E] cursor-pointer disabled:opacity-50"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
            </div>
          </div>
        );
      })()}

      {activeTab === 'create' && (() => {
        const safeNativePrice = Math.max(0, Number(price) || 0);
        const safeCompareNative = Number(compareAtPrice) || 0;
        const usdEquiv = convertCurrencyAmount(safeNativePrice, listingCurrency, 'USD');
        const zarEquiv = convertCurrencyAmount(safeNativePrice, listingCurrency, 'ZAR');
        const buyerEquiv = convertCurrencyAmount(safeNativePrice, listingCurrency, currency);
        const feeNative = Number((safeNativePrice * 0.01).toFixed(2));
        const netNative = Number((safeNativePrice * 0.99).toFixed(2));
        const commMult = Math.min(10, Math.max(1, Number(commercialMultiplier) || 1.8));
        const extMult = Math.min(15, Math.max(commMult, Number(extendedMultiplier) || 3.0));
        const hasValidPrice = safeNativePrice > 0 && usdEquiv >= 0.1;
        const hasValidDetails = title.trim().length >= 3 && description.trim().length >= 5;
        const hasValidDelivery =
          deliverableType === 'digital_service'
            ? serviceTurnaround.trim().length >= 2
            : deliverableType === 'external_link'
            ? isValidHttpsLink(deliverableUrl)
            : Boolean(deliverableFileUrl || isValidHttpsLink(deliverableUrl) || deliverableNote.trim());

        const readinessChecks = [
          Boolean(uploadedCoverUrl || previewVideoUrl),
          hasValidDetails,
          hasValidPrice,
          hasValidDelivery,
        ];
        const readinessPct = Math.round(
          (readinessChecks.filter(Boolean).length / readinessChecks.length) * 100
        );
        const discountPct =
          safeCompareNative > safeNativePrice && safeCompareNative > 0
            ? Math.round(((safeCompareNative - safeNativePrice) / safeCompareNative) * 100)
            : 0;

        const STUDIO_STEPS: { step: 1 | 2 | 3 | 4; label: string; short: string }[] = [
          { step: 1, label: 'Offer & Media', short: 'Media' },
          { step: 2, label: 'Details & Specs', short: 'Details' },
          { step: 3, label: 'Currency & Pricing', short: 'Pricing' },
          { step: 4, label: 'Delivery & Publish', short: 'Publish' },
        ];

        return (
          <form
            onSubmit={handlePublishListing}
            onKeyDown={(ev) => {
              if (
                ev.key === 'Enter' &&
                wizardStep < 4 &&
                ev.target instanceof HTMLElement &&
                ev.target.tagName === 'INPUT'
              ) {
                ev.preventDefault();
              }
            }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start"
          >
            <div className="lg:col-span-7 bg-white border border-[#E6E3DC] rounded-3xl p-5 sm:p-7 space-y-6 shadow-xs">
              {/* Header + Readiness Bar + Stepper */}
              <div className="space-y-4 border-b border-[#EFEFEF] pb-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#F1641E]">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Afro Digitals Studio</span>
                    </div>
                    <h2 className="font-display text-2xl sm:text-[26px] font-semibold text-[#161823] leading-tight">
                      {editingProductId ? 'Edit Digital Listing' : 'Publish a Digital Creation'}
                    </h2>
                    <p className="text-xs text-[#595959]">
                      Upload visuals, set local pricing with a 1% studio fee, and deliver directly to buyers.
                    </p>
                  </div>
                  <div className="text-right shrink-0 space-y-1">
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#1F5E45] tabular-nums">
                      {readinessPct}% ready
                    </span>
                    {editingProductId && (
                      <button
                        type="button"
                        onClick={resetListingForm}
                        className="block ml-auto text-xs font-semibold text-[#595959] hover:text-[#222222] cursor-pointer whitespace-nowrap"
                      >
                        Cancel Edit
                      </button>
                    )}
                  </div>
                </div>

                {/* Smooth Listing Readiness Progress Bar */}
                <div className="h-1.5 w-full rounded-full bg-[#F2F0EC] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#F1641E] to-[#1F5E45] transition-all duration-300"
                    style={{ width: `${readinessPct}%` }}
                  />
                </div>

                {/* Clickable 4-Step Guided Bar */}
                <div className="grid grid-cols-4 gap-1.5" role="tablist" aria-label="Listing creation steps">
                  {STUDIO_STEPS.map((s) => {
                    const active = wizardStep === s.step;
                    const done =
                      (s.step === 1 && (Boolean(uploadedCoverUrl) || Boolean(previewVideoUrl) || wizardStep > 1)) ||
                      (s.step === 2 && hasValidDetails) ||
                      (s.step === 3 && hasValidPrice) ||
                      (s.step === 4 && hasValidDelivery);
                    return (
                      <button
                        key={s.step}
                        type="button"
                        onClick={() => {
                          setListingError(null);
                          setWizardStep(s.step);
                        }}
                        className={`px-2.5 py-2.5 rounded-2xl border text-left transition-all cursor-pointer ${
                          active
                            ? 'bg-[#161823] border-[#161823] text-white shadow-sm'
                            : done
                            ? 'bg-[#FAF8F5] border-[#E2DFD7] text-[#222222] hover:border-[#161823]/40'
                            : 'bg-white border-[#EFEFEF] text-[#595959] hover:border-[#D4D4D4]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider opacity-75">
                            Step {s.step}
                          </span>
                          {done && !active && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#1F5E45] shrink-0" />
                          )}
                        </div>
                        <p className="text-xs font-semibold truncate mt-0.5">
                          <span className="hidden sm:inline">{s.label}</span>
                          <span className="sm:hidden">{s.short}</span>
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* STEP 1: Quick-Start Craft Presets + Offer Format + Drag-and-Drop Media Gallery */}
              {wizardStep === 1 && (
                <div className="space-y-6">
                  {/* Cute 1-Tap Quick-Start Craft Presets */}
                  <div className="p-3.5 rounded-2xl bg-gradient-to-br from-[#FFF9F4] to-[#FAF7F0] border border-[#F2E5D5] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#161823]">
                        <Wand2 className="w-3.5 h-3.5 text-[#F1641E]" />
                        <span>Quick-Start Craft Presets</span>
                      </span>
                      <span className="text-[11px] text-[#767676]">
                        1-tap setup for format, specs &amp; tags
                      </span>
                    </div>
                    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                      {STUDIO_QUICK_PRESETS.map((preset) => {
                        const selected = activePresetId === preset.id;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              setActivePresetId(preset.id);
                              setCategory(preset.category);
                              setDeliverableType(preset.deliverableType);
                              setArtworkTheme(preset.theme);
                              setFormats(preset.formats);
                              setDimensions(preset.dimensions);
                              setTagsList((prev) =>
                                Array.from(new Set([...prev, ...preset.tags])).slice(0, 13)
                              );
                            }}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                              selected
                                ? 'bg-[#161823] border-[#161823] text-white shadow-xs'
                                : 'bg-white border-[#E5DEC9] text-[#222222] hover:border-[#F1641E]'
                            }`}
                          >
                            <span
                              className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                                selected
                                  ? 'bg-[#F1641E] text-white'
                                  : 'bg-[#FFF0E6] text-[#F1641E]'
                              }`}
                            >
                              {preset.badge}
                            </span>
                            <span>{preset.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <label className="text-xs font-semibold text-[#222222] block">
                      What type of creation are you selling?
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {DELIVERABLE_OPTIONS.map((opt) => {
                        const Icon = opt.icon;
                        const active = deliverableType === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => handleDeliverableTypeChange(opt.value)}
                            className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer space-y-1.5 relative ${
                              active
                                ? 'border-[#F1641E] bg-[#FFF8F3] ring-1 ring-[#F1641E]/30 shadow-xs'
                                : 'border-[#EAE7E0] bg-[#FAF9F7] hover:border-[#222222]/35'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <span
                                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                                  active
                                    ? 'bg-[#F1641E] text-white'
                                    : 'bg-white border border-[#E5E5E5] text-[#595959]'
                                }`}
                              >
                                <Icon className="w-4 h-4" />
                              </span>
                              {active && (
                                <CheckCircle2 className="w-4 h-4 text-[#F1641E] shrink-0" />
                              )}
                            </div>
                            <p className="text-xs font-bold text-[#222222]">{opt.label}</p>
                            <p className="text-[11px] text-[#595959] leading-snug">{opt.desc}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Drag & Drop Cover Photo + Product Thumbnails Gallery Manager */}
                  <div className="space-y-3 pt-3 border-t border-[#EFEFEF]">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <label className="text-xs font-semibold text-[#222222] block">
                          Cover Photo &amp; Gallery Frames
                        </label>
                        <p className="text-[11px] text-[#767676]">
                          Drag &amp; drop or browse — 1 cover + up to 4 gallery thumbnails
                        </p>
                      </div>
                      <span className="text-[11px] font-semibold text-[#595959] tabular-nums shrink-0">
                        {uploadedThumbnails.length}/4 frames
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-start">
                      <div className="sm:col-span-2 space-y-1.5">
                        <div
                          onDragOver={(ev) => {
                            ev.preventDefault();
                            setCoverDragActive(true);
                          }}
                          onDragLeave={() => setCoverDragActive(false)}
                          onDrop={(ev) => {
                            ev.preventDefault();
                            setCoverDragActive(false);
                            const file = ev.dataTransfer.files?.[0];
                            if (file) void processCoverFile(file);
                          }}
                          className={`relative aspect-[4/3] rounded-2xl overflow-hidden border-2 transition-all group ${
                            coverDragActive
                              ? 'border-[#F1641E] bg-[#FFF4ED] scale-[1.01]'
                              : uploadedCoverUrl
                              ? 'border-[#D4D4D4] bg-[#FAFAFA]'
                              : 'border-dashed border-[#D4CFC7] bg-[#FAF9F7] hover:border-[#F1641E]/60'
                          }`}
                        >
                          {uploadedCoverUrl ? (
                            <>
                              <img
                                src={uploadedCoverUrl}
                                alt="Product cover preview"
                                className="w-full h-full object-cover"
                              />
                              <button
                                type="button"
                                onClick={() => setUploadedCoverUrl('')}
                                aria-label="Remove cover photo"
                                className="absolute top-2 right-2 p-1.5 rounded-full bg-black/65 text-white hover:bg-[#F1641E] cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <label className="w-full h-full flex flex-col items-center justify-center gap-1.5 p-3 text-center cursor-pointer">
                              <span className="w-10 h-10 rounded-full bg-[#FDEBD2] text-[#F1641E] flex items-center justify-center">
                                <ImagePlus className="w-5 h-5" />
                              </span>
                              <span className="text-xs font-semibold text-[#222222]">
                                {coverDragActive ? 'Drop cover image here' : 'Drop or Upload Cover'}
                              </span>
                              <span className="text-[10px] text-[#767676]">
                                4:3 PNG, JPG or WebP
                              </span>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={handleCoverUpload}
                                className="hidden"
                              />
                            </label>
                          )}
                        </div>
                        {uploadedCoverUrl && (
                          <label className="block text-center text-[11px] font-semibold text-[#F1641E] hover:underline cursor-pointer">
                            Replace cover photo
                            <input
                              type="file"
                              accept="image/*"
                              onChange={handleCoverUpload}
                              className="hidden"
                            />
                          </label>
                        )}
                      </div>

                      <div className="sm:col-span-3 grid grid-cols-2 gap-2.5">
                        {uploadedThumbnails.map((thumbUrl, idx) => (
                          <div
                            key={idx}
                            className="relative aspect-[4/3] rounded-2xl overflow-hidden border border-[#E2DFD9] bg-[#FAFAFA]"
                          >
                            <img
                              src={thumbUrl}
                              alt={`Product thumbnail ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                            <div className="absolute inset-x-1.5 bottom-1.5 flex items-center justify-between gap-1">
                              <button
                                type="button"
                                onClick={() => handleSwapCoverWithThumbnail(idx)}
                                title="Make Cover Photo"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/75 hover:bg-[#F1641E] text-white text-[10px] font-medium cursor-pointer"
                              >
                                <Star className="w-2.5 h-2.5" />
                                <span>Cover</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setUploadedThumbnails((prev) => prev.filter((_, i) => i !== idx))
                                }
                                aria-label={`Remove thumbnail ${idx + 1}`}
                                className="p-1 rounded-full bg-black/75 hover:bg-red-600 text-white cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))}

                        {uploadedThumbnails.length < 4 && (
                          <label className="aspect-[4/3] rounded-2xl border border-dashed border-[#D4CFC7] bg-[#FAF9F7] hover:bg-[#F3F1EC] hover:border-[#222222]/40 flex flex-col items-center justify-center gap-1 p-2 text-center cursor-pointer transition-colors">
                            <Plus className="w-5 h-5 text-[#595959]" />
                            <span className="text-[11px] font-semibold text-[#222222]">
                              Add Frame{uploadedThumbnails.length < 3 ? 's' : ''}
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              multiple
                              onChange={handleThumbnailsUpload}
                              className="hidden"
                            />
                          </label>
                        )}
                      </div>
                    </div>

                    {imageError && <p className="text-xs text-red-600">{imageError}</p>}

                    {/* Optional Listing Preview Video */}
                    <div className="p-3.5 rounded-2xl border border-[#EAE7E0] bg-[#FAF9F7] space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#222222]">
                          <Film className="w-4 h-4 text-[#F1641E]" />
                          <span>Optional Preview Video (plays in gallery &amp; Afro Reels)</span>
                        </div>
                        {previewVideoUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setPreviewVideoUrl('');
                              setPreviewVideoPosterUrl('');
                              setPreviewVideoLinkInput('');
                            }}
                            className="text-[11px] font-semibold text-red-600 hover:underline cursor-pointer"
                          >
                            Remove Video
                          </button>
                        )}
                      </div>

                      {previewVideoUrl ? (
                        <div className="relative h-36 rounded-xl overflow-hidden bg-black border border-[#D4D4D4]">
                          <video
                            src={previewVideoUrl}
                            poster={previewVideoPosterUrl || undefined}
                            autoPlay
                            loop
                            muted
                            playsInline
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : (
                        <div className="flex flex-col sm:flex-row gap-2">
                          <label className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#222222] bg-white hover:bg-[#F4F4F4] text-xs font-semibold text-[#222222] cursor-pointer shrink-0">
                            <Film className="w-3.5 h-3.5 text-[#F1641E]" />
                            <span>{uploadingVideo ? 'Uploading Video...' : 'Upload MP4 / WebM'}</span>
                            <input
                              type="file"
                              accept="video/mp4,video/webm,video/quicktime,video/x-m4v,video/x-matroska,video/3gpp,video/*"
                              disabled={uploadingVideo}
                              onChange={handleProductVideoUpload}
                              className="hidden"
                            />
                          </label>
                          <div className="flex-1 flex gap-1.5">
                            <input
                              type="url"
                              value={previewVideoLinkInput}
                              onChange={(e) => setPreviewVideoLinkInput(e.target.value)}
                              placeholder="Or paste https://... preview video URL"
                              className="flex-1 px-3 py-2 rounded-xl border border-[#D4D4D4] bg-white text-xs font-mono"
                            />
                            <button
                              type="button"
                              onClick={handleApplyPreviewVideoLink}
                              className="px-3 py-2 rounded-xl border border-[#D4D4D4] bg-white hover:border-[#222222] text-xs font-semibold text-[#222222] cursor-pointer"
                            >
                              Apply
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-[#222222] block">
                        Curated Fallback Theme (used if no cover photo uploaded)
                      </label>
                      <select
                        value={artworkTheme}
                        onChange={(e) => setArtworkTheme(e.target.value as ArtworkTheme)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAF9F7] text-sm"
                      >
                        {ARTWORK_THEMES.map((t) => (
                          <option key={t.value} value={t.value}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 2: Title, Category, Specs & Smart Tags */}
              {wizardStep === 2 && (
                <div className="space-y-5">
                  {/* Cute Smart Craft Assistant Toolbar */}
                  <div className="p-3 rounded-2xl bg-[#FAF8F5] border border-[#EAE4DA] flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#1F5E45]">
                      <Sparkles className="w-3.5 h-3.5 text-[#F1641E]" />
                      <span>Smart Studio Helpers</span>
                    </span>
                    <div className="flex items-center flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (!title.trim()) return;
                          const polished = title
                            .trim()
                            .replace(/\s+/g, ' ')
                            .split(' ')
                            .map((w) =>
                              w.length <= 2
                                ? w.toLowerCase()
                                : w.charAt(0).toUpperCase() + w.slice(1)
                            )
                            .join(' ');
                          setTitle(polished.charAt(0).toUpperCase() + polished.slice(1));
                        }}
                        className="px-2.5 py-1 rounded-full bg-white border border-[#DED8CE] hover:border-[#F1641E] text-[11px] font-semibold text-[#222222] cursor-pointer"
                      >
                        Polish Title
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const heading = title.trim() || `This ${category} release`;
                          const deliveryLine =
                            deliverableType === 'external_link'
                              ? 'Instant access link unlocked on your Afro Digitals receipt right after checkout.'
                              : deliverableType === 'digital_service'
                              ? `Custom service delivered in ${serviceTurnaround || '2–3 business days'} with direct studio messaging.`
                              : `Instant download in ${formats || 'high-resolution formats'} (${dimensions || 'Print & Screen Ready'}).`;
                          const template = `${heading} crafted by ${userShop.name}.\n\nWhat's Included:\n• ${formats || 'Studio-ready digital files'}\n• ${dimensions || 'Crisp print & web resolution'}\n• Personal, Commercial & Extended license tiers\n\nDelivery:\n${deliveryLine}`;
                          setDescription((prev) =>
                            prev.trim().length > 12 ? `${prev.trim()}\n\n${template}` : template
                          );
                        }}
                        className="px-2.5 py-1 rounded-full bg-white border border-[#DED8CE] hover:border-[#F1641E] text-[11px] font-semibold text-[#222222] cursor-pointer"
                      >
                        + Checklist Template
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const words = `${title} ${category} ${formats}`
                            .toLowerCase()
                            .split(/[^a-z0-9]+/)
                            .filter((w) => w.length >= 3 && !['and', 'the', 'for', 'with'].includes(w));
                          const catDefaults = CATEGORY_SUGGESTED_TAGS[category] ?? [];
                          setTagsList((prev) =>
                            Array.from(new Set([...prev, ...words, ...catDefaults])).slice(0, 13)
                          );
                        }}
                        className="px-2.5 py-1 rounded-full bg-[#161823] hover:bg-black text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Auto-Fill Tags
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-[#222222]">
                        Listing Title *
                      </label>
                      <span className="text-[11px] text-[#767676] tabular-nums">
                        {title.trim().length}/90
                      </span>
                    </div>
                    <input
                      type="text"
                      required
                      maxLength={90}
                      minLength={3}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Sunlit Protea Print Set, Interactive Brand Kit Link, or Custom Logo Design"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] focus:bg-white text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#222222] block">Category *</label>
                      <select
                        value={category}
                        onChange={(e) =>
                          handleCategorySelect(e.target.value as Exclude<CategoryName, 'All'>)
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] text-sm"
                      >
                        {CATEGORIES.filter((c) => c !== 'All').map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#222222] block">Shop Section</label>
                      <select
                        value={shopSection}
                        onChange={(e) => setShopSection(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] text-sm"
                      >
                        {availableSections.map((sec) => (
                          <option key={sec} value={sec}>
                            {sec}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Category-Specific Interactive Previews */}
                  {category === 'Audio & Beats' && (
                    <div className="p-3.5 rounded-xl border border-[#E5E5E5] bg-[#FAFAFA] space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#222222]">
                          <Music className="w-4 h-4 text-[#F1641E]" />
                          Audio Waveform Preview Snippet
                        </span>
                        {previewAudioUrl && (
                          <button
                            type="button"
                            onClick={() => setPreviewAudioUrl('')}
                            className="text-[11px] font-semibold text-red-600 hover:underline cursor-pointer"
                          >
                            Remove Audio
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-center">
                        <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[#222222] bg-white text-xs font-semibold text-[#222222] cursor-pointer">
                          <Upload className="w-3.5 h-3.5 text-[#F1641E]" />
                          <span>{uploadingAudio ? 'Uploading...' : previewAudioUrl ? 'Replace MP3/WAV' : 'Upload MP3 / WAV'}</span>
                          <input
                            type="file"
                            accept="audio/*"
                            disabled={uploadingAudio}
                            onChange={handlePreviewAudioUpload}
                            className="hidden"
                          />
                        </label>
                        <input
                          type="number"
                          min="40"
                          max="260"
                          value={audioBpm}
                          onChange={(e) => setAudioBpm(e.target.value)}
                          placeholder="BPM (e.g. 112)"
                          className="px-3 py-2 rounded-xl border border-[#D4D4D4] bg-white text-xs tabular-nums"
                        />
                        <input
                          type="text"
                          maxLength={24}
                          value={audioKey}
                          onChange={(e) => setAudioKey(e.target.value)}
                          placeholder="Key (e.g. F# Minor)"
                          className="px-3 py-2 rounded-xl border border-[#D4D4D4] bg-white text-xs"
                        />
                      </div>
                      {previewAudioUrl && (
                        <audio controls src={previewAudioUrl} className="w-full h-9" />
                      )}
                    </div>
                  )}

                  {category === 'Fonts & Branding' && (
                    <div className="p-3.5 rounded-xl border border-[#E5E5E5] bg-[#FAFAFA] flex flex-wrap items-center justify-between gap-2.5">
                      <div>
                        <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#222222]">
                          <Type className="w-4 h-4 text-[#F1641E]" />
                          Interactive Font Specimen Tester (TTF / OTF / WOFF2)
                        </p>
                        <p className="text-[11px] text-[#595959]">
                          Buyers can type their own brand name live in your font before purchasing
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#222222] bg-white text-xs font-semibold text-[#222222] cursor-pointer">
                          <Upload className="w-3.5 h-3.5 text-[#F1641E]" />
                          <span>{uploadingFont ? 'Uploading...' : previewFontUrl ? 'Font Loaded' : 'Upload Specimen'}</span>
                          <input
                            type="file"
                            accept=".ttf,.otf,.woff2"
                            disabled={uploadingFont}
                            onChange={handlePreviewFontUpload}
                            className="hidden"
                          />
                        </label>
                        {previewFontUrl && (
                          <button
                            type="button"
                            onClick={() => setPreviewFontUrl('')}
                            className="text-[11px] font-semibold text-red-600 cursor-pointer"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {(category === 'Wall Art & Prints' || category === 'Patterns & Textiles') && (
                    <label className="flex items-center gap-2 text-xs text-[#222222] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={roomPreviewEnabled}
                        onChange={(e) => setRoomPreviewEnabled(e.target.checked)}
                        className="accent-[#F1641E]"
                      />
                      <Layers className="w-3.5 h-3.5 text-[#F1641E]" />
                      <span>Enable interactive Wall Room &amp; Frame Size Visualizer on product page</span>
                    </label>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#222222] block">
                        Included Formats / Tools
                      </label>
                      <input
                        type="text"
                        value={formats}
                        onChange={(e) => setFormats(e.target.value)}
                        placeholder="PDF, SVG, 300 DPI PNG, Interactive Link"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#222222] block">
                        Dimensions / Specs
                      </label>
                      <input
                        type="text"
                        value={dimensions}
                        onChange={(e) => setDimensions(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] text-sm"
                      />
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {DIMENSION_PRESETS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setDimensions(preset)}
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-medium cursor-pointer transition-colors ${
                              dimensions === preset
                                ? 'bg-[#222222] border-[#222222] text-white'
                                : 'bg-white border-[#E5E5E5] text-[#595959] hover:border-[#222222]'
                            }`}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-[#222222]">
                        Item Description *
                      </label>
                      <span className="text-[11px] text-[#767676] tabular-nums">
                        {description.trim().length} chars
                      </span>
                    </div>
                    <textarea
                      rows={4}
                      required
                      minLength={5}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Describe everything buyers receive (files, access links, licensing details, or service scope)..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] focus:bg-white text-sm"
                    />
                  </div>

                  {/* 13-Tag Search Discovery Editor + 1-Tap Category Presets */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-[#222222] inline-flex items-center gap-1.5">
                        <Tag className="w-3.5 h-3.5 text-[#595959]" />
                        <span>Search Discovery Tags ({tagsList.length}/13)</span>
                      </label>
                      <span className="text-[11px] text-[#595959]">
                        Helps collectors find your craft
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={tagInput}
                        maxLength={28}
                        onChange={(e) => setTagInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddTag();
                          }
                        }}
                        placeholder="e.g. afrofuturism, procreate stamps, wall print"
                        className="flex-1 px-3 py-2 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] text-xs"
                      />
                      <button
                        type="button"
                        disabled={tagsList.length >= 13 || !tagInput.trim()}
                        onClick={handleAddTag}
                        className="px-4 py-2 rounded-full border border-[#222222] bg-white hover:bg-[#F4F4F4] text-xs font-semibold text-[#222222] cursor-pointer disabled:opacity-40 whitespace-nowrap"
                      >
                        Add Tag
                      </button>
                    </div>

                    {/* 1-Tap Quick Tag Suggestions for Active Category */}
                    <div className="flex items-center flex-wrap gap-1.5">
                      <span className="text-[11px] text-[#767676] mr-1">Quick add:</span>
                      {(CATEGORY_SUGGESTED_TAGS[category] ?? []).map((suggested) => {
                        const alreadyAdded = tagsList.some(
                          (t) => t.toLowerCase() === suggested.toLowerCase()
                        );
                        return (
                          <button
                            key={suggested}
                            type="button"
                            disabled={alreadyAdded ? false : tagsList.length >= 13}
                            onClick={() => {
                              if (alreadyAdded) {
                                setTagsList((prev) =>
                                  prev.filter((t) => t.toLowerCase() !== suggested.toLowerCase())
                                );
                              } else if (tagsList.length < 13) {
                                setTagsList((prev) => [...prev, suggested]);
                              }
                            }}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] transition-colors cursor-pointer disabled:opacity-40 ${
                              alreadyAdded
                                ? 'bg-[#EAF4EF] border-[#1F5E45]/40 text-[#1F5E45] font-semibold'
                                : 'bg-white border-[#E5E5E5] text-[#595959] hover:border-[#222222] hover:text-[#222222]'
                            }`}
                          >
                            {alreadyAdded ? (
                              <Check className="w-3 h-3" />
                            ) : (
                              <Plus className="w-3 h-3" />
                            )}
                            <span>{suggested}</span>
                          </button>
                        );
                      })}
                    </div>

                    {tagsList.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {tagsList.map((tag) => (
                          <span
                            key={tag}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#161823] text-white text-xs"
                          >
                            <span>#{tag}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setTagsList((prev) => prev.filter((t) => t !== tag))
                              }
                              aria-label={`Remove tag ${tag}`}
                              className="text-white/70 hover:text-white cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* STEP 3: Flexible Currency, Custom Price, Licenses & Variations */}
              {wizardStep === 3 && (
                <div className="space-y-5">
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-[#222222] flex items-center gap-1.5">
                      <Coins className="w-3.5 h-3.5 text-[#F1641E]" />
                      <span>Choose Your Listing Currency *</span>
                    </label>
                    <p className="text-[11px] text-[#595959]">
                      Set your exact price in your preferred currency — shoppers worldwide also see automatic live conversion in their currency.
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {CURRENCIES.map((cur) => {
                        const active = listingCurrency === cur.code;
                        return (
                          <button
                            key={cur.code}
                            type="button"
                            onClick={() => handleSwitchListingCurrency(cur.code)}
                            className={`px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                              active
                                ? 'bg-[#222222] border-[#222222] text-white shadow-sm'
                                : 'bg-[#FAFAFA] border-[#E5E5E5] text-[#222222] hover:border-[#222222]/40'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-bold">{cur.code}</span>
                              <span className="text-xs opacity-80">{cur.symbol}</span>
                            </div>
                            <p className="text-[10px] opacity-75 truncate mt-0.5">{cur.region}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Custom Price & Optional Compare-At Original Price */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#222222] block">
                        Your Sale Price ({getCurrencyConfig(listingCurrency).symbol} {listingCurrency}) *
                      </label>
                      <div className="relative">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-[#595959]">
                          {getCurrencyConfig(listingCurrency).symbol}
                        </span>
                        <input
                          type="number"
                          min="0.1"
                          step="any"
                          required
                          value={price}
                          onChange={(e) => setPrice(e.target.value)}
                          className="w-full pl-11 pr-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] focus:bg-white text-sm font-semibold tabular-nums"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#222222] block">
                        Compare-at Regular Price ({listingCurrency}, optional)
                      </label>
                      <div className="relative">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-[#767676]">
                          {getCurrencyConfig(listingCurrency).symbol}
                        </span>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={compareAtPrice}
                          onChange={(e) => setCompareAtPrice(e.target.value)}
                          placeholder="Optional strikethrough"
                          className="w-full pl-11 pr-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] focus:bg-white text-sm tabular-nums"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Cute Quick Price Tiers + 1-Tap Launch Promo Helper */}
                  <div className="p-3 rounded-2xl bg-[#FAF8F5] border border-[#EAE4DA] flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center flex-wrap gap-1.5">
                      <span className="text-[11px] font-bold text-[#595959] mr-0.5">
                        Quick tiers:
                      </span>
                      {(
                        [
                          { label: 'Starter', usd: 9 },
                          { label: 'Standard', usd: 16 },
                          { label: 'Pro Bundle', usd: 29 },
                        ] as const
                      ).map((tier) => {
                        const tierNative =
                          listingCurrency === 'USD'
                            ? tier.usd
                            : Math.round(convertCurrencyAmount(tier.usd, 'USD', listingCurrency));
                        return (
                          <button
                            key={tier.label}
                            type="button"
                            onClick={() => setPrice(String(tierNative))}
                            className="px-2.5 py-1 rounded-full bg-white border border-[#DED8CE] hover:border-[#F1641E] text-[11px] font-semibold text-[#222222] tabular-nums cursor-pointer"
                          >
                            {tier.label} · {formatNativeCurrency(tierNative, listingCurrency)}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const p = Number(price);
                          if (Number.isFinite(p) && p > 0) {
                            setCompareAtPrice(String(Math.round((p / 0.8) * 100) / 100));
                          }
                        }}
                        className="px-2.5 py-1 rounded-full bg-[#EAF4EF] hover:bg-[#D7ECE1] text-[#1F5E45] text-[11px] font-bold cursor-pointer"
                      >
                        -20% Badge
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const p = Number(price);
                          if (Number.isFinite(p) && p > 0) {
                            setCompareAtPrice(String(Math.round((p / 0.7) * 100) / 100));
                          }
                        }}
                        className="px-2.5 py-1 rounded-full bg-[#FFF0E6] hover:bg-[#FDE2CE] text-[#F1641E] text-[11px] font-bold cursor-pointer"
                      >
                        -30% Drop
                      </button>
                      {compareAtPrice && (
                        <button
                          type="button"
                          onClick={() => setCompareAtPrice('')}
                          className="px-2 py-1 text-[11px] font-semibold text-[#767676] hover:text-[#222222] cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Live 1% Platform Fee & 99% Net Creator Payout Card */}
                  <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#EFE4D4] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#222222] flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-[#1F5E45]" />
                        <span>Live Studio Payout &amp; Yoco Fee Preview</span>
                      </span>
                      <span className="text-[11px] font-semibold text-[#1F5E45] whitespace-nowrap">
                        99% yours per sale
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-xs pt-1 border-t border-[#EFE4D4]">
                      <div>
                        <p className="text-[10px] text-[#595959]">Buyer Pays</p>
                        <p className="font-bold text-[#222222] tabular-nums">
                          {formatNativeCurrency(safeNativePrice, listingCurrency)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-[#595959]">Platform Fee (1%)</p>
                        <p className="font-semibold text-[#595959] tabular-nums">
                          -{formatNativeCurrency(feeNative, listingCurrency)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-[#1F5E45]">Your Net Payout</p>
                        <p className="font-bold text-[#1F5E45] tabular-nums">
                          {formatNativeCurrency(netNative, listingCurrency)}
                        </p>
                      </div>
                    </div>
                    <p className="text-[11px] text-[#595959] tabular-nums">
                      Global equivalents: ≈ ${usdEquiv.toFixed(2)} USD · ≈ R{zarEquiv.toFixed(2)} ZAR (settled via Yoco &amp; your local bank)
                    </p>
                    {safeNativePrice > 0 && (
                      <p className="text-[11px] font-medium text-[#1F5E45] tabular-nums">
                        Across 10 sales you earn {formatNativeCurrency(netNative * 10, listingCurrency)} net directly into your Afro Digitals wallet.
                      </p>
                    )}
                  </div>

                  {/* License Tier Multipliers */}
                  <div className="p-4 rounded-xl border border-[#E5E5E5] bg-[#FAFAFA] space-y-3">
                    <div>
                      <p className="text-xs font-semibold text-[#222222]">
                        License Tiers (Buyers choose on product page)
                      </p>
                      <p className="text-[11px] text-[#595959]">
                        Personal stays at 1× base price ({formatNativeCurrency(safeNativePrice, listingCurrency)}). Customize Commercial &amp; Extended multipliers:
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-2.5 rounded-xl bg-white border border-[#E5E5E5] flex items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold text-[#222222]">Commercial</p>
                          <p className="text-[11px] text-[#595959] tabular-nums">
                            {formatNativeCurrency(safeNativePrice * commMult, listingCurrency)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min="1"
                            max="10"
                            step="0.1"
                            value={commercialMultiplier}
                            onChange={(e) => setCommercialMultiplier(e.target.value)}
                            aria-label="Commercial license multiplier"
                            className="w-16 px-2 py-1 rounded-lg border border-[#D4D4D4] text-xs font-semibold text-right tabular-nums"
                          />
                          <span className="text-xs text-[#595959]">×</span>
                        </div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-white border border-[#E5E5E5] flex items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold text-[#222222]">Extended</p>
                          <p className="text-[11px] text-[#595959] tabular-nums">
                            {formatNativeCurrency(safeNativePrice * extMult, listingCurrency)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min="1"
                            max="15"
                            step="0.1"
                            value={extendedMultiplier}
                            onChange={(e) => setExtendedMultiplier(e.target.value)}
                            aria-label="Extended license multiplier"
                            className="w-16 px-2 py-1 rounded-lg border border-[#D4D4D4] text-xs font-semibold text-right tabular-nums"
                          />
                          <span className="text-xs text-[#595959]">×</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Listing Variations */}
                  <div className="p-3.5 rounded-xl border border-[#E5E5E5] bg-[#FAFAFA] space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[#222222]">
                          Listing Variations (Optional — up to 2 option groups)
                        </p>
                        <p className="text-[11px] text-[#595959]">
                          Offer paper sizes, software formats, or revision add-ons
                        </p>
                      </div>
                      {variations.length < 2 && (
                        <button
                          type="button"
                          onClick={handleAddVariationGroup}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#222222] bg-white hover:bg-[#F4F4F4] text-xs font-semibold text-[#222222] cursor-pointer shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Variation</span>
                        </button>
                      )}
                    </div>

                    {variations.map((group, gIdx) => (
                      <div
                        key={gIdx}
                        className="p-3 rounded-xl bg-white border border-[#E5E5E5] space-y-2.5"
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={group.name}
                            maxLength={50}
                            onChange={(e) =>
                              setVariations((prev) =>
                                prev.map((g, i) => (i === gIdx ? { ...g, name: e.target.value } : g))
                              )
                            }
                            placeholder="Variation name (e.g. Print Aspect Ratio)"
                            className="flex-1 px-3 py-1.5 rounded-lg border border-[#D4D4D4] text-xs font-semibold"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setVariations((prev) => prev.filter((_, i) => i !== gIdx))
                            }
                            className="p-1.5 text-[#595959] hover:text-red-600 cursor-pointer"
                            aria-label="Remove variation group"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="space-y-1.5">
                          {group.options.map((opt, oIdx) => (
                            <div key={oIdx} className="flex items-center gap-2">
                              <input
                                type="text"
                                value={opt.label}
                                maxLength={50}
                                onChange={(e) =>
                                  setVariations((prev) =>
                                    prev.map((g, i) =>
                                      i === gIdx
                                        ? {
                                            ...g,
                                            options: g.options.map((o, j) =>
                                              j === oIdx ? { ...o, label: e.target.value } : o
                                            ),
                                          }
                                        : g
                                    )
                                  )
                                }
                                placeholder="Option label"
                                className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#D4D4D4] text-xs"
                              />
                              <div className="flex items-center gap-1">
                                <span className="text-[11px] text-[#595959]">
                                  +{getCurrencyConfig(listingCurrency).symbol}
                                </span>
                                <input
                                  type="number"
                                  min="0"
                                  step="0.5"
                                  value={opt.priceDelta}
                                  onChange={(e) =>
                                    setVariations((prev) =>
                                      prev.map((g, i) =>
                                        i === gIdx
                                          ? {
                                              ...g,
                                              options: g.options.map((o, j) =>
                                                j === oIdx
                                                  ? { ...o, priceDelta: Number(e.target.value) || 0 }
                                                  : o
                                              ),
                                            }
                                          : g
                                      )
                                    )
                                  }
                                  className="w-16 px-2 py-1.5 rounded-lg border border-[#D4D4D4] text-xs tabular-nums"
                                />
                              </div>
                              {group.options.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setVariations((prev) =>
                                      prev.map((g, i) =>
                                        i === gIdx
                                          ? {
                                              ...g,
                                              options: g.options.filter((_, j) => j !== oIdx),
                                            }
                                          : g
                                      )
                                    )
                                  }
                                  className="p-1 text-[#595959] hover:text-red-600 cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          ))}
                          {group.options.length < 8 && (
                            <button
                              type="button"
                              onClick={() =>
                                setVariations((prev) =>
                                  prev.map((g, i) =>
                                    i === gIdx
                                      ? {
                                          ...g,
                                          options: [...g.options, { label: '', priceDelta: 0 }],
                                        }
                                      : g
                                  )
                                )
                              }
                              className="text-[11px] font-semibold text-[#F1641E] hover:underline cursor-pointer"
                            >
                              + Add option row
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Optional Local Currency Overrides */}
                  <div>
                    <button
                      type="button"
                      onClick={() => setShowRegionalPrices((v) => !v)}
                      className="text-xs font-semibold text-[#F1641E] hover:underline cursor-pointer"
                    >
                      {showRegionalPrices
                        ? 'Hide Local African Currency Price Overrides'
                        : '+ Optional Local Currency Overrides (ZAR, NGN, GHS, KES)'}
                    </button>
                    {showRegionalPrices && (
                      <div className="mt-2.5 p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {(
                          [
                            ['ZAR', 'South Africa (R)'],
                            ['NGN', 'Nigeria (₦)'],
                            ['GHS', 'Ghana (₵)'],
                            ['KES', 'Kenya (KSh)'],
                          ] as const
                        ).map(([code, label]) => (
                          <div key={code} className="space-y-1">
                            <label className="text-[11px] font-medium text-[#595959] block">
                              {label}
                            </label>
                            <input
                              type="number"
                              min="1"
                              step="1"
                              value={regionalOverrides[code]}
                              onChange={(e) =>
                                setRegionalOverrides((prev) => ({
                                  ...prev,
                                  [code]: e.target.value,
                                }))
                              }
                              placeholder="Auto"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-[#D4D4D4] bg-white text-xs tabular-nums"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* STEP 4: Deliverable Asset, Notes, Personalization & Final Review */}
              {wizardStep === 4 && (
                <div className="space-y-5">
                  {(deliverableType === 'external_link' || deliverableType === 'file_download') && (
                    <div className="space-y-3">
                      {deliverableType === 'file_download' && (
                        <div
                          onDragOver={(ev) => {
                            ev.preventDefault();
                            setDeliverableDragActive(true);
                          }}
                          onDragLeave={() => setDeliverableDragActive(false)}
                          onDrop={(ev) => {
                            ev.preventDefault();
                            setDeliverableDragActive(false);
                            const file = ev.dataTransfer.files?.[0];
                            if (file) void processDeliverableFile(file);
                          }}
                          className={`p-4 rounded-2xl border-2 transition-all space-y-3 ${
                            deliverableDragActive
                              ? 'border-[#F1641E] bg-[#FFF4ED]'
                              : 'border-dashed border-[#D4CFC7] bg-[#FAF9F7]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3 flex-wrap">
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#222222]">
                                {deliverableDragActive
                                  ? 'Drop file here to upload'
                                  : 'Drop or Upload Digital Deliverable (up to 50 MB)'}
                              </p>
                              <p className="text-[11px] text-[#595959] mt-0.5">
                                ZIP, PDF, BRUSHSET, PROCREATE, TTF, OTF, MP3, WAV, PSD, SVG, PNG — unlocked automatically after Yoco checkout
                              </p>
                            </div>
                            <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#161823] hover:bg-black text-white text-xs font-semibold cursor-pointer shrink-0">
                              <Upload className="w-3.5 h-3.5 text-[#F1641E]" />
                              <span>{uploadingDeliverable ? 'Uploading...' : 'Browse File'}</span>
                              <input
                                type="file"
                                disabled={uploadingDeliverable}
                                onChange={handleDeliverableFileUpload}
                                className="hidden"
                              />
                            </label>
                          </div>
                          {deliverableFileUrl && deliverableFileName && (
                            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-[#1F5E45]/30 text-xs">
                              <span className="font-medium text-[#1F5E45] truncate">
                                ✓ {deliverableFileName} ({deliverableFileSize || 'Ready'})
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setDeliverableFileUrl('');
                                  setDeliverableFileName('');
                                  setDeliverableFileSize('');
                                }}
                                className="text-[#595959] hover:text-red-600 cursor-pointer shrink-0"
                              >
                                Remove
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-[#222222] block">
                          {deliverableType === 'external_link'
                            ? 'Digital Access / Resource Link (https:// — unlocked only after buyer pays) *'
                            : 'Optional Cloud Mirror Link (https:// backup download URL)'}
                        </label>
                        <input
                          type="url"
                          required={deliverableType === 'external_link'}
                          value={deliverableUrl}
                          onChange={(e) => setDeliverableUrl(e.target.value)}
                          placeholder="https://..."
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] focus:bg-white text-sm font-mono"
                        />
                      </div>
                    </div>
                  )}

                  {deliverableType === 'digital_service' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="sm:col-span-2 space-y-1.5">
                        <label className="text-xs font-semibold text-[#222222] block">
                          Service Turnaround &amp; Revisions *
                        </label>
                        <input
                          type="text"
                          required
                          value={serviceTurnaround}
                          onChange={(e) => setServiceTurnaround(e.target.value)}
                          placeholder="e.g. 2–3 business days · 2 revisions included"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] focus:bg-white text-sm"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-[#222222] block">
                          Available Commission Slots
                        </label>
                        <input
                          type="number"
                          min="1"
                          max="999"
                          value={availableSlotsInput}
                          onChange={(e) => setAvailableSlotsInput(e.target.value)}
                          placeholder="e.g. 4"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] focus:bg-white text-sm tabular-nums"
                        />
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#222222] block">
                      Buyer Delivery / Access Note (Optional — shown on order receipt)
                    </label>
                    <input
                      type="text"
                      value={deliverableNote}
                      onChange={(e) => setDeliverableNote(e.target.value)}
                      placeholder="e.g. Open your private access link after checkout or share your brand colors"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] text-sm"
                    />
                  </div>

                  <div className="space-y-2 pt-2 border-t border-[#EFEFEF]">
                    <label className="flex items-center gap-2 text-sm text-[#222222] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={personalizable}
                        onChange={(e) => setPersonalizable(e.target.checked)}
                        className="accent-[#F1641E]"
                      />
                      <span>Allow buyers to enter personalization / project brief notes</span>
                    </label>
                    {personalizable && (
                      <input
                        type="text"
                        value={personalizationPrompt}
                        onChange={(e) => setPersonalizationPrompt(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] text-xs"
                      />
                    )}
                  </div>

                  {/* Custom Buyer Key Highlights (up to 4 bullet callouts on Product Page) */}
                  <div className="p-4 rounded-2xl bg-[#FAF9F7] border border-[#EAE6DF] space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[#222222]">
                          Key Buyer Highlights ({customHighlights.length}/4)
                        </p>
                        <p className="text-[11px] text-[#595959]">
                          Shown right under Add to Bag on your product page
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={120}
                        value={highlightInput}
                        onChange={(e) => setHighlightInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            const clean = highlightInput.trim();
                            if (clean && customHighlights.length < 4) {
                              setCustomHighlights((prev) => [...prev, clean]);
                              setHighlightInput('');
                            }
                          }
                        }}
                        placeholder="e.g. Print-ready 300 DPI + layered source file included"
                        className="flex-1 px-3 py-2 rounded-xl border border-[#D4D4D4] bg-white text-xs"
                      />
                      <button
                        type="button"
                        disabled={!highlightInput.trim() || customHighlights.length >= 4}
                        onClick={() => {
                          const clean = highlightInput.trim();
                          if (clean && customHighlights.length < 4) {
                            setCustomHighlights((prev) => [...prev, clean]);
                            setHighlightInput('');
                          }
                        }}
                        className="px-3.5 py-2 rounded-full bg-[#161823] disabled:opacity-40 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Add
                      </button>
                    </div>

                    {customHighlights.length > 0 && (
                      <div className="space-y-1.5">
                        {customHighlights.map((hl, idx) => (
                          <div
                            key={`${hl}-${idx}`}
                            className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-white border border-[#EAE6DF] text-xs"
                          >
                            <span className="inline-flex items-center gap-1.5 text-[#222222] truncate">
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#1F5E45] shrink-0" />
                              <span className="truncate">{hl}</span>
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setCustomHighlights((prev) => prev.filter((_, i) => i !== idx))
                              }
                              aria-label="Remove highlight"
                              className="text-[#767676] hover:text-red-600 cursor-pointer shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Quick Pre-flight Readiness Check */}
                  <div className="p-4 rounded-xl bg-[#FAF8F5] border border-[#E5E5E5] space-y-2 text-xs">
                    <p className="font-semibold text-[#222222]">Ready to Publish Check</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                      <span className={uploadedCoverUrl ? 'text-[#1F5E45]' : 'text-[#595959]'}>
                        {uploadedCoverUrl ? '✓ Cover photo ready' : '• Using curated artwork cover'}
                      </span>
                      <span className={hasValidDetails ? 'text-[#1F5E45]' : 'text-red-600'}>
                        {hasValidDetails ? '✓ Title & description complete' : '✕ Complete Step 2 title & description'}
                      </span>
                      <span className={hasValidPrice ? 'text-[#1F5E45]' : 'text-red-600'}>
                        {hasValidPrice
                          ? `✓ Priced at ${formatNativeCurrency(safeNativePrice, listingCurrency)} (99% net)`
                          : '✕ Enter valid price in Step 3'}
                      </span>
                      <span className={hasValidDelivery ? 'text-[#1F5E45]' : 'text-[#595959]'}>
                        {hasValidDelivery ? '✓ Delivery configured' : '• Add file/link or note above'}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {listingError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                  {listingError}
                </div>
              )}

              {/* Wizard Footer Controls */}
              <div className="flex items-center justify-between gap-3 pt-4 border-t border-[#EFEFEF]">
                {wizardStep > 1 ? (
                  <button
                    type="button"
                    onClick={() => setWizardStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : s))}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border border-[#D4D4D4] hover:border-[#222222] text-xs font-semibold text-[#222222] cursor-pointer whitespace-nowrap"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Previous</span>
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2.5 ml-auto flex-wrap justify-end">
                  {wizardStep < 4 && editingProductId && (
                    <button
                      type="submit"
                      disabled={submittingListing}
                      onClick={() => setOpenReelAfterPublish(false)}
                      className="px-4 py-2.5 rounded-full border border-[#F1641E] text-[#F1641E] hover:bg-[#F1641E]/5 text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      {submittingListing ? 'Saving...' : 'Save Updates'}
                    </button>
                  )}

                  {wizardStep < 4 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setListingError(null);
                        setWizardStep((s) => (s < 4 ? ((s + 1) as 1 | 2 | 3 | 4) : s));
                      }}
                      className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-full bg-[#161823] hover:bg-black text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <span>Continue</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <>
                      {onOpenReelCreator && (
                        <button
                          type="submit"
                          disabled={submittingListing}
                          onClick={() => setOpenReelAfterPublish(true)}
                          className="inline-flex items-center gap-1.5 px-4 py-3 rounded-full border border-[#161823] bg-white hover:bg-[#F4F4F4] disabled:opacity-60 text-[#161823] text-xs font-semibold cursor-pointer whitespace-nowrap"
                        >
                          <Film className="w-3.5 h-3.5 text-[#F1641E]" />
                          <span>Publish &amp; Film Reel</span>
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={submittingListing}
                        onClick={() => setOpenReelAfterPublish(false)}
                        className="px-7 py-3 rounded-full bg-[#F1641E] hover:bg-[#D9531E] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
                      >
                        {submittingListing
                          ? 'Saving Listing...'
                          : editingProductId
                          ? 'Save Listing Updates'
                          : 'Publish Listing to Marketplace'}
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Live Marketplace Preview with Dual Store Card / Buyer Page View */}
            <div className="lg:col-span-5 bg-[#FAF9F7] border border-[#E6E3DC] rounded-3xl p-5 sm:p-6 space-y-4 lg:sticky lg:top-24">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#222222]">Live Preview</h3>
                <div className="inline-flex items-center p-0.5 rounded-full bg-white border border-[#E5E5E5] text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setPreviewViewMode('card')}
                    className={`px-2.5 py-1 rounded-full transition-colors cursor-pointer ${
                      previewViewMode === 'card'
                        ? 'bg-[#161823] text-white'
                        : 'text-[#595959] hover:text-[#222222]'
                    }`}
                  >
                    Store Card
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewViewMode('detail')}
                    className={`px-2.5 py-1 rounded-full transition-colors cursor-pointer ${
                      previewViewMode === 'detail'
                        ? 'bg-[#161823] text-white'
                        : 'text-[#595959] hover:text-[#222222]'
                    }`}
                  >
                    Buyer View
                  </button>
                </div>
              </div>

              <div className="bg-white p-3.5 rounded-2xl border border-[#EAEAEA] space-y-3 shadow-xs">
                <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-[#F7F5F2] border border-[#EFEFEF]">
                  <ArtworkPreview
                    imageUrl={uploadedCoverUrl || undefined}
                    artworkTheme={artworkTheme}
                    title={title || 'Your Listing'}
                  />
                  {previewVideoUrl && (
                    <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/75 text-white text-[10px] font-medium">
                      <Film className="w-3 h-3" />
                      Video
                    </span>
                  )}
                  {discountPct > 0 && (
                    <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-[#1F5E45] text-white text-[10px] font-bold tabular-nums">
                      -{discountPct}%
                    </span>
                  )}
                </div>

                {uploadedThumbnails.length > 0 && (
                  <div className="grid grid-cols-4 gap-2">
                    {uploadedThumbnails.map((thumb, idx) => (
                      <div
                        key={idx}
                        className="aspect-[4/3] rounded-lg overflow-hidden border border-[#E5E5E5] bg-[#F7F5F2]"
                      >
                        <img
                          src={thumb}
                          alt={`Thumbnail preview ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-1.5 pt-0.5">
                  <p className="text-sm font-semibold text-[#222222] truncate">
                    {title || 'Untitled Digital Listing'}
                  </p>
                  <p className="text-xs text-[#595959] truncate">
                    {userShop.name} · {shopSection} · {category}
                  </p>
                  <div className="flex items-baseline flex-wrap gap-2 pt-0.5">
                    <span className="text-base font-bold text-[#222222] tabular-nums">
                      {formatNativeCurrency(safeNativePrice, listingCurrency)}
                    </span>
                    {safeCompareNative > safeNativePrice && (
                      <span className="text-xs text-[#767676] line-through tabular-nums">
                        {formatNativeCurrency(safeCompareNative, listingCurrency)}
                      </span>
                    )}
                    <span className="text-[11px] font-medium text-[#1F5E45]">
                      {deliverableType === 'external_link'
                        ? 'Link access'
                        : deliverableType === 'digital_service'
                        ? 'Digital service'
                        : 'Instant download'}
                    </span>
                  </div>
                  {listingCurrency !== currency && (
                    <p className="text-[11px] text-[#595959] tabular-nums">
                      Shown to {currency} shoppers as ≈ {formatNativeCurrency(buyerEquiv, currency)}
                    </p>
                  )}

                  {previewViewMode === 'detail' && (
                    <div className="pt-2.5 mt-2 border-t border-[#F0EFEA] space-y-2">
                      <p className="text-[11px] text-[#4A4A4A] line-clamp-3 leading-relaxed">
                        {description.trim() || 'Add your item description in Step 2 to preview buyer copy here.'}
                      </p>
                      {customHighlights.length > 0 && (
                        <ul className="space-y-1">
                          {customHighlights.map((hl, idx) => (
                            <li
                              key={`${hl}-${idx}`}
                              className="flex items-center gap-1.5 text-[11px] text-[#222222]"
                            >
                              <CheckCircle2 className="w-3 h-3 text-[#1F5E45] shrink-0" />
                              <span className="truncate">{hl}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                      {tagsList.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {tagsList.slice(0, 5).map((tag) => (
                            <span
                              key={tag}
                              className="px-2 py-0.5 rounded-full bg-[#FAF8F5] border border-[#E6E3DC] text-[10px] text-[#595959]"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Cute Mini Readiness Checklist Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { label: 'Cover', ok: Boolean(uploadedCoverUrl || previewVideoUrl) },
                  { label: 'Details', ok: hasValidDetails },
                  { label: 'Price', ok: hasValidPrice },
                  { label: 'Tags 5+', ok: tagsList.length >= 5 },
                  { label: 'Delivery', ok: hasValidDelivery },
                ].map((item) => (
                  <span
                    key={item.label}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold border ${
                      item.ok
                        ? 'bg-[#EAF4EF] border-[#C6E4D4] text-[#1F5E45]'
                        : 'bg-white border-[#E5E5E5] text-[#767676]'
                    }`}
                  >
                    {item.ok && <Check className="w-2.5 h-2.5" />}
                    <span>{item.label}</span>
                  </span>
                ))}
              </div>

              {/* License Pricing Matrix + 99% Payout Summary */}
              <div className="p-3.5 rounded-2xl bg-white border border-[#E5E5E5] space-y-2.5 text-xs">
                <div className="grid grid-cols-3 gap-1.5 pb-2.5 border-b border-[#EFEFEF] text-center">
                  <div className="p-2 rounded-xl bg-[#FAF9F7]">
                    <p className="text-[10px] text-[#767676]">Personal</p>
                    <p className="font-bold text-[#222222] tabular-nums">
                      {formatNativeCurrency(safeNativePrice, listingCurrency)}
                    </p>
                  </div>
                  <div className="p-2 rounded-xl bg-[#FAF9F7]">
                    <p className="text-[10px] text-[#767676]">Commercial</p>
                    <p className="font-bold text-[#222222] tabular-nums">
                      {formatNativeCurrency(safeNativePrice * commMult, listingCurrency)}
                    </p>
                  </div>
                  <div className="p-2 rounded-xl bg-[#FAF9F7]">
                    <p className="text-[10px] text-[#767676]">Extended</p>
                    <p className="font-bold text-[#222222] tabular-nums">
                      {formatNativeCurrency(safeNativePrice * extMult, listingCurrency)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#595959]">Your net per sale (99%)</span>
                  <span className="font-bold text-[#1F5E45] tabular-nums">
                    {formatNativeCurrency(netNative, listingCurrency)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#595959]">Afro Digitals fee (1%)</span>
                  <span className="text-[#595959] tabular-nums">
                    {formatNativeCurrency(feeNative, listingCurrency)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#595959]">Checkout</span>
                  <span className="font-medium text-[#222222]">Yoco + Local Bank Payout</span>
                </div>
              </div>
            </div>
          </form>
        );
      })()}

      {activeTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-6">
            {/* Shop Cover Image/Video & Avatar Editor */}
            <div className="bg-white border border-[#E5E5E5] rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl font-semibold text-[#222222]">
                    Shop Cover Banner &amp; Avatar
                  </h2>
                  <p className="text-xs text-[#595959]">
                    Upload a full-bleed cover photo, GIF, or looping video clip for your shop header
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCoverModalOpen(true)}
                  className="px-4 py-2 rounded-full bg-[#F1641E] hover:bg-[#D9531E] text-white text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
                >
                  Change Cover Photo / Video
                </button>
              </div>

              <div className="relative pb-6">
                <div className="relative h-36 sm:h-44 rounded-2xl overflow-hidden bg-[#1F1F1F] border border-[#E5E5E5]">
                  {userShop.coverMediaUrl && userShop.coverMediaType === 'video' ? (
                    <video
                      src={userShop.coverMediaUrl}
                      poster={userShop.coverPosterUrl || undefined}
                      autoPlay
                      loop
                      muted
                      playsInline
                      className="w-full h-full object-cover"
                    />
                  ) : userShop.coverMediaUrl ? (
                    <img
                      src={userShop.coverMediaUrl}
                      alt={`${userShop.name} cover`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <ArtworkPreview
                      artworkTheme={userShop.bannerPattern}
                      title={userShop.name}
                    />
                  )}
                  <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/65 text-white text-[11px] font-medium">
                    <Film className="w-3 h-3 text-[#F1641E]" />
                    {userShop.coverMediaType === 'video' ? 'Looping Video Cover' : 'Cover Preview'}
                  </span>
                </div>

                {/* Overlapping Shop Avatar */}
                <div className="absolute bottom-0 left-4 flex items-end gap-3">
                  <div className="relative w-16 h-16 rounded-full border-4 border-white shadow-md overflow-hidden bg-[#222222] flex items-center justify-center text-white font-display text-xl font-bold">
                    {userShop.avatarUrl ? (
                      <img
                        src={userShop.avatarUrl}
                        alt={userShop.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      userShop.name.slice(0, 2).toUpperCase()
                    )}
                    <label
                      aria-label="Upload shop avatar"
                      className="absolute inset-0 bg-black/0 hover:bg-black/45 flex items-center justify-center text-white opacity-0 hover:opacity-100 transition-opacity cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleShopAvatarUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                  <div className="flex items-center gap-2 pb-1">
                    <label className="px-3 py-1 rounded-full border border-[#D4D4D4] bg-white hover:border-[#222222] text-xs font-semibold text-[#222222] cursor-pointer whitespace-nowrap">
                      Upload Avatar
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleShopAvatarUpload}
                        className="hidden"
                      />
                    </label>
                    {userShop.avatarUrl && (
                      <button
                        type="button"
                        onClick={async () => {
                          setAvatarError(null);
                          try {
                            await onUpdateShopDetails({ avatarUrl: '' });
                          } catch (err) {
                            setAvatarError(
                              extractFriendlyErrorMessage(err, 'Unable to reset shop avatar.')
                            );
                          }
                        }}
                        className="px-2.5 py-1 rounded-full border border-[#D4D4D4] bg-white hover:text-red-600 text-xs text-[#595959] cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>
              </div>
              {avatarError && <p className="text-xs text-red-600">{avatarError}</p>}
            </div>

            <form
              onSubmit={handleSaveSettings}
              className="bg-white border border-[#E5E5E5] rounded-2xl p-6 space-y-4"
            >
              <h2 className="font-display text-2xl font-semibold text-[#222222]">
                Shop Details &amp; Announcement
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#222222] block">Shop Name</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#222222] block">Location</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={shopLocation}
                    onChange={(e) => setShopLocation(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#222222] block">Region</label>
                  <select
                    value={shopRegion}
                    onChange={(e) => setShopRegion(e.target.value as AfricaRegion)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] text-sm"
                  >
                    <option value="SA">SA</option>
                    <option value="West Africa">West Africa</option>
                    <option value="East Africa">East Africa</option>
                    <option value="Global Diaspora">Global Diaspora</option>
                  </select>
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#222222] block">Tagline</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={shopTagline}
                  onChange={(e) => setShopTagline(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#222222] block">
                  Shop Announcement
                </label>
                <textarea
                  rows={2}
                  value={shopAnnouncement}
                  onChange={(e) => setShopAnnouncement(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] text-sm"
                />
              </div>

              {settingsError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                  {settingsError}
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                {savedNotice ? (
                  <span className="text-xs font-semibold text-[#1F5E45]">
                    Shop profile saved to cloud!
                  </span>
                ) : (
                  <span className="text-xs text-[#595959]">
                    Updates reflect immediately on your public shop
                  </span>
                )}
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="px-5 py-2.5 rounded-full bg-[#222222] text-white text-sm font-semibold hover:bg-[#3A3A3A] disabled:opacity-60 cursor-pointer"
                >
                  {savingSettings ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>

          <div className="lg:col-span-5 space-y-6">
            {/* Scheduled Shop-Wide Sale Campaign */}
            <form
              onSubmit={handleSaveSaleCampaign}
              className="bg-white border border-[#E5E5E5] rounded-2xl p-6 space-y-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-display text-2xl font-semibold text-[#222222] flex items-center gap-2">
                    <Percent className="w-5 h-5 text-[#F1641E]" />
                    <span>Shop-Wide Sale</span>
                  </h2>
                  <p className="text-xs text-[#595959]">
                    Automatically markdown all active listings across Explore, Shop &amp; Checkout with optional end dates
                  </p>
                </div>
                {(userShop.saleDiscountPercent ?? 0) > 0 && (
                  <button
                    type="button"
                    onClick={handleClearSaleCampaign}
                    className="text-xs font-semibold text-red-600 hover:underline cursor-pointer shrink-0"
                  >
                    End Sale
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#222222] block">
                    Discount Percentage
                  </label>
                  <select
                    value={saleDiscountPercent}
                    onChange={(e) => setSaleDiscountPercent(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] text-xs font-medium"
                  >
                    <option value="0">No active sale (0%)</option>
                    {[10, 15, 20, 25, 30, 40, 50].map((pct) => (
                      <option key={pct} value={String(pct)}>
                        {pct}% off entire shop
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#222222] block">
                    Ends On (Optional)
                  </label>
                  <input
                    type="date"
                    value={saleEndsAt}
                    onChange={(e) => setSaleEndsAt(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#222222] block">
                  Sale Campaign Label (max 60 chars)
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={saleLabel}
                  onChange={(e) => setSaleLabel(e.target.value)}
                  placeholder="e.g. Studio Anniversary Sale"
                  className="w-full px-3 py-2 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] text-xs"
                />
              </div>

              {saleError && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                  {saleError}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                {saleSavedNotice ? (
                  <span className="text-xs font-semibold text-[#1F5E45]">
                    Sale campaign updated!
                  </span>
                ) : (
                  <span className="text-[11px] text-[#595959]">
                    {Number(saleDiscountPercent) > 0
                      ? `${saleDiscountPercent}% off applies live to all items`
                      : 'Set a percentage to launch a sale'}
                  </span>
                )}
                <button
                  type="submit"
                  disabled={savingSale}
                  className="px-4 py-2 rounded-full bg-[#222222] hover:bg-[#3A3A3A] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  {savingSale ? 'Saving...' : 'Save Sale'}
                </button>
              </div>
            </form>

            {/* Studio Bundle Discount Campaign */}
            <form
              onSubmit={handleSaveBundleCampaign}
              className="bg-white border border-[#E5E5E5] rounded-2xl p-6 space-y-4"
            >
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#222222] flex items-center gap-2">
                  <Layers className="w-5 h-5 text-[#1F5E45]" />
                  <span>Studio Bundle Savings</span>
                </h2>
                <p className="text-xs text-[#595959]">
                  Reward buyers automatically when they add multiple items from your studio in one order
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#222222] block">
                    Minimum Items
                  </label>
                  <select
                    value={bundleMinQty}
                    onChange={(e) => setBundleMinQty(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] text-xs font-medium"
                  >
                    {[2, 3, 4, 5].map((q) => (
                      <option key={q} value={String(q)}>
                        Buy {q}+ items
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#222222] block">
                    Bundle Discount
                  </label>
                  <select
                    value={bundlePercent}
                    onChange={(e) => setBundlePercent(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] text-xs font-medium"
                  >
                    <option value="0">Off (0%)</option>
                    {[10, 15, 20, 25, 30].map((pct) => (
                      <option key={pct} value={String(pct)}>
                        {pct}% off bundle
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {bundleError && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                  {bundleError}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                {bundleSavedNotice ? (
                  <span className="text-xs font-semibold text-[#1F5E45]">
                    Bundle campaign saved!
                  </span>
                ) : (
                  <span className="text-[11px] text-[#595959]">
                    {Number(bundlePercent) > 0
                      ? `Buy ${bundleMinQty}+ save ${bundlePercent}% in bag`
                      : 'Currently disabled'}
                  </span>
                )}
                <button
                  type="submit"
                  disabled={savingBundle}
                  className="px-4 py-2 rounded-full bg-[#222222] hover:bg-[#3A3A3A] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  {savingBundle ? 'Saving...' : 'Save Bundle Rule'}
                </button>
              </div>
            </form>

            {/* Shop Sections Manager */}
            <div className="bg-white border border-[#E5E5E5] rounded-2xl p-6 space-y-4">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#222222]">
                  Shop Sections
                </h2>
                <p className="text-xs text-[#595959]">
                  Organize your storefront into custom shelves (up to 15 sections)
                </p>
              </div>

              <form onSubmit={handleAddShopSection} className="flex gap-2">
                <input
                  type="text"
                  maxLength={50}
                  value={newSectionInput}
                  onChange={(e) => setNewSectionInput(e.target.value)}
                  placeholder="e.g. Template Kits, SVG Packs, Wall Art"
                  className="flex-1 px-3 py-2 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] text-xs"
                />
                <button
                  type="submit"
                  disabled={savingSection}
                  className="px-4 py-2 rounded-full bg-[#222222] hover:bg-[#3A3A3A] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  {savingSection ? 'Adding...' : 'Add Section'}
                </button>
              </form>

              {sectionError && (
                <p className="text-xs font-medium text-red-600">{sectionError}</p>
              )}
              {sectionNotice && (
                <p className="text-xs font-medium text-[#1F5E45]">{sectionNotice}</p>
              )}

              <div className="space-y-2">
                {shopSectionsList.map((sec) => {
                  const countInSec = shopProducts.filter((p) => p.shopSection === sec).length;
                  return (
                    <div
                      key={sec}
                      className="px-3.5 py-2.5 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#222222] truncate">{sec}</p>
                        <p className="text-[11px] text-[#595959] tabular-nums">
                          {countInSec} {countInSec === 1 ? 'listing' : 'listings'}
                        </p>
                      </div>
                      {shopSectionsList.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveShopSection(sec)}
                          aria-label={`Remove section ${sec}`}
                          className="p-1.5 text-[#595959] hover:text-[#F1641E] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Shop Promo Codes */}
            <div className="bg-white border border-[#E5E5E5] rounded-2xl p-6 space-y-5">
              <h2 className="font-display text-2xl font-semibold text-[#222222]">
                Shop Promo Codes
              </h2>
              <form onSubmit={handleAddCoupon} className="flex gap-2">
                <input
                  type="text"
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                  placeholder="CODE (e.g. WELCOME15)"
                  className="flex-1 px-3 py-2 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] text-xs font-mono uppercase"
                />
                <input
                  type="number"
                  min="5"
                  max="75"
                  value={newDiscount}
                  onChange={(e) => setNewDiscount(e.target.value)}
                  className="w-20 px-3 py-2 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] text-xs tabular-nums"
                />
                <button
                  type="submit"
                  disabled={creatingCoupon}
                  className="px-4 py-2 rounded-full bg-[#F1641E] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  {creatingCoupon ? '...' : 'Create'}
                </button>
              </form>

              {couponError && (
                <p className="text-xs font-medium text-red-600">{couponError}</p>
              )}

              <div className="space-y-2.5">
                {shopCoupons.length === 0 ? (
                  <p className="text-xs text-[#595959]">No promo codes created yet.</p>
                ) : (
                  shopCoupons.map((c) => (
                    <div
                      key={c.id ?? c.code}
                      className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] flex items-center justify-between"
                    >
                      <div>
                        <p className="font-mono text-sm font-semibold text-[#222222]">
                          {c.code} · {c.discountPercent}% OFF
                        </p>
                        <p className="text-xs text-[#595959]">{c.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleToggleCouponSafe(c.code)}
                        className={`text-xs font-semibold cursor-pointer ${
                          c.active ? 'text-[#1F5E45]' : 'text-[#767676]'
                        }`}
                      >
                        {c.active ? 'Active' : 'Paused'}
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Studio Share Card Exporter */}
            <div className="bg-white border border-[#E5E5E5] rounded-2xl p-6 space-y-4">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#222222] flex items-center gap-2">
                  <Share2 className="w-5 h-5 text-[#F1641E]" />
                  <span>Studio Share Card</span>
                </h2>
                <p className="text-xs text-[#595959]">
                  Download a 1200×630 promo graphic or copy your direct shop link for WhatsApp, Instagram &amp; X
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#FAF6F0] border border-[#EFE4D4] text-xs font-mono text-[#222222] truncate">
                {studioShareUrl}
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleDownloadShareCardPng}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#222222] hover:bg-[#3A3A3A] text-white text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Promo PNG</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(studioShareUrl);
                    setCopiedShopShareLink(true);
                    setTimeout(() => setCopiedShopShareLink(false), 2000);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#D4D4D4] hover:border-[#222222] bg-white text-xs font-semibold text-[#222222] cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedShopShareLink ? 'Link Copied' : 'Copy Shop Link'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <CoverMediaModal
        isOpen={coverModalOpen}
        title="Customize Shop Cover Photo or Video"
        initialUrl={userShop.coverMediaUrl}
        initialType={userShop.coverMediaType}
        initialPosterUrl={userShop.coverPosterUrl}
        onClose={() => setCoverModalOpen(false)}
        onSave={async (media) => {
          await onUpdateShopDetails({
            coverMediaUrl: media.coverMediaUrl,
            coverMediaType: media.coverMediaType,
            coverPosterUrl: media.coverPosterUrl,
          });
        }}
      />
    </div>
  );
};
