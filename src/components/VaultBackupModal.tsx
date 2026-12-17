import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, Copy, Download, ShieldCheck, Upload, X } from 'lucide-react';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { CollectionBinder, HallOfFame } from '../types/game';
import { sfx } from '../utils/sound';
import {
  decodeVaultCode,
  encodeVaultCode,
  MAX_BACKUP_FILE_BYTES,
  mergeVaultBackup,
  ParsedVaultBackup,
  parseVaultBackupJsonText,
  serializeVaultBackupJson,
} from '../utils/vaultBackup';

interface VaultBackupModalProps {
  hof: HallOfFame;
  binder: CollectionBinder;
  onRestoreVault: (nextHof: HallOfFame, nextBinder: CollectionBinder) => void;
  onClose: () => void;
}

export const VaultBackupModal: React.FC<VaultBackupModalProps> = ({
  hof,
  binder,
  onRestoreVault,
  onClose,
}) => {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const codeOutputRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const manualCodeId = useId();
  useDialogFocus(dialogRef, true);

  const [vaultCode, setVaultCode] = useState<string>('');
  const [pasteInput, setPasteInput] = useState('');
  const [copied, setCopied] = useState(false);
  const [showManualCode, setShowManualCode] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Pre-compute compact CCV1. code whenever hof/binder updates so Copy runs synchronously inside iOS Safari tap
  useEffect(() => {
    let cancelled = false;
    void encodeVaultCode(hof, binder)
      .then((code) => {
        if (!cancelled) setVaultCode(code);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [hof, binder]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const cardCount = Object.keys(binder).length;
  const superCount = Object.values(binder).filter((e) => e.bestRefractor === 'superfractor').length;

  const triggerDownload = (jsonText: string, filename: string) => {
    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleExportFile = () => {
    sfx.playButtonClick('primary');
    setStatusMsg(null);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const filename = `chrome-court-vault-${dateStamp}.json`;
    const jsonText = serializeVaultBackupJson(hof, binder);

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File !== 'undefined') {
      const file = new File([jsonText], filename, { type: 'application/json' });
      const canShareFiles =
        typeof navigator.canShare === 'function' ? navigator.canShare({ files: [file] }) : false;
      if (canShareFiles) {
        void navigator
          .share({
            files: [file],
            title: 'Chrome Court Vault Backup',
            text: `Chrome Court Collection (${cardCount} cards, ${superCount} 1/1s)`,
          })
          .then(() => {
            setStatusMsg({
              kind: 'ok',
              text: 'Vault Backup shared! Save it to iCloud Drive / Files to survive reinstalls.',
            });
          })
          .catch((err: unknown) => {
            if (err && typeof err === 'object' && (err as { name?: string }).name === 'AbortError') {
              return;
            }
            triggerDownload(jsonText, filename);
            setStatusMsg({
              kind: 'ok',
              text: `Downloaded ${filename} (includes Custom Rookie photos).`,
            });
          });
        return;
      }
    }

    triggerDownload(jsonText, filename);
    setStatusMsg({
      kind: 'ok',
      text: `Downloaded ${filename} (includes Custom Rookie photos).`,
    });
  };

  const handleCopyCode = () => {
    if (!vaultCode) return;
    sfx.playButtonClick('ui');
    setStatusMsg(null);

    const fallbackSelect = () => {
      setShowManualCode(true);
      window.setTimeout(() => {
        const el = codeOutputRef.current;
        if (!el) return;
        el.focus();
        el.select();
        try {
          const ok = document.execCommand('copy');
          if (ok) {
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2200);
            setStatusMsg({
              kind: 'ok',
              text: 'Vault Code copied! Paste it into Notes or Messages.',
            });
            return;
          }
        } catch {
          // User can copy manually from selected textarea
        }
        setStatusMsg({
          kind: 'ok',
          text: 'Vault Code selected below — tap Copy to save it into Notes or Messages.',
        });
      }, 30);
    };

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard
        .writeText(vaultCode)
        .then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 2200);
          setStatusMsg({
            kind: 'ok',
            text: 'Vault Code copied! Paste into Apple Notes or iMessage (Custom Rookie photos stay in .json backups).',
          });
        })
        .catch(() => fallbackSelect());
      return;
    }

    fallbackSelect();
  };

  const applyParsedBackup = (parsed: ParsedVaultBackup) => {
    const merged = mergeVaultBackup(hof, binder, parsed);
    onRestoreVault(merged.nextHof, merged.nextBinder);
    sfx.playCardReveal(6);
    setPasteInput('');
    setStatusMsg({
      kind: 'ok',
      text: `Smart-Merged Vault! Now ${merged.totalCards} cards, ${merged.superCount} 1/1 Superfractors, Dynasty ${merged.nextHof.highestDynastyUnlocked} unlocked (no cards downgraded).`,
    });
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setStatusMsg(null);
    if (file.size > MAX_BACKUP_FILE_BYTES) {
      setStatusMsg({ kind: 'err', text: 'Backup file is too large (max 5 MB).' });
      return;
    }
    setBusy(true);
    try {
      const text = await file.text();
      const trimmed = text.trim();
      const parsed =
        trimmed.startsWith('CCV1.') || trimmed.startsWith('CCV1R.')
          ? await decodeVaultCode(trimmed)
          : parseVaultBackupJsonText(trimmed);
      applyParsedBackup(parsed);
    } catch (err) {
      setStatusMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Could not restore backup file.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handlePasteRestore = async () => {
    if (!pasteInput.trim() || busy) return;
    sfx.playButtonClick('primary');
    setStatusMsg(null);
    setBusy(true);
    try {
      const trimmed = pasteInput.trim();
      const parsed = trimmed.startsWith('{')
        ? parseVaultBackupJsonText(trimmed)
        : await decodeVaultCode(trimmed);
      applyParsedBackup(parsed);
    } catch (err) {
      setStatusMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Invalid Vault Code.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Chrome Vault Backup and Restore"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/88 backdrop-blur-md modal-safe-backdrop overflow-y-auto outline-none"
      onClick={onClose}
    >
      <div
        className="vault-glass relative my-auto w-full max-w-lg rounded-2xl border-amber-300/40 p-5 sm:p-6 shadow-[0_0_80px_rgba(251,191,36,0.22)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-b from-cyan-300 to-cyan-600 text-slate-950 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-xl text-white leading-tight">
                CHROME VAULT BACKUP
              </h2>
              <p className="text-[11px] font-hud text-amber-200/85">
                {cardCount} Cards • {superCount} 1/1s • Dynasty {hof.highestDynastyUnlocked}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              sfx.playButtonClick('ui');
              onClose();
            }}
            className="vault-pill rounded-lg hover:brightness-125 p-1.5 text-slate-200 cursor-pointer shrink-0"
            aria-label="Close Vault Backup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed rounded-xl bg-black/50 border border-amber-200/15 px-3 py-2.5">
          Your collection, upgraded Foil/Prestige cards &amp; active run auto-save on this device
          (dual LocalStorage + IndexedDB). Before deleting/reinstalling the app on iPhone/iPad (or
          syncing between devices), save a backup to <strong className="text-white">iCloud Files</strong>{' '}
          or copy your <strong className="text-cyan-300">Vault Code</strong>. Restoring always{' '}
          <strong className="text-emerald-300">Smart-Merges</strong> and keeps your highest card upgrades!
        </p>

        {/* Export Actions */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleExportFile}
            className="btn-bevel-gold flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 font-display text-xs sm:text-sm cursor-pointer transition-all"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Save File (iCloud / Files)</span>
          </button>

          <button
            type="button"
            disabled={!vaultCode}
            onClick={handleCopyCode}
            className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 font-display text-xs sm:text-sm transition-all ${
              vaultCode ? 'btn-bevel-cyan cursor-pointer' : 'btn-bevel-disabled cursor-not-allowed'
            }`}
          >
            {copied ? <Check className="w-4 h-4 shrink-0" /> : <Copy className="w-4 h-4 shrink-0" />}
            <span>{copied ? 'Copied Vault Code!' : 'Copy Vault Code'}</span>
          </button>
        </div>

        {showManualCode && vaultCode && (
          <div className="mt-3">
            <label
              htmlFor={manualCodeId}
              className="block text-[10.5px] font-hud font-bold uppercase tracking-wider text-amber-200 mb-1"
            >
              Your Compact Vault Code (Select &amp; Copy)
            </label>
            <textarea
              id={manualCodeId}
              ref={codeOutputRef}
              readOnly
              rows={3}
              value={vaultCode}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full rounded-xl bg-black/75 border border-cyan-400/40 p-2.5 font-mono text-base sm:text-xs text-cyan-200 focus:outline-none focus:border-cyan-300"
            />
          </div>
        )}

        {/* Restore Section */}
        <div className="mt-5 pt-4 border-t border-white/10">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div className="text-xs font-hud font-bold uppercase tracking-wider text-emerald-300">
              Restore &amp; Smart-Merge Backup
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                sfx.playButtonClick('ui');
                fileInputRef.current?.click();
              }}
              className="vault-pill inline-flex items-center gap-1.5 rounded-full border-emerald-300/40 px-3 py-1 text-[11px] font-hud font-bold text-emerald-200 hover:brightness-125 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Pick Backup File (.json)
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json,text/plain"
              onChange={handleFileImport}
              tabIndex={-1}
              aria-hidden="true"
              className="hidden"
            />
          </div>

          <textarea
            rows={3}
            value={pasteInput}
            onChange={(e) => setPasteInput(e.target.value)}
            aria-label="Paste Vault Code or backup JSON"
            placeholder="Or paste your CCV1... Vault Code here to merge into this device"
            className="w-full rounded-xl bg-black/70 border border-white/15 p-2.5 font-mono text-base sm:text-xs text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-amber-300/60"
          />

          <button
            type="button"
            disabled={!pasteInput.trim() || busy}
            onClick={handlePasteRestore}
            className={`mt-2.5 w-full py-2.5 rounded-xl font-display text-xs sm:text-sm tracking-wide transition-all ${
              pasteInput.trim() && !busy
                ? 'btn-bevel-emerald cursor-pointer'
                : 'btn-bevel-disabled cursor-not-allowed'
            }`}
          >
            {busy ? 'MERGING VAULT...' : 'MERGE & RESTORE VAULT CODE'}
          </button>
        </div>

        {statusMsg && (
          <div
            role="status"
            className={`mt-3 rounded-xl px-3 py-2 text-xs font-hud ${
              statusMsg.kind === 'ok'
                ? 'bg-emerald-950/75 border border-emerald-400/50 text-emerald-200'
                : 'bg-rose-950/80 border border-rose-400/55 text-rose-200'
            }`}
          >
            {statusMsg.text}
          </div>
        )}
      </div>
    </div>
  );
};
