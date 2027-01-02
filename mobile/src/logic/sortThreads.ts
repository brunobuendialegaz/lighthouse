import type { Thread } from '../types.ts';

export type HeroState = 'asks' | 'asks_muted' | 'failed' | 'done';
export type ThreadState = HeroState | 'running' | 'seen';

// Orden en el que se muestran los grupos en el panel.
const stateOrder: Record<ThreadState, number> = {
  asks: 0,
  asks_muted: 1,
  failed: 2,
  done: 3,
  running: 4,
  seen: 5,
};

const oldestFirstStates: ReadonlySet<ThreadState> = new Set(['asks', 'asks_muted']);

export function getThreadState(
  thread: Thread,
  seenIds: ReadonlySet<string>,
  mutedIds: ReadonlySet<string>
): ThreadState {
  if (thread.waitingForInput) {
    return mutedIds.has(thread.id) ? 'asks_muted' : 'asks';
  }
  if (thread.status === 'failed') {
    return seenIds.has(thread.id) ? 'seen' : 'failed';
  }
  if (thread.status === 'running') {
    return 'running';
  }
  // Un hilo completado con tareas en segundo plano sigue vivo.
  if (thread.pendingBackgroundTasks > 0) {
    return 'running';
  }
  return seenIds.has(thread.id) ? 'seen' : 'done';
}

export function getVisibleThreads(
  threads: readonly Thread[],
  seenIds: ReadonlySet<string>,
  mutedIds: ReadonlySet<string>
): Thread[] {
  return threads
    .filter((thread) => thread.parentThreadId === null)
    .sort((a, b) => {
      const stateA = getThreadState(a, seenIds, mutedIds);
      const stateB = getThreadState(b, seenIds, mutedIds);
      const byState = stateOrder[stateA] - stateOrder[stateB];
      if (byState !== 0) {
        return byState;
      }
      if (oldestFirstStates.has(stateA)) {
        return a.updatedAt - b.updatedAt;
      }
      return b.updatedAt - a.updatedAt;
    });
}

export interface ThreadLayout {
  hero: Thread | null;
  heroState: HeroState | null;
  rows: Thread[];
}

export function getThreadLayout(
  threads: readonly Thread[],
  seenIds: ReadonlySet<string>,
  mutedIds: ReadonlySet<string>
): ThreadLayout {
  const visible = getVisibleThreads(threads, seenIds, mutedIds);
  const first = visible[0];
  if (!first) {
    return { hero: null, heroState: null, rows: [] };
  }
  const firstState = getThreadState(first, seenIds, mutedIds);
  if (firstState === 'asks' || firstState === 'asks_muted' || firstState === 'failed' || firstState === 'done') {
    return { hero: first, heroState: firstState, rows: visible.slice(1) };
  }
  return { hero: null, heroState: null, rows: visible };
}
