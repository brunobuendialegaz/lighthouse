import type { Host, Thread } from '../types';

// Los "hace N min" se calculan desde que arranca la app para que los datos de ejemplo queden recientes.
const now = Date.now();
const minutesAgo = (minutes: number) => now - minutes * 60_000;

// Orden descolocado a propósito: el panel los ordena con getVisibleThreads.
export const mockThreads: Thread[] = [
  {
    id: 't-backup',
    title: 'Revisar copias de seguridad',
    host: 'CachyOS',
    status: 'completed',
    waitingForInput: false,
    pendingBackgroundTasks: 2,
    parentThreadId: null,
    detail: 'Terminado; quedan 2 tareas en segundo plano.',
    updatedAt: minutesAgo(8),
  },
  {
    id: 't-packages',
    title: 'Limpiar paquetes huérfanos',
    host: 'CachyOS',
    status: 'completed',
    waitingForInput: false,
    pendingBackgroundTasks: 0,
    parentThreadId: null,
    detail: 'Hecho: 14 paquetes eliminados, 1,8 GB liberados.',
    updatedAt: minutesAgo(35),
  },
  {
    id: 't-migrate',
    title: 'Migrar la base de datos de Lighthouse',
    host: 'Omarchy',
    status: 'running',
    waitingForInput: false,
    pendingBackgroundTasks: 0,
    parentThreadId: null,
    detail: 'Creando la tabla de recursos y copiando los datos antiguos.',
    updatedAt: minutesAgo(4),
  },
  {
    id: 't-firmware',
    title: 'Compilar el firmware del teclado',
    host: 'Omarchy',
    status: 'failed',
    waitingForInput: false,
    pendingBackgroundTasks: 0,
    parentThreadId: null,
    detail: 'Error: no se encontró el toolchain arm-none-eabi.',
    updatedAt: minutesAgo(12),
  },
  {
    id: 't-ask',
    title: '¿Agrupar o descartar los avisos duplicados?',
    host: 'Omarchy',
    status: 'running',
    waitingForInput: true,
    pendingBackgroundTasks: 0,
    parentThreadId: null,
    detail: 'Hay 12 avisos repetidos en la bandeja. ¿Los agrupo en uno o los borro?',
    updatedAt: minutesAgo(1),
  },
  {
    id: 't-ask-sub',
    title: 'Subhilo: revisar los avisos duplicados',
    host: 'Omarchy',
    status: 'completed',
    waitingForInput: false,
    pendingBackgroundTasks: 0,
    parentThreadId: 't-ask',
    detail: 'No debe verse en el panel.',
    updatedAt: minutesAgo(2),
  },
];

export const mockHosts: Host[] = [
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
    // Cambia a false para ver el estado "sin conexión".
    online: true,
    cpuPercent: 12,
    ramUsedGb: 5.4,
    ramTotalGb: 15.6,
    diskPercent: 71,
    tempC: 44,
  },
];
