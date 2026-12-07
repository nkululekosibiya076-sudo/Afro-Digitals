import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Frame,
  Layers,
  Music,
  Pause,
  Play,
  SlidersHorizontal,
  Type,
} from 'lucide-react';
import { Product } from '../types/marketplace';
import { ArtworkPreview } from './ArtworkPreview';

interface InteractiveProductStudioProps {
  product: Product;
}

const WAVEFORM_BARS = [
  28, 46, 72, 54, 88, 64, 92, 42, 76, 60, 84, 50, 96, 68, 44, 78, 56, 86, 62, 48, 74, 90, 52, 38,
  66, 82, 58, 70, 46, 32,
];

export const InteractiveProductStudio: React.FC<InteractiveProductStudioProps> = ({ product }) => {
  const isFont = product.category === 'Fonts & Branding' || Boolean(product.previewFontUrl);
  const isAudio = product.category === 'Audio & Beats' || Boolean(product.previewAudioUrl);
  const isWallArt =
    product.category === 'Wall Art & Prints' ||
    product.category === 'Patterns & Textiles' ||
    Boolean(product.roomPreviewEnabled);
  const isFlipbook =
    !isFont &&
    !isAudio &&
    !isWallArt &&
    (product.category === 'Courses & Guides' ||
      product.category === 'Templates & UI' ||
      product.category === 'Procreate & Brushes');

  // Font Tester State
  const [specimenText, setSpecimenText] = useState('AFRO CREATIVE STUDIO · 2026');
  const [fontSize, setFontSize] = useState(34);
  const [darkCanvas, setDarkCanvas] = useState(false);
  const [fontLoadedName, setFontLoadedName] = useState<string | null>(null);

  // Wall Art Frame Visualizer State
  const [frameStyle, setFrameStyle] = useState<'oak' | 'obsidian' | 'gallery'>('oak');
  const [printScale, setPrintScale] = useState<'16×20"' | 'A2' | '24×36"'>('A2');

  // Audio Player State
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const synthTimerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  // Flipbook / Spread Peek State
  const spreadImages = [
    ...(product.imageUrl ? [product.imageUrl] : []),
    ...(product.thumbnails ?? []),
  ];
  const [pageIdx, setPageIdx] = useState(0);

  useEffect(() => {
    setPageIdx(0);
    setIsPlaying(false);
    setAudioProgress(0);
    if (synthTimerRef.current !== null) {
      window.clearInterval(synthTimerRef.current);
      synthTimerRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
  }, [product.id]);

  // Dynamically load seller-uploaded font file into document.fonts
  useEffect(() => {
    if (!product.previewFontUrl || typeof FontFace === 'undefined') {
      setFontLoadedName(null);
      return;
    }
    let cancelled = false;
    const faceName = `AfroSpecimen_${product.id.replace(/[^a-zA-Z0-9]/g, '')}`;
    const face = new FontFace(faceName, `url("${product.previewFontUrl}")`);
    face
      .load()
      .then((loaded) => {
        if (cancelled) return;
        document.fonts.add(loaded);
        setFontLoadedName(faceName);
      })
      .catch(() => {
        if (!cancelled) setFontLoadedName(null);
      });
    return () => {
      cancelled = true;
    };
  }, [product.id, product.previewFontUrl]);

  useEffect(() => {
    return () => {
      if (synthTimerRef.current !== null) window.clearInterval(synthTimerRef.current);
      if (audioRef.current) audioRef.current.pause();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  const toggleAudioPreview = () => {
    if (isPlaying) {
      setIsPlaying(false);
      if (audioRef.current) audioRef.current.pause();
      if (synthTimerRef.current !== null) {
        window.clearInterval(synthTimerRef.current);
        synthTimerRef.current = null;
      }
      return;
    }

    if (product.previewAudioUrl) {
      if (!audioRef.current) {
        const audio = new Audio(product.previewAudioUrl);
        audio.ontimeupdate = () => {
          if (audio.duration > 0) {
            setAudioProgress(Math.round((audio.currentTime / audio.duration) * 100));
          }
        };
        audio.onended = () => {
          setIsPlaying(false);
          setAudioProgress(0);
        };
        audioRef.current = audio;
      }
      setIsPlaying(true);
      void audioRef.current.play().catch(() => setIsPlaying(false));
      return;
    }

    // Subtle acoustic preview groove via Web Audio API when no raw snippet URL attached
    setIsPlaying(true);
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx && !audioCtxRef.current) {
        audioCtxRef.current = new Ctx();
      }
      const ctx = audioCtxRef.current;
      const notes = [261.63, 329.63, 392.0, 440.0, 392.0, 329.63, 293.66, 392.0];
      let step = 0;
      synthTimerRef.current = window.setInterval(() => {
        if (ctx && ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
        }
        if (ctx) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.value = notes[step % notes.length];
          gain.gain.setValueAtTime(0.08, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.24);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.25);
        }
        step += 1;
        setAudioProgress((prev) => {
          if (prev >= 100) {
            if (synthTimerRef.current !== null) {
              window.clearInterval(synthTimerRef.current);
              synthTimerRef.current = null;
            }
            setIsPlaying(false);
            return 0;
          }
          return prev + 4;
        });
      }, 280);
    } catch {
      setIsPlaying(false);
    }
  };

  if (isFont) {
    return (
      <section className="bg-white border border-[#E5E5E5] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Type className="w-4 h-4 text-[#F1641E]" />
            <h2 className="text-sm font-semibold text-[#222222]">Live Font Specimen Tester</h2>
          </div>
          <div className="flex items-center gap-3 text-xs text-[#595959]">
            <label className="inline-flex items-center gap-2">
              <span>Size</span>
              <input
                type="range"
                min={20}
                max={58}
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
                className="w-20 accent-[#F1641E] cursor-pointer"
              />
              <span className="tabular-nums w-8">{fontSize}px</span>
            </label>
            <button
              type="button"
              onClick={() => setDarkCanvas((v) => !v)}
              className="px-3 py-1 rounded-full border border-[#D4D4D4] text-xs font-medium text-[#222222] hover:border-[#222222] cursor-pointer"
            >
              {darkCanvas ? 'Light Paper' : 'Dark Canvas'}
            </button>
          </div>
        </div>

        <input
          type="text"
          value={specimenText}
          onChange={(e) => setSpecimenText(e.target.value)}
          placeholder="Type any word or brand name to preview..."
          className="w-full px-3.5 py-2 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] text-xs text-[#222222] focus:outline-none focus:border-[#222222]"
        />

        <div
          className={`rounded-2xl border px-6 py-8 transition-colors overflow-hidden ${
            darkCanvas
              ? 'bg-[#181818] border-[#2C2C2C] text-[#FAF8F5]'
              : 'bg-[#FAF6F0] border-[#EAE2D6] text-[#1C1917]'
          }`}
        >
          <p
            style={{
              fontSize: `${fontSize}px`,
              fontFamily: fontLoadedName
                ? `"${fontLoadedName}", Georgia, serif`
                : 'Georgia, "Times New Roman", serif',
            }}
            className="leading-tight tracking-tight break-words"
          >
            {specimenText || 'Afro Digitals Typeface'}
          </p>
          <p className="text-xs opacity-65 mt-4 font-mono">
            Aa Bb Cc Dd Ee Ff Gg · 0123456789 · {fontLoadedName ? 'Live Typeface File' : 'Display Specimen'}
          </p>
        </div>
      </section>
    );
  }

  if (isAudio) {
    return (
      <section className="bg-white border border-[#E5E5E5] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Music className="w-4 h-4 text-[#F1641E]" />
            <h2 className="text-sm font-semibold text-[#222222]">Audio Snippet Preview</h2>
          </div>
          <span className="text-xs text-[#595959] tabular-nums">
            {product.audioBpm ? `${product.audioBpm} BPM` : 'Studio Tempo'}
            {product.audioKey ? ` · ${product.audioKey}` : ''}
            {' · '}Watermarked Preview
          </span>
        </div>

        <div className="rounded-2xl bg-[#FAF8F5] border border-[#EAE6DF] p-4 flex items-center gap-4">
          <button
            type="button"
            onClick={toggleAudioPreview}
            aria-label={isPlaying ? 'Pause audio preview' : 'Play audio preview'}
            className="w-12 h-12 rounded-full bg-[#F1641E] hover:bg-[#D9531E] text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
          </button>

          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex items-end gap-1 h-11">
              {WAVEFORM_BARS.map((heightPct, idx) => {
                const barThreshold = ((idx + 1) / WAVEFORM_BARS.length) * 100;
                const filled = audioProgress >= barThreshold;
                return (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`Seek preview ${Math.round(barThreshold)}%`}
                    onClick={() => {
                      const pct = barThreshold;
                      setAudioProgress(pct);
                      if (audioRef.current && audioRef.current.duration) {
                        audioRef.current.currentTime =
                          (pct / 100) * audioRef.current.duration;
                      }
                    }}
                    style={{ height: `${heightPct}%` }}
                    className={`flex-1 rounded-full transition-colors cursor-pointer ${
                      filled ? 'bg-[#F1641E]' : 'bg-[#D8D3CA] hover:bg-[#BDB6AA]'
                    }`}
                  />
                );
              })}
            </div>
            <div className="flex items-center justify-between text-[11px] text-[#595959] tabular-nums">
              <span>{isPlaying ? 'Playing studio preview' : 'Tap play to audition track'}</span>
              <span>{Math.round(audioProgress)}%</span>
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (isWallArt) {
    const frameBorderClass =
      frameStyle === 'oak'
        ? 'border-[10px] border-[#C59B6D] bg-white p-3 shadow-lg'
        : frameStyle === 'obsidian'
        ? 'border-[10px] border-[#1F1F1F] bg-white p-3 shadow-lg'
        : 'border border-[#E5E5E5] bg-white p-4 shadow-md';

    const scaleWidthClass =
      printScale === '16×20"'
        ? 'max-w-[200px]'
        : printScale === 'A2'
        ? 'max-w-[240px]'
        : 'max-w-[290px]';

    return (
      <section className="bg-white border border-[#E5E5E5] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Frame className="w-4 h-4 text-[#F1641E]" />
            <h2 className="text-sm font-semibold text-[#222222]">Room &amp; Frame Visualizer</h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['oak', 'Warm Oak'],
                ['obsidian', 'Matte Black'],
                ['gallery', 'Museum Mat'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFrameStyle(key)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                  frameStyle === key
                    ? 'bg-[#222222] text-white'
                    : 'bg-[#F4F4F4] text-[#595959] hover:text-[#222222]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-gradient-to-b from-[#EDE7DD] to-[#E0D7C9] px-6 py-8 flex flex-col items-center justify-center relative overflow-hidden">
          <div className={`w-full ${scaleWidthClass} transition-all duration-300 ${frameBorderClass}`}>
            <div className="aspect-[3/4] overflow-hidden bg-[#F7F5F2]">
              <ArtworkPreview
                imageUrl={product.imageUrl}
                artworkTheme={product.artworkTheme}
                title={product.title}
              />
            </div>
          </div>
          <div className="mt-5 flex items-center gap-2 bg-white/90 px-3 py-1.5 rounded-full border border-black/10">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#595959]" />
            {(['16×20"', 'A2', '24×36"'] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setPrintScale(sz)}
                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums cursor-pointer ${
                  printScale === sz
                    ? 'bg-[#F1641E] text-white'
                    : 'text-[#595959] hover:text-[#222222]'
                }`}
              >
                {sz}
              </button>
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (isFlipbook && spreadImages.length > 0) {
    const safePage = Math.min(pageIdx, spreadImages.length - 1);
    return (
      <section className="bg-white border border-[#E5E5E5] rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#F1641E]" />
            <h2 className="text-sm font-semibold text-[#222222]">Inside Look &amp; Spread Peek</h2>
          </div>
          <span className="text-xs text-[#595959] tabular-nums">
            Slide {safePage + 1} of {spreadImages.length}
          </span>
        </div>

        <div className="relative rounded-xl overflow-hidden border border-[#EAEAEA] bg-[#FAF8F5] aspect-[16/9]">
          <img
            src={spreadImages[safePage]}
            alt={`${product.title} spread ${safePage + 1}`}
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain"
          />
          {spreadImages.length > 1 && (
            <>
              <button
                type="button"
                onClick={() =>
                  setPageIdx((p) => (p - 1 + spreadImages.length) % spreadImages.length)
                }
                aria-label="Previous page"
                className="absolute left-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 text-[#222222] flex items-center justify-center shadow cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setPageIdx((p) => (p + 1) % spreadImages.length)}
                aria-label="Next page"
                className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 text-[#222222] flex items-center justify-center shadow cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </section>
    );
  }

  return null;
};
