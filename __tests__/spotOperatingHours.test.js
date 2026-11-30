const test = require('node:test');
const assert = require('node:assert/strict');
const { isSpotWithinOperatingHours } = require('../utils/spotOperatingHours');

test('spot start time is included and end time is excluded', () => {
  const spot = { startTime: '12:00', endTime: '16:00' };

  assert.equal(isSpotWithinOperatingHours(spot, new Date(2026, 10, 30, 12, 0)), true);
  assert.equal(isSpotWithinOperatingHours(spot, new Date(2026, 10, 30, 15, 59)), true);
  assert.equal(isSpotWithinOperatingHours(spot, new Date(2026, 10, 30, 16, 0)), false);
  assert.equal(isSpotWithinOperatingHours(spot, new Date(2026, 10, 30, 0, 32)), false);
});

test('legacy available hours and overnight operating hours are supported', () => {
  const legacySpot = { available: '09:00 - 17:00' };
  const overnightSpot = { startTime: '22:00', endTime: '02:00' };

  assert.equal(isSpotWithinOperatingHours(legacySpot, new Date(2026, 10, 30, 10, 0)), true);
  assert.equal(isSpotWithinOperatingHours(overnightSpot, new Date(2026, 10, 30, 23, 0)), true);
  assert.equal(isSpotWithinOperatingHours(overnightSpot, new Date(2026, 10, 30, 1, 0)), true);
  assert.equal(isSpotWithinOperatingHours(overnightSpot, new Date(2026, 10, 30, 12, 0)), false);
});
