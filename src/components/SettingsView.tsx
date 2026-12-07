import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Globe,
  HardDriveDownload,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  MailCheck,
  MessageCircle,
  PackageCheck,
  Percent,
  PlayCircle,
  RefreshCw,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Store,
  Tag,
  Trash2,
  User,
  Video,
  Wallet,
} from 'lucide-react';
import {
  AppView,
  CurrencyCode,
  Shop,
  ShopPayoutSettings,
  UserProfileData,
} from '../types/marketplace';
import { CURRENCIES, formatCurrency } from '../utils/currency';
import {
  listOfflineVaultEntries,
  OfflineVaultEntry,
  removeOfflineVaultEntry,
} from '../utils/offlineVault';
import { PushCategoryPrefs, PushEnvironmentState } from '../utils/webPush';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  isSignedIn: boolean;
  userEmail?: string | null;
  userDisplayName?: string | null;
  userUid?: string | null;
  emailVerified?: boolean;
  authProviders?: string[];
  userProfile: UserProfileData;
  userShop?: Shop;
  payoutSettings?: ShopPayoutSettings | null;
  estimatedBalanceUsd?: number;
  currency: CurrencyCode;
  onCurrencyChange: (c: CurrencyCode) => void;
  pushState: PushEnvironmentState;
  pushBusy?: boolean;
  pushFeedback?: string | null;
  onTogglePush: () => void;
  onToggleNtfyRelay: () => void;
  onRegenerateNtfyTopic: () => void;
  onUpdatePushPrefs: (prefs: PushCategoryPrefs) => void;
  onSendTestPush: () => void;
  onRefreshAuth?: () => Promise<void> | void;
  onResendVerification?: () => Promise<void> | void;
  onSendPasswordReset?: () => Promise<void> | void;
  onExportAccountBackup?: () => void;
  onOpenOnboarding?: () => void;
  onBack: () => void;
  onNavigate: (view: AppView) => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onShareApp: () => void;
}

type SettingsSubView =
  | 'root'
  | 'account'
  | 'privacy'
  | 'security'
  | 'notifications'
  | 'currency'
  | 'playback'
  | 'cache'
  | 'commissions';

interface LocalPlatformPrefs {
  privateMoodboardsByDefault: boolean;
  hidePurchaseHistoryFromReviews: boolean;
  dataSaverMode: boolean;
  autoplayReels: boolean;
}

const LOCAL_PREFS_KEY = 'afro_digitals_platform_prefs_v1';

function loadLocalPrefs(): LocalPlatformPrefs {
  try {
    const raw = window.localStorage.getItem(LOCAL_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalPlatformPrefs>;
      return {
        privateMoodboardsByDefault: Boolean(parsed.privateMoodboardsByDefault),
        hidePurchaseHistoryFromReviews: Boolean(parsed.hidePurchaseHistoryFromReviews),
        dataSaverMode: Boolean(parsed.dataSaverMode),
        autoplayReels: parsed.autoplayReels !== false,
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    privateMoodboardsByDefault: false,
    hidePurchaseHistoryFromReviews: false,
    dataSaverMode: false,
    autoplayReels: true,
  };
}

const SwitchControl: React.FC<{
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: () => void;
}> = ({ checked, disabled = false, label, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={onChange}
    className={`relative inline-flex h-[28px] w-[48px] shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
      checked ? 'bg-[#00C8B3]' : 'bg-[#D6D7DC]'
    }`}
  >
    <span
      className={`inline-block h-[22px] w-[22px] transform rounded-full bg-white shadow-sm transition-transform ${
        checked ? 'translate-x-[23px]' : 'translate-x-[3px]'
      }`}
    />
  </button>
);

interface SettingsRowProps {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  rightText?: string;
  rightAccent?: boolean;
  danger?: boolean;
  showDivider?: boolean;
  onClick: () => void;
}

const SettingsRow: React.FC<SettingsRowProps> = ({
  icon: Icon,
  label,
  rightText,
  rightAccent = false,
  danger = false,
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
        <Icon
          className={`w-[19px] h-[19px] shrink-0 ${
            danger ? 'text-[#FE2C55]' : 'text-[#161823]'
          }`}
        />
        <span
          className={`text-[15px] truncate ${
            danger ? 'font-semibold text-[#FE2C55]' : 'font-normal text-[#161823]'
          }`}
        >
          {label}
        </span>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        {rightText && (
          <span
            className={`text-[13px] truncate max-w-[140px] tabular-nums ${
              rightAccent ? 'font-medium text-[#009988]' : 'text-[#8A8B91]'
            }`}
          >
            {rightText}
          </span>
        )}
        <ChevronRight className="w-4 h-4 text-[#B0B1B8]" />
      </div>
    </button>
  </div>
);

export const SettingsView: React.FC<SettingsViewProps> = ({
  isSignedIn,
  userEmail,
  userDisplayName,
  userUid,
  emailVerified = true,
  authProviders = [],
  userProfile,
  userShop,
  payoutSettings,
  estimatedBalanceUsd = 0,
  currency,
  onCurrencyChange,
  pushState,
  pushBusy = false,
  pushFeedback,
  onTogglePush,
  onToggleNtfyRelay,
  onRegenerateNtfyTopic,
  onUpdatePushPrefs,
  onSendTestPush,
  onRefreshAuth,
  onResendVerification,
  onSendPasswordReset,
  onExportAccountBackup,
  onOpenOnboarding,
  onBack,
  onNavigate,
  onSignIn,
  onSignOut,
  onShareApp,
}) => {
  const [subView, setSubView] = useState<SettingsSubView>('root');
  const [searchTerm, setSearchTerm] = useState('');
  const [copiedTopic, setCopiedTopic] = useState(false);
  const [copiedUid, setCopiedUid] = useState(false);
  const [authActionBusy, setAuthActionBusy] = useState(false);
  const [authActionNotice, setAuthActionNotice] = useState<string | null>(null);
  const [sharedJustNow, setSharedJustNow] = useState(false);
  const [localPrefs, setLocalPrefs] = useState<LocalPlatformPrefs>(() => loadLocalPrefs());
  const [vaultEntries, setVaultEntries] = useState<OfflineVaultEntry[]>(() =>
    listOfflineVaultEntries()
  );
  const [clearingVault, setClearingVault] = useState(false);
  const [vaultClearedMsg, setVaultClearedMsg] = useState<string | null>(null);

  const isWebPushLive =
    pushState.permission === 'granted' && (pushState.isSubscribed || !pushState.inIframe);
  const isNtfyLive = Boolean(pushState.ntfy?.enabled);
  const isPushLive = isWebPushLive || isNtfyLive;

  const activeCurrencyObj = CURRENCIES.find((c) => c.code === currency) ?? CURRENCIES[0];
  const handle =
    userProfile.handle ||
    userShop?.slug ||
    (userEmail ? userEmail.split('@')[0].toLowerCase().replace(/[^a-z0-9._]/g, '') : '');

  const vaultTotalBytes = useMemo(
    () => vaultEntries.reduce((sum, entry) => sum + (entry.sizeBytes || 0), 0),
    [vaultEntries]
  );
  const vaultSizeLabel =
    vaultTotalBytes >= 1024 * 1024
      ? `${(vaultTotalBytes / (1024 * 1024)).toFixed(1)} MB`
      : vaultTotalBytes > 0
      ? `${Math.max(1, Math.round(vaultTotalBytes / 1024))} KB`
      : '0 KB';

  const updateLocalPref = (key: keyof LocalPlatformPrefs) => {
    setLocalPrefs((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        window.localStorage.setItem(LOCAL_PREFS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const togglePushPref = (key: keyof PushCategoryPrefs) => {
    onUpdatePushPrefs({
      ...pushState.prefs,
      [key]: !pushState.prefs[key],
    });
  };

  const handleClearOfflineVault = async () => {
    setClearingVault(true);
    setVaultClearedMsg(null);
    try {
      for (const entry of vaultEntries) {
        await removeOfflineVaultEntry(entry.key);
      }
      setVaultEntries(listOfflineVaultEntries());
      setVaultClearedMsg('Offline Downloads Vault cleared from this device.');
    } finally {
      setClearingVault(false);
    }
  };

  const SUBVIEW_TITLES: Record<SettingsSubView, string> = {
    root: 'Settings and privacy',
    account: 'Account',
    privacy: 'Privacy',
    security: 'Security & permissions',
    notifications: 'Push notifications',
    currency: 'Currency & region',
    playback: 'Playback & Data Saver',
    cache: 'Free up space',
    commissions: '1% Commission & Payouts',
  };

  const q = searchTerm.trim().toLowerCase();
  const matchesSearch = (...keywords: string[]) => {
    if (!q) return true;
    return keywords.some((kw) => kw.toLowerCase().includes(q));
  };

  return (
    <div className="min-h-screen bg-[#F2F2F5] text-[#161823]">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 bg-[#F2F2F5]/95 backdrop-blur-md">
        <div className="max-w-[640px] mx-auto px-3 h-14 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => (subView === 'root' ? onBack() : setSubView('root'))}
            aria-label={subView === 'root' ? 'Close settings' : 'Back to settings'}
            className="min-w-[44px] min-h-[44px] rounded-full hover:bg-black/5 flex items-center justify-center text-[#161823] transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <h1 className="text-[17px] font-bold text-[#161823] tracking-tight truncate">
            {SUBVIEW_TITLES[subView]}
          </h1>
          <div className="w-[44px]" aria-hidden="true" />
        </div>
      </header>

      <div className="max-w-[640px] mx-auto px-4 pb-16 pt-1 space-y-5">
        {/* ================= ROOT SETTINGS LIST ================= */}
        {subView === 'root' && (
          <>
            {/* Settings Search Bar */}
            <div className="relative">
              <Search className="w-4 h-4 text-[#8A8B91] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search settings"
                aria-label="Search settings"
                className="w-full h-10 pl-10 pr-4 rounded-[10px] bg-[#E5E5EA] text-[14px] text-[#161823] placeholder:text-[#75767B] focus:outline-none focus:ring-2 focus:ring-[#161823]/15"
              />
            </div>

            {/* 1. Account Section */}
            {(matchesSearch('account', 'profile', 'handle') ||
              matchesSearch('privacy', 'moodboard', 'public', 'reviews') ||
              matchesSearch('security', 'permissions', 'signed', 'vault') ||
              matchesSearch('balance', 'wallet', 'earnings') ||
              matchesSearch('yoco', 'bank', 'payout') ||
              matchesSearch('share', 'link', 'shop')) && (
              <section className="space-y-1.5">
                <h2 className="px-3 text-[13px] font-medium text-[#75767B]">Account</h2>
                <div className="bg-white rounded-[12px] overflow-hidden">
                  {matchesSearch('account', 'profile', 'handle') && (
                    <SettingsRow
                      icon={User}
                      label="Account"
                      rightText={
                        isSignedIn ? (handle ? `@${handle}` : 'Creator') : 'Sign in'
                      }
                      onClick={() => (isSignedIn ? setSubView('account') : onSignIn())}
                    />
                  )}
                  {matchesSearch('privacy', 'moodboard', 'public', 'reviews') && (
                    <SettingsRow
                      icon={Lock}
                      label="Privacy"
                      rightText={
                        localPrefs.privateMoodboardsByDefault ? 'Private' : 'Standard'
                      }
                      showDivider={matchesSearch('account', 'profile', 'handle')}
                      onClick={() => setSubView('privacy')}
                    />
                  )}
                  {matchesSearch('security', 'permissions', 'signed', 'vault') && (
                    <SettingsRow
                      icon={ShieldCheck}
                      label="Security & permissions"
                      rightText={isSignedIn ? 'Protected' : undefined}
                      showDivider
                      onClick={() => setSubView('security')}
                    />
                  )}
                  {matchesSearch('balance', 'wallet', 'earnings') && (
                    <SettingsRow
                      icon={Wallet}
                      label="Wallet & Analytics"
                      rightText={
                        isSignedIn && estimatedBalanceUsd > 0
                          ? formatCurrency(estimatedBalanceUsd, currency)
                          : 'Studio insights'
                      }
                      showDivider
                      onClick={() => onNavigate({ type: 'wallet', tab: 'overview' })}
                    />
                  )}
                  {matchesSearch('yoco', 'bank', 'payout') && (
                    <SettingsRow
                      icon={CreditCard}
                      label="Yoco & local bank payouts"
                      rightText={payoutSettings?.bankName ? payoutSettings.bankName : 'Link bank'}
                      rightAccent={Boolean(payoutSettings?.bankName)}
                      showDivider
                      onClick={() => onNavigate({ type: 'wallet', tab: 'payouts' })}
                    />
                  )}
                  {isSignedIn &&
                    onOpenOnboarding &&
                    matchesSearch('personalize', 'onboarding', 'preferences', 'crafts', 'wizard') && (
                      <SettingsRow
                        icon={Sparkles}
                        label="Marketplace preferences (10-step)"
                        rightText="Customize"
                        showDivider
                        onClick={onOpenOnboarding}
                      />
                    )}
                  {matchesSearch('share', 'link', 'shop') && (
                    <SettingsRow
                      icon={Share2}
                      label="Share profile & storefront"
                      rightText={sharedJustNow ? 'Copied' : undefined}
                      rightAccent={sharedJustNow}
                      showDivider
                      onClick={() => {
                        onShareApp();
                        setSharedJustNow(true);
                        setTimeout(() => setSharedJustNow(false), 2000);
                      }}
                    />
                  )}
                </div>
              </section>
            )}

            {/* 2. Content & Display Section */}
            {(matchesSearch('notifications', 'push', 'alerts', 'relay', 'phone', 'background') ||
              matchesSearch('currency', 'language', 'region', 'zar', 'usd', 'ngn', 'kes') ||
              matchesSearch('playback', 'reels', 'data saver', 'video', 'autoplay')) && (
              <section className="space-y-1.5">
                <h2 className="px-3 text-[13px] font-medium text-[#75767B]">
                  Content &amp; Display
                </h2>
                <div className="bg-white rounded-[12px] overflow-hidden">
                  {matchesSearch(
                    'notifications',
                    'push',
                    'alerts',
                    'relay',
                    'phone',
                    'background'
                  ) && (
                    <SettingsRow
                      icon={Bell}
                      label="Notifications"
                      rightText={
                        !isSignedIn ? 'Sign in' : isPushLive ? 'Active' : 'Off'
                      }
                      rightAccent={isSignedIn && isPushLive}
                      onClick={() => setSubView('notifications')}
                    />
                  )}
                  {matchesSearch(
                    'currency',
                    'language',
                    'region',
                    'zar',
                    'usd',
                    'ngn',
                    'kes'
                  ) && (
                    <SettingsRow
                      icon={Globe}
                      label="Currency & region"
                      rightText={`${currency} (${activeCurrencyObj.symbol})`}
                      showDivider
                      onClick={() => setSubView('currency')}
                    />
                  )}
                  {matchesSearch('playback', 'reels', 'data saver', 'video', 'autoplay') && (
                    <SettingsRow
                      icon={PlayCircle}
                      label="Playback & Data Saver"
                      rightText={localPrefs.dataSaverMode ? 'Data Saver' : 'Standard'}
                      showDivider
                      onClick={() => setSubView('playback')}
                    />
                  )}
                </div>
              </section>
            )}

            {/* 3. Cache & Cellular Section */}
            {matchesSearch('cache', 'space', 'storage', 'offline', 'vault', 'downloads') && (
              <section className="space-y-1.5">
                <h2 className="px-3 text-[13px] font-medium text-[#75767B]">
                  Cache &amp; Cellular
                </h2>
                <div className="bg-white rounded-[12px] overflow-hidden">
                  <SettingsRow
                    icon={Trash2}
                    label="Free up space"
                    rightText={
                      vaultEntries.length > 0
                        ? `${vaultEntries.length} saved · ${vaultSizeLabel}`
                        : '0 KB'
                    }
                    onClick={() => {
                      setVaultEntries(listOfflineVaultEntries());
                      setVaultClearedMsg(null);
                      setSubView('cache');
                    }}
                  />
                </div>
              </section>
            )}

            {/* 4. Support & Creator Tools Section */}
            {(matchesSearch('studio', 'creator', 'sell', 'shop') ||
              matchesSearch('commission', 'fees', '1%', 'payouts', 'yoco') ||
              matchesSearch('install', 'pwa', 'app', 'phone')) && (
              <section className="space-y-1.5">
                <h2 className="px-3 text-[13px] font-medium text-[#75767B]">
                  Support &amp; Creator Tools
                </h2>
                <div className="bg-white rounded-[12px] overflow-hidden">
                  {matchesSearch('studio', 'creator', 'sell', 'shop') && (
                    <SettingsRow
                      icon={Store}
                      label="Creator Studio"
                      rightText={userShop ? userShop.name : 'Open shop'}
                      onClick={() => onNavigate({ type: 'sell' })}
                    />
                  )}
                  {matchesSearch('commission', 'fees', '1%', 'payouts', 'yoco') && (
                    <SettingsRow
                      icon={Percent}
                      label="Commission & pricing fees"
                      rightText="1% flat"
                      rightAccent
                      showDivider
                      onClick={() => setSubView('commissions')}
                    />
                  )}
                  {matchesSearch('install', 'pwa', 'app', 'phone') && (
                    <PWAInstallButton variant="settings-row" />
                  )}
                </div>
              </section>
            )}

            {/* 5. Login Section */}
            {matchesSearch('login', 'log out', 'sign out', 'sign in', 'switch', 'account') && (
              <section className="space-y-1.5">
                <h2 className="px-3 text-[13px] font-medium text-[#75767B]">Login</h2>
                <div className="bg-white rounded-[12px] overflow-hidden">
                  {isSignedIn ? (
                    <SettingsRow
                      icon={LogOut}
                      label="Log out"
                      rightText={userEmail ?? undefined}
                      danger
                      onClick={onSignOut}
                    />
                  ) : (
                    <SettingsRow
                      icon={LogIn}
                      label="Sign in to Afro Digitals"
                      onClick={onSignIn}
                    />
                  )}
                </div>
                <p className="text-center text-[11px] text-[#8A8B91] pt-3">
                  Afro Digitals · Independent Digital Marketplace
                </p>
              </section>
            )}
          </>
        )}

        {/* ================= SUB-VIEW: PUSH NOTIFICATIONS ================= */}
        {subView === 'notifications' && (
          <div className="space-y-5">
            {!isSignedIn ? (
              <div className="bg-white rounded-[12px] overflow-hidden">
                <button
                  type="button"
                  onClick={onSignIn}
                  className="w-full px-4 py-4 flex items-center justify-between gap-3 hover:bg-[#FAFAFC] text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Bell className="w-[19px] h-[19px] text-[#FE2C55] shrink-0" />
                    <div>
                      <p className="text-[15px] font-medium text-[#161823]">
                        Sign in to enable phone alerts
                      </p>
                      <p className="text-xs text-[#75767B] mt-0.5">
                        Turn on Web Push or mobile background relay even when the app is closed
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#B0B1B8] shrink-0" />
                </button>
              </div>
            ) : (
              <>
                <section className="space-y-1.5">
                  <div className="px-3 flex items-center justify-between">
                    <h2 className="text-[13px] font-medium text-[#75767B]">
                      Background phone delivery
                    </h2>
                    <span
                      className={`text-[12px] font-medium ${
                        isPushLive ? 'text-[#009988]' : 'text-[#8A8B91]'
                      }`}
                    >
                      {isPushLive ? 'Active' : 'Paused'}
                    </span>
                  </div>

                  <div className="bg-white rounded-[12px] overflow-hidden">
                    <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        {isWebPushLive ? (
                          <BellRing className="w-[19px] h-[19px] text-[#009988] mt-0.5 shrink-0" />
                        ) : pushState.permission === 'denied' ? (
                          <BellOff className="w-[19px] h-[19px] text-[#8A8B91] mt-0.5 shrink-0" />
                        ) : (
                          <Bell className="w-[19px] h-[19px] text-[#161823] mt-0.5 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <p className="text-[15px] text-[#161823]">
                            Browser lock-screen push
                          </p>
                          <p className="text-xs text-[#75767B] mt-0.5 leading-relaxed">
                            {pushState.iosNeedsInstall
                              ? 'Add Afro Digitals to iPhone Home Screen to turn on mobile Web Push.'
                              : pushState.permission === 'denied'
                              ? 'Notifications blocked in browser settings — allow Notifications for this site.'
                              : pushState.inIframe && pushState.permission !== 'granted'
                              ? 'Embedded preview restricts browser notification prompts. Open in a standalone browser tab to grant lock-screen push, or turn on Mobile Push Relay below.'
                              : !pushState.supported
                              ? 'Web Push unsupported here — use Mobile Push Relay below.'
                              : pushState.isSubscribed && pushState.permission === 'granted'
                              ? 'Connected — lock-screen and background browser alerts are active.'
                              : pushState.permission === 'granted'
                              ? 'Live browser alerts active while tab is open or minimized.'
                              : 'Receive lock-screen Web Push alerts even when browser is closed.'}
                          </p>
                          {pushState.iosNeedsInstall && (
                            <div className="mt-2.5">
                              <PWAInstallButton variant="pill" />
                            </div>
                          )}
                          {pushState.inIframe && pushState.permission !== 'granted' && !pushState.iosNeedsInstall && (
                            <div className="mt-2.5">
                              <a
                                href={typeof window !== 'undefined' ? window.location.href : '/'}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3.5 min-h-[34px] rounded-full bg-[#161823] hover:bg-black text-white text-xs font-semibold"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                <span>Open Full Browser Tab</span>
                              </a>
                            </div>
                          )}
                        </div>
                      </div>

                      {!pushState.iosNeedsInstall && (
                        <SwitchControl
                          checked={isWebPushLive}
                          disabled={
                            pushBusy ||
                            !pushState.supported ||
                            pushState.permission === 'denied'
                          }
                          label="Toggle browser lock-screen push"
                          onChange={onTogglePush}
                        />
                      )}
                    </div>

                    {pushState.ntfy && (
                      <>
                        <div
                          className="ml-[48px] border-t border-[#F0F0F3]"
                          aria-hidden="true"
                        />
                        <div className="px-4 py-3.5 space-y-3">
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                              <Smartphone
                                className={`w-[19px] h-[19px] mt-0.5 shrink-0 ${
                                  isNtfyLive ? 'text-[#009988]' : 'text-[#161823]'
                                }`}
                              />
                              <div className="min-w-0">
                                <p className="text-[15px] text-[#161823]">
                                  Mobile push relay
                                </p>
                                <p className="text-xs text-[#75767B] mt-0.5 leading-relaxed">
                                  Instant background phone alerts compatible across mobile browsers.
                                </p>
                              </div>
                            </div>
                            <SwitchControl
                              checked={isNtfyLive}
                              disabled={pushBusy}
                              label="Toggle mobile app relay"
                              onChange={onToggleNtfyRelay}
                            />
                          </div>

                          {isNtfyLive && (
                            <div className="ml-8 rounded-xl bg-[#F5F5F7] border border-[#E7E7EC] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                              <div className="min-w-0">
                                <p className="text-[11px] font-medium text-[#75767B]">
                                  Private Phone Channel
                                </p>
                                <p className="text-xs font-mono font-medium text-[#161823] truncate">
                                  {pushState.ntfy.topic}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    void navigator.clipboard?.writeText(
                                      pushState.ntfy?.topic || ''
                                    );
                                    setCopiedTopic(true);
                                    setTimeout(() => setCopiedTopic(false), 1800);
                                  }}
                                  className="inline-flex items-center gap-1 px-3 min-h-[34px] rounded-full bg-white border border-[#E0E0E6] hover:border-[#161823] text-[11px] font-semibold text-[#161823] cursor-pointer"
                                >
                                  {copiedTopic ? (
                                    <Check className="w-3 h-3 text-[#009988]" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                  <span>{copiedTopic ? 'Copied' : 'Copy'}</span>
                                </button>
                                <a
                                  href={pushState.ntfy.subscribeUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-3 min-h-[34px] rounded-full bg-[#161823] hover:bg-black text-[11px] font-semibold text-white"
                                >
                                  <span>Open</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                                <button
                                  type="button"
                                  disabled={pushBusy}
                                  onClick={onRegenerateNtfyTopic}
                                  aria-label="Rotate private channel"
                                  title="Rotate private channel"
                                  className="min-w-[34px] min-h-[34px] rounded-full bg-white border border-[#E0E0E6] hover:border-[#161823] flex items-center justify-center text-[#75767B] hover:text-[#161823] cursor-pointer"
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </section>

                <section className="space-y-1.5">
                  <h2 className="px-3 text-[13px] font-medium text-[#75767B]">Interactions</h2>
                  <div className="bg-white rounded-[12px] overflow-hidden">
                    {(
                      [
                        {
                          key: 'messages',
                          label: 'Direct messages',
                          desc: 'Replies and custom project briefs',
                          icon: MessageCircle,
                        },
                        {
                          key: 'orders',
                          label: 'Orders & proofs',
                          desc: 'Watermarked proofs & instant file updates',
                          icon: PackageCheck,
                        },
                        {
                          key: 'sales',
                          label: 'Studio sales',
                          desc: 'Completed Yoco checkouts and payouts',
                          icon: Tag,
                        },
                        {
                          key: 'drops',
                          label: 'Drops & creator reels',
                          desc: 'New listings from followed shops',
                          icon: Video,
                        },
                      ] as {
                        key: keyof PushCategoryPrefs;
                        label: string;
                        desc: string;
                        icon: React.ComponentType<{ className?: string }>;
                      }[]
                    ).map((item, idx) => {
                      const Icon = item.icon;
                      return (
                        <div key={item.key}>
                          {idx > 0 && (
                            <div
                              className="ml-[48px] border-t border-[#F0F0F3]"
                              aria-hidden="true"
                            />
                          )}
                          <div className="px-4 py-3 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3.5 min-w-0">
                              <Icon className="w-[19px] h-[19px] text-[#595959] shrink-0" />
                              <div className="min-w-0">
                                <p className="text-[15px] text-[#161823]">{item.label}</p>
                                <p className="text-xs text-[#75767B] truncate">{item.desc}</p>
                              </div>
                            </div>
                            <SwitchControl
                              checked={pushState.prefs[item.key]}
                              label={`Toggle ${item.label}`}
                              onChange={() => togglePushPref(item.key)}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                <section className="space-y-1.5">
                  <h2 className="px-3 text-[13px] font-medium text-[#75767B]">Diagnostics</h2>
                  <div className="bg-white rounded-[12px] overflow-hidden">
                    <button
                      type="button"
                      disabled={pushBusy}
                      onClick={onSendTestPush}
                      className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#FAFAFC] text-left cursor-pointer disabled:opacity-50"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <Send className="w-[19px] h-[19px] text-[#FE2C55] shrink-0" />
                        <div className="min-w-0">
                          <p className="text-[15px] text-[#161823]">Send test alert</p>
                          <p className="text-xs text-[#75767B]">
                            {isPushLive
                              ? 'Deliver a test ping to your active channels'
                              : 'Turn on Browser Push or Mobile Relay above first'}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#B0B1B8] shrink-0" />
                    </button>

                    {pushFeedback && (
                      <div className="border-t border-[#F0F0F3] px-4 py-3 bg-[#EAF7F4] text-xs font-medium text-[#0B6E5C] flex items-center gap-2">
                        <Sparkles className="w-4 h-4 shrink-0" />
                        <span>{pushFeedback}</span>
                      </div>
                    )}
                  </div>
                </section>
              </>
            )}
          </div>
        )}

        {/* ================= SUB-VIEW: ACCOUNT ================= */}
        {subView === 'account' && (
          <div className="space-y-5">
            <section className="space-y-1.5">
              <h2 className="px-3 text-[13px] font-medium text-[#75767B]">
                Account information
              </h2>
              <div className="bg-white rounded-[12px] overflow-hidden">
                <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <span className="text-[15px] text-[#161823]">Display name</span>
                  <span className="text-[13px] text-[#8A8B91] truncate">
                    {userProfile.displayName || userDisplayName || 'Creator'}
                  </span>
                </div>
                <div className="ml-4 border-t border-[#F0F0F3]" aria-hidden="true" />
                <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <span className="text-[15px] text-[#161823]">Handle</span>
                  <span className="text-[13px] text-[#8A8B91] truncate">
                    {handle ? `@${handle}` : 'Not set'}
                  </span>
                </div>
                <div className="ml-4 border-t border-[#F0F0F3]" aria-hidden="true" />
                <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <span className="text-[15px] text-[#161823]">Email</span>
                  <span className="text-[13px] text-[#8A8B91] truncate">
                    {userEmail || 'Connected'}
                  </span>
                </div>
                <div className="ml-4 border-t border-[#F0F0F3]" aria-hidden="true" />
                <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <span className="text-[15px] text-[#161823]">Verification status</span>
                  <span
                    className={`inline-flex items-center gap-1 text-[13px] font-semibold ${
                      emailVerified ? 'text-[#009988]' : 'text-[#F1641E]'
                    }`}
                  >
                    {emailVerified ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Verified</span>
                      </>
                    ) : (
                      <span>Pending verification</span>
                    )}
                  </span>
                </div>
                {userUid && (
                  <>
                    <div className="ml-4 border-t border-[#F0F0F3]" aria-hidden="true" />
                    <div className="px-4 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[15px] text-[#161823]">Account recovery ID</p>
                        <p className="text-[11px] font-mono text-[#75767B] truncate">
                          {userUid}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(userUid);
                          setCopiedUid(true);
                          setTimeout(() => setCopiedUid(false), 1800);
                        }}
                        className="inline-flex items-center gap-1 px-3 min-h-[32px] rounded-full bg-[#F5F5F7] hover:bg-[#EAEAF0] text-[11px] font-semibold text-[#161823] shrink-0 cursor-pointer"
                      >
                        {copiedUid ? (
                          <Check className="w-3 h-3 text-[#009988]" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedUid ? 'Copied' : 'Copy ID'}</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            </section>

            {!emailVerified && (
              <section className="space-y-1.5">
                <h2 className="px-3 text-[13px] font-medium text-[#75767B]">
                  Optional email confirmation
                </h2>
                <div className="bg-white rounded-[12px] overflow-hidden p-4 space-y-3">
                  <p className="text-xs text-[#595959] leading-relaxed">
                    Your account can already shop, create a studio, and publish listings. Confirming your email adds an extra layer of account recovery.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {onResendVerification && (
                      <button
                        type="button"
                        disabled={authActionBusy}
                        onClick={async () => {
                          setAuthActionBusy(true);
                          setAuthActionNotice(null);
                          try {
                            await onResendVerification();
                            setAuthActionNotice('Verification email sent — check your inbox and spam folder.');
                          } finally {
                            setAuthActionBusy(false);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F1641E] hover:bg-[#D9531E] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        <MailCheck className="w-3.5 h-3.5" />
                        <span>Send verification email</span>
                      </button>
                    )}
                    {onRefreshAuth && (
                      <button
                        type="button"
                        disabled={authActionBusy}
                        onClick={async () => {
                          setAuthActionBusy(true);
                          try {
                            await onRefreshAuth();
                          } finally {
                            setAuthActionBusy(false);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F2F2F5] hover:bg-[#E7E7EC] text-xs font-semibold text-[#161823] cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>I have verified</span>
                      </button>
                    )}
                  </div>
                  {authActionNotice && (
                    <p className="text-xs font-medium text-[#009988]">{authActionNotice}</p>
                  )}
                </div>
              </section>
            )}

            <section className="space-y-1.5">
              <h2 className="px-3 text-[13px] font-medium text-[#75767B]">Quick actions &amp; backup</h2>
              <div className="bg-white rounded-[12px] overflow-hidden">
                <SettingsRow
                  icon={User}
                  label="Edit profile & bio"
                  onClick={() => onNavigate({ type: 'profile' })}
                />
                <SettingsRow
                  icon={Store}
                  label={userShop ? `Open ${userShop.name}` : 'Open Creator Shop'}
                  showDivider
                  onClick={() => onNavigate({ type: 'sell' })}
                />
                {onOpenOnboarding && (
                  <SettingsRow
                    icon={Sparkles}
                    label="Update 10-step craft preferences"
                    showDivider
                    onClick={onOpenOnboarding}
                  />
                )}
                {onExportAccountBackup && (
                  <SettingsRow
                    icon={Download}
                    label="Download account & library backup (.json)"
                    rightText="Export"
                    showDivider
                    onClick={onExportAccountBackup}
                  />
                )}
              </div>
            </section>
          </div>
        )}

        {/* ================= SUB-VIEW: PRIVACY ================= */}
        {subView === 'privacy' && (
          <div className="space-y-5">
            <section className="space-y-1.5">
              <h2 className="px-3 text-[13px] font-medium text-[#75767B]">Discoverability</h2>
              <div className="bg-white rounded-[12px] overflow-hidden">
                <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[15px] text-[#161823]">Private moodboards by default</p>
                    <p className="text-xs text-[#75767B] mt-0.5">
                      New Favorites collections stay visible only to you until made public
                    </p>
                  </div>
                  <SwitchControl
                    checked={localPrefs.privateMoodboardsByDefault}
                    label="Private moodboards by default"
                    onChange={() => updateLocalPref('privateMoodboardsByDefault')}
                  />
                </div>
                <div className="ml-4 border-t border-[#F0F0F3]" aria-hidden="true" />
                <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[15px] text-[#161823]">
                      Anonymize purchase badge on reviews
                    </p>
                    <p className="text-xs text-[#75767B] mt-0.5">
                      Show license tier on product reviews without surfacing full handle
                    </p>
                  </div>
                  <SwitchControl
                    checked={localPrefs.hidePurchaseHistoryFromReviews}
                    label="Anonymize purchase badge on reviews"
                    onChange={() => updateLocalPref('hidePurchaseHistoryFromReviews')}
                  />
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ================= SUB-VIEW: SECURITY ================= */}
        {subView === 'security' && (
          <div className="space-y-5">
            <section className="space-y-1.5">
              <h2 className="px-3 text-[13px] font-medium text-[#75767B]">Account protection</h2>
              <div className="bg-white rounded-[12px] overflow-hidden">
                <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[15px] text-[#161823]">Persistent local session</p>
                    <p className="text-xs text-[#75767B] mt-0.5">
                      Encrypted browser token keeps your purchases and shop signed in safely
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-[#009988]">Protected</span>
                </div>
                <div className="ml-4 border-t border-[#F0F0F3]" aria-hidden="true" />
                <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[15px] text-[#161823]">Linked sign-in methods</p>
                    <p className="text-xs text-[#75767B] mt-0.5">
                      {authProviders.length > 0
                        ? authProviders
                            .map((p) => (p === 'google.com' ? 'Google' : p === 'password' ? 'Email & Password' : p))
                            .join(', ')
                        : isSignedIn
                        ? 'Google'
                        : 'Not signed in'}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-[#161823]">
                    {emailVerified ? 'Verified' : 'Active'}
                  </span>
                </div>
                {isSignedIn && authProviders.includes('password') && onSendPasswordReset && (
                  <>
                    <div className="ml-4 border-t border-[#F0F0F3]" aria-hidden="true" />
                    <SettingsRow
                      icon={KeyRound}
                      label="Send password reset email"
                      onClick={() => void onSendPasswordReset()}
                    />
                  </>
                )}
                {isSignedIn && onExportAccountBackup && (
                  <>
                    <div className="ml-4 border-t border-[#F0F0F3]" aria-hidden="true" />
                    <SettingsRow
                      icon={Download}
                      label="Download recovery backup (.json)"
                      rightText="Save copy"
                      onClick={onExportAccountBackup}
                    />
                  </>
                )}
              </div>
            </section>

            <section className="space-y-1.5">
              <h2 className="px-3 text-[13px] font-medium text-[#75767B]">Security status</h2>
              <div className="bg-white rounded-[12px] overflow-hidden">
                <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[15px] text-[#161823]">Signed asset URLs</p>
                    <p className="text-xs text-[#75767B] mt-0.5">
                      Paid files require authenticated HMAC buyer tokens
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-[#009988]">Protected</span>
                </div>
                <div className="ml-4 border-t border-[#F0F0F3]" aria-hidden="true" />
                <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[15px] text-[#161823]">Protected Yoco checkout</p>
                    <p className="text-xs text-[#75767B] mt-0.5">
                      Server-managed payment processing; creators simply link local bank payouts
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-[#009988]">Protected</span>
                </div>
                <div className="ml-4 border-t border-[#F0F0F3]" aria-hidden="true" />
                <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[15px] text-[#161823]">Private push channel</p>
                    <p className="text-xs text-[#75767B] mt-0.5">
                      Randomized per-account push topic
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-[#8A8B91]">
                    {isNtfyLive ? 'Active' : 'Off'}
                  </span>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ================= SUB-VIEW: CURRENCY PICKER ================= */}
        {subView === 'currency' && (
          <section className="space-y-1.5">
            <h2 className="px-3 text-[13px] font-medium text-[#75767B]">
              Select marketplace display currency
            </h2>
            <div className="bg-white rounded-[12px] overflow-hidden">
              {CURRENCIES.map((cur, idx) => {
                const selected = currency === cur.code;
                return (
                  <div key={cur.code}>
                    {idx > 0 && (
                      <div className="ml-4 border-t border-[#F0F0F3]" aria-hidden="true" />
                    )}
                    <button
                      type="button"
                      onClick={() => onCurrencyChange(cur.code)}
                      className="w-full min-h-[54px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#FAFAFC] text-left cursor-pointer"
                    >
                      <div>
                        <p className="text-[15px] font-medium text-[#161823]">
                          {cur.label}
                        </p>
                        <p className="text-xs text-[#75767B]">{cur.region}</p>
                      </div>
                      {selected && <Check className="w-5 h-5 text-[#FE2C55] shrink-0" />}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* ================= SUB-VIEW: PLAYBACK & DATA SAVER ================= */}
        {subView === 'playback' && (
          <section className="space-y-1.5">
            <h2 className="px-3 text-[13px] font-medium text-[#75767B]">
              Creator Reels &amp; bandwidth
            </h2>
            <div className="bg-white rounded-[12px] overflow-hidden">
              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[15px] text-[#161823]">Data Saver mode</p>
                  <p className="text-xs text-[#75767B] mt-0.5">
                    Reduce video preloading on cellular and lightweight mobile browsers
                  </p>
                </div>
                <SwitchControl
                  checked={localPrefs.dataSaverMode}
                  label="Toggle Data Saver mode"
                  onChange={() => updateLocalPref('dataSaverMode')}
                />
              </div>
              <div className="ml-4 border-t border-[#F0F0F3]" aria-hidden="true" />
              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[15px] text-[#161823]">Auto-play Creator Reels</p>
                  <p className="text-xs text-[#75767B] mt-0.5">
                    Start playing showcase reels immediately on feed open
                  </p>
                </div>
                <SwitchControl
                  checked={localPrefs.autoplayReels}
                  label="Toggle Auto-play Creator Reels"
                  onChange={() => updateLocalPref('autoplayReels')}
                />
              </div>
            </div>
          </section>
        )}

        {/* ================= SUB-VIEW: FREE UP SPACE / OFFLINE VAULT ================= */}
        {subView === 'cache' && (
          <div className="space-y-5">
            <section className="space-y-1.5">
              <h2 className="px-3 text-[13px] font-medium text-[#75767B]">
                Offline Downloads Vault
              </h2>
              <div className="bg-white rounded-[12px] overflow-hidden">
                <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[15px] text-[#161823]">Cached files &amp; licenses</p>
                    <p className="text-xs text-[#75767B] mt-0.5 tabular-nums">
                      {vaultEntries.length} offline items using {vaultSizeLabel}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={clearingVault || vaultEntries.length === 0}
                    onClick={handleClearOfflineVault}
                    className="px-4 py-1.5 rounded-full bg-[#F1F1F4] hover:bg-[#E5E5EA] text-xs font-semibold text-[#161823] disabled:opacity-45 cursor-pointer"
                  >
                    {clearingVault ? 'Clearing...' : 'Clear'}
                  </button>
                </div>
                <div className="ml-4 border-t border-[#F0F0F3]" aria-hidden="true" />
                <SettingsRow
                  icon={HardDriveDownload}
                  label="Open Purchases & Offline Vault"
                  onClick={() => onNavigate({ type: 'orders', tab: 'purchases' })}
                />
                {vaultClearedMsg && (
                  <div className="border-t border-[#F0F0F3] px-4 py-3 bg-[#EAF7F4] text-xs font-medium text-[#0B6E5C]">
                    {vaultClearedMsg}
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        {/* ================= SUB-VIEW: 1% COMMISSION & PAYOUTS ================= */}
        {subView === 'commissions' && (
          <div className="space-y-5">
            <section className="space-y-1.5">
              <h2 className="px-3 text-[13px] font-medium text-[#75767B]">
                Afro Digitals creator earnings
              </h2>
              <div className="bg-white rounded-[12px] overflow-hidden p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[15px] font-semibold text-[#161823]">
                    Afro Digitals fee
                  </span>
                  <span className="text-sm font-bold text-[#009988]">1% flat</span>
                </div>
                <p className="text-xs text-[#75767B] leading-relaxed">
                  You keep 99% of every digital sale settled via Yoco Checkout directly to your linked local bank account with transparent payouts and zero monthly fees.
                </p>
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#F0F0F3] text-center">
                  <div className="p-2.5 rounded-xl bg-[#F5F5F7]">
                    <p className="text-[11px] text-[#75767B]">Sale total</p>
                    <p className="text-sm font-semibold text-[#161823] tabular-nums">100%</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#F5F5F7]">
                    <p className="text-[11px] text-[#75767B]">Platform fee</p>
                    <p className="text-sm font-semibold text-[#595959] tabular-nums">1% flat</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#EAF7F4]">
                    <p className="text-[11px] text-[#0B6E5C]">Creator net</p>
                    <p className="text-sm font-bold text-[#0B6E5C] tabular-nums">99% keep</p>
                  </div>
                </div>
              </div>
            </section>

            <div className="bg-white rounded-[12px] overflow-hidden">
              <SettingsRow
                icon={CreditCard}
                label="Manage Yoco & local bank payouts"
                onClick={() => onNavigate({ type: 'wallet', tab: 'payouts' })}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
