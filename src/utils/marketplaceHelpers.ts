import {
  AppView,
  CartItem,
  CurrencyCode,
  LicenseTier,
  MessageThread,
  NotificationItem,
  Order,
  Product,
  ReelItem,
  Review,
  Shop,
} from '../types/marketplace';
import { getCurrencyConfig } from './currency';

/**
 * Live shop metrics enriched by current reviews snapshot without mutating source objects.
 */
export function getDisplayShopStats(
  shop: Shop,
  reviews: Review[]
): { rating: number; reviewCount: number } {
  const shopReviews = reviews.filter((r) => r.shopId === shop.id);
  if (shopReviews.length === 0) {
    return {
      rating: shop.rating || 5.0,
      reviewCount: shop.reviewCount || 0,
    };
  }
  const sum = shopReviews.reduce((acc, r) => acc + r.rating, 0);
  const avg = Number((sum / shopReviews.length).toFixed(1));
  return {
    rating: avg,
    reviewCount: shopReviews.length,
  };
}

/**
 * Live listing rating & reviewCount computed from current reviews snapshot.
 */
export function getDisplayProductStats(
  product: Product,
  reviews: Review[]
): { rating: number; reviewCount: number } {
  const prodReviews = reviews.filter((r) => r.productId === product.id);
  if (prodReviews.length === 0) {
    return {
      rating: product.rating || 5.0,
      reviewCount: product.reviewCount || 0,
    };
  }
  const sum = prodReviews.reduce((acc, r) => acc + r.rating, 0);
  const avg = Number((sum / prodReviews.length).toFixed(1));
  return {
    rating: avg,
    reviewCount: prodReviews.length,
  };
}

/**
 * Etsy-style Star Seller qualification evaluated strictly from live shop metrics.
 */
export function isStarSeller(shop?: Shop | null, reviews?: Review[]): boolean {
  if (!shop) return false;
  const rating = reviews ? getDisplayShopStats(shop, reviews).rating : shop.rating;
  const revCount = reviews ? getDisplayShopStats(shop, reviews).reviewCount : shop.reviewCount;
  return rating >= 4.8 && (shop.totalSales >= 1 || revCount >= 1);
}

/**
 * Checks whether a shop-wide sale campaign is currently active.
 */
export function isShopSaleActive(shop?: Shop | null): boolean {
  if (!shop || !shop.saleDiscountPercent || shop.saleDiscountPercent <= 0) {
    return false;
  }
  if (shop.saleEndsAt) {
    const today = new Date().toISOString().slice(0, 10);
    if (shop.saleEndsAt < today) return false;
  }
  return true;
}

export interface EffectivePriceResult {
  unitPrice: number;
  originalUnitPrice?: number;
  discountPercent: number;
  saleLabel?: string;
  hasSale: boolean;
  isRegionalOverride?: boolean;
}

/**
 * Computes effective listing price in USD base (or converts optional regional currency override back to USD base
 * so display currency formatting hits the exact seller-chosen local price cleanly).
 */
export function getEffectiveProductPrice(
  product: Product,
  shop?: Shop | null,
  options?: {
    license?: LicenseTier;
    variationDelta?: number;
    currency?: CurrencyCode;
  }
): EffectivePriceResult {
  const license = options?.license ?? 'Personal';
  const variationDelta = options?.variationDelta ?? 0;
  const multiplier = product.licenseMultipliers[license] ?? 1;

  let baseUsd = product.price;
  let isRegionalOverride = false;
  if (options?.currency && options.currency !== 'USD' && product.regionalPrices) {
    const overrideLocal = product.regionalPrices[options.currency];
    const rate = getCurrencyConfig(options.currency).rateFromUsd;
    if (typeof overrideLocal === 'number' && overrideLocal > 0 && rate > 0) {
      baseUsd = overrideLocal / rate;
      isRegionalOverride = true;
    }
  }

  const baseWithOptions = Math.max(0.5, (baseUsd + variationDelta) * multiplier);

  if (isShopSaleActive(shop) && shop?.saleDiscountPercent) {
    const pct = Math.min(75, Math.max(1, shop.saleDiscountPercent));
    const discounted = Number((baseWithOptions * (1 - pct / 100)).toFixed(2));
    return {
      unitPrice: discounted,
      originalUnitPrice: Number(baseWithOptions.toFixed(2)),
      discountPercent: pct,
      saleLabel: shop.saleLabel || `${pct}% Off Studio Sale`,
      hasSale: true,
      isRegionalOverride,
    };
  }

  if (product.originalPrice && product.originalPrice > product.price) {
    const baseOrig = Number(
      ((product.originalPrice + variationDelta) * multiplier).toFixed(2)
    );
    const pct = Math.round(((baseOrig - baseWithOptions) / baseOrig) * 100);
    return {
      unitPrice: Number(baseWithOptions.toFixed(2)),
      originalUnitPrice: baseOrig,
      discountPercent: Math.max(1, pct),
      saleLabel: `${Math.max(1, pct)}% Off`,
      hasSale: true,
      isRegionalOverride,
    };
  }

  return {
    unitPrice: Number(baseWithOptions.toFixed(2)),
    discountPercent: 0,
    hasSale: false,
    isRegionalOverride,
  };
}

/**
 * Computes automatic Studio Bundle Discount when a buyer adds >= bundleDiscountMinQty items from a studio.
 */
export function computeShopBundleDiscount(params: {
  items: CartItem[];
  shop?: Shop | null;
  shopSubtotal: number;
}): {
  qualified: boolean;
  totalQty: number;
  minQty: number;
  discountPercent: number;
  discountAmount: number;
  remainingQtyForBundle: number;
} {
  const { items, shop, shopSubtotal } = params;
  const totalQty = items.reduce((sum, item) => sum + item.quantity, 0);
  const minQty = shop?.bundleDiscountMinQty ?? 0;
  const discountPercent = shop?.bundleDiscountPercent ?? 0;

  if (!shop || minQty < 2 || discountPercent <= 0 || shopSubtotal <= 0) {
    return {
      qualified: false,
      totalQty,
      minQty: 0,
      discountPercent: 0,
      discountAmount: 0,
      remainingQtyForBundle: 0,
    };
  }

  const qualified = totalQty >= minQty;
  const discountAmount = qualified
    ? Number(((shopSubtotal * Math.min(60, discountPercent)) / 100).toFixed(2))
    : 0;

  return {
    qualified,
    totalQty,
    minQty,
    discountPercent,
    discountAmount,
    remainingQtyForBundle: Math.max(0, minQty - totalQty),
  };
}

/**
 * Derives clean marketplace notifications strictly from real Firestore activity:
 * followed studios' new listings & reels, shop sales, asset v2 updates, order proofs, and unread messages.
 */
export function buildMarketplaceNotifications(params: {
  products: Product[];
  shops: Shop[];
  orders: Order[];
  threads: MessageThread[];
  reels?: ReelItem[];
  favorites: string[];
  followedShopIds: string[];
  currentUserUid?: string;
  notificationsReadAt?: string;
}): NotificationItem[] {
  const {
    products,
    shops,
    orders,
    threads,
    reels = [],
    favorites,
    followedShopIds,
    currentUserUid,
    notificationsReadAt,
  } = params;

  const items: NotificationItem[] = [];
  const shopMap = new Map(shops.map((s) => [s.id, s]));
  const productMap = new Map(products.map((p) => [p.id, p]));
  const readCutoff = notificationsReadAt || '';

  // 1. Unread / active buyer-seller messages
  threads.forEach((t) => {
    const shop = shopMap.get(t.shopId);
    const isSeller = Boolean(currentUserUid && t.sellerUid === currentUserUid);
    if (t.unread || t.lastMessage) {
      const actionView: AppView = { type: 'messages', threadId: t.id };
      items.push({
        id: `notif-msg-${t.id}`,
        kind: 'message',
        title: isSeller
          ? `Collector inquiry · ${t.subject}`
          : `${shop?.name ?? 'Studio'} replied · ${t.subject}`,
        subtitle: t.lastMessage || 'Open conversation thread',
        timestamp: t.messages[t.messages.length - 1]?.timestamp || '',
        unread: Boolean(t.unread),
        avatarUrl: shop?.avatarUrl,
        actionLabel: 'Reply',
        actionView,
      });
    }
  });

  // 2. Order fulfillment, proofs, and version updates
  orders.forEach((ord) => {
    const isBuyer = Boolean(currentUserUid && ord.buyerUid === currentUserUid);
    const isSeller = Boolean(currentUserUid && ord.sellerUid === currentUserUid);
    const status = ord.fulfillmentStatus;
    const firstItem = ord.items[0];
    const shop = firstItem ? shopMap.get(firstItem.shopId) : undefined;

    if (isBuyer && status === 'proof_submitted') {
      items.push({
        id: `notif-proof-${ord.id}`,
        kind: 'order',
        title: `Proof ready for approval · Order ${ord.orderNumber}`,
        subtitle:
          ord.proofNote ||
          `${firstItem?.title ?? 'Your commission'} preview is ready to approve or revise`,
        timestamp: ord.updatedAt || ord.createdAt,
        unread: !readCutoff || (ord.updatedAt || ord.createdAt) > readCutoff,
        avatarUrl: shop?.avatarUrl,
        actionLabel: 'Review Proof',
        actionView: { type: 'orders', tab: 'purchases' },
      });
    } else if (isBuyer && (status === 'in_progress' || status === 'delivered')) {
      items.push({
        id: `notif-order-${ord.id}-${status}`,
        kind: 'order',
        title:
          status === 'delivered'
            ? `Custom release delivered · ${ord.orderNumber}`
            : `Studio started working on ${ord.orderNumber}`,
        subtitle: ord.deliveredNote || firstItem?.title || 'Open Purchases library',
        timestamp: ord.updatedAt || ord.createdAt,
        unread: !readCutoff || (ord.updatedAt || ord.createdAt) > readCutoff,
        avatarUrl: shop?.avatarUrl,
        actionLabel: 'Open Files',
        actionView: { type: 'orders', tab: 'purchases' },
      });
    } else if (isSeller && status === 'pending_brief') {
      items.push({
        id: `notif-seller-ord-${ord.id}`,
        kind: 'order',
        title: `New custom order brief · ${ord.orderNumber}`,
        subtitle: firstItem?.title || 'Review buyer requirements in Shop Manager',
        timestamp: ord.createdAt,
        unread: !readCutoff || ord.createdAt > readCutoff,
        avatarUrl: shop?.avatarUrl,
        actionLabel: 'Fulfill',
        actionView: { type: 'sell', tab: 'orders' },
      });
    }

    // Check asset version updates on buyer's purchased items
    if (isBuyer) {
      ord.items.forEach((ordItem) => {
        const liveProd = productMap.get(ordItem.productId);
        const liveVersion = liveProd?.assetVersion ?? 1;
        const purchasedVersion = ordItem.assetVersionAtPurchase ?? 1;
        if (liveProd && liveVersion > purchasedVersion) {
          items.push({
            id: `notif-ver-${ord.id}-${ordItem.productId}-v${liveVersion}`,
            kind: 'order',
            title: `Updated v${liveVersion} ready · ${ordItem.title}`,
            subtitle: `${ordItem.shopName} pushed an updated release package at no extra cost`,
            timestamp: liveProd.assetUpdatedAt || liveProd.createdAt,
            unread:
              !readCutoff ||
              (liveProd.assetUpdatedAt || liveProd.createdAt) > readCutoff,
            avatarUrl: shop?.avatarUrl,
            actionLabel: `Download v${liveVersion}`,
            actionView: { type: 'orders', tab: 'purchases' },
          });
        }
      });
    }
  });

  // 3. Active sales on studios user favorited or followed
  shops.forEach((shop) => {
    if (!isShopSaleActive(shop)) return;
    const hasFavFromShop = products.some(
      (p) => p.shopId === shop.id && favorites.includes(p.id)
    );
    const followsShop = followedShopIds.includes(shop.id);
    if (hasFavFromShop || followsShop) {
      items.push({
        id: `notif-sale-${shop.id}-${shop.saleDiscountPercent}`,
        kind: 'sale',
        title: `${shop.name} · ${shop.saleDiscountPercent}% Off Studio Sale`,
        subtitle:
          shop.saleLabel ||
          (hasFavFromShop
            ? 'An item in your favorites is currently discounted'
            : 'Studio-wide markdown is active right now'),
        timestamp: shop.saleEndsAt ? `Ends ${shop.saleEndsAt}` : 'Active now',
        unread: !readCutoff,
        avatarUrl: shop.avatarUrl,
        actionLabel: 'Visit Shop',
        actionView: { type: 'shop', shopId: shop.id },
      });
    }
  });

  // 4. Reels from followed studios (or recent creator reels)
  reels
    .filter((r) => (r.shopId && followedShopIds.includes(r.shopId)) || followedShopIds.length === 0)
    .slice(0, 4)
    .forEach((reel) => {
      const shop = reel.shopId ? shopMap.get(reel.shopId) : undefined;
      items.push({
        id: `notif-reel-${reel.id}`,
        kind: 'reel',
        title: `${reel.creatorName} shared a new video reel`,
        subtitle: reel.caption,
        timestamp: reel.createdAt,
        unread: !readCutoff || reel.createdAt > readCutoff,
        avatarUrl: reel.creatorAvatarUrl || shop?.avatarUrl,
        actionLabel: 'Watch Reel',
        actionView: { type: 'reels', initialReelId: reel.id },
      });
    });

  // 5. Latest releases from followed studios
  if (followedShopIds.length > 0) {
    products
      .filter((p) => p.status === 'active' && followedShopIds.includes(p.shopId))
      .slice(0, 6)
      .forEach((p) => {
        const shop = shopMap.get(p.shopId);
        items.push({
          id: `notif-listing-${p.id}`,
          kind: 'listing',
          title: `New release from ${shop?.name ?? 'Followed Studio'}`,
          subtitle: p.title,
          timestamp: p.createdAt,
          unread: !readCutoff || p.createdAt > readCutoff,
          avatarUrl: shop?.avatarUrl,
          actionLabel: 'View Drop',
          actionView: { type: 'product', productId: p.id },
        });
      });
  }

  return items.slice(0, 24);
}
