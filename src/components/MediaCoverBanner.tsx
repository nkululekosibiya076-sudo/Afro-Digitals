import React, { useEffect, useRef, useState } from 'react';
import {
  BadgeCheck,
  Camera,
  Check,
  ChevronLeft,
  Eye,
  Film,
  ImagePlus,
  MoreHorizontal,
  Share2,
  Store,
  UserPlus,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ArtworkTheme } from '../types/marketplace';
import { ArtworkPreview } from './ArtworkPreview';
import { BrandLogo } from './BrandLogo';

interface MediaCoverBannerProps {
  title: string;
  subtitle?: string;
  metaLine?: string;
  verified?: boolean;
  coverMediaUrl?: string;
  coverMediaType?: 'image' | 'video' | '';
  coverPosterUrl?: string;
  fallbackPattern?: ArtworkTheme;
  avatarUrl?: string;
  isOwner: boolean;
  isFollowing?: boolean;
  copiedShare?: boolean;
  primaryOwnerLabel?: string;
  onPrimaryOwnerAction?: () => void;
  onFollowToggle?: () => void;
  onBack: () => void;
  onShare: () => void;
  onEditCover?: () => void;
  onAvatarFileSelected?: (file: File) => void;
  extraMenuActions?: {
    label: string;
    icon?: React.ComponentType<{ className?: string }>;
    onClick: () => void;
  }[];
  secondaryAction?: React.ReactNode;
}

export const MediaCoverBanner: React.FC<MediaCoverBannerProps> = ({
  title,
  subtitle,
  metaLine,
  verified = false,
  coverMediaUrl,
  coverMediaType,
  coverPosterUrl,
  fallbackPattern = 'adinkra_poster',
  avatarUrl,
  isOwner,
  isFollowing = false,
  copiedShare = false,
  primaryOwnerLabel = 'Edit profile',
  onPrimaryOwnerAction,
  onFollowToggle,
  onBack,
  onShare,
  onEditCover,
  onAvatarFileSelected,
  extraMenuActions = [],
  secondaryAction,
}) => {
  const [muted, setMuted] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);

  const menuRef = useRef<HTMLDivElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setVideoFailed(false);
  }, [coverMediaUrl, coverMediaType]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const isVideo = Boolean(coverMediaUrl && coverMediaType === 'video' && !videoFailed);

  return (
    <div className="bg-white border-b sm:border border-[#E5E5E5] sm:rounded-2xl overflow-visible shadow-[0_2px_12px_rgba(34,34,34,0.04)]">
      {/* Top Full-Bleed Cover Media (Photo or Looping Video — TikTok / Etsy Studio Canvas) */}
      <div className="relative h-48 sm:h-60 md:h-64 bg-[#EFE8DC] sm:rounded-t-2xl overflow-hidden">
        {isVideo ? (
          <video
            src={coverMediaUrl}
            poster={coverPosterUrl || undefined}
            autoPlay
            loop
            muted={muted}
            playsInline
            onError={() => setVideoFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : coverMediaUrl ? (
          <img
            src={coverMediaUrl}
            alt={`${title} cover`}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        ) : (
          <ArtworkPreview
            artworkTheme={fallbackPattern}
            title={title}
            className="w-full h-full"
          />
        )}

        {/* Measured Contrast Scrims for Floating Controls */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/40 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/35 to-transparent" />

        {/* Top-Left Floating Circular Back Button (<) */}
        <button
          type="button"
          onClick={onBack}
          aria-label="Go back"
          className="absolute top-3.5 left-3.5 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-[#222222] shadow-sm backdrop-blur-sm flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        {/* Top-Right Floating Controls: Video Audio / Owner Cover Edit / More (•••) */}
        <div className="absolute top-3.5 right-3.5 flex items-center gap-2" ref={menuRef}>
          {isOwner && onEditCover && (
            <button
              type="button"
              onClick={onEditCover}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/60 hover:bg-black/80 text-white text-xs font-semibold backdrop-blur-sm transition-colors cursor-pointer"
            >
              {isVideo ? <Film className="w-3.5 h-3.5" /> : <ImagePlus className="w-3.5 h-3.5" />}
              <span>{coverMediaUrl ? 'Edit Cover' : 'Add Photo / Video'}</span>
            </button>
          )}

          {isVideo && (
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? 'Unmute cover video' : 'Mute cover video'}
              className="w-9 h-9 rounded-full bg-white/90 hover:bg-white text-[#222222] shadow-sm backdrop-blur-sm flex items-center justify-center transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          )}

          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="More options"
              aria-expanded={menuOpen}
              className="w-9 h-9 rounded-full bg-white/90 hover:bg-white text-[#222222] shadow-sm backdrop-blur-sm flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
            >
              <MoreHorizontal className="w-5 h-5" />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-full mt-2 w-56 bg-white border border-[#E5E5E5] rounded-2xl shadow-xl py-1.5 z-40"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onShare();
                  }}
                  className="w-full px-4 py-2.5 text-left text-xs font-semibold text-[#222222] hover:bg-[#F7F7F7] flex items-center gap-2.5 cursor-pointer"
                >
                  {copiedShare ? (
                    <Check className="w-4 h-4 text-[#1F5E45]" />
                  ) : (
                    <Share2 className="w-4 h-4 text-[#F1641E]" />
                  )}
                  <span>{copiedShare ? 'Link Copied' : 'Share Link'}</span>
                </button>

                {isOwner && onEditCover && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onEditCover();
                    }}
                    className="w-full px-4 py-2.5 text-left text-xs font-semibold text-[#222222] hover:bg-[#F7F7F7] flex items-center gap-2.5 cursor-pointer"
                  >
                    <Film className="w-4 h-4 text-[#F1641E]" />
                    <span>Upload Cover Image / Video</span>
                  </button>
                )}

                {extraMenuActions.map((action) => {
                  const Icon = action.icon ?? (action.label.includes('Visitor') ? Eye : Store);
                  return (
                    <button
                      key={action.label}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        action.onClick();
                      }}
                      className="w-full px-4 py-2.5 text-left text-xs font-semibold text-[#222222] hover:bg-[#F7F7F7] flex items-center gap-2.5 cursor-pointer"
                    >
                      <Icon className="w-4 h-4 text-[#595959]" />
                      <span>{action.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Overlapping Circular Avatar + Title + Right Pill Action + Tagline */}
      <div className="px-4 sm:px-6 pb-5">
        <div className="flex items-end justify-between gap-3">
          {/* Overlapping Circular Avatar */}
          <div className="relative -mt-11 sm:-mt-12 shrink-0">
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full overflow-hidden border-4 border-white bg-[#FAF3E8] shadow-md flex items-center justify-center">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : title ? (
                <span className="font-display text-2xl sm:text-3xl font-bold text-[#F1641E]">
                  {title.charAt(0).toUpperCase()}
                </span>
              ) : (
                <BrandLogo size="xl" className="!w-full !h-full rounded-full" />
              )}
            </div>

            {isOwner && onAvatarFileSelected && (
              <>
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) onAvatarFileSelected(file);
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  aria-label="Upload avatar photo"
                  className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-[#222222] hover:bg-[#F1641E] text-white border-2 border-white flex items-center justify-center shadow-sm transition-colors cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>

          {/* Right-Aligned Primary Pill CTA matching TikTok/SkylineDreamer header geometry */}
          <div className="flex items-center gap-2 pt-3 flex-wrap justify-end">
            {isOwner && onPrimaryOwnerAction ? (
              <button
                type="button"
                onClick={onPrimaryOwnerAction}
                className="px-4 sm:px-5 py-2 rounded-full bg-[#F1F1F2] hover:bg-[#E7E7E9] text-[#222222] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                {primaryOwnerLabel}
              </button>
            ) : (
              onFollowToggle && (
                <button
                  type="button"
                  onClick={onFollowToggle}
                  className={`inline-flex items-center gap-1.5 px-5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    isFollowing
                      ? 'bg-[#F1F1F2] text-[#222222] hover:bg-[#E7E7E9]'
                      : 'bg-[#E85B38] hover:bg-[#D9531E] text-white'
                  }`}
                >
                  {!isFollowing && <UserPlus className="w-3.5 h-3.5" />}
                  <span>{isFollowing ? 'Following' : 'Follow'}</span>
                </button>
              )
            )}
            {secondaryAction}
          </div>
        </div>

        {/* Display Name + Tagline + Clean Metadata */}
        <div className="mt-3 space-y-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <h1 className="font-display text-2xl sm:text-[28px] font-bold text-[#222222] leading-tight tracking-tight [text-wrap:balance]">
              {title}
            </h1>
            {verified && (
              <BadgeCheck className="w-5 h-5 text-[#1F5E45] shrink-0" aria-label="Verified Studio" />
            )}
          </div>

          {subtitle && (
            <p className="text-[14px] text-[#595959] italic leading-relaxed max-w-2xl">
              {subtitle}
            </p>
          )}

          {metaLine && (
            <p className="text-xs text-[#595959] pt-0.5 tabular-nums">{metaLine}</p>
          )}
        </div>
      </div>
    </div>
  );
};
