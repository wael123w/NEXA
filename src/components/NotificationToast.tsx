import { AlertTriangle, ShieldAlert, X } from 'lucide-react';
import { getCopy } from '../shared/i18n';
import { useNexaStore } from '../store/useNexaStore';

export function NotificationToast() {
  const settings = useNexaStore((s) => s.settings);
  const activeNotifications = useNexaStore((s) => s.activeNotifications);
  const openIssues = useNexaStore((s) => s.openIssues);
  const dismissNotification = useNexaStore((s) => s.dismissNotification);
  const openProblemDetails = useNexaStore((s) => s.openProblemDetails);
  const runSystemCheck = useNexaStore((s) => s.runSystemCheck);

  if (!settings.notificationsEnabled || activeNotifications.length === 0) {
    return null;
  }

  const latest = activeNotifications[0];
  const linkedIssue = openIssues.find((i) => i.id === latest.issueId);
  const copy = getCopy(settings.language);
  const isRtl = settings.language === 'ar';

  return (
    <aside
      role="status"
      aria-live="polite"
      dir={isRtl ? 'rtl' : 'ltr'}
      data-testid="health-notification-toast"
      className="fixed top-5 end-5 z-45 w-[min(370px,calc(100vw-2rem))] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xl"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          {latest.severity === 'critical' ? (
            <ShieldAlert className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
          )}
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              {copy.notification.heading}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              <span>{isRtl ? latest.titleAr : latest.title}</span>
              {linkedIssue?.source === 'simulated' && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span className="text-amber-600 dark:text-amber-400">
                    {copy.notification.simulatedTag}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void dismissNotification(latest.id)}
          aria-label={copy.notification.dismiss}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <p className="mt-2.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        {isRtl ? latest.bodyAr : latest.body}
      </p>

      <div className="mt-3.5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => openProblemDetails(latest.issueId)}
          className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-500 transition-colors whitespace-nowrap"
        >
          {copy.notification.viewDetails}
        </button>
        <button
          type="button"
          onClick={() => void runSystemCheck()}
          className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
        >
          {copy.notification.checkNow}
        </button>
        <button
          type="button"
          onClick={() => void dismissNotification(latest.id)}
          className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors whitespace-nowrap"
        >
          {copy.notification.dismiss}
        </button>
      </div>
    </aside>
  );
}
