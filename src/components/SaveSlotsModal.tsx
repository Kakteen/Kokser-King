import React, { useEffect, useState } from 'react';
import {
  X,
  Save,
  FolderDown,
  Edit3,
  Trash2,
  Check,
  AlertTriangle,
  Clock,
  Landmark,
  Compass,
  Home,
  Star,
  ShieldAlert,
} from 'lucide-react';
import { DISTRICTS } from '../game/gameData';
import {
  deleteSlot,
  formatPlayTime,
  formatSaveDate,
  listSaveSlots,
  loadSlot,
  renameSlot,
  saveSlot,
} from '../game/saveManager';
import type { GameState, SaveSlotMeta } from '../game/types';

interface SaveSlotsModalProps {
  currentGameState: GameState;
  activeSlotIndex: number;
  onClose: () => void;
  onLoadGameState: (state: GameState, slotIndex: number) => void;
  onSaveToSlotSuccess: (slotIndex: number, meta: SaveSlotMeta) => void;
  onNotify: (text: string, tone?: 'success' | 'warn' | 'info') => void;
}

export const SaveSlotsModal: React.FC<SaveSlotsModalProps> = ({
  currentGameState,
  activeSlotIndex,
  onClose,
  onLoadGameState,
  onSaveToSlotSuccess,
  onNotify,
}) => {
  const [slots, setSlots] = useState<SaveSlotMeta[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [processingSlot, setProcessingSlot] = useState<number | null>(null);

  // Rename state
  const [renamingIndex, setRenamingIndex] = useState<number | null>(null);
  const [renameValue, setRenameValue] = useState<string>('');

  // Delete confirmation state
  const [confirmDeleteIndex, setConfirmDeleteIndex] = useState<number | null>(null);

  const refreshSlots = async () => {
    setLoading(true);
    try {
      const data = await listSaveSlots();
      setSlots(data);
    } catch {
      // Fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshSlots();
  }, []);

  const handleSaveToSlot = async (slotIndex: number) => {
    setProcessingSlot(slotIndex);
    try {
      const existing = slots.find((s) => s.slotIndex === slotIndex);
      const name = existing?.hasData ? existing.name : `Speicherplatz ${slotIndex}`;
      const res = await saveSlot(slotIndex, currentGameState, name);
      if (res.ok) {
        onNotify(`Spielstand erfolgreich auf ${res.meta.name} gespeichert!`, 'success');
        onSaveToSlotSuccess(slotIndex, res.meta);
        await refreshSlots();
      } else {
        onNotify(res.error || 'Speichern fehlgeschlagen.', 'warn');
      }
    } catch {
      onNotify('Speichern fehlgeschlagen.', 'warn');
    } finally {
      setProcessingSlot(null);
    }
  };

  const handleLoadFromSlot = async (slotIndex: number) => {
    setProcessingSlot(slotIndex);
    try {
      const res = await loadSlot(slotIndex);
      if (res.ok && res.state) {
        onLoadGameState(res.state, slotIndex);
        onNotify(`Spielstand „${res.state.slotName || `Slot ${slotIndex}`}“ geladen!`, 'success');
        onClose();
      } else {
        onNotify(res.error || 'Laden fehlgeschlagen.', 'warn');
      }
    } catch {
      onNotify('Laden fehlgeschlagen.', 'warn');
    } finally {
      setProcessingSlot(null);
    }
  };

  const handleStartRename = (slotIndex: number, currentName: string) => {
    setRenamingIndex(slotIndex);
    setRenameValue(currentName);
  };

  const handleConfirmRename = async (slotIndex: number) => {
    const clean = renameValue.trim();
    if (!clean) return;
    try {
      await renameSlot(slotIndex, clean);
      onNotify('Speicherstand umbenannt.', 'info');
      setRenamingIndex(null);
      await refreshSlots();
    } catch {
      onNotify('Umbenennen fehlgeschlagen.', 'warn');
    }
  };

  const handleDeleteSlot = async (slotIndex: number) => {
    setProcessingSlot(slotIndex);
    try {
      await deleteSlot(slotIndex);
      onNotify(`Speicherplatz ${slotIndex} gelöscht.`, 'info');
      setConfirmDeleteIndex(null);
      await refreshSlots();
    } catch {
      onNotify('Löschen fehlgeschlagen.', 'warn');
    } finally {
      setProcessingSlot(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-zinc-700/80 bg-[#090d16] text-zinc-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-950/60 text-emerald-400">
              <Save className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-white">Speicherplätze (Slots 1–3)</h2>
              <p className="text-xs text-zinc-400">
                Manuelles Speichern, Laden, Umbenennen und Sicherungskopien
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5 sm:p-6">
          {loading ? (
            <div className="flex h-48 items-center justify-center text-zinc-400 text-sm">
              Speicherstände werden synchronisiert …
            </div>
          ) : (
            slots.map((slot) => {
              const isActive = activeSlotIndex === slot.slotIndex;
              const isRenaming = renamingIndex === slot.slotIndex;
              const isConfirmingDelete = confirmDeleteIndex === slot.slotIndex;
              const isBusy = processingSlot === slot.slotIndex;

              return (
                <div
                  key={slot.slotIndex}
                  className={`relative flex flex-col rounded-xl border p-4 sm:p-5 transition-all duration-200 ${
                    isActive
                      ? 'border-emerald-500/70 bg-zinc-900/90 shadow-lg ring-1 ring-emerald-500/30'
                      : slot.hasData
                        ? 'border-zinc-800 bg-zinc-900/60 hover:border-zinc-700'
                        : 'border-dashed border-zinc-800/80 bg-zinc-950/40'
                  }`}
                >
                  {/* Top Bar of Slot Card */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-800 text-xs font-bold text-white border border-white/10 font-mono-num">
                        {slot.slotIndex}
                      </span>

                      {isRenaming ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            className="rounded-lg border border-emerald-500 bg-zinc-950 px-2.5 py-1 text-xs font-bold text-white focus:outline-none"
                            autoFocus
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleConfirmRename(slot.slotIndex);
                              if (e.key === 'Escape') setRenamingIndex(null);
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => handleConfirmRename(slot.slotIndex)}
                            className="rounded bg-emerald-600 p-1 text-white hover:bg-emerald-500"
                            title="Speichern"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setRenamingIndex(null)}
                            className="rounded bg-zinc-800 p-1 text-zinc-300 hover:bg-zinc-700"
                            title="Abbrechen"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <h3 className="font-extrabold text-sm sm:text-base text-white">
                            {slot.name}
                          </h3>
                          {slot.hasData && (
                            <button
                              type="button"
                              onClick={() => handleStartRename(slot.slotIndex, slot.name)}
                              className="rounded p-1 text-zinc-400 hover:text-white"
                              title="Name bearbeiten"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      )}

                      {isActive && (
                        <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold text-emerald-400 border border-emerald-500/30">
                          Aktiver Spielstand
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 text-xs text-zinc-400 font-mono-num">
                      <Clock className="h-3.5 w-3.5 text-zinc-500" />
                      <span>{slot.hasData ? formatSaveDate(slot.updatedAt) : 'Unbelegt'}</span>
                    </div>
                  </div>

                  {/* Slot Details Body */}
                  {slot.hasData ? (
                    <div className="mt-3.5 grid grid-cols-2 gap-2 sm:grid-cols-4 border-t border-zinc-800/80 pt-3">
                      <div className="flex items-center gap-2 rounded-lg bg-zinc-950/60 px-2.5 py-1.5">
                        <Star className="h-4 w-4 text-amber-400 shrink-0" />
                        <div>
                          <div className="text-[10px] text-zinc-500 uppercase">Level</div>
                          <div className="font-mono-num text-xs font-bold text-white">
                            Lvl. {slot.level}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 rounded-lg bg-zinc-950/60 px-2.5 py-1.5">
                        <Landmark className="h-4 w-4 text-emerald-400 shrink-0" />
                        <div>
                          <div className="text-[10px] text-zinc-500 uppercase">Vermögen</div>
                          <div className="font-mono-num text-xs font-bold text-emerald-400">
                            ${(slot.cash + slot.bank).toLocaleString('de-DE')}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 rounded-lg bg-zinc-950/60 px-2.5 py-1.5">
                        <Compass className="h-4 w-4 text-sky-400 shrink-0" />
                        <div>
                          <div className="text-[10px] text-zinc-500 uppercase">Stadtteil</div>
                          <div className="text-xs font-bold text-white truncate max-w-[90px]">
                            {DISTRICTS[slot.district]?.name ?? 'Downtown'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 rounded-lg bg-zinc-950/60 px-2.5 py-1.5">
                        <Home className="h-4 w-4 text-amber-300 shrink-0" />
                        <div>
                          <div className="text-[10px] text-zinc-500 uppercase">Häuser &amp; Zeit</div>
                          <div className="text-xs font-bold text-zinc-300">
                            {slot.ownedHousesCount}H · {formatPlayTime(slot.playTimeSec)}
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 text-xs text-zinc-500 italic">
                      Dieser Speicherplatz ist noch frei. Du kannst deinen aktuellen Spielstand hier sichern.
                    </div>
                  )}

                  {/* Actions Footer */}
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/60 pt-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleSaveToSlot(slot.slotIndex)}
                        className="flex items-center gap-1.5 rounded-lg border border-emerald-500/50 bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow transition hover:bg-emerald-500 disabled:opacity-50"
                      >
                        <Save className="h-3.5 w-3.5" />
                        {slot.hasData ? 'Hier überschreiben' : 'Hier speichern'}
                      </button>

                      {slot.hasData && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleLoadFromSlot(slot.slotIndex)}
                          className="flex items-center gap-1.5 rounded-lg border border-sky-500/50 bg-sky-600 px-3 py-1.5 text-xs font-bold text-white shadow transition hover:bg-sky-500 disabled:opacity-50"
                        >
                          <FolderDown className="h-3.5 w-3.5" />
                          Laden
                        </button>
                      )}
                    </div>

                    {slot.hasData && (
                      <div>
                        {isConfirmingDelete ? (
                          <div className="flex items-center gap-2 rounded-lg border border-red-500/50 bg-red-950/80 px-2.5 py-1 text-xs">
                            <span className="text-red-200 text-[11px] font-semibold">
                              Wirklich löschen?
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDeleteSlot(slot.slotIndex)}
                              className="rounded bg-red-600 px-2 py-0.5 text-xs font-bold text-white hover:bg-red-500"
                            >
                              Ja
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteIndex(null)}
                              className="rounded bg-zinc-800 px-2 py-0.5 text-xs text-zinc-300 hover:bg-zinc-700"
                            >
                              Nein
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteIndex(slot.slotIndex)}
                            className="flex items-center gap-1 text-xs text-zinc-400 hover:text-red-400 transition"
                            title="Speicherstand löschen"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Löschen</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer info note */}
        <div className="flex items-center justify-between border-t border-zinc-800 bg-zinc-950/70 px-6 py-3 text-xs text-zinc-400">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-emerald-400" />
            <span>
              Sicherheitskopien: Bei jedem Überschreiben wird automatisch ein Backup angelegt.
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800"
          >
            Schließen
          </button>
        </div>
      </div>
    </div>
  );
};
