import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BookOpen,
  Box,
  Briefcase,
  Brush,
  ChevronDown,
  Clock,
  Frame,
  Grid,
  Heart,
  LayoutTemplate,
  LogOut,
  Menu,
  MessageCircle,
  Music,
  PackageCheck,
  Search,
  ShoppingBag,
  Store,
  Type,
  User,
  Video,
  X,
} from 'lucide-react';
import { CATEGORY_SHOWCASES } from '../data/marketplaceData';
import {
  AppView,
  CategoryName,
  CurrencyCode,
  NotificationItem,
  Product,
  Shop,
} from '../types/marketplace';
import { CURRENCIES, formatCurrency } from '../utils/currency';
import { getEffectiveProductPrice } from '../utils/marketplaceHelpers';
import { BrandLogo } from './BrandLogo';

interface HeaderProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSubmitSearch: (q: string) => void;
  selectedCategory: CategoryName;
  onSelectCategory: (cat: CategoryName) => void;
  products: Product[];
  shops: Shop[];
  currency: CurrencyCode;
  onCurrencyChange: (c: CurrencyCode) => void;
  favoritesCount: number;
  cartCount: number;
  notifications: NotificationItem[];
  unreadNotificationsCount: number;
  onMarkNotificationsRead: () => void;
  onOpenCart: () => void;
  userEmail?: string | null;
  userDisplayName?: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenAppMenu: () => void;
}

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

const QUICK_NAV_CATEGORIES: Exclude<CategoryName, 'All'>[] = [
  'Wall Art & Prints',
  'Procreate & Brushes',
  'Fonts & Branding',
  'Templates & UI',
  'Digital Services',
];

export const Header: React.FC<HeaderProps> = ({
  currentView,
  onNavigate,
  searchQuery,
  onSearchChange,
  onSubmitSearch,
  selectedCategory,
  onSelectCategory,
  products,
  shops,
  currency,
  onCurrencyChange,
  favoritesCount,
  cartCount,
  unreadNotificationsCount,
  onMarkNotificationsRead,
  onOpenCart,
  userEmail,
  userDisplayName,
  onSignIn,
  onSignOut,
  onOpenAppMenu,
}) => {
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('afro_digitals_recent_searches_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.filter((x): x is string => typeof x === 'string').slice(0, 5);
        }
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });

  const recordRecentSearch = (term: string) => {
    const clean = term.trim();
    if (clean.length < 2) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((t) => t.toLowerCase() !== clean.toLowerCase())].slice(
        0,
        5
      );
      try {
        window.localStorage.setItem('afro_digitals_recent_searches_v1', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const clearRecentSearches = () => {
    setRecentSearches([]);
    try {
      window.localStorage.removeItem('afro_digitals_recent_searches_v1');
    } catch {
      // ignore storage errors
    }
  };

  const accountRef = useRef<HTMLDivElement>(null);
  const categoriesRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (accountRef.current && !accountRef.current.contains(target)) {
        setAccountMenuOpen(false);
      }
      if (categoriesRef.current && !categoriesRef.current.contains(target)) {
        setCategoriesOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAccountMenuOpen(false);
        setCategoriesOpen(false);
        setSearchFocused(false);
      }
      const targetEl = e.target as HTMLElement | null;
      const isTyping =
        targetEl &&
        (targetEl.tagName === 'INPUT' ||
          targetEl.tagName === 'TEXTAREA' ||
          targetEl.tagName === 'SELECT' ||
          targetEl.isContentEditable);
      if (e.key === '/' && !isTyping) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const shopMap = useMemo(() => new Map(shops.map((s) => [s.id, s])), [shops]);

  const suggestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { matchingProducts: [], matchingShops: [] };
    const matchingProducts = products
      .filter(
        (p) =>
          p.status === 'active' &&
          (p.title.toLowerCase().includes(q) ||
            p.tags.some((t) => t.toLowerCase().includes(q)) ||
            p.category.toLowerCase().includes(q))
      )
      .slice(0, 5);
    const matchingShops = shops
      .filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.location.toLowerCase().includes(q)
      )
      .slice(0, 3);
    return { matchingProducts, matchingShops };
  }, [searchQuery, products, shops]);

  const showSuggestions =
    searchFocused &&
    searchQuery.trim().length > 0 &&
    (suggestions.matchingProducts.length > 0 || suggestions.matchingShops.length > 0);

  const userInitial = (userDisplayName || userEmail || 'A').charAt(0).toUpperCase();

  const handleCategoryPick = (cat: CategoryName) => {
    setCategoriesOpen(false);
    onSelectCategory(cat);
    onNavigate({ type: 'explore' });
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#E1E3DF]">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6">
        {/* Primary Global Bar */}
        <div className="h-14 md:h-[68px] flex items-center justify-between gap-3 md:gap-5">
          {/* Left: Brand Logo + Categories Trigger */}
          <div className="flex items-center gap-3 md:gap-4 shrink-0" ref={categoriesRef}>
            <button
              type="button"
              onClick={() => {
                onSelectCategory('All');
                onNavigate({ type: 'home' });
              }}
              className="inline-flex items-center gap-2 text-[#F1641E] hover:text-[#D9531E] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F1641E]"
            >
              <BrandLogo size="sm" className="md:w-8 md:h-8" />
              <span className="font-display text-xl md:text-[26px] font-semibold tracking-tight leading-none">
                Afro Digitals
              </span>
            </button>

            {/* Categories Dropdown Button (Desktop) */}
            <div className="relative hidden md:block">
              <button
                type="button"
                onClick={() => setCategoriesOpen((v) => !v)}
                aria-expanded={categoriesOpen}
                aria-haspopup="menu"
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  categoriesOpen
                    ? 'bg-[#F4F4F4] text-[#222222]'
                    : 'text-[#222222] hover:bg-[#F4F4F4]'
                }`}
              >
                <Menu className="w-4 h-4" />
                <span>Categories</span>
              </button>

              {categoriesOpen && (
                <div
                  role="menu"
                  aria-label="Marketplace categories"
                  className="absolute left-0 top-full mt-2 w-[480px] bg-white border border-[#E1E3DF] rounded-2xl shadow-2xl p-4 z-50"
                >
                  <div className="grid grid-cols-2 gap-1.5">
                    {CATEGORY_SHOWCASES.map((cat) => {
                      const Icon = CATEGORY_ICONS[cat.name];
                      const active = selectedCategory === cat.name && currentView.type === 'explore';
                      return (
                        <button
                          key={cat.name}
                          type="button"
                          role="menuitem"
                          onClick={() => handleCategoryPick(cat.name)}
                          className={`flex items-center gap-3 p-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#FDEBD2] text-[#222222]'
                              : 'hover:bg-[#F4F4F4] text-[#222222]'
                          }`}
                        >
                          <span className="w-8 h-8 rounded-lg bg-[#FAF3E8] text-[#F1641E] flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-[13px] font-semibold truncate">{cat.name}</p>
                            <p className="text-[11px] text-[#595959] truncate">{cat.subtitle}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-3 pt-3 border-t border-[#EFEFEF] flex items-center justify-between gap-3 px-1">
                    <button
                      type="button"
                      onClick={() => handleCategoryPick('All')}
                      className="text-xs font-semibold text-[#F1641E] hover:underline cursor-pointer"
                    >
                      Explore all digital listings
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCategoriesOpen(false);
                        onNavigate({ type: 'shops' });
                      }}
                      className="text-xs font-semibold text-[#222222] hover:underline cursor-pointer"
                    >
                      Browse Independent Shops
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Center: Wide Pill Search Bar (Desktop) */}
          <div className="hidden md:block relative flex-1 min-w-0">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setSearchFocused(false);
                recordRecentSearch(searchQuery);
                onSubmitSearch(searchQuery);
              }}
              className="flex items-center bg-[#F4F4F4] focus-within:bg-white border-2 border-[#222222] rounded-full pl-5 pr-1 py-0.5 transition-colors"
            >
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 160)}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search for digital art, brushes, links, services, or shops"
                className="w-full py-2 text-sm text-[#222222] placeholder:text-[#595959] bg-transparent focus:outline-none"
                aria-label="Search Afro Digitals marketplace"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Clear search"
                  className="p-1.5 text-[#595959] hover:text-[#222222] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="submit"
                aria-label="Search"
                className="w-9 h-9 rounded-full bg-[#F1641E] hover:bg-[#D9531E] text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer"
              >
                <Search className="w-4 h-4" />
              </button>
            </form>

            {showSuggestions && (
              <div className="absolute left-2 right-2 top-full mt-1.5 bg-white border border-[#E1E3DF] rounded-2xl shadow-xl z-50 p-2">
                {suggestions.matchingProducts.map((p) => {
                  const priced = getEffectiveProductPrice(p, shopMap.get(p.shopId));
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onMouseDown={() => onNavigate({ type: 'product', productId: p.id })}
                      className="w-full text-left px-3.5 py-2 rounded-xl hover:bg-[#F7F7F7] flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#222222] truncate">{p.title}</p>
                        <p className="text-xs text-[#595959]">{p.category}</p>
                      </div>
                      <span className="text-sm font-semibold text-[#222222] tabular-nums shrink-0">
                        {formatCurrency(priced.unitPrice, currency)}
                      </span>
                    </button>
                  );
                })}
                {suggestions.matchingShops.length > 0 && (
                  <div className="mt-1 pt-1 border-t border-[#EFEFEF]">
                    {suggestions.matchingShops.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onMouseDown={() => onNavigate({ type: 'shop', shopId: s.id })}
                        className="w-full text-left px-3.5 py-2 rounded-xl hover:bg-[#F7F7F7] flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <span className="text-xs font-medium text-[#F1641E]">
                          Shop: {s.name}
                        </span>
                        <span className="text-xs text-[#595959]">{s.location}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            {searchFocused &&
              !searchQuery.trim() &&
              recentSearches.length > 0 && (
                <div className="absolute left-2 right-2 top-full mt-1.5 bg-white border border-[#E1E3DF] rounded-2xl shadow-xl z-50 p-3 space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#767676]">
                      Recent Searches
                    </span>
                    <button
                      type="button"
                      onMouseDown={clearRecentSearches}
                      className="text-[11px] font-semibold text-[#595959] hover:text-[#F1641E] cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {recentSearches.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onMouseDown={() => {
                          onSearchChange(term);
                          setSearchFocused(false);
                          onSubmitSearch(term);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F7F5F2] hover:bg-[#FDEBD2] text-xs font-medium text-[#222222] cursor-pointer transition-colors"
                      >
                        <Clock className="w-3 h-3 text-[#767676]" />
                        <span>{term}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
          </div>

          {/* Right: Utility Icons */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0" ref={accountRef}>
            {userEmail ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setAccountMenuOpen((v) => !v);
                  }}
                  aria-expanded={accountMenuOpen}
                  aria-label="Open Afro Digitals account menu"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full hover:bg-[#F4F4F4] text-xs font-semibold text-[#222222] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span className="w-6 h-6 rounded-full bg-[#F1641E] text-white inline-flex items-center justify-center text-[11px] font-bold">
                    {userInitial}
                  </span>
                  <span className="hidden lg:inline max-w-[90px] truncate">
                    {userDisplayName?.split(' ')[0] || 'Account'}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-[#595959]" />
                </button>

                {accountMenuOpen && (
                  <div className="absolute right-0 mt-2 w-60 bg-white border border-[#E1E3DF] rounded-2xl shadow-xl py-2 z-50">
                    <div className="px-4 py-2.5 border-b border-[#EFEFEF]">
                      <p className="text-xs font-semibold text-[#222222] truncate">
                        {userDisplayName || 'Afro Digitals Member'}
                      </p>
                      <p className="text-[11px] text-[#595959] truncate">{userEmail}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        onNavigate({ type: 'profile' });
                      }}
                      className="w-full px-4 py-2.5 text-left text-xs font-medium text-[#222222] hover:bg-[#F7F7F7] flex items-center gap-2.5 cursor-pointer"
                    >
                      <User className="w-4 h-4 text-[#F1641E]" />
                      <span>Your Profile</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        onNavigate({ type: 'orders', tab: 'purchases' });
                      }}
                      className="w-full px-4 py-2.5 text-left text-xs font-medium text-[#222222] hover:bg-[#F7F7F7] flex items-center gap-2.5 cursor-pointer"
                    >
                      <PackageCheck className="w-4 h-4 text-[#595959]" />
                      <span>Purchases &amp; Downloads</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        onNavigate({ type: 'messages' });
                      }}
                      className="w-full px-4 py-2.5 text-left text-xs font-medium text-[#222222] hover:bg-[#F7F7F7] flex items-center gap-2.5 cursor-pointer"
                    >
                      <MessageCircle className="w-4 h-4 text-[#595959]" />
                      <span>Messages</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        onNavigate({ type: 'sell' });
                      }}
                      className="w-full px-4 py-2.5 text-left text-xs font-medium text-[#222222] hover:bg-[#F7F7F7] flex items-center gap-2.5 cursor-pointer"
                    >
                      <Store className="w-4 h-4 text-[#F1641E]" />
                      <span>Your Shop Manager</span>
                    </button>
                    <div className="my-1 border-t border-[#EFEFEF]" />
                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        onSignOut();
                      }}
                      className="w-full px-4 py-2.5 text-left text-xs font-medium text-[#595959] hover:text-[#F1641E] hover:bg-[#F7F7F7] flex items-center gap-2.5 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Sign out</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="px-3 py-1.5 rounded-full hover:bg-[#F4F4F4] text-[13px] font-semibold text-[#222222] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign in
              </button>
            )}

            {/* Full-Page Notifications Bell */}
            <button
              type="button"
              onClick={() => {
                setAccountMenuOpen(false);
                onMarkNotificationsRead();
                onNavigate({ type: 'notifications' });
              }}
              aria-label={`Notifications (${unreadNotificationsCount} unread)`}
              title="Notifications"
              className={`relative p-2.5 rounded-full hover:bg-[#F4F4F4] transition-colors cursor-pointer ${
                currentView.type === 'notifications' ? 'text-[#F1641E] bg-[#FAF3E8]' : 'text-[#222222]'
              }`}
            >
              <Bell className="w-5 h-5" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#F1641E] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadNotificationsCount}
                </span>
              )}
            </button>

            {/* Favorites Icon */}
            <button
              type="button"
              onClick={() => onNavigate({ type: 'favorites' })}
              aria-label={`Favorites (${favoritesCount})`}
              title="Favorites"
              className={`relative p-2.5 rounded-full hover:bg-[#F4F4F4] transition-colors cursor-pointer ${
                currentView.type === 'favorites' ? 'text-[#F1641E]' : 'text-[#222222]'
              }`}
            >
              <Heart
                className={`w-5 h-5 ${
                  currentView.type === 'favorites' ? 'fill-[#F1641E] text-[#F1641E]' : ''
                }`}
              />
              {favoritesCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#F1641E] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {favoritesCount}
                </span>
              )}
            </button>

            {/* Shop Manager / Sell Icon (Desktop) */}
            <button
              type="button"
              onClick={() => onNavigate({ type: 'sell' })}
              aria-label="Shop Manager"
              title="Shop Manager"
              className={`hidden sm:inline-flex p-2.5 rounded-full hover:bg-[#F4F4F4] transition-colors cursor-pointer ${
                currentView.type === 'sell' ? 'text-[#F1641E]' : 'text-[#222222]'
              }`}
            >
              <Store className="w-5 h-5" />
            </button>

            {/* Basket / Bag Icon */}
            <button
              type="button"
              onClick={onOpenCart}
              aria-label={`Open shopping bag (${cartCount} items)`}
              title="Shopping Bag"
              className="relative p-2.5 rounded-full hover:bg-[#F4F4F4] text-[#222222] transition-colors cursor-pointer"
            >
              <ShoppingBag className="w-5 h-5" />
              {cartCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#F1641E] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Mobile Row 2: Three Lines Drawer trigger + Search Bar */}
        <div className="md:hidden pb-2.5 flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenAppMenu}
            aria-label="Open profile and app menu"
            className="relative p-2.5 rounded-full border border-[#D4D4D4] text-[#222222] hover:border-[#222222] shrink-0 cursor-pointer"
          >
            <Menu className="w-4 h-4" />
            {unreadNotificationsCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#F1641E] ring-2 ring-white" />
            )}
          </button>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              recordRecentSearch(searchQuery);
              onSubmitSearch(searchQuery);
            }}
            className="flex-1 flex items-center bg-[#F4F4F4] focus-within:bg-white border-2 border-[#222222] rounded-full pl-3.5 pr-1 py-0.5 transition-colors min-w-0"
          >
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search items or shops..."
              className="w-full py-1.5 text-sm text-[#222222] placeholder:text-[#595959] bg-transparent focus:outline-none min-w-0"
              aria-label="Search Afro Digitals"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                className="p-1 text-[#595959] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="submit"
              aria-label="Search"
              className="w-8 h-8 rounded-full bg-[#F1641E] text-white flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>

        {/* Secondary Sub-Navigation Row (Desktop) */}
        <nav
          aria-label="Browse departments"
          className="hidden md:flex items-center justify-between gap-4 h-10 border-t border-[#F2F2F2]"
        >
          <div className="flex items-center gap-1 lg:gap-2 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => handleCategoryPick('All')}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                currentView.type === 'explore' && selectedCategory === 'All'
                  ? 'bg-[#FDEBD2] text-[#222222] font-semibold'
                  : 'text-[#222222] hover:bg-[#F4F4F4]'
              }`}
            >
              Explore All
            </button>

            {QUICK_NAV_CATEGORIES.map((cat) => {
              const isSelected = currentView.type === 'explore' && selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => handleCategoryPick(cat)}
                  className={`px-3 py-1 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'bg-[#FDEBD2] text-[#222222] font-semibold'
                      : 'text-[#222222] hover:bg-[#F4F4F4]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => onNavigate({ type: 'reels' })}
              className={`px-3 py-1 rounded-full text-xs font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                currentView.type === 'reels'
                  ? 'bg-[#FDEBD2] text-[#222222] font-semibold'
                  : 'text-[#222222] hover:bg-[#F4F4F4]'
              }`}
            >
              <Video className="w-3.5 h-3.5 text-[#F1641E]" />
              <span>Reels</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate({ type: 'shops' })}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                currentView.type === 'shops' || currentView.type === 'shop'
                  ? 'bg-[#FDEBD2] text-[#222222] font-semibold'
                  : 'text-[#222222] hover:bg-[#F4F4F4]'
              }`}
            >
              Shops
            </button>

            <button
              type="button"
              onClick={() => onNavigate({ type: 'orders', tab: 'purchases' })}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                currentView.type === 'orders'
                  ? 'bg-[#FDEBD2] text-[#222222] font-semibold'
                  : 'text-[#222222] hover:bg-[#F4F4F4]'
              }`}
            >
              Purchases
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              aria-label="Select currency"
              value={currency}
              onChange={(e) => onCurrencyChange(e.target.value as CurrencyCode)}
              className="text-xs font-medium text-[#595959] hover:text-[#222222] bg-transparent cursor-pointer focus:outline-none py-1"
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label} · {c.region}
                </option>
              ))}
            </select>
          </div>
        </nav>
      </div>
    </header>
  );
};
