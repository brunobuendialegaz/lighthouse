import test from 'node:test';
import assert from 'node:assert/strict';
import { getThreadState, getVisibleThreads } from './sortThreads.ts';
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
  assert.equal(getThreadState(thread, new Set()), 'asks');
});

test('getThreadState: fallido y vista', () => {
  const thread = makeThread({ id: 'f1', status: 'failed' });
  assert.equal(getThreadState(thread, new Set()), 'failed');
  assert.equal(getThreadState(thread, new Set(['f1'])), 'seen');
});

test('getThreadState: trabajando, aunque tenga tareas en segundo plano', () => {
  const thread = makeThread({ status: 'running', pendingBackgroundTasks: 2 });
  assert.equal(getThreadState(thread, new Set()), 'running');
});

test('getThreadState: completado con tareas en segundo plano es background', () => {
  const thread = makeThread({ status: 'completed', pendingBackgroundTasks: 1 });
  assert.equal(getThreadState(thread, new Set()), 'background');
  assert.equal(getThreadState(thread, new Set(['t1'])), 'background');
});

test('getThreadState: terminado y visto', () => {
  const thread = makeThread({ id: 'd1', status: 'completed' });
  assert.equal(getThreadState(thread, new Set()), 'done');
  assert.equal(getThreadState(thread, new Set(['d1'])), 'seen');
});

test('getVisibleThreads: quita subhilos y no modifica el array original', () => {
  const parent = makeThread({ id: 'padre', updatedAt: 10 });
  const child = makeThread({ id: 'hijo', parentThreadId: 'padre', updatedAt: 99 });
  const input = [child, parent];

  const visible = getVisibleThreads(input, new Set());

  assert.deepEqual(
    visible.map((thread) => thread.id),
    ['padre']
  );
  assert.deepEqual(
    input.map((thread) => thread.id),
    ['hijo', 'padre']
  );
});

test('getVisibleThreads: ordena por grupo y, dentro de cada grupo, por más reciente', () => {
  const threads: Thread[] = [
    makeThread({ id: 'seen', updatedAt: 900 }),
    makeThread({ id: 'background', status: 'completed', pendingBackgroundTasks: 1, updatedAt: 800 }),
    makeThread({ id: 'running-old', status: 'running', updatedAt: 500 }),
    makeThread({ id: 'running-new', status: 'running', updatedAt: 700 }),
    makeThread({ id: 'done-old', updatedAt: 300 }),
    makeThread({ id: 'done-new', updatedAt: 400 }),
    makeThread({ id: 'failed', status: 'failed', updatedAt: 200 }),
    makeThread({ id: 'asks-old', waitingForInput: true, updatedAt: 100 }),
    makeThread({ id: 'asks-new', waitingForInput: true, updatedAt: 600 }),
  ];

  const visible = getVisibleThreads(threads, new Set(['seen', 'done-old']));

  assert.deepEqual(
    visible.map((thread) => thread.id),
    ['asks-new', 'asks-old', 'failed', 'done-new', 'running-new', 'running-old', 'background', 'seen', 'done-old']
  );
});
