import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getColumnFillHeight,
  getHostMetrics,
  getRamPercent,
  getTempLevel,
  getUsageLevel,
} from './levels.ts';
import type { Host } from '../types.ts';

test('getTempLevel: ámbar desde 75 y rojo desde 85', () => {
  assert.equal(getTempLevel(null), 'normal');
  assert.equal(getTempLevel(74.9), 'normal');
  assert.equal(getTempLevel(75), 'warn');
  assert.equal(getTempLevel(84.9), 'warn');
  assert.equal(getTempLevel(85), 'crit');
  assert.equal(getTempLevel(100), 'crit');
});

test('getUsageLevel: ámbar desde 80 y rojo desde 90', () => {
  assert.equal(getUsageLevel(null), 'normal');
  assert.equal(getUsageLevel(79.9), 'normal');
  assert.equal(getUsageLevel(80), 'warn');
  assert.equal(getUsageLevel(89.9), 'warn');
  assert.equal(getUsageLevel(90), 'crit');
  assert.equal(getUsageLevel(100), 'crit');
});

test('getRamPercent: null si falta usado o total, o si el total no es positivo', () => {
  assert.equal(getRamPercent({ ramUsedGb: 8, ramTotalGb: 32 }), 25);
  assert.equal(getRamPercent({ ramUsedGb: null, ramTotalGb: 32 }), null);
  assert.equal(getRamPercent({ ramUsedGb: 8, ramTotalGb: null }), null);
  assert.equal(getRamPercent({ ramUsedGb: 8, ramTotalGb: 0 }), null);
  assert.equal(getRamPercent({ ramUsedGb: 8, ramTotalGb: -1 }), null);
});

test('getHostMetrics: RAM derivada de usado y total', () => {
  const host: Host = {
    name: 'Omarchy',
    online: true,
    cpuPercent: 34,
    ramUsedGb: 9.2,
    ramTotalGb: 31.3,
    diskPercent: 46,
    tempC: 52,
  };
  const metrics = getHostMetrics(host);
  assert.equal(metrics.cpu, 34);
  assert.equal(metrics.disk, 46);
  assert.ok(metrics.ram !== null);
  assert.ok(Math.abs(metrics.ram - (9.2 / 31.3) * 100) < 1e-9);
});

test('getColumnFillHeight: null sin relleno; 0 pinta el mínimo de 22; escala con el alto', () => {
  assert.equal(getColumnFillHeight(null, 104), null);
  assert.equal(getColumnFillHeight(0, 104), 22);
  assert.equal(getColumnFillHeight(50, 104), 52);
  assert.equal(getColumnFillHeight(100, 104), 104);
  assert.equal(getColumnFillHeight(-10, 104), 22);
  assert.equal(getColumnFillHeight(150, 104), 104);
  assert.equal(getColumnFillHeight(50, 10), 10);
});
