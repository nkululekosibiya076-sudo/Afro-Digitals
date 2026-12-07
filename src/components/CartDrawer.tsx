import React, { useEffect, useState } from 'react';
import { Bookmark, Gift, Minus, Plus, ShoppingBag, Tag, Trash2, X } from 'lucide-react';
import {
  CartItem,
  Coupon,
  CurrencyCode,
  Product,
  Shop,
  ShopCartPreferences,
} from '../types/marketplace';
import { formatCurrency } from '../utils/currency';
import {
  computeShopBundleDiscount,
  getEffectiveProductPrice,
} from '../utils/marketplaceHelpers';
import { ArtworkPreview } from './ArtworkPreview';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  cartItems: CartItem[];
  savedForLater?: CartItem[];
  products: Product[];
  shops: Shop[];
  coupons: Coupon[];
  currency: CurrencyCode;
  shopPrefs: Record<string, ShopCartPreferences>;
  onUpdateQty: (cartItemId: string, delta: number) => void;
  onRemoveItem: (cartItemId: string) => void;
  onSaveForLater?: (cartItemId: string) => void;
  onMoveSavedToCart?: (savedItemId: string) => void;
  onRemoveSavedItem?: (savedItemId: string) => void;
  onUpdateShopPref: (shopId: string, patch: Partial<ShopCartPreferences>) => void;
  onCheckout: () => void;
  onOpenProduct: (productId: string) => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  cartItems,
  savedForLater = [],
  products,
  shops,
  coupons,
  currency,
  shopPrefs,
  onUpdateQty,
  onRemoveItem,
  onSaveForLater,
  onMoveSavedToCart,
  onRemoveSavedItem,
  onUpdateShopPref,
  onCheckout,
  onOpenProduct,
}) => {
  const [couponInputs, setCouponInputs] = useState<Record<string, string>>({});
  const [couponFeedback, setCouponFeedback] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const productMap = new Map(products.map((p) => [p.id, p]));
  const shopMap = new Map(shops.map((s) => [s.id, s]));

  const grouped = new Map<string, CartItem[]>();
  cartItems.forEach((item) => {
    const arr = grouped.get(item.shopId) ?? [];
    arr.push(item);
    grouped.set(item.shopId, arr);
  });

  let subtotal = 0;
  let totalDiscount = 0;
  let bundleSavingsTotal = 0;

  Array.from(grouped.entries()).forEach(([shopId, items]) => {
    const shop = shopMap.get(shopId);
    let shopSubtotal = 0;
    items.forEach((ci) => {
      const prod = productMap.get(ci.productId);
      if (!prod) return;
      const effective = getEffectiveProductPrice(prod, shop, {
        license: ci.license,
        variationDelta: ci.variationPriceDelta ?? 0,
        currency,
      });
      shopSubtotal += effective.unitPrice * ci.quantity;
    });
    subtotal += shopSubtotal;

    const bundle = computeShopBundleDiscount({ items, shop, shopSubtotal });
    bundleSavingsTotal += bundle.discountAmount;
    const postBundleSubtotal = Math.max(0, shopSubtotal - bundle.discountAmount);

    const appliedCode = shopPrefs[shopId]?.couponCode;
    if (appliedCode) {
      const coupon = coupons.find(
        (c) =>
          c.shopId === shopId &&
          c.active &&
          c.code.toUpperCase() === appliedCode.toUpperCase()
      );
      if (coupon) {
        totalDiscount += (postBundleSubtotal * coupon.discountPercent) / 100;
      }
    }
  });

  const combinedDiscount = bundleSavingsTotal + totalDiscount;
  const grandTotal = Math.max(0, subtotal - combinedDiscount);

  const handleApplyCoupon = (shopId: string) => {
    const code = (couponInputs[shopId] ?? '').trim().toUpperCase();
    if (!code) return;
    const match = coupons.find(
      (c) => c.shopId === shopId && c.active && c.code.toUpperCase() === code
    );
    if (match) {
      onUpdateShopPref(shopId, { couponCode: match.code });
      setCouponFeedback((prev) => ({
        ...prev,
        [shopId]: `${match.code} applied (${match.discountPercent}% off)`,
      }));
    } else {
      setCouponFeedback((prev) => ({
        ...prev,
        [shopId]: 'Invalid code for this studio',
      }));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        aria-label="Shopping Bag"
        className="relative z-10 w-full max-w-lg bg-white h-full shadow-2xl border-l border-[#E5E5E5] flex flex-col"
      >
        <div className="px-6 py-4 bg-white border-b border-[#E5E5E5] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#F1641E]" />
            <h2 className="font-display text-xl font-semibold text-[#222222]">
              Your Bag ({cartItems.reduce((acc, i) => acc + i.quantity, 0)})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bag"
            className="p-2 rounded-full hover:bg-[#F4F4F4] text-[#595959] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-[#FAFAFA]">
          {cartItems.length === 0 ? (
            <div className="bg-white border border-[#E5E5E5] rounded-2xl p-8 text-center space-y-3 mt-6">
              <p className="font-display text-xl font-semibold text-[#222222]">
                Your bag is currently empty
              </p>
              <p className="text-sm text-[#595959]">
                Add digital prints, Procreate brushes, fonts, or templates from any Afro Digitals studio.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-full bg-[#F1641E] text-white text-sm font-semibold hover:bg-[#D9531E] cursor-pointer"
              >
                Continue Exploring
              </button>
            </div>
          ) : (
            Array.from(grouped.entries()).map(([shopId, items]) => {
              const shop = shopMap.get(shopId);
              const prefs = shopPrefs[shopId] ?? { isGift: false, giftNote: '' };
              const shopCoupon = coupons.find((c) => c.shopId === shopId && c.active);
              let shopSubForBundle = 0;
              items.forEach((ci) => {
                const p = productMap.get(ci.productId);
                if (!p) return;
                shopSubForBundle +=
                  getEffectiveProductPrice(p, shop, {
                    license: ci.license,
                    variationDelta: ci.variationPriceDelta ?? 0,
                    currency,
                  }).unitPrice * ci.quantity;
              });
              const shopBundle = computeShopBundleDiscount({
                items,
                shop,
                shopSubtotal: shopSubForBundle,
              });

              return (
                <div
                  key={shopId}
                  className="bg-white border border-[#E5E5E5] rounded-2xl p-4 space-y-4"
                >
                  <div className="flex items-center justify-between border-b border-[#EFEFEF] pb-2.5">
                    <span className="font-semibold text-sm text-[#222222]">
                      {shop ? shop.name : 'Studio'}
                    </span>
                    <span className="text-xs text-[#595959]">{shop?.location}</span>
                  </div>

                  {shopBundle.minQty >= 2 && shopBundle.discountPercent > 0 && (
                    <p className="text-xs font-medium text-[#1F5E45]">
                      {shopBundle.qualified
                        ? `Studio bundle unlocked: ${shopBundle.discountPercent}% off (−${formatCurrency(shopBundle.discountAmount, currency)})`
                        : `Add ${shopBundle.remainingQtyForBundle} more from ${shop?.name} to unlock ${shopBundle.discountPercent}% off bundle savings`}
                    </p>
                  )}

                  <div className="space-y-4">
                    {items.map((ci) => {
                      const prod = productMap.get(ci.productId);
                      if (!prod) return null;
                      const effective = getEffectiveProductPrice(prod, shop, {
                        license: ci.license,
                        variationDelta: ci.variationPriceDelta ?? 0,
                        currency,
                      });
                      const variationLine =
                        ci.selectedVariations && Object.keys(ci.selectedVariations).length > 0
                          ? Object.entries(ci.selectedVariations)
                              .map(([k, v]) => `${k}: ${v}`)
                              .join(' · ')
                          : '';

                      return (
                        <div key={ci.id} className="flex gap-3.5">
                          <button
                            type="button"
                            onClick={() => {
                              onOpenProduct(prod.id);
                              onClose();
                            }}
                            className="w-20 h-16 rounded-lg overflow-hidden bg-[#F7F5F2] shrink-0 border border-[#E5E5E5] cursor-pointer"
                          >
                            <ArtworkPreview
                              imageUrl={prod.imageUrl}
                              artworkTheme={prod.artworkTheme}
                              title={prod.title}
                            />
                          </button>

                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-sm font-medium text-[#222222] line-clamp-2 leading-snug">
                                {prod.title}
                              </p>
                              <div className="text-right shrink-0 tabular-nums">
                                <span className="text-sm font-semibold text-[#222222] block">
                                  {formatCurrency(effective.unitPrice * ci.quantity, currency)}
                                </span>
                                {effective.hasSale && effective.originalUnitPrice && (
                                  <span className="text-[11px] text-[#767676] line-through">
                                    {formatCurrency(effective.originalUnitPrice * ci.quantity, currency)}
                                  </span>
                                )}
                              </div>
                            </div>

                            <p className="text-xs text-[#595959]">
                              {ci.license} License
                              {variationLine ? ` · ${variationLine}` : ''}
                              {ci.personalization ? ` · "${ci.personalization}"` : ''}
                            </p>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                              <div className="inline-flex items-center border border-[#D4D4D4] rounded-full">
                                <button
                                  type="button"
                                  onClick={() => onUpdateQty(ci.id, -1)}
                                  aria-label="Decrease quantity"
                                  className="p-1.5 text-[#595959] hover:text-[#222222] cursor-pointer"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className="px-2.5 text-xs font-semibold tabular-nums">
                                  {ci.quantity}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onUpdateQty(ci.id, 1)}
                                  aria-label="Increase quantity"
                                  className="p-1.5 text-[#595959] hover:text-[#222222] cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              <div className="flex items-center gap-3">
                                {onSaveForLater && (
                                  <button
                                    type="button"
                                    onClick={() => onSaveForLater(ci.id)}
                                    className="inline-flex items-center gap-1 text-xs text-[#595959] hover:text-[#222222] cursor-pointer"
                                  >
                                    <Bookmark className="w-3.5 h-3.5" />
                                    <span>Save for later</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => onRemoveItem(ci.id)}
                                  className="inline-flex items-center gap-1 text-xs text-[#595959] hover:text-[#F1641E] cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Remove</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="pt-3 border-t border-[#EFEFEF] space-y-3">
                    <label className="flex items-center gap-2 text-xs text-[#222222] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={prefs.isGift}
                        onChange={(e) =>
                          onUpdateShopPref(shopId, { isGift: e.target.checked })
                        }
                        className="accent-[#F1641E]"
                      />
                      <Gift className="w-3.5 h-3.5 text-[#F1641E]" />
                      <span>This order is a digital gift</span>
                    </label>

                    {prefs.isGift && (
                      <input
                        type="text"
                        value={prefs.giftNote}
                        onChange={(e) =>
                          onUpdateShopPref(shopId, { giftNote: e.target.value })
                        }
                        placeholder="Add a personalized gift note..."
                        className="w-full px-3 py-1.5 rounded-lg border border-[#D4D4D4] bg-[#FAFAFA] text-xs"
                      />
                    )}

                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <div className="relative flex-1">
                          <Tag className="w-3.5 h-3.5 text-[#595959] absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={couponInputs[shopId] ?? prefs.couponCode ?? ''}
                            onChange={(e) =>
                              setCouponInputs((prev) => ({
                                ...prev,
                                [shopId]: e.target.value,
                              }))
                            }
                            placeholder={
                              shopCoupon
                                ? `Try ${shopCoupon.code} (${shopCoupon.discountPercent}% off)`
                                : 'Apply studio coupon code'
                            }
                            className="w-full pl-8 pr-2.5 py-1.5 rounded-full border border-[#D4D4D4] bg-[#FAFAFA] text-xs uppercase font-mono"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleApplyCoupon(shopId)}
                          className="px-3.5 py-1.5 rounded-full border border-[#222222] text-xs font-semibold text-[#222222] hover:bg-[#222222] hover:text-white transition-colors cursor-pointer"
                        >
                          Apply
                        </button>
                      </div>
                      {couponFeedback[shopId] && (
                        <p className="text-[11px] text-[#1F5E45] font-medium">
                          {couponFeedback[shopId]}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}

          {/* Etsy-style Saved for Later section */}
          {savedForLater.length > 0 && (
            <div className="bg-white border border-[#E5E5E5] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-[#EFEFEF] pb-2">
                <h3 className="text-xs font-semibold text-[#222222]">
                  Saved for later ({savedForLater.length})
                </h3>
                <span className="text-[11px] text-[#595959]">Ready whenever you are</span>
              </div>

              <div className="space-y-3">
                {savedForLater.map((si) => {
                  const prod = productMap.get(si.productId);
                  const shop = shopMap.get(si.shopId);
                  if (!prod) return null;
                  const effective = getEffectiveProductPrice(prod, shop, {
                    license: si.license,
                    variationDelta: si.variationPriceDelta ?? 0,
                  });
                  return (
                    <div key={si.id} className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          onOpenProduct(prod.id);
                          onClose();
                        }}
                        className="w-14 h-12 rounded-lg overflow-hidden bg-[#F7F5F2] border border-[#E5E5E5] shrink-0 cursor-pointer"
                      >
                        <ArtworkPreview
                          imageUrl={prod.imageUrl}
                          artworkTheme={prod.artworkTheme}
                          title={prod.title}
                        />
                      </button>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-[#222222] truncate">
                          {prod.title}
                        </p>
                        <p className="text-[11px] text-[#595959] tabular-nums">
                          {si.license} · {formatCurrency(effective.unitPrice, currency)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {onMoveSavedToCart && (
                          <button
                            type="button"
                            onClick={() => onMoveSavedToCart(si.id)}
                            className="px-3 py-1 rounded-full border border-[#222222] text-[11px] font-semibold text-[#222222] hover:bg-[#222222] hover:text-white cursor-pointer"
                          >
                            Move to Bag
                          </button>
                        )}
                        {onRemoveSavedItem && (
                          <button
                            type="button"
                            onClick={() => onRemoveSavedItem(si.id)}
                            aria-label={`Remove ${prod.title} from saved`}
                            className="p-1.5 text-[#595959] hover:text-[#F1641E] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {cartItems.length > 0 && (
          <div className="p-5 bg-white border-t border-[#E5E5E5] space-y-3">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#595959]">
                <span>Items subtotal</span>
                <span className="tabular-nums">{formatCurrency(subtotal, currency)}</span>
              </div>
              {bundleSavingsTotal > 0 && (
                <div className="flex justify-between text-[#1F5E45] font-medium">
                  <span>Studio bundle savings</span>
                  <span className="tabular-nums">−{formatCurrency(bundleSavingsTotal, currency)}</span>
                </div>
              )}
              {totalDiscount > 0 && (
                <div className="flex justify-between text-[#1F5E45] font-medium">
                  <span>Studio coupon savings</span>
                  <span className="tabular-nums">−{formatCurrency(totalDiscount, currency)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#595959]">
                <span>Digital delivery</span>
                <span className="text-[#1F5E45] font-medium">Free · Instant</span>
              </div>
              <div className="flex justify-between text-base font-semibold text-[#222222] pt-2 border-t border-[#EFEFEF]">
                <span>Total ({currency})</span>
                <span className="tabular-nums">{formatCurrency(grandTotal, currency)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                onCheckout();
              }}
              className="w-full py-3.5 rounded-full bg-[#F1641E] hover:bg-[#D9531E] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              Proceed to Checkout
            </button>
          </div>
        )}
      </aside>
    </div>
  );
};

