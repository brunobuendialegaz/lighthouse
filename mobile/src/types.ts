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
  cpuPercent: number;
  ramUsedGb: number;
  ramTotalGb: number;
  diskPercent: number;
  tempC: number;
}
