import { AppView, Product, Shop } from '../types/marketplace';

export function syncDiscoverabilityMetadata(
  view: AppView,
  shops: Shop[],
  products: Product[]
): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  let title = 'Afro Digitals — Creative Digital Marketplace & Independent Shops';
  let description =
    'Discover Afro Digitals: buy and sell digital art, Procreate brushes, fonts, links, and creative services across South, East, and West Africa with Yoco Checkout.';
  let schemaData: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'Afro Digitals',
    applicationCategory: 'ShoppingApplication',
    operatingSystem: 'All',
    description,
  };

  if (view.type === 'shop') {
    const shop = shops.find((s) => s.id === view.shopId);
    if (shop) {
      title = `${shop.name} (${shop.location}) — Afro Digitals`;
      description = `${shop.tagline}. Browse instant digital downloads from ${shop.name} on Afro Digitals.`;
      schemaData = {
        '@context': 'https://schema.org',
        '@type': 'Store',
        name: shop.name,
        description: shop.tagline,
        address: shop.location,
        url: `${window.location.origin}/?shop=${encodeURIComponent(shop.slug || shop.id)}`,
      };
    }
  } else if (view.type === 'product') {
    const product = products.find((p) => p.id === view.productId);
    const shop = product ? shops.find((s) => s.id === product.shopId) : undefined;
    if (product) {
      title = `${product.title} — ${shop?.name ?? 'Afro Digitals'}`;
      description = product.description.slice(0, 155);
      schemaData = {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: product.title,
        description: product.description,
        brand: {
          '@type': 'Brand',
          name: shop?.name ?? 'Afro Digitals Creator',
        },
        offers: {
          '@type': 'Offer',
          price: product.price.toFixed(2),
          priceCurrency: 'USD',
          availability: 'https://schema.org/InStock',
        },
      };
    }
  } else if (view.type === 'shops') {
    title = 'Independent African Creative Studios — Afro Digitals';
    description = 'Discover creator-run digital shops across South Africa, West Africa, and East Africa.';
  } else if (view.type === 'explore') {
    title = 'Explore Digital Art, Brushes & Templates — Afro Digitals';
  } else if (view.type === 'reels') {
    title = 'Afro Reels · Creator Video Showcase — Afro Digitals';
    description = 'Watch short vertical demos, studio tips, and shoppable digital product reels on Afro Digitals.';
  } else if (view.type === 'notifications') {
    title = 'Activity & Studio Alerts — Afro Digitals';
  } else if (view.type === 'messages') {
    title = 'Messages · Direct Studio Chat — Afro Digitals';
    description = 'Message independent creators, share digital listings, stickers, and custom project briefs on Afro Digitals.';
  } else if (view.type === 'wallet') {
    title = 'Balance & Payout Settings — Afro Digitals';
    description = 'View your Afro Digitals wallet balance, transaction history, and Yoco & local bank payout settings.';
  } else if (view.type === 'profile') {
    const shop = view.shopId ? shops.find((s) => s.id === view.shopId) : undefined;
    title = shop
      ? `${shop.name} (@${shop.slug}) — Afro Digitals Profile`
      : 'Creator & Business Profile — Afro Digitals';
    description = shop
      ? `${shop.tagline}. View ${shop.name}'s digital product showcase on Afro Digitals.`
      : 'Manage your Afro Digitals creator & digital product showcase profile.';
  }

  document.title = title;

  const setMeta = (selector: string, content: string) => {
    const el = document.querySelector(selector);
    if (el) el.setAttribute('content', content);
  };

  setMeta('meta[name="description"]', description);
  setMeta('meta[property="og:title"]', title);
  setMeta('meta[property="og:description"]', description);
  setMeta('meta[name="twitter:title"]', title);
  setMeta('meta[name="twitter:description"]', description);

  let ldScript = document.getElementById('afro-digitals-dynamic-ld');
  if (!ldScript) {
    ldScript = document.createElement('script');
    ldScript.id = 'afro-digitals-dynamic-ld';
    ldScript.setAttribute('type', 'application/ld+json');
    document.head.appendChild(ldScript);
  }
  ldScript.textContent = JSON.stringify(schemaData);
}

export function getShareUrl(view: AppView, shops: Shop[]): string {
  if (typeof window === 'undefined') return '';
  const origin = window.location.origin;
  if (view.type === 'shop') {
    const shop = shops.find((s) => s.id === view.shopId);
    return `${origin}/?shop=${encodeURIComponent(shop?.slug || view.shopId)}`;
  }
  if (view.type === 'profile' && view.shopId) {
    const shop = shops.find((s) => s.id === view.shopId);
    return `${origin}/?shop=${encodeURIComponent(shop?.slug || view.shopId)}`;
  }
  if (view.type === 'product') {
    return `${origin}/?product=${encodeURIComponent(view.productId)}`;
  }
  if (view.type === 'reels') {
    return view.initialReelId
      ? `${origin}/?view=reels&reel=${encodeURIComponent(view.initialReelId)}`
      : `${origin}/?view=reels`;
  }
  if (view.type === 'messages') {
    return `${origin}/?view=messages`;
  }
  if (view.type === 'wallet') {
    return `${origin}/?view=wallet`;
  }
  if (
    view.type === 'explore' ||
    view.type === 'shops' ||
    view.type === 'sell' ||
    view.type === 'notifications'
  ) {
    return `${origin}/?view=${view.type}`;
  }
  return `${origin}/`;
}
