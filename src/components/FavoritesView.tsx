import React, { useState } from 'react';
import { FolderPlus, Globe, Heart, Lock, MapPin, Plus } from 'lucide-react';
import { AppView, CurrencyCode, Product, Shop, UserCollection } from '../types/marketplace';
import { BrandLogo } from './BrandLogo';
import { ProductCard } from './ProductCard';

interface FavoritesViewProps {
  products: Product[];
  shops: Shop[];
  currency: CurrencyCode;
  favorites: string[];
  collections: UserCollection[];
  followedShopIds: string[];
  isAuthenticated: boolean;
  onSignIn: () => void;
  onToggleFavorite: (productId: string) => void;
  onToggleFollowShop: (shopId: string) => void;
  onCreateCollection: (name: string, description: string) => void;
  onAddToCollection?: (collectionId: string, productId: string) => void;
  onRemoveFromCollection: (collectionId: string, productId: string) => void;
  onToggleCollectionPublic?: (collectionId: string) => void;
  onQuickAdd: (product: Product) => void;
  onNavigate: (view: AppView) => void;
}

export const FavoritesView: React.FC<FavoritesViewProps> = ({
  products,
  shops,
  currency,
  favorites,
  collections,
  followedShopIds,
  isAuthenticated,
  onSignIn,
  onToggleFavorite,
  onToggleFollowShop,
  onCreateCollection,
  onAddToCollection,
  onRemoveFromCollection,
  onToggleCollectionPublic,
  onQuickAdd,
  onNavigate,
}) => {
  const [activeTab, setActiveTab] = useState<'items' | 'collections' | 'shops'>('items');
  const [assigningProductId, setAssigningProductId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);

  if (!isAuthenticated) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 pt-12">
        <div className="bg-white border border-[#E5E5E5] rounded-2xl p-9 sm:p-10 text-center space-y-5">
          <div className="relative inline-flex">
            <BrandLogo size="xl" className="rounded-[18px] shadow-sm" />
            <span className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#222222] text-white flex items-center justify-center border-2 border-white">
              <Lock className="w-3.5 h-3.5" />
            </span>
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-3xl font-semibold text-[#222222]">
              Sign in to save favorites &amp; collections
            </h1>
            <p className="text-sm text-[#595959] leading-relaxed">
              Guests can browse products, explore studios, and add items to the shopping bag freely. Sign in to Afro Digitals to save items, curate collections, and follow studios.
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
              onClick={() => onNavigate({ type: 'explore' })}
              className="px-5 py-3 rounded-full border border-[#222222] text-sm font-semibold text-[#222222] hover:bg-[#F4F4F4] cursor-pointer"
            >
              Keep Browsing
            </button>
          </div>
        </div>
      </div>
    );
  }

  const shopMap = new Map(shops.map((s) => [s.id, s]));
  const favoritedProducts = products.filter((p) => favorites.includes(p.id));
  const followedShops = shops.filter((s) => followedShopIds.includes(s.id));

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    onCreateCollection(newName.trim(), newDesc.trim() || 'Curated digital inspiration');
    setNewName('');
    setNewDesc('');
    setShowCreateForm(false);
  };

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 pt-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E5E5E5] pb-5">
        <div>
          <h1 className="font-display text-3xl font-semibold text-[#222222]">
            Favorites &amp; Collections
          </h1>
          <p className="text-sm text-[#595959] mt-1 tabular-nums">
            {favoritedProducts.length} saved creations · {collections.length} collections · {followedShops.length} followed studios
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setActiveTab('collections');
            setShowCreateForm((v) => !v);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#222222] text-white text-sm font-medium hover:bg-[#3A3A3A] cursor-pointer self-start"
        >
          <FolderPlus className="w-4 h-4" />
          <span>New Collection</span>
        </button>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {(
          [
            ['items', `Saved Items (${favoritedProducts.length})`],
            ['collections', `Collections (${collections.length})`],
            ['shops', `Followed Studios (${followedShops.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === key
                ? 'bg-[#222222] text-white'
                : 'bg-[#F4F4F4] text-[#4A4A4A] hover:bg-[#EAEAEA]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {activeTab === 'items' && (
        <div>
          {favoritedProducts.length === 0 ? (
            <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-2xl p-12 text-center space-y-3">
              <Heart className="w-8 h-8 text-[#F1641E] mx-auto" />
              <h2 className="font-display text-2xl font-semibold text-[#222222]">
                No favorited items yet
              </h2>
              <p className="text-sm text-[#595959] max-w-md mx-auto">
                Tap the heart on any print, brush pack, font, or 3D collection to save it here.
              </p>
              <button
                type="button"
                onClick={() => onNavigate({ type: 'explore' })}
                className="px-6 py-2.5 rounded-full bg-[#F1641E] text-white text-sm font-semibold hover:bg-[#D9531E] cursor-pointer"
              >
                Explore Marketplace
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {favoritedProducts.map((product) => (
                <div key={product.id} className="space-y-2 relative">
                  <ProductCard
                    product={product}
                    shop={shopMap.get(product.shopId)}
                    currency={currency}
                    isFavorite={true}
                    onToggleFavorite={onToggleFavorite}
                    onOpenProduct={(id) => onNavigate({ type: 'product', productId: id })}
                    onOpenShop={(shopId) => onNavigate({ type: 'shop', shopId })}
                    onQuickAdd={onQuickAdd}
                  />
                  {onAddToCollection && (
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() =>
                          setAssigningProductId((prev) =>
                            prev === product.id ? null : product.id
                          )
                        }
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#595959] hover:text-[#222222] cursor-pointer"
                      >
                        <FolderPlus className="w-3.5 h-3.5 text-[#F1641E]" />
                        <span>Organize in collection</span>
                      </button>
                      {assigningProductId === product.id && (
                        <div className="mt-1.5 p-2.5 rounded-xl bg-white border border-[#E5E5E5] shadow-md space-y-1.5">
                          {collections.length === 0 ? (
                            <button
                              type="button"
                              onClick={() => {
                                setAssigningProductId(null);
                                setActiveTab('collections');
                                setShowCreateForm(true);
                              }}
                              className="w-full text-left text-xs font-semibold text-[#F1641E] hover:underline cursor-pointer"
                            >
                              + Create your first collection
                            </button>
                          ) : (
                            collections.map((col) => {
                              const already = col.productIds.includes(product.id);
                              return (
                                <button
                                  key={col.id}
                                  type="button"
                                  onClick={() => {
                                    onAddToCollection(col.id, product.id);
                                    setAssigningProductId(null);
                                  }}
                                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[#FAF8F5] text-xs text-[#222222] cursor-pointer"
                                >
                                  <span className="truncate font-medium">{col.name}</span>
                                  <span className="text-[11px] text-[#767676] shrink-0">
                                    {already ? 'Added' : 'Add'}
                                  </span>
                                </button>
                              );
                            })
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'collections' && (
        <div className="space-y-6">
          {showCreateForm && (
            <form
              onSubmit={handleCreate}
              className="bg-white border border-[#E5E5E5] rounded-2xl p-6 space-y-4 max-w-xl"
            >
              <h2 className="font-display text-xl font-semibold text-[#222222]">
                Create a Curated Collection
              </h2>
              <div className="space-y-3">
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Collection name (e.g., Studio Wall Gallery)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] text-sm focus:outline-none focus:border-[#222222]"
                />
                <input
                  type="text"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Short note about this moodboard..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] text-sm focus:outline-none focus:border-[#222222]"
                />
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  className="px-5 py-2 rounded-full bg-[#F1641E] text-white text-sm font-semibold hover:bg-[#D9531E] cursor-pointer"
                >
                  Save Collection
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="px-4 py-2 rounded-full border border-[#D4D4D4] text-sm text-[#595959] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {collections.length === 0 ? (
            <div className="bg-[#FAFAFA] border border-[#E5E5E5] rounded-2xl p-10 text-center text-sm text-[#595959]">
              Create a collection to organize your favorite Afro Digitals creations.
            </div>
          ) : (
            <div className="space-y-8">
              {collections.map((col) => {
                const items = col.productIds
                  .map((id) => products.find((p) => p.id === id))
                  .filter((p): p is Product => Boolean(p));
                return (
                  <section
                    key={col.id}
                    className="bg-white border border-[#E5E5E5] rounded-2xl p-6 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EFEFEF] pb-3">
                      <div>
                        <h3 className="font-display text-2xl font-semibold text-[#222222]">
                          {col.name}
                        </h3>
                        <p className="text-xs text-[#595959] mt-0.5">
                          {col.description} · {items.length} items ·{' '}
                          {col.isPublic ? 'Public Moodboard' : 'Private List'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                        {onToggleCollectionPublic && (
                          <button
                            type="button"
                            onClick={() => onToggleCollectionPublic(col.id)}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-semibold whitespace-nowrap cursor-pointer ${
                              col.isPublic
                                ? 'border-[#1F5E45]/40 bg-[#1F5E45]/10 text-[#1F5E45]'
                                : 'border-[#D4D4D4] bg-white hover:border-[#222222] text-[#222222]'
                            }`}
                          >
                            {col.isPublic ? (
                              <Globe className="w-3.5 h-3.5" />
                            ) : (
                              <Lock className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {col.isPublic ? 'Public Moodboard' : 'Make Public'}
                            </span>
                          </button>
                        )}
                        {items.length > 0 && (
                          <button
                            type="button"
                            onClick={() => items.forEach((p) => onQuickAdd(p))}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#222222] text-white text-xs font-semibold hover:bg-[#3A3A3A] whitespace-nowrap cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Add All to Bag
                          </button>
                        )}
                      </div>
                    </div>

                    {items.length === 0 ? (
                      <p className="text-sm text-[#595959]">
                        Use &ldquo;Add to List&rdquo; on any product page to add items to {col.name}.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                        {items.map((product) => (
                          <div key={product.id} className="space-y-2">
                            <ProductCard
                              product={product}
                              shop={shopMap.get(product.shopId)}
                              currency={currency}
                              isFavorite={favorites.includes(product.id)}
                              onToggleFavorite={onToggleFavorite}
                              onOpenProduct={(id) => onNavigate({ type: 'product', productId: id })}
                              onOpenShop={(shopId) => onNavigate({ type: 'shop', shopId })}
                              onQuickAdd={onQuickAdd}
                            />
                            <button
                              type="button"
                              onClick={() => onRemoveFromCollection(col.id, product.id)}
                              className="text-xs text-[#595959] hover:text-[#F1641E] cursor-pointer"
                            >
                              Remove from {col.name}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'shops' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {followedShops.length === 0 ? (
            <div className="col-span-full bg-[#FAFAFA] border border-[#E5E5E5] rounded-2xl p-10 text-center text-sm text-[#595959]">
              You aren&apos;t following any studios yet.
            </div>
          ) : (
            followedShops.map((shop) => (
              <div
                key={shop.id}
                className="bg-white border border-[#E5E5E5] rounded-2xl p-5 space-y-3"
              >
                <div className="flex items-center justify-between text-xs text-[#595959]">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#F1641E]" />
                    {shop.location}
                  </span>
                  <span className="tabular-nums">★ {shop.rating.toFixed(1)}</span>
                </div>
                <h3 className="font-display text-xl font-semibold text-[#222222]">{shop.name}</h3>
                <p className="text-xs text-[#595959] line-clamp-2">{shop.tagline}</p>
                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => onNavigate({ type: 'shop', shopId: shop.id })}
                    className="flex-1 py-2 rounded-full bg-[#222222] text-white text-xs font-semibold cursor-pointer"
                  >
                    Visit Studio
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleFollowShop(shop.id)}
                    className="py-2 px-3.5 rounded-full border border-[#D4D4D4] text-xs font-medium text-[#595959] cursor-pointer"
                  >
                    Unfollow
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
