import React, { useState } from 'react';
import { X, Sparkles, Package, Beaker, CheckCircle } from 'lucide-react';
import { ITEMS, computeMixingResult, MixingResultDef } from '../game/gameData';
import { GameState } from '../game/types';

interface MixerModalProps {
  state: GameState;
  onClose: () => void;
  onExecuteMix: (ingredientIds: string[]) => void;
}

export const MixerModal: React.FC<MixerModalProps> = ({ state, onClose, onExecuteMix }) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isMixing, setIsMixing] = useState<boolean>(false);
  const [mixingProgress, setMixingProgress] = useState<number>(0);
  const [lastResult, setLastResult] = useState<MixingResultDef | null>(null);

  const availableItems = Object.entries(state.backpack)
    .filter(([id, qty]) => qty > 0 && Boolean(ITEMS[id]) && (ITEMS[id]?.category === 'raw' || ITEMS[id]?.category === 'supply' || ITEMS[id]?.category === 'product'))
    .map(([id, qty]) => ({ id, item: ITEMS[id]!, qty }));

  const handleSelect = (id: string) => {
    if (isMixing || lastResult) return;
    if (selectedIds.length >= 4) return;
    // Check if we have enough in inventory
    const countInSelected = selectedIds.filter((x) => x === id).length;
    const totalInBackpack = state.backpack[id] ?? 0;
    if (countInSelected >= totalInBackpack) return;

    setSelectedIds((prev) => [...prev, id]);
  };

  const handleRemove = (index: number) => {
    if (isMixing || lastResult) return;
    setSelectedIds((prev) => prev.filter((_, i) => i !== index));
  };

  const startMixing = () => {
    if (selectedIds.length === 0 || selectedIds.length > 4 || isMixing) return;
    setIsMixing(true);
    setMixingProgress(0);

    const startTime = Date.now();
    const duration = 2500; // 2.5 seconds mixing animation

    const interval = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const pct = Math.min(100, Math.round((elapsed / duration) * 100));
      setMixingProgress(pct);

      if (pct >= 100) {
        clearInterval(interval);
        const res = computeMixingResult(selectedIds);
        setLastResult(res);
        onExecuteMix(selectedIds);
        setIsMixing(false);
      }
    }, 60);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="flex h-[82vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-zinc-700 bg-zinc-950 text-zinc-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900 px-6 py-4">
          <div className="flex items-center gap-3">
            <Beaker className="h-6 w-6 text-emerald-400" />
            <div>
              <h2 className="font-display text-lg font-bold text-white">Syndikat Labor-Mixer</h2>
              <p className="text-xs text-zinc-400">Kombiniere bis zu 4 Zutaten zu exklusiven Mischergebnissen</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded border border-zinc-700 bg-zinc-800 p-2 text-zinc-300 hover:bg-zinc-700 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="grid grid-cols-1 gap-6 p-6 lg:grid-cols-2 overflow-y-auto flex-1">
          {/* Left: Inventory Ingredients */}
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Package className="h-4 w-4 text-emerald-400" />
              Verfügbare Zutaten im Rucksack
            </h3>
            <div className="grid grid-cols-1 gap-2.5">
              {availableItems.map(({ id, item, qty }) => {
                const selectedCount = selectedIds.filter((x) => x === id).length;
                const remaining = qty - selectedCount;
                return (
                  <div
                    key={id}
                    className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900 p-3 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-white" style={{ color: item.color }}>
                        {item.name}
                      </div>
                      <div className="text-[11px] text-zinc-400">{item.description}</div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono-num text-zinc-300">{remaining}x frei</span>
                      <button
                        disabled={remaining <= 0 || selectedIds.length >= 4 || isMixing || Boolean(lastResult)}
                        onClick={() => handleSelect(id)}
                        className="rounded bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-500 disabled:opacity-40"
                      >
                        + Hinzufügen
                      </button>
                    </div>
                  </div>
                );
              })}
              {availableItems.length === 0 && (
                <div className="rounded border border-zinc-800 bg-zinc-900 p-4 text-xs text-zinc-400">
                  Dein Rucksack enthält keine passenden Zutaten zum Mischen.
                </div>
              )}
            </div>
          </div>

          {/* Right: Mixer Chamber & Controls */}
          <div className="flex flex-col justify-between rounded-xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-amber-400" />
                  Mixer-Kammer ({selectedIds.length} / 4 Zutaten)
                </h3>
                {selectedIds.length > 0 && !isMixing && !lastResult && (
                  <button
                    onClick={() => setSelectedIds([])}
                    className="text-xs text-zinc-400 hover:text-red-400 underline"
                  >
                    Alle entfernen
                  </button>
                )}
              </div>

              {/* Slots */}
              <div className="grid grid-cols-2 gap-3">
                {[0, 1, 2, 3].map((slotIdx) => {
                  const itemId = selectedIds[slotIdx];
                  const item = itemId ? ITEMS[itemId] : null;
                  return (
                    <div
                      key={slotIdx}
                      className={`flex h-20 flex-col items-center justify-center rounded-xl border border-dashed p-2 text-center transition-all ${
                        item
                          ? 'border-emerald-500/60 bg-emerald-950/30'
                          : 'border-zinc-700 bg-zinc-900/50 text-zinc-500'
                      }`}
                    >
                      {item ? (
                        <>
                          <span className="text-xs font-bold text-white truncate max-w-full" style={{ color: item.color }}>
                            {item.name}
                          </span>
                          <button
                            disabled={isMixing || Boolean(lastResult)}
                            onClick={() => handleRemove(slotIdx)}
                            className="mt-1 text-[10px] text-red-400 hover:underline"
                          >
                            Entfernen
                          </button>
                        </>
                      ) : (
                        <span className="text-xs text-zinc-500">Zutat {slotIdx + 1}</span>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Mixing Animation or Result Banner */}
              {isMixing && (
                <div className="rounded-xl border border-emerald-500/50 bg-emerald-950/40 p-4 text-center space-y-2">
                  <div className="text-xs font-semibold text-emerald-300 animate-pulse">
                    Mixer rotiert und verarbeitet Zutaten...
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded bg-zinc-800">
                    <div className="h-full bg-emerald-500 transition-all duration-75" style={{ width: `${mixingProgress}%` }} />
                  </div>
                </div>
              )}

              {lastResult && (
                <div className="rounded-xl border border-amber-500/60 bg-amber-950/40 p-4 space-y-2 text-center">
                  <div className="flex items-center justify-center gap-1.5 text-amber-400 font-bold text-sm">
                    <CheckCircle className="h-5 w-5" />
                    Mischung erfolgreich!
                  </div>
                  <div className="text-base font-bold text-white">{lastResult.name}</div>
                  <div className="text-xs text-zinc-300">{lastResult.description}</div>
                  <div className="flex justify-center gap-4 text-xs font-mono-num pt-1">
                    <span className="text-amber-300">Seltenheit: {lastResult.rarity}</span>
                    <span className="text-emerald-400">Qualität: {lastResult.qualityScore}%</span>
                    <span className="text-sky-400">Wert: ${lastResult.streetPrice}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Action Button */}
            <div>
              {lastResult ? (
                <button
                  onClick={() => {
                    setSelectedIds([]);
                    setLastResult(null);
                  }}
                  className="w-full rounded-lg bg-emerald-600 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-500 shadow-lg"
                >
                  Nächste Mischung starten
                </button>
              ) : (
                <button
                  disabled={selectedIds.length === 0 || isMixing}
                  onClick={startMixing}
                  className="w-full rounded-lg bg-emerald-600 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-40 shadow-lg"
                >
                  {isMixing ? 'Mischvorgang läuft...' : `Mischung starten (${selectedIds.length}/4 Zutaten)`}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
