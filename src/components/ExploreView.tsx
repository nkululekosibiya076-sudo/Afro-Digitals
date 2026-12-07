import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  BadgeCheck,
  BookOpen,
  Box,
  Briefcase,
  Brush,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Frame,
  Grid,
  LayoutTemplate,
  MapPin,
  Music,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Star,
  Store,
  Type,
  X,
} from 'lucide-react';
import { CATEGORIES, CATEGORY_SHOWCASES } from '../data/marketplaceData';
import {
  AfricaRegion,
  AppView,
  CategoryName,
  CurrencyCode,
  DeliverableType,
  Product,
  Shop,
} from '../types/marketplace';
import {
  getEffectiveProductPrice,
  isShopSaleActive,
  isStarSeller,
} from '../utils/marketplaceHelpers';
import { ProductCard } from './ProductCard';

interface ExploreViewProps {
  products: Product[];
  shops: Shop[];
  currency: CurrencyCode;
  searchQuery: string;
  selectedCategory: CategoryName;
  onSelectCategory: (cat: CategoryName) => void;
  onClearSearch: () => void;
  onSearchTag?: (tag: string) => void;
  favorites: string[];
  onToggleFavorite: (productId: string) => void;
  onQuickAdd: (product: Product) => void;
  onNavigate: (view: AppView) => void;
}

type SortOption = 'popular' | 'newest' | 'rating' | 'price-asc' | 'price-desc';
type PriceTier = 'all' | 'under-15' | '15-25' | '25-50' | 'over-50' | 'custom';
type PaymentFilter = 'all' | 'yoco_ready';

const CATEGORY_ICONS: Record<
  Exclude<CategoryName, 'All'>,
  React.ComponentType<{ className?: string }>
> = {
  'Wall Art & Prints': Frame,
  'Procreate & Brushes': Brush,
  'Fonts & Branding': Type,
  'Patterns & Textiles': Grid,
  '3D & Mockups': Box,
  'Templates & UI': LayoutTemplate,
  'Audio & Beats': Music,
  'Digital Services': Briefcase,
  'Courses & Guides': BookOpen,
};

const REGION_OPTIONS: { value: 'all' | AfricaRegion; label: string }[] = [
  { value: 'all', label: 'All regions' },
  { value: 'SA', label: 'South Africa' },
  { value: 'West Africa', label: 'West Africa' },
  { value: 'East Africa', label: 'East Africa' },
  { value: 'Global Diaspora', label: 'Global Diaspora' },
];

const PAYMENT_OPTIONS: { value: PaymentFilter; label: string }[] = [
  { value: 'all', label: 'All shops' },
  { value: 'yoco_ready', label: 'Yoco Checkout Ready' },
];

const FORMAT_OPTIONS = [
  'All',
  'PDF',
  'PNG',
  'SVG',
  'Procreate',
  'Web Link',
  'Workspace',
  'UI Kit',
  'PSD',
  'WAV',
];

const INITIAL_PAGE_SIZE = 18;

export const ExploreView: React.FC<ExploreViewProps> = ({
  products,
  shops,
  currency,
  searchQuery,
  selectedCategory,
  onSelectCategory,
  onClearSearch,
  onSearchTag,
  favorites,
  onToggleFavorite,
  onQuickAdd,
  onNavigate,
}) => {
  const [sortBy, setSortBy] = useState<SortOption>('popular');
  const [priceTier, setPriceTier] = useState<PriceTier>('all');
  const [customMinInput, setCustomMinInput] = useState('');
  const [customMaxInput, setCustomMaxInput] = useState('');
  const [appliedCustomMin, setAppliedCustomMin] = useState<number | null>(null);
  const [appliedCustomMax, setAppliedCustomMax] = useState<number | null>(null);

  const [deliverableFilter, setDeliverableFilter] = useState<'all' | DeliverableType>('all');
  const [regionFilter, setRegionFilter] = useState<'all' | AfricaRegion>('all');
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>('all');
  const [onSaleOnly, setOnSaleOnly] = useState(false);
  const [personalizableOnly, setPersonalizableOnly] = useState(false);
  const [starSellerOnly, setStarSellerOnly] = useState(false);
  const [minRating, setMinRating] = useState<number>(0);
  const [formatFilter, setFormatFilter] = useState<string>('All');

  const [showDesktopSidebar, setShowDesktopSidebar] = useState(true);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(INITIAL_PAGE_SIZE);
  const sortRef = useRef<HTMLDivElement>(null);

  // Accordion states for organized facet groups
  const [openGroups, setOpenGroups] = useState({
    category: true,
    type: true,
    region: true,
    price: true,
    offers: true,
    format: true,
    payment: false,
    rating: false,
  });

  const toggleGroup = (key: keyof typeof openGroups) => {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileDrawerOpen]);

  useEffect(() => {
    if (!sortMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (sortRef.current && !sortRef.current.contains(e.target as Node)) {
        setSortMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSortMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [sortMenuOpen]);

  const shopMap = useMemo(() => new Map(shops.map((s) => [s.id, s])), [shops]);
  const activeListings = useMemo(
    () => products.filter((p) => p.status === 'active'),
    [products]
  );

  // Per-category counts so shoppers can see real inventory per category
  const categoryCounts = useMemo(() => {
    const counts = new Map<CategoryName, number>();
    CATEGORIES.forEach((cat) => counts.set(cat, 0));
    activeListings.forEach((p) => {
      counts.set('All', (counts.get('All') ?? 0) + 1);
      counts.set(p.category, (counts.get(p.category) ?? 0) + 1);
    });
    return counts;
  }, [activeListings]);

  // Top real discovery tags derived strictly from published listings
  const popularTags = useMemo(() => {
    const tagFreq = new Map<string, number>();
    activeListings.forEach((p) => {
      p.tags.forEach((t) => {
        const clean = t.trim().toLowerCase();
        if (clean.length >= 2 && clean.length <= 28) {
          tagFreq.set(clean, (tagFreq.get(clean) ?? 0) + 1);
        }
      });
    });
    return Array.from(tagFreq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([tag]) => tag);
  }, [activeListings]);

  const matchesPayment = (shop: Shop | undefined, filter: PaymentFilter): boolean => {
    if (filter === 'all') return true;
    if (!shop) return false;
    const connected = shop.connectedAccounts ?? [];
    if (connected.some((acc) => acc.enabled)) {
      return true;
    }
    return shop.acceptedPaymentMethods.some((m) => {
      const lower = m.toLowerCase();
      return lower.includes('yoco') || lower.includes('bank') || lower.includes('card');
    });
  };

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = activeListings.filter((p) => {
      const shop = shopMap.get(p.shopId);
      const effective = getEffectiveProductPrice(p, shop);

      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;

      if (deliverableFilter !== 'all') {
        const type = p.deliverableType ?? 'file_download';
        if (type !== deliverableFilter) return false;
      }

      if (regionFilter !== 'all') {
        if (!shop || shop.region !== regionFilter) return false;
      }

      if (paymentFilter !== 'all') {
        if (!matchesPayment(shop, paymentFilter)) return false;
      }

      if (starSellerOnly && !isStarSeller(shop)) return false;

      if (q) {
        const shopName = shop?.name.toLowerCase() ?? '';
        const shopLocation = shop?.location.toLowerCase() ?? '';
        const matches =
          p.title.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(q)) ||
          shopName.includes(q) ||
          shopLocation.includes(q);
        if (!matches) return false;
      }

      if (priceTier === 'under-15' && effective.unitPrice >= 15) return false;
      if (priceTier === '15-25' && (effective.unitPrice < 15 || effective.unitPrice > 25)) return false;
      if (priceTier === '25-50' && (effective.unitPrice < 25 || effective.unitPrice > 50)) return false;
      if (priceTier === 'over-50' && effective.unitPrice <= 50) return false;
      if (priceTier === 'custom') {
        if (appliedCustomMin !== null && effective.unitPrice < appliedCustomMin) return false;
        if (appliedCustomMax !== null && effective.unitPrice > appliedCustomMax) return false;
      }

      if (onSaleOnly && !effective.hasSale) return false;
      if (personalizableOnly && !p.personalizable) return false;
      if (minRating > 0 && p.rating < minRating) return false;

      if (formatFilter !== 'All') {
        const joined = p.fileFormats.join(' ').toLowerCase();
        if (formatFilter === 'Procreate') {
          if (!joined.includes('brushset') && !joined.includes('procreate')) {
            return false;
          }
        } else if (formatFilter === 'Web Link') {
          if (
            !joined.includes('link') &&
            !joined.includes('http') &&
            !joined.includes('web') &&
            p.deliverableType !== 'external_link'
          ) {
            return false;
          }
        } else if (formatFilter === 'Workspace') {
          if (!joined.includes('workspace') && !joined.includes('system')) {
            return false;
          }
        } else if (formatFilter === 'UI Kit') {
          if (!joined.includes('ui') && !joined.includes('vector') && !joined.includes('kit')) {
            return false;
          }
        } else if (!joined.includes(formatFilter.toLowerCase())) {
          return false;
        }
      }

      return true;
    });

    return [...list].sort((a, b) => {
      const aPrice = getEffectiveProductPrice(a, shopMap.get(a.shopId)).unitPrice;
      const bPrice = getEffectiveProductPrice(b, shopMap.get(b.shopId)).unitPrice;
      if (sortBy === 'price-asc') return aPrice - bPrice;
      if (sortBy === 'price-desc') return bPrice - aPrice;
      if (sortBy === 'rating') return b.rating - a.rating || b.reviewCount - a.reviewCount;
      if (sortBy === 'newest') return b.createdAt.localeCompare(a.createdAt);
      return b.favoritesCount - a.favoritesCount || b.salesCount - a.salesCount;
    });
  }, [
    activeListings,
    shopMap,
    selectedCategory,
    deliverableFilter,
    regionFilter,
    paymentFilter,
    starSellerOnly,
    searchQuery,
    priceTier,
    appliedCustomMin,
    appliedCustomMax,
    onSaleOnly,
    personalizableOnly,
    minRating,
    formatFilter,
    sortBy,
  ]);

  // Matching real user shops (never fabricated)
  const matchingShops = useMemo(() => {
    if (shops.length === 0) return [];
    const q = searchQuery.trim().toLowerCase();
    return shops
      .filter((s) => {
        if (regionFilter !== 'all' && s.region !== regionFilter) return false;
        if (paymentFilter !== 'all' && !matchesPayment(s, paymentFilter)) return false;
        if (starSellerOnly && !isStarSeller(s)) return false;
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.location.toLowerCase().includes(q) ||
          s.tagline.toLowerCase().includes(q)
        );
      })
      .slice(0, 4);
  }, [shops, searchQuery, regionFilter, paymentFilter, starSellerOnly]);

  const applyCustomPrice = (e: React.FormEvent) => {
    e.preventDefault();
    const minVal = customMinInput.trim() ? Number(customMinInput) : null;
    const maxVal = customMaxInput.trim() ? Number(customMaxInput) : null;
    if (minVal === null && maxVal === null) {
      setPriceTier('all');
      setAppliedCustomMin(null);
      setAppliedCustomMax(null);
      return;
    }
    setAppliedCustomMin(minVal !== null && !Number.isNaN(minVal) ? Math.max(0, minVal) : null);
    setAppliedCustomMax(maxVal !== null && !Number.isNaN(maxVal) ? Math.max(0, maxVal) : null);
    setPriceTier('custom');
  };

  const resetAll = () => {
    onSelectCategory('All');
    onClearSearch();
    setDeliverableFilter('all');
    setRegionFilter('all');
    setPaymentFilter('all');
    setPriceTier('all');
    setCustomMinInput('');
    setCustomMaxInput('');
    setAppliedCustomMin(null);
    setAppliedCustomMax(null);
    setOnSaleOnly(false);
    setPersonalizableOnly(false);
    setStarSellerOnly(false);
    setMinRating(0);
    setFormatFilter('All');
    setSortBy('popular');
    setVisibleCount(INITIAL_PAGE_SIZE);
  };

  // Build dynamic active filter pills (interactive clear buttons)
  const activeFilters = useMemo(() => {
    const items: { id: string; label: string; onClear: () => void }[] = [];
    if (searchQuery.trim()) {
      items.push({
        id: 'search',
        label: `Search: "${searchQuery.trim()}"`,
        onClear: onClearSearch,
      });
    }
    if (selectedCategory !== 'All') {
      items.push({
        id: 'category',
        label: `Category: ${selectedCategory}`,
        onClear: () => onSelectCategory('All'),
      });
    }
    if (deliverableFilter !== 'all') {
      const labelMap: Record<DeliverableType, string> = {
        file_download: 'Instant Files',
        external_link: 'Resource Links',
        digital_service: 'Digital Services',
      };
      items.push({
        id: 'deliverable',
        label: `Type: ${labelMap[deliverableFilter]}`,
        onClear: () => setDeliverableFilter('all'),
      });
    }
    if (regionFilter !== 'all') {
      items.push({
        id: 'region',
        label: `Region: ${regionFilter}`,
        onClear: () => setRegionFilter('all'),
      });
    }
    if (paymentFilter !== 'all') {
      const found = PAYMENT_OPTIONS.find((o) => o.value === paymentFilter);
      items.push({
        id: 'payment',
        label: `Payment: ${found?.label ?? paymentFilter}`,
        onClear: () => setPaymentFilter('all'),
      });
    }
    if (priceTier !== 'all') {
      let priceLabel = '';
      if (priceTier === 'under-15') priceLabel = 'Under $15';
      else if (priceTier === '15-25') priceLabel = '$15 to $25';
      else if (priceTier === '25-50') priceLabel = '$25 to $50';
      else if (priceTier === 'over-50') priceLabel = 'Over $50';
      else {
        const low = appliedCustomMin !== null ? `$${appliedCustomMin}` : '$0';
        const high = appliedCustomMax !== null ? `$${appliedCustomMax}` : '+';
        priceLabel = `${low} – ${high}`;
      }
      items.push({
        id: 'price',
        label: `Price: ${priceLabel}`,
        onClear: () => {
          setPriceTier('all');
          setCustomMinInput('');
          setCustomMaxInput('');
          setAppliedCustomMin(null);
          setAppliedCustomMax(null);
        },
      });
    }
    if (formatFilter !== 'All') {
      items.push({
        id: 'format',
        label: `Format: ${formatFilter}`,
        onClear: () => setFormatFilter('All'),
      });
    }
    if (onSaleOnly) {
      items.push({
        id: 'sale',
        label: 'On Sale',
        onClear: () => setOnSaleOnly(false),
      });
    }
    if (personalizableOnly) {
      items.push({
        id: 'personalizable',
        label: 'Personalizable',
        onClear: () => setPersonalizableOnly(false),
      });
    }
    if (starSellerOnly) {
      items.push({
        id: 'starseller',
        label: 'Star Seller',
        onClear: () => setStarSellerOnly(false),
      });
    }
    if (minRating > 0) {
      items.push({
        id: 'rating',
        label: `${minRating}+ Stars`,
        onClear: () => setMinRating(0),
      });
    }
    return items;
  }, [
    searchQuery,
    selectedCategory,
    deliverableFilter,
    regionFilter,
    paymentFilter,
    priceTier,
    appliedCustomMin,
    appliedCustomMax,
    formatFilter,
    onSaleOnly,
    personalizableOnly,
    starSellerOnly,
    minRating,
    onClearSearch,
    onSelectCategory,
  ]);

  const displayedProducts = filteredProducts.slice(0, visibleCount);
  const hasMore = visibleCount < filteredProducts.length;

  const renderFacetContent = () => (
    <div className="divide-y divide-[#EAEAEA]">
      {/* Category Tree */}
      <div className="pb-4">
        <button
          type="button"
          onClick={() => toggleGroup('category')}
          className="w-full flex items-center justify-between py-2 text-left text-sm font-semibold text-[#222222] cursor-pointer"
        >
          <span>Categories</span>
          {openGroups.category ? (
            <ChevronUp className="w-4 h-4 text-[#595959]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#595959]" />
          )}
        </button>
        {openGroups.category && (
          <div className="mt-1.5 space-y-0.5">
            {CATEGORIES.map((cat) => {
              const count = categoryCounts.get(cat) ?? 0;
              const isSelected = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onSelectCategory(cat)}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[13px] transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#FDEBD2] text-[#222222] font-semibold'
                      : 'text-[#4A4A4A] hover:bg-[#F5F5F5]'
                  }`}
                >
                  <span className="truncate">{cat === 'All' ? 'All categories' : cat}</span>
                  <span className="text-xs text-[#737373] tabular-nums ml-2 shrink-0">
                    ({count})
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Listing Delivery Type */}
      <div className="py-4">
        <button
          type="button"
          onClick={() => toggleGroup('type')}
          className="w-full flex items-center justify-between py-1 text-left text-sm font-semibold text-[#222222] cursor-pointer"
        >
          <span>Delivery Format</span>
          {openGroups.type ? (
            <ChevronUp className="w-4 h-4 text-[#595959]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#595959]" />
          )}
        </button>
        {openGroups.type && (
          <div className="mt-2.5 space-y-2 text-[13px] text-[#222222]">
            {(
              [
                ['all', 'All digital items'],
                ['file_download', 'Instant file downloads'],
                ['external_link', 'External resource links'],
                ['digital_service', 'Custom digital services'],
              ] as const
            ).map(([val, label]) => (
              <label key={val} className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="radio"
                  name="deliverableType"
                  checked={deliverableFilter === val}
                  onChange={() => setDeliverableFilter(val)}
                  className="accent-[#222222] w-4 h-4 cursor-pointer"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        )}
      </div>

      {/* Creator Region */}
      <div className="py-4">
        <button
          type="button"
          onClick={() => toggleGroup('region')}
          className="w-full flex items-center justify-between py-1 text-left text-sm font-semibold text-[#222222] cursor-pointer"
        >
          <span>Creator Region</span>
          {openGroups.region ? (
            <ChevronUp className="w-4 h-4 text-[#595959]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#595959]" />
          )}
        </button>
        {openGroups.region && (
          <div className="mt-2.5 space-y-2 text-[13px] text-[#222222]">
            {REGION_OPTIONS.map((opt) => (
              <label key={opt.value} className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="radio"
                  name="creatorRegion"
                  checked={regionFilter === opt.value}
                  onChange={() => setRegionFilter(opt.value)}
                  className="accent-[#222222] w-4 h-4 cursor-pointer"
                />
                <span>{opt.label}</span>
              </label>
            ))}
          </div>
        )}
      </div>

      {/* Price Range + Etsy Custom Low/High Inputs */}
      <div className="py-4">
        <button
          type="button"
          onClick={() => toggleGroup('price')}
          className="w-full flex items-center justify-between py-1 text-left text-sm font-semibold text-[#222222] cursor-pointer"
        >
          <span>Price (USD base)</span>
          {openGroups.price ? (
            <ChevronUp className="w-4 h-4 text-[#595959]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#595959]" />
          )}
        </button>
        {openGroups.price && (
          <div className="mt-2.5 space-y-2 text-[13px] text-[#222222]">
            {(
              [
                ['all', 'Any price'],
                ['under-15', 'Under $15'],
                ['15-25', '$15 to $25'],
                ['25-50', '$25 to $50'],
                ['over-50', 'Over $50'],
              ] as [PriceTier, string][]
            ).map(([tier, label]) => (
              <label key={tier} className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="radio"
                  name="priceTier"
                  checked={priceTier === tier}
                  onChange={() => setPriceTier(tier)}
                  className="accent-[#222222] w-4 h-4 cursor-pointer"
                />
                <span>{label}</span>
              </label>
            ))}

            <form onSubmit={applyCustomPrice} className="pt-2 space-y-2">
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={customMinInput}
                  onChange={(e) => setCustomMinInput(e.target.value)}
                  placeholder="Low"
                  aria-label="Minimum price"
                  className="w-full min-w-0 px-2.5 py-1.5 rounded-lg border border-[#D4D4D4] text-xs text-[#222222] bg-white focus:outline-none focus:border-[#222222] tabular-nums"
                />
                <span className="text-xs text-[#595959]">to</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={customMaxInput}
                  onChange={(e) => setCustomMaxInput(e.target.value)}
                  placeholder="High"
                  aria-label="Maximum price"
                  className="w-full min-w-0 px-2.5 py-1.5 rounded-lg border border-[#D4D4D4] text-xs text-[#222222] bg-white focus:outline-none focus:border-[#222222] tabular-nums"
                />
              </div>
              <button
                type="submit"
                className="w-full py-1.5 rounded-lg border border-[#222222] text-xs font-semibold text-[#222222] hover:bg-[#222222] hover:text-white transition-colors cursor-pointer"
              >
                Apply price range
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Special Offers & Customization */}
      <div className="py-4">
        <button
          type="button"
          onClick={() => toggleGroup('offers')}
          className="w-full flex items-center justify-between py-1 text-left text-sm font-semibold text-[#222222] cursor-pointer"
        >
          <span>Special Offers &amp; Options</span>
          {openGroups.offers ? (
            <ChevronUp className="w-4 h-4 text-[#595959]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#595959]" />
          )}
        </button>
        {openGroups.offers && (
          <div className="mt-2.5 space-y-2.5 text-[13px] text-[#222222]">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={starSellerOnly}
                onChange={(e) => setStarSellerOnly(e.target.checked)}
                className="accent-[#222222] w-4 h-4 cursor-pointer"
              />
              <span>Star Seller studios</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={onSaleOnly}
                onChange={(e) => setOnSaleOnly(e.target.checked)}
                className="accent-[#222222] w-4 h-4 cursor-pointer"
              />
              <span>On sale</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={personalizableOnly}
                onChange={(e) => setPersonalizableOnly(e.target.checked)}
                className="accent-[#222222] w-4 h-4 cursor-pointer"
              />
              <span>Personalizable / Custom brief</span>
            </label>
          </div>
        )}
      </div>

      {/* File Formats & Tools */}
      <div className="py-4">
        <button
          type="button"
          onClick={() => toggleGroup('format')}
          className="w-full flex items-center justify-between py-1 text-left text-sm font-semibold text-[#222222] cursor-pointer"
        >
          <span>File Type &amp; Tool</span>
          {openGroups.format ? (
            <ChevronUp className="w-4 h-4 text-[#595959]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#595959]" />
          )}
        </button>
        {openGroups.format && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {FORMAT_OPTIONS.map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setFormatFilter(fmt)}
                className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  formatFilter === fmt
                    ? 'bg-[#222222] text-white'
                    : 'bg-[#F4F4F4] text-[#4A4A4A] hover:bg-[#EAEAEA]'
                }`}
              >
                {fmt}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Accepted Regional Payments */}
      <div className="py-4">
        <button
          type="button"
          onClick={() => toggleGroup('payment')}
          className="w-full flex items-center justify-between py-1 text-left text-sm font-semibold text-[#222222] cursor-pointer"
        >
          <span>Shop Payment Methods</span>
          {openGroups.payment ? (
            <ChevronUp className="w-4 h-4 text-[#595959]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#595959]" />
          )}
        </button>
        {openGroups.payment && (
          <div className="mt-2.5 space-y-2 text-[13px] text-[#222222]">
            {PAYMENT_OPTIONS.map((opt) => (
              <label key={opt.value} className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentFilter === opt.value}
                  onChange={() => setPaymentFilter(opt.value)}
                  className="accent-[#222222] w-4 h-4 cursor-pointer"
                />
                <span>{opt.label}</span>
              </label>
            ))}
          </div>
        )}
      </div>

      {/* Studio Rating */}
      <div className="pt-4">
        <button
          type="button"
          onClick={() => toggleGroup('rating')}
          className="w-full flex items-center justify-between py-1 text-left text-sm font-semibold text-[#222222] cursor-pointer"
        >
          <span>Studio Rating</span>
          {openGroups.rating ? (
            <ChevronUp className="w-4 h-4 text-[#595959]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#595959]" />
          )}
        </button>
        {openGroups.rating && (
          <div className="mt-2.5 space-y-2 text-[13px] text-[#222222]">
            {[
              { val: 0, label: 'All ratings' },
              { val: 4.5, label: '4.5 stars & up' },
              { val: 4.8, label: '4.8 stars & up' },
              { val: 4.9, label: '4.9 stars & up' },
            ].map((opt) => (
              <label key={opt.val} className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="radio"
                  name="studioRating"
                  checked={minRating === opt.val}
                  onChange={() => setMinRating(opt.val)}
                  className="accent-[#222222] w-4 h-4 cursor-pointer"
                />
                <span>{opt.label}</span>
              </label>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 pt-6 pb-12 space-y-6">
      {/* Etsy-style Breadcrumb + Title Header */}
      <div className="space-y-3 border-b border-[#EAEAEA] pb-5">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[#595959]">
          <button
            type="button"
            onClick={() => onNavigate({ type: 'home' })}
            className="hover:text-[#222222] hover:underline cursor-pointer"
          >
            Home
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-[#999999]" />
          <button
            type="button"
            onClick={() => onSelectCategory('All')}
            className={`hover:text-[#222222] hover:underline cursor-pointer ${
              selectedCategory === 'All' && !searchQuery.trim() ? 'text-[#222222] font-medium' : ''
            }`}
          >
            Explore
          </button>
          {selectedCategory !== 'All' && (
            <>
              <ChevronRight className="w-3.5 h-3.5 text-[#999999]" />
              <span className="text-[#222222] font-medium">{selectedCategory}</span>
            </>
          )}
        </nav>

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-display text-3xl sm:text-[34px] font-semibold text-[#222222] leading-tight [text-wrap:balance]">
              {searchQuery.trim()
                ? `Results for "${searchQuery.trim()}"`
                : selectedCategory === 'All'
                ? 'Explore Afro Digitals'
                : selectedCategory}
            </h1>
            <p className="text-sm text-[#595959]">
              <span className="tabular-nums font-medium text-[#222222]">
                {filteredProducts.length}{' '}
                {filteredProducts.length === 1 ? 'listing' : 'listings'}
              </span>
              {' · '}
              <span>
                Files, resource links, and creative services from independent African studios
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* Etsy-style Control Strip: All Filters Trigger + Quick Type Tabs + Sort */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 lg:pb-0">
          {/* Mobile Drawer Button */}
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className="lg:hidden inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#222222] bg-white text-xs font-semibold text-[#222222] hover:bg-[#F4F4F4] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>All Filters</span>
            {activeFilters.length > 0 && (
              <span className="tabular-nums text-[#F1641E]">({activeFilters.length})</span>
            )}
          </button>

          {/* Desktop Sidebar Toggle */}
          <button
            type="button"
            onClick={() => setShowDesktopSidebar((v) => !v)}
            className="hidden lg:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#222222] bg-white text-xs font-semibold text-[#222222] hover:bg-[#F4F4F4] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{showDesktopSidebar ? 'Hide Filters' : 'All Filters'}</span>
            {activeFilters.length > 0 && (
              <span className="tabular-nums text-[#F1641E]">({activeFilters.length})</span>
            )}
          </button>

          {/* Quick Interactive Delivery / Offer Tabs */}
          {(
            [
              ['all', 'All'],
              ['file_download', 'Instant Files'],
              ['external_link', 'Resource Links'],
              ['digital_service', 'Digital Services'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setDeliverableFilter(val)}
              className={`px-3.5 py-2 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                deliverableFilter === val
                  ? 'bg-[#222222] text-white border-[#222222]'
                  : 'bg-white text-[#222222] border-[#D4D4D4] hover:border-[#222222]'
              }`}
            >
              {label}
            </button>
          ))}

          <button
            type="button"
            onClick={() => setStarSellerOnly((v) => !v)}
            className={`inline-flex items-center gap-1 px-3.5 py-2 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              starSellerOnly
                ? 'bg-[#6F42C1]/10 text-[#6F42C1] border-[#6F42C1]'
                : 'bg-white text-[#222222] border-[#D4D4D4] hover:border-[#222222]'
            }`}
          >
            <BadgeCheck className="w-3.5 h-3.5" />
            <span>Star Seller</span>
          </button>

          <button
            type="button"
            onClick={() => setOnSaleOnly((v) => !v)}
            className={`px-3.5 py-2 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              onSaleOnly
                ? 'bg-[#FDEBD2] text-[#222222] border-[#222222]'
                : 'bg-white text-[#222222] border-[#D4D4D4] hover:border-[#222222]'
            }`}
          >
            On Sale
          </button>

          <button
            type="button"
            onClick={() => setPersonalizableOnly((v) => !v)}
            className={`px-3.5 py-2 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              personalizableOnly
                ? 'bg-[#FDEBD2] text-[#222222] border-[#222222]'
                : 'bg-white text-[#222222] border-[#D4D4D4] hover:border-[#222222]'
            }`}
          >
            Personalizable
          </button>
        </div>

        {/* Etsy Custom Sort Trigger & Popover */}
        <div ref={sortRef} className="relative flex items-center justify-end shrink-0">
          <button
            type="button"
            aria-expanded={sortMenuOpen}
            onClick={() => setSortMenuOpen((o) => !o)}
            className={`inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-full border text-xs transition-all whitespace-nowrap cursor-pointer ${
              sortBy !== 'popular' || sortMenuOpen
                ? 'bg-[#FAF8F5] border-[#222222] font-semibold text-[#222222]'
                : 'bg-white border-[#D4D4D4] hover:border-[#222222] font-medium text-[#222222]'
            }`}
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-[#595959]" />
            <span>
              Sort:{' '}
              {sortBy === 'popular'
                ? 'Relevancy'
                : sortBy === 'newest'
                ? 'Newest'
                : sortBy === 'rating'
                ? 'Top rated'
                : sortBy === 'price-asc'
                ? 'Lowest price'
                : 'Highest price'}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-[#595959] transition-transform ${
                sortMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {sortMenuOpen && (
            <>
              <div
                className="sm:hidden fixed inset-0 z-40 bg-black/40 backdrop-blur-[1px]"
                onClick={() => setSortMenuOpen(false)}
                aria-hidden="true"
              />
              <div
                role="menu"
                aria-label="Sort catalog results"
                className="fixed bottom-0 inset-x-0 z-50 sm:absolute sm:bottom-auto sm:top-full sm:right-0 sm:left-auto sm:mt-2 sm:w-[230px] bg-white rounded-t-3xl sm:rounded-2xl border border-[#E5E5E5] shadow-2xl p-2 sm:py-1.5"
              >
                <div className="sm:hidden flex items-center justify-between px-3 py-2 border-b border-[#F2F2F2] mb-1">
                  <span className="text-sm font-bold text-[#222222]">Sort listings</span>
                  <button
                    type="button"
                    onClick={() => setSortMenuOpen(false)}
                    aria-label="Close sort options"
                    className="w-8 h-8 rounded-full hover:bg-[#F4F4F4] flex items-center justify-center text-[#595959] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {(
                  [
                    ['popular', 'Relevancy & Popular'],
                    ['newest', 'Most Recent'],
                    ['rating', 'Highest Rated'],
                    ['price-asc', 'Price: Low to High'],
                    ['price-desc', 'Price: High to Low'],
                  ] as [SortOption, string][]
                ).map(([val, label]) => {
                  const selected = sortBy === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      role="menuitemradio"
                      aria-checked={selected}
                      onClick={() => {
                        setSortBy(val);
                        setSortMenuOpen(false);
                      }}
                      className={`w-full px-3.5 py-2.5 rounded-xl text-[13px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#FFF6EE] text-[#222222] font-semibold'
                          : 'text-[#333333] hover:bg-[#FAF8F5]'
                      }`}
                    >
                      <span>{label}</span>
                      {selected && <Check className="w-4 h-4 text-[#F1641E] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Popular Search Tags derived strictly from real catalog tags */}
      {popularTags.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
          <span className="text-xs font-medium text-[#595959] whitespace-nowrap shrink-0">
            Popular tags:
          </span>
          {popularTags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => onSearchTag?.(tag)}
              className={`px-3 py-1 rounded-full text-xs border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                searchQuery.trim().toLowerCase() === tag
                  ? 'bg-[#222222] text-white border-[#222222] font-semibold'
                  : 'bg-[#FAFAFA] text-[#4A4A4A] border-[#E5E5E5] hover:border-[#222222]'
              }`}
            >
              {tag}
            </button>
          ))}
        </div>
      )}

      {/* Dynamic Active Filter Dismissible Strip */}
      {activeFilters.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {activeFilters.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={f.onClear}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F4F4F4] hover:bg-[#EAEAEA] text-xs font-medium text-[#222222] transition-colors cursor-pointer"
            >
              <span>{f.label}</span>
              <X className="w-3.5 h-3.5 text-[#595959]" />
            </button>
          ))}
          <button
            type="button"
            onClick={resetAll}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#F1641E] hover:underline cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Clear all</span>
          </button>
        </div>
      )}

      {/* Main Etsy 2-Column Refinement Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {showDesktopSidebar && (
          <aside
            aria-label="Catalog filters"
            className="hidden lg:block lg:col-span-3 sticky top-32 pr-2"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#EAEAEA] mb-2">
              <h2 className="text-xs font-semibold text-[#595959]">Refine Results</h2>
              {activeFilters.length > 0 && (
                <button
                  type="button"
                  onClick={resetAll}
                  className="text-xs font-semibold text-[#F1641E] hover:underline cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
            {renderFacetContent()}
          </aside>
        )}

        <div className={showDesktopSidebar ? 'lg:col-span-9 space-y-10' : 'lg:col-span-12 space-y-10'}>
          {/* Related Independent Shops Strip (only appears if real shops exist) */}
          {matchingShops.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#222222]">
                  Matching Independent Studios
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate({ type: 'shops' })}
                  className="text-xs font-semibold text-[#F1641E] hover:underline cursor-pointer"
                >
                  View all shops
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                {matchingShops.map((shop) => {
                  const star = isStarSeller(shop);
                  const sale = isShopSaleActive(shop);
                  return (
                    <button
                      key={shop.id}
                      type="button"
                      onClick={() => onNavigate({ type: 'shop', shopId: shop.id })}
                      className="p-3.5 rounded-xl bg-white border border-[#E5E5E5] hover:border-[#222222] text-left transition-colors flex flex-col justify-between gap-2 cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#222222] truncate">{shop.name}</p>
                          {(star || sale) && (
                            <p className="text-[11px] font-medium truncate mt-0.5">
                              {star && (
                                <span className="inline-flex items-center gap-0.5 text-[#6F42C1]">
                                  <BadgeCheck className="w-3 h-3" /> Star Seller
                                </span>
                              )}
                              {star && sale ? ' · ' : ''}
                              {sale && (
                                <span className="text-[#1F5E45]">
                                  {shop.saleDiscountPercent}% off
                                </span>
                              )}
                            </p>
                          )}
                        </div>
                        <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#222222] tabular-nums shrink-0">
                          {shop.rating.toFixed(1)}
                          <Star className="w-3 h-3 fill-[#222222] text-[#222222]" />
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-[#595959] truncate">
                        <MapPin className="w-3.5 h-3.5 shrink-0 text-[#F1641E]" />
                        <span className="truncate">{shop.location || shop.region}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Product Grid or Organized Empty / Zero-Match State */}
          {filteredProducts.length === 0 ? (
            <div className="space-y-10">
              <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-2xl p-10 sm:p-14 text-center space-y-4">
                <div className="w-12 h-12 rounded-full bg-[#FDEBD2] text-[#F1641E] flex items-center justify-center mx-auto">
                  {products.length === 0 ? (
                    <Store className="w-6 h-6" />
                  ) : (
                    <Sparkles className="w-6 h-6" />
                  )}
                </div>
                <div className="space-y-1.5 max-w-md mx-auto">
                  <h2 className="font-display text-2xl font-semibold text-[#222222]">
                    {products.length === 0
                      ? selectedCategory === 'All'
                        ? 'No digital listings published yet'
                        : `No ${selectedCategory} listings published yet`
                      : 'No listings matched these filters'}
                  </h2>
                  <p className="text-sm text-[#595959] leading-relaxed">
                    {products.length === 0
                      ? 'Independent creators across South, East, and West Africa can open a shop in minutes to list downloadable files, resource links, and creative services.'
                      : 'Try removing one or more filters or switching categories to broaden your search.'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  {products.length === 0 ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onNavigate({ type: 'sell' })}
                        className="px-6 py-2.5 rounded-full bg-[#F1641E] hover:bg-[#D9531E] text-white text-sm font-semibold transition-colors cursor-pointer"
                      >
                        Open Your Shop &amp; Publish
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate({ type: 'shops' })}
                        className="px-5 py-2.5 rounded-full border border-[#222222] bg-white hover:bg-[#F7F7F7] text-sm font-semibold text-[#222222] transition-colors cursor-pointer"
                      >
                        Browse Shops Directory
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={resetAll}
                      className="px-6 py-2.5 rounded-full bg-[#F1641E] hover:bg-[#D9531E] text-white text-sm font-semibold transition-colors cursor-pointer"
                    >
                      Clear All Filters
                    </button>
                  )}
                </div>
              </div>

              {/* Clean Category Directory (Zero Fake Products) */}
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-[#EAEAEA] pb-2.5">
                  <h2 className="font-display text-xl font-semibold text-[#222222]">
                    Explore by creative category
                  </h2>
                  <span className="text-xs text-[#595959] tabular-nums">
                    {CATEGORY_SHOWCASES.length} departments
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {CATEGORY_SHOWCASES.map((cat) => {
                    const Icon = CATEGORY_ICONS[cat.name];
                    const count = categoryCounts.get(cat.name) ?? 0;
                    const isSelected = selectedCategory === cat.name;
                    return (
                      <button
                        key={cat.name}
                        type="button"
                        onClick={() => onSelectCategory(cat.name)}
                        className={`flex items-center justify-between gap-3 p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#FAF3E8] border-[#222222]'
                            : 'bg-white border-[#E5E5E5] hover:border-[#222222]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-9 h-9 rounded-lg bg-[#FAF3E8] text-[#F1641E] flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#222222] truncate">
                              {cat.name}
                            </p>
                            <p className="text-xs text-[#595959] truncate">{cat.subtitle}</p>
                          </div>
                        </div>
                        <span className="text-xs text-[#737373] tabular-nums shrink-0">
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-8">
              <div
                className={`grid grid-cols-1 sm:grid-cols-2 ${
                  showDesktopSidebar ? 'xl:grid-cols-3' : 'lg:grid-cols-3 xl:grid-cols-4'
                } gap-x-5 gap-y-8`}
              >
                {displayedProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    shop={shopMap.get(product.shopId)}
                    currency={currency}
                    isFavorite={favorites.includes(product.id)}
                    onToggleFavorite={onToggleFavorite}
                    onOpenProduct={(id) => onNavigate({ type: 'product', productId: id })}
                    onOpenShop={(shopId) => onNavigate({ type: 'shop', shopId })}
                    onQuickAdd={onQuickAdd}
                  />
                ))}
              </div>

              {hasMore && (
                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((prev) => prev + INITIAL_PAGE_SIZE)}
                    className="px-7 py-2.5 rounded-full border border-[#222222] bg-white hover:bg-[#222222] hover:text-white text-sm font-semibold text-[#222222] transition-colors cursor-pointer"
                  >
                    Show more listings ({filteredProducts.length - visibleCount} remaining)
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Mobile / Tablet Slide-Over "All Filters" Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/45"
            onClick={() => setMobileDrawerOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Filter listings"
            className="relative z-10 w-full max-w-sm bg-white h-full flex flex-col shadow-2xl"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#EAEAEA]">
              <h2 className="font-display text-lg font-semibold text-[#222222]">Filters</h2>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Close filters"
                className="p-2 rounded-full hover:bg-[#F4F4F4] text-[#222222] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-3">{renderFacetContent()}</div>

            <div className="px-5 py-3.5 border-t border-[#EAEAEA] bg-white flex items-center gap-3">
              <button
                type="button"
                onClick={resetAll}
                className="px-4 py-2.5 rounded-full border border-[#D4D4D4] text-xs font-semibold text-[#222222] hover:border-[#222222] cursor-pointer"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="flex-1 py-2.5 rounded-full bg-[#222222] text-white text-xs font-semibold hover:bg-[#3A3A3A] cursor-pointer tabular-nums"
              >
                Show {filteredProducts.length}{' '}
                {filteredProducts.length === 1 ? 'listing' : 'listings'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
