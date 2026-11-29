import type { AppSettings, SystemSnapshot } from "./schemas";

export const DASHBOARD_COPY = {
  en: {
    commandCenter: "AI Desktop Command Center",
    overview: "Overview",
    monitor: "System monitor",
    assistant: "AI assistant",
    diagnostics: "Diagnostics",
    activity: "Activity",
    settings: "Settings",
    greeting: "YOUR DESKTOP, REIMAGINED",
    heroTitle: "Your desktop.",
    heroAccent: "One intelligent space.",
    heroDescription:
      "A clearer view of your computer. A smarter way to get things done. Meet your everyday command center.",
    askPlaceholder: "Ask NEXA, or type “Check my computer”…",
    send: "Send to NEXA",
    scan: "Check computer",
    scanHint: "Run a real system health check",
    troubleshoot: "Windows diagnostics",
    troubleshootHint: "Review issues & safe repair options",
    chat: "Open assistant",
    chatHint: "Continue your conversation",
    checking: "Checking your computer…",
    localData: "Your device. Your data.",
    liveMetrics: "System at a glance",
    metricsDescription: "Real readings. Nothing made up.",
    realReadings: "Real system readings",
    refresh: "Refresh readings",
    updating: "Updating…",
    noData: "No reading yet",
    unavailable: "Not available",
    collecting: "Waiting for readings",
    cpu: "CPU",
    cpuHint: "Processor usage",
    cores: "cores",
    ram: "RAM",
    ramHint: "Memory in use",
    disk: "Disk",
    diskHint: "System drive usage",
    free: "free",
    network: "Network",
    networkHint: "Interface connectivity",
    connected: "Connected",
    disconnected: "Disconnected",
    interface: "Active interface",
    networkNote: "Connectivity, not internet speed",
    battery: "Battery",
    batteryHint: "Charge level",
    noBattery: "No battery detected",
    batteryUnavailable: "Battery telemetry unavailable",
    charging: "Charging",
    onBattery: "On battery",
    batteryUnknown: "Charging state unknown",
    readings: "readings",
    lastReading: "Last reading",
    noHistory: "A chart appears after the first real reading.",
    session: "Recent real readings",
    deviceHealth: "Computer health",
    healthy: "No open issues detected",
    attention: "Needs your attention",
    unknownHealth: "Check your computer to assess its health",
    healthyHint:
      "Based on the latest real diagnostics. You stay in control of every repair.",
    issueCount: "open issues",
    viewDiagnostics: "View diagnostics",
    monitored: "Real system monitoring",
    windowsUnavailable: "Windows-only telemetry is unavailable on this device.",
    recentActivity: "Latest activity",
    recentDescription: "Your real alerts & diagnostics, in one place.",
    alerts: "Alerts",
    issues: "Diagnostics",
    noAlerts: "No health alerts yet",
    noIssues: "No diagnostic records yet",
    emptyAlerts:
      "Real health alerts will appear here when the monitor detects an issue.",
    emptyIssues: "Run a computer check to start your diagnostic history.",
    viewDetails: "View details",
    dismiss: "Dismiss alert",
    dismissed: "Dismissed",
    resolved: "Resolved",
    open: "Open",
    device: "This device",
    uptime: "Uptime",
    platform: "Operating system",
    host: "Device name",
    interval: "Monitoring interval",
    seconds: "seconds",
    eventErrors: "System errors · last 24h",
    startup: "Startup apps",
    unavailableWindows: "Requires Windows telemetry",
    privacy: "Stored locally on this device",
    language: "Switch to Arabic",
    themeLight: "Switch to light mode",
    themeDark: "Switch to dark mode",
    provider: "AI provider",
    available: "Available",
    unconfigured: "Setup required",
    unavailableProvider: "Unavailable",
    degraded: "Degraded",
    unknownProvider: "Not checked",
    configure: "Configure AI",
    noProvider: "Select a provider in Settings",
    chatEmpty: "Your next conversation starts here.",
    thinking: "NEXA is thinking…",
    recentReply: "Latest reply",
    refreshError: "Could not update monitoring data.",
    stale: "Reading may be out of date",
    justNow: "just now",
    minutesAgo: "min ago",
    simulation: "Diagnostic test tools",
    simulationNote:
      "Simulated scenarios never appear in the real metric cards.",
    simulate: "Run simulated scenario",
    high_ram: "High RAM",
    high_cpu: "High CPU",
    low_disk: "Low disk space",
    network_offline: "Network offline",
    system_errors: "System errors",
    healthyScenario: "Healthy system",
    testLabel: "Test diagnostics",
    restore: "Show floating NEXA",
    cpuHigh: "Above configured threshold",
    ramHigh: "Above configured threshold",
    diskLow: "Below free-space threshold",
    readingAge: "Snapshot age",
  },
  ar: {
    commandCenter: "مركز تحكم سطح المكتب الذكي",
    overview: "نظرة عامة",
    monitor: "مراقبة النظام",
    assistant: "المساعد الذكي",
    diagnostics: "التشخيص",
    activity: "النشاط",
    settings: "الإعدادات",
    greeting: "سطح مكتبك، بمنظور جديد",
    heroTitle: "كل ما تحتاجه.",
    heroAccent: "في مساحة ذكية واحدة.",
    heroDescription:
      "رؤية أوضح لجهازك، وطريقة أذكى لإنجاز مهامك. هذا مركز تحكمك اليومي مع NEXA.",
    askPlaceholder: "اسأل NEXA، أو اكتب «افحص الكمبيوتر»…",
    send: "إرسال إلى NEXA",
    scan: "فحص الكمبيوتر",
    scanHint: "فحص حقيقي لصحة النظام",
    troubleshoot: "تشخيص مشاكل Windows",
    troubleshootHint: "المشاكل وخيارات الإصلاح الآمنة",
    chat: "فتح المساعد",
    chatHint: "متابعة المحادثة",
    checking: "جارٍ فحص الكمبيوتر…",
    localData: "جهازك. بياناتك.",
    liveMetrics: "نظامك في لمحة",
    metricsDescription: "قراءات حقيقية، دون تخمين.",
    realReadings: "قراءات حقيقية من النظام",
    refresh: "تحديث القراءات",
    updating: "جارٍ التحديث…",
    noData: "لا توجد قراءة بعد",
    unavailable: "غير متاح",
    collecting: "في انتظار القراءات",
    cpu: "CPU",
    cpuHint: "استخدام المعالج",
    cores: "أنوية",
    ram: "RAM",
    ramHint: "الذاكرة المستخدمة",
    disk: "Disk",
    diskHint: "استخدام قرص النظام",
    free: "متاح",
    network: "Network",
    networkHint: "اتصال واجهات الشبكة",
    connected: "متصل",
    disconnected: "غير متصل",
    interface: "واجهة نشطة",
    networkNote: "حالة الاتصال، وليست سرعة الإنترنت",
    battery: "Battery",
    batteryHint: "مستوى الشحن",
    noBattery: "لا توجد بطارية مكتشفة",
    batteryUnavailable: "بيانات البطارية غير متاحة",
    charging: "قيد الشحن",
    onBattery: "يعمل بالبطارية",
    batteryUnknown: "حالة الشحن غير معروفة",
    readings: "قراءات",
    lastReading: "آخر قراءة",
    noHistory: "يظهر الرسم بعد أول قراءة حقيقية.",
    session: "القراءات الحقيقية الأخيرة",
    deviceHealth: "حالة الكمبيوتر",
    healthy: "لا توجد مشاكل مفتوحة",
    attention: "يحتاج إلى انتباهك",
    unknownHealth: "افحص الكمبيوتر لتقييم حالته",
    healthyHint:
      "استنادًا إلى التشخيص الحقيقي الأخير. أنت تتحكم في كل عملية إصلاح.",
    issueCount: "مشاكل مفتوحة",
    viewDiagnostics: "عرض التشخيص",
    monitored: "مراقبة حقيقية للنظام",
    windowsUnavailable: "بيانات Windows الإضافية غير متاحة على هذا الجهاز.",
    recentActivity: "آخر النشاطات",
    recentDescription: "تنبيهاتك وتشخيصاتك الحقيقية، في مكان واحد.",
    alerts: "التنبيهات",
    issues: "التشخيصات",
    noAlerts: "لا توجد تنبيهات بعد",
    noIssues: "لا توجد سجلات تشخيص بعد",
    emptyAlerts: "تظهر التنبيهات الحقيقية هنا عند اكتشاف مشكلة في النظام.",
    emptyIssues: "ابدأ بفحص الكمبيوتر لإنشاء سجل التشخيص.",
    viewDetails: "عرض التفاصيل",
    dismiss: "تجاهل التنبيه",
    dismissed: "تم التجاهل",
    resolved: "تم الحل",
    open: "مفتوح",
    device: "هذا الجهاز",
    uptime: "مدة التشغيل",
    platform: "نظام التشغيل",
    host: "اسم الجهاز",
    interval: "فترة المراقبة",
    seconds: "ثوانٍ",
    eventErrors: "أخطاء النظام · آخر 24 ساعة",
    startup: "برامج بدء التشغيل",
    unavailableWindows: "يتطلب بيانات Windows",
    privacy: "محفوظة محليًا على هذا الجهاز",
    language: "التبديل إلى الإنجليزية",
    themeLight: "التبديل للوضع الفاتح",
    themeDark: "التبديل للوضع الداكن",
    provider: "مزوّد الذكاء",
    available: "متاح",
    unconfigured: "يتطلب الإعداد",
    unavailableProvider: "غير متاح",
    degraded: "أداء محدود",
    unknownProvider: "لم يُفحص",
    configure: "إعداد الذكاء الاصطناعي",
    noProvider: "اختر مزوّدًا من الإعدادات",
    chatEmpty: "محادثتك القادمة تبدأ من هنا.",
    thinking: "NEXA يفكر…",
    recentReply: "آخر رد",
    refreshError: "تعذّر تحديث بيانات المراقبة.",
    stale: "قد تكون القراءة قديمة",
    justNow: "الآن",
    minutesAgo: "دقيقة مضت",
    simulation: "أدوات اختبار التشخيص",
    simulationNote: "لا تظهر سيناريوهات المحاكاة في بطاقات القياسات الحقيقية.",
    simulate: "تشغيل سيناريو محاكاة",
    high_ram: "ذاكرة مرتفعة",
    high_cpu: "معالج مرتفع",
    low_disk: "مساحة منخفضة",
    network_offline: "انقطاع الشبكة",
    system_errors: "أخطاء النظام",
    healthyScenario: "نظام سليم",
    testLabel: "اختبار التشخيص",
    restore: "إظهار NEXA العائم",
    cpuHigh: "أعلى من الحد المحدد",
    ramHigh: "أعلى من الحد المحدد",
    diskLow: "أقل من حد المساحة الحرة",
    readingAge: "عمر القراءة",
  },
} as const;

export function effectiveProviderId(settings: AppSettings): string {
  return settings.aiMode === "local"
    ? "local-ollama"
    : settings.preferredProviderId;
}

export function realMetricHistory(
  snapshots: SystemSnapshot[],
): SystemSnapshot[] {
  return snapshots
    .filter(
      (s) => s.source === "real" && Number.isFinite(Date.parse(s.capturedAt)),
    )
    .sort((a, b) => Date.parse(a.capturedAt) - Date.parse(b.capturedAt));
}

export type MetricKind = "cpu" | "ram" | "disk" | "network" | "battery";
export function metricValue(
  snapshot: SystemSnapshot,
  kind: MetricKind,
): number | null {
  if (snapshot.source !== "real") return null;
  const value =
    kind === "cpu"
      ? snapshot.cpuUsagePct
      : kind === "ram"
        ? snapshot.ramUsagePct
        : kind === "disk"
          ? snapshot.diskTotalGb > 0
            ? snapshot.diskUsedPct
            : null
          : kind === "network"
            ? snapshot.networkConnected
              ? 100
              : 0
            : snapshot.batteryPresent
              ? snapshot.batteryPercent
              : null;
  return value !== null && Number.isFinite(value)
    ? Math.max(0, Math.min(100, value))
    : null;
}

export function chartPoints(
  snapshots: SystemSnapshot[],
  kind: MetricKind,
  width = 240,
  height = 64,
) {
  const real = realMetricHistory(snapshots);
  const start = real[0] ? Date.parse(real[0].capturedAt) : 0;
  const end = real.at(-1) ? Date.parse(real.at(-1)!.capturedAt) : start;
  return real.map((s) => {
    const value = metricValue(s, kind);
    return {
      x:
        end > start
          ? 4 +
            ((Date.parse(s.capturedAt) - start) / (end - start)) * (width - 8)
          : width / 2,
      y: value === null ? null : height - 4 - (value / 100) * (height - 8),
      value,
      id: s.id,
    };
  });
}
