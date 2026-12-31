import type { ThreadState } from './logic/sortThreads';

export const colors = {
  background: '#0d1014',
  surface: '#161b22',
  surfaceAlt: '#1c222b',
  border: '#2a313c',
  text: '#e8ebf0',
  textMuted: '#9aa3b2',
  textFaint: '#66707f',
  amber: '#f5a524',
  red: '#ef5350',
  green: '#3fb950',
  blue: '#58a6ff',
  gray: '#7d8794',
};

export interface StatePalette {
  background: string;
  border: string;
  accent: string;
  title: string;
  detail: string;
  badgeBackground: string;
  badgeText: string;
}

export const stateColors: Record<ThreadState, StatePalette> = {
  asks: {
    background: '#3a2a0c',
    border: '#6b4e16',
    accent: '#f5a524',
    title: '#fff4dc',
    detail: '#f2d9a6',
    badgeBackground: '#f5a524',
    badgeText: '#1f1502',
  },
  failed: {
    background: '#2c1618',
    border: '#5c2528',
    accent: '#ef5350',
    title: '#ffe3e1',
    detail: '#e0a9a5',
    badgeBackground: '#ef5350',
    badgeText: '#2a0707',
  },
  done: {
    background: '#12261b',
    border: '#1f4d32',
    accent: '#3fb950',
    title: '#dcf5e3',
    detail: '#9dc9ad',
    badgeBackground: '#1f4d32',
    badgeText: '#7ee292',
  },
  running: {
    background: '#132239',
    border: '#23406b',
    accent: '#58a6ff',
    title: '#dceaff',
    detail: '#9fbfe8',
    badgeBackground: '#1d3a63',
    badgeText: '#8cc4ff',
  },
  background: {
    background: '#181d25',
    border: '#2a313c',
    accent: '#5a6678',
    title: '#c3cad5',
    detail: '#8b95a5',
    badgeBackground: '#242b36',
    badgeText: '#a3adbc',
  },
  seen: {
    background: '#101318',
    border: '#1f252e',
    accent: '#333c49',
    title: '#7b8494',
    detail: '#5d6675',
    badgeBackground: '#181d25',
    badgeText: '#7b8494',
  },
};
