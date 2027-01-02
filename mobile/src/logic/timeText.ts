import type { HeroState } from './sortThreads.ts';

const MINUTE_MS = 60_000;

function elapsedMinutes(updatedAt: number, nowMs: number): number {
  return Math.max(0, Math.floor((nowMs - updatedAt) / MINUTE_MS));
}

export function formatShortAgo(updatedAt: number, nowMs: number): string {
  const minutes = elapsedMinutes(updatedAt, nowMs);
  if (minutes < 1) {
    return 'ahora';
  }
  if (minutes < 60) {
    return `${minutes} min`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours} h`;
  }
  return `${Math.floor(hours / 24)} d`;
}

export function formatFullAgo(updatedAt: number, nowMs: number): string {
  const minutes = elapsedMinutes(updatedAt, nowMs);
  if (minutes < 1) {
    return 'hace un momento';
  }
  if (minutes < 60) {
    return `hace ${minutes} min`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `hace ${hours} h`;
  }
  return `hace ${Math.floor(hours / 24)} d`;
}

export function formatRowMeta(host: string, updatedAt: number, nowMs: number): string {
  return `${host} · ${formatShortAgo(updatedAt, nowMs)}`;
}

export function formatHeroHeadline(
  state: HeroState,
  host: string,
  updatedAt: number,
  nowMs: number
): string {
  const ago = formatFullAgo(updatedAt, nowMs);
  switch (state) {
    case 'asks':
      return `Te espera ${ago} · ${host}`;
    case 'asks_muted':
      return `Silenciada · Te espera ${ago} · ${host}`;
    case 'failed':
      return `Falló ${ago} · ${host}`;
    case 'done':
      return `Terminó ${ago} · ${host}`;
  }
}
