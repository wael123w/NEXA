import { useEffect, useRef, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  Bell,
  Check,
  ChevronDown,
  Clock3,
  Cpu,
  FlaskConical,
  Globe2,
  LayoutDashboard,
  Loader2,
  LockKeyhole,
  MessageSquare,
  Monitor,
  Moon,
  RefreshCw,
  Send,
  Settings,
  ShieldCheck,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Sun,
  X,
} from "lucide-react";
import {
  DASHBOARD_COPY,
  effectiveProviderId,
  realMetricHistory,
  type MetricKind,
} from "../shared/dashboard";
import { getCopy } from "../shared/i18n";
import type { SimulatedScenario } from "../shared/schemas";
import { useNexaStore } from "../store/useNexaStore";
import { Companion3D } from "./Companion3D";
import { MetricCard } from "./dashboard/MetricCard";
import "./dashboard/command-center.css";

interface CommandCenterProps {
  checking: boolean;
  onCheck: (scenario?: SimulatedScenario) => Promise<void>;
}

export function CommandCenter({ checking, onCheck }: CommandCenterProps) {
  const settings = useNexaStore((s) => s.settings);
  const providers = useNexaStore((s) => s.providers);
  const companionState = useNexaStore((s) => s.companionState);
  const realSnapshots = useNexaStore((s) => s.realSnapshots);
  const recentIssues = useNexaStore((s) => s.recentIssues);
  const notificationHistory = useNexaStore((s) => s.notificationHistory);
  const openIssues = useNexaStore((s) => s.openIssues);
  const refreshDashboard = useNexaStore((s) => s.refreshDashboard);
  const dashboardRefreshing = useNexaStore((s) => s.dashboardRefreshing);
  const dashboardError = useNexaStore((s) => s.dashboardError);
  const messages = useNexaStore((s) => s.messages);
  const chatBusy = useNexaStore((s) => s.chatBusy);
  const chatError = useNexaStore((s) => s.chatError);
  const fallbackNotice = useNexaStore((s) => s.fallbackNotice);
  const sendChatMessage = useNexaStore((s) => s.sendChatMessage);
  const setChatOpen = useNexaStore((s) => s.setChatOpen);
  const setSettingsOpen = useNexaStore((s) => s.setSettingsOpen);
  const updateSettings = useNexaStore((s) => s.updateSettings);
  const openProblemDetails = useNexaStore((s) => s.openProblemDetails);
  const dismissNotification = useNexaStore((s) => s.dismissNotification);
  const [input, setInput] = useState("");
  const [section, setSection] = useState("overview");
  const [activityTab, setActivityTab] = useState<"alerts" | "issues">("alerts");
  const [selectedScenario, setSelectedScenario] =
    useState<SimulatedScenario>("high_ram");
  const [now, setNow] = useState(Date.now());
  const inputRef = useRef<HTMLInputElement>(null);
  const t = DASHBOARD_COPY[settings.language];
  const common = getCopy(settings.language);
  const isAr = settings.language === "ar";
  const snapshots = realMetricHistory(realSnapshots);
  const snapshot = snapshots.at(-1);
  const provider = providers.find(
    (p) => p.id === effectiveProviderId(settings),
  );
  const providerStatus = provider?.status;
  const providerLabel =
    providerStatus === "available"
      ? t.available
      : providerStatus === "unconfigured"
        ? t.unconfigured
        : providerStatus === "unavailable"
          ? t.unavailableProvider
          : providerStatus === "degraded"
            ? t.degraded
            : t.unknownProvider;
  const realIssues = openIssues.filter((i) => i.source === "real");
  const lastReply = [...messages].reverse().find((m) => m.role === "assistant");
  const ageSeconds = snapshot
    ? Math.max(0, (now - Date.parse(snapshot.capturedAt)) / 1000)
    : null;
  const stale =
    ageSeconds !== null &&
    ageSeconds > Math.max(120, settings.monitoringIntervalSeconds * 2);
  const formatNumber = (v: number) =>
    new Intl.NumberFormat(settings.language, {
      maximumFractionDigits: 1,
    }).format(v);
  const formatTime = (value: string) =>
    new Intl.DateTimeFormat(settings.language, {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).format(new Date(value));
  const formatDateTime = (value: string) =>
    new Intl.DateTimeFormat(settings.language, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(value));
  const ageLabel =
    ageSeconds === null
      ? t.noData
      : ageSeconds < 60
        ? t.justNow
        : `${formatNumber(Math.floor(ageSeconds / 60))} ${t.minutesAgo}`;

  useEffect(() => {
    void refreshDashboard();
    const interval = window.setInterval(() => {
      setNow(Date.now());
      if (document.visibilityState === "visible") void refreshDashboard();
    }, 15000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        setNow(Date.now());
        void refreshDashboard();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [refreshDashboard]);

  const navigate = (target: string) => {
    setSection(target);
    document
      .getElementById(`cc-${target}`)
      ?.scrollIntoView({
        behavior: settings.animationsEnabled ? "smooth" : "auto",
        block: "start",
      });
  };
  const openRealDetails = (id: string) => {
    const issue = openIssues.find(
      (item) => item.id === id && item.source === "real",
    );
    if (issue) openProblemDetails(id);
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const message = input.trim();
    if (!message || chatBusy || checking) return;
    setInput("");
    if (
      [
        "check computer",
        "check my computer",
        "افحص الكمبيوتر",
        "فحص الكمبيوتر",
      ].includes(message.toLowerCase())
    ) {
      await onCheck();
    } else {
      await sendChatMessage({
        message,
        highThinking: settings.highThinkingEnabled,
      });
      if (useNexaStore.getState().chatError) setInput(message);
    }
  };
  const navItems = [
    {
      id: "overview",
      label: t.overview,
      Icon: LayoutDashboard,
      action: () => navigate("overview"),
    },
    {
      id: "monitor",
      label: t.monitor,
      Icon: Activity,
      action: () => navigate("monitor"),
    },
    {
      id: "assistant",
      label: t.assistant,
      Icon: MessageSquare,
      action: () => setChatOpen(true),
    },
    {
      id: "diagnostics",
      label: t.diagnostics,
      Icon: Stethoscope,
      action: () => void onCheck(),
    },
    {
      id: "activity",
      label: t.activity,
      Icon: Bell,
      action: () => navigate("activity"),
    },
  ];
  const statusTitle = !snapshot
    ? t.unknownHealth
    : realIssues.length
      ? t.attention
      : t.healthy;
  const kinds: MetricKind[] = ["cpu", "ram", "disk", "network", "battery"];

  return (
    <div
      className="cc-shell"
      data-testid="command-center"
      data-theme={settings.theme}
    >
      <aside
        className="cc-sidebar"
        aria-label={isAr ? "التنقل الرئيسي" : "Main navigation"}
      >
        <button
          className="cc-brand-icon"
          title={t.overview}
          aria-label={t.overview}
          onClick={() => navigate("overview")}
        >
          <span className="cc-n-mark" aria-hidden="true">
            N
          </span>
        </button>
        <nav className="cc-side-nav">
          {navItems.map(({ id, label, Icon, action }) => (
            <button
              key={id}
              type="button"
              onClick={action}
              className={`cc-nav-item ${section === id ? "is-active" : ""}`}
              aria-label={label}
              title={label}
              aria-current={section === id ? "location" : undefined}
              data-testid={`nav-${id}`}
            >
              <Icon size={21} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="cc-side-bottom">
          <span className="cc-rail-line" />
          <button
            className="cc-nav-item"
            aria-label={t.settings}
            title={t.settings}
            onClick={() => setSettingsOpen(true)}
          >
            <Settings size={21} />
            <span>{t.settings}</span>
          </button>
          <span className="cc-side-version" dir="ltr">
            NEXA
          </span>
        </div>
      </aside>
      <div className="cc-workspace">
        <header className="cc-topbar">
          <div className="cc-wordmark">
            <span>
              NEXA<span className="cc-wordmark-dot">.</span>
            </span>
            <small>{t.commandCenter}</small>
          </div>
          <div className="cc-top-actions">
            <button
              type="button"
              className={`cc-provider ${providerStatus === "available" ? "is-available" : ""}`}
              onClick={() => setSettingsOpen(true)}
              title={provider?.details ?? t.noProvider}
              data-testid="provider-status"
            >
              <span className="cc-provider-dot" />
              <span className="cc-provider-copy">
                <strong>{providerLabel}</strong>
                <small>{provider?.name ?? t.noProvider}</small>
              </span>
              <ChevronDown size={13} />
            </button>
            <span className="cc-top-divider" />
            <button
              type="button"
              className="cc-icon-button"
              title={t.language}
              aria-label={t.language}
              onClick={() =>
                void updateSettings({ language: isAr ? "en" : "ar" })
              }
              data-testid="language-toggle"
            >
              <Globe2 size={18} />
              <span className="cc-lang-code">{isAr ? "EN" : "ع"}</span>
            </button>
            <button
              type="button"
              className="cc-icon-button"
              aria-label={
                settings.theme === "dark" ? t.themeLight : t.themeDark
              }
              title={settings.theme === "dark" ? t.themeLight : t.themeDark}
              onClick={() =>
                void updateSettings({
                  theme: settings.theme === "dark" ? "light" : "dark",
                })
              }
              data-testid="theme-toggle"
            >
              {settings.theme === "dark" ? (
                <Sun size={19} />
              ) : (
                <Moon size={19} />
              )}
            </button>
            <button
              type="button"
              className="cc-icon-button cc-settings-button"
              aria-label={t.settings}
              title={t.settings}
              onClick={() => setSettingsOpen(true)}
              data-testid="top-settings"
            >
              <Settings size={19} />
            </button>
          </div>
        </header>
        <div className="cc-content">
          <section className="cc-overview-row" id="cc-overview">
            <div className="cc-hero cc-glass">
              <div className="cc-hero-glow" aria-hidden="true" />
              <div className="cc-hero-copy">
                <p className="cc-eyebrow">
                  <span className="cc-mini-line" />
                  {t.greeting}
                </p>
                <h1>
                  {t.heroTitle}
                  <br />
                  <span>{t.heroAccent}</span>
                </h1>
                <p className="cc-hero-description">{t.heroDescription}</p>
                <div className="cc-hero-state">
                  <Sparkles size={13} />
                  <span>
                    {settings.characterName} · {common.states[companionState]}
                  </span>
                  <span className="cc-state-divider">/</span>
                  <span>{t.localData}</span>
                </div>
              </div>
              <div
                className="cc-character"
                role="img"
                aria-label={
                  isAr ? "شخصية NEXA ثلاثية الأبعاد" : "NEXA 3D companion"
                }
              >
                <div className="cc-character-orbit cc-orbit-one" />
                <div className="cc-character-orbit cc-orbit-two" />
                <div className="cc-character-render">
                  <Companion3D
                    state={companionState}
                    size={270}
                    accentColor="#7d78ff"
                    animationsEnabled={settings.animationsEnabled}
                  />
                </div>
                <div className="cc-character-floor" />
                <span className="cc-character-badge">
                  <span className="cc-tiny-dot" />
                  NEXA <span>3D</span>
                </span>
              </div>
              <div className="cc-composer-area">
                <form
                  className="cc-composer"
                  onSubmit={(event) => void submit(event)}
                  data-testid="dashboard-chat-form"
                >
                  <span className="cc-composer-spark">
                    <Sparkles size={17} />
                  </span>
                  <input
                    ref={inputRef}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    maxLength={8000}
                    placeholder={t.askPlaceholder}
                    aria-label={t.askPlaceholder}
                    data-testid="dashboard-chat-input"
                  />
                  <button
                    type="submit"
                    aria-label={t.send}
                    disabled={!input.trim() || chatBusy || checking}
                    data-testid="dashboard-chat-send"
                  >
                    {chatBusy ? (
                      <Loader2 size={17} className="cc-spin" />
                    ) : (
                      <Send size={17} />
                    )}
                  </button>
                </form>
                {chatBusy ? (
                  <p role="status" className="cc-chat-preview">
                    <Loader2 size={12} className="cc-spin" />
                    {t.thinking}
                  </p>
                ) : lastReply ? (
                  <button
                    className="cc-chat-preview cc-reply"
                    onClick={() => setChatOpen(true)}
                  >
                    <span>{t.recentReply}:</span>
                    <span className="cc-reply-text">{lastReply.content}</span>
                    <ArrowUpRight size={13} />
                  </button>
                ) : (
                  <p className="cc-chat-preview">
                    <LockKeyhole size={12} />
                    {settings.saveConversationHistory ? t.privacy : t.chatEmpty}
                  </p>
                )}
                {chatError && (
                  <p role="alert" className="cc-inline-error">
                    {chatError}
                  </p>
                )}
                {fallbackNotice && (
                  <p className="cc-inline-notice">{fallbackNotice}</p>
                )}
              </div>
            </div>
            <section
              className={`cc-health cc-glass ${realIssues.length ? "cc-health-warning" : ""}`}
              aria-label={t.deviceHealth}
              data-testid="computer-health"
            >
              <div className="cc-card-heading">
                <h2>{t.deviceHealth}</h2>
                <span className="cc-caption">{snapshot ? ageLabel : "—"}</span>
              </div>
              <div className="cc-health-emblem">
                {realIssues.length ? (
                  <ShieldAlert size={32} />
                ) : (
                  <ShieldCheck size={32} />
                )}
                <span className="cc-health-ring" />
              </div>
              <h3>{statusTitle}</h3>
              <p>
                {realIssues.length
                  ? `${formatNumber(realIssues.length)} ${t.issueCount}`
                  : t.healthyHint}
              </p>
              <div className="cc-health-status">
                <span
                  className={`cc-tiny-dot ${!snapshot || stale ? "cc-dot-muted" : ""}`}
                />
                <span>{stale ? t.stale : t.monitored}</span>
              </div>
              <button
                type="button"
                className="cc-button cc-button-ghost"
                disabled={checking}
                onClick={() =>
                  realIssues.length
                    ? openRealDetails(realIssues[0].id)
                    : void onCheck()
                }
                data-testid="health-details"
              >
                {t.viewDiagnostics}
                <ArrowUpRight size={15} />
              </button>
              {snapshot?.windowsTelemetryAvailable === false && (
                <p className="cc-health-footnote">{t.windowsUnavailable}</p>
              )}
            </section>
          </section>
          <nav className="cc-shortcuts" aria-label="Desktop tray actions">
            <button
              type="button"
              disabled={checking}
              onClick={() => void onCheck()}
              className="cc-shortcut cc-shortcut-blue"
              data-testid="shortcut-check"
            >
              <span className="cc-shortcut-icon">
                {checking ? (
                  <Loader2 size={21} className="cc-spin" />
                ) : (
                  <Activity size={21} />
                )}
              </span>
              <span>
                <strong>{checking ? t.checking : t.scan}</strong>
                <small>{t.scanHint}</small>
              </span>
              <ArrowUpRight size={17} className="cc-shortcut-arrow" />
            </button>
            <button
              type="button"
              disabled={checking}
              onClick={() => void onCheck()}
              className="cc-shortcut cc-shortcut-purple"
              data-testid="shortcut-diagnostics"
            >
              <span className="cc-shortcut-icon">
                <Stethoscope size={21} />
              </span>
              <span>
                <strong>{t.troubleshoot}</strong>
                <small>{t.troubleshootHint}</small>
              </span>
              <ArrowUpRight size={17} className="cc-shortcut-arrow" />
            </button>
            <button
              type="button"
              onClick={() => setChatOpen(true)}
              className="cc-shortcut cc-shortcut-cyan"
              data-testid="shortcut-chat"
            >
              <span className="cc-shortcut-icon">
                <MessageSquare size={21} />
              </span>
              <span>
                <strong>{t.chat}</strong>
                <small>{t.chatHint}</small>
              </span>
              <ArrowUpRight size={17} className="cc-shortcut-arrow" />
            </button>
          </nav>
          <section
            id="cc-monitor"
            className="cc-monitor-section"
            aria-label={t.monitor}
          >
            <div className="cc-section-title">
              <div>
                <h2>{t.liveMetrics}</h2>
                <p>{t.metricsDescription}</p>
              </div>
              <div className="cc-reading-actions">
                <span className="cc-caption cc-last-reading">
                  <Clock3 size={12} />
                  {t.lastReading}{" "}
                  <bdi>{snapshot ? formatTime(snapshot.capturedAt) : "—"}</bdi>
                </span>
                <button
                  className="cc-icon-button"
                  title={t.refresh}
                  aria-label={t.refresh}
                  onClick={() => void refreshDashboard()}
                  disabled={dashboardRefreshing}
                  data-testid="refresh-dashboard"
                >
                  <RefreshCw
                    size={16}
                    className={dashboardRefreshing ? "cc-spin" : ""}
                  />
                </button>
              </div>
            </div>
            {dashboardError && (
              <div role="alert" className="cc-inline-error">
                {t.refreshError}{" "}
                <button onClick={() => void refreshDashboard()}>
                  {t.refresh}
                </button>
              </div>
            )}
            <div className="cc-metric-grid">
              {kinds.map((kind) => (
                <MetricCard
                  key={kind}
                  kind={kind}
                  snapshots={snapshots}
                  language={settings.language}
                  warning={Boolean(
                    snapshot &&
                    (kind === "cpu"
                      ? snapshot.cpuUsagePct >= settings.cpuThresholdPct
                      : kind === "ram"
                        ? snapshot.ramUsagePct >= settings.ramThresholdPct
                        : kind === "disk"
                          ? snapshot.diskTotalGb > 0 &&
                            snapshot.diskFreeGb < settings.diskFreeThresholdGb
                          : kind === "network"
                            ? !snapshot.networkConnected
                            : false),
                  )}
                />
              ))}
            </div>
          </section>
          <div className="cc-bottom-row">
            <section
              className="cc-activity cc-glass"
              id="cc-activity"
              aria-label={t.recentActivity}
            >
              <div className="cc-card-heading">
                <div>
                  <h2>{t.recentActivity}</h2>
                  <p>{t.recentDescription}</p>
                </div>
                <Bell size={17} className="cc-muted-icon" />
              </div>
              <div
                className="cc-tabs"
                role="tablist"
                aria-label={t.recentActivity}
              >
                {(["alerts", "issues"] as const).map((tab) => (
                  <button
                    role="tab"
                    id={`cc-tab-${tab}`}
                    aria-controls={`cc-panel-${tab}`}
                    aria-selected={activityTab === tab}
                    className={activityTab === tab ? "is-active" : ""}
                    key={tab}
                    onClick={() => setActivityTab(tab)}
                    data-testid={`activity-${tab}`}
                  >
                    {t[tab]}
                    <span>
                      {tab === "alerts"
                        ? notificationHistory.length
                        : recentIssues.length}
                    </span>
                  </button>
                ))}
              </div>
              <div
                className="cc-activity-list"
                role="tabpanel"
                id={`cc-panel-${activityTab}`}
                aria-labelledby={`cc-tab-${activityTab}`}
              >
                {activityTab === "alerts" &&
                  (notificationHistory.length ? (
                    notificationHistory.slice(0, 4).map((notice) => {
                      const isOpen = realIssues.some(
                        (i) => i.id === notice.issueId,
                      );
                      return (
                        <article key={notice.id} className="cc-event">
                          <span
                            className={`cc-event-icon ${notice.severity === "critical" ? "cc-event-critical" : "cc-event-warning"}`}
                          >
                            <Bell size={16} />
                          </span>
                          <div className="cc-event-copy">
                            <strong>
                              {isAr ? notice.titleAr : notice.title}
                            </strong>
                            <p>{isAr ? notice.bodyAr : notice.body}</p>
                            <small>
                              <bdi>{formatDateTime(notice.createdAt)}</bdi> ·{" "}
                              {notice.dismissedAt ? t.dismissed : t.open}
                            </small>
                          </div>
                          <div className="cc-event-actions">
                            {isOpen && (
                              <button
                                className="cc-icon-button"
                                aria-label={t.viewDetails}
                                title={t.viewDetails}
                                onClick={() => openRealDetails(notice.issueId)}
                              >
                                <ArrowUpRight size={16} />
                              </button>
                            )}
                            {!notice.dismissedAt && (
                              <button
                                className="cc-icon-button"
                                aria-label={t.dismiss}
                                title={t.dismiss}
                                onClick={() =>
                                  void dismissNotification(notice.id)
                                    .then(refreshDashboard)
                                    .catch(() =>
                                      useNexaStore.setState({
                                        operationError: t.refreshError,
                                      }),
                                    )
                                }
                              >
                                <X size={14} />
                              </button>
                            )}
                          </div>
                        </article>
                      );
                    })
                  ) : (
                    <div className="cc-empty-state">
                      <span>
                        <Bell size={22} />
                      </span>
                      <strong>{t.noAlerts}</strong>
                      <p>{t.emptyAlerts}</p>
                    </div>
                  ))}
                {activityTab === "issues" &&
                  (recentIssues.length ? (
                    recentIssues.slice(0, 4).map((issue) => (
                      <article key={issue.id} className="cc-event">
                        <span
                          className={`cc-event-icon ${issue.status === "resolved" ? "cc-event-ok" : "cc-event-warning"}`}
                        >
                          {issue.status === "resolved" ? (
                            <Check size={16} />
                          ) : (
                            <Stethoscope size={16} />
                          )}
                        </span>
                        <div className="cc-event-copy">
                          <strong>{isAr ? issue.titleAr : issue.title}</strong>
                          <p>{isAr ? issue.evidenceAr : issue.evidence}</p>
                          <small>
                            <bdi>{formatDateTime(issue.detectedAt)}</bdi> ·{" "}
                            {issue.status === "resolved"
                              ? t.resolved
                              : issue.status === "dismissed"
                                ? t.dismissed
                                : t.open}
                          </small>
                        </div>
                        {issue.status === "open" && (
                          <button
                            className="cc-icon-button"
                            aria-label={t.viewDetails}
                            title={t.viewDetails}
                            onClick={() => openRealDetails(issue.id)}
                          >
                            <ArrowUpRight size={16} />
                          </button>
                        )}
                      </article>
                    ))
                  ) : (
                    <div className="cc-empty-state">
                      <span>
                        <ShieldCheck size={22} />
                      </span>
                      <strong>{t.noIssues}</strong>
                      <p>{t.emptyIssues}</p>
                    </div>
                  ))}
              </div>
            </section>
            <section className="cc-device cc-glass" aria-label={t.device}>
              <div className="cc-card-heading">
                <h2>{t.device}</h2>
                <Monitor size={18} className="cc-muted-icon" />
              </div>
              <div className="cc-device-identity">
                <span className="cc-device-symbol">
                  <Cpu size={23} />
                </span>
                <div>
                  <strong>
                    <bdi>{snapshot?.hostname ?? t.collecting}</bdi>
                  </strong>
                  <small>
                    <bdi>{snapshot?.platform ?? t.unavailable}</bdi>
                  </small>
                </div>
              </div>
              <dl className="cc-device-data">
                <div>
                  <dt>{t.uptime}</dt>
                  <dd>
                    <bdi>
                      {snapshot
                        ? `${Math.floor(snapshot.uptimeSeconds / 3600)}h ${Math.floor((snapshot.uptimeSeconds % 3600) / 60)}m`
                        : "—"}
                    </bdi>
                  </dd>
                </div>
                <div>
                  <dt>{t.interval}</dt>
                  <dd>
                    <bdi>
                      {formatNumber(settings.monitoringIntervalSeconds)}{" "}
                      {t.seconds}
                    </bdi>
                  </dd>
                </div>
                <div>
                  <dt>{t.eventErrors}</dt>
                  <dd
                    title={
                      snapshot?.criticalErrorsCount == null
                        ? t.unavailableWindows
                        : undefined
                    }
                  >
                    <bdi>
                      {snapshot?.criticalErrorsCount == null
                        ? "—"
                        : formatNumber(snapshot.criticalErrorsCount)}
                    </bdi>
                  </dd>
                </div>
                <div>
                  <dt>{t.startup}</dt>
                  <dd
                    title={
                      snapshot?.startupAppsCount == null
                        ? t.unavailableWindows
                        : undefined
                    }
                  >
                    <bdi>
                      {snapshot?.startupAppsCount == null
                        ? "—"
                        : formatNumber(snapshot.startupAppsCount)}
                    </bdi>
                  </dd>
                </div>
              </dl>
              <div className="cc-device-footer">
                <LockKeyhole size={13} />
                <span>{t.privacy}</span>
              </div>
            </section>
          </div>
          <footer className="cc-footer">
            <span>
              <span className="cc-tiny-dot" />
              {t.realReadings}
            </span>
            <span>
              NEXA <span className="cc-footer-dot">/</span> {t.commandCenter}
            </span>
          </footer>
          <details className="cc-test-tools">
            <summary>
              <FlaskConical size={14} />
              {t.simulation}
              <ChevronDown size={14} />
            </summary>
            <p>{t.simulationNote}</p>
            <div>
              <label className="sr-only" htmlFor="sim-scenario-select">
                {t.testLabel}
              </label>
              <select
                id="sim-scenario-select"
                aria-label={t.testLabel}
                value={selectedScenario}
                onChange={(e) =>
                  setSelectedScenario(e.target.value as SimulatedScenario)
                }
              >
                {(
                  [
                    "high_ram",
                    "high_cpu",
                    "low_disk",
                    "network_offline",
                    "system_errors",
                    "healthy",
                  ] as const
                ).map((scenario) => (
                  <option key={scenario} value={scenario}>
                    {scenario === "healthy" ? t.healthyScenario : t[scenario]}
                  </option>
                ))}
              </select>
              <button
                className="cc-button cc-button-ghost"
                disabled={checking}
                onClick={() => void onCheck(selectedScenario)}
              >
                {t.simulate}
              </button>
              {!settings.showFloatingCharacter && (
                <button
                  className="cc-button cc-button-ghost"
                  onClick={() =>
                    void updateSettings({ showFloatingCharacter: true })
                  }
                >
                  {t.restore}
                </button>
              )}
            </div>
          </details>
        </div>
      </div>
    </div>
  );
}
