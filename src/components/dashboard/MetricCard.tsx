import {
  Battery,
  BatteryCharging,
  Cpu,
  HardDrive,
  MemoryStick,
  Network,
} from "lucide-react";
import {
  chartPoints,
  DASHBOARD_COPY,
  metricValue,
  type MetricKind,
} from "../../shared/dashboard";
import type { Language, SystemSnapshot } from "../../shared/schemas";

interface MetricCardProps {
  kind: MetricKind;
  snapshots: SystemSnapshot[];
  language: Language;
  warning?: boolean;
}

const ICONS = {
  cpu: Cpu,
  ram: MemoryStick,
  disk: HardDrive,
  network: Network,
  battery: Battery,
};

export function MetricCard({
  kind,
  snapshots,
  language,
  warning = false,
}: MetricCardProps) {
  const t = DASHBOARD_COPY[language];
  const snapshot = snapshots.at(-1);
  const value = snapshot ? metricValue(snapshot, kind) : null;
  const points = chartPoints(snapshots, kind);
  const availablePoints = points.filter((p) => p.y !== null);
  const segments: string[] = [];
  let current = "";
  points.forEach((p) => {
    if (p.y === null) {
      if (current) segments.push(current);
      current = "";
    } else
      current += `${current ? " L" : "M"}${p.x.toFixed(2)},${p.y.toFixed(2)}`;
  });
  if (current) segments.push(current);
  const Icon =
    kind === "battery" && snapshot?.batteryCharging
      ? BatteryCharging
      : ICONS[kind];
  const hint = t[`${kind}Hint`];
  const number = (v: number) =>
    new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(v);
  let secondary = t.noData as string;
  if (snapshot) {
    if (kind === "cpu") secondary = `${number(snapshot.cpuCores)} ${t.cores}`;
    if (kind === "ram")
      secondary = `${number(snapshot.ramUsedGb)} / ${number(snapshot.ramTotalGb)} GB`;
    if (kind === "disk")
      secondary =
        snapshot.diskTotalGb > 0
          ? `${number(snapshot.diskFreeGb)} GB ${t.free}`
          : t.unavailable;
    if (kind === "network")
      secondary = snapshot.activeInterfaces.join(", ") || t.disconnected;
    if (kind === "battery")
      secondary = !snapshot.batteryPresent
        ? snapshot.windowsTelemetryAvailable
          ? t.noBattery
          : t.batteryUnavailable
        : snapshot.batteryCharging === true
          ? t.charging
          : snapshot.batteryCharging === false
            ? t.onBattery
            : t.batteryUnknown;
  }
  const headline =
    kind === "network" && snapshot
      ? snapshot.networkConnected
        ? t.connected
        : t.disconnected
      : value === null
        ? "—"
        : number(value);

  return (
    <article
      className={`cc-metric cc-glass cc-metric-${kind} ${warning ? "cc-metric-warning" : ""}`}
      data-testid={`metric-${kind}`}
    >
      <div className="cc-metric-top">
        <span className="cc-metric-icon">
          <Icon size={18} aria-hidden="true" />
        </span>
        <span className="cc-metric-label" dir="ltr">
          {t[kind]}
        </span>
        <span
          className={`cc-tiny-dot ${value === null ? "cc-dot-muted" : ""}`}
          title={value === null ? t.unavailable : t.realReadings}
        />
      </div>
      <p className="cc-metric-hint">{hint}</p>
      <div
        className={`cc-metric-value ${kind === "network" ? "cc-word-value" : ""}`}
        data-testid={`metric-value-${kind}`}
      >
        <bdi>{headline}</bdi>
        {value !== null && kind !== "network" && <span>%</span>}
      </div>
      <p className="cc-metric-secondary" title={secondary}>
        <bdi>{secondary}</bdi>
      </p>
      <div
        className="cc-chart"
        aria-label={`${hint} — ${t.session}`}
        role="img"
        data-testid={`chart-${kind}`}
      >
        {availablePoints.length ? (
          <svg
            viewBox="0 0 240 64"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient
                id={`metric-fill-${kind}`}
                x1="0"
                x2="0"
                y1="0"
                y2="1"
              >
                <stop offset="0" stopColor="currentColor" stopOpacity=".18" />
                <stop offset="1" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d="M0 60 H240 M0 32 H240 M0 4 H240"
              className="cc-chart-grid"
            />
            {segments.map((d, i) => (
              <path
                key={i}
                d={d}
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ))}
            {availablePoints.length === points.length &&
              availablePoints.length > 1 && (
                <path
                  d={`${segments[0]} L${availablePoints.at(-1)!.x},64 L${availablePoints[0].x},64 Z`}
                  fill={`url(#metric-fill-${kind})`}
                />
              )}
            {availablePoints.length === 1 && (
              <circle
                cx={availablePoints[0].x}
                cy={availablePoints[0].y!}
                r="3"
                fill="currentColor"
              />
            )}
          </svg>
        ) : (
          <div className="cc-chart-empty">
            <span>—</span>
            <small>{snapshot && value === null ? t.unavailable : t.collecting}</small>
          </div>
        )}
      </div>
      <footer className="cc-metric-footer">
        <span>{kind === "network" ? t.networkNote : t.session}</span>
        <bdi>
          {availablePoints.length} {t.readings}
        </bdi>
      </footer>
    </article>
  );
}
