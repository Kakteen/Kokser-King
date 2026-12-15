import React, { useState } from 'react';
import { Globe2, Lock, Sparkles, X } from 'lucide-react';
import type {
  CityProgressPreset,
  WorldDifficulty,
  WorldPreviewTheme,
  WorldSummary,
} from '../game/multiplayerTypes';
import { PREVIEW_THEME_OPTIONS, WorldPreviewArt } from './WorldPreviewArt';

interface CreateWorldModalProps {
  mode: 'create' | 'edit';
  initialWorld?: WorldSummary;
  onClose: () => void;
  onSubmitCreate?: (payload: {
    name: string;
    description: string;
    visibility: 'public' | 'private';
    maxPlayers: number;
    difficulty: WorldDifficulty;
    startingCash: number;
    cityProgress: CityProgressPreset;
    cheatsEnabled: boolean;
    previewTheme: WorldPreviewTheme;
  }) => Promise<void>;
  onSubmitEdit?: (patch: {
    name: string;
    description: string;
    visibility: 'public' | 'private';
    maxPlayers: number;
    cheatsEnabled: boolean;
  }) => Promise<void>;
}

export const CreateWorldModal: React.FC<CreateWorldModalProps> = ({
  mode,
  initialWorld,
  onClose,
  onSubmitCreate,
  onSubmitEdit,
}) => {
  const [name, setName] = useState(initialWorld?.name ?? '');
  const [description, setDescription] = useState(initialWorld?.description ?? '');
  const [visibility, setVisibility] = useState<'public' | 'private'>(
    initialWorld?.visibility ?? 'private'
  );
  const [maxPlayers, setMaxPlayers] = useState(initialWorld?.maxPlayers ?? 8);
  const [difficulty, setDifficulty] = useState<WorldDifficulty>(
    initialWorld?.difficulty ?? 'normal'
  );
  const [startingCash, setStartingCash] = useState(initialWorld?.startingCash ?? 280);
  const [cityProgress, setCityProgress] = useState<CityProgressPreset>(
    initialWorld?.cityProgress ?? 'neu'
  );
  const [cheatsEnabled, setCheatsEnabled] = useState(initialWorld?.cheatsEnabled ?? false);
  const [previewTheme, setPreviewTheme] = useState<WorldPreviewTheme>(
    initialWorld?.previewTheme ?? 'downtown_sunset'
  );
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      if (mode === 'create' && onSubmitCreate) {
        await onSubmitCreate({
          name,
          description,
          visibility,
          maxPlayers,
          difficulty,
          startingCash,
          cityProgress,
          cheatsEnabled,
          previewTheme,
        });
      } else if (mode === 'edit' && onSubmitEdit) {
        await onSubmitEdit({
          name,
          description,
          visibility,
          maxPlayers,
          cheatsEnabled,
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Speichern fehlgeschlagen.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-zinc-700 bg-zinc-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div>
            <h2 className="font-['Chakra_Petch'] text-xl font-bold text-white">
              {mode === 'create' ? 'Neue Welt erstellen' : `Welt bearbeiten: ${initialWorld?.name}`}
            </h2>
            <p className="text-xs text-zinc-400">
              {mode === 'create'
                ? 'Konfiguriere deine eigene persistente Online-Stadt für dich und Freunde.'
                : 'Passe Sichtbarkeit, Spielerlimit und Einstellungen deiner Welt an.'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto p-6">
          {mode === 'create' && (
            <div className="overflow-hidden rounded-xl border border-zinc-800">
              <WorldPreviewArt theme={previewTheme} className="h-32 w-full" />
              <div className="grid grid-cols-2 gap-2 bg-zinc-950 p-2 sm:grid-cols-4">
                {PREVIEW_THEME_OPTIONS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setPreviewTheme(t.id)}
                    className={`rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition ${
                      previewTheme === t.id
                        ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                        : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white'
                    }`}
                  >
                    <div className="font-bold">{t.label}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-300">Weltname *</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={42}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="z.B. Riverview Syndikat"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-300">
                Sichtbarkeit
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setVisibility('private')}
                  className={`flex items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-bold ${
                    visibility === 'private'
                      ? 'border-amber-500 bg-amber-500/15 text-amber-300'
                      : 'border-zinc-700 bg-zinc-950 text-zinc-400'
                  }`}
                >
                  <Lock className="h-3.5 w-3.5" />
                  Privat
                </button>
                <button
                  type="button"
                  onClick={() => setVisibility('public')}
                  className={`flex items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-bold ${
                    visibility === 'public'
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                      : 'border-zinc-700 bg-zinc-950 text-zinc-400'
                  }`}
                >
                  <Globe2 className="h-3.5 w-3.5" />
                  Öffentlich
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-300">
              Weltbeschreibung
            </label>
            <textarea
              rows={2}
              maxLength={180}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Beschreibe Regeln, Ziele oder eure Crew..."
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 flex items-center justify-between text-xs font-semibold text-zinc-300">
                <span>Maximale Spieleranzahl</span>
                <span className="font-mono-num font-bold text-emerald-400">{maxPlayers} Spieler</span>
              </label>
              <input
                type="range"
                min={2}
                max={16}
                step={1}
                value={maxPlayers}
                onChange={(e) => setMaxPlayers(Number(e.target.value))}
                className="w-full accent-emerald-500"
              />
              <div className="flex justify-between text-[10px] text-zinc-500">
                <span>2</span>
                <span>8</span>
                <span>16</span>
              </div>
            </div>

            {mode === 'create' && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-300">
                  Schwierigkeitsgrad
                </label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as WorldDifficulty)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500"
                >
                  <option value="leicht">Leicht (Ruhigere Polizei, +20 Benzie-Startruf)</option>
                  <option value="normal">Normal (Ausgewogenes Schedule-Tempo)</option>
                  <option value="schwer">Schwer (Schnellerer Zyklus, strengere Streifen)</option>
                  <option value="kartell">Kartell-Krieg (Nachtstart, Benzie-Ruf -15)</option>
                </select>
              </div>
            )}
          </div>

          {mode === 'create' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-300">
                  Startkapital ($)
                </label>
                <select
                  value={startingCash}
                  onChange={(e) => setStartingCash(Number(e.target.value))}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500"
                >
                  <option value={150}>$150 — Straßenstart (Hardcore)</option>
                  <option value={280}>$280 — Standard-Start</option>
                  <option value={1000}>$1.000 — Schneller Aufbau</option>
                  <option value={5000}>$5.000 — Großes Syndikat</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-300">
                  Stadtfortschritt beim Start
                </label>
                <select
                  value={cityProgress}
                  onChange={(e) => setCityProgress(e.target.value as CityProgressPreset)}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-emerald-500"
                >
                  <option value="neu">Neu (Nur Downtown freigeschaltet)</option>
                  <option value="erweitert">Erweitert (4 Gebiete &amp; Start-Level 2)</option>
                  <option value="voll">Voll freigeschaltet (Alle 8 Gebiete &amp; Level 4)</option>
                </select>
              </div>
            </div>
          )}

          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950/75 px-4 py-3">
            <div className="flex items-center gap-2.5">
              <Sparkles className="h-4 w-4 text-amber-400" />
              <div>
                <div className="text-xs font-bold text-white">Cheats erlauben</div>
                <div className="text-[11px] text-zinc-400">
                  Ermöglicht Admin-Befehle (/givecash, /unlockall, /clearheat) für Besitzer &amp; Admins.
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={cheatsEnabled}
              onChange={(e) => setCheatsEnabled(e.target.checked)}
              className="h-4 w-4 accent-amber-500"
            />
          </label>

          {error && (
            <div className="rounded-lg border border-red-700/60 bg-red-950/60 px-3 py-2 text-xs text-red-200">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-700 bg-zinc-800 px-4 py-2 text-xs font-semibold text-zinc-300 hover:text-white"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-emerald-500 px-5 py-2 text-xs font-extrabold text-zinc-950 shadow-lg hover:bg-emerald-400 disabled:opacity-50"
            >
              {saving ? 'Speichere...' : mode === 'create' ? 'Welt erstellen' : 'Änderungen speichern'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
