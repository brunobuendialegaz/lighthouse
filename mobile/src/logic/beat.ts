import type { Thread } from '../types.ts';
import { getThreadState, type ThreadState } from './sortThreads.ts';

export type BeatColor = 'ask' | 'fail' | 'done';

export interface BeatEvent {
  color: BeatColor;
  /** Hilos cuyo suceso provocó este latido (vacío en el latido periódico). */
  sourceIds: readonly string[];
}

export interface BeatMachineState {
  knownEventIds: ReadonlySet<string>;
  questionAnchorMs: number | null;
  reduceMotion: boolean | null;
  pending: BeatEvent | null;
  active: BeatEvent | null;
}

export type BeatAction =
  | {
      type: 'sync' | 'scene';
      nowMs: number;
      threads: readonly Thread[];
      seenIds: ReadonlySet<string>;
      mutedIds: ReadonlySet<string>;
    }
  | {
      type: 'mute' | 'markSeen';
      threadId: string;
      nowMs: number;
      threads: readonly Thread[];
      seenIds: ReadonlySet<string>;
      mutedIds: ReadonlySet<string>;
    }
  | { type: 'end'; beat: BeatEvent }
  | { type: 'reduceMotion'; value: boolean };

export const BEAT_DURATION_MS = 4_000;
export const QUESTION_BEAT_INTERVAL_MS = 60_000;
export const REST_FADE_MS = 600;

export function initialBeatState(reduceMotion: boolean | null = null): BeatMachineState {
  return {
    knownEventIds: new Set(),
    questionAnchorMs: null,
    reduceMotion,
    pending: null,
    active: null,
  };
}

export function colorForHeroState(state: ThreadState | null): BeatColor | null {
  switch (state) {
    case 'asks':
    case 'asks_muted':
      return 'ask';
    case 'failed':
      return 'fail';
    case 'done':
      return 'done';
    default:
      return null;
  }
}

const priority: Record<BeatColor, number> = {
  ask: 0,
  fail: 1,
  done: 2,
};

const eventColorByState: Partial<Record<string, BeatColor>> = {
  asks: 'ask',
  failed: 'fail',
  done: 'done',
};

export interface NewEventBeat {
  color: BeatColor | null;
  sourceIds: string[];
  nextKnownEventIds: Set<string>;
}

export function getNewEventBeat(
  threads: readonly Thread[],
  knownEventIds: ReadonlySet<string>,
  seenIds: ReadonlySet<string>,
  mutedIds: ReadonlySet<string>
): NewEventBeat {
  // Un suceso es hilo + tipo: si un hilo pasa de pregunta a terminado, vuelve a latir.
  const nextKnownEventIds = new Set<string>();
  const newIdsByColor: Record<BeatColor, string[]> = { ask: [], fail: [], done: [] };

  for (const thread of threads) {
    if (thread.parentThreadId !== null) {
      continue;
    }
    const state = getThreadState(thread, seenIds, mutedIds);
    const color = eventColorByState[state];
    if (!color) {
      continue;
    }
    const eventKey = `${thread.id}:${color}`;
    nextKnownEventIds.add(eventKey);
    if (!knownEventIds.has(eventKey)) {
      newIdsByColor[color].push(thread.id);
    }
  }

  if (newIdsByColor.ask.length > 0) {
    return { color: 'ask', sourceIds: newIdsByColor.ask, nextKnownEventIds };
  }
  if (newIdsByColor.fail.length > 0) {
    return { color: 'fail', sourceIds: newIdsByColor.fail, nextKnownEventIds };
  }
  if (newIdsByColor.done.length > 0) {
    return { color: 'done', sourceIds: newIdsByColor.done, nextKnownEventIds };
  }
  return { color: null, sourceIds: [], nextKnownEventIds };
}

export function hasUnmutedQuestion(
  threads: readonly Thread[],
  seenIds: ReadonlySet<string>,
  mutedIds: ReadonlySet<string>
): boolean {
  return threads.some(
    (thread) =>
      thread.parentThreadId === null && getThreadState(thread, seenIds, mutedIds) === 'asks'
  );
}

export function decideQuestionBeat(
  hasQuestion: boolean,
  nowMs: number,
  anchorMs: number | null
): { color: BeatColor | null; nextAnchorMs: number | null } {
  if (!hasQuestion) {
    return { color: null, nextAnchorMs: null };
  }
  if (anchorMs === null) {
    return { color: null, nextAnchorMs: nowMs };
  }
  if (nowMs - anchorMs >= QUESTION_BEAT_INTERVAL_MS) {
    return { color: 'ask', nextAnchorMs: nowMs };
  }
  return { color: null, nextAnchorMs: anchorMs };
}

export function mergeBeats(a: BeatEvent, b: BeatEvent): BeatEvent {
  if (priority[a.color] < priority[b.color]) {
    return a;
  }
  if (priority[b.color] < priority[a.color]) {
    return b;
  }
  return {
    color: a.color,
    sourceIds: [...new Set([...a.sourceIds, ...b.sourceIds])],
  };
}

export function cutBeatOnMute(beat: BeatEvent | null): BeatEvent | null {
  return beat?.color === 'ask' ? null : beat;
}

/** Corta el latido cuando ya no queda ningún hilo suyo sin ver. Devuelve el mismo objeto
 *  si sigue, para que la animación en curso no vuelva a empezar. */
export function cutBeatOnSeen(
  beat: BeatEvent | null,
  seenIds: ReadonlySet<string>
): BeatEvent | null {
  if (!beat || beat.sourceIds.length === 0) {
    return beat;
  }
  return beat.sourceIds.every((id) => seenIds.has(id)) ? null : beat;
}

function evaluate(
  state: BeatMachineState,
  params: {
    nowMs: number;
    threads: readonly Thread[];
    seenIds: ReadonlySet<string>;
    mutedIds: ReadonlySet<string>;
    reset: boolean;
    allowPeriodic: boolean;
  }
): BeatMachineState {
  let active = params.reset ? null : state.active;
  let pending = params.reset ? null : state.pending;
  const knownEventIds = params.reset ? new Set<string>() : new Set(state.knownEventIds);
  let questionAnchorMs = params.reset ? null : state.questionAnchorMs;
  const reduceMotion = state.reduceMotion;

  if (reduceMotion === true) {
    active = null;
    pending = null;
  }

  const newEvent = getNewEventBeat(
    params.threads,
    knownEventIds,
    params.seenIds,
    params.mutedIds
  );
  const hasQuestion = hasUnmutedQuestion(params.threads, params.seenIds, params.mutedIds);
  const periodic = params.allowPeriodic
    ? decideQuestionBeat(hasQuestion, params.nowMs, questionAnchorMs)
    : {
        color: null,
        nextAnchorMs: !hasQuestion
          ? null
          : questionAnchorMs === null
            ? params.nowMs
            : questionAnchorMs,
      };
  questionAnchorMs = periodic.nextAnchorMs;

  let candidate: BeatEvent | null = newEvent.color
    ? { color: newEvent.color, sourceIds: newEvent.sourceIds }
    : null;
  if (periodic.color) {
    const periodicBeat: BeatEvent = { color: periodic.color, sourceIds: [] };
    candidate = candidate ? mergeBeats(candidate, periodicBeat) : periodicBeat;
  }

  if (candidate) {
    if (reduceMotion === false) {
      active = candidate;
      pending = null;
    } else if (reduceMotion === null) {
      pending = pending ? mergeBeats(pending, candidate) : candidate;
    } else {
      active = null;
      pending = null;
    }
  }

  return {
    knownEventIds: newEvent.nextKnownEventIds,
    questionAnchorMs,
    reduceMotion,
    pending,
    active,
  };
}

export function beatReducer(state: BeatMachineState, action: BeatAction): BeatMachineState {
  switch (action.type) {
    case 'scene':
      return evaluate(state, {
        nowMs: action.nowMs,
        threads: action.threads,
        seenIds: action.seenIds,
        mutedIds: action.mutedIds,
        reset: true,
        allowPeriodic: true,
      });
    case 'sync':
      return evaluate(state, {
        nowMs: action.nowMs,
        threads: action.threads,
        seenIds: action.seenIds,
        mutedIds: action.mutedIds,
        reset: false,
        allowPeriodic: true,
      });
    case 'mute': {
      const cutState: BeatMachineState = {
        ...state,
        active: cutBeatOnMute(state.active),
        pending: cutBeatOnMute(state.pending),
      };
      return evaluate(cutState, {
        nowMs: action.nowMs,
        threads: action.threads,
        seenIds: action.seenIds,
        mutedIds: action.mutedIds,
        reset: false,
        allowPeriodic: false,
      });
    }
    case 'markSeen': {
      const cutState: BeatMachineState = {
        ...state,
        active: cutBeatOnSeen(state.active, action.seenIds),
        pending: cutBeatOnSeen(state.pending, action.seenIds),
      };
      return evaluate(cutState, {
        nowMs: action.nowMs,
        threads: action.threads,
        seenIds: action.seenIds,
        mutedIds: action.mutedIds,
        reset: false,
        allowPeriodic: false,
      });
    }
    case 'end':
      return state.active === action.beat ? { ...state, active: null } : state;
    case 'reduceMotion': {
      if (action.value) {
        return { ...state, reduceMotion: true, active: null, pending: null };
      }
      if (state.pending) {
        return { ...state, reduceMotion: false, active: state.pending, pending: null };
      }
      return { ...state, reduceMotion: false };
    }
  }
}
