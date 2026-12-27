import React, { useId, useState } from 'react';
import type { AiPersonaId } from '../engine/types';
import { useLanguage } from '../i18n';

export interface CharacterAvatarProps {
  avatarKey: AiPersonaId | 'player';
  name: string;
  accentColor: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  isActive?: boolean;
  isDealer?: boolean;
  className?: string;
}

const PHOTO_AVATARS = new Set<AiPersonaId | 'player'>(['viktor', 'camilla', 'merlin']);

const SIZE_CONFIG: Record<
  NonNullable<CharacterAvatarProps['size']>,
  {
    wrapper: string;
    ringInset: string;
    bezelPad: string;
    dealerBadge: string;
    dealerText: string;
  }
> = {
  xs: {
    wrapper: 'w-6 h-6',
    ringInset: '-inset-[3px]',
    bezelPad: 'p-[1.5px]',
    dealerBadge: 'w-3.5 h-3.5 -bottom-0.5 -right-0.5',
    dealerText: 'text-[8px]',
  },
  sm: {
    wrapper: 'w-9 h-9',
    ringInset: '-inset-[4px]',
    bezelPad: 'p-[2px]',
    dealerBadge: 'w-4 h-4 -bottom-0.5 -right-0.5',
    dealerText: 'text-[9px]',
  },
  md: {
    wrapper: 'w-12 h-12',
    ringInset: '-inset-[5px]',
    bezelPad: 'p-[2.5px]',
    dealerBadge: 'w-[19px] h-[19px] -bottom-0.5 -right-0.5',
    dealerText: 'text-[10px]',
  },
  lg: {
    wrapper: 'w-16 h-16',
    ringInset: '-inset-[6px]',
    bezelPad: 'p-[3px]',
    dealerBadge: 'w-6 h-6 -bottom-0.5 -right-0.5',
    dealerText: 'text-[11px]',
  },
  xl: {
    wrapper: 'w-20 h-20',
    ringInset: '-inset-[7px]',
    bezelPad: 'p-[3.5px]',
    dealerBadge: 'w-7 h-7 -bottom-0.5 -right-0.5',
    dealerText: 'text-xs',
  },
};

/**
 * Multi-layered painterly SVG portrait busts crafted to harmonize seamlessly with
 * the painted oil portraits (`viktor.jpg`, `camilla.jpg`, `merlin.jpg`) inside
 * the identical antique-brass guild medallion.
 */
const PainterlyPortraitSvg: React.FC<{
  avatarKey: 'elene' | 'felix' | 'luna' | 'player';
  uid: string;
  name: string;
}> = ({ avatarKey, uid, name }) => {
  return (
    <svg
      viewBox="0 0 120 120"
      className="h-full w-full block"
      role="img"
      aria-label={name}
    >
      <defs>
        {/* Shared warm lantern vignette for oil-painting atmosphere */}
        <radialGradient id={`${uid}-vignette`} cx="50%" cy="46%" r="56%">
          <stop offset="52%" stopColor="#000000" stopOpacity="0" />
          <stop offset="86%" stopColor="#090604" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#050302" stopOpacity="0.62" />
        </radialGradient>

        {avatarKey === 'elene' && (
          <>
            <radialGradient id={`${uid}-bg`} cx="36%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#2c6352" />
              <stop offset="48%" stopColor="#14352b" />
              <stop offset="100%" stopColor="#071713" />
            </radialGradient>
            <linearGradient id={`${uid}-cloak`} x1="20%" y1="0%" x2="80%" y2="100%">
              <stop offset="0%" stopColor="#266e50" />
              <stop offset="55%" stopColor="#124231" />
              <stop offset="100%" stopColor="#092118" />
            </linearGradient>
            <radialGradient id={`${uid}-skin`} cx="40%" cy="34%" r="64%">
              <stop offset="0%" stopColor="#f9ead8" />
              <stop offset="58%" stopColor="#e5c5a6" />
              <stop offset="100%" stopColor="#b99070" />
            </radialGradient>
            <linearGradient id={`${uid}-hair`} x1="15%" y1="10%" x2="85%" y2="95%">
              <stop offset="0%" stopColor="#f4f8fa" />
              <stop offset="45%" stopColor="#cdd8e0" />
              <stop offset="100%" stopColor="#7b8d9c" />
            </linearGradient>
          </>
        )}

        {avatarKey === 'felix' && (
          <>
            <radialGradient id={`${uid}-bg`} cx="34%" cy="30%" r="74%">
              <stop offset="0%" stopColor="#582962" />
              <stop offset="48%" stopColor="#2b1438" />
              <stop offset="100%" stopColor="#110818" />
            </radialGradient>
            <linearGradient id={`${uid}-cloak`} x1="15%" y1="0%" x2="85%" y2="100%">
              <stop offset="0%" stopColor="#6a2c75" />
              <stop offset="55%" stopColor="#3c1747" />
              <stop offset="100%" stopColor="#1e0a26" />
            </linearGradient>
            <radialGradient id={`${uid}-skin`} cx="38%" cy="34%" r="65%">
              <stop offset="0%" stopColor="#f6dcc0" />
              <stop offset="60%" stopColor="#d9aa80" />
              <stop offset="100%" stopColor="#9c6a46" />
            </radialGradient>
            <linearGradient id={`${uid}-hat`} x1="10%" y1="10%" x2="90%" y2="90%">
              <stop offset="0%" stopColor="#893899" />
              <stop offset="55%" stopColor="#4f1c5d" />
              <stop offset="100%" stopColor="#250b2e" />
            </linearGradient>
            <linearGradient id={`${uid}-plume`} x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#a61e4d" />
              <stop offset="55%" stopColor="#e8598a" />
              <stop offset="100%" stopColor="#f5d58c" />
            </linearGradient>
          </>
        )}

        {avatarKey === 'luna' && (
          <>
            <radialGradient id={`${uid}-bg`} cx="40%" cy="26%" r="74%">
              <stop offset="0%" stopColor="#25548f" />
              <stop offset="52%" stopColor="#132c52" />
              <stop offset="100%" stopColor="#081226" />
            </radialGradient>
            <linearGradient id={`${uid}-hood`} x1="18%" y1="8%" x2="86%" y2="96%">
              <stop offset="0%" stopColor="#3574bd" />
              <stop offset="52%" stopColor="#1c457c" />
              <stop offset="100%" stopColor="#0d2345" />
            </linearGradient>
            <radialGradient id={`${uid}-skin`} cx="40%" cy="35%" r="64%">
              <stop offset="0%" stopColor="#fbe6d2" />
              <stop offset="60%" stopColor="#e5be9e" />
              <stop offset="100%" stopColor="#b58665" />
            </radialGradient>
            <linearGradient id={`${uid}-hair`} x1="20%" y1="10%" x2="80%" y2="90%">
              <stop offset="0%" stopColor="#6f412f" />
              <stop offset="60%" stopColor="#45251a" />
              <stop offset="100%" stopColor="#24120c" />
            </linearGradient>
          </>
        )}

        {avatarKey === 'player' && (
          <>
            <radialGradient id={`${uid}-bg`} cx="50%" cy="32%" r="72%">
              <stop offset="0%" stopColor="#2a6855" />
              <stop offset="48%" stopColor="#11342a" />
              <stop offset="100%" stopColor="#061410" />
            </radialGradient>
            <linearGradient id={`${uid}-hood`} x1="18%" y1="6%" x2="84%" y2="96%">
              <stop offset="0%" stopColor="#1d5946" />
              <stop offset="50%" stopColor="#0e3429" />
              <stop offset="100%" stopColor="#071b15" />
            </linearGradient>
            <radialGradient id={`${uid}-shadowface`} cx="50%" cy="46%" r="54%">
              <stop offset="0%" stopColor="#1c1512" />
              <stop offset="68%" stopColor="#0d0a09" />
              <stop offset="100%" stopColor="#050404" />
            </radialGradient>
            <linearGradient id={`${uid}-gold`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fff0be" />
              <stop offset="48%" stopColor="#d7aa55" />
              <stop offset="100%" stopColor="#87601f" />
            </linearGradient>
          </>
        )}
      </defs>

      {/* ==================== ELENE: Silver-Leaf Elven Strategist ==================== */}
      {avatarKey === 'elene' && (
        <g>
          <rect width="120" height="120" fill={`url(#${uid}-bg)`} />
          {/* Soft lantern halo */}
          <circle cx="48" cy="40" r="34" fill="#a7f3d0" opacity="0.1" />
          {/* Back flowing silver hair */}
          <path
            d="M32 48C27 64 25 84 22 106H98C95 84 93 64 88 48C84 28 74 18 60 18C46 18 36 28 32 48Z"
            fill={`url(#${uid}-hair)`}
          />
          {/* Emerald velvet cloak shoulders */}
          <path
            d="M14 120C18 96 33 83 60 83C87 83 102 96 106 120H14Z"
            fill={`url(#${uid}-cloak)`}
          />
          {/* High elven cloak lapels with silver trim */}
          <path
            d="M35 88L53 116H67L85 88C77 84 68 82 60 82C52 82 43 84 35 88Z"
            fill="#0b281e"
          />
          <path
            d="M36 89L54 114M84 89L66 114"
            stroke="#cbd8df"
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.72"
          />
          {/* Neck */}
          <path d="M52 74H68L70 92C64 96 56 96 50 92L52 74Z" fill={`url(#${uid}-skin)`} />
          <path d="M52 75C56 80 64 80 68 75V81C63 85 57 85 52 81V75Z" fill="#9a7256" opacity="0.38" />
          {/* Pointed Elven ears peeking out */}
          <path d="M38 52L27 46L37 60Z" fill="#e5c5a6" />
          <path d="M82 52L93 46L83 60Z" fill="#d3af8f" />
          {/* Sculpted face oval */}
          <path
            d="M40 47C40 31 49 24 60 24C71 24 80 31 80 47C80 62 71 77 60 79C49 77 40 62 40 47Z"
            fill={`url(#${uid}-skin)`}
          />
          {/* Soft warm blush & nose shadow */}
          <ellipse cx="48" cy="60" rx="5" ry="2.5" fill="#d98b7c" opacity="0.22" />
          <ellipse cx="72" cy="60" rx="5" ry="2.5" fill="#d98b7c" opacity="0.2" />
          <path d="M59.5 52L58.4 61.5L61.2 62.3" stroke="#a67c5e" strokeWidth="1.15" strokeLinecap="round" fill="none" />
          {/* Composed calm brows & emerald-silver eyes */}
          <path d="M46 49.5C49 47.7 53 47.7 56 49.2" stroke="#64748b" strokeWidth="1.35" strokeLinecap="round" fill="none" />
          <path d="M64 49.2C67 47.7 71 47.7 74 49.5" stroke="#64748b" strokeWidth="1.35" strokeLinecap="round" fill="none" />
          <ellipse cx="51.2" cy="53.5" rx="3.4" ry="2.2" fill="#f8fafc" />
          <ellipse cx="68.8" cy="53.5" rx="3.4" ry="2.2" fill="#f8fafc" />
          <circle cx="51.4" cy="53.5" r="1.8" fill="#15803d" />
          <circle cx="68.6" cy="53.5" r="1.8" fill="#15803d" />
          <circle cx="51.8" cy="52.9" r="0.65" fill="#ffffff" />
          <circle cx="69" cy="52.9" r="0.65" fill="#ffffff" />
          <path d="M47.4 53C49.5 51.4 53 51.4 55 53" stroke="#2d2624" strokeWidth="1.1" fill="none" strokeLinecap="round" />
          <path d="M65 53C67 51.4 70.5 51.4 72.6 53" stroke="#2d2624" strokeWidth="1.1" fill="none" strokeLinecap="round" />
          {/* Serene lips */}
          <path d="M55.2 67.5C57.8 68.8 62.2 68.8 64.8 67.5" stroke="#a8645a" strokeWidth="1.45" strokeLinecap="round" fill="none" />
          {/* Parted silver bangs & framing locks */}
          <path
            d="M60 22C47 22 38 30 37 45C42 36 50 32 58 29C52 35 45 43 40 53C38 40 43 26 60 22Z"
            fill="#eef4f7"
          />
          <path
            d="M60 22C73 22 82 30 83 45C78 36 70 32 62 29C68 35 75 43 80 53C82 40 77 26 60 22Z"
            fill="#d4dfe6"
          />
          {/* Silver-leaf circlet resting across brow */}
          <path
            d="M39 40.5C47 36.5 73 36.5 81 40.5"
            stroke="#e2ecf2"
            strokeWidth="2.1"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M52 38L56.5 34.5L60 39.5L63.5 34.5L68 38"
            stroke="#f8fafc"
            strokeWidth="1.4"
            strokeLinejoin="round"
            fill="none"
          />
          {/* Emerald tear jewel on circlet */}
          <path d="M60 36.2L62.5 40.3L60 44L57.5 40.3Z" fill="#22c55e" stroke="#e2ecf2" strokeWidth="0.9" />
          {/* Silver leaf cloak clasp */}
          <path
            d="M60 92L64.5 98.5L60 105L55.5 98.5Z"
            fill="#cbd8df"
            stroke="#0f3d2d"
            strokeWidth="1"
          />
          <circle cx="60" cy="98.5" r="2.2" fill="#34d399" />
        </g>
      )}

      {/* ==================== FELIX: Plumed Amethyst Chaos Trickster ==================== */}
      {avatarKey === 'felix' && (
        <g>
          <rect width="120" height="120" fill={`url(#${uid}-bg)`} />
          <circle cx="44" cy="44" r="32" fill="#e879f9" opacity="0.1" />
          {/* Doublet shoulders & scalloped jester-trickster collar */}
          <path
            d="M12 120C17 95 34 84 60 84C86 84 103 95 108 120H12Z"
            fill={`url(#${uid}-cloak)`}
          />
          <path
            d="M35 89L45 101L53 92L60 105L67 92L75 101L85 89C77 85 68 84 60 84C52 84 43 85 35 89Z"
            fill="#c99c4a"
            stroke="#2a0f33"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          {/* Neck */}
          <path d="M52 75H68L70 90C64 94 56 94 50 90L52 75Z" fill={`url(#${uid}-skin)`} />
          {/* Windswept chestnut hair peeking under hat */}
          <path
            d="M36 47C34 59 36 70 43 74L46 61L74 61L77 74C84 70 86 58 83 45Z"
            fill="#4d2618"
          />
          {/* Face with sharp playful jawline */}
          <path
            d="M42 48C42 35 50 29 60 29C70 29 78 35 78 48C78 63 70 77 60 80C50 77 42 63 42 48Z"
            fill={`url(#${uid}-skin)`}
          />
          {/* Nose & roguish stubble/cheek accent */}
          <path d="M60 53L58.7 61.8L61.8 62.6" stroke="#8e5d3b" strokeWidth="1.2" strokeLinecap="round" fill="none" />
          {/* Mischievous arched brows & bright amber eyes */}
          <path d="M46.5 51.2C49.5 48.2 53.5 48.2 56 50.6" stroke="#3c1d12" strokeWidth="1.6" strokeLinecap="round" fill="none" />
          <path d="M64 50.2C67.5 47.4 71.5 48.4 74 51.4" stroke="#3c1d12" strokeWidth="1.6" strokeLinecap="round" fill="none" />
          <ellipse cx="51.5" cy="54.5" rx="3.2" ry="2.1" fill="#fffaf2" />
          <ellipse cx="68.5" cy="54.5" rx="3.2" ry="2.1" fill="#fffaf2" />
          <circle cx="52.2" cy="54.5" r="1.7" fill="#a16207" />
          <circle cx="69.2" cy="54.5" r="1.7" fill="#a16207" />
          <circle cx="52.7" cy="53.9" r="0.6" fill="#ffffff" />
          <circle cx="69.7" cy="53.9" r="0.6" fill="#ffffff" />
          {/* Asymmetric sly smirk */}
          <path
            d="M53.5 68.2C58 70.5 64 69.5 68 65.4"
            stroke="#6e3627"
            strokeWidth="1.75"
            strokeLinecap="round"
            fill="none"
          />
          {/* Tousled hair tuft */}
          <path d="M43 44C49 48 56 46 61 42C55 41 48 41 43 44Z" fill="#5e2e1d" />
          {/* Dramatic Plume on hat */}
          <path
            d="M78 34C92 22 103 18 106 10C95 10 83 16 74 28Z"
            fill={`url(#${uid}-plume)`}
          />
          <path
            d="M78 33C89 23 98 18 104 12"
            stroke="#fef08a"
            strokeWidth="1.1"
            strokeLinecap="round"
            opacity="0.75"
          />
          {/* Jaunty tilted amethyst trickster hat */}
          <path
            d="M20 45C36 33 78 29 98 37C84 44 43 49 20 45Z"
            fill={`url(#${uid}-hat)`}
            stroke="#e2be76"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <path
            d="M36 40C39 20 55 11 76 15C81 20 82 28 80 35C66 34 49 36 36 40Z"
            fill={`url(#${uid}-hat)`}
            stroke="#2a0f33"
            strokeWidth="1.1"
          />
          {/* Gilded hat ribbon & brass jingle charm */}
          <path d="M36.5 39.2C51 35.5 66 33.8 80 35" stroke="#e2be76" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="80.5" cy="36.2" r="2.8" fill="#f5d58c" stroke="#7d5c24" strokeWidth="0.9" />
        </g>
      )}

      {/* ==================== LUNA: Cerulean Apprentice & Star Clasp ==================== */}
      {avatarKey === 'luna' && (
        <g>
          <rect width="120" height="120" fill={`url(#${uid}-bg)`} />
          {/* Faint celestial stardust dots */}
          <circle cx="24" cy="30" r="1.3" fill="#fde68a" opacity="0.75" />
          <circle cx="94" cy="26" r="1.6" fill="#fde68a" opacity="0.65" />
          <circle cx="98" cy="48" r="1" fill="#bae6fd" opacity="0.7" />
          <circle cx="22" cy="52" r="1.1" fill="#bae6fd" opacity="0.55" />
          {/* Cerulean apprentice hood outer shell */}
          <path
            d="M22 120C21 96 27 72 28 52C29 26 42 15 60 15C78 15 91 26 92 52C93 72 99 96 98 120H22Z"
            fill={`url(#${uid}-hood)`}
          />
          {/* Deep shadowed hood interior */}
          <path
            d="M34 52C34 31 44 22 60 22C76 22 86 31 86 52C86 73 75 88 60 90C45 88 34 73 34 52Z"
            fill="#0b1a36"
          />
          {/* Golden trim outlining hood opening */}
          <path
            d="M33 54C33 30 44 21 60 21C76 21 87 30 87 54C87 72 78 86 60 91C42 86 33 72 33 54Z"
            fill="none"
            stroke="#e2be76"
            strokeWidth="2.1"
          />
          {/* Apprentice mantle shoulders */}
          <path
            d="M12 120C18 96 36 86 60 86C84 86 102 96 108 120H12Z"
            fill={`url(#${uid}-hood)`}
          />
          {/* Soft dark-auburn bob hair inside hood */}
          <path
            d="M37 52C37 33 46 25 60 25C74 25 83 33 83 52C83 66 79 75 74 79H46C41 75 37 66 37 52Z"
            fill={`url(#${uid}-hair)`}
          />
          {/* Neck */}
          <path d="M53 74H67L68 90C63 93 57 93 52 90L53 74Z" fill={`url(#${uid}-skin)`} />
          {/* Warm friendly face */}
          <path
            d="M42 50C42 36 50 30 60 30C70 30 78 36 78 50C78 64 70 76 60 78C50 76 42 64 42 50Z"
            fill={`url(#${uid}-skin)`}
          />
          {/* Rosy friendly cheeks */}
          <ellipse cx="47.5" cy="60.5" rx="4.6" ry="2.6" fill="#f48c8c" opacity="0.28" />
          <ellipse cx="72.5" cy="60.5" rx="4.6" ry="2.6" fill="#f48c8c" opacity="0.28" />
          {/* Soft bangs */}
          <path
            d="M41 44C45 34 53 31 60 31C68 31 75 35 79 44C73 41 66 40 60 37C55 41 47 42 41 44Z"
            fill={`url(#${uid}-hair)`}
          />
          {/* Bright inquisitive sapphire eyes & warm brows */}
          <path d="M46.5 49.5C49.5 48 53 48.2 55.5 49.6" stroke="#45251a" strokeWidth="1.35" strokeLinecap="round" fill="none" />
          <path d="M64.5 49.6C67 48.2 70.5 48 73.5 49.5" stroke="#45251a" strokeWidth="1.35" strokeLinecap="round" fill="none" />
          <circle cx="51.2" cy="54.2" r="3.1" fill="#ffffff" />
          <circle cx="68.8" cy="54.2" r="3.1" fill="#ffffff" />
          <circle cx="51.5" cy="54.4" r="2.1" fill="#2563eb" />
          <circle cx="68.5" cy="54.4" r="2.1" fill="#2563eb" />
          <circle cx="52.3" cy="53.4" r="0.85" fill="#ffffff" />
          <circle cx="69.3" cy="53.4" r="0.85" fill="#ffffff" />
          {/* Gentle nose & cheerful smile */}
          <path d="M60 56L59.4 61L61 61.5" stroke="#b58362" strokeWidth="1.05" strokeLinecap="round" fill="none" />
          <path d="M54.8 66.5C57.5 69.5 62.5 69.5 65.2 66.5" stroke="#b35c56" strokeWidth="1.6" strokeLinecap="round" fill="none" />
          {/* Radiant 8-point golden star cloak clasp */}
          <path
            d="M60 88.5L62.1 94.8L68.5 96.5L62.1 98.2L60 104.5L57.9 98.2L51.5 96.5L57.9 94.8Z"
            fill="#f5dfab"
            stroke="#87601f"
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
          <circle cx="60" cy="96.5" r="2.1" fill="#38bdf8" />
        </g>
      )}

      {/* ==================== PLAYER: Dark-Emerald & Gold Archmage Hood ==================== */}
      {avatarKey === 'player' && (
        <g>
          <rect width="120" height="120" fill={`url(#${uid}-bg)`} />
          {/* Faint gilded astrolabe orbit lines in background */}
          <circle cx="60" cy="54" r="44" fill="none" stroke="#e2be76" strokeWidth="0.7" opacity="0.24" strokeDasharray="3 4" />
          <circle cx="60" cy="54" r="34" fill="none" stroke="#e2be76" strokeWidth="0.6" opacity="0.18" />
          {/* Archmage gold-trimmed mantle shoulders */}
          <path
            d="M10 120C16 93 34 81 60 81C86 81 104 93 110 120H10Z"
            fill={`url(#${uid}-hood)`}
          />
          {/* Gold-embroidered shoulder stole */}
          <path
            d="M34 86L48 120H72L86 86C78 83 69 81 60 81C51 81 42 83 34 86Z"
            fill="#0a261e"
          />
          <path
            d="M35 87L49 119M85 87L71 119"
            stroke={`url(#${uid}-gold)`}
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          {/* Sweeping Archmage Hood */}
          <path
            d="M24 85C24 58 31 24 60 14C89 24 96 58 96 85C84 91 73 93 60 93C47 93 36 91 24 85Z"
            fill={`url(#${uid}-hood)`}
            stroke="#061611"
            strokeWidth="1.2"
          />
          {/* Shadowed mysterious recess inside hood */}
          <path
            d="M36 58C36 37 46 25 60 25C74 25 84 37 84 58C84 74 73 84 60 86C47 84 36 74 36 58Z"
            fill={`url(#${uid}-shadowface)`}
          />
          {/* Gold filigree border around Archmage hood cowl */}
          <path
            d="M34 61C34 36 45 22 60 22C75 22 86 36 86 61C86 76 74 87 60 89C46 87 34 76 34 61Z"
            fill="none"
            stroke={`url(#${uid}-gold)`}
            strokeWidth="2.3"
          />
          {/* Subtle brow diamond ornament at hood apex */}
          <path d="M60 18.5L63.5 23L60 27.5L56.5 23Z" fill="#f5dfab" stroke="#7d5c24" strokeWidth="0.85" />
          {/* Luminous golden Archmage eyes glowing beneath hood shadow */}
          <path d="M46.5 54.5C49 52.6 52.8 52.8 55.2 54.8C52.6 56.5 49 56.4 46.5 54.5Z" fill="#f5dfab" />
          <path d="M73.5 54.5C71 52.6 67.2 52.8 64.8 54.8C67.4 56.5 71 56.4 73.5 54.5Z" fill="#f5dfab" />
          <circle cx="51" cy="54.6" r="1.2" fill="#fffbeb" />
          <circle cx="69" cy="54.6" r="1.2" fill="#fffbeb" />
          {/* Glowing golden astrolabe brooch at chest */}
          <circle cx="60" cy="98" r="8.2" fill="#17110a" stroke={`url(#${uid}-gold)`} strokeWidth="1.6" />
          <circle cx="60" cy="98" r="4.6" fill="none" stroke="#f5dfab" strokeWidth="0.9" opacity="0.85" />
          <path
            d="M60 91.5V104.5M53.5 98H66.5"
            stroke="#f5dfab"
            strokeWidth="1"
            strokeLinecap="round"
          />
          <circle cx="60" cy="98" r="2.2" fill="#fff3c4" />
        </g>
      )}

      {/* Painterly dark-warm vignette overlay unifying every portrait */}
      <rect width="120" height="120" fill={`url(#${uid}-vignette)`} pointerEvents="none" />
    </svg>
  );
};

export const CharacterAvatar: React.FC<CharacterAvatarProps> = ({
  avatarKey,
  name,
  accentColor,
  size = 'md',
  isActive = false,
  isDealer = false,
  className = '',
}) => {
  const { isEn } = useLanguage();
  const rawUid = useId();
  const uid = rawUid.replace(/[^a-zA-Z0-9_-]/g, '');
  const [imgFailed, setImgFailed] = useState(false);

  const dims = SIZE_CONFIG[size];
  const usePhoto = PHOTO_AVATARS.has(avatarKey) && !imgFailed;

  return (
    <div
      className={`relative inline-flex shrink-0 select-none items-center justify-center ${dims.wrapper} ${className}`.trim()}
      title={name}
    >
      {/* Active Turn Burnished-Gold Rotating Astrolabe Ring & Halo */}
      {isActive && (
        <>
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute ${dims.ringInset} rounded-full avatar-ring-pulse`}
            style={{
              boxShadow:
                '0 0 0 1.5px rgba(245, 223, 171, 0.78), 0 0 18px rgba(226, 190, 118, 0.72)',
            }}
          />
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute ${dims.ringInset}`}
          >
            <svg
              viewBox="0 0 100 100"
              className="h-full w-full avatar-ring-spin"
            >
              <circle
                cx="50"
                cy="50"
                r="47"
                fill="none"
                stroke="#e2be76"
                strokeWidth="1.5"
                strokeDasharray="10 6 2 6"
                strokeLinecap="round"
              />
              <polygon points="50,1 52.6,5.2 50,7.5 47.4,5.2" fill="#fff2cc" />
              <polygon points="50,99 52.6,94.8 50,92.5 47.4,94.8" fill="#fff2cc" />
              <polygon points="1,50 5.2,47.4 7.5,50 5.2,52.6" fill="#e2be76" />
              <polygon points="99,50 94.8,47.4 92.5,50 94.8,52.6" fill="#e2be76" />
            </svg>
          </span>
        </>
      )}

      {/* Antique-Brass Circular Guild Medallion */}
      <div
        data-avatar-medallion="true"
        className={`relative h-full w-full rounded-full ${dims.bezelPad} shadow-[0_6px_16px_rgba(0,0,0,0.58)]`}
        style={{
          background: isActive
            ? 'linear-gradient(145deg, #fff1c2 0%, #d8ab54 38%, #825b1d 72%, #f0cf88 100%)'
            : 'linear-gradient(145deg, #e7c986 0%, #b5883b 42%, #684919 78%, #cfa557 100%)',
          boxShadow: isActive
            ? `0 6px 18px rgba(0, 0, 0, 0.62), 0 0 14px ${accentColor}55`
            : `0 6px 14px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(24, 15, 9, 0.9)`,
        }}
      >
        {/* Recessed Dark Walnut Rim + Inner Portrait */}
        <div
          className="relative h-full w-full overflow-hidden rounded-full bg-[#120c08] ring-1 ring-[#1a110a]"
          style={{
            boxShadow: `inset 0 0 0 1px ${accentColor}66`,
          }}
        >
          {usePhoto ? (
            <>
              <img
                src={`./assets/avatars/${avatarKey}.jpg`}
                alt={name}
                draggable={false}
                onError={() => setImgFailed(true)}
                className="h-full w-full object-cover object-top"
              />
              {/* Subtle warm lantern vignette so photo portraits unify with SVG portraits */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full"
                style={{
                  background:
                    'radial-gradient(circle at 50% 44%, transparent 55%, rgba(12, 8, 5, 0.42) 100%)',
                }}
              />
            </>
          ) : (
            <PainterlyPortraitSvg
              avatarKey={
                avatarKey === 'elene' ||
                avatarKey === 'felix' ||
                avatarKey === 'luna' ||
                avatarKey === 'player'
                  ? avatarKey
                  : 'player'
              }
              uid={uid}
              name={name}
            />
          )}

          {/* Crisp specular inner glass-brass lip */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-inset ring-[#fff4d6]/25"
          />
        </div>
      </div>

      {/* Antique-Gold Dealer Seal Badge (庄 / D) */}
      {isDealer && (
        <span
          title={isEn ? 'Round Dealer' : '本轮庄家'}
          className={`absolute z-10 inline-flex items-center justify-center rounded-full font-display font-bold leading-none text-[#1e1309] shadow-[0_2px_6px_rgba(0,0,0,0.65)] ring-1 ring-[#2a1a0b] ${dims.dealerBadge} ${dims.dealerText}`}
          style={{
            background:
              'radial-gradient(circle at 32% 28%, #fff4cc 0%, #e4bd6d 52%, #a6772a 100%)',
          }}
        >
          {isEn ? 'D' : '庄'}
        </span>
      )}
    </div>
  );
};
