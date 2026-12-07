import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  FileDown,
  Globe,
  HelpCircle,
  Layers,
  Link2,
  Lock,
  Plus,
  ReceiptText,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import {
  AfricaRegion,
  AppView,
  CurrencyCode,
  Order,
  Product,
  SellerPaymentAccount,
  Shop,
  ShopPayoutSettings,
  UserProfileData,
} from '../types/marketplace';
import { CURRENCIES, formatCurrency } from '../utils/currency';

const PLATFORM_COMMISSION_RATE = 0.01;

const LOCAL_BANK_OPTIONS = [
  'FNB (First National Bank)',
  'Standard Bank',
  'Capitec Bank',
  'Absa Bank',
  'Nedbank',
  'TymeBank',
  'Discovery Bank',
  'GTBank',
  'Zenith Bank',
  'Access Bank',
  'KCB Bank',
  'Equity Bank',
  'Stanbic Bank',
  'Other Local Bank',
] as const;

type WalletTab = 'overview' | 'analytics' | 'payouts' | 'transactions';
type AnalyticsRange = '7d' | '30d' | 'all';

interface WalletDashboardViewProps {
  initialTab?: WalletTab;
  currency: CurrencyCode;
  onCurrencyChange: (c: CurrencyCode) => void;
  isAuthenticated: boolean;
  userUid?: string;
  userDisplayName?: string | null;
  userEmail?: string | null;
  userProfile: UserProfileData;
  userShop?: Shop;
  payoutSettings?: ShopPayoutSettings | null;
  orders: Order[];
  products: Product[];
  onUpdateConnectedAccounts: (accounts: SellerPaymentAccount[]) => Promise<void> | void;
  onSavePayoutSettings?: (settings: ShopPayoutSettings) => Promise<void>;
  onSignIn: () => void;
  onBack: () => void;
  onNavigate: (view: AppView) => void;
}

function isValidHttpsLink(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const WalletDashboardView: React.FC<WalletDashboardViewProps> = ({
  initialTab = 'overview',
  currency,
  onCurrencyChange,
  isAuthenticated,
  userUid,
  userDisplayName,
  userEmail,
  userProfile,
  userShop,
  payoutSettings,
  orders,
  products,
  onUpdateConnectedAccounts,
  onSavePayoutSettings,
  onSignIn,
  onBack,
  onNavigate,
}) => {
  const [activeTab, setActiveTab] = useState<WalletTab>(initialTab);
  const [analyticsRange, setAnalyticsRange] = useState<AnalyticsRange>('30d');
  const [txFilter, setTxFilter] = useState<'all' | 'income' | 'purchases'>('all');
  const [hideAmounts, setHideAmounts] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  // Local bank & Yoco settlement linking state
  const [showAddMethod, setShowAddMethod] = useState(false);
  const [showCustomCheckoutLink, setShowCustomCheckoutLink] = useState(false);
  const [accRegion, setAccRegion] = useState<AfricaRegion>(userShop?.region ?? 'SA');
  const [accCurrency, setAccCurrency] = useState<CurrencyCode>(userShop?.payoutCurrency ?? 'ZAR');
  const [yocoCheckoutUrl, setYocoCheckoutUrl] = useState(payoutSettings?.yocoCheckoutUrl ?? '');
  const [bankCountry, setBankCountry] = useState(payoutSettings?.bankCountry ?? 'South Africa');
  const [bankChoice, setBankChoice] = useState<string>(
    payoutSettings?.bankName &&
      LOCAL_BANK_OPTIONS.includes(payoutSettings.bankName as (typeof LOCAL_BANK_OPTIONS)[number])
      ? payoutSettings.bankName
      : payoutSettings?.bankName
      ? 'Other Local Bank'
      : 'Capitec Bank'
  );
  const [customBankName, setCustomBankName] = useState(
    payoutSettings?.bankName &&
      !LOCAL_BANK_OPTIONS.includes(payoutSettings.bankName as (typeof LOCAL_BANK_OPTIONS)[number])
      ? payoutSettings.bankName
      : ''
  );
  const [bankAccountHolder, setBankAccountHolder] = useState(
    payoutSettings?.bankAccountHolder ?? userShop?.ownerName ?? userDisplayName ?? ''
  );
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [bankBranchCode, setBankBranchCode] = useState(payoutSettings?.bankBranchCode ?? '');
  const [bankAccountType, setBankAccountType] = useState<
    'Cheque / Current' | 'Savings' | 'Business'
  >(payoutSettings?.bankAccountType ?? 'Cheque / Current');
  const [accError, setAccError] = useState<string | null>(null);
  const [accSavedNotice, setAccSavedNotice] = useState(false);
  const [savingAcc, setSavingAcc] = useState(false);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (userShop) {
      setAccRegion(userShop.region);
      setAccCurrency(userShop.payoutCurrency || 'ZAR');
    }
  }, [userShop?.id]);

  useEffect(() => {
    if (!payoutSettings) return;
    if (payoutSettings.yocoCheckoutUrl) setYocoCheckoutUrl(payoutSettings.yocoCheckoutUrl);
    if (payoutSettings.bankCountry) setBankCountry(payoutSettings.bankCountry);
    if (payoutSettings.bankAccountHolder) setBankAccountHolder(payoutSettings.bankAccountHolder);
    if (payoutSettings.bankBranchCode) setBankBranchCode(payoutSettings.bankBranchCode);
    if (payoutSettings.bankAccountType) setBankAccountType(payoutSettings.bankAccountType);
  }, [payoutSettings]);

  const connectedAccounts = userShop?.connectedAccounts ?? [];
  const activeAccountsCount = connectedAccounts.filter((a) => a.enabled).length;
  const shopProducts = useMemo(
    () => (userShop ? products.filter((p) => p.shopId === userShop.id) : []),
    [products, userShop]
  );
  const activeShopProductsCount = shopProducts.filter((p) => p.status === 'active').length;

  const displayName =
    userProfile.displayName || userShop?.name || userDisplayName || 'Creator';
  const handle =
    userProfile.handle ||
    userShop?.slug ||
    (userEmail ? userEmail.split('@')[0].toLowerCase().replace(/[^a-z0-9._]/g, '') : 'creator');
  const avatarUrl = userProfile.avatarUrl || userShop?.avatarUrl || '';

  // Compute real income (net 99% after 1% Afro Digitals fee) & purchase ledgers from live orders
  const ledger = useMemo(() => {
    const entries: {
      id: string;
      orderNumber: string;
      kind: 'income' | 'purchase';
      title: string;
      subtitle: string;
      amountUsd: number;
      feeUsd: number;
      date: string;
      statusLabel: string;
    }[] = [];

    const sellerSalesByDate = new Map<string, number>();
    const sellerOrdersByDate = new Map<string, number>();
    const productRevenueMap = new Map<string, { revenueUsd: number; units: number }>();

    let grossIncomeUsd = 0;
    let totalCommissionUsd = 0;
    let netIncomeUsd = 0;
    let monthNetIncomeUsd = 0;
    let weekNetIncomeUsd = 0;
    let totalSpentUsd = 0;
    let salesOrderCount = 0;
    let purchaseOrderCount = 0;

    const now = new Date();
    const cutoff30 = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const cutoff7 = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    orders.forEach((ord) => {
      const isSeller = Boolean(
        userUid &&
          (ord.sellerUid === userUid ||
            (userShop && ord.items.some((i) => i.shopId === userShop.id)))
      );
      const isBuyer = Boolean(userUid && ord.buyerUid === userUid);

      if (isSeller) {
        const shopItems = userShop
          ? ord.items.filter((i) => i.shopId === userShop.id)
          : ord.items;
        const grossSale =
          shopItems.length > 0
            ? shopItems.reduce((sum, i) => sum + i.pricePaid * i.quantity, 0)
            : ord.total;
        const rate =
          typeof ord.commissionRate === 'number' ? ord.commissionRate : PLATFORM_COMMISSION_RATE;
        const fee =
          typeof ord.platformFee === 'number' && ord.sellerUid === userUid
            ? ord.platformFee
            : Number((grossSale * rate).toFixed(2));
        const netSale = Number(Math.max(0, grossSale - fee).toFixed(2));

        grossIncomeUsd += grossSale;
        totalCommissionUsd += fee;
        netIncomeUsd += netSale;
        salesOrderCount += 1;
        if (ord.createdAt >= cutoff30) {
          monthNetIncomeUsd += netSale;
        }
        if (ord.createdAt >= cutoff7) {
          weekNetIncomeUsd += netSale;
        }

        const dayKey = ord.createdAt.slice(0, 10);
        sellerSalesByDate.set(dayKey, (sellerSalesByDate.get(dayKey) ?? 0) + netSale);
        sellerOrdersByDate.set(dayKey, (sellerOrdersByDate.get(dayKey) ?? 0) + 1);

        shopItems.forEach((item) => {
          const itemGross = item.pricePaid * item.quantity;
          const itemNet = Number((itemGross * (1 - rate)).toFixed(2));
          const prev = productRevenueMap.get(item.productId) ?? { revenueUsd: 0, units: 0 };
          productRevenueMap.set(item.productId, {
            revenueUsd: Number((prev.revenueUsd + itemNet).toFixed(2)),
            units: prev.units + item.quantity,
          });
        });

        const firstTitle = shopItems[0]?.title ?? 'Digital order';
        const extra = shopItems.length > 1 ? ` +${shopItems.length - 1}` : '';
        entries.push({
          id: `inc-${ord.id}`,
          orderNumber: ord.orderNumber,
          kind: 'income',
          title: `${firstTitle}${extra}`,
          subtitle: `${ord.buyerEmail || 'Collector'} · ${ord.paymentProvider} · 1% fee deducted`,
          amountUsd: netSale,
          feeUsd: fee,
          date: ord.createdAt,
          statusLabel:
            ord.fulfillmentStatus === 'delivered'
              ? 'Delivered'
              : ord.fulfillmentStatus === 'proof_submitted'
              ? 'Proof sent'
              : ord.fulfillmentStatus === 'pending_brief'
              ? 'Awaiting brief'
              : 'Net 99% settled',
        });
      }

      if (isBuyer && !isSeller) {
        totalSpentUsd += ord.total;
        purchaseOrderCount += 1;
        const firstTitle = ord.items[0]?.title ?? 'Digital purchase';
        const extra = ord.items.length > 1 ? ` +${ord.items.length - 1}` : '';
        entries.push({
          id: `pur-${ord.id}`,
          orderNumber: ord.orderNumber,
          kind: 'purchase',
          title: `${firstTitle}${extra}`,
          subtitle: `${ord.items[0]?.shopName ?? 'Studio'} · ${ord.paymentProvider}`,
          amountUsd: ord.total,
          feeUsd: 0,
          date: ord.createdAt,
          statusLabel: 'Instant access',
        });
      }
    });

    entries.sort((a, b) => b.date.localeCompare(a.date));

    return {
      entries,
      grossIncomeUsd,
      totalCommissionUsd,
      netIncomeUsd,
      monthNetIncomeUsd,
      weekNetIncomeUsd,
      totalSpentUsd,
      salesOrderCount,
      purchaseOrderCount,
      sellerSalesByDate,
      sellerOrdersByDate,
      productRevenueMap,
    };
  }, [orders, userUid, userShop]);

  // Real studio analytics computed purely from live Firestore products & orders
  const analytics = useMemo(() => {
    const totalViews = shopProducts.reduce((sum, p) => sum + (p.viewsCount ?? 0), 0);
    const totalBagAdds = shopProducts.reduce((sum, p) => sum + (p.bagAddsCount ?? 0), 0);
    const totalFavorites = shopProducts.reduce((sum, p) => sum + (p.favoritesCount ?? 0), 0);
    const totalSalesUnits = shopProducts.reduce((sum, p) => sum + (p.salesCount ?? 0), 0);
    const effectiveOrders = Math.max(ledger.salesOrderCount, totalSalesUnits);
    const conversionPct =
      totalViews > 0 ? Math.min(100, Number(((effectiveOrders / totalViews) * 100).toFixed(1))) : 0;
    const bagConversionPct =
      totalBagAdds > 0
        ? Math.min(100, Number(((effectiveOrders / totalBagAdds) * 100).toFixed(1)))
        : 0;
    const avgOrderUsd =
      ledger.salesOrderCount > 0
        ? Number((ledger.netIncomeUsd / ledger.salesOrderCount).toFixed(2))
        : 0;

    // Build real time-series buckets for 7D / 30D / All
    const now = new Date();
    const daysCount = analyticsRange === '7d' ? 7 : analyticsRange === '30d' ? 30 : 12;
    const series: { label: string; valueUsd: number; ordersCount: number }[] = [];

    if (analyticsRange === 'all') {
      // Last 6–12 calendar months bucketed cleanly
      for (let i = 5; i >= 0; i--) {
        const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const prefix = dt.toISOString().slice(0, 7);
        const monthLabel = dt.toLocaleDateString(undefined, { month: 'short' });
        let valueUsd = 0;
        let ordersCount = 0;
        ledger.sellerSalesByDate.forEach((v, k) => {
          if (k.startsWith(prefix)) valueUsd += v;
        });
        ledger.sellerOrdersByDate.forEach((c, k) => {
          if (k.startsWith(prefix)) ordersCount += c;
        });
        series.push({
          label: monthLabel,
          valueUsd: Number(valueUsd.toFixed(2)),
          ordersCount,
        });
      }
    } else if (analyticsRange === '30d') {
      // Group 30 days into 6 clean 5-day intervals
      for (let bucket = 5; bucket >= 0; bucket--) {
        let valueUsd = 0;
        let ordersCount = 0;
        const startOffset = bucket * 5 + 4;
        const endOffset = bucket * 5;
        for (let d = startOffset; d >= endOffset; d--) {
          const dt = new Date(now.getTime() - d * 24 * 60 * 60 * 1000);
          const key = dt.toISOString().slice(0, 10);
          valueUsd += ledger.sellerSalesByDate.get(key) ?? 0;
          ordersCount += ledger.sellerOrdersByDate.get(key) ?? 0;
        }
        const labelDate = new Date(now.getTime() - endOffset * 24 * 60 * 60 * 1000);
        series.push({
          label: labelDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
          valueUsd: Number(valueUsd.toFixed(2)),
          ordersCount,
        });
      }
    } else {
      for (let d = daysCount - 1; d >= 0; d--) {
        const dt = new Date(now.getTime() - d * 24 * 60 * 60 * 1000);
        const key = dt.toISOString().slice(0, 10);
        const label = dt.toLocaleDateString(undefined, { weekday: 'short' });
        series.push({
          label,
          valueUsd: Number((ledger.sellerSalesByDate.get(key) ?? 0).toFixed(2)),
          ordersCount: ledger.sellerOrdersByDate.get(key) ?? 0,
        });
      }
    }

    const maxSeriesUsd = Math.max(1, ...series.map((s) => s.valueUsd));
    const rangeRevenueUsd = series.reduce((sum, s) => sum + s.valueUsd, 0);
    const rangeOrdersCount = series.reduce((sum, s) => sum + s.ordersCount, 0);

    // Top products ranked by real net revenue + views
    const topListings = [...shopProducts]
      .map((p) => {
        const revData = ledger.productRevenueMap.get(p.id);
        const revenueUsd =
          revData?.revenueUsd ?? Number(((p.salesCount ?? 0) * p.price * 0.99).toFixed(2));
        const units = Math.max(revData?.units ?? 0, p.salesCount ?? 0);
        return {
          product: p,
          revenueUsd,
          units,
          views: p.viewsCount ?? 0,
          bagAdds: p.bagAddsCount ?? 0,
        };
      })
      .sort(
        (a, b) =>
          b.revenueUsd - a.revenueUsd ||
          b.units - a.units ||
          b.views - a.views ||
          b.bagAdds - a.bagAdds
      );

    // Catalog mix by deliverable format
    const formatCounts = {
      files: shopProducts.filter((p) => (p.deliverableType ?? 'file_download') === 'file_download')
        .length,
      links: shopProducts.filter((p) => p.deliverableType === 'external_link').length,
      services: shopProducts.filter((p) => p.deliverableType === 'digital_service').length,
    };

    return {
      totalViews,
      totalBagAdds,
      totalFavorites,
      effectiveOrders,
      conversionPct,
      bagConversionPct,
      avgOrderUsd,
      series,
      maxSeriesUsd,
      rangeRevenueUsd,
      rangeOrdersCount,
      topListings,
      formatCounts,
    };
  }, [shopProducts, ledger, analyticsRange]);

  const filteredEntries = useMemo(() => {
    if (txFilter === 'income') return ledger.entries.filter((e) => e.kind === 'income');
    if (txFilter === 'purchases') return ledger.entries.filter((e) => e.kind === 'purchase');
    return ledger.entries;
  }, [ledger.entries, txFilter]);

  const masked = (amountUsd: number, prefix = '') =>
    hideAmounts ? '••••••' : `${prefix}${formatCurrency(amountUsd, currency)}`;

  const handleHeaderBack = () => {
    if (activeTab !== 'overview') {
      setActiveTab('overview');
      return;
    }
    onBack();
  };

  const handleLinkYocoAndBankSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userShop || !userUid) return;
    setAccError(null);

    const link = yocoCheckoutUrl.trim();
    const resolvedBankName =
      bankChoice === 'Other Local Bank' ? customBankName.trim() : bankChoice;
    const holder = bankAccountHolder.trim();
    const digitsOnly = bankAccountNumber.replace(/\D/g, '');
    const last4 =
      digitsOnly.length >= 4
        ? digitsOnly.slice(-4)
        : payoutSettings?.bankAccountLast4 || '';
    const branch = bankBranchCode.trim();

    if (link && !isValidHttpsLink(link)) {
      setAccError('Yoco payment link must be a valid https:// URL.');
      return;
    }

    if (!resolvedBankName || !holder || !last4) {
      setAccError(
        'Please select your local bank, enter the account holder name, and enter at least the last 4 digits of your bank account.'
      );
      return;
    }

    const accountHandle = link || `Yoco · ${resolvedBankName} ••••${last4}`;

    const newAccount: SellerPaymentAccount = {
      id: `acc-yoco-${Date.now()}`,
      provider: 'yoco',
      label: `Yoco + ${resolvedBankName}`,
      region: accRegion,
      currency: accCurrency,
      accountHandle: accountHandle.slice(0, 160),
      secondaryCode: `${resolvedBankName} ••••${last4}`.slice(0, 80),
      ...(link ? { checkoutUrl: link.slice(0, 200) } : {}),
      bankCountry: bankCountry.trim().slice(0, 60),
      bankName: resolvedBankName.slice(0, 80),
      bankAccountLast4: last4,
      ...(branch ? { bankBranchCode: branch.slice(0, 24) } : {}),
      accountType: bankAccountType,
      enabled: true,
    };

    setSavingAcc(true);
    try {
      const nextAccounts = [...connectedAccounts, newAccount].slice(0, 8);
      await onUpdateConnectedAccounts(nextAccounts);

      if (onSavePayoutSettings) {
        await onSavePayoutSettings({
          ownerUid: userUid,
          payoutMethod: 'Yoco + Local Bank',
          settlementCurrency: accCurrency,
          accountLabel: `${resolvedBankName} ••••${last4}`,
          ...(link ? { yocoCheckoutUrl: link } : {}),
          bankCountry: bankCountry.trim(),
          bankName: resolvedBankName,
          bankAccountHolder: holder,
          bankAccountLast4: last4,
          ...(branch ? { bankBranchCode: branch } : {}),
          bankAccountType,
        });
      }

      setBankAccountNumber('');
      setShowAddMethod(false);
      setAccSavedNotice(true);
      setTimeout(() => setAccSavedNotice(false), 3500);
    } finally {
      setSavingAcc(false);
    }
  };

  const handleToggleAccount = async (accountId: string) => {
    const next = connectedAccounts.map((acc) =>
      acc.id === accountId ? { ...acc, enabled: !acc.enabled } : acc
    );
    await onUpdateConnectedAccounts(next);
  };

  const handleRemoveAccount = async (accountId: string) => {
    const next = connectedAccounts.filter((acc) => acc.id !== accountId);
    await onUpdateConnectedAccounts(next);
  };

  const pageTitle =
    activeTab === 'analytics'
      ? 'Seller Analytics'
      : activeTab === 'payouts'
      ? 'Bank Payouts'
      : activeTab === 'transactions'
      ? 'Transaction Ledger'
      : 'Wallet & Analytics';

  return (
    <div className="min-h-screen bg-[#F2F2F5] text-[#161823] pb-24 md:pb-12">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 h-14 bg-white border-b border-[#E7E7EC]">
        <div className="max-w-4xl mx-auto h-full px-3 sm:px-5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleHeaderBack}
            aria-label="Back"
            className="w-10 h-10 -ml-1.5 rounded-full flex items-center justify-center text-[#161823] hover:bg-[#F4F4F6] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <h1 className="text-[16px] font-bold tracking-tight text-[#161823] truncate">
            {pageTitle}
          </h1>

          <div className="flex items-center gap-1 -mr-1">
            {isAuthenticated && (
              <button
                type="button"
                onClick={() => setHideAmounts((v) => !v)}
                aria-label={hideAmounts ? 'Show amounts' : 'Hide amounts'}
                className="w-10 h-10 rounded-full flex items-center justify-center text-[#161823] hover:bg-[#F4F4F6] transition-colors cursor-pointer"
              >
                {hideAmounts ? <EyeOff className="w-4.5 h-4.5" /> : <Eye className="w-4.5 h-4.5" />}
              </button>
            )}
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              aria-label="Wallet and payout guide"
              className="w-10 h-10 rounded-full flex items-center justify-center text-[#161823] hover:bg-[#F4F4F6] transition-colors cursor-pointer"
            >
              <HelpCircle className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Sub-navigation Tabs */}
      {isAuthenticated && (
        <div className="bg-white border-b border-[#E7E7EC]">
          <div className="max-w-4xl mx-auto px-3.5 sm:px-5 flex items-center gap-2 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'overview', label: 'Overview', icon: Wallet },
                { id: 'analytics', label: 'Analytics', icon: BarChart3 },
                { id: 'payouts', label: 'Bank Payouts', icon: Building2 },
                { id: 'transactions', label: 'Ledger', icon: ReceiptText },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative inline-flex items-center gap-1.5 px-3 py-3 text-xs sm:text-[13px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    isActive
                      ? 'text-[#161823]'
                      : 'text-[#75767E] hover:text-[#161823]'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-[#FE2C55]' : ''}`} />
                  <span>{tab.label}</span>
                  {isActive && (
                    <span className="absolute bottom-0 left-3 right-3 h-[2.5px] bg-[#161823] rounded-full" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Content Container */}
      <div className="max-w-4xl mx-auto px-3.5 sm:px-5 pt-4 space-y-4">
        {!isAuthenticated ? (
          <div className="bg-white rounded-2xl border border-[#E7E7EC] p-8 text-center space-y-4 mt-4">
            <div className="w-14 h-14 rounded-full bg-[#161823] text-white flex items-center justify-center mx-auto">
              <Wallet className="w-6 h-6" />
            </div>
            <div className="space-y-1.5 max-w-sm mx-auto">
              <h2 className="text-lg font-bold text-[#161823]">
                Sign in to view Wallet &amp; Analytics
              </h2>
              <p className="text-xs text-[#595959] leading-relaxed">
                Track creator earnings (99% net after 1% fee), inspect shop views and conversion analytics, and link your local bank account for payouts.
              </p>
            </div>
            <button
              type="button"
              onClick={onSignIn}
              className="px-7 py-3 rounded-full bg-[#F1641E] hover:bg-[#D9531E] text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              Sign in to Afro Digitals
            </button>
          </div>
        ) : (
          <>
            {/* TAB 1: CREATOR WALLET OVERVIEW */}
            {activeTab === 'overview' && (
              <div className="space-y-4">
                <section className="rounded-2xl bg-[#161823] text-white p-5 sm:p-6 shadow-sm space-y-5 relative overflow-hidden">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-16 -right-16 w-48 h-48 rounded-full bg-[#00C8B3]/18 blur-2xl"
                  />

                  <div className="flex items-center justify-between gap-3 relative">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-10 h-10 rounded-full overflow-hidden bg-white/15 flex items-center justify-center shrink-0 border border-white/15">
                        {avatarUrl ? (
                          <img
                            src={avatarUrl}
                            alt={displayName}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-sm font-bold">
                            {displayName.charAt(0).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs text-white/65 truncate">@{handle}</p>
                        <p className="text-sm font-semibold text-white truncate">
                          {userShop ? userShop.name : 'Creator & Collector Wallet'}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setActiveTab('analytics')}
                      className="min-h-[38px] px-3.5 rounded-full bg-white/10 hover:bg-white/18 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <TrendingUp className="w-3.5 h-3.5 text-[#00C8B3]" />
                      <span>7D Net: {masked(ledger.weekNetIncomeUsd)}</span>
                    </button>
                  </div>

                  <div className="space-y-1 relative">
                    <p className="text-xs text-white/65">Net studio balance (99% creator share)</p>
                    <p className="text-3xl sm:text-4xl font-bold tracking-tight tabular-nums">
                      {masked(ledger.netIncomeUsd)}
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-3 pt-3 border-t border-white/10 relative tabular-nums">
                    <div>
                      <p className="text-[11px] text-white/60">Gross sales</p>
                      <p className="text-sm font-semibold text-white mt-0.5">
                        {masked(ledger.grossIncomeUsd)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-white/60">1% Marketplace fee</p>
                      <p className="text-sm font-semibold text-[#00C8B3] mt-0.5">
                        {masked(ledger.totalCommissionUsd)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-white/60">30-day net</p>
                      <p className="text-sm font-semibold text-white mt-0.5">
                        {masked(ledger.monthNetIncomeUsd)}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 pt-1 relative">
                    <button
                      type="button"
                      onClick={() => setActiveTab('analytics')}
                      className="min-h-[44px] rounded-xl bg-[#00C8B3] hover:bg-[#00B29F] text-[#0F172A] text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <BarChart3 className="w-4 h-4" />
                      <span>Seller Analytics</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('payouts')}
                      className="min-h-[44px] rounded-xl bg-white/12 hover:bg-white/18 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Building2 className="w-4 h-4" />
                      <span>Bank Payouts</span>
                    </button>
                  </div>
                </section>

                {/* Studio Pulse Analytics Strip */}
                <section className="space-y-1.5">
                  <div className="px-1 flex items-center justify-between">
                    <h2 className="text-xs font-semibold text-[#75767E]">
                      Studio performance pulse
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('analytics')}
                      className="text-xs font-semibold text-[#161823] hover:text-[#FE2C55] inline-flex items-center gap-0.5 cursor-pointer"
                    >
                      <span>Full analytics</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="bg-white rounded-2xl border border-[#EBEBEB] p-3.5 space-y-1">
                      <p className="text-[11px] text-[#75767E]">Product Views</p>
                      <p className="text-lg font-bold text-[#161823] tabular-nums">
                        {analytics.totalViews.toLocaleString()}
                      </p>
                    </div>
                    <div className="bg-white rounded-2xl border border-[#EBEBEB] p-3.5 space-y-1">
                      <p className="text-[11px] text-[#75767E]">Bag Adds</p>
                      <p className="text-lg font-bold text-[#161823] tabular-nums">
                        {analytics.totalBagAdds.toLocaleString()}
                      </p>
                    </div>
                    <div className="bg-white rounded-2xl border border-[#EBEBEB] p-3.5 space-y-1">
                      <p className="text-[11px] text-[#75767E]">Completed Orders</p>
                      <p className="text-lg font-bold text-[#161823] tabular-nums">
                        {analytics.effectiveOrders.toLocaleString()}
                      </p>
                    </div>
                    <div className="bg-white rounded-2xl border border-[#EBEBEB] p-3.5 space-y-1">
                      <p className="text-[11px] text-[#75767E]">Conversion Rate</p>
                      <p className="text-lg font-bold text-[#17804A] tabular-nums">
                        {analytics.conversionPct}%
                      </p>
                    </div>
                  </div>
                </section>

                {/* Monetization & Wallet Navigation List */}
                <section className="space-y-1.5">
                  <h2 className="px-1 text-xs font-semibold text-[#75767E]">
                    Studio payout &amp; management
                  </h2>
                  <div className="bg-white rounded-2xl border border-[#EBEBEB] divide-y divide-[#F2F2F2] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setActiveTab('payouts')}
                      className="w-full min-h-[60px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#FAFAFA] text-left transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-full bg-[#EAF7FB] text-[#0082B3] flex items-center justify-center shrink-0">
                          <CreditCard className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#161823]">
                            Yoco &amp; Local Bank Payouts
                          </p>
                          <p className="text-xs text-[#75767E] truncate">
                            {!userShop
                              ? 'Open a studio to receive Yoco checkouts to your bank'
                              : activeAccountsCount > 0
                              ? `${activeAccountsCount} linked · ${payoutSettings?.bankName || 'Local Bank'} · ${userShop.payoutCurrency}`
                              : 'Checkout active · Link your local bank account'}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#8A8B93] shrink-0" />
                    </button>

                    <div className="min-h-[60px] px-4 py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-full bg-[#F4F4F6] text-[#161823] flex items-center justify-center shrink-0">
                          <Globe className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#161823]">
                            Display currency
                          </p>
                          <p className="text-xs text-[#75767E] truncate">
                            Used across your wallet and analytics
                          </p>
                        </div>
                      </div>
                      <select
                        aria-label="Wallet display currency"
                        value={currency}
                        onChange={(e) => onCurrencyChange(e.target.value as CurrencyCode)}
                        className="px-3 py-1.5 rounded-lg border border-[#E0E0E4] bg-[#FAFAFA] text-xs font-semibold text-[#161823] cursor-pointer focus:outline-none focus:border-[#161823]"
                      >
                        {CURRENCIES.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.code} · {c.region}
                          </option>
                        ))}
                      </select>
                    </div>

                    <button
                      type="button"
                      onClick={() => onNavigate({ type: 'sell' })}
                      className="w-full min-h-[60px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#FAFAFA] text-left transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-full bg-[#FFF2F4] text-[#FE2C55] flex items-center justify-center shrink-0">
                          <Store className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#161823]">
                            {userShop ? 'Creator Studio' : 'Open a Creator Shop'}
                          </p>
                          <p className="text-xs text-[#75767E] truncate tabular-nums">
                            {userShop
                              ? `${activeShopProductsCount} live listings · ${ledger.salesOrderCount} orders`
                              : 'Sell digital files, resource links & creative services'}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#8A8B93] shrink-0" />
                    </button>
                  </div>
                </section>

                {/* Recent Activity Preview */}
                <section className="space-y-1.5">
                  <div className="px-1 flex items-center justify-between">
                    <h2 className="text-xs font-semibold text-[#75767E]">
                      Recent transactions
                    </h2>
                    {ledger.entries.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('transactions')}
                        className="text-xs font-semibold text-[#161823] hover:text-[#FE2C55] inline-flex items-center gap-0.5 cursor-pointer"
                      >
                        <span>View all</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {ledger.entries.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-[#EBEBEB] p-8 text-center space-y-2">
                      <ReceiptText className="w-7 h-7 text-[#9A9BA3] mx-auto" />
                      <p className="text-sm font-semibold text-[#161823]">
                        No transactions yet
                      </p>
                      <p className="text-xs text-[#75767E] max-w-xs mx-auto">
                        Completed checkouts and 99% net studio earnings appear here in real time.
                      </p>
                    </div>
                  ) : (
                    <div className="bg-white rounded-2xl border border-[#EBEBEB] divide-y divide-[#F2F2F2] overflow-hidden">
                      {ledger.entries.slice(0, 4).map((entry) => (
                        <button
                          key={entry.id}
                          type="button"
                          onClick={() =>
                            entry.kind === 'income'
                              ? onNavigate({ type: 'sell', tab: 'orders' })
                              : onNavigate({ type: 'orders', tab: 'purchases' })
                          }
                          className="w-full min-h-[64px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#FAFAFA] text-left transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                                entry.kind === 'income'
                                  ? 'bg-[#EAF7F0] text-[#17804A]'
                                  : 'bg-[#F4F4F6] text-[#161823]'
                              }`}
                            >
                              {entry.kind === 'income' ? (
                                <ArrowDownLeft className="w-4 h-4" />
                              ) : (
                                <ArrowUpRight className="w-4 h-4" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[#161823] truncate">
                                {entry.title}
                              </p>
                              <p className="text-xs text-[#75767E] truncate">
                                {entry.orderNumber} · {entry.date} · {entry.statusLabel}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`text-sm font-bold tabular-nums shrink-0 ${
                              entry.kind === 'income' ? 'text-[#17804A]' : 'text-[#161823]'
                            }`}
                          >
                            {masked(
                              entry.amountUsd,
                              entry.kind === 'income' ? '+' : '-'
                            )}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* TAB 2: SELLER ANALYTICS DASHBOARD */}
            {activeTab === 'analytics' && (
              <div className="space-y-4">
                {!userShop ? (
                  <div className="bg-white rounded-2xl border border-[#E7E7EC] p-8 text-center space-y-3">
                    <BarChart3 className="w-9 h-9 text-[#FE2C55] mx-auto" />
                    <h2 className="text-base font-bold text-[#161823]">
                      Launch your Creator Studio to unlock Seller Analytics
                    </h2>
                    <p className="text-xs text-[#75767E] max-w-sm mx-auto leading-relaxed">
                      Once your studio is open, every product view, bag add, conversion rate, and net payout trend updates live here.
                    </p>
                    <button
                      type="button"
                      onClick={() => onNavigate({ type: 'sell' })}
                      className="px-6 py-2.5 rounded-full bg-[#161823] hover:bg-black text-white text-xs font-semibold cursor-pointer"
                    >
                      Open Creator Studio
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Header + Time Range Selector */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="text-sm font-bold text-[#161823]">
                          {userShop.name} · Analytics
                        </h2>
                        <p className="text-xs text-[#75767E]">
                          Live marketplace performance &amp; conversion funnel
                        </p>
                      </div>
                      <div className="inline-flex items-center p-1 rounded-full bg-white border border-[#E7E7EC]">
                        {(
                          [
                            ['7d', '7D'],
                            ['30d', '30D'],
                            ['all', '6M'],
                          ] as const
                        ).map(([key, label]) => (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setAnalyticsRange(key)}
                            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                              analyticsRange === key
                                ? 'bg-[#161823] text-white'
                                : 'text-[#595959] hover:text-[#161823]'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* 4-Card KPI Summary */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                      <div className="bg-white rounded-2xl border border-[#EBEBEB] p-4 space-y-1">
                        <div className="flex items-center justify-between text-xs text-[#75767E]">
                          <span>Period Net Revenue</span>
                          <TrendingUp className="w-3.5 h-3.5 text-[#17804A]" />
                        </div>
                        <p className="text-xl font-bold text-[#161823] tabular-nums">
                          {masked(analytics.rangeRevenueUsd)}
                        </p>
                        <p className="text-[11px] text-[#75767E] tabular-nums">
                          {analytics.rangeOrdersCount} order{analytics.rangeOrdersCount === 1 ? '' : 's'} · 99% net
                        </p>
                      </div>

                      <div className="bg-white rounded-2xl border border-[#EBEBEB] p-4 space-y-1">
                        <div className="flex items-center justify-between text-xs text-[#75767E]">
                          <span>Product Views</span>
                          <Eye className="w-3.5 h-3.5 text-[#0082B3]" />
                        </div>
                        <p className="text-xl font-bold text-[#161823] tabular-nums">
                          {analytics.totalViews.toLocaleString()}
                        </p>
                        <p className="text-[11px] text-[#75767E] tabular-nums">
                          {analytics.totalFavorites} saved to favorites
                        </p>
                      </div>

                      <div className="bg-white rounded-2xl border border-[#EBEBEB] p-4 space-y-1">
                        <div className="flex items-center justify-between text-xs text-[#75767E]">
                          <span>Bag-to-Order</span>
                          <ShoppingBag className="w-3.5 h-3.5 text-[#F1641E]" />
                        </div>
                        <p className="text-xl font-bold text-[#161823] tabular-nums">
                          {analytics.bagConversionPct}%
                        </p>
                        <p className="text-[11px] text-[#75767E] tabular-nums">
                          {analytics.totalBagAdds} bag adds total
                        </p>
                      </div>

                      <div className="bg-white rounded-2xl border border-[#EBEBEB] p-4 space-y-1">
                        <div className="flex items-center justify-between text-xs text-[#75767E]">
                          <span>Avg. Order Value</span>
                          <Sparkles className="w-3.5 h-3.5 text-[#FE2C55]" />
                        </div>
                        <p className="text-xl font-bold text-[#161823] tabular-nums">
                          {masked(analytics.avgOrderUsd)}
                        </p>
                        <p className="text-[11px] text-[#75767E] tabular-nums">
                          {userShop.followers} shop followers
                        </p>
                      </div>
                    </div>

                    {/* Revenue Trend Bar Chart (Live Firestore Orders) */}
                    <section className="bg-white rounded-2xl border border-[#EBEBEB] p-5 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-[#161823]">
                            Net Earnings Trend
                          </h3>
                          <p className="text-xs text-[#75767E]">
                            {analyticsRange === '7d'
                              ? 'Daily net studio earnings (last 7 days)'
                              : analyticsRange === '30d'
                              ? '5-day interval revenue (last 30 days)'
                              : 'Monthly revenue performance (last 6 months)'}
                          </p>
                        </div>
                        <span className="text-xs font-semibold text-[#17804A] tabular-nums">
                          {masked(analytics.rangeRevenueUsd)}
                        </span>
                      </div>

                      <div className="h-44 flex items-end justify-between gap-2 sm:gap-3 pt-4 border-t border-[#F2F2F2]">
                        {analytics.series.map((bar, idx) => {
                          const heightPct =
                            bar.valueUsd > 0
                              ? Math.max(10, Math.round((bar.valueUsd / analytics.maxSeriesUsd) * 100))
                              : 4;
                          return (
                            <div
                              key={`${bar.label}-${idx}`}
                              className="flex-1 h-full flex flex-col items-center justify-end gap-1.5 min-w-0"
                            >
                              <span className="text-[10px] font-semibold text-[#595959] tabular-nums truncate max-w-full">
                                {bar.valueUsd > 0 ? masked(bar.valueUsd) : '·'}
                              </span>
                              <div className="w-full max-w-[40px] h-28 flex items-end justify-center bg-[#F6F6F9] rounded-lg overflow-hidden p-0.5">
                                <div
                                  className={`w-full rounded-md transition-all duration-300 ${
                                    bar.valueUsd > 0
                                      ? 'bg-gradient-to-t from-[#161823] to-[#FE2C55]'
                                      : 'bg-[#E3E4EA]'
                                  }`}
                                  style={{ height: `${heightPct}%` }}
                                />
                              </div>
                              <span className="text-[11px] font-medium text-[#75767E] truncate max-w-full">
                                {bar.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </section>

                    {/* Conversion Funnel + Catalog Format Mix */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <section className="bg-white rounded-2xl border border-[#EBEBEB] p-5 space-y-4">
                        <div>
                          <h3 className="text-sm font-bold text-[#161823]">
                            Shopper Conversion Funnel
                          </h3>
                          <p className="text-xs text-[#75767E]">
                            How visitors move from product view to completed order
                          </p>
                        </div>

                        <div className="space-y-3">
                          {(
                            [
                              {
                                label: 'Listing Views',
                                value: analytics.totalViews,
                                pct: analytics.totalViews > 0 ? 100 : 0,
                                barClass: 'bg-[#161823]',
                              },
                              {
                                label: 'Saved to Bag',
                                value: analytics.totalBagAdds,
                                pct:
                                  analytics.totalViews > 0
                                    ? Math.min(100, Math.round((analytics.totalBagAdds / analytics.totalViews) * 100))
                                    : analytics.totalBagAdds > 0
                                    ? 100
                                    : 0,
                                barClass: 'bg-[#F1641E]',
                              },
                              {
                                label: 'Paid Orders',
                                value: analytics.effectiveOrders,
                                pct:
                                  analytics.totalViews > 0
                                    ? Math.min(100, Math.round((analytics.effectiveOrders / analytics.totalViews) * 100))
                                    : analytics.effectiveOrders > 0
                                    ? 100
                                    : 0,
                                barClass: 'bg-[#00C8B3]',
                              },
                            ] as const
                          ).map((step) => (
                            <div key={step.label} className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-medium text-[#161823]">{step.label}</span>
                                <span className="font-bold text-[#161823] tabular-nums">
                                  {step.value.toLocaleString()}
                                </span>
                              </div>
                              <div className="h-2 rounded-full bg-[#F2F2F5] overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${step.barClass} transition-all duration-300`}
                                  style={{ width: `${Math.max(step.value > 0 ? 6 : 0, step.pct)}%` }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </section>

                      <section className="bg-white rounded-2xl border border-[#EBEBEB] p-5 space-y-4">
                        <div>
                          <h3 className="text-sm font-bold text-[#161823]">
                            Catalog Format Breakdown
                          </h3>
                          <p className="text-xs text-[#75767E]">
                            {shopProducts.length} total listing{shopProducts.length === 1 ? '' : 's'} ({activeShopProductsCount} active)
                          </p>
                        </div>

                        <div className="space-y-2.5">
                          <div className="p-3 rounded-xl bg-[#FAFAFC] border border-[#EFEFF3] flex items-center justify-between">
                            <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#161823]">
                              <FileDown className="w-4 h-4 text-[#F1641E]" />
                              <span>Digital Files &amp; Packs</span>
                            </span>
                            <span className="text-xs font-bold tabular-nums text-[#161823]">
                              {analytics.formatCounts.files}
                            </span>
                          </div>
                          <div className="p-3 rounded-xl bg-[#FAFAFC] border border-[#EFEFF3] flex items-center justify-between">
                            <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#161823]">
                              <Link2 className="w-4 h-4 text-[#0082B3]" />
                              <span>Resource &amp; Template Links</span>
                            </span>
                            <span className="text-xs font-bold tabular-nums text-[#161823]">
                              {analytics.formatCounts.links}
                            </span>
                          </div>
                          <div className="p-3 rounded-xl bg-[#FAFAFC] border border-[#EFEFF3] flex items-center justify-between">
                            <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#161823]">
                              <Layers className="w-4 h-4 text-[#17804A]" />
                              <span>Creative Services</span>
                            </span>
                            <span className="text-xs font-bold tabular-nums text-[#161823]">
                              {analytics.formatCounts.services}
                            </span>
                          </div>
                        </div>
                      </section>
                    </div>

                    {/* Top Performing Listings */}
                    <section className="bg-white rounded-2xl border border-[#EBEBEB] overflow-hidden">
                      <div className="px-5 py-4 border-b border-[#F2F2F2] flex items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-[#161823]">
                            Top Listings Performance
                          </h3>
                          <p className="text-xs text-[#75767E]">
                            Ranked by net revenue, orders, and views
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onNavigate({ type: 'sell', tab: 'create' })}
                          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-[#161823] hover:bg-black text-white text-xs font-semibold cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>New Listing</span>
                        </button>
                      </div>

                      {analytics.topListings.length === 0 ? (
                        <div className="p-8 text-center space-y-2">
                          <p className="text-sm font-semibold text-[#161823]">
                            No published listings yet
                          </p>
                          <p className="text-xs text-[#75767E]">
                            Publish your first digital file, resource link, or creative service to track views and sales.
                          </p>
                        </div>
                      ) : (
                        <div className="divide-y divide-[#F2F2F2]">
                          {analytics.topListings.slice(0, 8).map((row, idx) => (
                            <button
                              key={row.product.id}
                              type="button"
                              onClick={() =>
                                onNavigate({ type: 'product', productId: row.product.id })
                              }
                              className="w-full px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[#FAFAFC] text-left cursor-pointer"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="w-6 text-xs font-bold text-[#75767E] tabular-nums shrink-0">
                                  #{idx + 1}
                                </span>
                                <div className="w-11 h-9 rounded-lg overflow-hidden bg-[#F4F4F6] shrink-0 border border-[#E7E7EC]">
                                  {row.product.imageUrl ? (
                                    <img
                                      src={row.product.imageUrl}
                                      alt={row.product.title}
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <div className="w-full h-full flex items-center justify-center text-[10px] font-bold text-[#75767E]">
                                      AD
                                    </div>
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs sm:text-sm font-semibold text-[#161823] truncate">
                                    {row.product.title}
                                  </p>
                                  <p className="text-[11px] text-[#75767E] tabular-nums truncate">
                                    {row.views} views · {row.bagAdds} bag adds · {row.units} sold
                                  </p>
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <p className="text-xs sm:text-sm font-bold text-[#17804A] tabular-nums">
                                  {masked(row.revenueUsd)}
                                </p>
                                <p className="text-[10px] text-[#75767E]">
                                  {row.product.status === 'active' ? 'Live' : 'Paused'}
                                </p>
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </section>
                  </>
                )}
              </div>
            )}

            {/* TAB 3: YOCO & LOCAL BANK PAYOUT SETTINGS (NO KEY EXPOSURE) */}
            {activeTab === 'payouts' && (
              <div className="space-y-4">
                <section className="rounded-2xl bg-white border border-[#CBEAF5] p-4 sm:p-5 flex items-start gap-3.5">
                  <span className="w-10 h-10 rounded-xl bg-[#EAF7FB] text-[#0082B3] flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-5 h-5" />
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-bold text-[#161823]">
                        Yoco Checkout Active for Your Studio
                      </h2>
                      <span className="px-2 py-0.5 rounded-full bg-[#EAF7F0] text-[#17804A] text-[11px] font-semibold">
                        Connected
                      </span>
                    </div>
                    <p className="text-xs text-[#595959] leading-relaxed">
                      Buyers can pay instantly by card or Instant EFT at checkout. Link your local bank account below to receive your 99% creator earnings (1% marketplace fee).
                    </p>
                  </div>
                </section>

                <section className="bg-white rounded-2xl border border-[#E7E7EC] p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-[#75767E]">Net studio payout balance (99%)</p>
                      <p className="text-2xl font-bold text-[#161823] mt-0.5 tabular-nums">
                        {masked(ledger.netIncomeUsd)}
                      </p>
                      <p className="text-xs text-[#75767E] mt-1">
                        Settles via <strong className="text-[#161823]">Yoco</strong> to your local bank ·{' '}
                        <span className="font-semibold text-[#0082B3]">1% platform commission</span>
                      </p>
                    </div>
                    <a
                      href="https://portal.yoco.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E0E0E4] bg-[#FAFAFA] hover:border-[#161823] text-xs font-semibold text-[#161823] shrink-0 whitespace-nowrap"
                    >
                      <span>Yoco Portal</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </section>

                {!userShop ? (
                  <section className="bg-white rounded-2xl border border-[#E7E7EC] p-6 text-center space-y-3">
                    <Store className="w-8 h-8 text-[#0082B3] mx-auto" />
                    <h2 className="text-base font-bold text-[#161823]">
                      Open a Creator Shop to link your local bank
                    </h2>
                    <p className="text-xs text-[#75767E] max-w-sm mx-auto leading-relaxed">
                      Launch your storefront first, then link your local bank account here to receive 99% of every sale.
                    </p>
                    <button
                      type="button"
                      onClick={() => onNavigate({ type: 'sell' })}
                      className="px-6 py-2.5 rounded-full bg-[#161823] hover:bg-black text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Open Creator Shop
                    </button>
                  </section>
                ) : (
                  <>
                    {/* Linked Local Bank Accounts */}
                    <section className="bg-white rounded-2xl border border-[#E7E7EC] overflow-hidden">
                      <div className="px-5 py-4 border-b border-[#F2F2F2] flex items-center justify-between gap-3">
                        <div>
                          <h2 className="text-sm font-bold text-[#161823]">
                            Linked Bank Payouts ({connectedAccounts.length})
                          </h2>
                          <p className="text-xs text-[#75767E]">
                            Account numbers are saved masked to their last 4 digits
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowAddMethod((v) => !v)}
                          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-[#161823] hover:bg-[#2A2D3D] text-white text-xs font-semibold cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{showAddMethod ? 'Close' : 'Link Bank Account'}</span>
                        </button>
                      </div>

                      {accSavedNotice && (
                        <div className="mx-5 mt-4 p-3 rounded-xl bg-[#EAF7F0] border border-[#BDE5CF] text-xs text-[#17804A] font-medium flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>Your local bank account is linked for Yoco payouts!</span>
                        </div>
                      )}

                      {connectedAccounts.length === 0 ? (
                        <div className="p-6 text-center space-y-2">
                          <p className="text-sm font-semibold text-[#161823]">
                            No local bank account linked yet
                          </p>
                          <p className="text-xs text-[#75767E] max-w-sm mx-auto">
                            Checkout is ready for buyers — add your local bank details below so we know where to settle your 99% creator payouts.
                          </p>
                        </div>
                      ) : (
                        <div className="divide-y divide-[#F2F2F2]">
                          {connectedAccounts.map((acc) => (
                            <div
                              key={acc.id}
                              className="px-5 py-4 flex items-center justify-between gap-3"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="w-10 h-10 rounded-xl bg-[#EAF7FB] text-[#0082B3] flex items-center justify-center shrink-0">
                                  <Building2 className="w-4 h-4" />
                                </span>
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-[#161823] truncate">
                                    {acc.label} · {acc.currency}
                                  </p>
                                  <p className="text-xs font-mono text-[#595959] truncate">
                                    {acc.bankName && acc.bankAccountLast4
                                      ? `${acc.bankName} ••••${acc.bankAccountLast4}`
                                      : acc.accountHandle}
                                  </p>
                                  <p className="text-[11px] text-[#75767E] truncate">
                                    {acc.bankCountry || acc.region}
                                    {acc.accountType ? ` · ${acc.accountType}` : ''}
                                    {' · Payout Active'}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-2.5 shrink-0">
                                <button
                                  type="button"
                                  role="switch"
                                  aria-checked={acc.enabled}
                                  onClick={() => handleToggleAccount(acc.id)}
                                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                                    acc.enabled
                                      ? 'bg-[#EAF7F0] text-[#17804A]'
                                      : 'bg-[#F4F4F6] text-[#75767E]'
                                  }`}
                                >
                                  {acc.enabled ? 'Active' : 'Paused'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveAccount(acc.id)}
                                  aria-label={`Remove ${acc.label}`}
                                  className="w-9 h-9 rounded-lg flex items-center justify-center text-[#75767E] hover:text-[#FE2C55] hover:bg-[#FFF2F4] cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>

                    {/* Clean Bank Account Linking Form (Zero API key fields) */}
                    {(showAddMethod || connectedAccounts.length === 0) && (
                      <form
                        onSubmit={handleLinkYocoAndBankSubmit}
                        className="bg-white rounded-2xl border border-[#E7E7EC] p-5 space-y-4"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-bold text-[#161823]">
                              Link Your Local Bank Account
                            </h3>
                            <p className="text-[11px] text-[#75767E]">
                              99% goes to your studio · 1% Afro Digitals marketplace commission
                            </p>
                          </div>
                          <span className="inline-flex items-center gap-1 text-[11px] text-[#17804A] font-medium shrink-0">
                            <Lock className="w-3 h-3" />
                            <span>Masked Storage</span>
                          </span>
                        </div>

                        <div className="space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="space-y-1">
                              <label className="text-xs font-semibold text-[#161823] block">
                                Region
                              </label>
                              <select
                                value={accRegion}
                                onChange={(e) => setAccRegion(e.target.value as AfricaRegion)}
                                className="w-full px-3 py-2.5 rounded-xl border border-[#E0E0E4] bg-[#FAFAFA] text-sm"
                              >
                                <option value="SA">South Africa (SA)</option>
                                <option value="West Africa">West Africa</option>
                                <option value="East Africa">East Africa</option>
                                <option value="Global Diaspora">Global Diaspora</option>
                              </select>
                            </div>

                            <div className="space-y-1">
                              <label className="text-xs font-semibold text-[#161823] block">
                                Settlement Currency
                              </label>
                              <select
                                value={accCurrency}
                                onChange={(e) => setAccCurrency(e.target.value as CurrencyCode)}
                                className="w-full px-3 py-2.5 rounded-xl border border-[#E0E0E4] bg-[#FAFAFA] text-sm"
                              >
                                {CURRENCIES.map((c) => (
                                  <option key={c.code} value={c.code}>
                                    {c.label}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="space-y-1">
                              <label className="text-xs font-semibold text-[#161823] block">
                                Bank Country
                              </label>
                              <input
                                type="text"
                                required
                                value={bankCountry}
                                onChange={(e) => setBankCountry(e.target.value)}
                                placeholder="e.g. South Africa"
                                className="w-full px-3 py-2.5 rounded-xl border border-[#E0E0E4] bg-[#FAFAFA] text-sm"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1">
                              <label className="text-xs font-semibold text-[#161823] block">
                                Local Bank Name
                              </label>
                              <select
                                value={bankChoice}
                                onChange={(e) => setBankChoice(e.target.value)}
                                className="w-full px-3 py-2.5 rounded-xl border border-[#E0E0E4] bg-[#FAFAFA] text-sm"
                              >
                                {LOCAL_BANK_OPTIONS.map((bank) => (
                                  <option key={bank} value={bank}>
                                    {bank}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="space-y-1">
                              <label className="text-xs font-semibold text-[#161823] block">
                                Account Type
                              </label>
                              <select
                                value={bankAccountType}
                                onChange={(e) =>
                                  setBankAccountType(
                                    e.target.value as 'Cheque / Current' | 'Savings' | 'Business'
                                  )
                                }
                                className="w-full px-3 py-2.5 rounded-xl border border-[#E0E0E4] bg-[#FAFAFA] text-sm"
                              >
                                <option value="Cheque / Current">Cheque / Current</option>
                                <option value="Savings">Savings</option>
                                <option value="Business">Business Account</option>
                              </select>
                            </div>
                          </div>

                          {bankChoice === 'Other Local Bank' && (
                            <div className="space-y-1">
                              <label className="text-xs font-semibold text-[#161823] block">
                                Enter Your Bank Name
                              </label>
                              <input
                                type="text"
                                required
                                value={customBankName}
                                onChange={(e) => setCustomBankName(e.target.value)}
                                placeholder="e.g. Bank of Africa, Ecobank, UBA..."
                                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E0E0E4] bg-[#FAFAFA] text-sm"
                              />
                            </div>
                          )}

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="space-y-1 sm:col-span-1">
                              <label className="text-xs font-semibold text-[#161823] block">
                                Account Holder Name
                              </label>
                              <input
                                type="text"
                                required
                                value={bankAccountHolder}
                                onChange={(e) => setBankAccountHolder(e.target.value)}
                                placeholder="Legal name or studio"
                                className="w-full px-3 py-2.5 rounded-xl border border-[#E0E0E4] bg-[#FAFAFA] text-sm"
                              />
                            </div>
                            <div className="space-y-1 sm:col-span-1">
                              <label className="text-xs font-semibold text-[#161823] block">
                                Account Number {payoutSettings?.bankAccountLast4 ? `(Saved ••••${payoutSettings.bankAccountLast4})` : ''}
                              </label>
                              <input
                                type="text"
                                required={!payoutSettings?.bankAccountLast4}
                                value={bankAccountNumber}
                                onChange={(e) => setBankAccountNumber(e.target.value)}
                                placeholder="Saved as last 4 digits only"
                                className="w-full px-3 py-2.5 rounded-xl border border-[#E0E0E4] bg-[#FAFAFA] text-sm font-mono"
                              />
                            </div>
                            <div className="space-y-1 sm:col-span-1">
                              <label className="text-xs font-semibold text-[#161823] block">
                                Branch / SWIFT Code
                              </label>
                              <input
                                type="text"
                                value={bankBranchCode}
                                onChange={(e) => setBankBranchCode(e.target.value)}
                                placeholder="e.g. 470010 / FIRNZAJJ"
                                className="w-full px-3 py-2.5 rounded-xl border border-[#E0E0E4] bg-[#FAFAFA] text-sm font-mono"
                              />
                            </div>
                          </div>

                          {/* Optional Yoco Hosted Link Accordion (No Key Fields) */}
                          <div className="rounded-xl border border-[#E7E7EC] bg-[#FAFAFC] overflow-hidden">
                            <button
                              type="button"
                              onClick={() => setShowCustomCheckoutLink((v) => !v)}
                              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left text-xs font-medium text-[#595959] hover:text-[#161823] cursor-pointer"
                            >
                              <span>Optional: Add your studio&apos;s Yoco payment link</span>
                              <ChevronDown
                                className={`w-4 h-4 transition-transform ${
                                  showCustomCheckoutLink ? 'rotate-180' : ''
                                }`}
                              />
                            </button>
                            {showCustomCheckoutLink && (
                              <div className="px-3.5 pb-3.5 pt-2 space-y-1.5 border-t border-[#E7E7EC]">
                                <label className="text-xs font-semibold text-[#161823] block">
                                  Studio Yoco Payment Link (optional)
                                </label>
                                <input
                                  type="url"
                                  value={yocoCheckoutUrl}
                                  onChange={(e) => setYocoCheckoutUrl(e.target.value)}
                                  placeholder="https://pay.yoco.com/your-studio"
                                  className="w-full px-3 py-2 rounded-xl border border-[#D4E6EE] bg-white text-xs font-mono focus:outline-none focus:border-[#0082B3]"
                                />
                                <p className="text-[11px] text-[#75767E]">
                                  Leave blank to settle seamlessly through Afro Digitals&apos; connected Yoco gateway.
                                </p>
                              </div>
                            )}
                          </div>
                        </div>

                        {accError && (
                          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                            {accError}
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={savingAcc}
                          className="w-full min-h-[44px] rounded-xl bg-[#0F172A] hover:bg-black disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                        >
                          {savingAcc ? 'Saving Bank Details...' : 'Save Bank Payout Setup'}
                        </button>
                      </form>
                    )}
                  </>
                )}
              </div>
            )}

            {/* TAB 4: FULL FILTERABLE TRANSACTION LEDGER */}
            {activeTab === 'transactions' && (
              <div className="space-y-4">
                <div className="bg-white rounded-2xl border border-[#EBEBEB] overflow-hidden">
                  <div className="grid grid-cols-3 border-b border-[#F2F2F2]">
                    {(
                      [
                        ['all', 'All'],
                        ['income', 'Studio Net (99%)'],
                        ['purchases', 'Purchases'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setTxFilter(key)}
                        className={`relative py-3.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                          txFilter === key
                            ? 'text-[#161823]'
                            : 'text-[#75767E] hover:text-[#161823]'
                        }`}
                      >
                        {label}
                        {txFilter === key && (
                          <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-10 h-[2.5px] bg-[#161823] rounded-full" />
                        )}
                      </button>
                    ))}
                  </div>

                  {filteredEntries.length === 0 ? (
                    <div className="p-10 text-center space-y-2">
                      <ReceiptText className="w-8 h-8 text-[#9A9BA3] mx-auto" />
                      <p className="text-sm font-semibold text-[#161823]">
                        No matching transactions
                      </p>
                      <p className="text-xs text-[#75767E]">
                        Completed checkouts and creator net payouts in this category will appear here automatically.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#F2F2F2]">
                      {filteredEntries.map((entry) => (
                        <button
                          key={entry.id}
                          type="button"
                          onClick={() =>
                            entry.kind === 'income'
                              ? onNavigate({ type: 'sell', tab: 'orders' })
                              : onNavigate({ type: 'orders', tab: 'purchases' })
                          }
                          className="w-full min-h-[68px] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[#FAFAFA] text-left transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                                entry.kind === 'income'
                                  ? 'bg-[#EAF7F0] text-[#17804A]'
                                  : 'bg-[#F4F4F6] text-[#161823]'
                              }`}
                            >
                              {entry.kind === 'income' ? (
                                <ArrowDownLeft className="w-4 h-4" />
                              ) : (
                                <ArrowUpRight className="w-4 h-4" />
                              )}
                            </span>
                            <div className="min-w-0 space-y-0.5">
                              <p className="text-sm font-semibold text-[#161823] truncate">
                                {entry.title}
                              </p>
                              <p className="text-xs text-[#75767E] truncate">
                                {entry.subtitle}
                              </p>
                              <p className="text-[11px] text-[#9A9BA3] tabular-nums">
                                {entry.orderNumber} · {entry.date} · {entry.statusLabel}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`text-sm font-bold tabular-nums shrink-0 ${
                              entry.kind === 'income' ? 'text-[#17804A]' : 'text-[#161823]'
                            }`}
                          >
                            {masked(
                              entry.amountUsd,
                              entry.kind === 'income' ? '+' : '-'
                            )}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Help Sheet */}
      {helpOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Wallet and bank payout guide"
        >
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#0082B3]" />
                <h2 className="text-base font-bold text-[#161823]">
                  99% Creator Payouts &amp; Analytics
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                aria-label="Close help"
                className="w-9 h-9 rounded-full hover:bg-[#F4F4F4] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs text-[#595959] leading-relaxed">
              <p>
                <strong className="text-[#161823]">99% Creator Share / 1% Platform Fee:</strong> On every Yoco checkout, Afro Digitals retains a flat 1% marketplace fee and credits 99% to your studio balance.
              </p>
              <p>
                <strong className="text-[#161823]">Local Bank Linking:</strong> Select your local bank (FNB, Capitec, Standard Bank, Absa, Nedbank, TymeBank, GTBank, KCB, and more) and save your settlement details. Raw account numbers are automatically masked to their last 4 digits.
              </p>
              <p>
                <strong className="text-[#161823]">Live Seller Analytics:</strong> View real product views, bag adds, conversion rates, revenue trend charts, and top listings directly inside the Analytics tab.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setHelpOpen(false)}
              className="w-full min-h-[44px] rounded-xl bg-[#161823] text-white text-sm font-semibold cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
