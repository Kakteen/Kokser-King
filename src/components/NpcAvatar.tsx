import React from 'react';

interface NpcAvatarProps {
  npcId: string;
  name: string;
  shirtColor: string;
  hairColor: string;
  size?: 'sm' | 'md' | 'lg';
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const SKIN_TONES = ['#f3cfb6', '#e6b89c', '#c9936e', '#9c6744', '#f6dac4'];
const BG_TONES = ['#18181b', '#1e293b', '#1f2421', '#27202b', '#1c242b'];

export const NpcAvatar: React.FC<NpcAvatarProps> = ({
  npcId,
  name,
  shirtColor,
  hairColor,
  size = 'md',
}) => {
  const seed = hashSeed(npcId || name);
  const skin = SKIN_TONES[seed % SKIN_TONES.length];
  const bg = BG_TONES[(seed >> 3) % BG_TONES.length];
  const hairStyle = (seed >> 6) % 3;
  const hasGlasses = (seed >> 9) % 4 === 0;

  const sizeClass =
    size === 'sm' ? 'h-9 w-9' : size === 'lg' ? 'h-12 w-12' : 'h-10 w-10';

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-lg border border-zinc-700/80 ${sizeClass}`}
      style={{ backgroundColor: bg }}
      aria-label={name}
    >
      <svg viewBox="0 0 48 48" className="h-full w-full">
        <defs>
          <linearGradient id={`bg_${npcId}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={shirtColor} stopOpacity="0.22" />
            <stop offset="100%" stopColor="#09090b" stopOpacity="0.65" />
          </linearGradient>
        </defs>
        <rect width="48" height="48" fill={`url(#bg_${npcId})`} />

        {/* Shoulders / Jacket */}
        <path d="M8 48 C8 34, 16 31, 24 31 C32 31, 40 34, 40 48 Z" fill={shirtColor} />
        <path d="M19 31 L24 37 L29 31 Z" fill="rgba(0,0,0,0.22)" />

        {/* Neck & Head */}
        <rect x="20.5" y="25" width="7" height="7" rx="3" fill={skin} />
        <circle cx="24" cy="20" r="9.2" fill={skin} />

        {/* Hair Variants */}
        {hairStyle === 0 && (
          <path
            d="M14.5 19 C14.5 11, 33.5 11, 33.5 19 C31 15, 17 15, 14.5 19 Z"
            fill={hairColor}
          />
        )}
        {hairStyle === 1 && (
          <>
            <path
              d="M14.5 21 C14 10.5, 34 10.5, 33.5 21 C32 14.5, 16 14.5, 14.5 21 Z"
              fill={hairColor}
            />
            <rect x="14.2" y="18" width="2.5" height="9" rx="1.2" fill={hairColor} />
            <rect x="31.3" y="18" width="2.5" height="9" rx="1.2" fill={hairColor} />
          </>
        )}
        {hairStyle === 2 && (
          <path
            d="M15 17 C16 10.5, 32 10.5, 33 17 C29 14.5, 19 14.5, 15 17 Z"
            fill={hairColor}
          />
        )}

        {/* Eyes */}
        <circle cx="20.6" cy="20.2" r="1.1" fill="#18181b" />
        <circle cx="27.4" cy="20.2" r="1.1" fill="#18181b" />

        {/* Optional Glasses */}
        {hasGlasses && (
          <g stroke="#e4e4e7" strokeWidth="1.1" fill="none" opacity="0.85">
            <rect x="17.8" y="18.2" width="5.2" height="3.8" rx="1" />
            <rect x="25" y="18.2" width="5.2" height="3.8" rx="1" />
            <line x1="23" y1="20" x2="25" y2="20" />
          </g>
        )}

        {/* Smile */}
        <path
          d="M21.2 24.4 Q24 26.4 26.8 24.4"
          fill="none"
          stroke="rgba(24,24,27,0.7)"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
};
