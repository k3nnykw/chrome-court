import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { X, Sparkles, Trash2, Upload } from 'lucide-react';
import { buildCustomRookieTemplate } from '../engine/scoring';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { CardInstance, CustomRookieConfig, Playstyle, Position } from '../types/game';
import { MAX_SAVED_ROOKIES } from '../utils/storage';
import { sfx } from '../utils/sound';
import { ChromeCard } from './ChromeCard';

interface CustomRookieModalProps {
  savedRookies: CustomRookieConfig[];
  onSaveRookie: (rookie: CustomRookieConfig) => void;
  onRemoveRookie: (index: number) => void;
  onClose: () => void;
}

const POSITIONS: Position[] = ['PG', 'SG', 'SF', 'PF', 'C'];
const PLAYSTYLES: Playstyle[] = [
  'Sharpshooter',
  'Slasher',
  'Rim Protector',
  'Playmaker',
  'Unicorn',
];

const COLOR_PRESETS = [
  { label: 'Lakers Gold', primary: '#581c87', secondary: '#facc15' },
  { label: 'Warriors Blue', primary: '#1d4ed8', secondary: '#facc15' },
  { label: 'Spurs Silver', primary: '#1f2937', secondary: '#e2e8f0' },
  { label: 'Bulls Red', primary: '#b91c1c', secondary: '#f8fafc' },
  { label: 'Celtics Green', primary: '#15803d', secondary: '#f8fafc' },
  { label: 'Thunder Bolt', primary: '#0284c7', secondary: '#f97316' },
  { label: 'Neon Cyber', primary: '#0f766e', secondary: '#f472b6' },
];

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB input limit

function compressImageToDataUrl(file: File, maxDim = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not process image.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const compressed = canvas.toDataURL('image/jpeg', 0.8);
        resolve(compressed);
      } catch {
        reject(new Error('Failed to compress photo.'));
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not load that image file.'));
    };
    img.src = objectUrl;
  });
}

export const CustomRookieModal: React.FC<CustomRookieModalProps> = ({
  savedRookies,
  onSaveRookie,
  onRemoveRookie,
  onClose,
}) => {
  const [name, setName] = useState('');
  const [jerseyNumber, setJerseyNumber] = useState('1');
  const [position, setPosition] = useState<Position>('PG');
  const [playstyle, setPlaystyle] = useState<Playstyle>('Sharpshooter');
  const [colorIdx, setColorIdx] = useState(0);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const nameInputId = useId();
  const jerseyInputId = useId();
  const positionGroupId = useId();
  const playstyleGroupId = useId();
  const colorwayGroupId = useId();
  useDialogFocus(dialogRef, true);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const preset = COLOR_PRESETS[colorIdx];
  const normalizedJersey = jerseyNumber.trim() || '1';

  const previewCard: CardInstance = useMemo(() => {
    const draftConfig: CustomRookieConfig = {
      name: name.trim() || 'Your Name Here',
      nickname: 'The Phenom',
      jerseyNumber: normalizedJersey,
      position,
      playstyle,
      primaryColor: preset.primary,
      secondaryColor: preset.secondary,
      photoDataUrl,
    };
    const template = buildCustomRookieTemplate(draftConfig, 99);
    return {
      uid: 'preview_custom_rc',
      templateId: template.id,
      template,
      refractor: 'prism',
      bonusPermanentPts: 0,
    };
  }, [name, normalizedJersey, position, playstyle, preset.primary, preset.secondary, photoDataUrl]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setUploadError(null);
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setUploadError('Please pick a valid image file (PNG, JPG, WebP).');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError('Image is too large (max 10 MB).');
      return;
    }

    try {
      const compressed = await compressImageToDataUrl(file, 256);
      setPhotoDataUrl(compressed);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not load image.');
    }
  };

  const isAtRookieLimit = savedRookies.length >= MAX_SAVED_ROOKIES;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || isAtRookieLimit) return;
    onSaveRookie({
      name: name.trim(),
      nickname: 'The Phenom',
      jerseyNumber: normalizedJersey,
      position,
      playstyle,
      primaryColor: preset.primary,
      secondaryColor: preset.secondary,
      photoDataUrl,
    });
    setName('');
    setPhotoDataUrl(undefined);
    setUploadError(null);
  };

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Create Custom Rookie Card"
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/90 backdrop-blur-md modal-safe-backdrop overflow-y-auto outline-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative my-auto w-full max-w-3xl rounded-2xl border border-cyan-400/35 bg-[#0b1224] p-5 sm:p-7 shadow-2xl">
        <button
          type="button"
          onClick={() => {
            sfx.playButtonClick('ui');
            onClose();
          }}
          className="absolute top-4 right-4 p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="pr-12">
          <div className="flex items-center gap-2 text-amber-300 font-hud text-[11px] sm:text-xs uppercase tracking-[0.16em] sm:tracking-[0.2em]">
            <Sparkles className="w-4 h-4 shrink-0" />
            PERSONALIZED TOPPS CHROME ROOKIE CARD
          </div>
          <h2 className="font-display text-xl sm:text-3xl text-white mt-0.5">
            CREATE YOUR OWN ROOKIE CARD!
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-1">
            Put yourself right into the starting deck as a Prism Refractor Rookie Card alongside NBA stars! (Up to {MAX_SAVED_ROOKIES} saved rookies.)
          </p>
        </div>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          {/* Form */}
          <form onSubmit={handleSubmit} className="md:col-span-7 space-y-3.5">
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label
                  htmlFor={nameInputId}
                  className="block text-[11px] font-hud font-bold uppercase text-cyan-300 mb-1"
                >
                  Player Name
                </label>
                <input
                  id={nameInputId}
                  type="text"
                  maxLength={20}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Leo, Mason, Jayden..."
                  className="w-full rounded-lg border border-white/15 bg-slate-900 px-3 py-2 text-base sm:text-sm text-white placeholder-slate-400 focus:border-cyan-400 focus:outline-none"
                  required
                />
              </div>
              <div>
                <label
                  htmlFor={jerseyInputId}
                  className="block text-[11px] font-hud font-bold uppercase text-cyan-300 mb-1"
                >
                  Jersey #
                </label>
                <input
                  id={jerseyInputId}
                  type="text"
                  maxLength={2}
                  value={jerseyNumber}
                  onChange={(e) => setJerseyNumber(e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="1"
                  className="w-full rounded-lg border border-white/15 bg-slate-900 px-3 py-2 text-base sm:text-sm text-white placeholder-slate-400 text-center font-display focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <div
                id={positionGroupId}
                className="block text-[11px] font-hud font-bold uppercase text-cyan-300 mb-1"
              >
                Position
              </div>
              <div
                role="group"
                aria-labelledby={positionGroupId}
                className="grid grid-cols-5 gap-1.5"
              >
                {POSITIONS.map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    aria-pressed={position === pos}
                    onClick={() => {
                      sfx.playButtonClick('ui');
                      setPosition(pos);
                    }}
                    className={`py-1.5 rounded-lg font-hud text-xs font-bold cursor-pointer ${
                      position === pos
                        ? 'bg-cyan-400 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {pos}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div
                id={playstyleGroupId}
                className="block text-[11px] font-hud font-bold uppercase text-cyan-300 mb-1"
              >
                Playstyle
              </div>
              <div
                role="group"
                aria-labelledby={playstyleGroupId}
                className="flex flex-wrap gap-1.5"
              >
                {PLAYSTYLES.map((style) => (
                  <button
                    key={style}
                    type="button"
                    aria-pressed={playstyle === style}
                    onClick={() => {
                      sfx.playButtonClick('ui');
                      setPlaystyle(style);
                    }}
                    className={`px-3 py-1.5 rounded-lg font-hud text-xs font-bold cursor-pointer ${
                      playstyle === style
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {style}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div
                id={colorwayGroupId}
                className="block text-[11px] font-hud font-bold uppercase text-cyan-300 mb-1"
              >
                Jersey Colorway
              </div>
              <div
                role="group"
                aria-labelledby={colorwayGroupId}
                className="flex flex-wrap gap-2"
              >
                {COLOR_PRESETS.map((c, idx) => (
                  <button
                    key={c.label}
                    type="button"
                    onClick={() => {
                      sfx.playButtonClick('ui');
                      setColorIdx(idx);
                    }}
                    title={c.label}
                    aria-label={c.label}
                    aria-pressed={colorIdx === idx}
                    className={`w-8 h-8 rounded-full border-2 cursor-pointer transition-transform motion-reduce:transition-none ${
                      colorIdx === idx
                        ? 'border-white scale-110 motion-reduce:scale-100 ring-2 ring-cyan-400'
                        : 'border-white/30'
                    }`}
                    style={{
                      background: `linear-gradient(135deg, ${c.primary} 55%, ${c.secondary} 55%)`,
                    }}
                  />
                ))}
              </div>
            </div>

            <div>
              <div className="block text-[11px] font-hud font-bold uppercase text-cyan-300 mb-1">
                Optional Player Photo
              </div>
              <div className="flex items-center gap-2">
                <label className="relative flex-1 flex items-center justify-center gap-2 rounded-lg border border-dashed border-cyan-400/40 bg-slate-900/70 hover:bg-slate-800 focus-within:ring-2 focus-within:ring-cyan-400 px-3 py-2 text-xs font-hud text-cyan-200 cursor-pointer">
                  <Upload className="w-4 h-4" />
                  {photoDataUrl ? 'Photo Ready! (Click to replace)' : 'Upload Your Own Photo (Optional)'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="sr-only"
                  />
                </label>
                {photoDataUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      sfx.playButtonClick('ui');
                      setPhotoDataUrl(undefined);
                    }}
                    className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-rose-900/70 text-xs font-hud font-bold text-rose-300 cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
              {uploadError && (
                <p className="mt-1 text-xs text-rose-400 font-hud">{uploadError}</p>
              )}
            </div>

            {isAtRookieLimit && (
              <p className="text-xs font-hud text-amber-300 bg-amber-950/60 border border-amber-400/40 rounded-lg px-3 py-2">
                Max {MAX_SAVED_ROOKIES}/{MAX_SAVED_ROOKIES} Custom Rookies saved — remove one below first so your upgraded Rookies are never overwritten!
              </p>
            )}

            <button
              type="submit"
              disabled={!name.trim() || isAtRookieLimit}
              className={`w-full py-2.5 rounded-xl font-display text-sm tracking-wide transition-all ${
                name.trim() && !isAtRookieLimit
                  ? 'bg-gradient-to-r from-amber-400 to-cyan-400 hover:brightness-110 text-slate-950 cursor-pointer'
                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
              }`}
            >
              {isAtRookieLimit
                ? `ROOKIE SLOTS FULL (${MAX_SAVED_ROOKIES}/${MAX_SAVED_ROOKIES})`
                : 'MINT ROOKIE CARD & ADD TO STARTING DECK!'}
            </button>
          </form>

          {/* Live 3D Card Preview */}
          <div className="md:col-span-5 flex flex-col items-center">
            <div className="text-[10px] font-hud uppercase tracking-widest text-slate-400 mb-2">
              LIVE PRISM REFRACTOR PREVIEW
            </div>
            <ChromeCard card={previewCard} />
          </div>
        </div>

        {/* Saved Custom Rookies List */}
        {savedRookies.length > 0 && (
          <div className="mt-6 pt-4 border-t border-white/10">
            <div className="text-xs font-hud font-bold uppercase tracking-wider text-emerald-300 mb-2">
              ACTIVE CUSTOM ROOKIES ({savedRookies.length}/{MAX_SAVED_ROOKIES} • AUTOMATICALLY IN EVERY NEW GAME!)
            </div>
            <div className="flex flex-wrap gap-2">
              {savedRookies.map((rc, idx) => (
                <div
                  key={`${rc.name}-${idx}`}
                  className="flex items-center gap-2 rounded-lg border border-amber-400/35 bg-slate-900 px-3 py-1.5 text-xs"
                >
                  <span className="font-display text-white">
                    {rc.name} #{rc.jerseyNumber || '1'}
                  </span>
                  <span className="text-cyan-300 font-hud">
                    {rc.position} • {rc.playstyle}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveRookie(idx)}
                    className="p-1.5 -m-1 text-rose-400 hover:text-rose-300 cursor-pointer ml-0.5"
                    title="Remove custom rookie"
                    aria-label={`Remove ${rc.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
