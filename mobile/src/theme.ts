import { createContext, useContext } from 'react';
import type { HeroState, ThreadState } from './logic/sortThreads';

export const colors = {
  background: '#07080D',
  white: '#FFFFFF',
  grey: '#8E95A3',
  ask: '#FFB224',
  fail: '#FF5C5C',
  done: '#3DD68C',
  run: '#5EC8E5',
  seen: '#6B7280',
  claude: '#D97757',
  opencode: '#CFCECD',
  antigravity: '#4285F4',
  ink: '#0B0D12',
  askHeadline: '#FFE3AE',
  failHeadline: '#FFC2C2',
  doneHeadline: '#BFF3D8',
} as const;

export function withAlpha(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

export interface RowPalette {
  background: string;
  border: string;
  icon: string;
  titleOpacity: number;
  metaOpacity: number;
}

export const rowPalettes: Record<ThreadState, RowPalette> = {
  asks: {
    background: withAlpha(colors.ask, 0.14),
    border: withAlpha(colors.ask, 0.4),
    icon: colors.ask,
    titleOpacity: 1,
    metaOpacity: 0.65,
  },
  asks_muted: {
    background: withAlpha(colors.white, 0.07),
    border: withAlpha(colors.white, 0.14),
    icon: colors.ask,
    titleOpacity: 1,
    metaOpacity: 0.65,
  },
  failed: {
    background: withAlpha(colors.fail, 0.14),
    border: withAlpha(colors.fail, 0.4),
    icon: colors.fail,
    titleOpacity: 1,
    metaOpacity: 0.65,
  },
  done: {
    background: withAlpha(colors.white, 0.07),
    border: withAlpha(colors.white, 0.14),
    icon: colors.done,
    titleOpacity: 1,
    metaOpacity: 0.65,
  },
  running: {
    background: withAlpha(colors.white, 0.07),
    border: withAlpha(colors.white, 0.14),
    icon: colors.run,
    titleOpacity: 1,
    metaOpacity: 0.65,
  },
  seen: {
    background: withAlpha(colors.white, 0.035),
    border: withAlpha(colors.white, 0.07),
    icon: colors.seen,
    titleOpacity: 0.55,
    metaOpacity: 0.4,
  },
};

export interface HeroPalette {
  accent: string;
  headline: string;
}

export const heroPalettes: Record<HeroState, HeroPalette> = {
  asks: { accent: colors.ask, headline: colors.askHeadline },
  asks_muted: { accent: colors.ask, headline: colors.askHeadline },
  failed: { accent: colors.fail, headline: colors.failHeadline },
  done: { accent: colors.done, headline: colors.doneHeadline },
};

export interface FontFamilies {
  light: string | undefined;
  regular: string | undefined;
  medium: string | undefined;
  semibold: string | undefined;
}

export const geistFonts: FontFamilies = {
  light: 'Geist_300Light',
  regular: 'Geist_400Regular',
  medium: 'Geist_500Medium',
  semibold: 'Geist_600SemiBold',
};

export const systemFonts: FontFamilies = {
  light: undefined,
  regular: undefined,
  medium: undefined,
  semibold: undefined,
};

export const FontFamiliesContext = createContext<FontFamilies>(geistFonts);

export function useFontFamilies(): FontFamilies {
  return useContext(FontFamiliesContext);
}
