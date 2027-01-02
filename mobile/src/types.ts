export type HostName = 'Omarchy' | 'CachyOS';

export interface Thread {
  id: string;
  title: string;
  host: HostName;
  status: 'running' | 'completed' | 'failed';
  waitingForInput: boolean;
  pendingBackgroundTasks: number;
  parentThreadId: string | null;
  detail: string;
  /** Marca de tiempo en milisegundos. */
  updatedAt: number;
}

export interface Host {
  name: HostName;
  online: boolean;
  cpuPercent: number | null;
  ramUsedGb: number | null;
  ramTotalGb: number | null;
  diskPercent: number | null;
  tempC: number | null;
}

export type QuotaProvider = 'claude' | 'opencode' | 'antigravity';

export interface Quota {
  provider: QuotaProvider;
  usedPercent: number | null;
  /** Marca de tiempo en milisegundos. */
  resetsAt: number | null;
  windowMins: number | null;
}
