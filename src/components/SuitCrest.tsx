import React from 'react';
import { SUIT_META, type SpecialCardKind, type Suit } from '../engine/types';

/**
 * Detects whether a Tailwind className explicitly sets a text color (e.g. text-white,
 * text-amber-200, text-[#fff]) so crests automatically adapt to `currentColor` when
 * placed inside solid badges, while defaulting to jewel-tone heraldry on parchment/felt.
 */
function hasExplicitTextColor(className?: string): boolean {
  if (!className) return false;
  return /\btext-(?!xs\b|sm\b|base\b|lg\b|xl\b|2xl\b|3xl\b|4xl\b|5xl\b|left\b|center\b|right\b|justify\b|start\b|end\b|wrap\b|nowrap\b|balance\b|pretty\b|ellipsis\b|clip\b)[a-zA-Z0-9_#[\]/-]+/.test(
    className
  );
}

export interface SuitCrestProps {
  suit: Suit;
  className?: string;
  size?: number;
}

/**
 * Hand-authored vector heraldry for the 4 Wizard realms:
 * - blue   (Humans): Ornate royal chalice & crown crest
 * - green  (Elves):  Flowing twin crescent silver-leaf crest
 * - red    (Dwarves): Forged double-headed dwarven battle-axe crest
 * - yellow (Giants): Massive runic war-hammer & mountain crest
 */
export const SuitCrest: React.FC<SuitCrestProps> = ({ suit, className = '', size = 20 }) => {
  const monochrome = hasExplicitTextColor(className);
  const meta = SUIT_META[suit];

  const primary = monochrome ? 'currentColor' : meta.colorHex;
  const deep = monochrome ? 'currentColor' : meta.darkHex;
  const accent = monochrome ? 'currentColor' : meta.lightHex;
  const accentOpacity = monochrome ? 0.35 : 0.92;
  const deepOpacity = monochrome ? 0.55 : 0.9;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`inline-block shrink-0 ${className}`.trim()}
    >
      {suit === 'blue' && (
        <g>
          {/* Ornate Royal Chalice / Crown Crest (Humans) */}
          {/* Crowned upper chalice bowl */}
          <path
            d="M4.2 5.2L7.3 7.1L9.6 4.1L12 6.6L14.4 4.1L16.7 7.1L19.8 5.2L18.4 11.4C17.8 13.9 15.6 15.6 12 15.8C8.4 15.6 6.2 13.9 5.6 11.4L4.2 5.2Z"
            fill={primary}
            stroke={deep}
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          {/* Subtle royal rim collar */}
          <path
            d="M6.2 9.4H17.8"
            stroke={accent}
            strokeWidth="1.1"
            strokeLinecap="round"
            opacity={accentOpacity}
          />
          {/* Central diamond crest jewel on goblet */}
          <path
            d="M12 10.6L13.5 12.2L12 13.8L10.5 12.2Z"
            fill={accent}
            opacity={monochrome ? 0.45 : 0.95}
          />
          {/* Fluted stem & collar knot */}
          <path
            d="M10.4 15.5H13.6L13.1 18.8H10.9L10.4 15.5Z"
            fill={deep}
            opacity={deepOpacity}
          />
          <circle cx="12" cy="17.1" r="1.45" fill={primary} stroke={deep} strokeWidth="0.9" />
          {/* Broad flared royal pedestal base */}
          <path
            d="M7.2 21.1C7.9 19.4 9.7 18.6 12 18.6C14.3 18.6 16.1 19.4 16.8 21.1H7.2Z"
            fill={primary}
            stroke={deep}
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          {/* Base hairline glint */}
          <path
            d="M9 20.1H15"
            stroke={accent}
            strokeWidth="0.9"
            strokeLinecap="round"
            opacity={accentOpacity}
          />
        </g>
      )}

      {suit === 'green' && (
        <g>
          {/* Flowing Twin Crescent Silver-Leaf Crest (Elves) */}
          {/* Left sweeping crescent leaf */}
          <path
            d="M11.6 19.5C6.1 18.6 3.1 14.3 3.7 8.4C4 5.9 5.3 4.3 6.8 3.6C6.4 7.2 7.8 11.4 11.4 14.6C11.9 16.1 12 17.8 11.6 19.5Z"
            fill={primary}
            stroke={deep}
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          {/* Right sweeping crescent leaf */}
          <path
            d="M12.4 19.5C17.9 18.6 20.9 14.3 20.3 8.4C20 5.9 18.7 4.3 17.2 3.6C17.6 7.2 16.2 11.4 12.6 14.6C12.1 16.1 12 17.8 12.4 19.5Z"
            fill={primary}
            stroke={deep}
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          {/* Central ascending elven spire leaf */}
          <path
            d="M12 2.4C14.2 5.4 14.9 9.2 13.7 13.4C13.2 15.2 12.5 16.8 12 18.2C11.5 16.8 10.8 15.2 10.3 13.4C9.1 9.2 9.8 5.4 12 2.4Z"
            fill={primary}
            stroke={deep}
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          {/* Delicate central silver midrib vein */}
          <path
            d="M12 5.2V17.2"
            stroke={accent}
            strokeWidth="1.1"
            strokeLinecap="round"
            opacity={accentOpacity}
          />
          {/* Twin side leaf veins */}
          <path
            d="M6.2 8.2C6.4 11.4 7.7 14.2 10.3 16.2M17.8 8.2C17.6 11.4 16.3 14.2 13.7 16.2"
            stroke={accent}
            strokeWidth="0.95"
            strokeLinecap="round"
            opacity={accentOpacity}
          />
          {/* Graceful arched stem finial */}
          <path
            d="M12 18.4V21.7M9.6 20.4C10.5 21.1 13.5 21.1 14.4 20.4"
            stroke={deep}
            strokeWidth="1.3"
            strokeLinecap="round"
            opacity={deepOpacity}
          />
        </g>
      )}

      {suit === 'red' && (
        <g>
          {/* Forged Double-Headed Dwarven Battle-Axe Crest (Dwarves) */}
          {/* Central forged spear-headed shaft */}
          <path
            d="M12 2.3L13.8 5.2H10.2L12 2.3Z"
            fill={deep}
            stroke={deep}
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
          <rect
            x="10.85"
            y="5.1"
            width="2.3"
            height="15.2"
            rx="0.9"
            fill={deep}
            opacity={deepOpacity}
          />
          {/* Left bearded crescent axe blade */}
          <path
            d="M10.8 7.5C8.5 7.5 6.8 6.4 5.3 4.8C3.2 7.5 2.7 11.3 4.1 14.7C5.1 14.1 6.2 13.9 7.2 14.5C8.1 13.1 9.2 12.6 10.8 12.6V7.5Z"
            fill={primary}
            stroke={deep}
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          {/* Right bearded crescent axe blade */}
          <path
            d="M13.2 7.5C15.5 7.5 17.2 6.4 18.7 4.8C20.8 7.5 21.3 11.3 19.9 14.7C18.9 14.1 17.8 13.9 16.8 14.5C15.9 13.1 14.8 12.6 13.2 12.6V7.5Z"
            fill={primary}
            stroke={deep}
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          {/* Honed blade edge glints */}
          <path
            d="M5.7 7.1C4.5 9.1 4.4 11.4 5.1 13.1M18.3 7.1C19.5 9.1 19.6 11.4 18.9 13.1"
            stroke={accent}
            strokeWidth="1"
            strokeLinecap="round"
            opacity={accentOpacity}
          />
          {/* Riveted central collar boss */}
          <path
            d="M9.6 8.3H14.4V11.8H9.6Z"
            fill={primary}
            stroke={deep}
            strokeWidth="1"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="10.05" r="1.1" fill={accent} opacity={accentOpacity} />
          {/* Pommel cap */}
          <path
            d="M9.8 20.1H14.2L13.4 21.9H10.6L9.8 20.1Z"
            fill={primary}
            stroke={deep}
            strokeWidth="1"
            strokeLinejoin="round"
          />
        </g>
      )}

      {suit === 'yellow' && (
        <g>
          {/* Massive Runic War-Hammer / Mountain Crest (Giants) */}
          {/* Sturdy war-hammer haft */}
          <rect
            x="10.6"
            y="12.2"
            width="2.8"
            height="8.4"
            rx="0.9"
            fill={deep}
            opacity={deepOpacity}
          />
          {/* Top mountain-peaked cap finial */}
          <path
            d="M9.6 5.4L12 2.9L14.4 5.4H9.6Z"
            fill={primary}
            stroke={deep}
            strokeWidth="1.05"
            strokeLinejoin="round"
          />
          {/* Massive chamfered giant war-hammer head */}
          <path
            d="M4.6 5.4H19.4L21.1 7.6V11.5L19.4 13.5H4.6L2.9 11.5V7.6L4.6 5.4Z"
            fill={primary}
            stroke={deep}
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          {/* Hammer face side bevel lines */}
          <path
            d="M5.7 6.5V12.4M18.3 6.5V12.4"
            stroke={deep}
            strokeWidth="1"
            opacity={0.7}
          />
          {/* Carved mountain / giant rune on hammer face */}
          <path
            d="M8.5 11.2L10.6 7.9L12 9.7L13.4 7.9L15.5 11.2"
            stroke={accent}
            strokeWidth="1.25"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={accentOpacity}
          />
          {/* Iron-bound handle grip wraps */}
          <path
            d="M10.4 15.2H13.6M10.4 17.5H13.6"
            stroke={accent}
            strokeWidth="1"
            strokeLinecap="round"
            opacity={accentOpacity}
          />
          {/* Heavy pommel */}
          <path
            d="M9.4 19.9H14.6L13.8 21.8H10.2L9.4 19.9Z"
            fill={primary}
            stroke={deep}
            strokeWidth="1.05"
            strokeLinejoin="round"
          />
        </g>
      )}
    </svg>
  );
};

export interface NoTrumpCrestProps {
  className?: string;
  size?: number;
}

/**
 * Crossed eclipse / void crescent astrolabe seal representing No Trump (无主花色).
 */
export const NoTrumpCrest: React.FC<NoTrumpCrestProps> = ({ className = '', size = 20 }) => {
  const monochrome = hasExplicitTextColor(className);
  const ring = monochrome ? 'currentColor' : '#cbb68e';
  const crescent = monochrome ? 'currentColor' : '#e5d4b0';
  const slash = monochrome ? 'currentColor' : '#a88a56';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`inline-block shrink-0 ${className}`.trim()}
    >
      {/* Outer astrolabe seal ring */}
      <circle cx="12" cy="12" r="8.6" stroke={ring} strokeWidth="1.5" opacity={0.92} />
      <circle cx="12" cy="12" r="6.3" stroke={ring} strokeWidth="0.75" strokeDasharray="2 2" opacity={0.55} />
      {/* Inner eclipse void crescent */}
      <path
        d="M13.9 7.6C11.4 7.8 9.6 9.7 9.6 12C9.6 14.3 11.4 16.2 13.9 16.4C12.1 17 9.7 16.3 8.4 14.7C7.1 13.1 7.1 10.9 8.4 9.3C9.7 7.7 12.1 7 13.9 7.6Z"
        fill={crescent}
        opacity={0.92}
      />
      {/* Cardinal seal pips */}
      <circle cx="12" cy="3.4" r="0.95" fill={ring} />
      <circle cx="12" cy="20.6" r="0.95" fill={ring} />
      {/* Diagonal void seal bar */}
      <path
        d="M5.6 18.4L18.4 5.6"
        stroke={slash}
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
};

export interface SpecialCrestProps {
  kind: 'wizard' | 'jester' | SpecialCardKind;
  className?: string;
  size?: number;
}

const SPECIAL_COLORS: Record<
  'wizard' | 'jester' | SpecialCardKind,
  { primary: string; accent: string; deep: string }
> = {
  wizard: { primary: '#e2be76', accent: '#fff4d4', deep: '#4c328f' },
  jester: { primary: '#d977c4', accent: '#fde68a', deep: '#5b1e54' },
  dragon: { primary: '#e03e3e', accent: '#fbbf24', deep: '#6b1214' },
  fairy: { primary: '#67e8f9', accent: '#fef08a', deep: '#0e7490' },
  bomb: { primary: '#f97316', accent: '#fde047', deep: '#472512' },
  werewolf: { primary: '#cbd5e1', accent: '#f8fafc', deep: '#334155' },
  juggler: { primary: '#eab308', accent: '#fef08a', deep: '#784a06' },
  cloud: { primary: '#93c5fd', accent: '#fde047', deep: '#1e3a8a' },
  shapeshifter: { primary: '#c084fc', accent: '#f5dfab', deep: '#4c1d95' },
};

/**
 * Distinct crisp miniature vector glyphs for Wizard, Jester, and all seven
 * 25th Anniversary Special cards.
 */
export const SpecialCrest: React.FC<SpecialCrestProps> = ({ kind, className = '', size = 20 }) => {
  const monochrome = hasExplicitTextColor(className);
  const palette = SPECIAL_COLORS[kind];
  const primary = monochrome ? 'currentColor' : palette.primary;
  const accent = monochrome ? 'currentColor' : palette.accent;
  const deep = monochrome ? 'currentColor' : palette.deep;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`inline-block shrink-0 ${className}`.trim()}
    >
      {kind === 'wizard' && (
        <g>
          {/* Pointed Arcane Wizard Hat & Star */}
          <path
            d="M3.2 17.6C6.4 15.6 17.6 15.6 20.8 17.6C18.3 19.9 5.7 19.9 3.2 17.6Z"
            fill={primary}
            stroke={deep}
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          <path
            d="M6.7 16.5L11.4 3.6L16.3 7.1L14.2 7.8L17.3 16.5C14 15.7 10 15.7 6.7 16.5Z"
            fill={primary}
            stroke={deep}
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          {/* Hat band */}
          <path d="M7.6 14.3C10.4 13.7 13.6 13.7 16.4 14.3" stroke={accent} strokeWidth="1.35" strokeLinecap="round" />
          {/* Four-point arcane spark */}
          <path
            d="M18.6 3.5L19.3 5.4L21.2 6.1L19.3 6.8L18.6 8.7L17.9 6.8L16 6.1L17.9 5.4Z"
            fill={accent}
          />
        </g>
      )}

      {kind === 'jester' && (
        <g>
          {/* 3-Bell Jester Cap */}
          <path
            d="M6.4 16.7C5.4 12.1 4.2 9.4 2.7 8.4C5.4 7.7 8.1 9.1 9.6 11.4C10.1 7.8 11 5.3 12 4.1C13 5.3 13.9 7.8 14.4 11.4C15.9 9.1 18.6 7.7 21.3 8.4C19.8 9.4 18.6 12.1 17.6 16.7H6.4Z"
            fill={primary}
            stroke={deep}
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          {/* Scalloped collar rim */}
          <path
            d="M5.5 16.6H18.5L17.4 19.4L14.7 17.9L12 19.8L9.3 17.9L6.6 19.4L5.5 16.6Z"
            fill={accent}
            stroke={deep}
            strokeWidth="1"
            strokeLinejoin="round"
          />
          {/* 3 Jingle Bells */}
          <circle cx="2.9" cy="8.5" r="1.55" fill={accent} stroke={deep} strokeWidth="0.9" />
          <circle cx="12" cy="3.9" r="1.65" fill={accent} stroke={deep} strokeWidth="0.9" />
          <circle cx="21.1" cy="8.5" r="1.55" fill={accent} stroke={deep} strokeWidth="0.9" />
        </g>
      )}

      {kind === 'dragon' && (
        <g>
          {/* Winged Heraldic Dragon Crest */}
          {/* Sweeping spiked wings */}
          <path
            d="M11.4 11.8C8.3 8.1 5.1 6.3 2.5 6.4C3.6 9.3 4.2 12.5 3.6 15.8C5.4 14.3 7.5 14 9.5 14.8L11.4 11.8Z"
            fill={primary}
            stroke={deep}
            strokeWidth="1.05"
            strokeLinejoin="round"
          />
          <path
            d="M12.6 11.8C15.7 8.1 18.9 6.3 21.5 6.4C20.4 9.3 19.8 12.5 20.4 15.8C18.6 14.3 16.5 14 14.5 14.8L12.6 11.8Z"
            fill={primary}
            stroke={deep}
            strokeWidth="1.05"
            strokeLinejoin="round"
          />
          {/* Fierce horned dragon head & neck */}
          <path
            d="M9.6 5.2L11.2 7.8L12 6.8L12.8 7.8L14.4 5.2L15.1 9.5L16.2 11.6L14.3 13.7L12 20.1L9.7 13.7L7.8 11.6L8.9 9.5L9.6 5.2Z"
            fill={accent}
            stroke={deep}
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          <circle cx="10.7" cy="10.9" r="0.85" fill={deep} />
          <circle cx="13.3" cy="10.9" r="0.85" fill={deep} />
        </g>
      )}

      {kind === 'fairy' && (
        <g>
          {/* Delicate Crescent Fae Wings & Star Core */}
          {/* Upper gossamer wings */}
          <path
            d="M11.6 11.7C9.4 6.6 5.3 4.2 3.1 5.6C2.3 8.5 5.1 12.3 10.7 12.7Z"
            fill={primary}
            stroke={deep}
            strokeWidth="1.05"
            strokeLinejoin="round"
          />
          <path
            d="M12.4 11.7C14.6 6.6 18.7 4.2 20.9 5.6C21.7 8.5 18.9 12.3 13.3 12.7Z"
            fill={primary}
            stroke={deep}
            strokeWidth="1.05"
            strokeLinejoin="round"
          />
          {/* Lower delicate wings */}
          <path
            d="M11.3 13.2C7.8 13.7 5.5 16.4 6.2 18.9C8.6 19.3 11 17.3 11.7 14.3Z"
            fill={primary}
            stroke={deep}
            strokeWidth="1.05"
            strokeLinejoin="round"
            opacity={0.88}
          />
          <path
            d="M12.7 13.2C16.2 13.7 18.5 16.4 17.8 18.9C15.4 19.3 13 17.3 12.3 14.3Z"
            fill={primary}
            stroke={deep}
            strokeWidth="1.05"
            strokeLinejoin="round"
            opacity={0.88}
          />
          {/* Luminous 4-point star body */}
          <path
            d="M12 7.2L13.1 10.9L16.5 12L13.1 13.1L12 16.8L10.9 13.1L7.5 12L10.9 10.9Z"
            fill={accent}
            stroke={deep}
            strokeWidth="0.85"
            strokeLinejoin="round"
          />
        </g>
      )}

      {kind === 'bomb' && (
        <g>
          {/* Alchemical Lit-Fuse Orb */}
          <circle cx="10.4" cy="14.2" r="6.3" fill={deep} stroke={primary} strokeWidth="1.35" />
          {/* Metallic highlight arc */}
          <path
            d="M7.1 12.4C7.7 10.7 9.1 9.8 10.7 9.7"
            stroke={accent}
            strokeWidth="1.2"
            strokeLinecap="round"
            opacity={0.75}
          />
          {/* Fuse collar */}
          <path
            d="M13.3 8.6L15.6 10.9L14.2 12.3L11.9 10Z"
            fill={primary}
            stroke={deep}
            strokeWidth="0.9"
          />
          {/* Curving lit fuse */}
          <path
            d="M14.7 9.4C15.6 7.5 16.6 7 18.1 6.7"
            stroke={accent}
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          {/* Crisp spark burst */}
          <path
            d="M19.1 3.3L19.6 5.4L21.7 5.8L19.8 6.8L20.3 8.9L18.7 7.4L16.8 8.3L17.8 6.4L16.4 4.8L18.5 5.2Z"
            fill={accent}
            stroke={primary}
            strokeWidth="0.65"
            strokeLinejoin="round"
          />
        </g>
      )}

      {kind === 'werewolf' && (
        <g>
          {/* Crescent Moon & Howling Wolf Crest */}
          <path
            d="M15.8 3.6C11.1 3.4 6.8 6.9 6.5 11.7C6.2 16.6 10.1 20.6 15.1 20.6C17.2 20.6 19.1 19.8 20.5 18.5C18.7 19 16.6 18.8 14.9 17.8C11.5 15.9 10.4 11.5 12.3 8.1C13.1 6.6 14.4 5.5 15.9 4.8Z"
            fill={accent}
            stroke={deep}
            strokeWidth="1.05"
            strokeLinejoin="round"
          />
          {/* Sharp wolf head silhouette inside moon */}
          <path
            d="M11.6 17.3L12.7 13.1L12.1 10.4L13.8 11.4L15 9.1L16.1 11.5L19.6 12.1L18.1 13.7L19 14.8L16.3 15.2L15.4 17.6Z"
            fill={primary}
            stroke={deep}
            strokeWidth="1.05"
            strokeLinejoin="round"
          />
          <circle cx="15.7" cy="12.5" r="0.75" fill={deep} />
        </g>
      )}

      {kind === 'juggler' && (
        <g>
          {/* Three Juggling Orbs on Parabolic Arc */}
          <path
            d="M5.1 13.4C6.4 7.4 17.6 7.4 18.9 13.4"
            stroke={accent}
            strokeWidth="1.15"
            strokeDasharray="2.1 2.1"
            strokeLinecap="round"
          />
          {/* 3 radiant orbs */}
          <circle cx="5.4" cy="13.8" r="2.65" fill={primary} stroke={deep} strokeWidth="1.1" />
          <circle cx="12" cy="6.2" r="2.85" fill={accent} stroke={deep} strokeWidth="1.1" />
          <circle cx="18.6" cy="13.8" r="2.65" fill={primary} stroke={deep} strokeWidth="1.1" />
          {/* Subtle orb specular dots */}
          <circle cx="4.7" cy="13" r="0.65" fill={accent} />
          <circle cx="11.2" cy="5.4" r="0.75" fill="#ffffff" opacity={0.85} />
          <circle cx="17.9" cy="13" r="0.65" fill={accent} />
          {/* Cradling lower flourish arc */}
          <path
            d="M4.2 18.5C7.6 20.6 16.4 20.6 19.8 18.5"
            stroke={primary}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </g>
      )}

      {kind === 'cloud' && (
        <g>
          {/* Sculpted Storm Cloud & Lightning Bolt */}
          <path
            d="M6.4 14.8H17.8C19.8 14.8 21.2 13.4 21.2 11.6C21.2 9.9 19.9 8.5 18.2 8.4C17.6 5.8 15.3 4.1 12.6 4.1C10.1 4.1 8 5.7 7.3 8C5 8.2 3.2 10 3.2 12.2C3.2 13.7 4.5 14.8 6.4 14.8Z"
            fill={primary}
            stroke={deep}
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          {/* Swirl inner detail */}
          <path
            d="M7.6 11.2C8.6 9.8 10.6 9.5 12.1 10.5"
            stroke={deep}
            strokeWidth="1"
            strokeLinecap="round"
            opacity={0.55}
          />
          {/* Angular gilded lightning bolt */}
          <path
            d="M12.9 12.2L9.8 16.9H12.2L10.8 21.3L15.4 15.6H12.9L14.2 12.2Z"
            fill={accent}
            stroke={deep}
            strokeWidth="0.95"
            strokeLinejoin="round"
          />
        </g>
      )}

      {kind === 'shapeshifter' && (
        <g>
          {/* Twin Split Arcane Masks (Wizard / Jester Duality) */}
          {/* Left solemn arcane mask */}
          <path
            d="M12 4.1C7.4 4.1 4.5 6.8 4.5 10.8C4.5 15.4 7.7 19.1 12 20.3C11.1 16.7 12.8 13.5 12 10.8C11.2 8.1 12.7 5.8 12 4.1Z"
            fill={primary}
            stroke={deep}
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          {/* Right smiling trickster mask */}
          <path
            d="M12 4.1C16.6 4.1 19.5 6.8 19.5 10.8C19.5 15.4 16.3 19.1 12 20.3C11.1 16.7 12.8 13.5 12 10.8C11.2 8.1 12.7 5.8 12 4.1Z"
            fill={accent}
            stroke={deep}
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
          {/* Left eye (focused) & right eye (curved mirth) */}
          <path d="M7.4 10.2H10.1" stroke={deep} strokeWidth="1.35" strokeLinecap="round" />
          <path d="M13.9 10.5C14.6 9.5 15.9 9.5 16.6 10.5" stroke={deep} strokeWidth="1.3" strokeLinecap="round" />
          {/* Split mouth */}
          <path d="M8.5 15.3C9.6 14.7 10.6 14.7 11.4 15.1" stroke={deep} strokeWidth="1.15" strokeLinecap="round" />
          <path d="M12.8 14.8C13.9 15.7 15.2 15.6 16.1 14.5" stroke={deep} strokeWidth="1.2" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
};
