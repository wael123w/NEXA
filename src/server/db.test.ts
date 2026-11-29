import test from 'node:test';
import assert from 'node:assert/strict';
import { NexaDatabase } from './db';
import { executeApprovedRepair } from './repairEngine';

test('SQLite database runs migrations, persists settings/messages, and enforces repair approval', async () => {
  const db = new NexaDatabase(':memory:');
  try {
    assert.deepEqual(db.getMigrationVersions(), [1]);

    const initial = db.getSettings();
    assert.equal(initial.characterName, 'NEXA');

    const updated = db.updateSettings({
      setupCompleted: true,
      characterName: 'NEXA Pro',
      language: 'ar',
      posX: 420,
      posY: 310,
    });
    assert.equal(updated.setupCompleted, true);
    assert.equal(updated.characterName, 'NEXA Pro');
    assert.equal(updated.language, 'ar');
    assert.equal(db.getSettings().posX, 420);

    // Partial update must preserve setupCompleted, language, and coordinates
    const partial = db.updateSettings({ avatarMode: '3d' });
    assert.equal(partial.avatarMode, '3d');
    assert.equal(partial.setupCompleted, true);
    assert.equal(partial.language, 'ar');
    assert.equal(partial.posX, 420);

    db.addMessage({
      id: 'm1',
      conversationId: 'default',
      role: 'user',
      content: 'Hello NEXA',
    });
    assert.equal(db.listMessages('default').length, 1);

    // Cancelled repair must not resolve or execute destructive changes
    const cancelled = await executeApprovedRepair(db, 'inspect_memory_processes', null, false);
    assert.equal(cancelled.record.status, 'cancelled');
    assert.equal(cancelled.record.approvedByUser, false);

    // Approved allowlisted repair succeeds and records verified outcome
    const approved = await executeApprovedRepair(db, 'inspect_memory_processes', null, true);
    assert.equal(approved.record.status, 'completed');
    assert.equal(approved.record.approvedByUser, true);
    assert.ok(approved.record.verifiedOutcome.length > 0);

    // Non-allowlisted repair ID must reject
    await assert.rejects(
      () => executeApprovedRepair(db, 'arbitrary_shell_command', null, true),
      /not in the allowlisted/,
    );

    const backup = db.exportBackup();
    assert.ok(Array.isArray(backup.messages));
    assert.equal((backup.messages as unknown[]).length, 1);

    // Simulated issue + linked notification stays open across real healthy check, resolves on simulated healthy check
    const { issue: simIssue } = db.upsertOpenIssue({
      category: 'high_ram',
      severity: 'warning',
      source: 'simulated',
      title: 'High memory usage',
      titleAr: 'استخدام مرتفع للذاكرة',
      whatHappened: 'Memory usage exceeded threshold.',
      whatHappenedAr: 'تجاوز استخدام الذاكرة الحد المسموح.',
      evidence: 'Simulated 91% RAM.',
      evidenceAr: 'محاكاة 91% ذاكرة.',
      possibleCause: 'Background apps.',
      possibleCauseAr: 'تطبيقات في الخلفية.',
      recommendedSolution: 'Close unused tabs.',
      recommendedSolutionAr: 'أغلق التبويبات غير المستخدمة.',
      suggestedRepairId: 'inspect_memory_processes',
      detectedAt: new Date().toISOString(),
    });
    db.addNotification({
      issueId: simIssue.id,
      category: simIssue.category,
      severity: simIssue.severity,
      title: simIssue.title,
      titleAr: simIssue.titleAr,
      body: simIssue.whatHappened,
      bodyAr: simIssue.whatHappenedAr,
    });
    db.resolveMissingIssues(new Set(), 'real');
    assert.equal(db.listIssues('open').length, 1);
    assert.equal(db.listNotifications(true).length, 1);

    db.resolveMissingIssues(new Set(), 'simulated');
    assert.equal(db.listIssues('open').length, 0);
    assert.equal(db.listNotifications(true).length, 0);
  } finally {
    db.close();
  }
});

function lowDiskIssue(source: 'real' | 'simulated') {
  return {
    category: 'low_disk' as const,
    severity: 'warning' as const,
    source,
    title: `${source} low disk space`,
    titleAr: 'مساحة القرص منخفضة',
    whatHappened: `${source} disk space fell below threshold.`,
    whatHappenedAr: 'انخفضت مساحة القرص عن الحد المسموح.',
    evidence: `${source} disk has 5% free space.`,
    evidenceAr: 'المساحة المتاحة على القرص 5%.',
    possibleCause: 'Large files.',
    possibleCauseAr: 'ملفات كبيرة.',
    recommendedSolution: 'Review disk usage.',
    recommendedSolutionAr: 'راجع استخدام القرص.',
    suggestedRepairId: null,
    detectedAt: '2026-01-01T00:00:00.000Z',
  };
}

for (const firstSource of ['real', 'simulated'] as const) {
  test(`same-category issues retain independent identities and notifications (${firstSource} first)`, () => {
    const db = new NexaDatabase(':memory:');
    try {
      const secondSource = firstSource === 'real' ? 'simulated' : 'real';
      const first = db.upsertOpenIssue(lowDiskIssue(firstSource));
      const notification = db.addNotification({
        issueId: first.issue.id,
        category: first.issue.category,
        severity: first.issue.severity,
        title: first.issue.title,
        titleAr: first.issue.titleAr,
        body: first.issue.whatHappened,
        bodyAr: first.issue.whatHappenedAr,
      });
      const second = db.upsertOpenIssue(lowDiskIssue(secondSource));

      assert.equal(first.isNew, true);
      assert.equal(second.isNew, true);
      assert.notEqual(first.issue.id, second.issue.id);
      assert.equal(db.listIssues('open').length, 2);
      assert.deepEqual(db.listIssues().find((issue) => issue.id === first.issue.id), first.issue);

      for (const original of [first.issue, second.issue]) {
        const updated = db.upsertOpenIssue({
          ...lowDiskIssue(original.source),
          evidence: `${original.source} disk has 3% free space.`,
          detectedAt: '2026-01-02T00:00:00.000Z',
        });
        assert.equal(updated.isNew, false);
        assert.equal(updated.issue.id, original.id);
        assert.equal(updated.issue.source, original.source);
        assert.equal(updated.issue.detectedAt, original.detectedAt);
        assert.deepEqual(db.listIssues().find((issue) => issue.id === original.id), updated.issue);
      }

      const issues = db.listIssues('open');
      const realIssues = issues.filter((issue) => issue.source === 'real');
      assert.equal(realIssues.length, 1);
      assert.equal(realIssues[0].id, firstSource === 'real' ? first.issue.id : second.issue.id);
      assert.equal(realIssues[0].evidence, 'real disk has 3% free space.');
      const storedNotification = db.listNotifications(true).find((item) => item.id === notification.id);
      assert.deepEqual(storedNotification, notification);
      assert.equal(issues.find((issue) => issue.id === storedNotification?.issueId)?.source, firstSource);
    } finally {
      db.close();
    }
  });
}

for (const sourceToResolve of ['real', 'simulated'] as const) {
  test(`resolving missing ${sourceToResolve} issues leaves the other source and notification open`, () => {
    const db = new NexaDatabase(':memory:');
    try {
      const issues = (['real', 'simulated'] as const).map((source) => db.upsertOpenIssue(lowDiskIssue(source)).issue);
      const notifications = issues.map((issue) => db.addNotification({
        issueId: issue.id,
        category: issue.category,
        severity: issue.severity,
        title: issue.title,
        titleAr: issue.titleAr,
        body: issue.whatHappened,
        bodyAr: issue.whatHappenedAr,
      }));
      db.resolveMissingIssues(new Set(['low_disk']), sourceToResolve);
      assert.equal(db.listIssues('open').length, 2);
      assert.equal(db.listNotifications(true).length, 2);

      db.resolveMissingIssues(new Set(), sourceToResolve);
      const resolved = issues.find((issue) => issue.source === sourceToResolve)!;
      const untouched = issues.find((issue) => issue.source !== sourceToResolve)!;
      assert.deepEqual(db.listIssues('open'), [untouched]);
      assert.equal(db.listIssues('resolved')[0].id, resolved.id);
      assert.equal(db.listIssues('resolved')[0].source, sourceToResolve);
      assert.ok(db.listIssues('resolved')[0].resolvedAt);
      const untouchedNotification = notifications.find((item) => item.issueId === untouched.id)!;
      assert.deepEqual(db.listNotifications(true), [untouchedNotification]);
      assert.ok(db.listNotifications().find((item) => item.issueId === resolved.id)?.dismissedAt);
      assert.equal(db.listIssues().find((issue) => issue.id === untouchedNotification.issueId)?.source, untouched.source);
    } finally {
      db.close();
    }
  });
}
