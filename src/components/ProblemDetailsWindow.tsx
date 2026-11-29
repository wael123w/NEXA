import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Wrench,
  X,
} from 'lucide-react';
import { getCopy } from '../shared/i18n';
import { useNexaStore } from '../store/useNexaStore';

export function ProblemDetailsWindow() {
  const settings = useNexaStore((s) => s.settings);
  const problemDetailsOpen = useNexaStore((s) => s.problemDetailsOpen);
  const openIssues = useNexaStore((s) => s.openIssues);
  const selectedIssueId = useNexaStore((s) => s.selectedIssueId);
  const latestSnapshot = useNexaStore((s) => s.latestSnapshot);
  const repairCatalog = useNexaStore((s) => s.repairCatalog);
  const lastRepairResult = useNexaStore((s) => s.lastRepairResult);
  const closeProblemDetails = useNexaStore((s) => s.closeProblemDetails);
  const runSystemCheck = useNexaStore((s) => s.runSystemCheck);
  const executeRepair = useNexaStore((s) => s.executeRepair);

  const [showRepairPanel, setShowRepairPanel] = useState(false);
  const [repairBusy, setRepairBusy] = useState(false);

  if (!problemDetailsOpen) {
    return null;
  }

  const copy = getCopy(settings.language);
  const isRtl = settings.language === 'ar';
  const issue =
    openIssues.find((i) => i.id === selectedIssueId) ?? openIssues[0] ?? null;

  const suggestedRepair = issue?.suggestedRepairId
    ? repairCatalog.find((r) => r.id === issue.suggestedRepairId) ?? null
    : null;

  const handleRepairDecision = async (approved: boolean) => {
    if (!suggestedRepair) return;
    setRepairBusy(true);
    try {
      await executeRepair(suggestedRepair.id, issue?.id ?? null, approved);
      if (!approved) {
        setShowRepairPanel(false);
      }
    } finally {
      setRepairBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      dir={isRtl ? 'rtl' : 'ltr'}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={copy.problemDetails.title}
        data-testid="problem-details-window"
        className="flex max-h-[88vh] w-full max-w-xl flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
      >
        <header className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {copy.problemDetails.title}
          </h2>
          <button
            type="button"
            onClick={() => {
              setShowRepairPanel(false);
              closeProblemDetails();
            }}
            aria-label="Dismiss problem details"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {lastRepairResult && (
            <div
              data-testid="repair-outcome-banner"
              className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 p-4 space-y-1.5"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>{copy.problemDetails.repairOutcome}</span>
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-200">
                {lastRepairResult.record.summary}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {lastRepairResult.record.verifiedOutcome}
              </p>
            </div>
          )}

          {!issue ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 p-5 text-center space-y-2">
              <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {copy.problemDetails.noOpenIssues}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {copy.problemDetails.allHealthy}
              </p>
              {latestSnapshot && (
                <p className="pt-2 text-xs font-mono-tabular text-slate-600 dark:text-slate-300">
                  CPU {latestSnapshot.cpuUsagePct}% · RAM {latestSnapshot.ramUsagePct}% (
                  {latestSnapshot.ramUsedGb}/{latestSnapshot.ramTotalGb} GB) · Disk Free{' '}
                  {latestSnapshot.diskFreeGb} GB
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1 font-medium">
                    {issue.severity === 'critical' ? (
                      <ShieldAlert className="h-3.5 w-3.5 text-red-500" />
                    ) : issue.severity === 'warning' ? (
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                    ) : (
                      <Info className="h-3.5 w-3.5 text-sky-500" />
                    )}
                    <span
                      className={
                        issue.severity === 'critical'
                          ? 'text-red-600 dark:text-red-400'
                          : issue.severity === 'warning'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-sky-600 dark:text-sky-400'
                      }
                    >
                      {copy.problemDetails.severities[issue.severity]}
                    </span>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">
                    {new Date(issue.detectedAt).toLocaleString()}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {issue.source === 'simulated'
                      ? copy.problemDetails.sourceSimulated
                      : copy.problemDetails.sourceReal}
                  </span>
                </div>

                <h3 className="mt-1.5 text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {isRtl ? issue.titleAr : issue.title}
                </h3>
              </div>

              <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-4 text-sm">
                <div>
                  <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {copy.problemDetails.whatHappened}
                  </h4>
                  <p className="mt-1 text-slate-800 dark:text-slate-200 leading-relaxed">
                    {isRtl ? issue.whatHappenedAr : issue.whatHappened}
                  </p>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {copy.problemDetails.evidence}
                  </h4>
                  <p className="mt-1 text-slate-800 dark:text-slate-200 leading-relaxed">
                    {isRtl ? issue.evidenceAr : issue.evidence}
                  </p>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {copy.problemDetails.possibleCause}
                  </h4>
                  <p className="mt-1 text-slate-700 dark:text-slate-300 leading-relaxed">
                    {isRtl ? issue.possibleCauseAr : issue.possibleCause}
                  </p>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {copy.problemDetails.recommendedSolution}
                  </h4>
                  <p className="mt-1 text-slate-800 dark:text-slate-200 leading-relaxed">
                    {isRtl ? issue.recommendedSolutionAr : issue.recommendedSolution}
                  </p>
                </div>
              </div>

              {showRepairPanel && suggestedRepair && (
                <div
                  data-testid="safe-repair-approval-panel"
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 p-4 space-y-3"
                >
                  <div className="flex items-center gap-2">
                    <Wrench className="h-4 w-4 text-sky-500 shrink-0" />
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {isRtl ? suggestedRepair.nameAr : suggestedRepair.name}
                    </h4>
                  </div>

                  <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    {isRtl ? suggestedRepair.descriptionAr : suggestedRepair.description}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="font-semibold text-slate-500 dark:text-slate-400">
                        {copy.problemDetails.riskLevel}
                      </span>
                      <p className="mt-0.5 text-emerald-600 dark:text-emerald-400 font-medium">
                        {copy.problemDetails.riskSafe}
                      </p>
                    </div>
                    <div>
                      <span className="font-semibold text-slate-500 dark:text-slate-400">
                        {copy.problemDetails.permissions}
                      </span>
                      <p className="mt-0.5 text-slate-800 dark:text-slate-200">
                        {suggestedRepair.requiredPermissions === 'standard_user'
                          ? copy.problemDetails.permissionStandard
                          : copy.problemDetails.permissionAdmin}
                      </p>
                    </div>
                  </div>

                  <div className="text-xs">
                    <span className="font-semibold text-slate-500 dark:text-slate-400">
                      {copy.problemDetails.preconditions}
                    </span>
                    <ul className="mt-1 list-disc list-inside space-y-0.5 text-slate-700 dark:text-slate-300">
                      {(isRtl ? suggestedRepair.preconditionsAr : suggestedRepair.preconditions).map(
                        (p) => (
                          <li key={p}>{p}</li>
                        ),
                      )}
                    </ul>
                  </div>

                  <div className="text-xs">
                    <span className="font-semibold text-slate-500 dark:text-slate-400">
                      {copy.problemDetails.consequences}
                    </span>
                    <p className="mt-0.5 text-slate-700 dark:text-slate-300">
                      {isRtl
                        ? suggestedRepair.expectedConsequencesAr
                        : suggestedRepair.expectedConsequences}
                    </p>
                  </div>

                  <div className="text-xs">
                    <span className="font-semibold text-slate-500 dark:text-slate-400">
                      {copy.problemDetails.rollback}
                    </span>
                    <p className="mt-0.5 text-slate-700 dark:text-slate-300">
                      {isRtl
                        ? suggestedRepair.rollbackInstructionsAr
                        : suggestedRepair.rollbackInstructions}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    <button
                      type="button"
                      disabled={repairBusy}
                      onClick={() => void handleRepairDecision(true)}
                      className="rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-50 transition-colors"
                    >
                      {copy.problemDetails.approveRepair}
                    </button>
                    <button
                      type="button"
                      disabled={repairBusy}
                      onClick={() => void handleRepairDecision(false)}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      {copy.problemDetails.cancelRepair}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 dark:border-slate-800 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void runSystemCheck()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{copy.problemDetails.runAnotherCheck}</span>
            </button>

            {issue && suggestedRepair && !showRepairPanel && (
              <button
                type="button"
                onClick={() => setShowRepairPanel(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-sky-500 transition-colors"
              >
                <Wrench className="h-3.5 w-3.5" />
                <span>{copy.problemDetails.showSuggestedRepair}</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setShowRepairPanel(false);
              closeProblemDetails();
            }}
            className="rounded-lg px-3 py-2 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
          >
            {copy.problemDetails.close}
          </button>
        </footer>
      </section>
    </div>
  );
}
