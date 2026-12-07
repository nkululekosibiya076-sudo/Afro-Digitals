import React, { useState } from 'react';
import { ChevronRight, Download, Plus, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'drawer-row' | 'settings-row' | 'pill';
  onAfterAction?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'pill',
  onAfterAction,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  // Only show when app isn't already installed and either Chrome/Android prompt or iOS Safari is detected
  if (isInstalled || (!isInstallable && !isIOS)) {
    return null;
  }

  const handleTrigger = async () => {
    if (isIOS && !isInstallable) {
      setShowIOSGuide(true);
      return;
    }
    const accepted = await install();
    if (accepted && onAfterAction) {
      onAfterAction();
    }
  };

  return (
    <>
      {variant === 'settings-row' ? (
        <div className="relative">
          <div className="ml-[48px] border-t border-[#F0F0F3]" aria-hidden="true" />
          <button
            type="button"
            onClick={() => void handleTrigger()}
            className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#FAFAFC] active:bg-[#F3F3F6] text-left transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <Smartphone className="w-[19px] h-[19px] text-[#161823] shrink-0" />
              <span className="text-[15px] font-normal text-[#161823] truncate">
                Install mobile app
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[13px] text-[#8A8B91]">
                {isIOS ? 'Home screen' : 'Get app'}
              </span>
              <ChevronRight className="w-4 h-4 text-[#B0B1B8]" />
            </div>
          </button>
        </div>
      ) : variant === 'drawer-row' ? (
        <button
          type="button"
          onClick={() => void handleTrigger()}
          className="w-full min-h-[54px] flex items-center justify-between gap-3 px-4 py-3 hover:bg-[#FAF9F7] text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-[#FAF3E8] text-[#F1641E] flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <span className="text-sm font-semibold text-[#222222] block">
                Install Afro Digitals App
              </span>
              <span className="text-[11px] text-[#595959] block">
                {isIOS
                  ? 'Add to iPhone Home Screen for alerts'
                  : 'One-tap access & lock-screen alerts'}
              </span>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#767676] shrink-0" />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleTrigger()}
          className="inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-full bg-[#222222] hover:bg-black text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-[#F1641E]" />
          <span>{isIOS ? 'Add to Home Screen' : 'Install App'}</span>
        </button>
      )}

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Add Afro Digitals to iPhone Home Screen"
        >
          <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-xl font-semibold text-[#222222]">
                  Install on iPhone or iPad
                </h3>
                <p className="text-xs text-[#595959] mt-1">
                  Apple requires adding Afro Digitals to your Home Screen to unlock background lock-screen push notifications.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Close instructions"
                className="min-w-[40px] min-h-[40px] rounded-full hover:bg-[#F4F4F4] flex items-center justify-center text-[#595959] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ol className="space-y-3 text-sm text-[#222222]">
              <li className="flex items-center gap-3 p-3 rounded-2xl bg-[#FAF8F5] border border-[#EFECE6]">
                <span className="w-7 h-7 rounded-full bg-[#F1641E] text-white text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                  1
                </span>
                <span className="flex items-center gap-1.5 flex-wrap">
                  Tap <Share className="w-4 h-4 text-[#F1641E] inline shrink-0" />
                  <strong>Share</strong> in Safari&apos;s bottom bar.
                </span>
              </li>
              <li className="flex items-center gap-3 p-3 rounded-2xl bg-[#FAF8F5] border border-[#EFECE6]">
                <span className="w-7 h-7 rounded-full bg-[#F1641E] text-white text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                  2
                </span>
                <span className="flex items-center gap-1.5 flex-wrap">
                  Choose <Plus className="w-4 h-4 text-[#222222] inline shrink-0" />
                  <strong>Add to Home Screen</strong>.
                </span>
              </li>
              <li className="flex items-center gap-3 p-3 rounded-2xl bg-[#FAF8F5] border border-[#EFECE6]">
                <span className="w-7 h-7 rounded-full bg-[#1F5E45] text-white text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                  3
                </span>
                <span>
                  Open <strong>AfroDigitals</strong> from your Home Screen and tap <strong>Turn On Alerts</strong>.
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => {
                setShowIOSGuide(false);
                onAfterAction?.();
              }}
              className="w-full min-h-[44px] rounded-full bg-[#222222] hover:bg-black text-white text-sm font-semibold cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
