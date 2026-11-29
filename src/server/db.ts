import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  AppSettingsPatchSchema,
  AppSettingsSchema,
  type AiProviderRecord,
  type AppSettings,
  type AppSettingsPatch,
  type AvatarAsset,
  type ChatMessage,
  type DiagnosticIssue,
  type NotificationItem,
  type RepairHistoryRecord,
  type SystemSnapshot,
} from '../shared/schemas';

export const BUILTIN_AVATARS: Omit<AvatarAsset, 'createdAt'>[] = [
  {
    id: 'core',
    name: 'NEXA Core',
    kind: 'builtin',
    imageUrl: '/assets/images/nexa_avatar_core_1795942357557.jpg',
    accentColor: '#38bdf8',
  },
  {
    id: 'aegis',
    name: 'Aegis Owl',
    kind: 'builtin',
    imageUrl: '/assets/images/nexa_avatar_owl_1795942357015.jpg',
    accentColor: '#f59e0b',
  },
  {
    id: 'kitsune',
    name: 'Kitsune Fox',
    kind: 'builtin',
    imageUrl: '/assets/images/nexa_avatar_fox_1795942358727.jpg',
    accentColor: '#f97316',
  },
  {
    id: 'lumen',
    name: 'Lumen Prism',
    kind: 'builtin',
    imageUrl: '/assets/images/nexa_avatar_spark_1795942359442.jpg',
    accentColor: '#60a5fa',
  },
];

interface Migration {
  version: number;
  name: string;
  sql: string;
}

const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'initial_nexa_schema',
    sql: `
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS app_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        data_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS avatars (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        kind TEXT NOT NULL,
        image_url TEXT NOT NULL,
        accent_color TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS ai_providers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        enabled INTEGER NOT NULL,
        endpoint TEXT,
        default_model TEXT NOT NULL,
        status TEXT NOT NULL,
        last_checked_at TEXT,
        details TEXT
      );

      CREATE TABLE IF NOT EXISTS conversations (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        language TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        image_data_url TEXT,
        provider_used TEXT,
        model_used TEXT,
        thinking_level TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS system_snapshots (
        id TEXT PRIMARY KEY,
        source TEXT NOT NULL,
        scenario_name TEXT,
        captured_at TEXT NOT NULL,
        data_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS diagnostic_issues (
        id TEXT PRIMARY KEY,
        category TEXT NOT NULL,
        severity TEXT NOT NULL,
        source TEXT NOT NULL,
        title TEXT NOT NULL,
        title_ar TEXT NOT NULL,
        what_happened TEXT NOT NULL,
        what_happened_ar TEXT NOT NULL,
        evidence TEXT NOT NULL,
        evidence_ar TEXT NOT NULL,
        possible_cause TEXT NOT NULL,
        possible_cause_ar TEXT NOT NULL,
        recommended_solution TEXT NOT NULL,
        recommended_solution_ar TEXT NOT NULL,
        suggested_repair_id TEXT,
        detected_at TEXT NOT NULL,
        resolved_at TEXT,
        status TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS repair_history (
        id TEXT PRIMARY KEY,
        repair_id TEXT NOT NULL,
        issue_id TEXT,
        approved_by_user INTEGER NOT NULL,
        status TEXT NOT NULL,
        summary TEXT NOT NULL,
        verified_outcome TEXT NOT NULL,
        executed_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS notifications (
        id TEXT PRIMARY KEY,
        issue_id TEXT NOT NULL,
        category TEXT NOT NULL,
        severity TEXT NOT NULL,
        title TEXT NOT NULL,
        title_ar TEXT NOT NULL,
        body TEXT NOT NULL,
        body_ar TEXT NOT NULL,
        created_at TEXT NOT NULL,
        dismissed_at TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversation_id, created_at);
      CREATE INDEX IF NOT EXISTS idx_snapshots_time ON system_snapshots(captured_at DESC);
      CREATE INDEX IF NOT EXISTS idx_issues_status ON diagnostic_issues(status, detected_at DESC);
      CREATE INDEX IF NOT EXISTS idx_notifications_time ON notifications(created_at DESC);
    `,
  },
];

export class NexaDatabase {
  private db: DatabaseSync;
  public readonly dbPath: string;

  constructor(dbPath: string = path.join(process.env.NEXA_DATA_DIR ?? path.resolve(process.cwd(), 'data'), 'nexa.sqlite')) {
    this.dbPath = dbPath;
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.runMigrations();
    this.seedDefaults();
  }

  private runMigrations(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );
    `);

    const appliedRows = this.db
      .prepare('SELECT version FROM schema_migrations')
      .all() as { version: number }[];
    const applied = new Set(appliedRows.map((r) => r.version));

    for (const migration of MIGRATIONS) {
      if (!applied.has(migration.version)) {
        this.db.exec('BEGIN;');
        try {
          this.db.exec(migration.sql);
          this.db
            .prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)')
            .run(migration.version, migration.name, new Date().toISOString());
          this.db.exec('COMMIT;');
        } catch (err) {
          this.db.exec('ROLLBACK;');
          throw err;
        }
      }
    }
  }

  public getMigrationVersions(): number[] {
    const rows = this.db
      .prepare('SELECT version FROM schema_migrations ORDER BY version ASC')
      .all() as { version: number }[];
    return rows.map((r) => r.version);
  }

  private seedDefaults(): void {
    const now = new Date().toISOString();

    const settingsRow = this.db
      .prepare('SELECT id FROM app_settings WHERE id = 1')
      .get() as { id: number } | undefined;
    if (!settingsRow) {
      const defaults = AppSettingsSchema.parse({});
      this.db
        .prepare('INSERT INTO app_settings (id, data_json, updated_at) VALUES (1, ?, ?)')
        .run(JSON.stringify(defaults), now);
    }

    const upsertAvatar = this.db.prepare(
      `INSERT INTO avatars (id, name, kind, image_url, accent_color, created_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET name=excluded.name, image_url=excluded.image_url, accent_color=excluded.accent_color`,
    );
    for (const avatar of BUILTIN_AVATARS) {
      upsertAvatar.run(avatar.id, avatar.name, avatar.kind, avatar.imageUrl, avatar.accentColor, now);
    }

    const insertProvider = this.db.prepare(
      `INSERT OR IGNORE INTO ai_providers (id, name, category, enabled, endpoint, default_model, status, last_checked_at, details)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    insertProvider.run(
      'gemini-cloud',
      'Gemini Cloud (Managed)',
      'online_free_tier',
      1,
      null,
      'gemini-4-hydrogen',
      'unconfigured',
      null,
      'Managed server-side Gemini integration',
    );
    insertProvider.run(
      'codecraft-api',
      'CodeCraft API',
      'cloud_managed',
      1,
      'https://codecraftapi.com/v1',
      'claude-opus-4.8',
      'unconfigured',
      null,
      'OpenAI-compatible hosted AI provider',
    );
    insertProvider.run(
      'local-ollama',
      'Ollama Local AI',
      'local',
      1,
      'http://127.0.0.1:11434',
      'llama3.2:3b',
      'unconfigured',
      null,
      'Optional offline local model runtime',
    );

    this.db
      .prepare(
        'INSERT OR IGNORE INTO conversations (id, title, language, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      )
      .run('default', 'NEXA Companion', 'en', now, now);
  }

  public getSettings(): AppSettings {
    const row = this.db
      .prepare('SELECT data_json FROM app_settings WHERE id = 1')
      .get() as { data_json: string } | undefined;
    if (!row) {
      return AppSettingsSchema.parse({});
    }
    return AppSettingsSchema.parse(JSON.parse(row.data_json));
  }

  public updateSettings(patch: AppSettingsPatch): AppSettings {
    const validatedPatch = AppSettingsPatchSchema.parse(patch);
    const current = this.getSettings();
    const merged = AppSettingsSchema.parse({ ...current, ...validatedPatch, id: 1 });
    this.db
      .prepare('UPDATE app_settings SET data_json = ?, updated_at = ? WHERE id = 1')
      .run(JSON.stringify(merged), new Date().toISOString());
    return merged;
  }

  public listAvatars(): AvatarAsset[] {
    const rows = this.db
      .prepare('SELECT id, name, kind, image_url, accent_color, created_at FROM avatars ORDER BY kind ASC, created_at ASC')
      .all() as Array<{
      id: string;
      name: string;
      kind: 'builtin' | 'custom' | 'lottie';
      image_url: string;
      accent_color: string;
      created_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      kind: r.kind,
      imageUrl: r.image_url,
      accentColor: r.accent_color,
      createdAt: r.created_at,
    }));
  }

  public saveCustomAvatar(name: string, dataUrl: string): AvatarAsset {
    const id = `custom_${Date.now()}`;
    const createdAt = new Date().toISOString();
    this.db
      .prepare(
        'INSERT INTO avatars (id, name, kind, image_url, accent_color, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(id, name, 'custom', dataUrl, '#38bdf8', createdAt);
    return {
      id,
      name,
      kind: 'custom',
      imageUrl: dataUrl,
      accentColor: '#38bdf8',
      createdAt,
    };
  }

  public listProviders(): AiProviderRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM ai_providers ORDER BY id ASC')
      .all() as Array<{
      id: string;
      name: string;
      category: 'local' | 'online_free_tier' | 'cloud_managed';
      enabled: number;
      endpoint: string | null;
      default_model: string;
      status: 'available' | 'unavailable' | 'degraded' | 'unconfigured';
      last_checked_at: string | null;
      details: string | null;
    }>;
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      category: r.category,
      enabled: Boolean(r.enabled),
      endpoint: r.endpoint,
      defaultModel: r.default_model,
      status: r.status,
      lastCheckedAt: r.last_checked_at,
      details: r.details,
    }));
  }

  public updateProviderStatus(
    id: string,
    status: AiProviderRecord['status'],
    details: string | null,
    endpoint?: string | null,
  ): void {
    const now = new Date().toISOString();
    if (endpoint !== undefined) {
      this.db
        .prepare('UPDATE ai_providers SET status = ?, details = ?, endpoint = ?, last_checked_at = ? WHERE id = ?')
        .run(status, details, endpoint, now, id);
    } else {
      this.db
        .prepare('UPDATE ai_providers SET status = ?, details = ?, last_checked_at = ? WHERE id = ?')
        .run(status, details, now, id);
    }
  }

  public listMessages(conversationId: string = 'default', limit: number = 100): ChatMessage[] {
    const rows = this.db
      .prepare(
        `SELECT id, conversation_id, role, content, image_data_url, provider_used, model_used, thinking_level, created_at
         FROM messages
         WHERE conversation_id = ?
         ORDER BY created_at ASC
         LIMIT ?`,
      )
      .all(conversationId, limit) as Array<{
      id: string;
      conversation_id: string;
      role: 'user' | 'assistant' | 'system';
      content: string;
      image_data_url: string | null;
      provider_used: string | null;
      model_used: string | null;
      thinking_level: string | null;
      created_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      conversationId: r.conversation_id,
      role: r.role,
      content: r.content,
      imageDataUrl: r.image_data_url,
      providerUsed: r.provider_used,
      modelUsed: r.model_used,
      thinkingLevel: r.thinking_level,
      createdAt: r.created_at,
    }));
  }

  public addMessage(msg: Omit<ChatMessage, 'createdAt'> & { createdAt?: string }): ChatMessage {
    const createdAt = msg.createdAt ?? new Date().toISOString();
    this.db
      .prepare('INSERT OR IGNORE INTO conversations (id, title, language, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
      .run(msg.conversationId, 'NEXA Companion', 'en', createdAt, createdAt);

    this.db
      .prepare(
        `INSERT INTO messages (id, conversation_id, role, content, image_data_url, provider_used, model_used, thinking_level, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        msg.id,
        msg.conversationId,
        msg.role,
        msg.content,
        msg.imageDataUrl ?? null,
        msg.providerUsed ?? null,
        msg.modelUsed ?? null,
        msg.thinkingLevel ?? null,
        createdAt,
      );

    this.db
      .prepare('UPDATE conversations SET updated_at = ? WHERE id = ?')
      .run(createdAt, msg.conversationId);

    return {
      ...msg,
      createdAt,
    };
  }

  public clearMessages(conversationId?: string): void {
    if (conversationId) {
      this.db.prepare('DELETE FROM messages WHERE conversation_id = ?').run(conversationId);
    } else {
      this.db.prepare('DELETE FROM messages').run();
    }
  }

  public saveSnapshot(snapshot: SystemSnapshot): void {
    this.db
      .prepare(
        'INSERT INTO system_snapshots (id, source, scenario_name, captured_at, data_json) VALUES (?, ?, ?, ?, ?)',
      )
      .run(
        snapshot.id,
        snapshot.source,
        snapshot.scenarioName ?? null,
        snapshot.capturedAt,
        JSON.stringify(snapshot),
      );

    // Keep latest 120 snapshots to keep DB compact
    this.db.exec(`
      DELETE FROM system_snapshots
      WHERE id NOT IN (
        SELECT id FROM system_snapshots ORDER BY captured_at DESC LIMIT 120
      );
    `);
  }

  public listSnapshots(limit: number = 10, source?: 'real' | 'simulated'): SystemSnapshot[] {
    const rows = source
      ? (this.db
          .prepare('SELECT data_json FROM system_snapshots WHERE source = ? ORDER BY captured_at DESC LIMIT ?')
          .all(source, limit) as Array<{ data_json: string }>)
      : (this.db
          .prepare('SELECT data_json FROM system_snapshots ORDER BY captured_at DESC LIMIT ?')
          .all(limit) as Array<{ data_json: string }>);
    return rows.map((r) => JSON.parse(r.data_json) as SystemSnapshot);
  }

  public listIssues(status?: 'open' | 'resolved' | 'dismissed'): DiagnosticIssue[] {
    const rows = status
      ? (this.db
          .prepare('SELECT * FROM diagnostic_issues WHERE status = ? ORDER BY detected_at DESC LIMIT 50')
          .all(status) as Array<Record<string, unknown>>)
      : (this.db
          .prepare('SELECT * FROM diagnostic_issues ORDER BY detected_at DESC LIMIT 50')
          .all() as Array<Record<string, unknown>>);

    return rows.map((r) => ({
      id: String(r.id),
      category: r.category as DiagnosticIssue['category'],
      severity: r.severity as DiagnosticIssue['severity'],
      source: r.source as DiagnosticIssue['source'],
      title: String(r.title),
      titleAr: String(r.title_ar),
      whatHappened: String(r.what_happened),
      whatHappenedAr: String(r.what_happened_ar),
      evidence: String(r.evidence),
      evidenceAr: String(r.evidence_ar),
      possibleCause: String(r.possible_cause),
      possibleCauseAr: String(r.possible_cause_ar),
      recommendedSolution: String(r.recommended_solution),
      recommendedSolutionAr: String(r.recommended_solution_ar),
      suggestedRepairId: r.suggested_repair_id ? String(r.suggested_repair_id) : null,
      detectedAt: String(r.detected_at),
      resolvedAt: r.resolved_at ? String(r.resolved_at) : null,
      status: r.status as DiagnosticIssue['status'],
    }));
  }

  public upsertOpenIssue(
    issue: Omit<DiagnosticIssue, 'id' | 'resolvedAt' | 'status'>,
  ): { issue: DiagnosticIssue; isNew: boolean } {
    const existing = this.db
      .prepare('SELECT id, detected_at FROM diagnostic_issues WHERE category = ? AND status = ? LIMIT 1')
      .get(issue.category, 'open') as { id: string; detected_at: string } | undefined;

    if (existing) {
      this.db
        .prepare(
          `UPDATE diagnostic_issues
           SET severity = ?, source = ?, title = ?, title_ar = ?, what_happened = ?, what_happened_ar = ?,
               evidence = ?, evidence_ar = ?, possible_cause = ?, possible_cause_ar = ?,
               recommended_solution = ?, recommended_solution_ar = ?, suggested_repair_id = ?
           WHERE id = ?`,
        )
        .run(
          issue.severity,
          issue.source,
          issue.title,
          issue.titleAr,
          issue.whatHappened,
          issue.whatHappenedAr,
          issue.evidence,
          issue.evidenceAr,
          issue.possibleCause,
          issue.possibleCauseAr,
          issue.recommendedSolution,
          issue.recommendedSolutionAr,
          issue.suggestedRepairId,
          existing.id,
        );

      return {
        issue: {
          ...issue,
          id: existing.id,
          detectedAt: existing.detected_at,
          resolvedAt: null,
          status: 'open',
        },
        isNew: false,
      };
    }

    const id = `iss_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    this.db
      .prepare(
        `INSERT INTO diagnostic_issues (
          id, category, severity, source, title, title_ar, what_happened, what_happened_ar,
          evidence, evidence_ar, possible_cause, possible_cause_ar, recommended_solution,
          recommended_solution_ar, suggested_repair_id, detected_at, resolved_at, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'open')`,
      )
      .run(
        id,
        issue.category,
        issue.severity,
        issue.source,
        issue.title,
        issue.titleAr,
        issue.whatHappened,
        issue.whatHappenedAr,
        issue.evidence,
        issue.evidenceAr,
        issue.possibleCause,
        issue.possibleCauseAr,
        issue.recommendedSolution,
        issue.recommendedSolutionAr,
        issue.suggestedRepairId,
        issue.detectedAt,
      );

    return {
      issue: {
        ...issue,
        id,
        resolvedAt: null,
        status: 'open',
      },
      isNew: true,
    };
  }

  public resolveMissingIssues(activeCategories: Set<string>, source?: 'real' | 'simulated'): void {
    const openIssues = this.listIssues('open');
    const now = new Date().toISOString();
    const stmt = this.db.prepare('UPDATE diagnostic_issues SET status = ?, resolved_at = ? WHERE id = ?');
    for (const iss of openIssues) {
      if (source && iss.source !== source) {
        continue;
      }
      if (!activeCategories.has(iss.category)) {
        stmt.run('resolved', now, iss.id);
        this.dismissNotificationsForIssue(iss.id);
      }
    }
  }

  public resolveIssueById(issueId: string): void {
    this.db
      .prepare('UPDATE diagnostic_issues SET status = ?, resolved_at = ? WHERE id = ?')
      .run('resolved', new Date().toISOString(), issueId);
    this.dismissNotificationsForIssue(issueId);
  }

  public listNotifications(onlyActive: boolean = false): NotificationItem[] {
    const rows = onlyActive
      ? (this.db
          .prepare('SELECT * FROM notifications WHERE dismissed_at IS NULL ORDER BY created_at DESC LIMIT 20')
          .all() as Array<Record<string, unknown>>)
      : (this.db
          .prepare('SELECT * FROM notifications ORDER BY created_at DESC LIMIT 50')
          .all() as Array<Record<string, unknown>>);

    return rows.map((r) => ({
      id: String(r.id),
      issueId: String(r.issue_id),
      category: r.category as NotificationItem['category'],
      severity: r.severity as NotificationItem['severity'],
      title: String(r.title),
      titleAr: String(r.title_ar),
      body: String(r.body),
      bodyAr: String(r.body_ar),
      createdAt: String(r.created_at),
      dismissedAt: r.dismissed_at ? String(r.dismissed_at) : null,
    }));
  }

  public addNotification(
    item: Omit<NotificationItem, 'id' | 'createdAt' | 'dismissedAt'>,
  ): NotificationItem {
    const id = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const createdAt = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO notifications (id, issue_id, category, severity, title, title_ar, body, body_ar, created_at, dismissed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
      )
      .run(
        id,
        item.issueId,
        item.category,
        item.severity,
        item.title,
        item.titleAr,
        item.body,
        item.bodyAr,
        createdAt,
      );

    return {
      ...item,
      id,
      createdAt,
      dismissedAt: null,
    };
  }

  public dismissNotification(id: string): void {
    this.db
      .prepare('UPDATE notifications SET dismissed_at = ? WHERE id = ?')
      .run(new Date().toISOString(), id);
  }

  public dismissNotificationsForIssue(issueId: string): void {
    this.db
      .prepare('UPDATE notifications SET dismissed_at = ? WHERE issue_id = ? AND dismissed_at IS NULL')
      .run(new Date().toISOString(), issueId);
  }

  public addRepairHistory(record: Omit<RepairHistoryRecord, 'id' | 'executedAt'>): RepairHistoryRecord {
    const id = `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const executedAt = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO repair_history (id, repair_id, issue_id, approved_by_user, status, summary, verified_outcome, executed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        record.repairId,
        record.issueId ?? null,
        record.approvedByUser ? 1 : 0,
        record.status,
        record.summary,
        record.verifiedOutcome,
        executedAt,
      );

    return {
      ...record,
      id,
      executedAt,
    };
  }

  public listRepairHistory(limit: number = 30): RepairHistoryRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM repair_history ORDER BY executed_at DESC LIMIT ?')
      .all(limit) as Array<{
      id: string;
      repair_id: string;
      issue_id: string | null;
      approved_by_user: number;
      status: 'completed' | 'cancelled' | 'failed';
      summary: string;
      verified_outcome: string;
      executed_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      repairId: r.repair_id,
      issueId: r.issue_id,
      approvedByUser: Boolean(r.approved_by_user),
      status: r.status,
      summary: r.summary,
      verifiedOutcome: r.verified_outcome,
      executedAt: r.executed_at,
    }));
  }

  public exportBackup(): Record<string, unknown> {
    return {
      exportedAt: new Date().toISOString(),
      schemaVersions: this.getMigrationVersions(),
      settings: this.getSettings(),
      avatars: this.listAvatars(),
      messages: this.listMessages('default', 500),
      issues: this.listIssues(),
      repairHistory: this.listRepairHistory(100),
    };
  }

  public verifyIntegrity(): { ok: boolean; result: string } {
    const row = this.db.prepare('PRAGMA quick_check').get() as { quick_check?: string } | undefined;
    const result = String(row?.quick_check ?? 'no result');
    return { ok: result === 'ok', result };
  }

  public close(): void {
    this.db.close();
  }
}
