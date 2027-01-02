import test from 'node:test';
import assert from 'node:assert/strict';
import { getThreadLayout, getThreadState, getVisibleThreads } from './sortThreads.ts';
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
    detail: 'Detalle',
    updatedAt: 1_000,
    ...overrides,
  };
}

test('getThreadState: pregunta gana aunque el hilo esté fallido', () => {
  const thread = makeThread({ status: 'failed', waitingForInput: true });
  assert.equal(getThreadState(thread, new Set(), new Set()), 'asks');
});

test('getThreadState: pregunta silenciada es asks_muted, no seen', () => {
  const thread = makeThread({ id: 'q1', waitingForInput: true });
  assert.equal(getThreadState(thread, new Set(), new Set(['q1'])), 'asks_muted');
  assert.equal(getThreadState(thread, new Set(['q1']), new Set(['q1'])), 'asks_muted');
  assert.equal(getThreadState(thread, new Set(['q1']), new Set()), 'asks');
});

test('getThreadState: fallido y vista', () => {
  const thread = makeThread({ id: 'f1', status: 'failed' });
  assert.equal(getThreadState(thread, new Set(), new Set()), 'failed');
  assert.equal(getThreadState(thread, new Set(['f1']), new Set()), 'seen');
  assert.equal(getThreadState(thread, new Set(), new Set(['f1'])), 'failed');
});

test('getThreadState: trabajando, aunque tenga tareas en segundo plano', () => {
  const thread = makeThread({ status: 'running', pendingBackgroundTasks: 2 });
  assert.equal(getThreadState(thread, new Set(), new Set()), 'running');
});

test('getThreadState: completado con tareas en segundo plano es running', () => {
  const thread = makeThread({ status: 'completed', pendingBackgroundTasks: 1 });
  assert.equal(getThreadState(thread, new Set(), new Set()), 'running');
  assert.equal(getThreadState(thread, new Set(['t1']), new Set()), 'running');
});

test('getThreadState: terminado y visto', () => {
  const thread = makeThread({ id: 'd1', status: 'completed' });
  assert.equal(getThreadState(thread, new Set(), new Set()), 'done');
  assert.equal(getThreadState(thread, new Set(['d1']), new Set()), 'seen');
});

test('getVisibleThreads: quita subhilos y no modifica el array original', () => {
  const parent = makeThread({ id: 'padre', updatedAt: 10 });
  const child = makeThread({ id: 'hijo', parentThreadId: 'padre', updatedAt: 99 });
  const input = [child, parent];

  const visible = getVisibleThreads(input, new Set(), new Set());

  assert.deepEqual(
    visible.map((thread) => thread.id),
    ['padre']
  );
  assert.deepEqual(
    input.map((thread) => thread.id),
    ['hijo', 'padre']
  );
});

test('getVisibleThreads: ordena por grupo; las preguntas por más antigua y el resto por más reciente', () => {
  const threads: Thread[] = [
    makeThread({ id: 'seen-new', updatedAt: 900 }),
    makeThread({ id: 'seen-old', updatedAt: 800 }),
    makeThread({ id: 'running-old', status: 'running', updatedAt: 500 }),
    makeThread({ id: 'running-new', status: 'running', updatedAt: 700 }),
    makeThread({ id: 'done-old', updatedAt: 300 }),
    makeThread({ id: 'done-new', updatedAt: 400 }),
    makeThread({ id: 'failed', status: 'failed', updatedAt: 200 }),
    makeThread({ id: 'asks-old', waitingForInput: true, updatedAt: 100 }),
    makeThread({ id: 'asks-new', waitingForInput: true, updatedAt: 600 }),
    makeThread({ id: 'muted-old', waitingForInput: true, updatedAt: 40 }),
    makeThread({ id: 'muted-new', waitingForInput: true, updatedAt: 60 }),
  ];

  const visible = getVisibleThreads(
    threads,
    new Set(['seen-new', 'seen-old']),
    new Set(['muted-old', 'muted-new'])
  );

  assert.deepEqual(
    visible.map((thread) => thread.id),
    ['asks-old', 'asks-new', 'muted-old', 'muted-new', 'failed', 'done-new', 'done-old', 'running-new', 'running-old', 'seen-new', 'seen-old']
  );
});

test('getThreadLayout: el bloque grande es el primero si es pregunta, error o terminado', () => {
  const threads: Thread[] = [
    makeThread({ id: 'done', status: 'completed', updatedAt: 500 }),
    makeThread({ id: 'run', status: 'running', updatedAt: 900 }),
    makeThread({ id: 'fail', status: 'failed', updatedAt: 400 }),
  ];

  const layout = getThreadLayout(threads, new Set(), new Set());
  assert.equal(layout.hero?.id, 'fail');
  assert.equal(layout.heroState, 'failed');
  assert.deepEqual(
    layout.rows.map((thread) => thread.id),
    ['done', 'run']
  );
});

test('getThreadLayout: sin asks, asks_muted, failed ni done no hay bloque', () => {
  const threads: Thread[] = [
    makeThread({ id: 'run', status: 'running', updatedAt: 900 }),
    makeThread({ id: 'seen', status: 'completed', updatedAt: 100 }),
  ];

  const layout = getThreadLayout(threads, new Set(['seen']), new Set());
  assert.equal(layout.hero, null);
  assert.equal(layout.heroState, null);
  assert.deepEqual(
    layout.rows.map((thread) => thread.id),
    ['run', 'seen']
  );
});

test('getThreadLayout: bloque silenciado sigue siendo bloque', () => {
  const threads: Thread[] = [
    makeThread({ id: 'ask', waitingForInput: true, updatedAt: 100 }),
    makeThread({ id: 'run', status: 'running', updatedAt: 200 }),
  ];

  const layout = getThreadLayout(threads, new Set(), new Set(['ask']));
  assert.equal(layout.hero?.id, 'ask');
  assert.equal(layout.heroState, 'asks_muted');
  assert.deepEqual(
    layout.rows.map((thread) => thread.id),
    ['run']
  );
});
