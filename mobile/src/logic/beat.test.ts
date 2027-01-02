import test from 'node:test';
import assert from 'node:assert/strict';
import {
  beatReducer,
  colorForHeroState,
  cutBeatOnMute,
  cutBeatOnSeen,
  decideQuestionBeat,
  getNewEventBeat,
  initialBeatState,
  mergeBeats,
  QUESTION_BEAT_INTERVAL_MS,
  type BeatEvent,
  type BeatMachineState,
} from './beat.ts';
import type { Thread } from '../types.ts';

function makeThread(overrides: Partial<Thread> = {}): Thread {
  return {
    id: 't1',
    title: 'Hilo de prueba',
    host: 'Omarchy',
    status: 'completed',
    waitingForInput: false,
    pendingBackgroundTasks: 0,
    parentThreadId: null,
    detail: '',
    updatedAt: 1_000,
    ...overrides,
  };
}

const empty = new Set<string>();

function scene(
  state: BeatMachineState,
  threads: Thread[],
  nowMs: number,
  seenIds: ReadonlySet<string> = empty,
  mutedIds: ReadonlySet<string> = empty
): BeatMachineState {
  return beatReducer(state, { type: 'scene', nowMs, threads, seenIds, mutedIds });
}

function sync(
  state: BeatMachineState,
  threads: Thread[],
  nowMs: number,
  seenIds: ReadonlySet<string> = empty,
  mutedIds: ReadonlySet<string> = empty
): BeatMachineState {
  return beatReducer(state, { type: 'sync', nowMs, threads, seenIds, mutedIds });
}

test('colorForHeroState: color en reposo según el hilo del bloque', () => {
  assert.equal(colorForHeroState('asks'), 'ask');
  assert.equal(colorForHeroState('asks_muted'), 'ask');
  assert.equal(colorForHeroState('failed'), 'fail');
  assert.equal(colorForHeroState('done'), 'done');
  assert.equal(colorForHeroState('running'), null);
  assert.equal(colorForHeroState('seen'), null);
  assert.equal(colorForHeroState(null), null);
});

test('getNewEventBeat: prioridad pregunta > error > terminado y varios a la vez',
  () => {
    const threads = [
      makeThread({ id: 'd', status: 'completed' }),
      makeThread({ id: 'f', status: 'failed' }),
      makeThread({ id: 'a', waitingForInput: true, status: 'running' }),
    ];
    const all = getNewEventBeat(threads, empty, empty, empty);
    assert.equal(all.color, 'ask');
    assert.deepEqual(all.sourceIds, ['a']);

    const failAndDone = getNewEventBeat(threads.slice(0, 2), empty, empty, empty);
    assert.equal(failAndDone.color, 'fail');
    assert.deepEqual(failAndDone.sourceIds, ['f']);

    const doneOnly = getNewEventBeat([threads[0]], empty, empty, empty);
    assert.equal(doneOnly.color, 'done');
  }
);

test('getNewEventBeat: ignora subhilos, silenciados y vistos', () => {
  const threads = [
    makeThread({ id: 'ask', waitingForInput: true, status: 'running' }),
    makeThread({ id: 'fail', status: 'failed' }),
    makeThread({ id: 'done', status: 'completed' }),
    makeThread({ id: 'sub', status: 'failed', parentThreadId: 'ask' }),
  ];
  const result = getNewEventBeat(
    threads,
    empty,
    new Set(['fail', 'done', 'sub']),
    new Set(['ask'])
  );
  assert.equal(result.color, null);
  assert.deepEqual(result.sourceIds, []);
});

test('getNewEventBeat: un hilo ya conocido no vuelve a latir', () => {
  const threads = [makeThread({ id: 'done', status: 'completed' })];
  const first = getNewEventBeat(threads, empty, empty, empty);
  assert.equal(first.color, 'done');
  const second = getNewEventBeat(threads, first.nextKnownEventIds, empty, empty);
  assert.equal(second.color, null);
});

test('decideQuestionBeat: latido ámbar cada 60 s mientras haya pregunta sin silenciar', () => {
  assert.deepEqual(decideQuestionBeat(false, 1_000, 0), { color: null, nextAnchorMs: null });
  assert.deepEqual(decideQuestionBeat(true, 1_000, null), { color: null, nextAnchorMs: 1_000 });
  assert.deepEqual(decideQuestionBeat(true, 50_000, 0), { color: null, nextAnchorMs: 0 });
  assert.deepEqual(decideQuestionBeat(true, 60_000, 0), { color: 'ask', nextAnchorMs: 60_000 });
});

test('scene: pregunta, error y terminado a la vez dan un solo latido con prioridad', () => {
  const threads = [
    makeThread({ id: 'ask', waitingForInput: true, status: 'running' }),
    makeThread({ id: 'fail', status: 'failed' }),
    makeThread({ id: 'done', status: 'completed' }),
  ];
  const state = scene(initialBeatState(false), threads, 1_000);
  assert.equal(state.active?.color, 'ask');
  assert.deepEqual(state.active?.sourceIds, ['ask']);
});

test('scene: sin asks, failed ni done no hay latido', () => {
  const threads = [
    makeThread({ id: 'run', status: 'running' }),
    makeThread({ id: 'seen', status: 'completed' }),
  ];
  const state = scene(initialBeatState(false), threads, 1_000, new Set(['seen']));
  assert.equal(state.active, null);
  assert.equal(state.pending, null);
});

test('reduceMotion: el latido pendiente espera; con false se reproduce; con true no hay latido',
  () => {
    const threads = [makeThread({ id: 'ask', waitingForInput: true, status: 'running' })];
    let state = scene(initialBeatState(null), threads, 1_000);
    assert.equal(state.active, null);
    assert.equal(state.pending?.color, 'ask');

    state = beatReducer(state, { type: 'reduceMotion', value: false });
    assert.equal(state.active?.color, 'ask');
    assert.equal(state.pending, null);

    state = beatReducer(state, { type: 'reduceMotion', value: true });
    assert.equal(state.active, null);
    assert.equal(state.pending, null);

    const stateTrue = scene(initialBeatState(true), threads, 1_000);
    assert.equal(stateTrue.active, null);
    assert.equal(stateTrue.pending, null);
  }
);

test('latido periódico: amber cada 60 s con pregunta sin silenciar', () => {
  const threads = [makeThread({ id: 'ask', waitingForInput: true, status: 'running' })];
  let state = scene(initialBeatState(false), threads, 1_000);
  const first = state.active;
  assert.equal(first?.color, 'ask');
  state = beatReducer(state, { type: 'end', beat: first as BeatEvent });
  assert.equal(state.active, null);

  state = sync(state, threads, 1_000 + 30_000);
  assert.equal(state.active, null);

  state = sync(state, threads, 1_000 + QUESTION_BEAT_INTERVAL_MS);
  assert.equal(state.active?.color, 'ask');
  const second = state.active as BeatEvent;
  state = beatReducer(state, { type: 'end', beat: second });

  state = sync(state, threads, 1_000 + QUESTION_BEAT_INTERVAL_MS + 30_000);
  assert.equal(state.active, null);

  state = sync(state, threads, 1_000 + 2 * QUESTION_BEAT_INTERVAL_MS);
  assert.equal(state.active?.color, 'ask');
});

test('silenciar corta el latido ámbar en curso y el pendiente', () => {
  const threads = [makeThread({ id: 'ask', waitingForInput: true, status: 'running' })];
  let state = scene(initialBeatState(false), threads, 0);
  assert.equal(state.active?.color, 'ask');
  state = beatReducer(state, {
    type: 'mute',
    threadId: 'ask',
    nowMs: 100,
    threads,
    seenIds: empty,
    mutedIds: new Set(['ask']),
  });
  assert.equal(state.active, null);
  assert.equal(state.questionAnchorMs, null);

  let pendingState = scene(initialBeatState(null), threads, 0);
  assert.equal(pendingState.pending?.color, 'ask');
  pendingState = beatReducer(pendingState, {
    type: 'mute',
    threadId: 'ask',
    nowMs: 100,
    threads,
    seenIds: empty,
    mutedIds: new Set(['ask']),
  });
  assert.equal(pendingState.pending, null);
  assert.equal(pendingState.questionAnchorMs, null);
});

test('silenciar no corta un latido rojo o verde', () => {
  const ask = makeThread({ id: 'ask', waitingForInput: true, status: 'running' });
  const fail = makeThread({ id: 'fail', status: 'failed' });
  const redBeat: BeatEvent = { color: 'fail', sourceIds: ['fail'] };
  assert.equal(cutBeatOnMute(redBeat), redBeat);
  assert.equal(cutBeatOnMute({ color: 'done', sourceIds: [] })?.color, 'done');
  assert.equal(cutBeatOnMute(redBeat)?.color, 'fail');
  assert.equal(cutBeatOnMute({ color: 'ask', sourceIds: ['ask'] }), null);

  let state = scene(initialBeatState(false), [ask], 0);
  const askBeat = state.active as BeatEvent;
  state = beatReducer(state, { type: 'end', beat: askBeat });
  state = sync(state, [ask, fail], 100);
  assert.equal(state.active?.color, 'fail');
  state = beatReducer(state, {
    type: 'mute',
    threadId: 'ask',
    nowMs: 200,
    threads: [ask, fail],
    seenIds: empty,
    mutedIds: new Set(['ask']),
  });
  assert.equal(state.active?.color, 'fail');
});

test('marcar como visto corta el latido de ese hilo y no provoca latido del siguiente', () => {
  const fail = makeThread({ id: 'fail', status: 'failed' });
  const done = makeThread({ id: 'done', status: 'completed' });
  let state = scene(initialBeatState(false), [fail, done], 0);
  assert.equal(state.active?.color, 'fail');
  state = beatReducer(state, {
    type: 'markSeen',
    threadId: 'fail',
    nowMs: 100,
    threads: [fail, done],
    seenIds: new Set(['fail']),
    mutedIds: empty,
  });
  assert.equal(state.active, null);
});

test('marcar como visto uno de varios no reinicia el latido', () => {
  const fail1 = makeThread({ id: 'f1', status: 'failed' });
  const fail2 = makeThread({ id: 'f2', status: 'failed' });
  let state = scene(initialBeatState(false), [fail1, fail2], 0);
  assert.deepEqual(state.active?.sourceIds, ['f1', 'f2']);
  const original = state.active;
  state = beatReducer(state, {
    type: 'markSeen',
    threadId: 'f1',
    nowMs: 100,
    threads: [fail1, fail2],
    seenIds: new Set(['f1']),
    mutedIds: empty,
  });
  assert.equal(state.active, original);
  state = beatReducer(state, {
    type: 'markSeen',
    threadId: 'f2',
    nowMs: 200,
    threads: [fail1, fail2],
    seenIds: new Set(['f1', 'f2']),
    mutedIds: empty,
  });
  assert.equal(state.active, null);
});

test('cutBeatOnSeen no toca un latido de otro hilo', () => {
  const beat: BeatEvent = { color: 'fail', sourceIds: ['f1'] };
  assert.equal(cutBeatOnSeen(beat, new Set(['f2'])), beat);
  assert.equal(cutBeatOnSeen(beat, new Set(['f1'])), null);
});

test('cambiar de escena corta el latido anterior y cuenta todo como suceso nuevo', () => {
  const ask = makeThread({ id: 'same', waitingForInput: true, status: 'running' });
  const done = makeThread({ id: 'same', status: 'completed' });
  let state = scene(initialBeatState(false), [ask], 0);
  assert.equal(state.active?.color, 'ask');
  state = scene(state, [done], 100);
  assert.equal(state.active?.color, 'done');
  assert.deepEqual(state.active?.sourceIds, ['same']);

  const running = makeThread({ id: 'run', status: 'running' });
  state = scene(state, [running], 200);
  assert.equal(state.active, null);
  assert.equal(state.pending, null);
});

test('mergeBeats: prioridad y unión de fuentes', () => {
  const ask: BeatEvent = { color: 'ask', sourceIds: ['a'] };
  const fail: BeatEvent = { color: 'fail', sourceIds: ['f'] };
  const fail2: BeatEvent = { color: 'fail', sourceIds: ['f2'] };
  assert.equal(mergeBeats(ask, fail), ask);
  assert.equal(mergeBeats(fail, ask), ask);
  assert.deepEqual(mergeBeats(fail, fail2), { color: 'fail', sourceIds: ['f', 'f2'] });
  assert.deepEqual(
    mergeBeats({ color: 'ask', sourceIds: [] }, { color: 'ask', sourceIds: ['a'] }),
    { color: 'ask', sourceIds: ['a'] }
  );
});

test('end: solo apaga el latido que corresponde', () => {
  const threads = [makeThread({ id: 'ask', waitingForInput: true, status: 'running' })];
  const state = scene(initialBeatState(false), threads, 0);
  const active = state.active as BeatEvent;
  const other: BeatEvent = { ...active };
  assert.equal(beatReducer(state, { type: 'end', beat: other }).active, active);
  assert.equal(beatReducer(state, { type: 'end', beat: active }).active, null);
});

test('un hilo que pasa de pregunta a terminado o fallido vuelve a latir', () => {
  const ask = makeThread({ id: 't', waitingForInput: true, status: 'running' });
  let state = scene(initialBeatState(false), [ask], 0);
  state = beatReducer(state, { type: 'end', beat: state.active as BeatEvent });

  state = sync(state, [makeThread({ id: 't', status: 'failed' })], 100);
  assert.equal(state.active?.color, 'fail');
  state = beatReducer(state, { type: 'end', beat: state.active as BeatEvent });

  state = sync(state, [makeThread({ id: 't', status: 'running' })], 200);
  state = sync(state, [makeThread({ id: 't', status: 'completed' })], 300);
  assert.equal(state.active?.color, 'done');
});
