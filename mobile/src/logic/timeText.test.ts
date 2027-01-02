import test from 'node:test';
import assert from 'node:assert/strict';
import { formatFullAgo, formatHeroHeadline, formatRowMeta, formatShortAgo } from './timeText.ts';

const MIN = 60_000;
const NOW = 1_000_000_000;

test('formatShortAgo: ahora, minutos y horas', () => {
  assert.equal(formatShortAgo(NOW, NOW), 'ahora');
  assert.equal(formatShortAgo(NOW + 10_000, NOW), 'ahora');
  assert.equal(formatShortAgo(NOW - 4 * MIN, NOW), '4 min');
  assert.equal(formatShortAgo(NOW - 60 * MIN, NOW), '1 h');
  assert.equal(formatShortAgo(NOW - 90 * MIN, NOW), '1 h');
});

test('formatRowMeta: equipo y tiempo', () => {
  assert.equal(formatRowMeta('Omarchy', NOW - 4 * MIN, NOW), 'Omarchy · 4 min');
  assert.equal(formatRowMeta('Omarchy', NOW - 2 * 60 * MIN, NOW), 'Omarchy · 2 h');
  assert.equal(formatRowMeta('Omarchy', NOW, NOW), 'Omarchy · ahora');
});

test('formatFullAgo: hace un momento, minutos y horas', () => {
  assert.equal(formatFullAgo(NOW, NOW), 'hace un momento');
  assert.equal(formatFullAgo(NOW - 3 * MIN, NOW), 'hace 3 min');
  assert.equal(formatFullAgo(NOW - 60 * MIN, NOW), 'hace 1 h');
});

test('formatHeroHeadline: texto según el estado del bloque', () => {
  assert.equal(
    formatHeroHeadline('asks', 'Omarchy', NOW - 3 * MIN, NOW),
    'Te espera hace 3 min · Omarchy'
  );
  assert.equal(
    formatHeroHeadline('asks_muted', 'Omarchy', NOW - 3 * MIN, NOW),
    'Silenciada · Te espera hace 3 min · Omarchy'
  );
  assert.equal(
    formatHeroHeadline('done', 'CachyOS', NOW - 3 * MIN, NOW),
    'Terminó hace 3 min · CachyOS'
  );
  assert.equal(
    formatHeroHeadline('failed', 'Omarchy', NOW - 3 * MIN, NOW),
    'Falló hace 3 min · Omarchy'
  );
  assert.equal(
    formatHeroHeadline('done', 'CachyOS', NOW, NOW),
    'Terminó hace un momento · CachyOS'
  );
});
