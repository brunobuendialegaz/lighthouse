import type { Quota } from '../types.ts';

export interface QuotaView {
  /** Porcentaje que queda, sin redondear (0–100), o null si no hay dato. */
  remainingPercent: number | null;
  /** Ancho del relleno de la barra (0–100), o null si no hay dato. */
  fillPercent: number | null;
  /** Posición de la marca blanca (0–100), o null si no hay marca. */
  markerPercent: number | null;
  /** Texto del valor, p. ej. «64 % · 3 h 5 min». */
  valueText: string;
}

export function getRemainingPercent(usedPercent: number | null): number | null {
  if (usedPercent === null) {
    return null;
  }
  const clamped = Math.max(0, Math.min(100, usedPercent));
  return 100 - clamped;
}

export function formatResetTime(resetsAt: number | null, nowMs: number): string | null {
  if (resetsAt === null || resetsAt <= nowMs) {
    return null;
  }
  const totalMinutes = Math.ceil((resetsAt - nowMs) / 60_000);
  if (totalMinutes < 60) {
    return `${totalMinutes} min`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (minutes === 0) {
    return `${hours} h`;
  }
  return `${hours} h ${minutes} min`;
}

export function getWindowRemainingFraction(
  resetsAt: number | null,
  windowMins: number | null,
  nowMs: number
): number | null {
  if (resetsAt === null || windowMins === null || windowMins <= 0 || resetsAt <= nowMs) {
    return null;
  }
  const fraction = (resetsAt - nowMs) / (windowMins * 60_000);
  return Math.max(0, Math.min(1, fraction));
}

export function getQuotaView(quota: Quota, nowMs: number): QuotaView {
  const remainingPercent = getRemainingPercent(quota.usedPercent);
  if (remainingPercent === null) {
    return {
      remainingPercent: null,
      fillPercent: null,
      markerPercent: null,
      valueText: '—',
    };
  }
  const resetText = formatResetTime(quota.resetsAt, nowMs);
  const percentText = `${Math.round(remainingPercent)} %`;
  const fraction = getWindowRemainingFraction(quota.resetsAt, quota.windowMins, nowMs);
  return {
    remainingPercent,
    fillPercent: remainingPercent,
    markerPercent: fraction === null ? null : fraction * 100,
    valueText: resetText === null ? percentText : `${percentText} · ${resetText}`,
  };
}
