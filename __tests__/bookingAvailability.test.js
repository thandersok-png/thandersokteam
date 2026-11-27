const test = require('node:test');
const assert = require('node:assert/strict');
const { isBookingCurrentlyActive } = require('../utils/bookingAvailability');

test('a checked-in booking remains active until its end time', () => {
  const now = new Date('2026-11-12T10:00:00.000Z');
  const booking = {
    status: 'paid',
    checkInStatus: 'checked_in',
    startAt: new Date('2026-11-12T09:00:00.000Z'),
    endTime: new Date('2026-11-12T11:00:00.000Z'),
  };

  assert.equal(isBookingCurrentlyActive(booking, now), true);
  assert.equal(
    isBookingCurrentlyActive(booking, new Date('2026-11-12T11:00:00.000Z')),
    false
  );
});

test('legacy bookings derive their end time from date, start time, and duration', () => {
  const start = new Date(2026, 10, 12, 9, 0, 0);
  const booking = {
    date: '2026-11-12',
    startTime: '09:00',
    hours: 2,
  };

  assert.equal(
    isBookingCurrentlyActive(booking, new Date(start.getTime() + 60 * 60 * 1000)),
    true
  );
  assert.equal(
    isBookingCurrentlyActive(booking, new Date(start.getTime() + 2 * 60 * 60 * 1000)),
    false
  );
});
