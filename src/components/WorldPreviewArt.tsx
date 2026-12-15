import React from 'react';
import type { WorldPreviewTheme } from '../game/multiplayerTypes';

export const PREVIEW_THEME_OPTIONS: {
  id: WorldPreviewTheme;
  label: string;
  subtitle: string;
}[] = [
  { id: 'downtown_sunset', label: 'Downtown Golden Hour', subtitle: 'Sonnenuntergang & Wasserturm' },
  { id: 'harbor_dusk', label: 'Hafen-Dämmerung', subtitle: 'Container-Terminal & Kai-Lichter' },
  { id: 'benzie_crimson', label: 'Benzie-Kartell Viertel', subtitle: 'Rotes Neon & gepanzerte Konvois' },
  { id: 'luxury_night', label: 'Luxus-Skyline Nacht', subtitle: 'Penthouses & violette Skyline' },
];

export const WorldPreviewArt: React.FC<{
  theme: WorldPreviewTheme;
  className?: string;
}> = ({ theme, className = 'h-36 w-full' }) => {
  if (theme === 'downtown_sunset') {
    return (
      <div className={`relative overflow-hidden bg-zinc-900 ${className}`}>
        <img
          src="/assets/aistudio/image_bb40619e.png"
          alt="Downtown Vorschau"
          className="h-full w-full object-cover object-center opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/25 to-transparent" />
      </div>
    );
  }

  const palette =
    theme === 'benzie_crimson'
      ? {
          bg: 'from-rose-950 via-red-900/70 to-zinc-950',
          sun: 'bg-red-500/80',
          accent: '#ef4444',
          window: '#fca5a5',
        }
      : theme === 'harbor_dusk'
        ? {
            bg: 'from-sky-950 via-cyan-900/60 to-zinc-950',
            sun: 'bg-amber-400/75',
            accent: '#0ea5e9',
            window: '#7dd3fc',
          }
        : {
            bg: 'from-purple-950 via-indigo-950 to-zinc-950',
            sun: 'bg-fuchsia-400/75',
            accent: '#a855f7',
            window: '#e9d5ff',
          };

  return (
    <div className={`relative overflow-hidden bg-gradient-to-b ${palette.bg} ${className}`}>
      <div
        className={`absolute right-8 top-4 h-12 w-12 rounded-full blur-[1px] ${palette.sun}`}
      />
      <svg
        viewBox="0 0 320 120"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
      >
        <rect x="0" y="96" width="320" height="24" fill="#09090b" />
        <rect x="14" y="48" width="32" height="48" fill="#18181b" />
        <rect x="52" y="30" width="38" height="66" fill="#27272a" />
        <rect x="96" y="54" width="28" height="42" fill="#18181b" />
        <rect x="132" y="22" width="44" height="74" fill="#1f1f23" />
        <rect x="184" y="42" width="36" height="54" fill="#27272a" />
        <rect x="228" y="28" width="42" height="68" fill="#18181b" />
        <rect x="276" y="50" width="34" height="46" fill="#27272a" />
        {/* Lit Skyline Accents */}
        <rect x="58" y="38" width="8" height="6" fill={palette.window} opacity="0.85" />
        <rect x="72" y="38" width="8" height="6" fill={palette.window} opacity="0.65" />
        <rect x="58" y="52" width="8" height="6" fill={palette.window} opacity="0.7" />
        <rect x="140" y="32" width="10" height="7" fill={palette.window} opacity="0.9" />
        <rect x="158" y="32" width="10" height="7" fill={palette.window} opacity="0.55" />
        <rect x="140" y="48" width="10" height="7" fill={palette.window} opacity="0.7" />
        <rect x="236" y="36" width="9" height="6" fill={palette.window} opacity="0.8" />
        <rect x="252" y="36" width="9" height="6" fill={palette.window} opacity="0.9" />
        <rect x="0" y="95" width="320" height="2" fill={palette.accent} opacity="0.85" />
      </svg>
      <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-transparent to-transparent" />
    </div>
  );
};
