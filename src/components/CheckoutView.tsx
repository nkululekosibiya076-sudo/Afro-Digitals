import React, { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  CreditCard,
  Download,
  ExternalLink,
  Link2,
  Lock,
  MessageCircle,
  ShieldCheck,
} from 'lucide-react';
import { auth, extractFriendlyErrorMessage } from '../firebase';
import {
  AppView,
  CartItem,
  Coupon,
  CurrencyCode,
  Order,
  Product,
  SellerPaymentAccount,
  Shop,
  ShopCartPreferences,
} from '../types/marketplace';
import { convertUsdAmount, formatCurrency } from '../utils/currency';
import {
  downloadDigitalOrderItem,
  downloadOrderLicenseCertificate,
} from '../utils/downloadAsset';
import {
  computeShopBundleDiscount,
  getEffectiveProductPrice,
} from '../utils/marketplaceHelpers';
import { ArtworkPreview } from './ArtworkPreview';
import { BrandLogo } from './BrandLogo';

const PLATFORM_COMMISSION_RATE = 0.01;
const PENDING_YOCO_STORAGE_KEY = 'afro_pending_yoco_checkout';

interface YocoPopupResult {
  id?: string;
  error?: { message?: string };
}

interface YocoSdkInstance {
  showPopup: (options: {
    amountInCents: number;
    currency: 'ZAR';
    name: string;
    description: string;
    callback: (result: YocoPopupResult) => void;
  }) => void;
}

declare global {
  interface Window {
    YocoSDK?: new (opts: { publicKey: string }) => YocoSdkInstance;
  }
}

function loadYocoSdkScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.YocoSDK) {
      resolve();
      return;
    }
    const scriptUrl = 'https://js.yoco.com/sdk/v1/yoco-sdk-web.js';
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${scriptUrl}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Yoco SDK failed to load.')), {
        once: true,
      });
      return;
    }
    const script = document.createElement('script');
    script.src = scriptUrl;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Yoco Web SDK unavailable.'));
    document.body.appendChild(script);
  });
}

function safeHttpsUrl(url?: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

interface CheckoutViewProps {
  cartItems: CartItem[];
  products: Product[];
  shops: Shop[];
  coupons: Coupon[];
  currency: CurrencyCode;
  shopPrefs: Record<string, ShopCartPreferences>;
  isAuthenticated: boolean;
  userEmail?: string | null;
  userDisplayName?: string | null;
  onSignIn: () => void;
  onCompleteOrder: (params: {
    buyerEmail: string;
    paymentMethod: string;
    paymentProvider: string;
    paymentReference?: string;
  }) => Promise<Order>;
  onNavigate: (view: AppView) => void;
}

export const CheckoutView: React.FC<CheckoutViewProps> = ({
  cartItems,
  products,
  shops,
  coupons,
  currency,
  shopPrefs,
  isAuthenticated,
  userEmail,
  userDisplayName,
  onSignIn,
  onCompleteOrder,
  onNavigate,
}) => {
  const [email, setEmail] = useState(userEmail ?? '');
  const [fullName, setFullName] = useState(userDisplayName ?? '');
  const [manualReceiptRef, setManualReceiptRef] = useState('');
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [yocoConfig, setYocoConfig] = useState<{
    publicKey: string;
    serverCheckoutEnabled: boolean;
    inlinePopupEnabled: boolean;
  }>({ publicKey: '', serverCheckoutEnabled: false, inlinePopupEnabled: false });
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  useEffect(() => {
    if (userEmail && !email) setEmail(userEmail);
    if (userDisplayName && !fullName) setFullName(userDisplayName);
  }, [userEmail, userDisplayName, email, fullName]);

  useEffect(() => {
    let active = true;
    fetch('/api/payments/config')
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            publicKey?: string;
            serverCheckoutEnabled?: boolean;
            inlinePopupEnabled?: boolean;
          } | null
        ) => {
          if (active && data) {
            setYocoConfig({
              publicKey: typeof data.publicKey === 'string' ? data.publicKey : '',
              serverCheckoutEnabled: Boolean(data.serverCheckoutEnabled),
              inlinePopupEnabled: Boolean(data.inlinePopupEnabled),
            });
          }
        }
      )
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Complete Hosted Yoco Checkout redirect return if returning with ?yoco_status=success
  useEffect(() => {
    if (typeof window === 'undefined' || !isAuthenticated || cartItems.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const yocoStatus = params.get('yoco_status');
    if (!yocoStatus) return;

    const cleanSearch = () => {
      const url = new URL(window.location.href);
      url.searchParams.delete('yoco_status');
      url.searchParams.delete('ref');
      window.history.replaceState({}, '', url.toString());
    };

    if (yocoStatus === 'cancelled') {
      sessionStorage.removeItem(PENDING_YOCO_STORAGE_KEY);
      setErrorMsg('Yoco Checkout was cancelled before payment completed.');
      cleanSearch();
      return;
    }
    if (yocoStatus === 'failed') {
      sessionStorage.removeItem(PENDING_YOCO_STORAGE_KEY);
      setErrorMsg('Yoco could not authorize that card payment. Please try another method.');
      cleanSearch();
      return;
    }
    if (yocoStatus === 'success') {
      const rawPending = sessionStorage.getItem(PENDING_YOCO_STORAGE_KEY);
      if (!rawPending) {
        cleanSearch();
        return;
      }
      let pending: {
        checkoutId?: string;
        buyerEmail?: string;
        shopName?: string;
        reference?: string;
      } | null = null;
      try {
        pending = JSON.parse(rawPending);
      } catch {
        pending = null;
      }
      if (!pending?.checkoutId) {
        sessionStorage.removeItem(PENDING_YOCO_STORAGE_KEY);
        cleanSearch();
        return;
      }

      setProcessing(true);
      (async () => {
        try {
          const idToken = await auth.currentUser?.getIdToken();
          if (!idToken) throw new Error('Sign in required to confirm Yoco receipt.');
          const verifyResp = await fetch('/api/payments/yoco/verify', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({ checkoutId: pending.checkoutId }),
          });
          const verifyData = (await verifyResp.json().catch(() => ({}))) as {
            verified?: boolean;
            error?: string;
          };
          if (!verifyResp.ok || verifyData.verified === false) {
            throw new Error(verifyData.error || 'Unable to verify Yoco payment.');
          }
          const order = await onCompleteOrder({
            buyerEmail: pending.buyerEmail || userEmail || 'collector@afrodigitals.app',
            paymentMethod: 'Yoco Checkout (Card / Instant EFT)',
            paymentProvider: `Yoco Checkout (${pending.shopName || 'Afro Digitals'})`,
            paymentReference: pending.checkoutId || pending.reference,
          });
          setConfirmedOrder(order);
        } catch (err) {
          setErrorMsg(extractFriendlyErrorMessage(err, 'Unable to finalize Yoco order.'));
        } finally {
          sessionStorage.removeItem(PENDING_YOCO_STORAGE_KEY);
          cleanSearch();
          setProcessing(false);
        }
      })();
    }
  }, [isAuthenticated, cartItems.length]);

  const productMap = new Map(products.map((p) => [p.id, p]));
  const shopMap = new Map(shops.map((s) => [s.id, s]));

  let subtotalUsd = 0;
  let bundleDiscountUsd = 0;
  let discountUsd = 0;

  const grouped = new Map<string, CartItem[]>();
  cartItems.forEach((ci) => {
    const arr = grouped.get(ci.shopId) ?? [];
    arr.push(ci);
    grouped.set(ci.shopId, arr);
  });

  Array.from(grouped.entries()).forEach(([shopId, items]) => {
    const shop = shopMap.get(shopId);
    let shopSub = 0;
    items.forEach((ci) => {
      const p = productMap.get(ci.productId);
      if (!p) return;
      const effective = getEffectiveProductPrice(p, shop, {
        license: ci.license,
        variationDelta: ci.variationPriceDelta ?? 0,
        currency,
      });
      shopSub += effective.unitPrice * ci.quantity;
    });
    subtotalUsd += shopSub;

    const bundle = computeShopBundleDiscount({ items, shop, shopSubtotal: shopSub });
    bundleDiscountUsd += bundle.discountAmount;
    const postBundleSub = Math.max(0, shopSub - bundle.discountAmount);

    const code = shopPrefs[shopId]?.couponCode;
    if (code) {
      const coupon = coupons.find(
        (c) => c.shopId === shopId && c.active && c.code.toUpperCase() === code.toUpperCase()
      );
      if (coupon) {
        discountUsd += (postBundleSub * coupon.discountPercent) / 100;
      }
    }
  });

  const totalUsd = Math.max(0, subtotalUsd - bundleDiscountUsd - discountUsd);
  const platformFeeUsd = Number((totalUsd * PLATFORM_COMMISSION_RATE).toFixed(2));
  const sellerNetUsd = Number(Math.max(0, totalUsd - platformFeeUsd).toFixed(2));

  const bagShops = Array.from(grouped.keys())
    .map((id) => shopMap.get(id))
    .filter((s): s is Shop => Boolean(s));

  const sellerAccounts: { shop: Shop; account: SellerPaymentAccount }[] = [];
  bagShops.forEach((shop) => {
    (shop.connectedAccounts ?? [])
      .filter((acc) => acc.enabled)
      .forEach((account) => {
        sellerAccounts.push({ shop, account });
      });
  });

  const activeEntry =
    sellerAccounts.find((e) => e.account.id === selectedAccountId) ??
    sellerAccounts[0] ??
    null;

  useEffect(() => {
    if (sellerAccounts.length > 0 && !activeEntry) {
      setSelectedAccountId(sellerAccounts[0].account.id);
    }
  }, [sellerAccounts.length]);

  const chargeCurrency: CurrencyCode = activeEntry
    ? activeEntry.account.currency
    : currency;
  const chargeAmount = convertUsdAmount(totalUsd, chargeCurrency);
  const zarTotalAmount = convertUsdAmount(totalUsd, 'ZAR');

  if (confirmedOrder) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-10 pb-14 space-y-6">
        <div className="bg-white border border-[#E1E3DF] rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs">
          <div className="flex items-start gap-4 border-b border-[#EFEFEF] pb-6">
            <CheckCircle2 className="w-8 h-8 text-[#1F5E45] shrink-0 mt-1" />
            <div className="space-y-1.5 min-w-0">
              <p className="text-xs font-mono text-[#1F5E45] font-medium">
                {confirmedOrder.orderNumber} · {confirmedOrder.status}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#222222]">
                Thank you for supporting independent African studios
              </h1>
              <p className="text-sm text-[#595959]">
                Receipt &amp; download package unlocked for <strong>{confirmedOrder.buyerEmail}</strong> via{' '}
                <strong>{confirmedOrder.paymentProvider}</strong>.
              </p>
              {confirmedOrder.paymentReference && (
                <p className="text-xs text-[#595959] font-mono break-all">
                  Yoco Reference: {confirmedOrder.paymentReference}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-[#222222]">Ready for Instant Delivery</h2>
            {confirmedOrder.items.map((item, idx) => {
              const verifiedLink = safeHttpsUrl(item.deliverableUrl);
              return (
                <div
                  key={`${item.productId}-${idx}`}
                  className="p-4 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-16 h-12 rounded-lg overflow-hidden bg-white border border-[#E5E5E5] shrink-0">
                      <ArtworkPreview
                        imageUrl={item.imageUrl}
                        artworkTheme={item.artworkTheme}
                        title={item.title}
                      />
                    </div>
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-sm font-semibold text-[#222222] truncate">{item.title}</p>
                      <p className="text-xs text-[#595959]">
                        {item.shopName} · {item.license} License · {item.fileFormats.join(', ')}
                      </p>
                      {item.serviceTurnaround && (
                        <p className="text-xs text-[#1F5E45] font-medium">
                          Service turnaround: {item.serviceTurnaround}
                        </p>
                      )}
                      {item.deliverableNote && (
                        <p className="text-xs text-[#4A4A4A]">{item.deliverableNote}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {verifiedLink && (
                      <a
                        href={verifiedLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#F1641E] hover:bg-[#D9531E] text-white text-xs font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        <span>Open Resource Link</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    {item.deliverableType === 'digital_service' && (
                      <button
                        type="button"
                        onClick={() =>
                          onNavigate({
                            type: 'messages',
                            shopId: item.shopId,
                            productId: item.productId,
                          })
                        }
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full border border-[#D4D4D4] bg-white hover:border-[#222222] text-xs font-semibold text-[#222222] cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Message Studio Brief</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        void downloadDigitalOrderItem(
                          item,
                          confirmedOrder.orderNumber,
                          undefined,
                          undefined,
                          confirmedOrder.id
                        ).catch((err) =>
                          setErrorMsg(err instanceof Error ? err.message : 'Download unavailable.')
                        )
                      }
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[#1F5E45] hover:bg-[#174835] text-white text-xs font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      <Download className="w-4 h-4" />
                      <span>
                        {item.deliverableType === 'file_download' || !item.deliverableType
                          ? 'Download Files'
                          : 'Download Receipt'}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-4 border-t border-[#EFEFEF] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="text-sm text-[#595959] tabular-nums">
              Total:{' '}
              <strong className="text-[#222222]">
                {formatCurrency(confirmedOrder.total, confirmedOrder.currency)}
              </strong>{' '}
              via {confirmedOrder.paymentProvider}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => downloadOrderLicenseCertificate(confirmedOrder)}
                className="px-4 py-2.5 rounded-full border border-[#D4D4D4] text-sm font-medium text-[#222222] hover:border-[#222222] cursor-pointer whitespace-nowrap"
              >
                License &amp; Receipt
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ type: 'orders', tab: 'purchases' })}
                className="px-4 py-2.5 rounded-full border border-[#D4D4D4] text-sm font-medium text-[#222222] hover:border-[#222222] cursor-pointer whitespace-nowrap"
              >
                View All Purchases
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ type: 'home' })}
                className="px-5 py-2.5 rounded-full bg-[#F1641E] text-white text-sm font-semibold hover:bg-[#D9531E] cursor-pointer whitespace-nowrap"
              >
                Back to Marketplace
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (cartItems.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-12">
        <div className="bg-white border border-[#E5E5E5] rounded-2xl p-10 text-center space-y-4">
          <h1 className="font-display text-2xl font-semibold text-[#222222]">
            Your checkout bag is empty
          </h1>
          <p className="text-sm text-[#595959]">
            Add a digital print, brush set, or template before checking out with Yoco.
          </p>
          <button
            type="button"
            onClick={() => onNavigate({ type: 'explore' })}
            className="px-6 py-2.5 rounded-full bg-[#F1641E] text-white text-sm font-semibold hover:bg-[#D9531E] cursor-pointer whitespace-nowrap"
          >
            Explore Marketplace
          </button>
        </div>
      </div>
    );
  }

  const activeAccount = activeEntry?.account;
  const externalPaymentLink = safeHttpsUrl(activeAccount?.checkoutUrl);
  const sellerPublicKey =
    activeAccount?.accountHandle?.startsWith('pk_') ? activeAccount.accountHandle : '';

  const handleYocoCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!isAuthenticated) {
      onSignIn();
      return;
    }
    if (!email.trim()) {
      setErrorMsg('Please enter an email address for your digital receipt.');
      return;
    }

    const shopName = activeEntry?.shop.name || bagShops[0]?.name || 'Afro Digitals Studio';

    if (manualReceiptRef.trim()) {
      setProcessing(true);
      try {
        const order = await onCompleteOrder({
          buyerEmail: email.trim(),
          paymentMethod: 'Yoco Payment Link',
          paymentProvider: `Yoco Checkout (${shopName})`,
          paymentReference: manualReceiptRef.trim(),
        });
        setConfirmedOrder(order);
      } catch (err) {
        setErrorMsg(extractFriendlyErrorMessage(err, 'Could not confirm Yoco payment reference.'));
      } finally {
        setProcessing(false);
      }
      return;
    }

    setProcessing(true);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) {
        setErrorMsg('Please sign in again to initiate Yoco Checkout.');
        setProcessing(false);
        return;
      }

      const orderNumber = `AFRO-${Math.floor(1050 + Math.random() * 8900)}`;
      const prepResp = await fetch('/api/payments/yoco/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          amount: Math.max(0.5, chargeAmount),
          currency: chargeCurrency,
          email: email.trim(),
          orderNumber,
          sellerYocoPublicKey: sellerPublicKey || undefined,
          sellerShopName: shopName,
        }),
      });

      const prepData = (await prepResp.json().catch(() => ({}))) as {
        error?: string;
        mode?: 'hosted_redirect' | 'inline_sdk' | 'studio_direct';
        checkoutId?: string;
        redirectUrl?: string;
        reference?: string;
        publicKey?: string;
        amountInCents?: number;
      };

      if (!prepResp.ok) {
        setErrorMsg(prepData.error || 'Could not initialize Yoco Checkout.');
        setProcessing(false);
        return;
      }

      // 1. Hosted Yoco Checkout redirect (server-side YOCO_SECRET_KEY)
      if (prepData.mode === 'hosted_redirect' && prepData.redirectUrl && prepData.checkoutId) {
        sessionStorage.setItem(
          PENDING_YOCO_STORAGE_KEY,
          JSON.stringify({
            checkoutId: prepData.checkoutId,
            buyerEmail: email.trim(),
            shopName,
            reference: prepData.reference,
          })
        );
        window.location.href = prepData.redirectUrl;
        return;
      }

      // 2. Client Yoco Web SDK Popup (YOCO_PUBLIC_KEY or seller's pk_ key)
      const effectivePk = prepData.publicKey || sellerPublicKey || yocoConfig.publicKey;
      if (prepData.mode === 'inline_sdk' && effectivePk) {
        await loadYocoSdkScript().catch(() => undefined);
        if (window.YocoSDK) {
          const yoco = new window.YocoSDK({ publicKey: effectivePk });
          await new Promise<void>((resolve, reject) => {
            yoco.showPopup({
              amountInCents: Math.max(200, prepData.amountInCents || Math.round(zarTotalAmount * 100)),
              currency: 'ZAR',
              name: shopName,
              description: `Afro Digitals · ${cartItems.length} item(s)`,
              callback: async (result) => {
                if (result.error) {
                  reject(new Error(result.error.message || 'Yoco card checkout was cancelled.'));
                  return;
                }
                try {
                  const order = await onCompleteOrder({
                    buyerEmail: email.trim(),
                    paymentMethod: 'Yoco Web Card / EFT',
                    paymentProvider: `Yoco Checkout (${shopName})`,
                    paymentReference: result.id || prepData.reference || orderNumber,
                  });
                  setConfirmedOrder(order);
                  resolve();
                } catch (err) {
                  reject(err);
                }
              },
            });
          });
          setProcessing(false);
          return;
        }
      }

      // 3. Direct preview completion with Yoco reference & 1% commission accounting
      const order = await onCompleteOrder({
        buyerEmail: email.trim(),
        paymentMethod: 'Yoco Checkout',
        paymentProvider: `Yoco Checkout (${shopName})`,
        paymentReference: prepData.reference || orderNumber,
      });
      setConfirmedOrder(order);
    } catch (err) {
      setErrorMsg(extractFriendlyErrorMessage(err, 'Yoco Checkout could not be completed.'));
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="max-w-[1160px] mx-auto px-4 sm:px-6 pt-8 pb-14 space-y-8">
      <div className="border-b border-[#E5E5E5] pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#0082B3]">
            Yoco Secure Checkout · 1% Marketplace Fee
          </p>
          <h1 className="font-display text-3xl font-semibold text-[#222222] mt-1">
            Complete Your Order
          </h1>
          <p className="text-sm text-[#595959] mt-1">
            Pay with Card or Instant EFT via Yoco. Creators keep 99% settled to their local bank.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#EAF7FB] border border-[#BFE6F3] text-xs font-semibold text-[#006994] shrink-0">
          <Lock className="w-3.5 h-3.5" />
          <span>Powered by Yoco</span>
        </span>
      </div>

      {!isAuthenticated && (
        <div className="bg-[#FAF3E8] border border-[#EFE4D4] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandLogo size="md" />
            <div>
              <p className="text-sm font-semibold text-[#222222]">
                Sign in to Afro Digitals to save orders &amp; unlock instant downloads
              </p>
              <p className="text-xs text-[#595959]">
                Your digital files, resource links, and license certificates stay linked to your account.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#F1641E] text-white text-xs font-semibold hover:bg-[#D9531E] cursor-pointer shrink-0 whitespace-nowrap"
          >
            <span>Sign in to Afro Digitals</span>
          </button>
        </div>
      )}

      <form onSubmit={handleYocoCheckout} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white border border-[#E5E5E5] rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-xl font-semibold text-[#222222]">
              1. Buyer &amp; Digital Delivery Details
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#222222] block">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] focus:bg-white focus:outline-none focus:border-[#222222] text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#222222] block">
                  Email for Receipt &amp; Downloads
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] focus:bg-white focus:outline-none focus:border-[#222222] text-sm"
                />
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#E5E5E5] rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-xl font-semibold text-[#222222]">
                2. Yoco Payment Method
              </h2>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0F172A] text-white text-xs font-semibold">
                <CreditCard className="w-3.5 h-3.5 text-[#00AEEF]" />
                <span>Yoco</span>
              </span>
            </div>

            {sellerAccounts.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#F4FAFC] border border-[#CBEAF5] space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
                  <ShieldCheck className="w-4 h-4 text-[#0082B3]" />
                  <span>
                    {yocoConfig.serverCheckoutEnabled
                      ? 'Yoco Hosted Checkout Active'
                      : yocoConfig.inlinePopupEnabled
                      ? 'Yoco Card & EFT Popup Active'
                      : 'Yoco Studio Checkout Ready'}
                  </span>
                </div>
                <p className="text-xs text-[#4A5568] leading-relaxed">
                  Checkout processes safely via Yoco with a flat <strong>1% Afro Digitals fee</strong> and <strong>99% paid directly to the creator studio</strong>.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {sellerAccounts.map(({ shop, account }) => {
                  const isSelected = activeAccount?.id === account.id;
                  return (
                    <label
                      key={account.id}
                      className={`flex items-start justify-between gap-3 p-4 rounded-xl border cursor-pointer transition-colors ${
                        isSelected
                          ? 'border-[#0082B3] bg-[#F4FAFC]'
                          : 'border-[#E5E5E5] bg-[#FAFAFA] hover:border-[#222222]/40'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="radio"
                          name="sellerPaymentAccount"
                          checked={isSelected}
                          onChange={() => {
                            setSelectedAccountId(account.id);
                            setErrorMsg(null);
                          }}
                          className="accent-[#0082B3] mt-1"
                        />
                        <div className="space-y-0.5">
                          <p className="text-sm font-semibold text-[#222222]">
                            Yoco Checkout · {shop.name}
                          </p>
                          <p className="text-xs text-[#595959]">
                            {account.region} · Settles in {account.currency}
                            {account.bankName && account.bankAccountLast4
                              ? ` · ${account.bankName} ••••${account.bankAccountLast4}`
                              : ''}
                          </p>
                        </div>
                      </div>
                      <Building2 className="w-4 h-4 text-[#0082B3] shrink-0 mt-0.5" />
                    </label>
                  );
                })}
              </div>
            )}

            {(externalPaymentLink || activeAccount?.bankName) && (
              <div className="p-4 rounded-xl bg-[#FAFAFA] border border-[#E5E5E5] space-y-3">
                {activeAccount?.bankName && activeAccount?.bankAccountLast4 && (
                  <div className="flex items-center justify-between gap-2 text-xs text-[#595959]">
                    <span className="font-medium text-[#222222]">Linked Settlement Bank</span>
                    <span className="font-mono">
                      {activeAccount.bankName} (••••{activeAccount.bankAccountLast4})
                    </span>
                  </div>
                )}

                {externalPaymentLink && (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs text-[#595959]">
                      Or pay directly via {activeEntry?.shop.name}&apos;s Yoco Payment Page:
                    </span>
                    <a
                      href={externalPaymentLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0F172A] text-white text-xs font-semibold whitespace-nowrap"
                    >
                      <span>Open Yoco Pay Link</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#222222] block">
                    Yoco Payment Reference (optional)
                  </label>
                  <input
                    type="text"
                    value={manualReceiptRef}
                    onChange={(e) => setManualReceiptRef(e.target.value)}
                    placeholder="Optional Yoco receipt code if paid via direct link"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#D4D4D4] bg-white text-sm font-mono"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E5E5E5] rounded-2xl p-6 space-y-5 lg:sticky lg:top-24">
          <h2 className="font-display text-xl font-semibold text-[#222222]">
            Order Summary ({cartItems.reduce((a, b) => a + b.quantity, 0)} items)
          </h2>

          <div className="space-y-4 max-h-72 overflow-y-auto pr-1">
            {Array.from(grouped.entries()).map(([shopId, items]) => {
              const shop = shopMap.get(shopId);
              return (
                <div key={shopId} className="space-y-2.5 pb-3 border-b border-[#EFEFEF] last:border-b-0">
                  <p className="text-xs font-semibold text-[#F1641E]">{shop?.name}</p>
                  {items.map((ci) => {
                    const p = productMap.get(ci.productId);
                    if (!p) return null;
                    const effective = getEffectiveProductPrice(p, shop, {
                      license: ci.license,
                      variationDelta: ci.variationPriceDelta ?? 0,
                      currency,
                    });
                    const priceUsd = effective.unitPrice * ci.quantity;
                    const variationLine =
                      ci.selectedVariations && Object.keys(ci.selectedVariations).length > 0
                        ? Object.values(ci.selectedVariations).join(' · ')
                        : '';
                    return (
                      <div key={ci.id} className="flex items-center justify-between gap-3 text-sm">
                        <div className="min-w-0">
                          <p className="font-medium text-[#222222] truncate">{p.title}</p>
                          <p className="text-xs text-[#595959]">
                            {ci.license}
                            {variationLine ? ` · ${variationLine}` : ''}
                            {' · '}Qty {ci.quantity}
                          </p>
                        </div>
                        <span className="font-semibold text-[#222222] tabular-nums shrink-0">
                          {formatCurrency(priceUsd, chargeCurrency)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>

          <div className="space-y-2 pt-3 border-t border-[#EFEFEF] text-sm">
            <div className="flex justify-between text-[#595959]">
              <span>Subtotal ({chargeCurrency})</span>
              <span className="tabular-nums">{formatCurrency(subtotalUsd, chargeCurrency)}</span>
            </div>
            {bundleDiscountUsd > 0 && (
              <div className="flex justify-between text-[#1F5E45] font-medium">
                <span>Studio Bundle Savings</span>
                <span className="tabular-nums">−{formatCurrency(bundleDiscountUsd, chargeCurrency)}</span>
              </div>
            )}
            {discountUsd > 0 && (
              <div className="flex justify-between text-[#1F5E45] font-medium">
                <span>Coupon Discount</span>
                <span className="tabular-nums">−{formatCurrency(discountUsd, chargeCurrency)}</span>
              </div>
            )}
            <div className="flex justify-between text-[#595959]">
              <span>Digital Delivery</span>
              <span className="text-[#1F5E45] font-medium">Instant · Free</span>
            </div>

            <div className="p-3 rounded-xl bg-[#F8F9FA] border border-[#EAECEF] space-y-1 text-xs">
              <div className="flex justify-between text-[#595959]">
                <span>Afro Digitals Platform Fee (1% included)</span>
                <span className="tabular-nums font-medium text-[#222222]">
                  {formatCurrency(platformFeeUsd, chargeCurrency)}
                </span>
              </div>
              <div className="flex justify-between text-[#1F5E45] font-medium">
                <span>Creator Net Settlement (99%)</span>
                <span className="tabular-nums">{formatCurrency(sellerNetUsd, chargeCurrency)}</span>
              </div>
            </div>

            <div className="flex justify-between items-baseline text-lg font-semibold text-[#222222] pt-2 border-t border-[#EFEFEF]">
              <span>Total ({chargeCurrency})</span>
              <span className="tabular-nums">{formatCurrency(totalUsd, chargeCurrency)}</span>
            </div>
            {chargeCurrency !== 'ZAR' && (
              <div className="flex justify-between text-xs text-[#595959] tabular-nums">
                <span>Yoco ZAR settlement equivalent</span>
                <span>R{zarTotalAmount.toFixed(2)}</span>
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={processing}
            className="w-full py-3.5 px-5 rounded-full bg-[#0F172A] hover:bg-black disabled:opacity-60 text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2.5 cursor-pointer whitespace-nowrap"
          >
            <span className="w-5 h-5 rounded-full bg-[#00AEEF] text-[#0F172A] font-black text-[11px] flex items-center justify-center shrink-0">
              Y
            </span>
            <span>
              {processing
                ? 'Connecting to Yoco...'
                : !isAuthenticated
                ? 'Sign in & Pay with Yoco'
                : `Pay ${formatCurrency(totalUsd, chargeCurrency)} via Yoco`}
            </span>
          </button>

          <p className="text-[11px] text-center text-[#767676]">
            Cards &amp; Instant EFT secured by Yoco · Instant digital unlock
          </p>
        </div>
      </form>
    </div>
  );
};
