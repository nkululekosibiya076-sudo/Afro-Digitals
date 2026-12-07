import React, { useEffect, useState } from 'react';
import {
  Bell,
  Check,
  ChevronRight,
  Lock,
  LogIn,
  LogOut,
  MessageCircle,
  Settings,
  Share2,
  Sparkles,
  Store,
  User,
  Video,
  Wallet,
  X,
} from 'lucide-react';
import {
  AppView,
  CurrencyCode,
  NotificationItem,
  Product,
  Shop,
  UserProfileData,
} from '../types/marketplace';
import { formatCurrency } from '../utils/currency';
import { getEffectiveProductPrice, isStarSeller } from '../utils/marketplaceHelpers';
import { ArtworkPreview } from './ArtworkPreview';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface AppMenuDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (view: AppView) => void;
  userEmail?: string | null;
  userDisplayName?: string | null;
  userProfile: UserProfileData;
  userShop?: Shop;
  shops: Shop[];
  products: Product[];
  recentlyViewedIds: string[];
  notifications: NotificationItem[];
  unreadNotificationsCount: number;
  onMarkNotificationsRead: () => void;
  favoritesCount: number;
  followedCount: number;
  unreadMessagesCount: number;
  backgroundPushEnabled?: boolean;
  estimatedBalanceUsd?: number;
  currency: CurrencyCode;
  onCurrencyChange: (c: CurrencyCode) => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onShareApp: () => void;
}

interface DrawerRowProps {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  rightText?: string;
  rightAccent?: boolean;
  badgeCount?: number;
  showDivider?: boolean;
  onClick: () => void;
}

const DrawerRow: React.FC<DrawerRowProps> = ({
  icon: Icon,
  label,
  rightText,
  rightAccent = false,
  badgeCount = 0,
  showDivider = false,
  onClick,
}) => (
  <div className="relative">
    {showDivider && (
      <div className="ml-[48px] border-t border-[#F0F0F3]" aria-hidden="true" />
    )}
    <button
      type="button"
      onClick={onClick}
      className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#FAFAFC] active:bg-[#F3F3F6] text-left transition-colors cursor-pointer"
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <Icon className="w-[19px] h-[19px] text-[#161823] shrink-0" />
        <span className="text-[15px] font-normal text-[#161823] truncate">
          {label}
        </span>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        {badgeCount > 0 ? (
          <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#FE2C55] text-white text-[11px] font-bold flex items-center justify-center tabular-nums">
            {badgeCount}
          </span>
        ) : rightText ? (
          <span
            className={`text-[13px] truncate max-w-[130px] tabular-nums ${
              rightAccent ? 'font-medium text-[#009988]' : 'text-[#8A8B91]'
            }`}
          >
            {rightText}
          </span>
        ) : null}
        <ChevronRight className="w-4 h-4 text-[#B0B1B8]" />
      </div>
    </button>
  </div>
);

export const AppMenuDrawer: React.FC<AppMenuDrawerProps> = ({
  isOpen,
  onClose,
  onNavigate,
  userEmail,
  userDisplayName,
  userProfile,
  userShop,
  shops,
  products,
  recentlyViewedIds,
  notifications,
  unreadNotificationsCount,
  onMarkNotificationsRead,
  unreadMessagesCount,
  backgroundPushEnabled = false,
  estimatedBalanceUsd = 0,
  currency,
  onSignIn,
  onSignOut,
  onShareApp,
}) => {
  const [sharedJustNow, setSharedJustNow] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const shopMap = new Map(shops.map((s) => [s.id, s]));
  const displayName =
    userProfile.displayName || userShop?.name || userDisplayName || 'Afro Digitals Member';
  const handle =
    userProfile.handle ||
    userShop?.slug ||
    (userEmail ? userEmail.split('@')[0].toLowerCase().replace(/[^a-z0-9._]/g, '') : 'creator');
  const avatarInitial = displayName.charAt(0).toUpperCase();

  const recentProducts = recentlyViewedIds
    .map((id) => products.find((p) => p.id === id && p.status === 'active'))
    .filter((p): p is Product => Boolean(p))
    .slice(0, 6);

  const userShopStar = isStarSeller(userShop);

  const handleNav = (view: AppView) => {
    onClose();
    onNavigate(view);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex"
      role="dialog"
      aria-modal="true"
      aria-label="Afro Digitals menu"
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className="relative z-10 w-[88vw] max-w-[372px] h-full bg-[#F2F2F5] shadow-2xl flex flex-col overflow-hidden text-[#161823]">
        {/* Top Bar */}
        <div className="px-4 h-14 border-b border-[#E7E7EC] flex items-center justify-between gap-3 shrink-0 bg-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo size="sm" />
            <span className="font-display text-lg font-semibold text-[#F1641E] truncate">
              Afro Digitals
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="min-w-[44px] min-h-[44px] -mr-2 rounded-full hover:bg-black/5 text-[#161823] transition-colors flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Grouped List */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
          {/* 1. Account Card */}
          {userEmail ? (
            <button
              type="button"
              onClick={() => handleNav({ type: 'profile' })}
              className="w-full bg-white rounded-[12px] p-3.5 flex items-center justify-between gap-3 hover:bg-[#FAFAFC] active:bg-[#F3F3F6] transition-colors text-left cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-full overflow-hidden bg-[#161823] text-white flex items-center justify-center shrink-0">
                  {userProfile.avatarUrl ? (
                    <img
                      src={userProfile.avatarUrl}
                      alt={displayName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="font-display text-lg font-bold">{avatarInitial}</span>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <p className="text-[15px] font-semibold text-[#161823] truncate">
                      {userProfile.setupComplete ? displayName : 'Complete Profile'}
                    </p>
                    {userShopStar && (
                      <Sparkles className="w-3.5 h-3.5 text-[#F1641E] shrink-0" />
                    )}
                  </div>
                  <p className="text-[12px] text-[#75767B] truncate">
                    {userProfile.setupComplete ? `@${handle}` : 'Add handle & cover media'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <span className="text-[13px] text-[#8A8B91]">Profile</span>
                <ChevronRight className="w-4 h-4 text-[#B0B1B8]" />
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose();
                onSignIn();
              }}
              className="w-full text-left p-4 rounded-[12px] bg-[#161823] text-white hover:bg-black transition-colors cursor-pointer flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-full bg-white/10 text-[#F1641E] flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold text-white">Sign in to Afro Digitals</p>
                  <p className="text-[12px] text-white/70 truncate">
                    Messages, wallet, studio &amp; showcase
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-white/60 shrink-0" />
            </button>
          )}

          {/* 2. Activity & Wallet */}
          <section className="space-y-1.5">
            <h2 className="px-3 text-[13px] font-medium text-[#75767B]">
              Activity &amp; Wallet
            </h2>
            <div className="bg-white rounded-[12px] overflow-hidden">
              <DrawerRow
                icon={MessageCircle}
                label="Messages"
                badgeCount={unreadMessagesCount}
                rightText={unreadMessagesCount === 0 ? 'Inbox' : undefined}
                onClick={() => handleNav({ type: 'messages' })}
              />
              <DrawerRow
                icon={Bell}
                label="Notifications"
                badgeCount={unreadNotificationsCount}
                rightText={
                  unreadNotificationsCount === 0
                    ? backgroundPushEnabled
                      ? 'Alerts active'
                      : notifications.length > 0
                      ? `${notifications.length} updates`
                      : undefined
                    : undefined
                }
                rightAccent={backgroundPushEnabled && unreadNotificationsCount === 0}
                showDivider
                onClick={() => {
                  onMarkNotificationsRead();
                  handleNav({ type: 'notifications' });
                }}
              />
              <DrawerRow
                icon={Wallet}
                label="Wallet & Analytics"
                rightText={
                  userEmail && estimatedBalanceUsd > 0
                    ? formatCurrency(estimatedBalanceUsd, currency)
                    : 'Earnings & stats'
                }
                rightAccent={Boolean(userEmail && estimatedBalanceUsd > 0)}
                showDivider
                onClick={() => handleNav({ type: 'wallet', tab: 'overview' })}
              />
            </div>
          </section>

          {/* 3. Explore Marketplace */}
          <section className="space-y-1.5">
            <h2 className="px-3 text-[13px] font-medium text-[#75767B]">
              Discover
            </h2>
            <div className="bg-white rounded-[12px] overflow-hidden">
              <DrawerRow
                icon={Store}
                label="Creator Studios"
                rightText={shops.length > 0 ? `${shops.length}` : 'Directory'}
                onClick={() => handleNav({ type: 'shops' })}
              />
              <DrawerRow
                icon={Video}
                label="Afro Reels"
                rightText="Studio clips"
                showDivider
                onClick={() => handleNav({ type: 'reels' })}
              />
            </div>
          </section>

          {/* 4. Recently Viewed (shown only when real items have been viewed) */}
          {recentProducts.length > 0 && (
            <section className="space-y-1.5">
              <h2 className="px-3 text-[13px] font-medium text-[#75767B]">
                Recently Viewed
              </h2>
              <div className="bg-white rounded-[12px] p-3">
                <div className="flex items-start gap-2.5 overflow-x-auto no-scrollbar">
                  {recentProducts.map((item) => {
                    const shop = shopMap.get(item.shopId);
                    const priced = getEffectiveProductPrice(item, shop, { currency });
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNav({ type: 'product', productId: item.id })}
                        className="w-24 shrink-0 text-left group cursor-pointer"
                      >
                        <div className="aspect-[4/3] rounded-lg overflow-hidden bg-[#F7F5F2] border border-[#EAEAEA] group-hover:border-[#161823] transition-colors">
                          <ArtworkPreview
                            imageUrl={item.imageUrl}
                            artworkTheme={item.artworkTheme}
                            title={item.title}
                          />
                        </div>
                        <p className="text-[11px] font-medium text-[#161823] truncate mt-1.5">
                          {item.title}
                        </p>
                        <p className="text-[11px] font-semibold text-[#75767B] tabular-nums">
                          {formatCurrency(priced.unitPrice, currency)}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {/* 5. Settings & Privacy */}
          <section className="space-y-1.5">
            <h2 className="px-3 text-[13px] font-medium text-[#75767B]">
              Preferences &amp; Support
            </h2>
            <div className="bg-white rounded-[12px] overflow-hidden">
              <DrawerRow
                icon={Settings}
                label="Settings and privacy"
                rightText={currency}
                onClick={() => handleNav({ type: 'settings' })}
              />
              <DrawerRow
                icon={sharedJustNow ? Check : Share2}
                label={sharedJustNow ? 'Link copied' : 'Share Afro Digitals'}
                rightAccent={sharedJustNow}
                showDivider
                onClick={() => {
                  onShareApp();
                  setSharedJustNow(true);
                  setTimeout(() => setSharedJustNow(false), 2000);
                }}
              />
              <PWAInstallButton variant="settings-row" onAfterAction={onClose} />
            </div>
          </section>
        </div>

        {/* Bottom Account Action Footer */}
        <div className="px-4 py-3 border-t border-[#E7E7EC] bg-white shrink-0">
          {userEmail ? (
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <User className="w-4 h-4 text-[#75767B] shrink-0" />
                <p className="text-xs text-[#75767B] truncate">{userEmail}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSignOut();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-full border border-[#D6D7DC] bg-white hover:border-[#161823] text-xs font-semibold text-[#161823] shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign out</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose();
                onSignIn();
              }}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-full bg-[#161823] hover:bg-black text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign in to Afro Digitals</span>
            </button>
          )}
        </div>
      </aside>
    </div>
  );
};
