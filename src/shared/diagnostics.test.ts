import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSimulatedSnapshot,
  evaluateDiagnostics,
  shouldSendNotification,
  type DiagnosticThresholds,
} from './diagnostics';

const DEFAULT_THRESHOLDS: DiagnosticThresholds = {
  ramThresholdPct: 85,
  cpuThresholdPct: 88,
  diskFreeThresholdGb: 10,
  consecutiveReadingsRequired: 2,
};

test('healthy snapshot produces zero diagnostic issues', () => {
  const healthy = buildSimulatedSnapshot('healthy');
  const issues = evaluateDiagnostics([healthy, healthy], DEFAULT_THRESHOLDS);
  assert.equal(issues.length, 0);
});

test('single non-critical real spike avoids false alarm when consecutive readings = 2', () => {
  const spike = {
    ...buildSimulatedSnapshot('healthy'),
    source: 'real' as const,
    ramUsagePct: 87,
  };
  const normal = {
    ...buildSimulatedSnapshot('healthy'),
    source: 'real' as const,
    ramUsagePct: 52,
  };
  const issues = evaluateDiagnostics([spike, normal], DEFAULT_THRESHOLDS);
  assert.equal(issues.length, 0);
});

test('consecutive real high RAM readings trigger high_ram warning with evidence', () => {
  const r1 = {
    ...buildSimulatedSnapshot('healthy'),
    source: 'real' as const,
    ramUsagePct: 89,
    ramUsedGb: 14.2,
  };
  const r2 = {
    ...buildSimulatedSnapshot('healthy'),
    source: 'real' as const,
    ramUsagePct: 88,
    ramUsedGb: 14.1,
  };
  const issues = evaluateDiagnostics([r1, r2], DEFAULT_THRESHOLDS);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].category, 'high_ram');
  assert.equal(issues[0].severity, 'warning');
  assert.equal(issues[0].source, 'real');
});

test('simulated low_disk and network_offline scenarios are detected and tagged simulated', () => {
  const lowDisk = buildSimulatedSnapshot('low_disk');
  const diskIssues = evaluateDiagnostics([lowDisk], DEFAULT_THRESHOLDS);
  assert.equal(diskIssues.length, 1);
  assert.equal(diskIssues[0].category, 'low_disk');
  assert.equal(diskIssues[0].severity, 'critical');
  assert.equal(diskIssues[0].source, 'simulated');

  const offline = buildSimulatedSnapshot('network_offline');
  const netIssues = evaluateDiagnostics([offline], DEFAULT_THRESHOLDS);
  assert.equal(netIssues.length, 1);
  assert.equal(netIssues[0].category, 'network_offline');
  assert.equal(netIssues[0].severity, 'critical');
});

test('notification cooldown suppresses duplicate notifications within cooldown window', () => {
  const now = Date.parse('2026-11-29T12:00:00.000Z');
  const recent = [
    {
      category: 'high_ram' as const,
      createdAt: '2026-11-29T11:50:00.000Z',
      dismissedAt: null,
    },
  ];
  assert.equal(shouldSendNotification('high_ram', recent, 15, true, now), false);
  assert.equal(shouldSendNotification('high_ram', recent, 5, true, now), true);
  assert.equal(shouldSendNotification('low_disk', recent, 15, true, now), true);
  assert.equal(shouldSendNotification('low_disk', recent, 15, false, now), false);
});
