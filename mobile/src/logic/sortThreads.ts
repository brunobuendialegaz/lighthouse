import type { Thread } from '../types';

export type ThreadState = 'asks' | 'failed' | 'done' | 'running' | 'background' | 'seen';

// Orden en el que se muestran los grupos en el panel.
const stateOrder: Record<ThreadState, number> = {
  asks: 0,
  failed: 1,
  done: 2,
  running: 3,
  background: 4,
  seen: 5,
};

export function getThreadState(thread: Thread, seenIds: ReadonlySet<string>): ThreadState {
  if (thread.waitingForInput) {
    return 'asks';
  }
  if (thread.status === 'failed') {
    return seenIds.has(thread.id) ? 'seen' : 'failed';
  }
  if (thread.status === 'running') {
    return 'running';
  }
  // Está completado: si quedan tareas en segundo plano, sigue "vivo".
  if (thread.pendingBackgroundTasks > 0) {
    return 'background';
  }
  return seenIds.has(thread.id) ? 'seen' : 'done';
}

export function getVisibleThreads(
  threads: readonly Thread[],
  seenIds: ReadonlySet<string>
): Thread[] {
  return threads
    .filter((thread) => thread.parentThreadId === null)
    .sort((a, b) => {
      const byState = stateOrder[getThreadState(a, seenIds)] - stateOrder[getThreadState(b, seenIds)];
      if (byState !== 0) {
        return byState;
      }
      return b.updatedAt - a.updatedAt;
    });
}
