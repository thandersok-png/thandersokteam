const fs = require('fs');
const path = require('path');
const test = require('node:test');
const assert = require('node:assert/strict');

test('MapScreen should use Firestore serverTimestamp and close add modal after a successful save', () => {
  const mapScreenSource = fs.readFileSync(
    path.join(__dirname, '..', 'screens', 'MapScreen.js'),
    'utf8'
  );

  assert.match(mapScreenSource, /serverTimestamp/);
  assert.match(mapScreenSource, /setShowAddModal\(false\)/);
  assert.match(mapScreenSource, /setSelectedCoordinates\(null\)/);
});

test('MapScreen should reload active bookings including checked-in spots whenever it regains focus', () => {
  const mapScreenSource = fs.readFileSync(
    path.join(__dirname, '..', 'screens', 'MapScreen.js'),
    'utf8'
  );

  assert.match(mapScreenSource, /useFocusEffect\(\s*useCallback\(\(\) => \{\s*let isActive = true;[\s\S]*?where\('date', 'in', \[yesterday, today\]\)[\s\S]*?where\('status', 'in', \['paid', 'confirmed', 'checked_in'\]\)/);
  assert.match(mapScreenSource, /checkedInSpotIds\.includes\(selectedSpot\.id\)[\s\S]*?CHECK-IN ΟΛΟΚΛΗΡΩΘΗΚΕ/);
});

test('BookingScreen should store paid booking dates as YYYY-MM-DD', () => {
  const bookingScreenSource = fs.readFileSync(
    path.join(__dirname, '..', 'screens', 'BookingScreen.js'),
    'utf8'
  );

  assert.match(bookingScreenSource, /date:\s*date\.toISOString\(\)\.split\('T'\)\[0\]/);
  assert.match(bookingScreenSource, /startAt:\s*date/);
  assert.match(bookingScreenSource, /endTime,/);
  assert.match(bookingScreenSource, /status:\s*'paid'/);
});

test('MapScreen loads active bookings by end time and keeps only bookings active now', () => {
  const mapScreenSource = fs.readFileSync(
    path.join(__dirname, '..', 'screens', 'MapScreen.js'),
    'utf8'
  );

  assert.match(mapScreenSource, /where\('endTime', '>', Timestamp\.fromDate\(now\)\)/);
  assert.match(mapScreenSource, /isBookingCurrentlyActive\(booking, new Date\(currentTime\)\)/);
  assert.match(mapScreenSource, /pinColor=\{[\s\S]*?bookedSpotIds\.includes\(spot\.id\)[\s\S]*?'red'/);
});
