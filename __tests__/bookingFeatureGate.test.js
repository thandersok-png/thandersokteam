const fs = require('fs');
const path = require('path');
const test = require('node:test');
const assert = require('node:assert/strict');

const readSource = (fileName) =>
  fs.readFileSync(path.join(__dirname, '..', fileName), 'utf8');

test('booking availability flag shows the announcement before navigation or payment', () => {
  const appSource = readSource('App.js');
  const listSource = readSource('screens/ListScreen.js');
  const mapSource = readSource('screens/MapScreen.js');
  const bookingSource = readSource('screens/BookingScreen.js');

  assert.match(appSource, /const \[isBookingEnabled\] = useState\(false\)/);
  assert.match(appSource, /Οι κρατήσεις ανοίγουν σύντομα!/);
  assert.match(appSource, /Οι θέσεις είναι προσωρινά περιορισμένες\./);

  for (const [source, nextAction] of [
    [listSource, "navigation.navigate('Κράτηση'"],
    [mapSource, "navigation.navigate('Κράτηση'"],
    [bookingSource, 'createPaymentIntent('],
  ]) {
    const gateIndex = source.indexOf('if (!isBookingEnabled)');
    const unavailableIndex = source.indexOf('onBookingUnavailable();', gateIndex);
    const returnIndex = source.indexOf('return;', unavailableIndex);
    const nextActionIndex = source.indexOf(nextAction);

    assert.ok(gateIndex >= 0);
    assert.ok(unavailableIndex > gateIndex);
    assert.ok(returnIndex > unavailableIndex);
    assert.ok(nextActionIndex > returnIndex);
  }
});
