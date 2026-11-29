import type { RepairCatalogItem } from './schemas';

/**
 * Controlled Safe Repair Catalog.
 * AI responses may ONLY suggest an ID from this catalog.
 * Arbitrary shell, PowerShell, or CMD execution is strictly prohibited.
 */
export const SAFE_REPAIR_CATALOG: RepairCatalogItem[] = [
  {
    id: 'inspect_memory_processes',
    category: 'high_ram',
    name: 'Memory Usage Inspection',
    nameAr: 'فحص استهلاك الذاكرة',
    description: 'Reads current RAM usage and reports the highest observed Windows process. It does not close applications or claim to free system memory.',
    descriptionAr: 'يقرأ استخدام RAM الحالي ويعرض أعلى عملية Windows رُصد استهلاكها. لا يغلق التطبيقات ولا يدّعي تحرير ذاكرة النظام.',
    preconditions: [
      'Current system snapshot is available',
      'No destructive process termination will occur',
    ],
    preconditionsAr: [
      'توفر قراءة حالية لحالة النظام',
      'لن يتم إغلاق أي تطبيق أو عملية قسراً',
    ],
    requiredPermissions: 'standard_user',
    riskLevel: 'safe',
    expectedConsequences: 'Reports one real top memory-consuming Windows process and NEXA service memory; no other process is modified.',
    expectedConsequencesAr: 'يعرض أعلى عملية Windows حقيقية في استهلاك الذاكرة وذاكرة خدمة NEXA؛ لا تُعدّل أي عملية أخرى.',
    rollbackInstructions: 'Read-only inspection; no rollback required.',
    rollbackInstructionsAr: 'فحص للقراءة فقط؛ لا يلزم التراجع.',
  },
  {
    id: 'inspect_cpu_startup',
    category: 'high_cpu',
    name: 'Processor Load & Startup Audit',
    nameAr: 'تدقيق حمل المعالج وبرامج بدء التشغيل',
    description: 'Reads total CPU utilization, logical core count, and the number of Windows startup entries. It does not rank per-process CPU usage.',
    descriptionAr: 'يقرأ إجمالي استخدام المعالج وعدد الأنوية المنطقية وعدد عناصر بدء تشغيل Windows. لا يرتب استخدام المعالج حسب العملية.',
    preconditions: ['System telemetry access is active'],
    preconditionsAr: ['توفر صلاحية قراءة قياسات النظام'],
    requiredPermissions: 'standard_user',
    riskLevel: 'safe',
    expectedConsequences: 'Reports CPU utilization and the actual startup-entry count without changing Windows registry keys.',
    expectedConsequencesAr: 'يعرض استخدام CPU والعدد الفعلي لعناصر بدء التشغيل دون تعديل سجل Windows.',
    rollbackInstructions: 'Read-only diagnostic operation; no system files are changed.',
    rollbackInstructionsAr: 'عملية تشخيص للقراءة فقط؛ لا يتم تعديل أي ملفات نظام.',
  },
  {
    id: 'preview_disk_cleanup',
    category: 'low_disk',
    name: 'Safe Temporary Cache Cleanup',
    nameAr: 'تنظيف آمن للملفات المؤقتة',
    description: 'After approval, removes only NEXA diagnostic .log files older than seven days in the app-owned temp_cache folder. It never cleans Windows or user folders.',
    descriptionAr: 'بعد الموافقة، يحذف فقط سجلات NEXA من نوع .log الأقدم من 7 أيام داخل مجلد temp_cache الخاص بالتطبيق. لا ينظف مجلدات Windows أو المستخدم.',
    preconditions: [
      'User documents, Desktop, and Downloads folders are strictly excluded',
      'Only names matching nexa-diagnostic-*.log are eligible',
      'The canonical cache path must remain under NEXA data directory',
    ],
    preconditionsAr: [
      'استثناء مجلدات المستندات وسطح المكتب والتنزيلات بالكامل',
      'السماح فقط بالأسماء المطابقة nexa-diagnostic-*.log',
      'يجب أن يبقى المسار الحقيقي داخل مجلد بيانات NEXA',
    ],
    requiredPermissions: 'standard_user',
    riskLevel: 'safe',
    expectedConsequences: 'Removes only NEXA diagnostic logs matching the allowlist and at least seven days old; reports measured free space afterward.',
    expectedConsequencesAr: 'يحذف فقط سجلات تشخيص NEXA المسموح بها والأقدم من 7 أيام؛ ثم يعرض المساحة الحرة المقاسة.',
    rollbackInstructions: 'Deleted diagnostic log contents cannot be restored; keep important logs before approving. No Windows or user files are touched.',
    rollbackInstructionsAr: 'لا يمكن استعادة محتوى سجل التشخيص المحذوف؛ احتفظ بالسجلات المهمة قبل الموافقة. لا تُمس ملفات Windows أو المستخدم.',
  },
  {
    id: 'network_connectivity_probe',
    category: 'network_offline',
    name: 'Network Adapter & DNS Diagnostic Probe',
    nameAr: 'فحص محول الشبكة وإعدادات DNS',
    description: 'Checks active non-loopback interfaces and DNS lookup. On Windows only, explicit approval also runs the fixed `ipconfig /flushdns` command; it does not reset adapters.',
    descriptionAr: 'يفحص واجهات الشبكة النشطة وحل DNS. في Windows فقط، تسمح الموافقة الصريحة أيضاً بتنفيذ الأمر الثابت `ipconfig /flushdns`؛ ولا يعيد ضبط المحولات.',
    preconditions: ['Network interfaces readable by standard user'],
    preconditionsAr: ['إمكانية قراءة واجهات الشبكة بصلاحية المستخدم العادي'],
    requiredPermissions: 'standard_user',
    riskLevel: 'safe',
    expectedConsequences: 'Tests DNS lookup and, on Windows, flushes only the resolver cache. Cached entries are repopulated automatically by the operating system.',
    expectedConsequencesAr: 'يختبر حل DNS، وفي Windows يمسح ذاكرة المحلل فقط. يعيد نظام التشغيل ملء العناصر المخزنة تلقائياً.',
    rollbackInstructions: 'No adapter settings are modified. DNS entries are temporary and will be recreated as needed.',
    rollbackInstructionsAr: 'لا تتغير إعدادات محول الشبكة. عناصر DNS مؤقتة وسيعاد إنشاؤها عند الحاجة.',
  },
  {
    id: 'startup_apps_audit',
    category: 'system_errors',
    name: 'System Diagnostics & Event Summary',
    nameAr: 'ملخص تشخيصات النظام والأحداث المهمة',
    description: 'Runs SQLite PRAGMA quick_check and reads the count of Critical/Error events from the Windows System log over 24 hours.',
    descriptionAr: 'يشغّل SQLite PRAGMA quick_check ويقرأ عدد أحداث Critical/Error من سجل نظام Windows خلال 24 ساعة.',
    preconditions: ['Local diagnostic store is readable'],
    preconditionsAr: ['قاعدة بيانات التشخيص المحلية قابلة للقراءة'],
    requiredPermissions: 'standard_user',
    riskLevel: 'safe',
    expectedConsequences: 'Reports the actual SQLite integrity result and Windows event count; it does not clear logs or diagnostic counters.',
    expectedConsequencesAr: 'يعرض نتيجة سلامة SQLite الفعلية وعدد أحداث Windows؛ ولا يحذف السجلات أو يصفر العدادات.',
    rollbackInstructions: 'Read-only audit; database and system logs remain unchanged.',
    rollbackInstructionsAr: 'تدقيق للقراءة فقط؛ تبقى قاعدة البيانات وسجلات النظام دون تغيير.',
  },
];

export function getRepairById(repairId: string): RepairCatalogItem | undefined {
  return SAFE_REPAIR_CATALOG.find((item) => item.id === repairId);
}

export function isAllowlistedRepairId(repairId: string): boolean {
  return SAFE_REPAIR_CATALOG.some((item) => item.id === repairId);
}
