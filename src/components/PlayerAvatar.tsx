import React from 'react';
import { AVATAR_PRESETS, RANK_TIERS } from '../data/partyCatalog';
import type { RankTitle } from '../types/party';

interface PlayerEmblemProps {
  nickname: string;
  avatarId: string;
  avatarUrl?: string;
  size?: 'sm' | 'md' | 'lg';
  isBot?: boolean;
}

export const PlayerEmblem: React.FC<PlayerEmblemProps> = ({
  nickname,
  avatarId,
  avatarUrl,
  size = 'md',
  isBot = false,
}) => {
  const preset = AVATAR_PRESETS.find((a) => a.id === avatarId) || AVATAR_PRESETS[0];
  const dims = size === 'sm' ? 'w-9 h-9' : size === 'lg' ? 'w-16 h-16' : 'w-12 h-12';

  return (
    <div
      className={`${dims} relative rounded-xl overflow-hidden shrink-0 border-2 shadow-md flex items-center justify-center`}
      style={{
        borderColor: preset.accent,
        backgroundColor: preset.bg,
      }}
    >
      {avatarUrl ? (
        <img src={avatarUrl} alt={nickname} className="w-full h-full object-cover" />
      ) : (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <defs>
            <linearGradient id={`av_${preset.id}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={preset.bg} />
              <stop offset="100%" stopColor="#050814" />
            </linearGradient>
          </defs>
          <rect width="64" height="64" fill={`url(#av_${preset.id})`} />
          <path d="M32 6 L56 16 V34 C56 47 45 56 32 60 C19 56 8 47 8 34 V16 Z" fill="none" stroke={preset.accent} strokeOpacity="0.45" strokeWidth="2" />
          {isBot ? (
            <g fill={preset.accent}>
              <rect x="19" y="23" width="26" height="20" rx="5" fillOpacity="0.22" stroke={preset.accent} strokeWidth="2.5" />
              <rect x="24" y="29" width="5" height="5" rx="1.5" />
              <rect x="35" y="29" width="5" height="5" rx="1.5" />
              <path d="M26 38 H38" stroke={preset.accent} strokeWidth="2.5" strokeLinecap="round" />
              <line x1="32" y1="14" x2="32" y2="23" stroke={preset.accent} strokeWidth="2.5" />
              <circle cx="32" cy="13" r="3" />
            </g>
          ) : (
            <g>
              <path d="M18 52 C18 41 24 37 32 37 C40 37 46 41 46 52 Z" fill={preset.accent} fillOpacity="0.28" stroke={preset.accent} strokeWidth="2" />
              <polygon points="32,14 42,24 38,34 26,34 22,24" fill={preset.accent} fillOpacity="0.88" />
              <polygon points="24,18 32,11 40,18 36,22 28,22" fill="#fef3c7" fillOpacity="0.85" />
            </g>
          )}
        </svg>
      )}
    </div>
  );
};

export const RankCrestBadge: React.FC<{ rankTitle: RankTitle | string; compact?: boolean }> = ({
  rankTitle,
  compact = false,
}) => {
  const tier = RANK_TIERS.find((t) => t.title === rankTitle) || RANK_TIERS[0];

  return (
    <span
      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-xs font-semibold tracking-wide"
      style={{
        borderColor: `${tier.color}66`,
        backgroundColor: `${tier.color}18`,
        color: tier.color,
      }}
    >
      <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0">
        <polygon
          points="12,2 21,7 19,17 12,22 5,17 3,7"
          fill={tier.color}
          fillOpacity="0.25"
          stroke={tier.color}
          strokeWidth="2"
        />
        <polygon points="12,6 15,12 12,18 9,12" fill={tier.color} />
      </svg>
      {!compact && <span>{tier.title}</span>}
    </span>
  );
};
