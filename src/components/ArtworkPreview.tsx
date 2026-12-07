import React, { useState } from 'react';
import { Palette } from 'lucide-react';
import { ArtworkTheme } from '../types/marketplace';

interface ArtworkPreviewProps {
  imageUrl?: string;
  artworkTheme?: ArtworkTheme;
  title: string;
  className?: string;
  variant?: 'main' | 'detail' | 'spec';
}

export const ArtworkPreview: React.FC<ArtworkPreviewProps> = ({
  imageUrl,
  artworkTheme = 'adinkra_poster',
  title,
  className = '',
  variant = 'main',
}) => {
  const [imgError, setImgError] = useState(false);

  if (imageUrl && !imgError && variant === 'main') {
    return (
      <img
        src={imageUrl}
        alt={title}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`w-full h-full object-cover ${className}`}
      />
    );
  }

  if (imageUrl && !imgError && variant === 'detail') {
    return (
      <div className={`relative w-full h-full overflow-hidden bg-[#F4EFE7] ${className}`}>
        <img
          src={imageUrl}
          alt={`${title} studio detail`}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover scale-125 object-center"
        />
      </div>
    );
  }

  return (
    <div className={`w-full h-full relative overflow-hidden ${className}`}>
      {renderBespokeArtwork(artworkTheme, title, variant)}
    </div>
  );
};

function renderBespokeArtwork(theme: ArtworkTheme, title: string, variant: 'main' | 'detail' | 'spec') {
  switch (theme) {
    case 'adinkra_poster':
      return (
        <div className="w-full h-full bg-[#EFE8DC] flex items-center justify-center p-5">
          <div className="w-full h-full bg-[#FCFAF7] border border-[#D7CFC2] shadow-sm flex flex-col justify-between p-4 relative overflow-hidden">
            <svg viewBox="0 0 240 160" className="w-full h-full" aria-hidden="true">
              <rect x="8" y="8" width="224" height="144" fill="#FAF6EF" stroke="#1C1917" strokeWidth="1.5" />
              <circle cx="80" cy="74" r="40" fill="#D9531E" />
              <circle cx="155" cy="74" r="36" fill="#22304A" />
              <path d="M80 34 L120 74 L80 114 L40 74 Z" fill="none" stroke="#FCFAF7" strokeWidth="2.5" />
              <path d="M130 50 L180 50 L155 98 Z" fill="#E6A943" />
              <line x1="24" y1="128" x2="216" y2="128" stroke="#1C1917" strokeWidth="1" />
              <text x="24" y="142" fontSize="9" fontFamily="Georgia, serif" fill="#1C1917">
                {variant === 'spec' ? '300 DPI · A1 / A2 / A3 · CMYK' : 'SACRED GEOMETRY EDITION'}
              </text>
            </svg>
          </div>
        </div>
      );

    case 'afro_type_specimen':
      return (
        <div className="w-full h-full bg-[#1C1917] text-[#FCFAF7] flex flex-col justify-between p-5 relative overflow-hidden">
          <div className="flex items-center justify-between text-[11px] text-[#C8BFAF] font-mono">
            <span>OTF / WOFF2</span>
            <span>6 WEIGHTS</span>
          </div>
          <div className="my-auto py-2">
            <div className="font-display text-4xl sm:text-5xl font-semibold tracking-tight leading-none text-[#FCFAF7]">
              Aa Bb Gg
            </div>
            <div className="mt-2 text-xs tracking-wide text-[#E6A943]">
              Akwaaba · Ubuntu · Lagos · Nairobi
            </div>
          </div>
          <div className="flex items-center justify-between border-t border-white/15 pt-2.5 text-[11px] text-[#D7CFC2]">
            <span className="truncate max-w-[75%]">{title}</span>
            <span className="font-mono">2026</span>
          </div>
        </div>
      );

    case 'notion_creator_os':
      return (
        <div className="w-full h-full bg-[#E8E2D6] flex items-center justify-center p-4">
          <div className="w-full h-full bg-white rounded-lg border border-[#D8D0C3] shadow-sm p-3.5 flex flex-col gap-2.5">
            <div className="flex items-center justify-between border-b border-[#EFEAE1] pb-2">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#D9531E]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#E6A943]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#22304A]" />
              </div>
              <span className="text-[10px] font-mono text-[#6B635B]">STUDIO WORKSPACE OS</span>
            </div>
            <div className="grid grid-cols-3 gap-2 flex-1">
              <div className="bg-[#FAF8F5] border border-[#EAE4DA] rounded p-2 flex flex-col justify-between">
                <span className="text-[10px] text-[#6B635B]">Pipeline</span>
                <span className="text-sm font-semibold text-[#1C1917] tabular-nums">14 Projects</span>
              </div>
              <div className="bg-[#FAF8F5] border border-[#EAE4DA] rounded p-2 flex flex-col justify-between">
                <span className="text-[10px] text-[#6B635B]">Invoices</span>
                <span className="text-sm font-semibold text-[#D9531E] tabular-nums">$4,820</span>
              </div>
              <div className="bg-[#22304A] text-white rounded p-2 flex flex-col justify-between">
                <span className="text-[10px] text-white/75">Calendar</span>
                <span className="text-sm font-semibold tabular-nums">Q4 Launch</span>
              </div>
            </div>
            <div className="h-5 rounded bg-[#F4EFE7] flex items-center px-2 justify-between text-[10px] text-[#6B635B]">
              <span>Brand Kit · Client Portal · Assets</span>
              <span>Web + UI Kit</span>
            </div>
          </div>
        </div>
      );

    case 'wax_textile_repeat':
      return (
        <div className="w-full h-full bg-[#22304A] relative overflow-hidden flex items-center justify-center">
          <svg viewBox="0 0 240 180" className="w-full h-full" aria-hidden="true">
            <defs>
              <pattern id="waxTile" width="60" height="60" patternUnits="userSpaceOnUse">
                <rect width="60" height="60" fill="#22304A" />
                <circle cx="30" cy="30" r="22" fill="none" stroke="#E6A943" strokeWidth="2.5" />
                <path d="M0 30 L30 0 L60 30 L30 60 Z" fill="#D9531E" opacity="0.85" />
                <circle cx="30" cy="30" r="9" fill="#FCFAF7" />
                <circle cx="0" cy="0" r="6" fill="#E6A943" />
                <circle cx="60" cy="0" r="6" fill="#E6A943" />
                <circle cx="0" cy="60" r="6" fill="#E6A943" />
                <circle cx="60" cy="60" r="6" fill="#E6A943" />
              </pattern>
            </defs>
            <rect width="240" height="180" fill="url(#waxTile)" />
          </svg>
          <div className="absolute bottom-3 left-3 right-3 bg-[#FCFAF7]/95 px-3 py-1.5 text-[11px] font-medium text-[#1C1917] flex items-center justify-between border border-[#E6DFD5]">
            <span>Seamless Vector Repeat</span>
            <span className="font-mono text-[10px] text-[#6B635B]">SVG + AI</span>
          </div>
        </div>
      );

    case 'highlife_beat_tape':
      return (
        <div className="w-full h-full bg-[#F3E9D8] flex items-center justify-center p-5">
          <div className="w-full h-full bg-[#2A211C] text-[#FCFAF7] rounded-md p-4 flex items-center justify-between gap-3 relative overflow-hidden">
            <div className="flex flex-col justify-between h-full z-10 max-w-[56%]">
              <span className="text-[10px] font-mono text-[#E6A943]">24-BIT WAV · STEMS</span>
              <div>
                <p className="font-display text-lg leading-tight">Sunlit Highlife</p>
                <p className="text-[11px] text-[#C8BFAF] mt-1">68 Loops &amp; Percussion</p>
              </div>
              <span className="text-[10px] text-[#D7CFC2]">Royalty-Free Master</span>
            </div>
            <div className="w-24 h-24 rounded-full bg-[#14110F] border-4 border-[#D9531E] flex items-center justify-center shrink-0">
              <div className="w-9 h-9 rounded-full bg-[#E6A943] flex items-center justify-center">
                <div className="w-2.5 h-2.5 rounded-full bg-[#1C1917]" />
              </div>
            </div>
          </div>
        </div>
      );

    case 'sahara_editorial_kit':
      return (
        <div className="w-full h-full bg-[#EAE2D6] p-4 flex items-center justify-center">
          <div className="grid grid-cols-2 gap-3 w-full h-full">
            <div className="bg-[#D9531E] text-[#FCFAF7] p-3 flex flex-col justify-between">
              <span className="text-[10px] font-mono">ISSUE 04</span>
              <span className="font-display text-lg leading-tight">Sahara Editorial</span>
            </div>
            <div className="bg-[#FCFAF7] border border-[#D8D0C3] p-3 flex flex-col justify-between">
              <div className="w-full h-14 bg-[#22304A] flex items-center justify-center">
                <div className="w-7 h-7 rounded-full border-2 border-[#E6A943]" />
              </div>
              <span className="text-[10px] text-[#6B635B]">24 Editable UI Layouts</span>
            </div>
          </div>
        </div>
      );

    case 'botanical_sticker_sheet':
    default:
      return (
        <div className="w-full h-full bg-[#F5EFE6] p-4 flex items-center justify-center">
          <div className="w-full h-full bg-white border border-[#E2D9CB] rounded-lg p-4 grid grid-cols-3 gap-3 items-center justify-items-center">
            <div className="w-12 h-12 rounded-full bg-[#D9531E]/15 border border-[#D9531E]/40 flex items-center justify-center">
              <Palette className="w-5 h-5 text-[#D9531E]" />
            </div>
            <svg viewBox="0 0 48 48" className="w-12 h-12" aria-hidden="true">
              <circle cx="24" cy="24" r="20" fill="#22304A" />
              <path d="M24 10 C30 18 30 30 24 38 C18 30 18 18 24 10 Z" fill="#E6A943" />
            </svg>
            <svg viewBox="0 0 48 48" className="w-12 h-12" aria-hidden="true">
              <rect x="6" y="6" width="36" height="36" rx="8" fill="#1F5E45" />
              <circle cx="24" cy="24" r="9" fill="#FCFAF7" />
            </svg>
            <div className="col-span-3 text-[11px] text-[#6B635B] font-medium">
              42 Die-Cut PNG &amp; Planner Stickers
            </div>
          </div>
        </div>
      );
  }
}
