import type {
  AppSettings,
  DiagnosticIssue,
  IssueCategory,
  NotificationItem,
  SimulatedScenario,
  SystemSnapshot,
} from './schemas';

export interface DiagnosticThresholds {
  ramThresholdPct: number;
  cpuThresholdPct: number;
  diskFreeThresholdGb: number;
  consecutiveReadingsRequired: number;
}

export function getThresholdsFromSettings(settings: Pick<AppSettings, 'ramThresholdPct' | 'cpuThresholdPct' | 'diskFreeThresholdGb'>): DiagnosticThresholds {
  return {
    ramThresholdPct: settings.ramThresholdPct,
    cpuThresholdPct: settings.cpuThresholdPct,
    diskFreeThresholdGb: settings.diskFreeThresholdGb,
    consecutiveReadingsRequired: 2,
  };
}

/**
 * Pure deterministic diagnostic engine.
 * Evaluates a history window of recent snapshots (newest first) to avoid single-spike false alarms.
 * Critical thresholds (e.g. RAM >= 95%, Disk <= 3 GB, no non-loopback network address) trigger immediately;
 * warning thresholds require `consecutiveReadingsRequired` consecutive readings (or an explicit simulated test scenario).
 */
export function evaluateDiagnostics(
  recentSnapshotsNewestFirst: SystemSnapshot[],
  thresholds: DiagnosticThresholds,
  nowIso: string = new Date().toISOString(),
): Omit<DiagnosticIssue, 'id' | 'resolvedAt' | 'status'>[] {
  if (recentSnapshotsNewestFirst.length === 0) {
    return [];
  }

  const latest = recentSnapshotsNewestFirst[0];
  const windowSize = Math.max(1, thresholds.consecutiveReadingsRequired);
  const window = recentSnapshotsNewestFirst.slice(0, windowSize);
  const isSimulated = latest.source === 'simulated';
  const issues: Omit<DiagnosticIssue, 'id' | 'resolvedAt' | 'status'>[] = [];

  // 1. RAM usage check
  const ramCritical = latest.ramUsagePct >= 95;
  const ramWindowBreach =
    window.length >= windowSize &&
    window.every((snap) => snap.ramUsagePct >= thresholds.ramThresholdPct);

  if (ramCritical || ramWindowBreach || (isSimulated && latest.ramUsagePct >= thresholds.ramThresholdPct)) {
    const severity = ramCritical ? 'critical' : 'warning';
    issues.push({
      category: 'high_ram',
      severity,
      source: latest.source,
      title: 'High RAM usage',
      titleAr: 'استهلاك مرتفع للذاكرة (RAM)',
      whatHappened: `Memory utilization reached ${latest.ramUsagePct.toFixed(1)}% (${latest.ramUsedGb.toFixed(1)} GB of ${latest.ramTotalGb.toFixed(1)} GB in use).`,
      whatHappenedAr: `وصل استهلاك الذاكرة العشوائية إلى ${latest.ramUsagePct.toFixed(1)}% (${latest.ramUsedGb.toFixed(1)} جيجابايت من أصل ${latest.ramTotalGb.toFixed(1)} جيجابايت).`,
      evidence: `Measured RAM utilization remained at or above ${thresholds.ramThresholdPct}% (${latest.ramUsagePct.toFixed(1)}% in the latest reading${latest.topMemoryHint ? `; active memory consumer observed: ${latest.topMemoryHint}` : ''}).`,
      evidenceAr: `ظل استهلاك الذاكرة عند ${thresholds.ramThresholdPct}% أو أعلى (${latest.ramUsagePct.toFixed(1)}% في آخر قياس).`,
      possibleCause: 'Multiple open applications, browser tabs, or background services may be holding large amounts of memory.',
      possibleCauseAr: 'قد تستهلك عدة تطبيقات مفتوحة أو علامات تبويب المتصفح أو خدمات الخلفية قدراً كبيراً من الذاكرة.',
      recommendedSolution: 'Review the applications consuming the most memory and close unused programs.',
      recommendedSolutionAr: 'راجع التطبيقات الأكثر استهلاكاً للذاكرة وأغلق البرامج غير المستخدمة.',
      suggestedRepairId: 'inspect_memory_processes',
      detectedAt: nowIso,
    });
  }

  // 2. CPU usage check
  const cpuCritical = latest.cpuUsagePct >= 96;
  const cpuWindowBreach =
    window.length >= windowSize &&
    window.every((snap) => snap.cpuUsagePct >= thresholds.cpuThresholdPct);

  if (cpuCritical || cpuWindowBreach || (isSimulated && latest.cpuUsagePct >= thresholds.cpuThresholdPct)) {
    const severity = cpuCritical ? 'critical' : 'warning';
    issues.push({
      category: 'high_cpu',
      severity,
      source: latest.source,
      title: 'Sustained high CPU load',
      titleAr: 'ارتفاع مستمر في استخدام المعالج (CPU)',
      whatHappened: `Processor utilization is at ${latest.cpuUsagePct.toFixed(1)}% across ${latest.cpuCores} logical cores.`,
      whatHappenedAr: `بلغ استهلاك المعالج ${latest.cpuUsagePct.toFixed(1)}% عبر ${latest.cpuCores} نواة منطقية.`,
      evidence: `CPU load measured ${latest.cpuUsagePct.toFixed(1)}%, exceeding the ${thresholds.cpuThresholdPct}% threshold.`,
      evidenceAr: `تم قياس حمل المعالج عند ${latest.cpuUsagePct.toFixed(1)}% متجاوزاً الحد المحدد ${thresholds.cpuThresholdPct}%.`,
      possibleCause: 'A background update, indexing service, or compute-heavy application may be keeping processor cores busy.',
      possibleCauseAr: 'قد يكون هناك تحديث في الخلفية أو خدمة فهرسة أو تطبيق ثقيل يشغل أنوية المعالج.',
      recommendedSolution: 'Identify high-CPU background tasks and pause or close unneeded workloads.',
      recommendedSolutionAr: 'تعرّف على المهام ذات الاستهلاك المرتفع للمعالج وأوقف المهام غير الضرورية.',
      suggestedRepairId: 'inspect_cpu_startup',
      detectedAt: nowIso,
    });
  }

  // 3. Disk free space check
  if (latest.diskTotalGb > 0 && latest.diskFreeGb <= thresholds.diskFreeThresholdGb) {
    const severity = latest.diskFreeGb <= 3 ? 'critical' : 'warning';
    issues.push({
      category: 'low_disk',
      severity,
      source: latest.source,
      title: 'Low available disk space',
      titleAr: 'انخفاض المساحة الحرة على القرص',
      whatHappened: `Only ${latest.diskFreeGb.toFixed(1)} GB of free storage remains out of ${latest.diskTotalGb.toFixed(1)} GB.`,
      whatHappenedAr: `تبقى ${latest.diskFreeGb.toFixed(1)} جيجابايت فقط من المساحة الحرة من أصل ${latest.diskTotalGb.toFixed(1)} جيجابايت.`,
      evidence: `Filesystem free space reported ${latest.diskFreeGb.toFixed(1)} GB, below the ${thresholds.diskFreeThresholdGb} GB threshold.`,
      evidenceAr: `أبلغ نظام الملفات عن مساحة حرة قدرها ${latest.diskFreeGb.toFixed(1)} جيجابايت، أقل من الحد الأدنى ${thresholds.diskFreeThresholdGb} جيجابايت.`,
      possibleCause: 'Temporary caches, old downloads, or system update leftovers may be filling the primary drive.',
      possibleCauseAr: 'قد تملأ الملفات المؤقتة أو التنزيلات القديمة أو بقايا تحديثات النظام القرص الرئيسي.',
      recommendedSolution: 'Preview safe temporary cache cleanup or move large unused files to external storage.',
      recommendedSolutionAr: 'اعرض تنظيف الملفات المؤقتة الآمن أو انقل الملفات الكبيرة غير المستخدمة.',
      suggestedRepairId: 'preview_disk_cleanup',
      detectedAt: nowIso,
    });
  }

  // 4. Network connectivity check
  if (!latest.networkConnected) {
    issues.push({
      category: 'network_offline',
      severity: 'critical',
      source: latest.source,
      title: 'Network connection unavailable',
      titleAr: 'انقطاع الاتصال بالشبكة',
      whatHappened: 'No active non-loopback network interface with an IP address was detected. Internet reachability is not measured by this check.',
      whatHappenedAr: 'لم يُكتشف عنوان IP على واجهة شبكة خارجية نشطة. لا يقيس هذا الفحص إمكانية الوصول إلى الإنترنت.',
      evidence: `Active external interfaces count: ${latest.activeInterfaces.length}.`,
      evidenceAr: `عدد واجهات الشبكة الخارجية النشطة: ${latest.activeInterfaces.length}.`,
      possibleCause: 'Wi-Fi may be disconnected, an Ethernet cable unplugged, or DNS/adapter settings may need a reset.',
      possibleCauseAr: 'قد يكون الواي فاي مفصولاً أو كابل الشبكة غير متصل أو إعدادات DNS بحاجة لإعادة ضبط.',
      recommendedSolution: 'Run a network connectivity check and safely refresh the DNS resolver cache.',
      recommendedSolutionAr: 'قم بإجراء فحص اتصال الشبكة وتحديث ذاكرة التخزين المؤقت لـ DNS بأمان.',
      suggestedRepairId: 'network_connectivity_probe',
      detectedAt: nowIso,
    });
  }

  // 5. Repeated system errors check
  if (latest.criticalErrorsCount !== null && latest.criticalErrorsCount >= 3) {
    issues.push({
      category: 'system_errors',
      severity: latest.criticalErrorsCount >= 8 ? 'critical' : 'warning',
      source: latest.source,
      title: 'Repeated system error events',
      titleAr: 'تكرار أخطاء النظام المهمة',
      whatHappened: `${latest.criticalErrorsCount} Critical/Error events were recorded in the Windows System log during the last 24 hours.`,
      whatHappenedAr: `سُجل ${latest.criticalErrorsCount} من أحداث Critical/Error في سجل نظام Windows خلال آخر 24 ساعة.`,
      evidence: `Windows System event log query counted ${latest.criticalErrorsCount} Critical/Error events in a 24-hour window.`,
      evidenceAr: `أحصى استعلام سجل أحداث نظام Windows عدد ${latest.criticalErrorsCount} خلال نافذة 24 ساعة.`,
      possibleCause: 'A driver crash, application fault, or stalled background service may be logging recurring errors.',
      possibleCauseAr: 'قد يتسبب تعطل برنامج تشغيل أو خطأ في تطبيق أو خدمة متوقفة في تسجيل أخطاء متكررة.',
      recommendedSolution: 'Review recent system diagnostics and check startup applications safely.',
      recommendedSolutionAr: 'راجع تشخيصات النظام الأخيرة وافحص برامج بدء التشغيل بأمان.',
      suggestedRepairId: 'startup_apps_audit',
      detectedAt: nowIso,
    });
  }

  // 6. Battery check (when hardware battery is present)
  if (
    latest.batteryPresent &&
    latest.batteryPercent !== null &&
    latest.batteryPercent <= 15 &&
    latest.batteryCharging === false
  ) {
    issues.push({
      category: 'battery_health',
      severity: latest.batteryPercent <= 7 ? 'critical' : 'warning',
      source: latest.source,
      title: 'Battery critically low',
      titleAr: 'انخفاض حرج في شحن البطارية',
      whatHappened: `Battery charge dropped to ${latest.batteryPercent}% while on battery power.`,
      whatHappenedAr: `انخفض شحن البطارية إلى ${latest.batteryPercent}% أثناء العمل بدون شاحن.`,
      evidence: `Battery telemetry reported ${latest.batteryPercent}% remaining and discharging.`,
      evidenceAr: `سجل مستشعر البطارية نسبة ${latest.batteryPercent}% مع عدم توصيل الشاحن.`,
      possibleCause: 'The power adapter is disconnected while running active desktop tasks.',
      possibleCauseAr: 'الشاحن غير متصل أثناء تشغيل مهام نشطة على الجهاز.',
      recommendedSolution: 'Connect your power adapter or save open work.',
      recommendedSolutionAr: 'قم بتوصيل الشاحن أو احفظ أعمالك المفتوحة.',
      suggestedRepairId: null,
      detectedAt: nowIso,
    });
  }

  return issues;
}

/**
 * Checks whether a new notification should be shown for an issue category,
 * enforcing notification cooldowns and avoiding duplicate spam for unresolved issues.
 */
export function shouldSendNotification(
  category: IssueCategory,
  recentNotifications: Pick<NotificationItem, 'category' | 'createdAt' | 'dismissedAt'>[],
  cooldownMinutes: number,
  notificationsEnabled: boolean,
  nowMs: number = Date.now(),
): boolean {
  if (!notificationsEnabled) {
    return false;
  }

  const cooldownMs = cooldownMinutes * 60 * 1000;
  for (const item of recentNotifications) {
    if (item.category !== category) continue;
    const createdMs = Date.parse(item.createdAt);
    if (!Number.isNaN(createdMs) && nowMs - createdMs < cooldownMs) {
      return false;
    }
  }
  return true;
}

/**
 * Generates clearly labeled simulated snapshots ONLY for automated tests and explicit diagnostic simulation runs.
 */
export function buildSimulatedSnapshot(scenario: SimulatedScenario): SystemSnapshot {
  const now = new Date().toISOString();
  const base: SystemSnapshot = {
    id: `sim_${scenario}_${Date.now()}`,
    source: 'simulated',
    scenarioName: scenario,
    capturedAt: now,
    platform: 'win32-sim',
    hostname: 'NEXA-TEST-WORKSTATION',
    uptimeSeconds: 14820,
    cpuUsagePct: 18.4,
    cpuCores: 8,
    ramTotalGb: 16,
    ramUsedGb: 7.2,
    ramUsagePct: 45,
    diskTotalGb: 512,
    diskFreeGb: 184.5,
    diskUsedPct: 64,
    networkConnected: true,
    activeInterfaces: ['Ethernet0 (Simulated)'],
    batteryPresent: false,
    batteryPercent: null,
    batteryCharging: null,
    criticalErrorsCount: 0,
    startupAppsCount: 6,
    topMemoryHint: 'Desktop Shell (Simulated)',
  };

  switch (scenario) {
    case 'high_ram':
      return {
        ...base,
        ramUsedGb: 14.7,
        ramUsagePct: 91.8,
        topMemoryHint: 'Browser Renderer & Local Workspace (Simulated)',
      };
    case 'high_cpu':
      return {
        ...base,
        cpuUsagePct: 93.4,
        topMemoryHint: 'Background Indexer (Simulated)',
      };
    case 'low_disk':
      return {
        ...base,
        diskFreeGb: 2.4,
        diskUsedPct: 99.5,
      };
    case 'network_offline':
      return {
        ...base,
        networkConnected: false,
        activeInterfaces: [],
      };
    case 'system_errors':
      return {
        ...base,
        criticalErrorsCount: 5,
      };
    case 'healthy':
    default:
      return base;
  }
}
