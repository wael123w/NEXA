import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { SystemSnapshot } from '../shared/schemas';

const execFileAsync = promisify(execFile);

interface CpuTimes {
  idle: number;
  total: number;
}

function readCpuTimes(): CpuTimes {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    idle += cpu.times.idle;
    total +=
      cpu.times.user +
      cpu.times.nice +
      cpu.times.sys +
      cpu.times.idle +
      cpu.times.irq;
  }
  return { idle, total };
}

let prevCpuTimes: CpuTimes | null = null;

interface WindowsTelemetry {
  batteryPresent: boolean;
  batteryPercent: number | null;
  batteryCharging: boolean | null;
  criticalErrorsCount: number;
  startupAppsCount: number;
  topMemoryHint: string | null;
}

async function collectWindowsTelemetry(): Promise<WindowsTelemetry> {
  const unavailable: WindowsTelemetry = {
    batteryPresent: false,
    batteryPercent: null,
    batteryCharging: null,
    criticalErrorsCount: 0,
    startupAppsCount: 0,
    topMemoryHint: null,
  };
  if (process.platform !== 'win32') return unavailable;
  const script = `$b=Get-CimInstance Win32_Battery -ErrorAction SilentlyContinue | Select-Object -First 1 EstimatedChargeRemaining,BatteryStatus; $e=(Get-WinEvent -FilterHashtable @{LogName='System'; Level=1,2; StartTime=(Get-Date).AddHours(-24)} -ErrorAction SilentlyContinue | Measure-Object).Count; $s=(Get-CimInstance Win32_StartupCommand -ErrorAction SilentlyContinue | Measure-Object).Count; $p=Get-Process -ErrorAction SilentlyContinue | Sort-Object WorkingSet64 -Descending | Select-Object -First 1; [pscustomobject]@{batteryPresent=($null -ne $b); batteryPercent=if($b){$b.EstimatedChargeRemaining}else{$null}; batteryCharging=if($b){$b.BatteryStatus -eq 2}else{$null}; criticalErrorsCount=[int]$e; startupAppsCount=[int]$s; topMemoryHint=if($p){"$($p.ProcessName) ($([math]::Round($p.WorkingSet64/1MB)) MB)"}else{$null}} | ConvertTo-Json -Compress`;
  try {
    const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], { timeout: 5000, windowsHide: true, maxBuffer: 1024 * 1024 });
    const value = JSON.parse(stdout.trim()) as Record<string, unknown>;
    return {
      batteryPresent: Boolean(value.batteryPresent),
      batteryPercent: typeof value.batteryPercent === 'number' ? value.batteryPercent : null,
      batteryCharging: typeof value.batteryCharging === 'boolean' ? value.batteryCharging : null,
      criticalErrorsCount: Number(value.criticalErrorsCount ?? 0),
      startupAppsCount: Number(value.startupAppsCount ?? 0),
      topMemoryHint: typeof value.topMemoryHint === 'string' ? value.topMemoryHint : null,
    };
  } catch {
    return unavailable;
  }
}

export async function measureCpuUsagePct(): Promise<number> {
  const first = prevCpuTimes ?? readCpuTimes();
  if (!prevCpuTimes) {
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
  const second = readCpuTimes();
  prevCpuTimes = second;

  const idleDelta = Math.max(0, second.idle - first.idle);
  const totalDelta = Math.max(1, second.total - first.total);
  const busyPct = ((totalDelta - idleDelta) / totalDelta) * 100;
  return Number(Math.min(100, Math.max(0, busyPct)).toFixed(1));
}

export function measureDiskSpace(): { totalGb: number; freeGb: number; usedPct: number } {
  try {
    const targetPath = os.platform() === 'win32' ? process.env.SystemDrive || 'C:\\' : path.resolve('/');
    const stats = fs.statfsSync(targetPath);
    const totalBytes = Number(stats.blocks) * Number(stats.bsize);
    const freeBytes = Number(stats.bavail) * Number(stats.bsize);
    const totalGb = Number((totalBytes / 1024 ** 3).toFixed(2));
    const freeGb = Number((freeBytes / 1024 ** 3).toFixed(2));
    const usedPct = totalGb > 0 ? Number((((totalGb - freeGb) / totalGb) * 100).toFixed(1)) : 0;
    return { totalGb, freeGb, usedPct };
  } catch {
    return { totalGb: 0, freeGb: 0, usedPct: 0 };
  }
}

export function measureNetworkState(): { connected: boolean; interfaces: string[] } {
  const ifaces = os.networkInterfaces();
  const active: string[] = [];
  for (const [name, addrs] of Object.entries(ifaces)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (!addr.internal && (addr.family === 'IPv4' || addr.family === 'IPv6')) {
        active.push(`${name} (${addr.family})`);
        break;
      }
    }
  }
  return {
    connected: active.length > 0,
    interfaces: active,
  };
}

export async function collectRealSystemSnapshot(): Promise<SystemSnapshot> {
  const cpuUsagePct = await measureCpuUsagePct();
  const totalMemBytes = os.totalmem();
  const freeMemBytes = os.freemem();
  const usedMemBytes = Math.max(0, totalMemBytes - freeMemBytes);
  const ramTotalGb = Number((totalMemBytes / 1024 ** 3).toFixed(2));
  const ramUsedGb = Number((usedMemBytes / 1024 ** 3).toFixed(2));
  const ramUsagePct = Number(((usedMemBytes / Math.max(1, totalMemBytes)) * 100).toFixed(1));

  const disk = measureDiskSpace();
  const net = measureNetworkState();
  const cpus = os.cpus();
  const windows = await collectWindowsTelemetry();

  return {
    id: `real_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    source: 'real',
    scenarioName: null,
    capturedAt: new Date().toISOString(),
    platform: `${os.platform()} ${os.release()}`,
    hostname: os.hostname(),
    uptimeSeconds: Math.floor(os.uptime()),
    cpuUsagePct,
    cpuCores: cpus.length,
    ramTotalGb,
    ramUsedGb,
    ramUsagePct,
    diskTotalGb: disk.totalGb,
    diskFreeGb: disk.freeGb,
    diskUsedPct: disk.usedPct,
    networkConnected: net.connected,
    activeInterfaces: net.interfaces,
    batteryPresent: windows.batteryPresent,
    batteryPercent: windows.batteryPercent,
    batteryCharging: windows.batteryCharging,
    criticalErrorsCount: windows.criticalErrorsCount,
    startupAppsCount: windows.startupAppsCount,
    topMemoryHint: windows.topMemoryHint,
  };
}
