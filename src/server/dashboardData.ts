import type { NexaDatabase } from './db';
import type {
  AiProviderRecord,
  DiagnosticIssue,
  NotificationItem,
  RepairHistoryRecord,
  SystemSnapshot,
} from '../shared/schemas';

export const DASHBOARD_SNAPSHOT_LIMIT = 30;

interface DashboardRecords {
  snapshots?: readonly SystemSnapshot[];
  issues?: readonly DiagnosticIssue[];
  openIssues?: readonly DiagnosticIssue[];
  notifications?: readonly NotificationItem[];
  activeNotifications?: readonly NotificationItem[];
  providers?: readonly AiProviderRecord[];
  repairHistory?: readonly RepairHistoryRecord[];
}

export interface DashboardData {
  realSnapshots: SystemSnapshot[];
  latestRealSnapshot: SystemSnapshot | null;
  recentIssues: DiagnosticIssue[];
  openIssues: DiagnosticIssue[];
  notificationHistory: NotificationItem[];
  activeNotifications: NotificationItem[];
  realActiveNotifications: NotificationItem[];
  providers: AiProviderRecord[];
  repairHistory: RepairHistoryRecord[];
}

function compareTime(a: string, b: string): number {
  const aTime = Date.parse(a);
  const bTime = Date.parse(b);
  return Number.isFinite(aTime) && Number.isFinite(bTime)
    ? aTime - bTime
    : a.localeCompare(b);
}

/** Project existing records only; missing measurements and histories stay absent. */
export function buildDashboardData(records: DashboardRecords = {}): DashboardData {
  const realSnapshots = [...(records.snapshots ?? [])]
    .filter((snapshot) => snapshot.source === 'real')
    .sort((a, b) => compareTime(a.capturedAt, b.capturedAt) || a.id.localeCompare(b.id))
    .slice(-DASHBOARD_SNAPSHOT_LIMIT);
  const recentIssues = [...(records.issues ?? [])]
    .filter((issue) => issue.source === 'real')
    .sort((a, b) => compareTime(b.detectedAt, a.detectedAt) || a.id.localeCompare(b.id));
  const openIssues = [...(records.openIssues ?? records.issues ?? [])]
    .filter((issue) => issue.status === 'open')
    .sort((a, b) => compareTime(b.detectedAt, a.detectedAt) || a.id.localeCompare(b.id));
  // Include separately queried open issues: the DB's recent-history limit may omit them.
  // Match exact issue IDs, never categories (simulations use the same categories).
  const realIssueIds = new Set([...recentIssues, ...openIssues.filter((issue) => issue.source === 'real')]
    .map((issue) => issue.id));
  const notificationHistory = [...(records.notifications ?? [])]
    .filter((notification) => realIssueIds.has(notification.issueId))
    .sort((a, b) => compareTime(b.createdAt, a.createdAt) || a.id.localeCompare(b.id));
  const activeNotifications = [...(records.activeNotifications ?? records.notifications ?? [])]
    .filter((notification) => !notification.dismissedAt)
    .sort((a, b) => compareTime(b.createdAt, a.createdAt) || a.id.localeCompare(b.id));
  const realActiveNotifications = activeNotifications.filter((notification) => realIssueIds.has(notification.issueId));

  return {
    realSnapshots,
    latestRealSnapshot: realSnapshots.at(-1) ?? null,
    recentIssues,
    openIssues,
    notificationHistory,
    activeNotifications,
    realActiveNotifications,
    providers: [...(records.providers ?? [])],
    // Repair records are actual execution history; they have no metric-source field.
    repairHistory: [...(records.repairHistory ?? [])]
      .sort((a, b) => compareTime(b.executedAt, a.executedAt) || a.id.localeCompare(b.id)),
  };
}

type DashboardDatabase = Pick<NexaDatabase,
  'listSnapshots' | 'listIssues' | 'listNotifications' | 'listProviders' | 'listRepairHistory'
>;

/** Read the DB's cached records, without collecting hardware metrics or checking AI providers. */
export function readDashboardData(db: DashboardDatabase): DashboardData {
  return buildDashboardData({
    snapshots: db.listSnapshots(DASHBOARD_SNAPSHOT_LIMIT, 'real'),
    issues: db.listIssues(),
    openIssues: db.listIssues('open'),
    notifications: db.listNotifications(false),
    activeNotifications: db.listNotifications(true),
    providers: db.listProviders(),
    repairHistory: db.listRepairHistory(25),
  });
}
