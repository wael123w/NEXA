import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { NexaDatabase } from './db';
import { executeApprovedRepair } from './repairEngine';

const staleDate = new Date(Date.now() - 9 * 24 * 60 * 60 * 1000);

test('cancelled cleanup does not create directories or modify files', async () => {
  const originalDataDir = process.env.NEXA_DATA_DIR;
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexa-cancel-'));
  const cacheDir = path.join(dataDir, 'temp_cache');
  fs.mkdirSync(cacheDir);
  const log = path.join(cacheDir, 'nexa-diagnostic-old.log');
  fs.writeFileSync(log, 'preserve');
  fs.utimesSync(log, staleDate, staleDate);
  process.env.NEXA_DATA_DIR = dataDir;
  const db = new NexaDatabase(':memory:');
  try {
    const result = await executeApprovedRepair(db, 'preview_disk_cleanup', null, false);
    assert.equal(result.record.status, 'cancelled');
    assert.equal(fs.readFileSync(log, 'utf8'), 'preserve');
  } finally {
    db.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
    if (originalDataDir === undefined) delete process.env.NEXA_DATA_DIR;
    else process.env.NEXA_DATA_DIR = originalDataDir;
  }
});

test('approved cleanup deletes only stale allowlisted NEXA logs', async () => {
  const originalDataDir = process.env.NEXA_DATA_DIR;
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexa-clean-'));
  const cacheDir = path.join(dataDir, 'temp_cache');
  fs.mkdirSync(cacheDir);
  const staleLog = path.join(cacheDir, 'nexa-diagnostic-old_01.log');
  const privateFile = path.join(cacheDir, 'personal-notes.txt');
  const recentLog = path.join(cacheDir, 'nexa-diagnostic-new.log');
  for (const file of [staleLog, privateFile, recentLog]) fs.writeFileSync(file, 'content');
  fs.utimesSync(staleLog, staleDate, staleDate);
  fs.utimesSync(privateFile, staleDate, staleDate);
  process.env.NEXA_DATA_DIR = dataDir;
  const db = new NexaDatabase(':memory:');
  try {
    const result = await executeApprovedRepair(db, 'preview_disk_cleanup', null, true);
    assert.deepEqual(result.details.deletedFiles, ['nexa-diagnostic-old_01.log']);
    assert.equal(fs.existsSync(staleLog), false);
    assert.equal(fs.existsSync(privateFile), true);
    assert.equal(fs.existsSync(recentLog), true);
    assert.equal(result.record.approvedByUser, true);
    assert.match(result.record.verifiedOutcome, /later system check/);
  } finally {
    db.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
    if (originalDataDir === undefined) delete process.env.NEXA_DATA_DIR;
    else process.env.NEXA_DATA_DIR = originalDataDir;
  }
});
