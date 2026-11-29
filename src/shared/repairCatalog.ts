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
    name: 'Memory Usage Inspection & Cache Trim',
    nameAr: 'فحص استهلاك الذاكرة وتقليل الذاكرة المؤقتة',
    description: 'Safely inspects top memory-consuming processes and trims NEXA internal memory buffers without closing your applications.',
    descriptionAr: 'يفحص العمليات الأكثر استهلاكاً للذاكرة بأمان ويخفف ذاكرة التخزين المؤقت الداخلية لـ NEXA دون إغلاق تطبيقاتك.',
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
    expectedConsequences: 'Produces a ranked list of high-memory applications and releases internal companion caches.',
    expectedConsequencesAr: 'يعرض قائمة بالتطبيقات الأعلى استهلاكاً للذاكرة ويحرر الذاكرة المؤقتة للمساعد.',
    rollbackInstructions: 'Read-only inspection and non-destructive buffer release; no rollback required.',
    rollbackInstructionsAr: 'فحص للقراءة فقط وتحرير غير ضار للذاكرة المؤقتة؛ لا يتطلب تراجعاً.',
  },
  {
    id: 'inspect_cpu_startup',
    category: 'high_cpu',
    name: 'Processor Load & Startup Audit',
    nameAr: 'تدقيق حمل المعالج وبرامج بدء التشغيل',
    description: 'Measures active processor load distribution and audits registered startup tasks for heavy background launchers.',
    descriptionAr: 'يقيس توزيع الحمل على المعالج ويفحص مهام بدء التشغيل المسجلة لاكتشاف البرامج الثقيلة.',
    preconditions: ['System telemetry access is active'],
    preconditionsAr: ['توفر صلاحية قراءة قياسات النظام'],
    requiredPermissions: 'standard_user',
    riskLevel: 'safe',
    expectedConsequences: 'Lists active workload distribution and startup entries without modifying Windows registry keys.',
    expectedConsequencesAr: 'يعرض توزيع المهام وبرامج بدء التشغيل دون تعديل سجل النظام (Registry).',
    rollbackInstructions: 'Read-only diagnostic operation; no system files are changed.',
    rollbackInstructionsAr: 'عملية تشخيص للقراءة فقط؛ لا يتم تعديل أي ملفات نظام.',
  },
  {
    id: 'preview_disk_cleanup',
    category: 'low_disk',
    name: 'Safe Temporary Cache Cleanup',
    nameAr: 'تنظيف آمن للملفات المؤقتة',
    description: 'Clears NEXA temporary diagnostic caches and calculates reclaimable Windows temp/cache folders without deleting user documents.',
    descriptionAr: 'ينظف الملفات المؤقتة الخاصة بـ NEXA ويحسب المساحة القابلة للاسترجاع دون حذف أي ملفات شخصية.',
    preconditions: [
      'User documents, Desktop, and Downloads folders are strictly excluded',
      'Temporary path resolves inside application sandbox',
    ],
    preconditionsAr: [
      'استثناء مجلدات المستندات وسطح المكتب والتنزيلات بالكامل',
      'تقييد المسار المؤقت داخل نطاق التطبيق فقط',
    ],
    requiredPermissions: 'standard_user',
    riskLevel: 'safe',
    expectedConsequences: 'Removes stale temporary diagnostic logs and verifies updated free disk space.',
    expectedConsequencesAr: 'يزيل سجلات التشخيص المؤقتة القديمة ويتحقق من المساحة الحرة المحدثة.',
    rollbackInstructions: 'Only temporary cache logs are removed; no user files are touched.',
    rollbackInstructionsAr: 'تُحذف سجلات التخزين المؤقت فقط؛ لا يتم المساس بملفات المستخدم.',
  },
  {
    id: 'network_connectivity_probe',
    category: 'network_offline',
    name: 'Network Adapter & DNS Diagnostic Probe',
    nameAr: 'فحص محول الشبكة وإعدادات DNS',
    description: 'Checks active network interfaces, local gateway reachability, and DNS resolution health.',
    descriptionAr: 'يفحص واجهات الشبكة النشطة وإمكانية الوصول إلى البوابة المحلية وسلامة DNS.',
    preconditions: ['Network interfaces readable by standard user'],
    preconditionsAr: ['إمكانية قراءة واجهات الشبكة بصلاحية المستخدم العادي'],
    requiredPermissions: 'standard_user',
    riskLevel: 'safe',
    expectedConsequences: 'Tests local adapter and DNS resolution and reports exact connectivity state.',
    expectedConsequencesAr: 'يختبر المحول المحلي وحل عناوين DNS ويعرض حالة الاتصال الدقيقة.',
    rollbackInstructions: 'Diagnostic probe only; no adapter configuration is overwritten.',
    rollbackInstructionsAr: 'فحص تشخيصي فقط؛ لا يتم تغيير إعدادات محول الشبكة.',
  },
  {
    id: 'startup_apps_audit',
    category: 'system_errors',
    name: 'System Diagnostics & Event Summary',
    nameAr: 'ملخص تشخيصات النظام والأحداث المهمة',
    description: 'Audits recent diagnostic logs, verifies database integrity, and summarizes recurring system warnings.',
    descriptionAr: 'يدقق سجلات التشخيص الأخيرة ويتحقق من سلامة قاعدة البيانات ويلخص التحذيرات المتكررة.',
    preconditions: ['Local diagnostic store is readable'],
    preconditionsAr: ['قاعدة بيانات التشخيص المحلية قابلة للقراءة'],
    requiredPermissions: 'standard_user',
    riskLevel: 'safe',
    expectedConsequences: 'Validates system telemetry health and clears resolved diagnostic counters.',
    expectedConsequencesAr: 'يتحقق من سلامة قياسات النظام ويعيد تصفير عدادات التشخيص المحلولة.',
    rollbackInstructions: 'Audit logs are preserved in repair history.',
    rollbackInstructionsAr: 'يتم حفظ سجلات التدقيق في سجل الإصلاحات.',
  },
];

export function getRepairById(repairId: string): RepairCatalogItem | undefined {
  return SAFE_REPAIR_CATALOG.find((item) => item.id === repairId);
}

export function isAllowlistedRepairId(repairId: string): boolean {
  return SAFE_REPAIR_CATALOG.some((item) => item.id === repairId);
}
