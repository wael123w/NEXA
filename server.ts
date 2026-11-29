import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import { z } from 'zod';
import fs from 'node:fs';
import { isIP } from 'node:net';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  buildSimulatedSnapshot,
  evaluateDiagnostics,
  getThresholdsFromSettings,
  shouldSendNotification,
} from './src/shared/diagnostics';
import { SAFE_REPAIR_CATALOG } from './src/shared/repairCatalog';
import {
  AppSettingsPatchSchema,
  ChatSendRequestSchema,
  CustomAvatarUploadSchema,
  RepairExecuteRequestSchema,
  SimulatedScenarioSchema,
  type SystemSnapshot,
} from './src/shared/schemas';
import {
  checkGeminiAvailability,
  checkCodeCraftAvailability,
  checkLocalOllamaAvailability,
  generateAssistantReply,
  testAiConnection,
} from './src/server/aiManager';
import { NexaDatabase } from './src/server/db';
import { executeApprovedRepair } from './src/server/repairEngine';
import { collectRealSystemSnapshot } from './src/server/systemMonitor';
import { readDashboardData } from './src/server/dashboardData';

const PORT = Number(process.env.NEXA_PORT ?? process.env.PORT ?? 3000);
const HOST = process.env.NEXA_HOST ?? '127.0.0.1';
const DATA_DIR = process.env.NEXA_DATA_DIR ?? path.resolve(process.cwd(), 'data');
const DIST_DIR = process.env.NEXA_DIST_DIR ?? path.resolve(process.cwd(), 'dist');
const isProduction = process.env.NODE_ENV === 'production';

function isLoopbackHost(host: string): boolean {
  const normalized = host.toLowerCase().replace(/^\[|\]$/g, '');
  return normalized === 'localhost' || normalized === '::1' ||
    (isIP(normalized) === 4 && normalized.split('.')[0] === '127');
}

function requestHost(hostHeader: string | undefined): string | null {
  if (!hostHeader) return null;
  try { return new URL(`http://${hostHeader}`).hostname.replace(/^\[|\]$/g, ''); }
  catch { return null; }
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: () => void) => {
    const key = `${req.ip}:${req.path}`;
    const now = Date.now();
    let bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      rateBuckets.set(key, bucket);
    }
    if (rateBuckets.size > 1000) {
      for (const [bucketKey, value] of rateBuckets) if (value.resetAt <= now) rateBuckets.delete(bucketKey);
    }
    bucket.count += 1;
    if (bucket.count > maxRequests) {
      res.setHeader('Retry-After', String(Math.ceil((bucket.resetAt - now) / 1000)));
      res.status(429).json({ error: 'Too many requests. Please wait and try again.' });
      return;
    }
    next();
  };
}

if (!isLoopbackHost(HOST)) {
  throw new Error('NEXA server only supports loopback binding. Refusing non-local NEXA_HOST.');
}

process.on('message', (message: unknown) => {
  if (!message || typeof message !== 'object') return;
  const payload = message as { type?: unknown; key?: unknown };
  if (payload.type === 'nexa:set-gemini-api-key' && typeof payload.key === 'string' && payload.key.length <= 512) {
    if (payload.key) process.env.GEMINI_API_KEY = payload.key;
    else delete process.env.GEMINI_API_KEY;
  }
  if (payload.type === 'nexa:set-codecraft-api-key' && typeof payload.key === 'string' && payload.key.length <= 512) {
    if (payload.key) process.env.CODECRAFT_API_KEY = payload.key;
    else delete process.env.CODECRAFT_API_KEY;
  }
});

async function runHealthCycle(
  db: NexaDatabase,
  options?: { simulatedScenario?: string },
): Promise<{
  snapshot: SystemSnapshot;
  openIssues: ReturnType<NexaDatabase['listIssues']>;
  activeNotifications: ReturnType<NexaDatabase['listNotifications']>;
}> {
  const settings = db.getSettings();
  let snapshot: SystemSnapshot;

  if (options?.simulatedScenario) {
    const scenario = SimulatedScenarioSchema.parse(options.simulatedScenario);
    snapshot = buildSimulatedSnapshot(scenario);
  } else {
    snapshot = await collectRealSystemSnapshot();
  }

  db.saveSnapshot(snapshot);

  const recentSnapshots = db.listSnapshots(4, snapshot.source);
  const thresholds = getThresholdsFromSettings(settings);
  const detected = evaluateDiagnostics(recentSnapshots, thresholds);

  const activeCategories = new Set(detected.map((d) => d.category));
  db.resolveMissingIssues(activeCategories, snapshot.source);

  const recentNotifications = db.listNotifications(false);
  for (const item of detected) {
    const { issue } = db.upsertOpenIssue(item);
    const hasActiveForCategory = recentNotifications.some(
      (n) => n.category === issue.category && !n.dismissedAt,
    );
    const allowNotify =
      shouldSendNotification(
        issue.category,
        recentNotifications,
        settings.notificationCooldownMinutes,
        settings.notificationsEnabled,
      ) ||
      (Boolean(options?.simulatedScenario) && settings.notificationsEnabled && !hasActiveForCategory);
    if (allowNotify) {
      db.addNotification({
        issueId: issue.id,
        category: issue.category,
        severity: issue.severity,
        title: issue.title,
        titleAr: issue.titleAr,
        body: issue.whatHappened,
        bodyAr: issue.whatHappenedAr,
      });
    }
  }

  return {
    snapshot,
    openIssues: db.listIssues('open'),
    activeNotifications: db.listNotifications(true),
  };
}

async function startServer() {
  if (!Number.isInteger(PORT) || PORT < 1024 || PORT > 65535) throw new Error('NEXA_PORT must be an integer between 1024 and 65535.');
  const db = new NexaDatabase(path.join(DATA_DIR, 'nexa.sqlite'));
  const app = express();
  const AiTestRequestSchema = z.object({
    providerId: z.enum(['gemini-cloud', 'local-ollama', 'codecraft-api']).optional(),
    localEndpoint: z.string().trim().min(1).max(255).optional(),
    model: z.string().trim().min(1).max(128).optional(),
  }).strict();
  app.use((req: Request, res: Response, next) => {
    const host = requestHost(req.headers.host);
    const hostPort = req.headers.host?.match(/:(\d+)$/)?.[1];
    if (!host || !isLoopbackHost(host) || (hostPort && Number(hostPort) !== PORT)) {
      res.status(403).json({ error: 'Requests must use the local NEXA address.' });
      return;
    }
    const origin = req.get('origin');
    if (origin) {
      try {
        const parsedOrigin = new URL(origin);
        const expected = `http://${req.headers.host}`;
        if (parsedOrigin.protocol !== 'http:' || !isLoopbackHost(parsedOrigin.hostname) || parsedOrigin.origin !== expected) {
          res.status(403).json({ error: 'Cross-origin requests are not allowed.' });
          return;
        }
      } catch {
        res.status(403).json({ error: 'Invalid request origin.' });
        return;
      }
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', req.path.startsWith('/api/') ? 'no-store' : 'no-cache');
    next();
  });
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'nexa-desktop-companion' });
  });

  app.get('/api/bootstrap', async (_req: Request, res: Response) => {
    try {
      const settings = db.getSettings();
      const [geminiStatus, codecraftStatus, localStatus] = await Promise.all([
        checkGeminiAvailability(),
        checkCodeCraftAvailability(),
        checkLocalOllamaAvailability(settings.localEndpoint),
      ]);
      db.updateProviderStatus(
        'gemini-cloud',
        geminiStatus.available ? 'available' : 'unconfigured',
        geminiStatus.detail,
      );
      db.updateProviderStatus(
        'codecraft-api',
        codecraftStatus.available ? 'available' : codecraftStatus.status === 'unconfigured' ? 'unconfigured' : 'unavailable',
        codecraftStatus.detail,
      );
      db.updateProviderStatus(
        'local-ollama',
        localStatus.available ? 'available' : 'unavailable',
        localStatus.detail,
        settings.localEndpoint,
      );

      let snapshots = db.listSnapshots(1, 'real');
      if (snapshots.length === 0) {
        const initial = await runHealthCycle(db);
        snapshots = [initial.snapshot];
      }

      const dashboard = readDashboardData(db);
      res.json({
        ...dashboard,
        settings,
        avatars: db.listAvatars(),
        providers: db.listProviders(),
        messages: db.listMessages('default', 100),
        openIssues: db.listIssues('open'),
        activeNotifications: db.listNotifications(true),
        latestSnapshot: snapshots[0] ?? null,
        repairCatalog: SAFE_REPAIR_CATALOG,
        repairHistory: db.listRepairHistory(25),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Bootstrap failed' });
    }
  });

  app.get('/api/system/dashboard', (_req: Request, res: Response) => {
    try {
      // Polling is read-only: use persisted measurements and provider statuses.
      res.json(readDashboardData(db));
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Dashboard refresh failed' });
    }
  });

  app.patch('/api/settings', (req: Request, res: Response) => {
    const parsed = AppSettingsPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid settings update', issues: parsed.error.issues });
      return;
    }
    const updated = db.updateSettings(parsed.data);
    res.json({ settings: updated });
  });

  app.get('/api/avatars', (_req: Request, res: Response) => {
    res.json({ avatars: db.listAvatars() });
  });

  app.post('/api/avatars', (req: Request, res: Response) => {
    const parsed = CustomAvatarUploadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid avatar upload' });
      return;
    }
    const avatar = db.saveCustomAvatar(parsed.data.name, parsed.data.dataUrl);
    const settings = db.updateSettings({ selectedAvatarId: avatar.id, avatarMode: '2d' });
    res.status(201).json({ avatar, settings });
  });

  app.post('/api/ai/test', rateLimit(8, 60_000), async (req: Request, res: Response) => {
    try {
      const parsed = AiTestRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ ok: false, error: 'Invalid provider test payload.' });
        return;
      }
      const settings = db.getSettings();
      const overrideProviderId = parsed.data.providerId;
      const overrideEndpoint = parsed.data.providerId === 'local-ollama' ? parsed.data.localEndpoint : undefined;
      const overrideModel = parsed.data.model;

      const result = await testAiConnection(
        settings,
        overrideProviderId,
        overrideEndpoint,
        overrideModel,
      );
      db.updateProviderStatus(
        result.providerId,
        result.ok ? 'available' : 'unavailable',
        result.detail,
        result.providerId === 'local-ollama' ? overrideEndpoint : undefined,
      );
      res.json({ ...result, providers: db.listProviders() });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : 'Connection test failed' });
    }
  });

  app.post('/api/ai/chat', rateLimit(30, 60_000), async (req: Request, res: Response) => {
    const parsed = ChatSendRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid chat payload' });
      return;
    }

    try {
      const settings = db.getSettings();
      const history = db.listMessages(parsed.data.conversationId, 30);
      const latestSnapshot = db.listSnapshots(1)[0] ?? null;

      const userMsgId = `msg_u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const userRecord = settings.saveConversationHistory
        ? db.addMessage({
            id: userMsgId,
            conversationId: parsed.data.conversationId,
            role: 'user',
            content: parsed.data.message,
            imageDataUrl: settings.allowImageSharing ? parsed.data.imageDataUrl ?? null : null,
          })
        : {
            id: userMsgId,
            conversationId: parsed.data.conversationId,
            role: 'user' as const,
            content: parsed.data.message,
            imageDataUrl: settings.allowImageSharing ? parsed.data.imageDataUrl ?? null : null,
            createdAt: new Date().toISOString(),
          };

      const reply = await generateAssistantReply({
        settings,
        history,
        userMessage: parsed.data.message,
        imageDataUrl: settings.allowImageSharing ? parsed.data.imageDataUrl : undefined,
        highThinking: parsed.data.highThinking,
        language: parsed.data.language,
        latestSnapshot,
      });

      const assistantMsgId = `msg_a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const assistantRecord = settings.saveConversationHistory
        ? db.addMessage({
            id: assistantMsgId,
            conversationId: parsed.data.conversationId,
            role: 'assistant',
            content: reply.text,
            providerUsed: reply.providerUsed,
            modelUsed: reply.modelUsed,
            thinkingLevel: reply.thinkingLevel,
          })
        : {
            id: assistantMsgId,
            conversationId: parsed.data.conversationId,
            role: 'assistant' as const,
            content: reply.text,
            providerUsed: reply.providerUsed,
            modelUsed: reply.modelUsed,
            thinkingLevel: reply.thinkingLevel,
            createdAt: new Date().toISOString(),
          };

      res.json({
        userMessage: userRecord,
        assistantMessage: assistantRecord,
        fallbackNotice: reply.fallbackNotice,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI request failed';
      res.status(502).json({ error: msg });
    }
  });

  app.delete('/api/chat/history', (_req: Request, res: Response) => {
    db.clearMessages('default');
    res.json({ ok: true });
  });

  app.post('/api/system/check', async (req: Request, res: Response) => {
    try {
      const simulatedScenario =
        typeof req.body?.simulatedScenario === 'string' ? req.body.simulatedScenario : undefined;
      const result = await runHealthCycle(db, { simulatedScenario });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'System check failed' });
    }
  });

  app.post('/api/notifications/:id/dismiss', (req: Request, res: Response) => {
    const id = String(req.params.id ?? '');
    if (!id) {
      res.status(400).json({ error: 'Missing notification ID' });
      return;
    }
    db.dismissNotification(id);
    res.json({ activeNotifications: db.listNotifications(true) });
  });

  app.post('/api/repairs/execute', async (req: Request, res: Response) => {
    const parsed = RepairExecuteRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid repair request' });
      return;
    }
    try {
      if (parsed.data.approved) {
        if (!parsed.data.issueId) {
          res.status(400).json({ error: 'An open issue must be selected before approving a repair.' });
          return;
        }
        const issue = db.listIssues('open').find((item) => item.id === parsed.data.issueId);
        if (!issue || issue.suggestedRepairId !== parsed.data.repairId) {
          res.status(409).json({ error: 'The selected repair is not linked to the current open issue.' });
          return;
        }
      }
      const result = await executeApprovedRepair(
        db,
        parsed.data.repairId,
        parsed.data.issueId ?? null,
        parsed.data.approved,
      );
      let latestSnapshot = db.listSnapshots(1, 'real')[0] ?? null;
      if (parsed.data.approved) latestSnapshot = (await runHealthCycle(db)).snapshot;
      res.json({
        ...result,
        openIssues: db.listIssues('open'),
        activeNotifications: db.listNotifications(true),
        latestSnapshot,
        repairHistory: db.listRepairHistory(25),
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Repair failed' });
    }
  });

  app.get('/api/backup/export', (_req: Request, res: Response) => {
    const backup = db.exportBackup();
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename="nexa-backup.json"');
    res.send(JSON.stringify(backup, null, 2));
  });

  // Frontend serving (Vite middleware in dev, static dist/ in prod)
  if (isProduction) {
    app.use(express.static(DIST_DIR));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  // Lightweight background system health interval (respects configured interval)
  let monitorTimer: NodeJS.Timeout | null = null;
  const scheduleMonitor = () => {
    const intervalMs = Math.max(15000, db.getSettings().monitoringIntervalSeconds * 1000);
    monitorTimer = setTimeout(async () => {
      try {
        await runHealthCycle(db);
      } catch {
        // Non-fatal background check error
      }
      scheduleMonitor();
    }, intervalMs);
    monitorTimer.unref();
  };
  scheduleMonitor();

  const server = app.listen(PORT, HOST, () => {
    console.log(`NEXA server listening on http://${HOST}:${PORT}`);
    if (process.send) {
      process.send({ type: 'ready', port: PORT });
    }
  });

  const shutdown = () => {
    if (monitorTimer) clearTimeout(monitorTimer);
    server.close(() => {
      db.close();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start NEXA server:', err);
  process.exit(1);
});
