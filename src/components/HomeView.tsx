import React, { useState } from 'react';
import {
  ArrowRight,
  ArrowUpDown,
  BookOpen,
  Box,
  Briefcase,
  Brush,
  ChevronDown,
  Frame,
  Grid,
  LayoutTemplate,
  Music,
  SlidersHorizontal,
  Store,
  Type,
} from 'lucide-react';
import { CATEGORY_SHOWCASES } from '../data/marketplaceData';
import {
  AppView,
  CategoryName,
  CurrencyCode,
  DeliverableType,
  Product,
  Shop,
} from '../types/marketplace';
import { getEffectiveProductPrice } from '../utils/marketplaceHelpers';
import { ProductCard } from './ProductCard';

interface HomeViewProps {
  products: Product[];
  shops: Shop[];
  currency: CurrencyCode;
  selectedCategory: CategoryName;
  searchQuery: string;
  favorites: string[];
  followedShopIds?: string[];
  recentlyViewedIds: string[];
  onToggleFavorite: (productId: string) => void;
  onQuickAdd: (product: Product) => void;
  onNavigate: (view: AppView) => void;
  onSelectCategory: (cat: CategoryName) => void;
}

type SortOption = 'newest' | 'top_rated' | 'price_asc' | 'price_desc';

const FORMAT_OPTIONS: {
  id: 'all' | DeliverableType;
  label: string;
}[] = [
  { id: 'all', label: 'All formats' },
  { id: 'file_download', label: 'Instant downloads' },
  { id: 'external_link', label: 'Resource links' },
  { id: 'digital_service', label: 'Creative services' },
];

const SORT_OPTIONS: { id: SortOption; label: string }[] = [
  { id: 'newest', label: 'Newest' },
  { id: 'top_rated', label: 'Top rated' },
  { id: 'price_asc', label: 'Price: Low to High' },
  { id: 'price_desc', label: 'Price: High to Low' },
];

const SHOWCASE_ICONS: Record<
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

export const HomeView: React.FC<HomeViewProps> = ({
  products,
  shops,
  currency,
  selectedCategory,
  searchQuery,
  favorites,
  followedShopIds = [],
  recentlyViewedIds,
  onToggleFavorite,
  onQuickAdd,
  onNavigate,
  onSelectCategory,
}) => {
  const [deliverableFilter, setDeliverableFilter] = useState<'all' | DeliverableType>('all');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [feedMode, setFeedMode] = useState<'discover' | 'following'>('discover');

  const shopMap = new Map(shops.map((s) => [s.id, s]));

  const filteredProducts = products.filter((p) => {
    if (p.status !== 'active') return false;
    if (feedMode === 'following' && !followedShopIds.includes(p.shopId)) return false;
    const catMatch = selectedCategory === 'All' || p.category === selectedCategory;
    const typeMatch =
      deliverableFilter === 'all' || (p.deliverableType ?? 'file_download') === deliverableFilter;
    const q = searchQuery.trim().toLowerCase();
    const queryMatch =
      !q ||
      p.title.toLowerCase().includes(q) ||
      p.tags.some((t) => t.toLowerCase().includes(q)) ||
      p.category.toLowerCase().includes(q);
    return catMatch && typeMatch && queryMatch;
  });

  const activeProducts = [...filteredProducts].sort((a, b) => {
    if (sortBy === 'top_rated') {
      return b.rating - a.rating || b.salesCount - a.salesCount;
    }
    if (sortBy === 'price_asc' || sortBy === 'price_desc') {
      const priceA = getEffectiveProductPrice(a, shopMap.get(a.shopId), { currency }).unitPrice;
      const priceB = getEffectiveProductPrice(b, shopMap.get(b.shopId), { currency }).unitPrice;
      return sortBy === 'price_asc' ? priceA - priceB : priceB - priceA;
    }
    return b.createdAt.localeCompare(a.createdAt);
  });

  const recentlyViewed = recentlyViewedIds
    .map((id) => products.find((p) => p.id === id && p.status === 'active'))
    .filter((p): p is Product => Boolean(p))
    .slice(0, 4);

  const hasCustomFilterOrSort = deliverableFilter !== 'all' || sortBy !== 'newest';

  const headingText =
    feedMode === 'following'
      ? 'Studios you follow'
      : selectedCategory === 'All' && !searchQuery.trim()
      ? 'Fresh from studios'
      : selectedCategory === 'All'
      ? 'Matching creations'
      : selectedCategory;

  return (
    <div className="space-y-10 pt-2 sm:pt-4">
      <section className="max-w-[1360px] mx-auto px-4 sm:px-6 space-y-5">
        {/* Single-Row Department Tabs */}
        <div className="border-b border-[#EFEFEF]">
          <div
            role="tablist"
            aria-label="Browse digital departments"
            className="flex items-center gap-5 sm:gap-6 overflow-x-auto no-scrollbar -mb-px"
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedCategory === 'All'}
              onClick={() => onSelectCategory('All')}
              className={`py-2.5 text-[13px] font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === 'All'
                  ? 'border-[#222222] text-[#222222]'
                  : 'border-transparent text-[#595959] hover:text-[#222222]'
              }`}
            >
              All Departments
            </button>
            {CATEGORY_SHOWCASES.map((cat) => {
              const Icon = SHOWCASE_ICONS[cat.name];
              const active = selectedCategory === cat.name;
              return (
                <button
                  key={cat.name}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onSelectCategory(cat.name)}
                  className={`inline-flex items-center gap-1.5 py-2.5 text-[13px] font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-[#F1641E] text-[#222222] font-semibold'
                      : 'border-transparent text-[#595959] hover:text-[#222222]'
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 ${active ? 'text-[#F1641E]' : 'text-[#767676]'}`}
                  />
                  <span>{cat.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Editorial Header + Single-Row Segmented Switch, Format & Sort Pills */}
        <div className="space-y-3.5">
          <div className="flex items-baseline justify-between gap-3">
            <h1 className="font-display text-[25px] sm:text-[32px] font-bold sm:font-semibold text-[#222222] leading-tight tracking-tight">
              {headingText}
            </h1>
            <button
              type="button"
              onClick={() => onNavigate({ type: 'explore' })}
              className="inline-flex items-center gap-1 text-[13.5px] font-semibold text-[#D96B27] hover:text-[#F1641E] hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Explore all</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex-1 min-w-0 flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
              {/* Discover / Following Segmented Capsule */}
              <div
                role="tablist"
                aria-label="Feed view"
                className="inline-flex items-center p-1 rounded-full bg-[#F3F2F0] shrink-0"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={feedMode === 'discover'}
                  onClick={() => setFeedMode('discover')}
                  className={`px-3.5 py-1.5 rounded-full text-[13px] leading-none transition-all whitespace-nowrap cursor-pointer ${
                    feedMode === 'discover'
                      ? 'bg-white text-[#1C1917] font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                      : 'text-[#57534E] font-medium hover:text-[#1C1917]'
                  }`}
                >
                  Discover
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={feedMode === 'following'}
                  onClick={() => setFeedMode('following')}
                  className={`px-3.5 py-1.5 rounded-full text-[13px] leading-none transition-all whitespace-nowrap cursor-pointer ${
                    feedMode === 'following'
                      ? 'bg-white text-[#1C1917] font-semibold shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                      : 'text-[#57534E] font-medium hover:text-[#1C1917]'
                  }`}
                >
                  Following
                </button>
              </div>

              <span className="h-5 w-px bg-[#E5E3DE] shrink-0" aria-hidden="true" />

              {/* Format Filter Pill */}
              <div className="relative inline-flex items-center gap-1.5 h-9 rounded-full border border-[#E2DFD9] hover:border-[#222222] bg-white px-3 shrink-0 transition-colors cursor-pointer">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#1C1917] shrink-0 pointer-events-none" />
                <span className="text-[13px] font-medium text-[#1C1917] whitespace-nowrap pointer-events-none">
                  {FORMAT_OPTIONS.find((opt) => opt.id === deliverableFilter)?.label ?? 'All formats'}
                </span>
                <select
                  aria-label="Filter by format"
                  value={deliverableFilter}
                  onChange={(e) => setDeliverableFilter(e.target.value as 'all' | DeliverableType)}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                >
                  {FORMAT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {hasCustomFilterOrSort && (
                <button
                  type="button"
                  onClick={() => {
                    setDeliverableFilter('all');
                    setSortBy('newest');
                  }}
                  className="text-xs font-semibold text-[#D96B27] hover:underline px-2 py-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  Reset
                </button>
              )}
            </div>

            {/* Pinned Sort Pill */}
            <div className="relative inline-flex items-center gap-1.5 h-9 rounded-full border border-[#E2DFD9] hover:border-[#222222] bg-white px-3 shrink-0 transition-colors cursor-pointer">
              <ArrowUpDown className="w-3.5 h-3.5 text-[#1C1917] shrink-0 pointer-events-none" />
              <span className="text-[13px] font-medium text-[#1C1917] whitespace-nowrap pointer-events-none">
                {SORT_OPTIONS.find((opt) => opt.id === sortBy)?.label ?? 'Newest'}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[#57534E] shrink-0 pointer-events-none" />
              <select
                aria-label="Sort listings"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Product Grid or Minimal Empty State (Zero Demo Cards or Promo Banners) */}
        {activeProducts.length === 0 ? (
          <div className="py-14 px-4 text-center space-y-3 border border-[#EFEFEF] rounded-2xl bg-[#FAFAFA]">
            <div className="w-11 h-11 rounded-full bg-[#F4F3F0] text-[#595959] flex items-center justify-center mx-auto">
              <Store className="w-5 h-5" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <h2 className="font-display text-lg sm:text-xl font-semibold text-[#222222]">
                {feedMode === 'following'
                  ? 'No updates from followed studios yet'
                  : products.length === 0
                  ? 'No listings published yet'
                  : 'No active listings matched this filter'}
              </h2>
              <p className="text-xs sm:text-sm text-[#595959]">
                {feedMode === 'following'
                  ? 'Follow creator studios to see their newly published files, links, and services here.'
                  : products.length === 0
                  ? 'Published digital files, resource links, and studio services will appear here.'
                  : 'Try switching departments or resetting filters above.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              {feedMode === 'following' ? (
                <button
                  type="button"
                  onClick={() => onNavigate({ type: 'shops' })}
                  className="px-5 py-2 rounded-full bg-[#222222] hover:bg-black text-white text-xs font-semibold cursor-pointer"
                >
                  Discover Studios
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate({ type: 'sell' })}
                  className="px-5 py-2 rounded-full bg-[#F1641E] hover:bg-[#D9531E] text-white text-xs font-semibold cursor-pointer"
                >
                  Publish a Listing
                </button>
              )}
              {(selectedCategory !== 'All' ||
                deliverableFilter !== 'all' ||
                feedMode === 'following') && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectCategory('All');
                    setDeliverableFilter('all');
                    setSortBy('newest');
                    setFeedMode('discover');
                  }}
                  className="px-4 py-2 rounded-full border border-[#D4D4D4] bg-white text-xs font-semibold text-[#222222] hover:border-[#222222] cursor-pointer"
                >
                  Reset Filters
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-5 gap-y-8">
            {activeProducts.map((product) => (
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
        )}
      </section>

      {recentlyViewed.length > 0 && (
        <section className="max-w-[1360px] mx-auto px-4 sm:px-6 space-y-5">
          <h2 className="font-display text-2xl font-semibold text-[#222222]">
            Recently viewed
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {recentlyViewed.map((product) => (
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
        </section>
      )}

      <section className="bg-[#FDEBD2]/55 border-y border-[#F3DFC1]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-12 space-y-8 text-center">
          <div className="space-y-2 max-w-2xl mx-auto">
            <h2 className="font-display text-3xl font-semibold text-[#222222]">
              What is Afro Digitals?
            </h2>
            <p className="text-sm text-[#4A4A4A]">
              A creative marketplace built for South, East, West Africa and the global diaspora.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 text-left">
            <div className="space-y-2">
              <h3 className="font-display text-xl font-semibold text-[#222222]">
                Yoco Checkout &amp; Local Banks
              </h3>
              <p className="text-sm text-[#4A4A4A] leading-relaxed">
                Creators link their Yoco account and local bank to accept cards and instant EFT with a transparent 1% platform commission.
              </p>
            </div>
            <div className="space-y-2">
              <h3 className="font-display text-xl font-semibold text-[#222222]">
                Discoverable Independent Shops
              </h3>
              <p className="text-sm text-[#4A4A4A] leading-relaxed">
                Every shop and listing gets live cloud persistence, Schema.org search metadata, and a direct shareable storefront link.
              </p>
            </div>
            <div className="space-y-2">
              <h3 className="font-display text-xl font-semibold text-[#222222]">
                Files, Links &amp; Digital Services
              </h3>
              <p className="text-sm text-[#4A4A4A] leading-relaxed">
                Publish downloadable asset packs, verified interactive resource links, or custom creative services directly from your shop studio.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
