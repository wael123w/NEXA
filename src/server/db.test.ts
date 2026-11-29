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
