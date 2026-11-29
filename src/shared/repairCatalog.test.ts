import test from 'node:test';
import assert from 'node:assert/strict';
import { getRepairById, isAllowlistedRepairId, SAFE_REPAIR_CATALOG } from './repairCatalog';

test('safe repair catalog only contains non-destructive allowlisted entries with rollback info', () => {
  assert.ok(SAFE_REPAIR_CATALOG.length >= 5);
  for (const item of SAFE_REPAIR_CATALOG) {
    assert.ok(item.id.length > 0);
    assert.ok(item.preconditions.length > 0);
    assert.ok(item.rollbackInstructions.length > 0);
    assert.equal(isAllowlistedRepairId(item.id), true);
    assert.ok(getRepairById(item.id));
  }
});

test('arbitrary shell strings are rejected by repair catalog allowlist', () => {
  assert.equal(isAllowlistedRepairId('rm -rf /'), false);
  assert.equal(isAllowlistedRepairId('powershell -Command Get-Process'), false);
  assert.equal(getRepairById('unknown_command'), undefined);
});
