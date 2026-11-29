import { create } from 'zustand';
import { z } from 'zod';
import {
  AiProviderRecordSchema,
  AppSettingsSchema,
  DiagnosticIssueSchema,
  NotificationItemSchema,
  RepairHistoryRecordSchema,
  SystemSnapshotSchema,
  type AiProviderRecord,
  type AppSettings,
  type AppSettingsPatch,
  type AvatarAsset,
  type ChatMessage,
  type CompanionState,
  type DiagnosticIssue,
  type NotificationItem,
  type RepairCatalogItem,
  type RepairHistoryRecord,
  type SimulatedScenario,
  type SystemSnapshot,
} from '../shared/schemas';

interface ConnectionTestState {
  testing: boolean;
  ok: boolean | null;
  detail: string | null;
  provider?: string;
  model?: string;
  latencyMs?: number;
}

interface NexaStore {
  initialized: boolean;
  loading: boolean;
  error: string | null;
  operationError: string | null;
  settings: AppSettings;
  avatars: AvatarAsset[];
  providers: AiProviderRecord[];
  messages: ChatMessage[];
  openIssues: DiagnosticIssue[];
  activeNotifications: NotificationItem[];
  latestSnapshot: SystemSnapshot | null;
  latestRealSnapshot: SystemSnapshot | null;
  realSnapshots: SystemSnapshot[];
  recentIssues: DiagnosticIssue[];
  notificationHistory: NotificationItem[];
  dashboardRefreshing: boolean;
  dashboardError: string | null;
  repairCatalog: RepairCatalogItem[];
  repairHistory: RepairHistoryRecord[];
  companionState: CompanionState;
  chatOpen: boolean;
  chatBusy: boolean;
  chatError: string | null;
  fallbackNotice: string | null;
  settingsOpen: boolean;
  problemDetailsOpen: boolean;
  selectedIssueId: string | null;
  connectionTest: ConnectionTestState;
  lastRepairResult: {
    record: RepairHistoryRecord;
  } | null;

  bootstrap: (autostart?: boolean) => Promise<void>;
  refreshDashboard: () => Promise<void>;
  updateSettings: (patch: AppSettingsPatch) => Promise<void>;
  uploadCustomAvatar: (name: string, dataUrl: string) => Promise<void>;
  sendChatMessage: (payload: {
    message: string;
    imageDataUrl?: string;
    highThinking?: boolean;
  }) => Promise<void>;
  clearChatHistory: () => Promise<void>;
  runSystemCheck: (simulatedScenario?: SimulatedScenario) => Promise<boolean>;
  dismissNotification: (id: string) => Promise<void>;
  executeRepair: (repairId: string, issueId: string | null, approved: boolean) => Promise<void>;
  testAiProvider: (overrides?: {
    providerId?: string;
    localEndpoint?: string;
    model?: string;
  }) => Promise<boolean>;
  setCompanionState: (state: CompanionState) => void;
  setChatOpen: (open: boolean) => void;
  setSettingsOpen: (open: boolean) => void;
  openProblemDetails: (issueId?: string | null) => void;
  closeProblemDetails: () => void;
  clearOperationError: () => void;
}

const DEFAULT_SETTINGS = AppSettingsSchema.parse({});
const RealSnapshotSchema = SystemSnapshotSchema.refine((snapshot) => snapshot.source === 'real');
const RealIssueSchema = DiagnosticIssueSchema.refine((issue) => issue.source === 'real');
const DashboardResponseSchema = z.object({
  realSnapshots: RealSnapshotSchema.array().default([]),
  latestRealSnapshot: RealSnapshotSchema.nullable().optional(),
  recentIssues: RealIssueSchema.array().default([]),
  openIssues: DiagnosticIssueSchema.array().default([]),
  notificationHistory: NotificationItemSchema.array().default([]),
  activeNotifications: NotificationItemSchema.array().default([]),
  providers: AiProviderRecordSchema.array().default([]),
  repairHistory: RepairHistoryRecordSchema.array().default([]),
});

// One polling request at a time. A completed mutation invalidates any older GET.
let dashboardRefreshPromise: Promise<void> | null = null;
let dashboardRevision = 0;

export const useNexaStore = create<NexaStore>((set, get) => ({
  initialized: false,
  loading: true,
  error: null,
  operationError: null,
  settings: DEFAULT_SETTINGS,
  avatars: [],
  providers: [],
  messages: [],
  openIssues: [],
  activeNotifications: [],
  latestSnapshot: null,
  latestRealSnapshot: null,
  realSnapshots: [],
  recentIssues: [],
  notificationHistory: [],
  dashboardRefreshing: false,
  dashboardError: null,
  repairCatalog: [],
  repairHistory: [],
  companionState: 'idle',
  chatOpen: false,
  chatBusy: false,
  chatError: null,
  fallbackNotice: null,
  settingsOpen: false,
  problemDetailsOpen: false,
  selectedIssueId: null,
  connectionTest: { testing: false, ok: null, detail: null },
  lastRepairResult: null,

  bootstrap: async (autostart = false) => {
    dashboardRevision += 1;
    set({ loading: true, error: null });
    try {
      const res = await fetch('/api/bootstrap');
      if (!res.ok) {
        throw new Error(`Bootstrap failed (${res.status})`);
      }
      const data = await res.json();
      let settings = AppSettingsSchema.parse(data.settings);
      if (autostart && !settings.setupCompleted) {
        const patchRes = await fetch('/api/settings', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ setupCompleted: true }),
        });
        if (patchRes.ok) {
          const patchData = await patchRes.json();
          settings = AppSettingsSchema.parse(patchData.settings);
        } else {
          settings = { ...settings, setupCompleted: true };
        }
      }

      const openIssues = DiagnosticIssueSchema.array().parse(data.openIssues ?? []);
      const realSnapshots = RealSnapshotSchema.array().parse(data.realSnapshots ?? []);
      const latestRealSnapshot = RealSnapshotSchema.nullable().parse(
        data.latestRealSnapshot ?? realSnapshots.at(-1) ?? null,
      );
      const recentIssues = RealIssueSchema.array().parse(data.recentIssues ?? []);
      const notificationHistory = NotificationItemSchema.array().parse(data.notificationHistory ?? []);
      dashboardRevision += 1;
      set({
        initialized: true,
        loading: false,
        settings,
        avatars: data.avatars ?? [],
        providers: data.providers ?? [],
        messages: data.messages ?? [],
        openIssues,
        activeNotifications: NotificationItemSchema.array().parse(data.activeNotifications ?? []),
        latestSnapshot: SystemSnapshotSchema.nullable().parse(data.latestSnapshot ?? null),
        latestRealSnapshot,
        realSnapshots,
        recentIssues,
        notificationHistory,
        dashboardError: null,
        repairCatalog: data.repairCatalog ?? [],
        repairHistory: data.repairHistory ?? [],
        companionState: openIssues.length > 0 ? 'warning' : 'idle',
      });
    } catch (err) {
      set({
        loading: false,
        initialized: false,
        error: err instanceof Error ? err.message : 'Failed to initialize NEXA',
      });
    }
  },

  refreshDashboard: () => {
    if (dashboardRefreshPromise) return dashboardRefreshPromise;
    set({ dashboardRefreshing: true, dashboardError: null });
    dashboardRefreshPromise = (async () => {
      try {
        let revision: number;
        let data: z.infer<typeof DashboardResponseSchema>;
        do {
          revision = dashboardRevision;
          const res = await fetch('/api/system/dashboard');
          if (!res.ok) throw new Error(`Dashboard refresh failed (${res.status})`);
          data = DashboardResponseSchema.parse(await res.json());
          // A check, dismissal, repair or provider test finished while this GET was in flight.
        } while (revision !== dashboardRevision);

        set((state) => {
          const openIssues = data.openIssues;
          const realIssueIds = new Set([...data.recentIssues, ...openIssues.filter((issue) => issue.source === 'real')]
            .map((issue) => issue.id));
          const latestRealSnapshot = data.latestRealSnapshot ?? data.realSnapshots.at(-1) ?? null;
          const selectedIssue = state.openIssues.find((issue) => issue.id === state.selectedIssueId)
            ?? state.openIssues[0];
          const simulatedDetailsOpen = state.problemDetailsOpen && selectedIssue?.source === 'simulated';
          return {
            realSnapshots: data.realSnapshots,
            latestRealSnapshot,
            recentIssues: data.recentIssues,
            notificationHistory: data.notificationHistory.filter((notification) => realIssueIds.has(notification.issueId)),
            openIssues,
            activeNotifications: data.activeNotifications,
            providers: data.providers,
            repairHistory: data.repairHistory,
            dashboardError: null,
            // Preserve both open simulated details and a just-run simulation before details open.
            latestSnapshot: simulatedDetailsOpen || state.latestSnapshot?.source === 'simulated'
              ? state.latestSnapshot
              : latestRealSnapshot,
            // Do not interrupt chat/check/repair animations during background polling.
            companionState: ['idle', 'warning'].includes(state.companionState)
              ? (openIssues.length > 0 ? 'warning' : 'idle')
              : state.companionState,
          };
        });
      } catch (err) {
        // Keep the last successful cached data; polling errors never reject callers.
        set({ dashboardError: err instanceof Error ? err.message : 'Dashboard refresh failed' });
      } finally {
        dashboardRefreshPromise = null;
        set({ dashboardRefreshing: false });
      }
    })();
    return dashboardRefreshPromise;
  },

  updateSettings: async (patch) => {
    const prev = get().settings;
    const optimistic = AppSettingsSchema.parse({ ...prev, ...patch });
    set({ settings: optimistic, operationError: null });

    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        throw new Error('Failed to save settings');
      }
      const data = await res.json();
      set({ settings: AppSettingsSchema.parse(data.settings), operationError: null });
    } catch (err) {
      set({
        settings: prev,
        operationError: err instanceof Error ? err.message : 'Failed to save settings',
      });
    }
  },

  uploadCustomAvatar: async (name, dataUrl) => {
    const res = await fetch('/api/avatars', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, dataUrl }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error ?? 'Failed to upload avatar');
    }
    const data = await res.json();
    set((s) => ({
      avatars: [...s.avatars, data.avatar as AvatarAsset],
      settings: AppSettingsSchema.parse(data.settings),
    }));
  },

  sendChatMessage: async ({ message, imageDataUrl, highThinking }) => {
    const { settings } = get();
    const optimisticUser: ChatMessage = {
      id: `temp_u_${Date.now()}`,
      conversationId: 'default',
      role: 'user',
      content: message,
      imageDataUrl: imageDataUrl ?? null,
      createdAt: new Date().toISOString(),
    };

    set((s) => ({
      messages: [...s.messages, optimisticUser],
      chatBusy: true,
      chatError: null,
      fallbackNotice: null,
      companionState: 'thinking',
    }));

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId: 'default',
          message,
          imageDataUrl,
          highThinking,
          language: settings.language,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? `AI request failed (${res.status})`);
      }

      set((s) => ({
        messages: [
          ...s.messages.filter((m) => m.id !== optimisticUser.id),
          data.userMessage as ChatMessage,
          data.assistantMessage as ChatMessage,
        ],
        chatBusy: false,
        fallbackNotice: data.fallbackNotice ?? null,
        companionState: 'speaking',
      }));

      setTimeout(() => {
        if (get().companionState === 'speaking') {
          set({ companionState: get().openIssues.length > 0 ? 'warning' : 'idle' });
        }
      }, 2200);
    } catch (err) {
      set({
        chatBusy: false,
        messages: get().messages.filter((m) => m.id !== optimisticUser.id),
        chatError: err instanceof Error ? err.message : 'Unable to reach AI provider',
        companionState: 'error',
      });
    }
  },

  clearChatHistory: async () => {
    const res = await fetch('/api/chat/history', { method: 'DELETE' });
    if (res.ok) {
      set({ messages: [], chatError: null, fallbackNotice: null });
      return;
    }
    throw new Error(`Failed to clear chat history (${res.status})`);
  },

  runSystemCheck: async (simulatedScenario) => {
    dashboardRevision += 1;
    set({ companionState: 'thinking', operationError: null });
    try {
      const res = await fetch('/api/system/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(simulatedScenario ? { simulatedScenario } : {}),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? 'System check failed');
      }
      const snapshot = SystemSnapshotSchema.parse(data.snapshot);
      const openIssues = DiagnosticIssueSchema.array().parse(data.openIssues ?? []);
      const activeNotifications = NotificationItemSchema.array().parse(data.activeNotifications ?? []);
      const current = get();
      const sameSourceIssues = openIssues.filter((issue) => issue.source === snapshot.source);
      const selectedIssueId = sameSourceIssues.find((issue) => issue.id === current.selectedIssueId)?.id
        ?? sameSourceIssues[0]?.id ?? null;
      dashboardRevision += 1;
      set({
        latestSnapshot: snapshot,
        ...(snapshot.source === 'real' ? { latestRealSnapshot: snapshot } : {}),
        ...(current.problemDetailsOpen ? { selectedIssueId } : {}),
        openIssues,
        activeNotifications,
        companionState: openIssues.length > 0 ? 'warning' : 'happy',
        operationError: null,
      });
      await get().refreshDashboard();

      if (openIssues.length === 0) {
        setTimeout(() => {
          if (get().companionState === 'happy') {
            set({ companionState: 'idle' });
          }
        }, 2500);
      }
      return true;
    } catch (err) {
      set({
        companionState: 'error',
        operationError: err instanceof Error ? err.message : 'System check failed',
      });
      return false;
    }
  },

  dismissNotification: async (id) => {
    const res = await fetch(`/api/notifications/${encodeURIComponent(id)}/dismiss`, {
      method: 'POST',
    });
    if (res.ok) {
      const data = await res.json();
      dashboardRevision += 1;
      set({ activeNotifications: data.activeNotifications ?? [] });
      await get().refreshDashboard();
      return;
    }
    throw new Error(`Failed to dismiss notification (${res.status})`);
  },

  executeRepair: async (repairId, issueId, approved) => {
    set({ companionState: 'thinking' });
    const res = await fetch('/api/repairs/execute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ repairId, issueId, approved }),
    });
    const data = await res.json();
    if (!res.ok) {
      set({ companionState: 'error' });
      throw new Error(data.error ?? 'Repair execution failed');
    }
    const openIssues = (data.openIssues ?? []) as DiagnosticIssue[];
    dashboardRevision += 1;
    set((s) => ({
      openIssues,
      activeNotifications: (data.activeNotifications ?? s.activeNotifications) as NotificationItem[],
      latestSnapshot: (data.latestSnapshot ?? s.latestSnapshot) as SystemSnapshot | null,
      repairHistory: data.repairHistory ?? [],
      lastRepairResult: { record: data.record as RepairHistoryRecord },
      companionState: openIssues.length > 0 ? 'warning' : 'happy',
    }));
    await get().refreshDashboard();
  },

  testAiProvider: async (overrides) => {
    set({
      connectionTest: { testing: true, ok: null, detail: null },
    });
    try {
      const res = await fetch('/api/ai/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(overrides ?? {}),
      });
      const data = await res.json();
      dashboardRevision += 1;
      set({
        providers: data.providers ?? get().providers,
        connectionTest: {
          testing: false,
          ok: Boolean(data.ok),
          detail: data.detail ?? data.error ?? 'Connection check completed.',
          provider: data.providerName ?? data.provider,
          model: data.model,
          latencyMs: data.latencyMs,
        },
      });
      return Boolean(data.ok);
    } catch (err) {
      set({
        connectionTest: {
          testing: false,
          ok: false,
          detail: err instanceof Error ? err.message : 'Connection test failed.',
        },
      });
      return false;
    }
  },

  setCompanionState: (companionState) => set({ companionState }),
  setChatOpen: (chatOpen) => set({ chatOpen }),
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  openProblemDetails: (issueId = null) =>
    set({
      problemDetailsOpen: true,
      selectedIssueId: issueId ?? get().openIssues[0]?.id ?? null,
      lastRepairResult: null,
    }),
  closeProblemDetails: () => set({ problemDetailsOpen: false, lastRepairResult: null }),
  clearOperationError: () => set({ operationError: null }),
}));
