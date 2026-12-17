import React, { useEffect, useState } from 'react';
import { Save, CheckCircle2, AlertCircle, Loader2, Layers, Clock } from 'lucide-react';

export type SaveButtonStatus = 'idle' | 'saving' | 'saved' | 'error';

interface SaveControlBarProps {
  status: SaveButtonStatus;
  lastSavedAt: number;
  activeSlotIndex: number;
  activeSlotName: string;
  isMultiplayer: boolean;
  onSaveNow: () => void;
  onOpenSlotsModal: () => void;
}

export const SaveControlBar: React.FC<SaveControlBarProps> = ({
  status,
  lastSavedAt,
  activeSlotIndex,
  activeSlotName,
  isMultiplayer,
  onSaveNow,
  onOpenSlotsModal,
}) => {
  const [secondsAgo, setSecondsAgo] = useState<number>(0);
  const [animatingClick, setAnimatingClick] = useState<boolean>(false);

  useEffect(() => {
    const updateTime = () => {
      if (!lastSavedAt) {
        setSecondsAgo(0);
        return;
      }
      const diffSec = Math.max(0, Math.floor((Date.now() - lastSavedAt) / 1000));
      setSecondsAgo(diffSec);
    };

    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, [lastSavedAt]);

  const handleClickSave = () => {
    if (status === 'saving') return;
    setAnimatingClick(true);
    setTimeout(() => setAnimatingClick(false), 350);
    onSaveNow();
  };

  const getRelativeTimeString = () => {
    if (!lastSavedAt) return 'Noch nicht gespeichert';
    if (secondsAgo < 5) return 'Gerade eben';
    if (secondsAgo < 60) return `vor ${secondsAgo}s`;
    const mins = Math.floor(secondsAgo / 60);
    if (mins < 60) return `vor ${mins}m`;
    const hours = Math.floor(mins / 60);
    return `vor ${hours}h ${mins % 60}m`;
  };

  return (
    <div className="pointer-events-auto flex flex-col items-start gap-1.5 select-none">
      <div className="flex items-center gap-1.5">
        {/* Main Save Button */}
        <button
          type="button"
          onClick={handleClickSave}
          disabled={status === 'saving'}
          title="Spielstand manuell speichern (Auto-Save ist ebenfalls alle 2 Minuten aktiv)"
          className={`group relative flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold shadow-2xl backdrop-blur-md transition-all duration-200 active:scale-95 ${
            animatingClick ? 'scale-95 ring-2 ring-emerald-400' : ''
          } ${
            status === 'saved'
              ? 'border-emerald-500 bg-emerald-950/85 text-emerald-300 ring-1 ring-emerald-500/50'
              : status === 'saving'
                ? 'border-amber-500/70 bg-amber-950/80 text-amber-200 cursor-wait'
                : status === 'error'
                  ? 'border-red-500 bg-red-950/90 text-red-200'
                  : 'border-emerald-500/40 bg-zinc-950/85 text-emerald-400 hover:border-emerald-400 hover:bg-zinc-900/90 hover:text-emerald-300'
          }`}
        >
          {status === 'saving' ? (
            <Loader2 className="h-4 w-4 animate-spin text-amber-300" />
          ) : status === 'saved' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-400 animate-in fade-in zoom-in-75 duration-200" />
          ) : status === 'error' ? (
            <AlertCircle className="h-4 w-4 text-red-400 animate-bounce" />
          ) : (
            <Save className="h-4 w-4 text-emerald-400 transition-transform group-hover:scale-110" />
          )}

          <span className="tracking-wide">
            {status === 'saving'
              ? 'Wird gespeichert …'
              : status === 'saved'
                ? 'Spielstand gespeichert!'
                : status === 'error'
                  ? 'Speichern fehlgeschlagen – bitte erneut versuchen'
                  : 'SPEICHERN'}
          </span>
        </button>

        {/* Slots Manager Opener Button (Solo & MP) */}
        {!isMultiplayer && (
          <button
            type="button"
            onClick={onOpenSlotsModal}
            title="Speicherplätze 1–3 verwalten, laden & umbenennen"
            className="flex items-center gap-1.5 rounded-xl border border-zinc-700/80 bg-zinc-950/85 px-3 py-2 text-xs font-semibold text-zinc-300 shadow-xl backdrop-blur-md transition-colors hover:border-zinc-500 hover:bg-zinc-900 hover:text-white"
          >
            <Layers className="h-3.5 w-3.5 text-sky-400" />
            <span className="hidden sm:inline">Slot {activeSlotIndex}:</span>
            <span className="max-w-[80px] truncate text-white">{activeSlotName || `Slot ${activeSlotIndex}`}</span>
          </button>
        )}
      </div>

      {/* Info strip showing when last saved and auto-save pulse */}
      <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-zinc-950/75 px-2.5 py-1 text-[11px] font-medium text-zinc-300 shadow-lg backdrop-blur-sm">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
        </span>
        <span className="flex items-center gap-1 text-zinc-400">
          <Clock className="h-3 w-3 text-zinc-500" />
          Zuletzt gespeichert:
        </span>
        <span className="font-mono-num font-semibold text-emerald-300">
          {getRelativeTimeString()}
        </span>
        <span className="text-zinc-600">·</span>
        <span className="text-[10px] text-zinc-400">
          {isMultiplayer ? 'Server-Sync' : 'Auto-Save alle 2m'}
        </span>
      </div>
    </div>
  );
};
