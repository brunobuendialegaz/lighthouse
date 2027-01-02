import type { Host, HostName, Quota, Thread } from '../types';

export interface Scene {
  threads: Thread[];
  hosts: Host[];
  quotas: Quota[];
  /** Hilos que ya estaban vistos al entrar en la escena. */
  seenIds: string[];
}

export const SCENE_COUNT = 7;

type ThreadOptions = Partial<
  Pick<Thread, 'status' | 'waitingForInput' | 'pendingBackgroundTasks' | 'parentThreadId' | 'detail'>
>;

function makeThread(
  now: number,
  id: string,
  title: string,
  host: HostName,
  minutesAgo: number,
  options: ThreadOptions = {}
): Thread {
  return {
    id,
    title,
    host,
    status: options.status ?? 'running',
    waitingForInput: options.waitingForInput ?? false,
    pendingBackgroundTasks: options.pendingBackgroundTasks ?? 0,
    parentThreadId: options.parentThreadId ?? null,
    detail: options.detail ?? '',
    updatedAt: now - minutesAgo * 60_000,
  };
}

function defaultHosts(): Host[] {
  return [
    {
      name: 'Omarchy',
      online: true,
      cpuPercent: 34,
      ramUsedGb: 9.2,
      ramTotalGb: 31.3,
      diskPercent: 46,
      tempC: 52,
    },
    {
      name: 'CachyOS',
      online: true,
      cpuPercent: 12,
      ramUsedGb: 5.4,
      ramTotalGb: 15.6,
      diskPercent: 71,
      tempC: 44,
    },
  ];
}

function defaultQuotas(now: number): Quota[] {
  const minute = 60_000;
  return [
    { provider: 'claude', usedPercent: 36, resetsAt: now + 185 * minute, windowMins: 440 },
    { provider: 'opencode', usedPercent: 12, resetsAt: now + 252 * minute, windowMins: 360 },
    { provider: 'antigravity', usedPercent: 63, resetsAt: now + 100 * minute, windowMins: 182 },
  ];
}

function quietThreads(now: number): Thread[] {
  return [
    makeThread(now, 'run', 'Migrar la base de datos', 'Omarchy', 4, { status: 'running' }),
    makeThread(now, 'run2', 'Actualizar las dependencias', 'CachyOS', 2, { status: 'running' }),
    makeThread(now, 'run3', 'Ordenar las fotos del móvil', 'Omarchy', 6, { status: 'running' }),
    makeThread(now, 'seen', 'Limpiar paquetes huérfanos', 'CachyOS', 35, { status: 'completed' }),
    makeThread(now, 'seen2', 'Renovar los certificados', 'Omarchy', 60, { status: 'completed' }),
  ];
}

const SEEN_THREADS = ['seen', 'seen2'];

export function buildScene(index: number, now: number): Scene {
  const sceneIndex = ((index % SCENE_COUNT) + SCENE_COUNT) % SCENE_COUNT;

  switch (sceneIndex) {
    case 0:
      return {
        threads: [
          makeThread(now, 'ask', 'Agrupar los avisos duplicados', 'Omarchy', 1, {
            status: 'running',
            waitingForInput: true,
          }),
          makeThread(now, 'fail', 'Compilar el firmware del teclado', 'Omarchy', 12, {
            status: 'failed',
          }),
          makeThread(now, 'done', 'Revisar copias de seguridad', 'CachyOS', 8, {
            status: 'completed',
          }),
          makeThread(now, 'run', 'Migrar la base de datos', 'Omarchy', 4, { status: 'running' }),
        ],
        hosts: defaultHosts(),
        quotas: defaultQuotas(now),
        seenIds: [],
      };
    case 1:
      return {
        threads: [
          makeThread(now, 'done', 'Revisar copias de seguridad', 'CachyOS', 0, {
            status: 'completed',
          }),
          makeThread(now, 'run', 'Migrar la base de datos', 'Omarchy', 4, { status: 'running' }),
          makeThread(now, 'run2', 'Actualizar las dependencias', 'CachyOS', 2, {
            status: 'running',
          }),
          makeThread(now, 'seen', 'Limpiar paquetes huérfanos', 'CachyOS', 35, {
            status: 'completed',
          }),
        ],
        hosts: defaultHosts(),
        quotas: defaultQuotas(now),
        seenIds: ['seen'],
      };
    case 2:
      return {
        threads: [
          makeThread(now, 'fail', 'Compilar el firmware del teclado', 'Omarchy', 0, {
            status: 'failed',
          }),
          makeThread(now, 'done', 'Revisar copias de seguridad', 'CachyOS', 8, {
            status: 'completed',
          }),
          makeThread(now, 'run', 'Migrar la base de datos', 'Omarchy', 4, { status: 'running' }),
          makeThread(now, 'seen', 'Limpiar paquetes huérfanos', 'CachyOS', 35, {
            status: 'completed',
          }),
        ],
        hosts: defaultHosts(),
        quotas: defaultQuotas(now),
        seenIds: ['seen'],
      };
    case 3:
      return {
        threads: quietThreads(now),
        hosts: defaultHosts(),
        quotas: defaultQuotas(now),
        seenIds: SEEN_THREADS,
      };
    case 4:
      return {
        threads: quietThreads(now),
        hosts: [
          {
            name: 'Omarchy',
            online: true,
            cpuPercent: 96,
            ramUsedGb: 9.28,
            ramTotalGb: 32,
            diskPercent: 46,
            tempC: 78,
          },
          {
            name: 'CachyOS',
            online: true,
            cpuPercent: 12,
            ramUsedGb: 12.6,
            ramTotalGb: 15,
            diskPercent: 93,
            tempC: 88,
          },
        ],
        quotas: defaultQuotas(now),
        seenIds: SEEN_THREADS,
      };
    case 5:
      return {
        threads: [
          makeThread(now, 'ask', 'Agrupar los avisos duplicados', 'Omarchy', 5, {
            status: 'running',
            waitingForInput: true,
          }),
          makeThread(now, 'ask2', 'Elegir el formato de las copias', 'CachyOS', 2, {
            status: 'running',
            waitingForInput: true,
          }),
          makeThread(now, 'fail', 'Compilar el firmware del teclado', 'Omarchy', 12, {
            status: 'failed',
          }),
          makeThread(now, 'done', 'Revisar copias de seguridad', 'CachyOS', 8, {
            status: 'completed',
          }),
          ...quietThreads(now),
        ],
        hosts: defaultHosts(),
        quotas: defaultQuotas(now),
        seenIds: SEEN_THREADS,
      };
    case 6:
      return {
        threads: quietThreads(now),
        hosts: defaultHosts().map((host) =>
          host.name === 'CachyOS' ? { ...host, online: false } : host
        ),
        quotas: defaultQuotas(now).map((quota) =>
          quota.provider === 'antigravity'
            ? { ...quota, usedPercent: null, resetsAt: null, windowMins: null }
            : quota
        ),
        seenIds: SEEN_THREADS,
      };
  }
  throw new Error(`Escena desconocida: ${sceneIndex}`);
}
