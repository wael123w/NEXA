import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DiagnosticIssueSchema,
  SystemSnapshotSchema,
  type DiagnosticIssue,
  type NotificationItem,
  type RepairHistoryRecord,
  type SystemSnapshot,
} from '../shared/schemas';
import { useNexaStore } from '../store/useNexaStore';
import { NexaDatabase } from './db';
import { buildDashboardData, readDashboardData } from './dashboardData';

// Synthetic fixture records only: none are used by the application or persisted to its DB.
function snapshot(id: string, source: SystemSnapshot['source'], minute: number): SystemSnapshot {
  return SystemSnapshotSchema.parse({
    id,
    source,
    capturedAt: new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString(),
    platform: 'test',
    hostname: 'test-fixture',
    uptimeSeconds: 100,
    cpuUsagePct: source === 'simulated' ? 99 : 12,
    cpuCores: 4,
    ramTotalGb: 8,
    ramUsedGb: 2,
    ramUsagePct: 25,
    diskTotalGb: 100,
    diskFreeGb: 60,
    diskUsedPct: 40,
    networkConnected: true,
    activeInterfaces: [],
    batteryPresent: false,
    batteryPercent: null,
    batteryCharging: null,
  });
}

function issue(id: string, source: DiagnosticIssue['source'], status: DiagnosticIssue['status'] = 'open', minute = 0): DiagnosticIssue {
  return DiagnosticIssueSchema.parse({
    id,
    source,
    status,
    category: 'high_cpu',
    severity: 'warning',
    title: 'Test CPU issue',
    titleAr: 'Test CPU issue (Arabic fixture)',
    whatHappened: 'Test evidence',
    whatHappenedAr: 'Test evidence',
    evidence: 'Test evidence',
    evidenceAr: 'Test evidence',
    possibleCause: 'Test cause',
    possibleCauseAr: 'Test cause',
    recommendedSolution: 'Test recommendation',
    recommendedSolutionAr: 'Test recommendation',
    suggestedRepairId: 'inspect_cpu_processes',
    detectedAt: new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString(),
    resolvedAt: status === 'resolved' ? new Date(Date.UTC(2026, 0, 1, 1)).toISOString() : null,
  });
}

function notification(id: string, issueId: string, minute = 0, dismissed = false): NotificationItem {
  return {
    id,
    issueId,
    category: 'high_cpu',
    severity: 'warning',
    title: 'Test notification',
    titleAr: 'Test notification',
    body: 'Test body',
    bodyAr: 'Test body',
    createdAt: new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString(),
    dismissedAt: dismissed ? new Date(Date.UTC(2026, 0, 1, 1)).toISOString() : null,
  };
}

test('dashboard keeps only the newest 30 real snapshots, chronologically ascending without changing inputs', () => {
  const snapshots = [snapshot('simulated-latest', 'simulated', 59)];
  for (let minute = 34; minute >= 0; minute -= 1) snapshots.push(snapshot(`real-${minute}`, 'real', minute));
  const originalIds = snapshots.map((item) => item.id);
  const dashboard = buildDashboardData({ snapshots });

  assert.equal(dashboard.realSnapshots.length, 30);
  assert.deepEqual(dashboard.realSnapshots.map((item) => item.id),
    Array.from({ length: 30 }, (_, index) => `real-${index + 5}`));
  assert.equal(dashboard.latestRealSnapshot?.id, 'real-34');
  assert.equal(dashboard.latestRealSnapshot?.cpuUsagePct, 12);
  assert.equal(dashboard.latestRealSnapshot?.criticalErrorsCount, null);
  assert.equal(dashboard.latestRealSnapshot?.startupAppsCount, null);
  assert.deepEqual(snapshots.map((item) => item.id), originalIds);
});

test('dashboard groups notifications by exact real issue ID, retains dismissed history and sorts newest first', () => {
  const dashboard = buildDashboardData({
    issues: [issue('resolved-real', 'real', 'resolved', 5), issue('sim', 'simulated', 'open', 20), issue('open-real', 'real', 'open', 10)],
    notifications: [
      notification('old-real', 'open-real', 1),
      notification('sim-same-category', 'sim', 30),
      notification('dismissed-real', 'resolved-real', 15, true),
      notification('orphan-same-category', 'missing', 40),
      notification('new-real', 'open-real', 20),
    ],
  });

  assert.deepEqual(dashboard.recentIssues.map((item) => item.id), ['open-real', 'resolved-real']);
  assert.deepEqual(dashboard.openIssues.map((item) => item.id), ['sim', 'open-real']);
  assert.deepEqual(dashboard.notificationHistory.map((item) => item.id), ['new-real', 'dismissed-real', 'old-real']);
  assert.deepEqual(dashboard.realActiveNotifications.map((item) => item.id), ['new-real', 'old-real']);
  assert.ok(dashboard.activeNotifications.some((item) => item.id === 'sim-same-category'));
  assert.ok(dashboard.notificationHistory.find((item) => item.id === 'dismissed-real')?.dismissedAt);
});

test('separately queried older open real issues allow real active notifications beyond the recent-issue window', () => {
  const dashboard = buildDashboardData({
    issues: [issue('recent-real', 'real', 'resolved', 20)],
    openIssues: [issue('old-open-real', 'real'), issue('sim', 'simulated')],
    notifications: [notification('old-history', 'old-open-real')],
    activeNotifications: [notification('old-active', 'old-open-real'), notification('sim-active', 'sim'), notification('dismissed', 'old-open-real', 0, true)],
  });
  assert.deepEqual(dashboard.recentIssues.map((item) => item.id), ['recent-real']);
  assert.deepEqual(dashboard.openIssues.map((item) => item.id), ['old-open-real', 'sim']);
  assert.deepEqual(dashboard.realActiveNotifications.map((item) => item.id), ['old-active']);
  assert.deepEqual(dashboard.activeNotifications.map((item) => item.id), ['old-active', 'sim-active']);
  assert.deepEqual(dashboard.notificationHistory.map((item) => item.id), ['old-history']);
});

test('missing histories and simulated-only records remain empty rather than generating measurements', () => {
  const empty = buildDashboardData();
  assert.deepEqual(empty, {
    realSnapshots: [], latestRealSnapshot: null, recentIssues: [], openIssues: [],
    notificationHistory: [], activeNotifications: [], realActiveNotifications: [], providers: [], repairHistory: [],
  });
  const simulatedOnly = buildDashboardData({
    snapshots: [snapshot('sim', 'simulated', 0)],
    issues: [issue('sim', 'simulated')],
    notifications: [notification('sim', 'sim')],
  });
  assert.deepEqual(simulatedOnly.realSnapshots, []);
  assert.equal(simulatedOnly.latestRealSnapshot, null);
  assert.deepEqual(simulatedOnly.recentIssues, []);
  assert.deepEqual(simulatedOnly.notificationHistory, []);
  assert.deepEqual(simulatedOnly.realActiveNotifications, []);
  assert.deepEqual(simulatedOnly.repairHistory, []);
  assert.equal(simulatedOnly.openIssues[0]?.id, 'sim');
  assert.equal(simulatedOnly.activeNotifications[0]?.id, 'sim');
});

test('dashboard reads persisted DB snapshots and dismissed notifications without adding data or checking providers', () => {
  const db = new NexaDatabase(':memory:');
  try {
    const cached = snapshot('cached-real', 'real', 0);
    db.saveSnapshot(cached);
    db.saveSnapshot(snapshot('cached-sim', 'simulated', 1));
    const { id: _id, resolvedAt: _resolvedAt, status: _status, ...detected } = issue('fixture', 'real');
    const realIssue = db.upsertOpenIssue(detected).issue;
    const { id: _notificationId, createdAt: _createdAt, dismissedAt: _dismissedAt, ...payload } = notification('fixture', realIssue.id);
    const storedNotification = db.addNotification(payload);
    db.dismissNotification(storedNotification.id);
    const repairs: RepairHistoryRecord[] = [db.addRepairHistory({
      repairId: 'inspect_cpu_processes', issueId: realIssue.id, approvedByUser: false,
      status: 'cancelled', summary: 'Fixture cancellation', verifiedOutcome: 'No action taken',
    })];
    const before = {
      snapshots: db.listSnapshots(120), issues: db.listIssues(),
      notifications: db.listNotifications(false), providers: db.listProviders(), repairs,
    };
    const dashboard = readDashboardData(db);

    assert.deepEqual(dashboard.realSnapshots, [cached]);
    assert.equal(dashboard.notificationHistory[0]?.id, storedNotification.id);
    assert.deepEqual(dashboard.activeNotifications, []);
    assert.deepEqual(dashboard.repairHistory, repairs);
    assert.deepEqual(db.listSnapshots(120), before.snapshots);
    assert.deepEqual(db.listIssues(), before.issues);
    assert.deepEqual(db.listNotifications(false), before.notifications);
    assert.deepEqual(db.listProviders(), before.providers);
    assert.deepEqual(db.listRepairHistory(), before.repairs);
  } finally {
    db.close();
  }
});

test('store refresh preserves an open simulated details snapshot and real-only dashboard history', async () => {
  const originalFetch = globalThis.fetch;
  const simulatedSnapshot = snapshot('sim-details', 'simulated', 20);
  const simulatedIssue = issue('sim-selected', 'simulated');
  const simulatedNotification = notification('sim-notification', simulatedIssue.id);
  const realSnapshot = snapshot('real-dashboard', 'real', 30);
  const realIssue = issue('real', 'real');
  const realNotification = notification('real-notification', realIssue.id);
  const dashboard = buildDashboardData({
    snapshots: [realSnapshot], issues: [realIssue, simulatedIssue],
    notifications: [realNotification, simulatedNotification],
  });
  useNexaStore.setState({
    ...useNexaStore.getInitialState(), latestSnapshot: simulatedSnapshot,
    openIssues: [simulatedIssue], activeNotifications: [simulatedNotification],
    selectedIssueId: simulatedIssue.id, problemDetailsOpen: true,
  }, true);
  globalThis.fetch = async (input) => {
    assert.equal(input, '/api/system/dashboard');
    return new Response(JSON.stringify(dashboard), { status: 200 });
  };
  try {
    await useNexaStore.getState().refreshDashboard();
    const state = useNexaStore.getState();
    assert.deepEqual(state.latestSnapshot, simulatedSnapshot);
    assert.deepEqual(state.latestRealSnapshot, realSnapshot);
    assert.deepEqual(state.realSnapshots, [realSnapshot]);
    assert.deepEqual(state.recentIssues, [realIssue]);
    assert.deepEqual(state.notificationHistory, [realNotification]);
    assert.equal(state.selectedIssueId, simulatedIssue.id);
    assert.equal(state.problemDetailsOpen, true);
    assert.ok(state.openIssues.some((item) => item.id === simulatedIssue.id));
    assert.deepEqual(state.activeNotifications.map((item) => item.id), [realNotification.id, simulatedNotification.id]);
    assert.equal(state.dashboardRefreshing, false);
    assert.equal(state.dashboardError, null);

    // The next GET is authoritative, so resolved simulations and dismissed toasts disappear.
    globalThis.fetch = async () => new Response(JSON.stringify(buildDashboardData({
      snapshots: [realSnapshot], issues: [realIssue], notifications: [realNotification],
    })), { status: 200 });
    await state.refreshDashboard();
    assert.deepEqual(useNexaStore.getState().openIssues, [realIssue]);
    assert.deepEqual(useNexaStore.getState().activeNotifications, [realNotification]);
    assert.deepEqual(useNexaStore.getState().latestSnapshot, simulatedSnapshot);
  } finally {
    globalThis.fetch = originalFetch;
    useNexaStore.setState(useNexaStore.getInitialState(), true);
  }
});

test('store refresh coalesces callers, catches its own errors and keeps prior cached data on invalid responses', async () => {
  const originalFetch = globalThis.fetch;
  const cached = snapshot('prior-cache', 'real', 0);
  useNexaStore.setState({ ...useNexaStore.getInitialState(), realSnapshots: [cached], latestRealSnapshot: cached }, true);
  let release!: (response: Response) => void;
  let requests = 0;
  globalThis.fetch = async () => {
    requests += 1;
    return await new Promise<Response>((resolve) => { release = resolve; });
  };
  try {
    const first = useNexaStore.getState().refreshDashboard();
    const second = useNexaStore.getState().refreshDashboard();
    assert.equal(first, second);
    assert.equal(requests, 1);
    assert.equal(useNexaStore.getState().dashboardRefreshing, true);
    release(new Response(JSON.stringify({ realSnapshots: [{ id: 'invalid' }] }), { status: 200 }));
    await assert.doesNotReject(first);
    assert.deepEqual(useNexaStore.getState().realSnapshots, [cached]);
    assert.deepEqual(useNexaStore.getState().latestRealSnapshot, cached);
    assert.ok(useNexaStore.getState().dashboardError);
    assert.equal(useNexaStore.getState().dashboardRefreshing, false);

    globalThis.fetch = async () => { throw new Error('Fixture network failure'); };
    await assert.doesNotReject(useNexaStore.getState().refreshDashboard());
    assert.equal(useNexaStore.getState().dashboardError, 'Fixture network failure');

    globalThis.fetch = async () => new Response('{}', { status: 200 });
    await useNexaStore.getState().refreshDashboard();
    assert.deepEqual(useNexaStore.getState().realSnapshots, []);
    assert.deepEqual(useNexaStore.getState().notificationHistory, []);
    assert.equal(useNexaStore.getState().latestRealSnapshot, null);
    assert.equal(useNexaStore.getState().dashboardError, null);
  } finally {
    globalThis.fetch = originalFetch;
    useNexaStore.setState(useNexaStore.getInitialState(), true);
  }
});

test('successful simulated system check refreshes real dashboard caches without replacing the simulated check snapshot', async () => {
  const originalFetch = globalThis.fetch;
  const simulatedSnapshot = snapshot('checked-sim', 'simulated', 40);
  const simulatedIssue = issue('checked-sim-issue', 'simulated');
  const realSnapshot = snapshot('cached-real', 'real', 30);
  const calls: string[] = [];
  useNexaStore.setState(useNexaStore.getInitialState(), true);
  globalThis.fetch = async (input) => {
    calls.push(String(input));
    return new Response(JSON.stringify(input === '/api/system/check'
      ? { snapshot: simulatedSnapshot, openIssues: [simulatedIssue], activeNotifications: [] }
      : buildDashboardData({ snapshots: [realSnapshot], openIssues: [simulatedIssue] })), { status: 200 });
  };
  try {
    assert.equal(await useNexaStore.getState().runSystemCheck('high_cpu'), true);
    assert.deepEqual(calls, ['/api/system/check', '/api/system/dashboard']);
    assert.deepEqual(useNexaStore.getState().latestSnapshot, simulatedSnapshot);
    assert.deepEqual(useNexaStore.getState().latestRealSnapshot, realSnapshot);
    assert.deepEqual(useNexaStore.getState().realSnapshots, [realSnapshot]);
    assert.ok(useNexaStore.getState().openIssues.some((item) => item.id === simulatedIssue.id));
  } finally {
    globalThis.fetch = originalFetch;
    useNexaStore.setState(useNexaStore.getInitialState(), true);
  }
});

test('a dashboard GET that overlaps a successful system check retries instead of replacing newer caches with stale data', async () => {
  const originalFetch = globalThis.fetch;
  const older = snapshot('old-real', 'real', 1);
  const newer = snapshot('new-real', 'real', 2);
  let release!: (response: Response) => void;
  let dashboardRequests = 0;
  useNexaStore.setState(useNexaStore.getInitialState(), true);
  globalThis.fetch = async (input) => {
    if (input === '/api/system/check') {
      return new Response(JSON.stringify({ snapshot: newer, openIssues: [], activeNotifications: [] }), { status: 200 });
    }
    assert.equal(input, '/api/system/dashboard');
    dashboardRequests += 1;
    if (dashboardRequests === 1) return await new Promise<Response>((resolve) => { release = resolve; });
    return new Response(JSON.stringify(buildDashboardData({ snapshots: [older, newer] })), { status: 200 });
  };
  try {
    const poll = useNexaStore.getState().refreshDashboard();
    const check = useNexaStore.getState().runSystemCheck();
    // Let the successful check invalidate the pending dashboard response.
    await new Promise<void>((resolve) => setImmediate(resolve));
    release(new Response(JSON.stringify(buildDashboardData({ snapshots: [older] })), { status: 200 }));
    await poll;
    assert.equal(await check, true);
    assert.equal(dashboardRequests, 2);
    assert.deepEqual(useNexaStore.getState().latestSnapshot, newer);
    assert.deepEqual(useNexaStore.getState().latestRealSnapshot, newer);
    assert.deepEqual(useNexaStore.getState().realSnapshots, [older, newer]);
  } finally {
    globalThis.fetch = originalFetch;
    useNexaStore.setState(useNexaStore.getInitialState(), true);
  }
});

test('a successful system check remains successful when its dashboard refresh fails', async () => {
  const originalFetch = globalThis.fetch;
  const checked = snapshot('checked-real', 'real', 10);
  useNexaStore.setState(useNexaStore.getInitialState(), true);
  globalThis.fetch = async (input) => input === '/api/system/check'
    ? new Response(JSON.stringify({ snapshot: checked, openIssues: [], activeNotifications: [] }), { status: 200 })
    : new Response('{}', { status: 503 });
  try {
    assert.equal(await useNexaStore.getState().runSystemCheck(), true);
    assert.deepEqual(useNexaStore.getState().latestSnapshot, checked);
    assert.deepEqual(useNexaStore.getState().latestRealSnapshot, checked);
    assert.equal(useNexaStore.getState().operationError, null);
    assert.equal(useNexaStore.getState().dashboardError, 'Dashboard refresh failed (503)');
    assert.equal(useNexaStore.getState().dashboardRefreshing, false);
  } finally {
    globalThis.fetch = originalFetch;
    useNexaStore.setState(useNexaStore.getInitialState(), true);
  }
});


test('a real rescan of an open clean-result dialog selects a newly detected real issue, never a simulation', async () => {
  const originalFetch = globalThis.fetch;
  const realSnapshot = snapshot('rescan-real', 'real', 50);
  const realIssue = issue('rescan-real-issue', 'real');
  const simulatedIssue = issue('rescan-simulated-issue', 'simulated');
  useNexaStore.setState({ ...useNexaStore.getInitialState(), problemDetailsOpen: true, selectedIssueId: null }, true);
  globalThis.fetch = async (input) => new Response(JSON.stringify(input === '/api/system/check'
    ? { snapshot: realSnapshot, openIssues: [simulatedIssue, realIssue], activeNotifications: [] }
    : buildDashboardData({ snapshots: [realSnapshot], issues: [simulatedIssue, realIssue] })), { status: 200 });
  try {
    assert.equal(await useNexaStore.getState().runSystemCheck(), true);
    assert.equal(useNexaStore.getState().selectedIssueId, realIssue.id);
    assert.equal(useNexaStore.getState().latestSnapshot?.source, 'real');
    assert.equal(useNexaStore.getState().problemDetailsOpen, true);
  } finally {
    globalThis.fetch = originalFetch;
    useNexaStore.setState(useNexaStore.getInitialState(), true);
  }
});
