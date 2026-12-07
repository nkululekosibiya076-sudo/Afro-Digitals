import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Briefcase,
  Check,
  CheckCircle2,
  Coins,
  Compass,
  FastForward,
  FileDown,
  Gauge,
  HardDriveDownload,
  Layers,
  Link2,
  Palette,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  UserCheck,
  Wand2,
  Wifi,
  X,
} from 'lucide-react';
import { CATEGORIES } from '../data/marketplaceData';
import { CurrencyCode, OnboardingPrefs, UserProfileData } from '../types/marketplace';
import { CURRENCIES } from '../utils/currency';
import { BrandLogo } from './BrandLogo';

export interface OnboardingCompletionResult {
  prefs: OnboardingPrefs;
  currency: CurrencyCode;
  displayName?: string;
  handle?: string;
  openStudioAfter?: boolean;
}

interface OnboardingWizardModalProps {
  isOpen: boolean;
  initialCurrency: CurrencyCode;
  initialProfile: UserProfileData;
  initialPrefs?: OnboardingPrefs;
  userDisplayName?: string | null;
  onComplete: (result: OnboardingCompletionResult) => Promise<void> | void;
  onSkipAll: () => Promise<void> | void;
}

const CRAFT_OPTIONS = CATEGORIES.filter((c) => c !== 'All');

const TOOL_OPTIONS = [
  'Procreate & Brushes',
  'Web Template Links',
  'Workspace Organizers',
  'Vector & UI Kits',
  'Layered Print Art',
  'Printable PDF / PNG',
  'WAV / Beat Stems',
  'Just exploring',
];

const TOTAL_STEPS = 10;

const StepVisualBanner: React.FC<{ step: number }> = ({ step }) => {
  const scenes: Record<
    number,
    { bg: string; badge: string; title: string; icon: React.ReactNode; motif: React.ReactNode }
  > = {
    1: {
      bg: 'from-[#FAF3E8] to-[#FDEBD2]',
      badge: 'Welcome Studio',
      title: 'Shape your Afro Digitals experience',
      icon: <Compass className="w-5 h-5 text-[#F1641E]" />,
      motif: (
        <svg viewBox="0 0 120 72" className="w-24 h-14 shrink-0" aria-hidden="true">
          <rect x="8" y="10" width="46" height="52" rx="12" fill="#FFFFFF" stroke="#EEDBC1" />
          <circle cx="31" cy="30" r="10" fill="#F1641E" opacity="0.9" />
          <rect x="19" y="46" width="24" height="5" rx="2.5" fill="#161823" opacity="0.75" />
          <rect x="62" y="6" width="50" height="60" rx="14" fill="#161823" />
          <path d="M76 42 L87 24 L98 42 Z" fill="#F6A623" />
          <circle cx="94" cy="22" r="4" fill="#00C8B3" />
        </svg>
      ),
    },
    2: {
      bg: 'from-[#FFF6EC] to-[#FCE4D2]',
      badge: 'Craft Taste',
      title: 'Pick creative categories you love',
      icon: <Palette className="w-5 h-5 text-[#F1641E]" />,
      motif: (
        <svg viewBox="0 0 120 72" className="w-24 h-14 shrink-0" aria-hidden="true">
          <rect x="10" y="12" width="32" height="48" rx="10" fill="#F1641E" />
          <rect x="46" y="8" width="32" height="56" rx="10" fill="#1F5E45" />
          <rect x="82" y="16" width="28" height="44" rx="10" fill="#FFFFFF" stroke="#E5D5C3" />
          <circle cx="26" cy="36" r="7" fill="#FAF3E8" />
          <circle cx="62" cy="36" r="8" fill="#F6A623" />
          <circle cx="96" cy="36" r="6" fill="#161823" />
        </svg>
      ),
    },
    3: {
      bg: 'from-[#F1F8F5] to-[#DFF1EA]',
      badge: 'Workflow Fit',
      title: 'Match formats to your creative tools',
      icon: <Layers className="w-5 h-5 text-[#1F5E45]" />,
      motif: (
        <svg viewBox="0 0 120 72" className="w-24 h-14 shrink-0" aria-hidden="true">
          <rect x="14" y="20" width="92" height="36" rx="11" fill="#FFFFFF" stroke="#CBE3D9" />
          <rect x="24" y="28" width="18" height="20" rx="5" fill="#1F5E45" />
          <rect x="48" y="30" width="24" height="6" rx="3" fill="#161823" />
          <rect x="48" y="40" width="44" height="5" rx="2.5" fill="#8A8B91" opacity="0.55" />
          <circle cx="92" cy="20" r="9" fill="#F1641E" />
        </svg>
      ),
    },
    4: {
      bg: 'from-[#FAF3E8] to-[#F3E5D0]',
      badge: 'Local Pricing',
      title: 'Choose your home display currency',
      icon: <Coins className="w-5 h-5 text-[#F1641E]" />,
      motif: (
        <svg viewBox="0 0 120 72" className="w-24 h-14 shrink-0" aria-hidden="true">
          <circle cx="42" cy="36" r="22" fill="#161823" />
          <circle cx="76" cy="36" r="22" fill="#F1641E" stroke="#FFFFFF" strokeWidth="3" />
          <text x="35" y="42" fill="#FFFFFF" fontSize="16" fontWeight="700">R</text>
          <text x="69" y="42" fill="#FFFFFF" fontSize="16" fontWeight="700">$</text>
        </svg>
      ),
    },
    5: {
      bg: 'from-[#F4F5F9] to-[#E6E8F0]',
      badge: 'Usage Rights',
      title: 'Set your go-to licensing tier',
      icon: <ShieldCheck className="w-5 h-5 text-[#161823]" />,
      motif: (
        <svg viewBox="0 0 120 72" className="w-24 h-14 shrink-0" aria-hidden="true">
          <path d="M60 8 L92 20 V38 C92 52 76 62 60 66 C44 62 28 52 28 38 V20 Z" fill="#1F5E45" />
          <path d="M49 37 L57 45 L72 28" fill="none" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ),
    },
    6: {
      bg: 'from-[#FFF6EC] to-[#FFE8D6]',
      badge: 'Delivery Style',
      title: 'How you prefer collecting files',
      icon: <HardDriveDownload className="w-5 h-5 text-[#F1641E]" />,
      motif: (
        <svg viewBox="0 0 120 72" className="w-24 h-14 shrink-0" aria-hidden="true">
          <rect x="20" y="14" width="80" height="44" rx="12" fill="#FFFFFF" stroke="#F0D9C5" />
          <path d="M60 22 V42 M51 34 L60 43 L69 34" fill="none" stroke="#F1641E" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="38" y="48" width="44" height="4" rx="2" fill="#161823" opacity="0.8" />
        </svg>
      ),
    },
    7: {
      bg: 'from-[#EEF9F6] to-[#DCF2EC]',
      badge: 'Quiet Controls',
      title: 'Tune smart notifications cleanly',
      icon: <Bell className="w-5 h-5 text-[#009988]" />,
      motif: (
        <svg viewBox="0 0 120 72" className="w-24 h-14 shrink-0" aria-hidden="true">
          <circle cx="60" cy="36" r="24" fill="#FFFFFF" stroke="#C5E6DD" />
          <path d="M60 22 C52 22 48 28 48 36 V43 L44 47 H76 L72 43 V36 C72 28 68 22 60 22 Z" fill="#00C8B3" />
          <circle cx="76" cy="21" r="6" fill="#F1641E" stroke="#FFFFFF" strokeWidth="2" />
        </svg>
      ),
    },
    8: {
      bg: 'from-[#F5F5F8] to-[#EAEAF2]',
      badge: 'Mobile Speed',
      title: 'Choose HD reels or data saver',
      icon: <Gauge className="w-5 h-5 text-[#161823]" />,
      motif: (
        <svg viewBox="0 0 120 72" className="w-24 h-14 shrink-0" aria-hidden="true">
          <path d="M26 50 A34 34 0 0 1 94 50" fill="none" stroke="#D5D6E0" strokeWidth="9" strokeLinecap="round" />
          <path d="M26 50 A34 34 0 0 1 78 21" fill="none" stroke="#F1641E" strokeWidth="9" strokeLinecap="round" />
          <circle cx="60" cy="50" r="6" fill="#161823" />
        </svg>
      ),
    },
    9: {
      bg: 'from-[#FAF3E8] to-[#FDEBD2]',
      badge: 'Optional Handle',
      title: 'Claim a clean @handle (or skip)',
      icon: <UserCheck className="w-5 h-5 text-[#F1641E]" />,
      motif: (
        <svg viewBox="0 0 120 72" className="w-24 h-14 shrink-0" aria-hidden="true">
          <rect x="18" y="14" width="84" height="44" rx="22" fill="#FFFFFF" stroke="#EEDBC1" />
          <circle cx="40" cy="36" r="13" fill="#F1641E" />
          <rect x="60" y="28" width="30" height="6" rx="3" fill="#161823" />
          <rect x="60" y="38" width="22" height="5" rx="2.5" fill="#8A8B91" opacity="0.65" />
        </svg>
      ),
    },
    10: {
      bg: 'from-[#EAF7F4] to-[#FAF3E8]',
      badge: 'All Ready',
      title: 'Your curated Afro Digitals space',
      icon: <Wand2 className="w-5 h-5 text-[#1F5E45]" />,
      motif: (
        <svg viewBox="0 0 120 72" className="w-24 h-14 shrink-0" aria-hidden="true">
          <circle cx="60" cy="36" r="24" fill="#1F5E45" />
          <path d="M48 37 L56 45 L73 27" fill="none" stroke="#FFFFFF" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="28" cy="22" r="4" fill="#F1641E" />
          <circle cx="94" cy="24" r="5" fill="#F6A623" />
          <circle cx="90" cy="54" r="3.5" fill="#00C8B3" />
        </svg>
      ),
    },
  };

  const active = scenes[step] ?? scenes[1];

  return (
    <div
      className={`rounded-2xl bg-gradient-to-r ${active.bg} border border-black/5 px-4 py-3.5 flex items-center justify-between gap-3`}
    >
      <div className="space-y-1 min-w-0">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#595959]">
          {active.icon}
          <span>{active.badge}</span>
        </div>
        <p className="font-display text-lg sm:text-xl font-semibold text-[#161823] leading-snug">
          {active.title}
        </p>
      </div>
      {active.motif}
    </div>
  );
};

export const OnboardingWizardModal: React.FC<OnboardingWizardModalProps> = ({
  isOpen,
  initialCurrency,
  initialProfile,
  initialPrefs,
  userDisplayName,
  onComplete,
  onSkipAll,
}) => {
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);

  const [role, setRole] = useState<'buyer' | 'seller' | 'both'>(
    initialPrefs?.role ?? 'buyer'
  );
  const [crafts, setCrafts] = useState<string[]>(initialPrefs?.crafts ?? []);
  const [tools, setTools] = useState<string[]>(initialPrefs?.tools ?? []);
  const [currency, setCurrency] = useState<CurrencyCode>(
    initialPrefs?.currency ?? initialCurrency ?? 'ZAR'
  );
  const [licenseStyle, setLicenseStyle] = useState<
    'Personal' | 'Commercial' | 'Extended' | 'Mixed'
  >(initialPrefs?.licenseStyle ?? 'Personal');
  const [deliveryStyle, setDeliveryStyle] = useState<
    'instant_download' | 'offline_vault' | 'cloud_links' | 'commissions'
  >(initialPrefs?.deliveryStyle ?? 'instant_download');
  const [alertFocus, setAlertFocus] = useState<
    'all' | 'orders_messages' | 'drops' | 'minimal'
  >(initialPrefs?.alertFocus ?? 'orders_messages');
  const [dataSaverMode, setDataSaverMode] = useState<boolean>(
    Boolean(initialPrefs?.dataSaverMode)
  );
  const [displayName, setDisplayName] = useState<string>(
    initialProfile.displayName || userDisplayName || ''
  );
  const [handle, setHandle] = useState<string>(initialProfile.handle || '');

  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setSaving(false);
      setCurrency(initialPrefs?.currency ?? initialCurrency ?? 'ZAR');
      if (initialPrefs?.role) setRole(initialPrefs.role);
      if (initialPrefs?.crafts) setCrafts(initialPrefs.crafts);
      if (initialPrefs?.tools) setTools(initialPrefs.tools);
      if (initialPrefs?.licenseStyle) setLicenseStyle(initialPrefs.licenseStyle);
      if (initialPrefs?.deliveryStyle) setDeliveryStyle(initialPrefs.deliveryStyle);
      if (initialPrefs?.alertFocus) setAlertFocus(initialPrefs.alertFocus);
      if (typeof initialPrefs?.dataSaverMode === 'boolean') {
        setDataSaverMode(initialPrefs.dataSaverMode);
      }
      setDisplayName(initialProfile.displayName || userDisplayName || '');
      setHandle(initialProfile.handle || '');
    }
  }, [isOpen, initialCurrency, initialPrefs, initialProfile.displayName, initialProfile.handle, userDisplayName]);

  if (!isOpen) return null;

  const toggleItem = (
    list: string[],
    setList: React.Dispatch<React.SetStateAction<string[]>>,
    value: string,
    maxItems = 8
  ) => {
    setList((prev) =>
      prev.includes(value)
        ? prev.filter((item) => item !== value)
        : prev.length < maxItems
        ? [...prev, value]
        : prev
    );
  };

  const handleFinish = async (openStudioAfter = false) => {
    setSaving(true);
    try {
      const cleanedHandle = handle
        .trim()
        .toLowerCase()
        .replace(/^@+/, '')
        .replace(/[^a-z0-9._-]/g, '')
        .slice(0, 32);

      await onComplete({
        currency,
        displayName: displayName.trim().slice(0, 80) || undefined,
        handle: cleanedHandle || undefined,
        openStudioAfter,
        prefs: {
          role,
          crafts: crafts.slice(0, 9),
          tools: tools.slice(0, 8),
          currency,
          licenseStyle,
          deliveryStyle,
          alertFocus,
          dataSaverMode,
          skipped: false,
          completedAt: new Date().toISOString().slice(0, 10),
        },
      });
    } finally {
      setSaving(false);
    }
  };

  const handleQuickSkipAll = async () => {
    setSaving(true);
    try {
      await onSkipAll();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="afro-onboarding-title"
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
        onClick={() => void handleQuickSkipAll()}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-xl max-h-[92vh] flex flex-col bg-white rounded-3xl border border-[#E7E5E0] shadow-2xl overflow-hidden">
        {/* Top Bar with Cute Buyer Skip Button */}
        <div className="px-5 pt-4 pb-3 border-b border-[#F2EFEA] bg-[#FAF8F5] space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BrandLogo size="sm" className="rounded-lg" />
              <div>
                <h2 id="afro-onboarding-title" className="text-xs font-bold text-[#161823]">
                  Personalize Afro Digitals
                </h2>
                <p className="text-[11px] text-[#75767B] tabular-nums">
                  Step {step} of {TOTAL_STEPS}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleQuickSkipAll()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#E2DFD7] hover:border-[#F1641E] hover:text-[#F1641E] text-[11px] font-semibold text-[#4A4A4A] transition-colors cursor-pointer whitespace-nowrap shadow-2xs"
              >
                <FastForward className="w-3 h-3 text-[#F1641E]" />
                <span>Just buying? Skip all</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleQuickSkipAll()}
                aria-label="Skip setup and close"
                className="p-1.5 rounded-full hover:bg-black/5 text-[#75767B] hover:text-[#161823] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 10-Step Progress Bar */}
          <div className="grid grid-cols-10 gap-1" aria-hidden="true">
            {Array.from({ length: TOTAL_STEPS }, (_, idx) => {
              const s = idx + 1;
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStep(s)}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    s < step
                      ? 'bg-[#1F5E45]'
                      : s === step
                      ? 'bg-[#F1641E]'
                      : 'bg-[#E6E3DC]'
                  }`}
                  title={`Step ${s}`}
                />
              );
            })}
          </div>
        </div>

        {/* Scrollable Step Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          <StepVisualBanner step={step} />

          {/* STEP 1: Role */}
          {step === 1 && (
            <div className="space-y-2.5">
              <p className="text-xs text-[#595959]">
                Pick how you plan to use Afro Digitals today — you can switch anytime.
              </p>
              {(
                [
                  {
                    id: 'buyer',
                    title: 'Collect & Buy Digitals',
                    desc: 'Browse prints, fonts, templates, and instant files without opening a shop.',
                    icon: ShoppingBag,
                  },
                  {
                    id: 'seller',
                    title: 'Open a Creator Studio',
                    desc: 'Sell digital files, interactive resource links, or creative services and keep 99%.',
                    icon: Store,
                  },
                  {
                    id: 'both',
                    title: 'Both Collect & Sell',
                    desc: 'Explore independent African design studios while running your own shop.',
                    icon: Sparkles,
                  },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = role === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRole(opt.id)}
                    className={`w-full p-4 rounded-2xl border text-left flex items-start gap-3.5 transition-all cursor-pointer ${
                      active
                        ? 'border-[#F1641E] bg-[#FFF8F3] ring-1 ring-[#F1641E]/30'
                        : 'border-[#E6E3DC] bg-white hover:border-[#161823]/40'
                    }`}
                  >
                    <span
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        active ? 'bg-[#F1641E] text-white' : 'bg-[#F5F3EE] text-[#161823]'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-[#161823]">{opt.title}</p>
                      <p className="text-xs text-[#595959] mt-0.5 leading-relaxed">{opt.desc}</p>
                    </div>
                    {active && <CheckCircle2 className="w-5 h-5 text-[#F1641E] shrink-0 mt-1" />}
                  </button>
                );
              })}
            </div>
          )}

          {/* STEP 2: Craft Interests */}
          {step === 2 && (
            <div className="space-y-3">
              <p className="text-xs text-[#595959]">
                Select any digital crafts you want surfaced first on your Home feed:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {CRAFT_OPTIONS.map((craft) => {
                  const selected = crafts.includes(craft);
                  return (
                    <button
                      key={craft}
                      type="button"
                      onClick={() => toggleItem(crafts, setCrafts, craft, 9)}
                      className={`px-3.5 py-3 rounded-2xl border text-left flex items-center justify-between gap-2 transition-all cursor-pointer ${
                        selected
                          ? 'bg-[#161823] border-[#161823] text-white'
                          : 'bg-[#FAFAFC] border-[#E6E3DC] text-[#161823] hover:border-[#161823]/40'
                      }`}
                    >
                      <span className="text-xs font-semibold truncate">{craft}</span>
                      {selected ? (
                        <Check className="w-4 h-4 text-[#00C8B3] shrink-0" />
                      ) : (
                        <span className="w-4 h-4 rounded-full border border-[#CCCCCC] shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 3: Tools & Formats */}
          {step === 3 && (
            <div className="space-y-3">
              <p className="text-xs text-[#595959]">
                Which creative software or asset types do you work with most?
              </p>
              <div className="flex flex-wrap gap-2">
                {TOOL_OPTIONS.map((tool) => {
                  const selected = tools.includes(tool);
                  return (
                    <button
                      key={tool}
                      type="button"
                      onClick={() => toggleItem(tools, setTools, tool, 8)}
                      className={`px-4 py-2.5 rounded-2xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                        selected
                          ? 'bg-[#F1641E] border-[#F1641E] text-white shadow-xs'
                          : 'bg-white border-[#E2DFD7] text-[#161823] hover:border-[#F1641E]/60'
                      }`}
                    >
                      {selected && <Check className="w-3.5 h-3.5" />}
                      <span>{tool}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 4: Home Currency */}
          {step === 4 && (
            <div className="space-y-3">
              <p className="text-xs text-[#595959]">
                Prices convert live across currencies — pick your default display currency:
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                {CURRENCIES.map((cur) => {
                  const active = currency === cur.code;
                  return (
                    <button
                      key={cur.code}
                      type="button"
                      onClick={() => setCurrency(cur.code)}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'bg-[#161823] border-[#161823] text-white'
                          : 'bg-[#FAFAFC] border-[#E6E3DC] text-[#161823] hover:border-[#161823]/40'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold">{cur.code}</span>
                        <span className="text-xs font-semibold opacity-80">{cur.symbol}</span>
                      </div>
                      <p className="text-[11px] opacity-75 truncate mt-0.5">{cur.region}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 5: License Style */}
          {step === 5 && (
            <div className="space-y-2.5">
              <p className="text-xs text-[#595959]">
                We highlight clear Personal, Commercial &amp; Extended terms on every listing:
              </p>
              {(
                [
                  {
                    id: 'Personal',
                    title: 'Personal Projects',
                    desc: 'Wall decor, personal planners, study resources & passion projects.',
                  },
                  {
                    id: 'Commercial',
                    title: 'Commercial & Client Work',
                    desc: 'Agency campaigns, client branding, social media & freelance deliverables.',
                  },
                  {
                    id: 'Extended',
                    title: 'Extended / Merch Production',
                    desc: 'Unlimited print runs, physical merchandise & scaled digital products.',
                  },
                  {
                    id: 'Mixed',
                    title: 'A Mix — Choose Per Purchase',
                    desc: 'Show Personal default with easy upgrade selector on product pages.',
                  },
                ] as const
              ).map((opt) => {
                const active = licenseStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLicenseStyle(opt.id)}
                    className={`w-full p-3.5 rounded-2xl border text-left flex items-center justify-between gap-3 cursor-pointer ${
                      active
                        ? 'border-[#1F5E45] bg-[#EAF7F4]'
                        : 'border-[#E6E3DC] bg-white hover:border-[#161823]/40'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-bold text-[#161823]">{opt.title}</p>
                      <p className="text-[11px] text-[#595959] mt-0.5">{opt.desc}</p>
                    </div>
                    {active && <CheckCircle2 className="w-4 h-4 text-[#1F5E45] shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}

          {/* STEP 6: Delivery & Library Style */}
          {step === 6 && (
            <div className="space-y-2.5">
              <p className="text-xs text-[#595959]">
                How do you prefer receiving and keeping your purchased digital creations?
              </p>
              {(
                [
                  {
                    id: 'instant_download',
                    title: 'Instant ZIP / File Downloads',
                    desc: 'Immediate encrypted download links unlocked after Yoco checkout.',
                    icon: FileDown,
                  },
                  {
                    id: 'offline_vault',
                    title: 'Offline PWA Downloads Vault',
                    desc: 'Cache files directly in-app so you can access assets without internet.',
                    icon: HardDriveDownload,
                  },
                  {
                    id: 'cloud_links',
                    title: 'Cloud Portals & Interactive Links',
                    desc: '1-click template links and updated cloud workspace URLs.',
                    icon: Link2,
                  },
                  {
                    id: 'commissions',
                    title: 'Custom Services & Proofs',
                    desc: 'Collaborate with designers through project briefs and watermarked proofs.',
                    icon: Briefcase,
                  },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = deliveryStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDeliveryStyle(opt.id)}
                    className={`w-full p-3.5 rounded-2xl border text-left flex items-start gap-3 cursor-pointer ${
                      active
                        ? 'border-[#F1641E] bg-[#FFF8F3]'
                        : 'border-[#E6E3DC] bg-white hover:border-[#161823]/40'
                    }`}
                  >
                    <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${active ? 'text-[#F1641E]' : 'text-[#595959]'}`} />
                    <div className="flex-1">
                      <p className="text-xs font-bold text-[#161823]">{opt.title}</p>
                      <p className="text-[11px] text-[#595959] mt-0.5">{opt.desc}</p>
                    </div>
                    {active && <CheckCircle2 className="w-4 h-4 text-[#F1641E] shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}

          {/* STEP 7: Notifications */}
          {step === 7 && (
            <div className="space-y-2.5">
              <p className="text-xs text-[#595959]">
                Choose what alerts matter most — configure background phone push anytime in Settings:
              </p>
              {(
                [
                  {
                    id: 'orders_messages',
                    title: 'Orders, Receipts & Replies (Recommended)',
                    desc: 'Instant download receipts, custom proof alerts, and direct creator messages.',
                  },
                  {
                    id: 'all',
                    title: 'All Studio & Marketplace Updates',
                    desc: 'Include new reels, product launches, and promotions from followed shops.',
                  },
                  {
                    id: 'drops',
                    title: 'Followed Studio Drops Only',
                    desc: 'Hear when your favorite independent African shops release new packs.',
                  },
                  {
                    id: 'minimal',
                    title: 'Minimal — Quiet Inbox Only',
                    desc: 'Check notifications manually via the bell icon whenever you open the app.',
                  },
                ] as const
              ).map((opt) => {
                const active = alertFocus === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAlertFocus(opt.id)}
                    className={`w-full p-3.5 rounded-2xl border text-left flex items-center justify-between gap-3 cursor-pointer ${
                      active
                        ? 'border-[#009988] bg-[#EEF9F6]'
                        : 'border-[#E6E3DC] bg-white hover:border-[#161823]/40'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-bold text-[#161823]">{opt.title}</p>
                      <p className="text-[11px] text-[#595959] mt-0.5">{opt.desc}</p>
                    </div>
                    {active && <CheckCircle2 className="w-4 h-4 text-[#009988] shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}

          {/* STEP 8: Data Saver & Playback */}
          {step === 8 && (
            <div className="space-y-2.5">
              <p className="text-xs text-[#595959]">
                Tailor video preloading and browsing weight for your phone connection:
              </p>
              <button
                type="button"
                onClick={() => setDataSaverMode(false)}
                className={`w-full p-4 rounded-2xl border text-left flex items-start gap-3 cursor-pointer ${
                  !dataSaverMode
                    ? 'border-[#F1641E] bg-[#FFF8F3]'
                    : 'border-[#E6E3DC] bg-white hover:border-[#161823]/40'
                }`}
              >
                <Wifi className={`w-5 h-5 mt-0.5 shrink-0 ${!dataSaverMode ? 'text-[#F1641E]' : 'text-[#595959]'}`} />
                <div className="flex-1">
                  <p className="text-xs font-bold text-[#161823]">Standard HD Experience</p>
                  <p className="text-[11px] text-[#595959] mt-0.5">
                    Auto-play Afro Reels and rich high-resolution studio previews on Wi-Fi or 4G/5G.
                  </p>
                </div>
                {!dataSaverMode && <CheckCircle2 className="w-4 h-4 text-[#F1641E] shrink-0" />}
              </button>

              <button
                type="button"
                onClick={() => setDataSaverMode(true)}
                className={`w-full p-4 rounded-2xl border text-left flex items-start gap-3 cursor-pointer ${
                  dataSaverMode
                    ? 'border-[#1F5E45] bg-[#EAF7F4]'
                    : 'border-[#E6E3DC] bg-white hover:border-[#161823]/40'
                }`}
              >
                <Gauge className={`w-5 h-5 mt-0.5 shrink-0 ${dataSaverMode ? 'text-[#1F5E45]' : 'text-[#595959]'}`} />
                <div className="flex-1">
                  <p className="text-xs font-bold text-[#161823]">Mobile Data Saver Mode</p>
                  <p className="text-[11px] text-[#595959] mt-0.5">
                    Pause background video preloading — fast, crisp browsing on cellular data &amp; lightweight browsers.
                  </p>
                </div>
                {dataSaverMode && <CheckCircle2 className="w-4 h-4 text-[#1F5E45] shrink-0" />}
              </button>
            </div>
          )}

          {/* STEP 9: Optional Handle & Identity */}
          {step === 9 && (
            <div className="space-y-4">
              <div className="p-3 rounded-xl bg-[#FAF8F5] border border-[#EAE6DD] text-xs text-[#595959]">
                Just browsing or buying? Feel free to leave these blank and tap <strong>Skip step</strong> below!
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#161823] block">
                  Display Name (Optional)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Nandi Creative Studio"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#D9D9E0] bg-[#FAFAFC] focus:bg-white text-sm focus:outline-none focus:border-[#161823]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#161823] block">
                  Public @handle (Optional)
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-[#75767B]">
                    @
                  </span>
                  <input
                    type="text"
                    maxLength={32}
                    value={handle}
                    onChange={(e) => setHandle(e.target.value.replace(/[^a-zA-Z0-9._-]/g, ''))}
                    placeholder="nandistudio"
                    className="w-full pl-8 pr-3.5 py-2.5 rounded-xl border border-[#D9D9E0] bg-[#FAFAFC] focus:bg-white text-sm font-mono focus:outline-none focus:border-[#161823]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 10: Ready Summary */}
          {step === 10 && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#E7E3DA] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#161823]">Your Personalized Setup</span>
                  <span className="text-[11px] font-semibold text-[#1F5E45]">
                    {currency} · {role === 'buyer' ? 'Collector' : role === 'seller' ? 'Creator Studio' : 'Collector & Creator'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-white border border-[#EFECE6]">
                    <p className="text-[10px] text-[#75767B]">Default License</p>
                    <p className="font-semibold text-[#161823]">{licenseStyle}</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white border border-[#EFECE6]">
                    <p className="text-[10px] text-[#75767B]">Playback Mode</p>
                    <p className="font-semibold text-[#161823]">
                      {dataSaverMode ? 'Data Saver' : 'Standard HD'}
                    </p>
                  </div>
                </div>
                {crafts.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {crafts.map((c) => (
                      <span
                        key={c}
                        className="px-2.5 py-1 rounded-full bg-white border border-[#E2DFD7] text-[11px] font-medium text-[#161823]"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs text-[#595959] px-1">
                <ShieldCheck className="w-4 h-4 text-[#1F5E45] shrink-0" />
                <span>
                  Your account session is protected and preferences can be updated anytime in Settings.
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Clean Footer Navigation */}
        <div className="px-5 py-4 border-t border-[#F0EFEA] bg-white flex items-center justify-between gap-2 shrink-0">
          {step > 1 ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#D9D9E0] hover:border-[#161823] text-xs font-semibold text-[#161823] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleQuickSkipAll()}
              className="text-xs font-semibold text-[#75767B] hover:text-[#161823] px-2 py-1.5 cursor-pointer"
            >
              Skip setup
            </button>
          )}

          <div className="flex items-center gap-2 ml-auto">
            {step < TOTAL_STEPS && (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setStep((s) => Math.min(TOTAL_STEPS, s + 1))}
                  className="px-3.5 py-2 rounded-full text-xs font-semibold text-[#75767B] hover:text-[#161823] hover:bg-[#F5F5F7] transition-colors cursor-pointer"
                >
                  Skip step
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setStep((s) => Math.min(TOTAL_STEPS, s + 1))}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#161823] hover:bg-black text-white text-xs font-semibold cursor-pointer"
                >
                  <span>Next</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </>
            )}

            {step === TOTAL_STEPS && (
              <>
                {(role === 'seller' || role === 'both') && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleFinish(true)}
                    className="px-4 py-2.5 rounded-full border border-[#F1641E] text-[#F1641E] hover:bg-[#FFF5EE] text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Open Creator Studio
                  </button>
                )}
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleFinish(false)}
                  className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-full bg-[#F1641E] hover:bg-[#D9531E] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <span>{saving ? 'Saving...' : 'Enter Marketplace'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
