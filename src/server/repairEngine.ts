import dns from 'node:dns/promises';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { getRepairById } from '../shared/repairCatalog';
import type { RepairHistoryRecord } from '../shared/schemas';
import type { NexaDatabase } from './db';
import { collectRealSystemSnapshot, measureDiskSpace, measureNetworkState } from './systemMonitor';

const execFileAsync = promisify(execFile);

export interface SafeRepairResult {
  record: RepairHistoryRecord;
  details: Record<string, unknown>;
}

/** Allowlisted, bounded repairs. Nothing executes without the explicit approval boolean. */
export async function executeApprovedRepair(
  db: NexaDatabase,
  repairId: string,
  issueId: string | null,
  approved: boolean,
): Promise<SafeRepairResult> {
  const catalogItem = getRepairById(repairId);
  if (!catalogItem) throw new Error(`Repair ID "${repairId}" is not in the allowlisted safe repair catalog.`);

  if (!approved) {
    const cancelledRecord = db.addRepairHistory({
      repairId,
      issueId,
      approvedByUser: false,
      status: 'cancelled',
      summary: `User cancelled "${catalogItem.name}".`,
      verifiedOutcome: 'No system changes were made.',
    });
    return { record: cancelledRecord, details: { cancelled: true } };
  }

  switch (repairId) {
    case 'inspect_memory_processes': {
      const snapshot = await collectRealSystemSnapshot();
      const runtime = process.memoryUsage();
      const summary = `Inspected real system RAM (${snapshot.ramUsedGb} GB / ${snapshot.ramTotalGb} GB, ${snapshot.ramUsagePct}%). ${snapshot.topMemoryHint ? `Highest observed Windows process: ${snapshot.topMemoryHint}.` : 'Windows process telemetry is unavailable.'}`;
      const verifiedOutcome = `NEXA service heap: ${(runtime.heapUsed / 1024 / 1024).toFixed(1)} MB. No other application was terminated and no system memory setting was changed. The health alert remains open until a later measurement verifies recovery.`;
      const record = db.addRepairHistory({ repairId, issueId, approvedByUser: true, status: 'completed', summary, verifiedOutcome });
      return { record, details: { ramUsagePct: snapshot.ramUsagePct, topMemoryHint: snapshot.topMemoryHint, serviceHeapBytes: runtime.heapUsed } };
    }

    case 'inspect_cpu_startup': {
      const snapshot = await collectRealSystemSnapshot();
      const cpus = os.cpus().map((cpu, index) => ({ core: index, model: cpu.model, speedMhz: cpu.speed }));
      const startupCount = snapshot.startupAppsCount;
      const summary = `Read actual CPU telemetry (${snapshot.cpuUsagePct}% across ${cpus.length} logical cores) and Windows startup entries (${startupCount === null ? 'unavailable' : startupCount}).`;
      const verifiedOutcome = 'Read-only audit: no process, startup entry, registry key, or Windows setting was changed. The issue is not marked resolved by this inspection.';
      const record = db.addRepairHistory({ repairId, issueId, approvedByUser: true, status: 'completed', summary, verifiedOutcome });
      return { record, details: { cpuUsagePct: snapshot.cpuUsagePct, cores: cpus, startupAppsCount: startupCount, windowsTelemetryAvailable: snapshot.windowsTelemetryAvailable } };
    }

    case 'preview_disk_cleanup': {
      const dataRoot = path.resolve(process.env.NEXA_DATA_DIR ?? path.resolve(process.cwd(), 'data'));
      const cacheDir = path.resolve(dataRoot, 'temp_cache');
      const previewFiles: Array<{ name: string; sizeBytes: number; modifiedAt: string }> = [];
      const deletedFiles: string[] = [];
      const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
      if (fs.existsSync(cacheDir)) {
        const rootReal = fs.realpathSync(dataRoot);
        const cacheReal = fs.realpathSync(cacheDir);
        if (!cacheReal.startsWith(rootReal + path.sep)) throw new Error('Refusing to access a cache folder outside the NEXA data directory.');
        for (const entry of fs.readdirSync(cacheReal, { withFileTypes: true })) {
          if (!entry.isFile() || !/^nexa-diagnostic-[a-zA-Z0-9_-]+\.log$/.test(entry.name)) continue;
          const file = path.join(cacheReal, entry.name);
          const stat = fs.statSync(file);
          if (stat.mtimeMs > cutoff) continue;
          previewFiles.push({ name: entry.name, sizeBytes: stat.size, modifiedAt: stat.mtime.toISOString() });
        }
        // This allowlisted action removes only stale diagnostic logs owned by NEXA; it never enumerates user folders.
        for (const item of previewFiles) {
          const target = path.join(cacheReal, item.name);
          const current = fs.lstatSync(target);
          if (!current.isFile() || current.isSymbolicLink() || current.mtimeMs > cutoff) continue;
          fs.unlinkSync(target);
          deletedFiles.push(item.name);
        }
      }
      const diskAfter = measureDiskSpace();
      const freedBytes = previewFiles.filter((item) => deletedFiles.includes(item.name)).reduce((total, item) => total + item.sizeBytes, 0);
      const summary = `Removed ${deletedFiles.length} NEXA diagnostic log file(s) older than 7 days (${(freedBytes / 1024).toFixed(1)} KB). No personal files or Windows temp folders were accessed.`;
      const verifiedOutcome = `Disk free space after the approved NEXA-only cleanup: ${diskAfter.freeGb} GB of ${diskAfter.totalGb} GB. The alert will be resolved only after a later system check confirms that its threshold is no longer breached.`;
      const record = db.addRepairHistory({ repairId, issueId, approvedByUser: true, status: 'completed', summary, verifiedOutcome });
      return { record, details: { deletedFiles, freedBytes, diskAfter } };
    }

    case 'network_connectivity_probe': {
      const net = measureNetworkState();
      let dnsOk = false;
      let resolvedHost = '';
      let dnsFlush: { attempted: boolean; ok: boolean; output?: string; error?: string } = { attempted: false, ok: false };
      if (process.platform === 'win32') {
        dnsFlush = { attempted: true, ok: false };
        try {
          const { stdout, stderr } = await execFileAsync('ipconfig.exe', ['/flushdns'], { timeout: 8000, windowsHide: true, maxBuffer: 64 * 1024 });
          dnsFlush = { attempted: true, ok: true, output: `${stdout} ${stderr}`.trim().slice(0, 500) };
        } catch (error) {
          dnsFlush = { attempted: true, ok: false, error: error instanceof Error ? error.message.slice(0, 200) : String(error) };
        }
      }
      try {
        const result = await dns.lookup('example.com');
        dnsOk = Boolean(result.address);
        resolvedHost = result.address;
      } catch { dnsOk = false; }
      const summary = process.platform === 'win32'
        ? `Checked ${net.interfaces.length} non-loopback interface(s), flushed the Windows DNS resolver cache after approval, and tested DNS lookup.`
        : `Checked ${net.interfaces.length} non-loopback interface(s) and tested DNS lookup; Windows DNS cache repair is unavailable on this platform.`;
      const verifiedOutcome = `Interface address detected: ${net.connected ? 'yes' : 'no'} (${net.interfaces.join(', ') || 'none'}). DNS lookup: ${dnsOk ? `success (${resolvedHost})` : 'failed'}. DNS cache flush: ${dnsFlush.attempted ? (dnsFlush.ok ? 'succeeded' : `failed (${dnsFlush.error ?? 'unknown error'})`) : 'not applicable'}. This does not prove full Internet reachability or resolve an unplugged network.`;
      const record = db.addRepairHistory({ repairId, issueId, approvedByUser: true, status: dnsFlush.attempted && !dnsFlush.ok ? 'failed' : 'completed', summary, verifiedOutcome });
      return { record, details: { network: net, dnsOk, resolvedHost, dnsFlush } };
    }

    case 'startup_apps_audit': {
      const snapshot = await collectRealSystemSnapshot();
      const integrity = db.verifyIntegrity();
      const summary = `Checked SQLite diagnostic database integrity (${integrity.result}) and read ${snapshot.criticalErrorsCount === null ? 'unavailable' : snapshot.criticalErrorsCount} Windows Critical/Error event(s) from the last 24 hours.`;
      const verifiedOutcome = `Database quick_check: ${integrity.result}. Windows event telemetry: ${snapshot.windowsTelemetryAvailable ? 'available' : (snapshot.windowsTelemetryError ?? 'unavailable')}. No logs, startup entries, or counters were cleared. The alert remains until a later health cycle verifies recovery.`;
      const record = db.addRepairHistory({ repairId, issueId, approvedByUser: true, status: integrity.ok ? 'completed' : 'failed', summary, verifiedOutcome });
      return { record, details: { integrity, criticalErrorsCount: snapshot.criticalErrorsCount, windowsTelemetryAvailable: snapshot.windowsTelemetryAvailable } };
    }

    default:
      throw new Error(`Unsupported allowlisted repair ID: ${repairId}`);
  }
}
