import assert from 'node:assert/strict';
import test from 'node:test';
import { mapBatteryChargingStatus } from './systemMonitor';

test('maps documented Win32_Battery charging and discharging states', () => {
  for (const status of [6, 7, 8, 9]) assert.equal(mapBatteryChargingStatus(status), true, `status ${status} is charging`);
  for (const status of [1, 3, 4, 5, 11]) assert.equal(mapBatteryChargingStatus(status), false, `status ${status} is not charging`);
});

test('keeps undefined and unknown battery states unknown', () => {
  for (const status of [undefined, null, '2', 2, 10, 12, Number.NaN]) {
    assert.equal(mapBatteryChargingStatus(status), null);
  }
});
