import React, { useState } from 'react';
import { MapPin, Search, Share2, Star, Store } from 'lucide-react';
import { AfricaRegion, AppView, Product, Shop } from '../types/marketplace';
import { getShareUrl } from '../utils/seo';
import { ArtworkPreview } from './ArtworkPreview';

interface ShopsDirectoryViewProps {
  shops: Shop[];
  products: Product[];
  followedShopIds: string[];
  onToggleFollowShop: (shopId: string) => void;
  onNavigate: (view: AppView) => void;
}

export const ShopsDirectoryView: React.FC<ShopsDirectoryViewProps> = ({
  shops,
  products,
  followedShopIds,
  onToggleFollowShop,
  onNavigate,
}) => {
  const [query, setQuery] = useState('');
  const [regionFilter, setRegionFilter] = useState<'All' | AfricaRegion>('All');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = shops.filter((s) => {
    if (regionFilter !== 'All' && s.region !== regionFilter) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.location.toLowerCase().includes(q) ||
      s.tagline.toLowerCase().includes(q)
    );
  });

  const handleCopyShopLink = async (shopId: string) => {
    const url = getShareUrl({ type: 'shop', shopId }, shops);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(shopId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 pt-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E5E5E5] pb-5">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#222222]">
            Discover African &amp; Diaspora Studios
          </h1>
          <p className="text-sm text-[#595959] mt-1">
            Filter independent shops by region across South Africa, West Africa, East Africa, and Global Diaspora
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[#595959] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by studio or city..."
            className="w-full pl-9 pr-3.5 py-2.5 rounded-full border border-[#D4D4D4] bg-white text-sm focus:outline-none focus:border-[#222222]"
          />
        </div>
      </div>

      {/* Regional Discovery Filter Strip */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {(['All', 'SA', 'West Africa', 'East Africa', 'Global Diaspora'] as const).map((reg) => (
          <button
            key={reg}
            type="button"
            onClick={() => setRegionFilter(reg)}
            className={`px-4 py-2 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              regionFilter === reg
                ? 'bg-[#222222] text-white'
                : 'bg-[#F4F4F4] text-[#4A4A4A] hover:bg-[#EAEAEA]'
            }`}
          >
            {reg === 'All' ? 'All Regions' : reg}
          </button>
        ))}
      </div>

      {shops.length === 0 ? (
        <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-2xl p-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-[#FDEBD2] text-[#F1641E] flex items-center justify-center mx-auto">
            <Store className="w-6 h-6" />
          </div>
          <h2 className="font-display text-2xl font-semibold text-[#222222]">
            No studios have opened yet
          </h2>
          <p className="text-sm text-[#595959] max-w-md mx-auto">
            Launch your own digital storefront on Afro Digitals—each shop gets a shareable link and search engine metadata automatically.
          </p>
          <button
            type="button"
            onClick={() => onNavigate({ type: 'sell' })}
            className="px-6 py-3 rounded-full bg-[#F1641E] hover:bg-[#D9531E] text-white text-sm font-semibold cursor-pointer"
          >
            Open Your Shop
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-2xl p-10 text-center text-sm text-[#595959]">
          No studios matched your region or search query.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((shop) => {
            const shopItems = products.filter(
              (p) => p.shopId === shop.id && p.status === 'active'
            );
            const following = followedShopIds.includes(shop.id);
            return (
              <article
                key={shop.id}
                className="bg-white border border-[#E5E5E5] rounded-2xl overflow-hidden flex flex-col justify-between hover:shadow-md transition-shadow"
              >
                <div>
                  <div className="h-40 bg-[#F7F5F2] overflow-hidden relative">
                    {shop.coverMediaUrl && shop.coverMediaType === 'video' ? (
                      <video
                        src={shop.coverMediaUrl}
                        poster={shop.coverPosterUrl || undefined}
                        autoPlay
                        loop
                        muted
                        playsInline
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ArtworkPreview
                        imageUrl={shop.coverMediaUrl || shopItems[0]?.imageUrl}
                        artworkTheme={shop.bannerPattern}
                        title={shop.name}
                      />
                    )}
                  </div>
                  <div className="p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#595959]">
                      <div className="flex items-center gap-2 min-w-0">
                        {shop.avatarUrl && (
                          <img
                            src={shop.avatarUrl}
                            alt={shop.name}
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded-full object-cover border border-[#E5E5E5] shrink-0"
                          />
                        )}
                        <span className="inline-flex items-center gap-1 truncate">
                          <MapPin className="w-3.5 h-3.5 text-[#F1641E] shrink-0" />
                          <span className="truncate">{shop.location} · {shop.region}</span>
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 font-medium text-[#222222] tabular-nums shrink-0">
                        <Star className="w-3.5 h-3.5 fill-[#222222] text-[#222222]" />
                        {shop.rating.toFixed(1)} · {shopItems.length} listings
                      </span>
                    </div>

                    <h2 className="font-display text-2xl font-semibold text-[#222222]">
                      {shop.name}
                    </h2>
                    <p className="text-sm text-[#595959] leading-relaxed line-clamp-2">
                      {shop.tagline}
                    </p>
                  </div>
                </div>

                <div className="px-5 pb-5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate({ type: 'shop', shopId: shop.id })}
                    className="flex-1 py-2.5 px-4 rounded-full bg-[#222222] hover:bg-[#3A3A3A] text-white text-sm font-medium transition-colors cursor-pointer"
                  >
                    Visit Shop
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleFollowShop(shop.id)}
                    className={`py-2.5 px-3.5 rounded-full border text-xs font-semibold transition-colors cursor-pointer ${
                      following
                        ? 'border-[#F1641E] bg-[#F1641E]/10 text-[#F1641E]'
                        : 'border-[#D4D4D4] bg-white text-[#222222] hover:border-[#222222]'
                    }`}
                  >
                    {following ? 'Following' : 'Follow'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyShopLink(shop.id)}
                    title="Copy shareable shop link"
                    aria-label={`Copy shareable link for ${shop.name}`}
                    className="p-2.5 rounded-full border border-[#D4D4D4] bg-white hover:border-[#222222] text-[#222222] cursor-pointer"
                  >
                    <Share2 className="w-4 h-4 text-[#F1641E]" />
                  </button>
                </div>
                {copiedId === shop.id && (
                  <p className="px-5 pb-3 text-[11px] font-medium text-[#1F5E45]">
                    Shareable shop link copied!
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
