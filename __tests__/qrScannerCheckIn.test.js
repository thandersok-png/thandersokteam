const fs = require('fs');
const path = require('path');
const test = require('node:test');
const assert = require('node:assert/strict');

test('QRScannerScreen preserves payment status and records check-in separately', () => {
  const scannerSource = fs.readFileSync(
    path.join(__dirname, '..', 'screens', 'QRScannerScreen.js'),
    'utf8'
  );

  assert.match(scannerSource, /where\('status', 'in', \['paid', 'confirmed'\]\)/);
  assert.match(scannerSource, /checkInStatus: 'checked_in'/);
  assert.doesNotMatch(scannerSource, /status:\s*'checked_in'/);
  assert.match(scannerSource, /Alert\.alert\('Επιτυχής Check-in!'/);
});
