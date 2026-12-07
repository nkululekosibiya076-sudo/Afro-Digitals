import React, { useRef, useState } from 'react';
import { Film, ImagePlus, Link2, Trash2, Upload, X } from 'lucide-react';
import {
  CoverMediaType,
  inferMediaTypeFromUrl,
  uploadCoverMediaFile,
  validateSafeMediaUrl,
} from '../utils/mediaUpload';

interface CoverMediaModalProps {
  isOpen: boolean;
  title?: string;
  initialUrl?: string;
  initialType?: CoverMediaType | '';
  initialPosterUrl?: string;
  onClose: () => void;
  onSave: (media: {
    coverMediaUrl: string;
    coverMediaType: CoverMediaType | '';
    coverPosterUrl: string;
  }) => Promise<void> | void;
}

export const CoverMediaModal: React.FC<CoverMediaModalProps> = ({
  isOpen,
  title = 'Cover Photo or Looping Video',
  initialUrl = '',
  initialType = '',
  initialPosterUrl = '',
  onClose,
  onSave,
}) => {
  const [mediaUrl, setMediaUrl] = useState(initialUrl);
  const [mediaType, setMediaType] = useState<CoverMediaType | ''>(initialType);
  const [posterUrl, setPosterUrl] = useState(initialPosterUrl);
  const [linkInput, setLinkInput] = useState(initialUrl.startsWith('https://') ? initialUrl : '');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const result = await uploadCoverMediaFile(file);
      setMediaUrl(result.url);
      setMediaType(result.mediaType);
      setPosterUrl(result.posterUrl);
      if (result.url.startsWith('https://')) {
        setLinkInput(result.url);
      } else {
        setLinkInput('');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload cover media.');
    } finally {
      setUploading(false);
    }
  };

  const handleApplyLink = (forcedType?: CoverMediaType) => {
    setError(null);
    const safe = validateSafeMediaUrl(linkInput);
    if (!safe || !safe.startsWith('https://')) {
      setError('Enter a valid https:// image or MP4/WebM video link.');
      return;
    }
    const inferred = forcedType ?? inferMediaTypeFromUrl(safe);
    setMediaUrl(safe);
    setMediaType(inferred);
    setPosterUrl('');
  };

  const handleConfirm = async () => {
    setError(null);
    setSaving(true);
    try {
      await onSave({
        coverMediaUrl: mediaUrl,
        coverMediaType: mediaUrl ? mediaType || 'image' : '',
        coverPosterUrl: mediaType === 'video' ? posterUrl : '',
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save cover media.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-2xl border border-[#E5E5E5] shadow-2xl w-full max-w-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EFEFEF] flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#222222]">{title}</h2>
            <p className="text-xs text-[#595959]">
              Upload a photo (JPG, PNG, WebP, GIF) or looping video clip (MP4, WebM, MOV up to 25 MB)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cover editor"
            className="p-2 rounded-full hover:bg-[#F4F4F4] text-[#595959] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Live Preview */}
          <div className="relative h-44 rounded-xl overflow-hidden bg-[#1F1F1F] border border-[#E5E5E5] flex items-center justify-center">
            {mediaUrl && mediaType === 'video' ? (
              <video
                src={mediaUrl}
                poster={posterUrl || undefined}
                autoPlay
                loop
                muted
                playsInline
                className="w-full h-full object-cover"
              />
            ) : mediaUrl ? (
              <img
                src={mediaUrl}
                alt="Cover preview"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="text-center text-white/75 px-4 space-y-1">
                <Film className="w-7 h-7 mx-auto text-[#F1641E]" />
                <p className="text-xs font-medium">No custom cover set yet</p>
                <p className="text-[11px] text-white/60">
                  Upload a photo or looping showcase video below
                </p>
              </div>
            )}

            {mediaUrl && (
              <button
                type="button"
                onClick={() => {
                  setMediaUrl('');
                  setMediaType('');
                  setPosterUrl('');
                  setLinkInput('');
                }}
                className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/70 hover:bg-red-600 text-white text-[11px] font-semibold cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>Remove</span>
              </button>
            )}
          </div>

          {/* Direct Device Upload */}
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime,video/x-m4v"
            onChange={handleFileSelect}
            className="hidden"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="py-3 px-4 rounded-xl border border-[#222222] bg-[#FAFAFA] hover:bg-[#F2F2F2] text-[#222222] text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <ImagePlus className="w-4 h-4 text-[#F1641E]" />
              <span>{uploading ? 'Uploading...' : 'Upload Photo / GIF'}</span>
            </button>
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="py-3 px-4 rounded-xl border border-[#222222] bg-[#222222] hover:bg-[#3A3A3A] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Upload className="w-4 h-4 text-[#F1641E]" />
              <span>{uploading ? 'Processing Video...' : 'Upload Looping Video'}</span>
            </button>
          </div>

          {/* External HTTPS Media Link Option */}
          <div className="space-y-2 pt-2 border-t border-[#EFEFEF]">
            <label className="text-xs font-semibold text-[#222222] flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5 text-[#F1641E]" />
              <span>Or paste a hosted https:// image or MP4/WebM link</span>
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={linkInput}
                onChange={(e) => setLinkInput(e.target.value)}
                placeholder="https://example.com/studio-reel.mp4"
                className="flex-1 px-3 py-2 rounded-xl border border-[#D4D4D4] bg-[#FAFAFA] focus:bg-white text-xs font-mono focus:outline-none focus:border-[#222222]"
              />
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => handleApplyLink('image')}
                  className="px-3 py-2 rounded-xl border border-[#D4D4D4] hover:border-[#222222] text-xs font-semibold text-[#222222] cursor-pointer"
                >
                  As Image
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyLink('video')}
                  className="px-3 py-2 rounded-xl border border-[#D4D4D4] hover:border-[#222222] text-xs font-semibold text-[#222222] cursor-pointer"
                >
                  As Video
                </button>
              </div>
            </div>
          </div>

          {error && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}
        </div>

        <div className="px-5 py-3.5 bg-[#FAFAFA] border-t border-[#EFEFEF] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full border border-[#D4D4D4] bg-white text-xs font-semibold text-[#222222] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={uploading || saving}
            onClick={handleConfirm}
            className="px-5 py-2 rounded-full bg-[#F1641E] hover:bg-[#D9531E] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Cover'}
          </button>
        </div>
      </div>
    </div>
  );
};
