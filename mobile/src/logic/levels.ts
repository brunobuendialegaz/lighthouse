import type { Host } from '../types.ts';

export type MetricLevel = 'normal' | 'warn' | 'crit';

export function getTempLevel(tempC: number | null): MetricLevel {
  if (tempC === null) {
    return 'normal';
  }
  if (tempC >= 85) {
    return 'crit';
  }
  if (tempC >= 75) {
    return 'warn';
  }
  return 'normal';
}

export function getUsageLevel(percent: number | null): MetricLevel {
  if (percent === null) {
    return 'normal';
  }
  if (percent >= 90) {
    return 'crit';
  }
  if (percent >= 80) {
    return 'warn';
  }
  return 'normal';
}

export function getRamPercent(host: Pick<Host, 'ramUsedGb' | 'ramTotalGb'>): number | null {
  if (host.ramUsedGb === null || host.ramTotalGb === null || host.ramTotalGb <= 0) {
    return null;
  }
  return (host.ramUsedGb / host.ramTotalGb) * 100;
}

export interface HostMetrics {
  cpu: number | null;
  ram: number | null;
  disk: number | null;
}

export function getHostMetrics(host: Host): HostMetrics {
  return {
    cpu: host.cpuPercent,
    ram: getRamPercent(host),
    disk: host.diskPercent,
  };
}

export function getColumnFillHeight(
  value: number | null,
  trackHeight: number,
  minHeight = 22
): number | null {
  if (value === null) {
    return null;
  }
  const track = Math.max(0, trackHeight);
  const clamped = Math.max(0, Math.min(100, value));
  return Math.min(track, Math.max(minHeight, (track * clamped) / 100));
}
