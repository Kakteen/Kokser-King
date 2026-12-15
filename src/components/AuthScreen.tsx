import React, { useState } from 'react';
import { Globe2, Lock, LogIn, Play, ShieldCheck, UserPlus } from 'lucide-react';
import { multiplayerClient, type UserAccount } from '../game/multiplayerClient';

interface AuthScreenProps {
  onAuthenticated: (user: UserAccount) => void;
  onPlayOfflineSolo: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  onAuthenticated,
  onPlayOfflineSolo,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res =
        mode === 'register'
          ? await multiplayerClient.register(username, displayName || username, password)
          : await multiplayerClient.login(username, password);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verbindung zum Server fehlgeschlagen.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen w-screen items-center justify-center overflow-y-auto bg-zinc-950 p-4">
      {/* Golden-hour atmospheric backdrop */}
      <div
        className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-25"
        style={{ backgroundImage: 'url(/assets/aistudio/image_bb40619e.png)' }}
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-zinc-950/80 via-zinc-950/90 to-zinc-950" />

      <div className="relative z-10 grid w-full max-w-4xl grid-cols-1 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/95 shadow-2xl md:grid-cols-12">
        {/* Left Feature Summary */}
        <div className="flex flex-col justify-between border-b border-zinc-800 bg-gradient-to-br from-zinc-900 via-zinc-900 to-amber-950/30 p-7 md:col-span-6 md:border-b-0 md:border-r">
          <div>
            <div className="inline-flex items-center gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs font-bold tracking-wider text-amber-300">
              <Globe2 className="h-3.5 w-3.5" />
              ONLINE MULTIPLAYER &amp; WELTENSYSTEM
            </div>
            <h1 className="mt-4 font-['Chakra_Petch'] text-3xl font-bold tracking-tight text-white">
              SYNDICAT I
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-zinc-300">
              Gründe dein Untergrund-Imperium allein oder gemeinsam mit bis zu 16 Spielern in
              dauerhaft gespeicherten 3D-Städten — inklusive Benzie-Kartell, 8 freischaltbaren
              Stadtteilen, Fahrzeugen, Handel und Co-op-Geschäften.
            </p>
          </div>

          <div className="mt-6 space-y-2.5 text-xs text-zinc-300">
            <div className="flex items-center gap-2.5 rounded-lg border border-zinc-800 bg-zinc-950/65 px-3 py-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>Dauerhafte Server-Speicherung aller Welten, Geschäfte, Gebiete &amp; Spieler</span>
            </div>
            <div className="flex items-center gap-2.5 rounded-lg border border-zinc-800 bg-zinc-950/65 px-3 py-2">
              <Lock className="h-4 w-4 shrink-0 text-amber-400" />
              <span>Private &amp; öffentliche Welten mit Rollen-System, Freunden &amp; Einladungen</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onPlayOfflineSolo}
            className="mt-6 flex items-center justify-center gap-2 rounded-lg border border-zinc-700 bg-zinc-800/80 px-4 py-2.5 text-xs font-semibold text-zinc-200 transition hover:bg-zinc-800 hover:text-white"
          >
            <Play className="h-3.5 w-3.5 text-emerald-400" />
            Lokal im Einzelspieler fortfahren (ohne Konto)
          </button>
        </div>

        {/* Right Login / Register Form */}
        <div className="p-7 md:col-span-6">
          <div className="flex rounded-lg border border-zinc-800 bg-zinc-950 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-2 text-xs font-bold transition ${
                mode === 'login' ? 'bg-amber-500 text-zinc-950' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <LogIn className="h-3.5 w-3.5" />
              Anmelden
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-2 text-xs font-bold transition ${
                mode === 'register'
                  ? 'bg-emerald-500 text-zinc-950'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              Konto erstellen
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-300">
                Spielername (Eindeutig für Freunde &amp; Einladungen)
              </label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={20}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="z.B. Rico_Boss"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-amber-500"
              />
            </div>

            {mode === 'register' && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-300">
                  Anzeigename (optional)
                </label>
                <input
                  type="text"
                  maxLength={28}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="z.B. Rico Benzie"
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-zinc-300">Passwort</label>
              <input
                type="password"
                required
                minLength={4}
                maxLength={64}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mindestens 4 Zeichen"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-amber-500"
              />
            </div>

            {error && (
              <div className="rounded-lg border border-red-700/60 bg-red-950/60 px-3 py-2 text-xs font-medium text-red-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-emerald-500 py-2.5 text-sm font-extrabold text-zinc-950 shadow-lg transition hover:bg-emerald-400 disabled:opacity-50"
            >
              {loading
                ? 'Verbinde mit Server...'
                : mode === 'register'
                  ? 'Konto erstellen & zu „MEINE WELTEN“'
                  : 'Anmelden & zu „MEINE WELTEN“'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
