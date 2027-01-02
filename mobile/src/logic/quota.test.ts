import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatResetTime,
  getQuotaView,
  getRemainingPercent,
  getWindowRemainingFraction,
} from './quota.ts';
import type { Quota } from '../types.ts';

const MIN = 60_000;
const NOW = 1_000_000_000;

function makeQuota(overrides: Partial<Quota> = {}): Quota {
  return {
    provider: 'claude',
    usedPercent: 36,
    resetsAt: NOW + 185 * MIN,
    windowMins: 440,
    ...overrides,
  };
}

test('getRemainingPercent: 100 menos lo usado, recortado a 0–100', () => {
  assert.equal(getRemainingPercent(36), 64);
  assert.equal(getRemainingPercent(-20), 100);
  assert.equal(getRemainingPercent(150), 0);
  assert.equal(getRemainingPercent(null), null);
});

test('getQuotaView: porcentaje que queda y tiempo hasta el reinicio', () => {
  const view = getQuotaView(makeQuota(), NOW);
  assert.equal(view.remainingPercent, 64);
  assert.equal(view.fillPercent, 64);
  assert.equal(view.valueText, '64 % · 3 h 5 min');
  assert.ok(view.markerPercent !== null);
  assert.ok(Math.abs(view.markerPercent - (185 / 440) * 100) < 1e-9);
});

test('getQuotaView: redondea el número de la barra y del texto', () => {
  const view = getQuotaView(makeQuota({ usedPercent: 36.4, resetsAt: null, windowMins: null }), NOW);
  assert.equal(view.valueText, '64 %');
  assert.ok(view.remainingPercent !== null);
  assert.ok(Math.abs(view.remainingPercent - 63.6) < 1e-9);
});

test('getQuotaView: sin usedPercent muestra raya, barra vacía y sin marca', () => {
  const view = getQuotaView(
    makeQuota({ usedPercent: null, resetsAt: NOW + 120 * MIN, windowMins: 240 }),
    NOW
  );
  assert.equal(view.valueText, '—');
  assert.equal(view.remainingPercent, null);
  assert.equal(view.fillPercent, null);
  assert.equal(view.markerPercent, null);
});

test('getQuotaView: sin resetsAt o ya pasado solo muestra el porcentaje y no marca', () => {
  for (const resetsAt of [null, NOW, NOW - 1]) {
    const view = getQuotaView(makeQuota({ resetsAt }), NOW);
    assert.equal(view.valueText, '64 %');
    assert.equal(view.fillPercent, 64);
    assert.equal(view.markerPercent, null);
  }
});

test('getQuotaView: sin windowMins muestra tiempo pero no marca', () => {
  const view = getQuotaView(makeQuota({ windowMins: null }), NOW);
  assert.equal(view.valueText, '64 % · 3 h 5 min');
  assert.equal(view.markerPercent, null);
});

test('formatResetTime: minutos si queda menos de una hora; horas y minutos si no', () => {
  assert.equal(formatResetTime(NOW + 45 * MIN, NOW), '45 min');
  assert.equal(formatResetTime(NOW + 60 * MIN, NOW), '1 h');
  assert.equal(formatResetTime(NOW + 185 * MIN, NOW), '3 h 5 min');
  assert.equal(formatResetTime(NOW + 30 * 1000, NOW), '1 min');
  assert.equal(formatResetTime(NOW, NOW), null);
  assert.equal(formatResetTime(null, NOW), null);
});

test('getWindowRemainingFraction: proporción de ventana restante recortada a 0–1', () => {
  assert.equal(getWindowRemainingFraction(NOW + 120 * MIN, 240, NOW), 0.5);
  assert.equal(getWindowRemainingFraction(NOW + 300 * MIN, 240, NOW), 1);
  assert.equal(getWindowRemainingFraction(NOW, 240, NOW), null);
  assert.equal(getWindowRemainingFraction(NOW + 120 * MIN, null, NOW), null);
  assert.equal(getWindowRemainingFraction(NOW + 120 * MIN, 0, NOW), null);
});
