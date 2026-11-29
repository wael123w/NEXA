import test from 'node:test';
import assert from 'node:assert/strict';
import { chartPoints, effectiveProviderId, metricValue, realMetricHistory, DASHBOARD_COPY } from './dashboard';
import { AppSettingsSchema, SystemSnapshotSchema } from './schemas';

function snapshot(id: string, capturedAt: string, cpuUsagePct = 30) {
  return SystemSnapshotSchema.parse({ id, capturedAt, source: 'real', platform: 'test', hostname: 'unit-test', uptimeSeconds: 10,
    cpuUsagePct, cpuCores: 4, ramTotalGb: 8, ramUsedGb: 2, ramUsagePct: 25, diskTotalGb: 100, diskFreeGb: 50,
    diskUsedPct: 50, networkConnected: true, activeInterfaces: [], batteryPresent: false, batteryPercent: null, batteryCharging: null });
}

test('dashboard metric history excludes simulated samples and sorts real captured times', () => {
  const later = snapshot('later','2026-01-01T00:00:20Z');
  const earlier = snapshot('earlier','2026-01-01T00:00:00Z');
  const simulated = { ...later, id: 'simulated', source: 'simulated' as const };
  assert.deepEqual(realMetricHistory([later, simulated, earlier]).map(s => s.id), ['earlier','later']);
});

test('chart positions use elapsed time and a fixed 0–100 scale, not invented samples', () => {
  const points = chartPoints([snapshot('a','2026-01-01T00:00:00Z',0), snapshot('b','2026-01-01T00:00:05Z',50), snapshot('c','2026-01-01T00:00:20Z',100)],'cpu');
  assert.deepEqual(points.map(p => p.x),[4,62,236]);
  assert.deepEqual(points.map(p => p.y),[60,32,4]);
  assert.equal(chartPoints([], 'cpu').length, 0);
  assert.equal(chartPoints([snapshot('single','2026-01-01T00:00:00Z')], 'cpu')[0].x,120);
});

test('unavailable battery and zero-capacity disk are not rendered as a fabricated zero percent', () => {
  const value = snapshot('s','2026-01-01T00:00:00Z');
  assert.equal(metricValue(value,'battery'),null);
  assert.equal(metricValue({...value,diskTotalGb:0},'disk'),null);
  assert.equal(metricValue({...value,source:'simulated'},'cpu'),null);
  assert.equal(metricValue({...value,batteryPresent:true,batteryPercent:0},'battery'),0);
  assert.equal(metricValue({...value,networkConnected:false},'network'),0);
});

test('local mode resolves the actual Ollama provider and translations have matching keys', () => {
  assert.equal(effectiveProviderId(AppSettingsSchema.parse({ aiMode:'local',preferredProviderId:'codecraft-api' })),'local-ollama');
  assert.equal(effectiveProviderId(AppSettingsSchema.parse({ aiMode:'online',preferredProviderId:'codecraft-api' })),'codecraft-api');
  assert.deepEqual(Object.keys(DASHBOARD_COPY.en).sort(),Object.keys(DASHBOARD_COPY.ar).sort());
});
