import { z } from 'zod';

export const CompanionStateSchema = z.enum([
  'idle',
  'listening',
  'thinking',
  'speaking',
  'warning',
  'happy',
  'error',
]);
export type CompanionState = z.infer<typeof CompanionStateSchema>;

export const LanguageSchema = z.enum(['en', 'ar']);
export type Language = z.infer<typeof LanguageSchema>;

export const ThemeSchema = z.enum(['dark', 'light']);
export type Theme = z.infer<typeof ThemeSchema>;

export const AvatarModeSchema = z.enum(['2d', '3d']);
export type AvatarMode = z.infer<typeof AvatarModeSchema>;

export const AiModeSchema = z.enum(['automatic', 'local', 'online']);
export type AiMode = z.infer<typeof AiModeSchema>;

export const AiModelIdSchema = z.enum([
  'gemini-4-hydrogen',
  'gemini-4-carbon',
  'gemini-4-neon',
  'gemini-4-argon',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'claude-opus-4.8',
  'local-ollama',
]).or(z.string().trim().min(1).max(128));
export type AiModelId = z.infer<typeof AiModelIdSchema>;

const LocalEndpointSchema = z.string().trim().min(1).max(255).url().refine((value) => {
  try {
    const host = new URL(value).hostname.replace(/^\[|\]$/g, '').toLowerCase();
    const octets = host.split('.');
    const loopbackIpv4 = octets.length === 4 && octets[0] === '127' &&
      octets.every((octet) => /^\d{1,3}$/.test(octet) && Number(octet) <= 255);
    return ['http:', 'https:'].includes(new URL(value).protocol) &&
      (host === 'localhost' || host === '::1' || loopbackIpv4);
  } catch {
    return false;
  }
}, 'Ollama endpoint must use localhost or a loopback IP address.');

const AppSettingsBaseSchema = z.object({
  id: z.number(),
  setupCompleted: z.boolean(),
  language: LanguageSchema,
  theme: ThemeSchema,
  startWithWindows: z.boolean(),
  showFloatingCharacter: z.boolean(),
  notificationsEnabled: z.boolean(),
  notificationCooldownMinutes: z.number().int().min(1).max(240),
  monitoringIntervalSeconds: z.number().int().min(10).max(3600),
  characterName: z.string().trim().min(1).max(32),
  selectedAvatarId: z.string().min(1),
  characterSize: z.number().int().min(64).max(160),
  characterOpacity: z.number().min(0.4).max(1),
  animationsEnabled: z.boolean(),
  avatarMode: AvatarModeSchema,
  posX: z.number().int().min(0).max(8000),
  posY: z.number().int().min(0).max(8000),
  aiMode: AiModeSchema,
  preferredProviderId: z.enum(['gemini-cloud', 'local-ollama', 'codecraft-api']),
  preferredModel: AiModelIdSchema,
  highThinkingEnabled: z.boolean(),
  localEndpoint: LocalEndpointSchema,
  localModelName: z.string().trim().min(1).max(128),
  saveConversationHistory: z.boolean(),
  allowImageSharing: z.boolean(),
  allowDiagnosticSharing: z.boolean(),
  microphoneEnabled: z.boolean(),
  selectedMicId: z.string(),
  voiceOutputEnabled: z.boolean(),
  voiceLanguage: LanguageSchema,
  ramThresholdPct: z.number().int().min(50).max(98),
  cpuThresholdPct: z.number().int().min(50).max(99),
  diskFreeThresholdGb: z.number().min(1).max(100),
});

export const AppSettingsSchema = z.object({
  id: z.number().default(1),
  setupCompleted: z.boolean().default(false),
  language: LanguageSchema.default('en'),
  theme: ThemeSchema.default('dark'),
  startWithWindows: z.boolean().default(false),
  showFloatingCharacter: z.boolean().default(true),
  notificationsEnabled: z.boolean().default(true),
  notificationCooldownMinutes: z.number().int().min(1).max(240).default(15),
  monitoringIntervalSeconds: z.number().int().min(10).max(3600).default(60),
  characterName: z.string().trim().min(1).max(32).default('NEXA'),
  selectedAvatarId: z.string().min(1).default('core'),
  characterSize: z.number().int().min(64).max(160).default(96),
  characterOpacity: z.number().min(0.4).max(1).default(1),
  animationsEnabled: z.boolean().default(true),
  avatarMode: AvatarModeSchema.default('2d'),
  posX: z.number().int().min(0).max(8000).default(1180),
  posY: z.number().int().min(0).max(8000).default(580),
  aiMode: AiModeSchema.default('automatic'),
  preferredProviderId: z.enum(['gemini-cloud', 'local-ollama', 'codecraft-api']).default('gemini-cloud'),
  preferredModel: AiModelIdSchema.default('gemini-4-hydrogen'),
  highThinkingEnabled: z.boolean().default(false),
  localEndpoint: LocalEndpointSchema.default('http://127.0.0.1:11434'),
  localModelName: z.string().trim().min(1).max(128).default('llama3.2:3b'),
  saveConversationHistory: z.boolean().default(true),
  allowImageSharing: z.boolean().default(true),
  allowDiagnosticSharing: z.boolean().default(false),
  microphoneEnabled: z.boolean().default(false),
  selectedMicId: z.string().default('default'),
  voiceOutputEnabled: z.boolean().default(false),
  voiceLanguage: LanguageSchema.default('en'),
  ramThresholdPct: z.number().int().min(50).max(98).default(85),
  cpuThresholdPct: z.number().int().min(50).max(99).default(88),
  diskFreeThresholdGb: z.number().min(1).max(100).default(10),
});
export type AppSettings = z.infer<typeof AppSettingsSchema>;

export const AppSettingsPatchSchema = AppSettingsBaseSchema.partial();
export type AppSettingsPatch = z.infer<typeof AppSettingsPatchSchema>;

export const AvatarAssetSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(40),
  kind: z.enum(['builtin', 'custom', 'lottie']),
  imageUrl: z.string().min(1),
  accentColor: z.string().default('#38bdf8'),
  createdAt: z.string(),
});
export type AvatarAsset = z.infer<typeof AvatarAssetSchema>;

export const CustomAvatarUploadSchema = z.object({
  name: z.string().trim().min(1).max(40),
  dataUrl: z
    .string()
    .max(7_000_000)
    .refine(
      (val) => /^data:image\/(png|webp|gif|jpeg);base64,[A-Za-z0-9+/=]+$/.test(val),
      'Only PNG, WebP, GIF, or JPEG images are allowed.',
    ),
});

export const AiProviderRecordSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.enum(['local', 'online_free_tier', 'cloud_managed']),
  enabled: z.boolean(),
  endpoint: z.string().nullable(),
  defaultModel: z.string(),
  status: z.enum(['available', 'unavailable', 'degraded', 'unconfigured']),
  lastCheckedAt: z.string().nullable(),
  details: z.string().nullable(),
});
export type AiProviderRecord = z.infer<typeof AiProviderRecordSchema>;

export const ChatMessageSchema = z.object({
  id: z.string(),
  conversationId: z.string(),
  role: z.enum(['user', 'assistant', 'system']),
  content: z.string(),
  imageDataUrl: z.string().nullable().optional(),
  providerUsed: z.string().nullable().optional(),
  modelUsed: z.string().nullable().optional(),
  thinkingLevel: z.string().nullable().optional(),
  createdAt: z.string(),
});
export type ChatMessage = z.infer<typeof ChatMessageSchema>;

export const ChatSendRequestSchema = z.object({
  conversationId: z.string().min(1).max(64).default('default'),
  message: z.string().trim().min(1).max(8000),
  imageDataUrl: z
    .string()
    .max(7_000_000)
    .refine(
      (val) => /^data:image\/(png|webp|jpeg|gif);base64,[A-Za-z0-9+/=]+$/.test(val),
      'Invalid image format',
    )
    .optional(),
  highThinking: z.boolean().optional(),
  language: LanguageSchema.optional(),
});
export type ChatSendRequest = z.infer<typeof ChatSendRequestSchema>;

export const MetricSourceSchema = z.enum(['real', 'simulated']);
export type MetricSource = z.infer<typeof MetricSourceSchema>;

export const SystemSnapshotSchema = z.object({
  id: z.string(),
  source: MetricSourceSchema,
  scenarioName: z.string().nullable().optional(),
  capturedAt: z.string(),
  platform: z.string(),
  hostname: z.string(),
  uptimeSeconds: z.number(),
  cpuUsagePct: z.number(),
  cpuCores: z.number(),
  ramTotalGb: z.number(),
  ramUsedGb: z.number(),
  ramUsagePct: z.number(),
  diskTotalGb: z.number(),
  diskFreeGb: z.number(),
  diskUsedPct: z.number(),
  networkConnected: z.boolean(),
  activeInterfaces: z.array(z.string()),
  batteryPresent: z.boolean(),
  batteryPercent: z.number().nullable(),
  batteryCharging: z.boolean().nullable(),
  criticalErrorsCount: z.number().int().min(0).nullable().default(null),
  startupAppsCount: z.number().int().min(0).nullable().default(null),
  topMemoryHint: z.string().nullable().optional(),
  windowsTelemetryAvailable: z.boolean().optional(),
  windowsTelemetryError: z.string().nullable().optional(),
});
export type SystemSnapshot = z.infer<typeof SystemSnapshotSchema>;

export const IssueSeveritySchema = z.enum(['info', 'warning', 'critical']);
export type IssueSeverity = z.infer<typeof IssueSeveritySchema>;

export const IssueCategorySchema = z.enum([
  'high_ram',
  'high_cpu',
  'low_disk',
  'network_offline',
  'system_errors',
  'battery_health',
]);
export type IssueCategory = z.infer<typeof IssueCategorySchema>;

export const DiagnosticIssueSchema = z.object({
  id: z.string(),
  category: IssueCategorySchema,
  severity: IssueSeveritySchema,
  source: MetricSourceSchema,
  title: z.string(),
  titleAr: z.string(),
  whatHappened: z.string(),
  whatHappenedAr: z.string(),
  evidence: z.string(),
  evidenceAr: z.string(),
  possibleCause: z.string(),
  possibleCauseAr: z.string(),
  recommendedSolution: z.string(),
  recommendedSolutionAr: z.string(),
  suggestedRepairId: z.string().nullable(),
  detectedAt: z.string(),
  resolvedAt: z.string().nullable(),
  status: z.enum(['open', 'resolved', 'dismissed']),
});
export type DiagnosticIssue = z.infer<typeof DiagnosticIssueSchema>;

export const RepairRiskSchema = z.enum(['safe', 'moderate', 'elevated']);
export type RepairRisk = z.infer<typeof RepairRiskSchema>;

export const RepairCatalogItemSchema = z.object({
  id: z.string(),
  category: IssueCategorySchema,
  name: z.string(),
  nameAr: z.string(),
  description: z.string(),
  descriptionAr: z.string(),
  preconditions: z.array(z.string()),
  preconditionsAr: z.array(z.string()),
  requiredPermissions: z.enum(['standard_user', 'administrator_recommended']),
  riskLevel: RepairRiskSchema,
  expectedConsequences: z.string(),
  expectedConsequencesAr: z.string(),
  rollbackInstructions: z.string(),
  rollbackInstructionsAr: z.string(),
});
export type RepairCatalogItem = z.infer<typeof RepairCatalogItemSchema>;

export const RepairHistoryRecordSchema = z.object({
  id: z.string(),
  repairId: z.string(),
  issueId: z.string().nullable(),
  approvedByUser: z.boolean(),
  status: z.enum(['completed', 'cancelled', 'failed']),
  summary: z.string(),
  verifiedOutcome: z.string(),
  executedAt: z.string(),
});
export type RepairHistoryRecord = z.infer<typeof RepairHistoryRecordSchema>;

export const RepairExecuteRequestSchema = z.object({
  repairId: z.string().min(1),
  issueId: z.string().nullable().optional(),
  approved: z.boolean(),
});

export const NotificationItemSchema = z.object({
  id: z.string(),
  issueId: z.string(),
  category: IssueCategorySchema,
  severity: IssueSeveritySchema,
  title: z.string(),
  titleAr: z.string(),
  body: z.string(),
  bodyAr: z.string(),
  createdAt: z.string(),
  dismissedAt: z.string().nullable(),
});
export type NotificationItem = z.infer<typeof NotificationItemSchema>;

export const SimulatedScenarioSchema = z.enum([
  'healthy',
  'high_ram',
  'high_cpu',
  'low_disk',
  'network_offline',
  'system_errors',
]);
export type SimulatedScenario = z.infer<typeof SimulatedScenarioSchema>;
