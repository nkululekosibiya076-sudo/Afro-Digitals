import React from 'react';

export interface CreatorStickerDef {
  id: string;
  label: string;
  bg: string;
  accent: string;
}

export const CREATOR_STICKERS: CreatorStickerDef[] = [
  { id: 'sticker_love_art', label: 'Love This!', bg: '#FFF0EC', accent: '#FE2C55' },
  { id: 'sticker_fire_drop', label: 'Fresh Drop', bg: '#FFF3E8', accent: '#F1641E' },
  { id: 'sticker_chef_kiss', label: 'Pure Craft', bg: '#F7F1FF', accent: '#6F42C1' },
  { id: 'sticker_wishlist', label: 'On My List', bg: '#EAF6F0', accent: '#1F5E45' },
  { id: 'sticker_instant_dl', label: 'Grabbed It', bg: '#EFF6FF', accent: '#2563EB' },
  { id: 'sticker_african_sun', label: 'Golden Glow', bg: '#FEF9C3', accent: '#D97706' },
  { id: 'sticker_palette', label: 'Color Magic', bg: '#FDF2F8', accent: '#DB2777' },
  { id: 'sticker_thank_you', label: 'Thank You!', bg: '#F3F4F6', accent: '#222222' },
];

export const QUICK_EMOJIS = ['🔥', '❤️', '✨', '🎨', '😍', '👏', '💯', '🛍️', '🙌', '🧡'];

export const CreatorStickerArt: React.FC<{
  stickerId: string;
  size?: 'sm' | 'md' | 'lg';
}> = ({ stickerId, size = 'md' }) => {
  const def = CREATOR_STICKERS.find((s) => s.id === stickerId) ?? CREATOR_STICKERS[0];
  const dims =
    size === 'sm' ? 'w-11 h-11' : size === 'lg' ? 'w-20 h-20' : 'w-16 h-16';

  return (
    <div
      className={`${dims} rounded-2xl flex flex-col items-center justify-center p-1.5 border border-black/8 shadow-xs select-none shrink-0`}
      style={{ backgroundColor: def.bg }}
      aria-label={def.label}
      title={def.label}
    >
      <svg viewBox="0 0 64 46" className="w-full h-[68%]" aria-hidden="true">
        {def.id === 'sticker_love_art' && (
          <>
            <path
              d="M32 40C32 40 12 27.5 12 15.5C12 9.7 16.5 5.5 22 5.5C26 5.5 29.4 7.7 32 11C34.6 7.7 38 5.5 42 5.5C47.5 5.5 52 9.7 52 15.5C52 27.5 32 40 32 40Z"
              fill={def.accent}
            />
            <circle cx="24" cy="18" r="2.2" fill="#FFFFFF" />
            <circle cx="40" cy="18" r="2.2" fill="#FFFFFF" />
            <path
              d="M26 24.5C27.5 27 36.5 27 38 24.5"
              stroke="#FFFFFF"
              strokeWidth="2.5"
              strokeLinecap="round"
              fill="none"
            />
            <path d="M51 7L53 11L57 12L53 13.5L51 17L49.5 13.5L46 12L49.5 11Z" fill="#FBBF24" />
          </>
        )}
        {def.id === 'sticker_fire_drop' && (
          <>
            <path
              d="M33 4C36 12 46 16 46 28C46 36.5 39.8 42 32 42C24.2 42 18 36.5 18 28C18 21.5 22 17 25 14C25 19 28 21 30 18C29 12 31 7 33 4Z"
              fill="#F1641E"
            />
            <path
              d="M32 21C35 25 38 28 38 33C38 36.8 35.3 39.5 32 39.5C28.7 39.5 26 36.8 26 33C26 28 29 24.5 32 21Z"
              fill="#FDE047"
            />
          </>
        )}
        {def.id === 'sticker_chef_kiss' && (
          <>
            <circle cx="32" cy="23" r="17" fill="#DDD6FE" stroke={def.accent} strokeWidth="2.5" />
            <path
              d="M25 21C25 19.5 27.5 19.5 28 21"
              stroke="#222222"
              strokeWidth="2.4"
              strokeLinecap="round"
              fill="none"
            />
            <path
              d="M36 21C36.5 19.5 39 19.5 39 21"
              stroke="#222222"
              strokeWidth="2.4"
              strokeLinecap="round"
              fill="none"
            />
            <path
              d="M26 28C28.5 31.5 35.5 31.5 38 28"
              stroke="#222222"
              strokeWidth="2.4"
              strokeLinecap="round"
              fill="none"
            />
            <path d="M49 9L51 13L55 14L51 15.5L49 19L47 15.5L43 14L47 13Z" fill={def.accent} />
          </>
        )}
        {def.id === 'sticker_wishlist' && (
          <>
            <path
              d="M20 7H44C45.6 7 47 8.4 47 10V40L32 32L17 40V10C17 8.4 18.4 7 20 7Z"
              fill={def.accent}
            />
            <path
              d="M32 14L34.2 19L39.5 19.5L35.4 23L36.7 28.2L32 25.3L27.3 28.2L28.6 23L24.5 19.5L29.8 19Z"
              fill="#FDE047"
            />
          </>
        )}
        {def.id === 'sticker_instant_dl' && (
          <>
            <rect x="16" y="12" width="32" height="28" rx="6" fill={def.accent} />
            <path
              d="M24 12C24 7.5 27.6 5 32 5C36.4 5 40 7.5 40 12"
              stroke={def.accent}
              strokeWidth="3.2"
              fill="none"
            />
            <path
              d="M26 26L30.5 30.5L39 21"
              stroke="#FFFFFF"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </>
        )}
        {def.id === 'sticker_african_sun' && (
          <>
            <circle cx="32" cy="23" r="11" fill="#F59E0B" />
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
              <line
                key={deg}
                x1="32"
                y1="6"
                x2="32"
                y2="9.5"
                stroke="#D97706"
                strokeWidth="2.8"
                strokeLinecap="round"
                transform={`rotate(${deg} 32 23)`}
              />
            ))}
            <circle cx="28.5" cy="21.5" r="1.5" fill="#222222" />
            <circle cx="35.5" cy="21.5" r="1.5" fill="#222222" />
            <path
              d="M28.5 26C30 28 34 28 35.5 26"
              stroke="#222222"
              strokeWidth="2"
              strokeLinecap="round"
              fill="none"
            />
          </>
        )}
        {def.id === 'sticker_palette' && (
          <>
            <path
              d="M32 6C20 6 12 14.5 12 24C12 33 19.5 40 28 40C31 40 32.5 38 32.5 36C32.5 34.3 31 33 32.8 31.5C34.5 30.2 38 31 42 30.5C47.5 29.8 52 25.5 52 20.5C52 12 43.5 6 32 6Z"
              fill="#FBCFE8"
              stroke={def.accent}
              strokeWidth="2.2"
            />
            <circle cx="22" cy="19" r="3" fill="#F1641E" />
            <circle cx="30" cy="14" r="3" fill="#F59E0B" />
            <circle cx="40" cy="16" r="3" fill="#1F5E45" />
            <circle cx="23" cy="29" r="3.2" fill="#2563EB" />
          </>
        )}
        {def.id === 'sticker_thank_you' && (
          <>
            <rect x="11" y="8" width="42" height="28" rx="9" fill="#222222" />
            <path d="M25 35L21 43L32 36Z" fill="#222222" />
            <path
              d="M32 16C34 13.5 38 14 39.5 16.5C41 19 39 23 32 28.5C25 23 23 19 24.5 16.5C26 14 30 13.5 32 16Z"
              fill="#F1641E"
            />
          </>
        )}
      </svg>
      <span
        className="text-[9px] font-bold leading-none tracking-tight truncate max-w-full"
        style={{ color: def.accent }}
      >
        {def.label}
      </span>
    </div>
  );
};
