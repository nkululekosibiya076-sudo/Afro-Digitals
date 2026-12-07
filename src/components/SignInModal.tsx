import React, { useEffect, useState } from 'react';
import { AuthProvider, signInWithPopup, signInWithRedirect } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Mail,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import {
  appleProvider,
  auth,
  facebookProvider,
  formatAuthError,
  githubProvider,
  googleProvider,
  microsoftProvider,
  PhoneConfirmationResult,
  requestPhoneOtpCode,
  sendPasswordlessSignInLink,
  sendRecoveryEmail,
  signInWithEmail,
  signUpWithEmail,
} from '../firebase';
import { BrandLogo } from './BrandLogo';

interface SignInModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  contextMessage?: string;
}

type AuthScreenMode = 'menu' | 'email' | 'phone' | 'magic_link';
type EmailAuthTab = 'signin' | 'signup' | 'reset';

const COUNTRY_DIAL_CODES = [
  { code: '+27', label: 'ZA +27' },
  { code: '+234', label: 'NG +234' },
  { code: '+254', label: 'KE +254' },
  { code: '+233', label: 'GH +233' },
  { code: '+256', label: 'UG +256' },
  { code: '+255', label: 'TZ +255' },
  { code: '+250', label: 'RW +250' },
  { code: '+44', label: 'UK +44' },
  { code: '+1', label: 'US +1' },
];

const GLYPH_MATRIX_ROWS = [
  'A + 0 F R ◆ D I G I T A L S 1 ✦ × # 9 9 %',
  '✦ × M K T + C R E A T E 4 K ◆ @ S T U D I O',
  '# P R I N T 0 1 + U I × A R T ◆ Y O C O +',
  '& Z A R + N G N × K E S ◆ G H S + U S D ✦',
  'B E A T S ◆ F O N T S + S V G × P D F 3 D',
];

export const SignInModal: React.FC<SignInModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  contextMessage,
}) => {
  const [mode, setMode] = useState<AuthScreenMode>('menu');
  const [emailTab, setEmailTab] = useState<EmailAuthTab>('signin');
  const [loading, setLoading] = useState(false);
  const [activeProviderLabel, setActiveProviderLabel] = useState<string | null>(null);
  const [lastPopupProvider, setLastPopupProvider] = useState<AuthProvider>(googleProvider);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [isPopupBlocked, setIsPopupBlocked] = useState(false);
  const [isUnauthorizedDomain, setIsUnauthorizedDomain] = useState(false);
  const [copiedHost, setCopiedHost] = useState(false);

  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [magicEmailInput, setMagicEmailInput] = useState('');

  const [dialCode, setDialCode] = useState('+27');
  const [phoneLocal, setPhoneLocal] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [phoneConfirmation, setPhoneConfirmation] = useState<PhoneConfirmationResult | null>(null);

  const [legalDoc, setLegalDoc] = useState<'terms' | 'privacy' | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setMode('menu');
      setEmailTab('signin');
      setErrorMsg(null);
      setInfoMsg(null);
      setIsPopupBlocked(false);
      setIsUnauthorizedDomain(false);
      setLoading(false);
      setActiveProviderLabel(null);
      setPhoneConfirmation(null);
      setOtpCode('');
      setLegalDoc(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (legalDoc) {
          setLegalDoc(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, legalDoc, onClose]);

  if (!isOpen) return null;

  const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';

  const handleOAuthSignIn = async (provider: AuthProvider, label: string) => {
    setErrorMsg(null);
    setInfoMsg(null);
    setIsPopupBlocked(false);
    setIsUnauthorizedDomain(false);
    setLastPopupProvider(provider);
    setActiveProviderLabel(label);
    setLoading(true);
    try {
      await signInWithPopup(auth, provider);
      setLoading(false);
      setActiveProviderLabel(null);
      onSuccess();
      onClose();
    } catch (err) {
      const formatted = formatAuthError(err);
      setLoading(false);
      setActiveProviderLabel(null);
      if (formatted.isUserCancelled) {
        setErrorMsg(formatted.message);
        return;
      }
      setIsPopupBlocked(formatted.isPopupBlocked);
      setIsUnauthorizedDomain(formatted.isUnauthorizedDomain);
      setErrorMsg(formatted.message);
    }
  };

  const handleRedirectFallback = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      await signInWithRedirect(auth, lastPopupProvider);
    } catch (err) {
      const formatted = formatAuthError(err);
      setLoading(false);
      setErrorMsg(formatted.message);
    }
  };

  const handleEmailAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const cleanEmail = emailInput.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    setLoading(true);
    try {
      if (emailTab === 'reset') {
        await sendRecoveryEmail(cleanEmail);
        setLoading(false);
        setInfoMsg(`Password reset email sent to ${cleanEmail}. Check your inbox and spam folder.`);
        setEmailTab('signin');
        return;
      }

      if (passwordInput.length < 6) {
        setLoading(false);
        setErrorMsg('Password must be at least 6 characters.');
        return;
      }

      if (emailTab === 'signup') {
        await signUpWithEmail(cleanEmail, passwordInput);
        setLoading(false);
        onSuccess();
        onClose();
        return;
      }

      await signInWithEmail(cleanEmail, passwordInput);
      setLoading(false);
      onSuccess();
      onClose();
    } catch (err) {
      const formatted = formatAuthError(err);
      setLoading(false);
      setErrorMsg(formatted.message);
    }
  };

  const handleMagicLinkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    const cleanEmail = magicEmailInput.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg('Please enter a valid email address for your passwordless link.');
      return;
    }
    setLoading(true);
    try {
      await sendPasswordlessSignInLink(cleanEmail);
      setLoading(false);
      setInfoMsg(
        `Instant sign-in link sent to ${cleanEmail}. Open that link in this browser to sign in.`
      );
    } catch (err) {
      const formatted = formatAuthError(err);
      setLoading(false);
      setErrorMsg(formatted.message);
    }
  };

  const handleSendPhoneCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const stripped = phoneLocal.replace(/[\s()-]/g, '').replace(/^0+/, '');
    if (!/^\d{6,14}$/.test(stripped)) {
      setErrorMsg('Enter a valid mobile number without spaces or special symbols.');
      return;
    }
    const fullPhone = `${dialCode}${stripped}`;
    setLoading(true);
    try {
      const confirmation = await requestPhoneOtpCode(fullPhone, 'afro-phone-recaptcha');
      setPhoneConfirmation(confirmation);
      setLoading(false);
      setInfoMsg(`6-digit verification code sent via SMS to ${fullPhone}.`);
    } catch (err) {
      const formatted = formatAuthError(err);
      setLoading(false);
      setErrorMsg(formatted.message);
    }
  };

  const handleVerifyPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneConfirmation) return;
    setErrorMsg(null);
    const cleanOtp = otpCode.trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      setErrorMsg('Enter the 6-digit SMS code sent to your phone.');
      return;
    }
    setLoading(true);
    try {
      await phoneConfirmation.confirm(cleanOtp);
      setLoading(false);
      onSuccess();
      onClose();
    } catch (err) {
      const formatted = formatAuthError(err);
      setLoading(false);
      setErrorMsg(formatted.message);
    }
  };

  const handleCopyHost = async () => {
    if (!currentHost) return;
    try {
      await navigator.clipboard.writeText(currentHost);
      setCopiedHost(true);
      setTimeout(() => setCopiedHost(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-white text-[#161823] overflow-y-auto flex flex-col justify-between select-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="afro-signin-title"
    >
      {/* Subtle Peripheral Matrix Texture Layer */}
      <div
        className="pointer-events-none fixed inset-0 overflow-hidden"
        aria-hidden="true"
      >
        <div className="absolute inset-x-0 top-0 h-[44vh] flex flex-col justify-between py-4 px-3 opacity-35 font-mono text-[10px] sm:text-xs tracking-[0.55em] text-[#D7D4CD] whitespace-nowrap overflow-hidden">
          {GLYPH_MATRIX_ROWS.map((row, idx) => (
            <div key={`top-${idx}`} className="text-center">
              {row} · {row}
            </div>
          ))}
        </div>
        <div className="absolute inset-x-0 bottom-0 h-[36vh] flex flex-col justify-between py-4 px-3 opacity-35 font-mono text-[10px] sm:text-xs tracking-[0.55em] text-[#D7D4CD] whitespace-nowrap overflow-hidden">
          {GLYPH_MATRIX_ROWS.slice()
            .reverse()
            .map((row, idx) => (
              <div key={`bot-${idx}`} className="text-center">
                {row} · {row}
              </div>
            ))}
        </div>
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 48%, rgba(255,255,255,0.98) 0%, rgba(255,255,255,0.94) 42%, rgba(255,255,255,0.55) 100%)',
          }}
        />
      </div>

      {/* Top Full-Page Brand Header */}
      <header className="relative z-10 w-full px-4 sm:px-7 pt-4 sm:pt-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <BrandLogo size="sm" className="rounded-lg shadow-2xs" />
          <span className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#161823]">
            Afro Digitals
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign in page"
          className="min-h-[40px] min-w-[40px] px-3 rounded-full bg-[#F4F4F6] hover:bg-[#EAEAEE] text-[#161823] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <X className="w-4 h-4" />
          <span className="hidden sm:inline">Close</span>
        </button>
      </header>

      {/* Centered Vertical Focal Stack */}
      <main className="relative z-10 w-full max-w-[392px] mx-auto px-5 py-6 flex flex-col items-center">
        {/* Centered Sculptural Emblem */}
        <div className="mb-5">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-b from-[#FAF6F1] to-white border border-[#EAE4DB] shadow-md flex items-center justify-center">
            <BrandLogo size="lg" className="rounded-xl shadow-xs" />
          </div>
        </div>

        {/* Centered 2-Line Brand Headline */}
        <div className="text-center space-y-0.5 mb-7">
          <h1
            id="afro-signin-title"
            className="text-[26px] sm:text-[30px] font-semibold text-[#111111] tracking-tight leading-[1.2]"
          >
            Craft &amp; collect
          </h1>
          <p className="text-[26px] sm:text-[30px] font-semibold tracking-tight leading-[1.2] bg-gradient-to-r from-[#F1641E] via-[#EA580C] to-[#1F5E45] bg-clip-text text-transparent">
            Sell your digital craft
          </p>
          {contextMessage && (
            <p className="pt-2 text-xs text-[#6B6B73] max-w-[300px] mx-auto leading-relaxed">
              {contextMessage}
            </p>
          )}
        </div>

        {/* Feedback Banners */}
        {infoMsg && (
          <div className="w-full mb-4 p-3.5 rounded-2xl bg-[#EAF7F4] border border-[#1F5E45]/25 flex items-start gap-2 text-xs text-[#0B6E5C]">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{infoMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="w-full mb-4 p-3.5 rounded-2xl bg-red-50 border border-red-200 space-y-2 text-xs text-red-800">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
            {isPopupBlocked && (
              <button
                type="button"
                onClick={handleRedirectFallback}
                disabled={loading}
                className="w-full py-2 px-3 rounded-xl bg-white border border-red-200 text-xs font-semibold text-[#161823] hover:border-[#161823] transition-colors cursor-pointer"
              >
                Continue with full-page redirect instead
              </button>
            )}
            {isUnauthorizedDomain && currentHost && (
              <div className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-xl border border-red-200">
                <span className="font-mono text-[11px] truncate text-[#161823]">
                  {currentHost}
                </span>
                <button
                  type="button"
                  onClick={handleCopyHost}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#F1641E] shrink-0 cursor-pointer"
                >
                  {copiedHost ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedHost ? 'Copied' : 'Copy host'}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* PRIMARY SCREEN MENU */}
        {mode === 'menu' && (
          <div className="w-full space-y-3.5">
            {/* Primary Dark Google CTA Pill */}
            <button
              type="button"
              disabled={loading}
              onClick={() => handleOAuthSignIn(googleProvider, 'Google')}
              className="w-full h-[52px] px-5 rounded-full bg-[#1C1C1F] hover:bg-black disabled:opacity-60 text-white text-[15px] font-semibold transition-all flex items-center justify-center gap-3 shadow-xs active:scale-[0.99] cursor-pointer whitespace-nowrap"
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                />
              </svg>
              <span>
                {loading && activeProviderLabel === 'Google'
                  ? 'Connecting to Google...'
                  : 'Continue with Google'}
              </span>
            </button>

            {/* 3-Column Social Provider Pill Row (GitHub, Apple, Facebook) */}
            <div className="grid grid-cols-3 gap-3 w-full">
              <button
                type="button"
                disabled={loading}
                onClick={() => handleOAuthSignIn(githubProvider, 'GitHub')}
                aria-label="Continue with GitHub"
                className="h-[48px] rounded-full bg-[#ECECEF] hover:bg-[#E2E2E7] disabled:opacity-60 text-[#161823] flex items-center justify-center transition-colors cursor-pointer"
              >
                <svg viewBox="0 0 24 24" className="w-[22px] h-[22px] fill-current" aria-hidden="true">
                  <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
                </svg>
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={() => handleOAuthSignIn(appleProvider, 'Apple')}
                aria-label="Continue with Apple"
                className="h-[48px] rounded-full bg-[#ECECEF] hover:bg-[#E2E2E7] disabled:opacity-60 text-[#161823] flex items-center justify-center transition-colors cursor-pointer"
              >
                <svg viewBox="0 0 24 24" className="w-[21px] h-[21px] fill-current" aria-hidden="true">
                  <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09l.01-.01zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" />
                </svg>
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={() => handleOAuthSignIn(facebookProvider, 'Facebook')}
                aria-label="Continue with Facebook"
                className="h-[48px] rounded-full bg-[#ECECEF] hover:bg-[#E2E2E7] disabled:opacity-60 text-[#161823] flex items-center justify-center transition-colors cursor-pointer"
              >
                <svg viewBox="0 0 24 24" className="w-[21px] h-[21px] fill-current" aria-hidden="true">
                  <path d="M12 2.04c-5.5 0-10 4.49-10 10.02 0 5 3.66 9.15 8.44 9.9v-7H7.9v-2.9h2.54V9.85c0-2.51 1.49-3.89 3.78-3.89 1.09 0 2.23.19 2.23.19v2.47h-1.26c-1.24 0-1.63.77-1.63 1.56v1.88h2.78l-.45 2.9h-2.33v7a10 10 0 0 0 8.44-9.9c0-5.53-4.5-10.02-10-10.02z" />
                </svg>
              </button>
            </div>

            {/* Dashed OR Divider */}
            <div className="flex items-center gap-3 w-full py-1.5" aria-hidden="true">
              <div className="flex-1 border-t border-dashed border-[#D6D6DC]" />
              <span className="text-[12px] font-medium tracking-wider text-[#8A8B91]">OR</span>
              <div className="flex-1 border-t border-dashed border-[#D6D6DC]" />
            </div>

            {/* Email Full-Width Soft Pill */}
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                setErrorMsg(null);
                setInfoMsg(null);
                setEmailTab('signin');
                setMode('email');
              }}
              className="w-full h-[52px] px-5 rounded-full bg-[#ECECEF] hover:bg-[#E2E2E7] text-[#161823] text-[15px] font-medium transition-colors flex items-center justify-center gap-3 cursor-pointer whitespace-nowrap"
            >
              <Mail className="w-[18px] h-[18px] text-[#595962] shrink-0" />
              <span>Continue with Email</span>
            </button>

            {/* Phone Full-Width Soft Pill */}
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                setErrorMsg(null);
                setInfoMsg(null);
                setPhoneConfirmation(null);
                setOtpCode('');
                setMode('phone');
              }}
              className="w-full h-[52px] px-5 rounded-full bg-[#ECECEF] hover:bg-[#E2E2E7] text-[#161823] text-[15px] font-medium transition-colors flex items-center justify-center gap-3 cursor-pointer whitespace-nowrap"
            >
              <Smartphone className="w-[18px] h-[18px] text-[#595962] shrink-0" />
              <span>Continue with Phone</span>
            </button>

            {/* Extra Sign-Up & Sign-In Choices Row */}
            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  setErrorMsg(null);
                  setInfoMsg(null);
                  setEmailTab('signup');
                  setMode('email');
                }}
                className="h-[40px] px-2 rounded-full border border-[#E4E4EA] bg-white hover:bg-[#F7F7FA] text-[12px] font-medium text-[#161823] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#F1641E] shrink-0" />
                <span>Sign up</span>
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  setErrorMsg(null);
                  setInfoMsg(null);
                  setMode('magic_link');
                }}
                className="h-[40px] px-2 rounded-full border border-[#E4E4EA] bg-white hover:bg-[#F7F7FA] text-[12px] font-medium text-[#161823] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Link2 className="w-3.5 h-3.5 text-[#1F5E45] shrink-0" />
                <span>Magic link</span>
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={() => handleOAuthSignIn(microsoftProvider, 'Microsoft')}
                className="h-[40px] px-2 rounded-full border border-[#E4E4EA] bg-white hover:bg-[#F7F7FA] text-[12px] font-medium text-[#161823] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <svg viewBox="0 0 21 21" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
                  <rect x="1" y="1" width="9" height="9" fill="#F25022" />
                  <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
                  <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
                  <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
                </svg>
                <span>Microsoft</span>
              </button>
            </div>
          </div>
        )}

        {/* EMAIL SIGN IN / CREATE ACCOUNT / PASSWORD RESET VIEW */}
        {mode === 'email' && (
          <div className="w-full space-y-4">
            <button
              type="button"
              onClick={() => {
                setMode('menu');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#595962] hover:text-[#161823] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All sign-in choices</span>
            </button>

            <div className="grid grid-cols-3 gap-1 p-1 rounded-full bg-[#ECECEF] text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setEmailTab('signin');
                  setErrorMsg(null);
                }}
                className={`py-2 rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  emailTab === 'signin' ? 'bg-white text-[#161823] shadow-2xs' : 'text-[#595962]'
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmailTab('signup');
                  setErrorMsg(null);
                }}
                className={`py-2 rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  emailTab === 'signup' ? 'bg-white text-[#161823] shadow-2xs' : 'text-[#595962]'
                }`}
              >
                Create account
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmailTab('reset');
                  setErrorMsg(null);
                }}
                className={`py-2 rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  emailTab === 'reset' ? 'bg-white text-[#161823] shadow-2xs' : 'text-[#595962]'
                }`}
              >
                Reset
              </button>
            </div>

            <form onSubmit={handleEmailAuthSubmit} className="space-y-3">
              <input
                type="email"
                required
                autoFocus
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-[48px] px-4 rounded-2xl border border-[#DCDCE2] bg-[#FAFAFC] focus:bg-white text-sm text-[#161823] focus:outline-none focus:border-[#161823]"
              />

              {emailTab !== 'reset' && (
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Password (min 6 characters)"
                    className="w-full h-[48px] pl-4 pr-11 rounded-2xl border border-[#DCDCE2] bg-[#FAFAFC] focus:bg-white text-sm text-[#161823] focus:outline-none focus:border-[#161823]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-[#75767B] hover:text-[#161823] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full h-[52px] px-5 rounded-full bg-[#1C1C1F] hover:bg-black disabled:opacity-60 text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                <span>
                  {loading
                    ? 'Please wait...'
                    : emailTab === 'reset'
                    ? 'Send reset email'
                    : emailTab === 'signup'
                    ? 'Create Afro Digitals account'
                    : 'Sign in with Email'}
                </span>
              </button>
            </form>
          </div>
        )}

        {/* PASSWORDLESS EMAIL MAGIC LINK VIEW */}
        {mode === 'magic_link' && (
          <div className="w-full space-y-4">
            <button
              type="button"
              onClick={() => {
                setMode('menu');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#595962] hover:text-[#161823] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All sign-in choices</span>
            </button>

            <div className="space-y-1">
              <h2 className="text-base font-semibold text-[#161823]">Passwordless Email Link</h2>
              <p className="text-xs text-[#6B6B73] leading-relaxed">
                Receive a one-tap sign-in link in your inbox — no password needed.
              </p>
            </div>

            <form onSubmit={handleMagicLinkSubmit} className="space-y-3">
              <input
                type="email"
                required
                autoFocus
                value={magicEmailInput}
                onChange={(e) => setMagicEmailInput(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-[48px] px-4 rounded-2xl border border-[#DCDCE2] bg-[#FAFAFC] focus:bg-white text-sm text-[#161823] focus:outline-none focus:border-[#161823]"
              />
              <button
                type="submit"
                disabled={loading}
                className="w-full h-[52px] px-5 rounded-full bg-[#1C1C1F] hover:bg-black disabled:opacity-60 text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Link2 className="w-4 h-4" />
                <span>{loading ? 'Sending link...' : 'Send Instant Sign-In Link'}</span>
              </button>
            </form>
          </div>
        )}

        {/* PHONE SMS OTP VIEW */}
        {mode === 'phone' && (
          <div className="w-full space-y-4">
            <button
              type="button"
              onClick={() => {
                setMode('menu');
                setPhoneConfirmation(null);
                setOtpCode('');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#595962] hover:text-[#161823] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All sign-in choices</span>
            </button>

            <div className="space-y-1">
              <h2 className="text-base font-semibold text-[#161823]">
                {phoneConfirmation ? 'Enter 6-digit SMS code' : 'Continue with Phone'}
              </h2>
              <p className="text-xs text-[#6B6B73]">
                {phoneConfirmation
                  ? 'Enter the verification code sent to your mobile device.'
                  : 'We will send a quick one-time SMS code to verify your number.'}
              </p>
            </div>

            {!phoneConfirmation ? (
              <form onSubmit={handleSendPhoneCode} className="space-y-3">
                <div className="flex gap-2">
                  <select
                    value={dialCode}
                    onChange={(e) => setDialCode(e.target.value)}
                    aria-label="Country dialing code"
                    className="h-[48px] px-3 rounded-2xl border border-[#DCDCE2] bg-[#FAFAFC] text-xs font-semibold text-[#161823] focus:outline-none focus:border-[#161823]"
                  >
                    {COUNTRY_DIAL_CODES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="tel"
                    required
                    autoFocus
                    value={phoneLocal}
                    onChange={(e) => setPhoneLocal(e.target.value)}
                    placeholder="82 123 4567"
                    className="flex-1 h-[48px] px-4 rounded-2xl border border-[#DCDCE2] bg-[#FAFAFC] focus:bg-white text-sm text-[#161823] tabular-nums focus:outline-none focus:border-[#161823]"
                  />
                </div>
                <div id="afro-phone-recaptcha" />
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-[52px] px-5 rounded-full bg-[#1C1C1F] hover:bg-black disabled:opacity-60 text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Smartphone className="w-4 h-4" />
                  <span>{loading ? 'Sending SMS code...' : 'Send Verification Code'}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyPhoneOtp} className="space-y-3">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  autoFocus
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="6-digit code"
                  className="w-full h-[50px] px-4 rounded-2xl border border-[#DCDCE2] bg-[#FAFAFC] focus:bg-white text-center text-lg font-bold tracking-[0.35em] text-[#161823] tabular-nums focus:outline-none focus:border-[#161823]"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-[52px] px-5 rounded-full bg-[#1C1C1F] hover:bg-black disabled:opacity-60 text-white text-[15px] font-semibold cursor-pointer"
                >
                  {loading ? 'Verifying...' : 'Verify & Continue'}
                </button>
              </form>
            )}
          </div>
        )}
      </main>

      {/* Bottom Legal Footer */}
      <footer className="relative z-10 w-full px-6 pb-6 pt-3 text-center">
        <p className="text-[12px] text-[#75767B] leading-relaxed max-w-[280px] mx-auto">
          By continuing, you agree to our{' '}
          <button
            type="button"
            onClick={() => setLegalDoc('terms')}
            className="text-[#161823] underline underline-offset-2 hover:text-[#F1641E] cursor-pointer font-medium"
          >
            Terms of Service
          </button>{' '}
          and{' '}
          <button
            type="button"
            onClick={() => setLegalDoc('privacy')}
            className="text-[#161823] underline underline-offset-2 hover:text-[#F1641E] cursor-pointer font-medium"
          >
            Privacy Policy
          </button>
          .
        </p>
      </footer>

      {/* In-Page Legal Policy Modal */}
      {legalDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
          onClick={() => setLegalDoc(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-3xl border border-[#E6E3DC] shadow-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-xl font-semibold text-[#161823]">
                {legalDoc === 'terms' ? 'Afro Digitals Terms of Service' : 'Afro Digitals Privacy Policy'}
              </h3>
              <button
                type="button"
                onClick={() => setLegalDoc(null)}
                aria-label="Close document"
                className="p-2 rounded-full hover:bg-[#F4F4F6] text-[#595962] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs text-[#4A4A4A] space-y-2.5 leading-relaxed">
              {legalDoc === 'terms' ? (
                <>
                  <p>
                    Creators retain full copyright and ownership of their digital prints, brushes,
                    fonts, templates, beats, and creative services sold on Afro Digitals.
                  </p>
                  <p>
                    Afro Digitals applies a transparent 1% marketplace commission on completed sales,
                    leaving 99% to the studio owner settled via Yoco and linked local banks.
                  </p>
                  <p>
                    Buyers receive instant download access under the Personal, Commercial, or
                    Extended license tier chosen at checkout.
                  </p>
                </>
              ) : (
                <>
                  <p>
                    Your Afro Digitals account, saved items, orders, and creator listings are synced
                    under authenticated cloud ownership rules.
                  </p>
                  <p>
                    Bank account entries are masked to their last 4 digits, and digital deliverables
                    use time-limited signed access links reserved strictly for verified buyers.
                  </p>
                  <p>
                    You can export an account backup or manage alert permissions anytime inside Settings.
                  </p>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => setLegalDoc(null)}
              className="w-full py-2.5 rounded-full bg-[#1C1C1F] text-white text-xs font-semibold cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
