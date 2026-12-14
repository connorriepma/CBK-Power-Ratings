const test = require('node:test');
const assert = require('node:assert');
const F = require('../js/futures-math.js');

test('toWin', () => {
  assert.strictEqual(F.toWin(0.5, 5000), 25);
  assert.strictEqual(F.toWin(3, -150), 2);
  assert.strictEqual(F.toWin(1, 100), 1);
});
test('net', () => {
  assert.strictEqual(F.net('win', 1, 800), 8);
  assert.strictEqual(F.net('loss', 1.5, 800), -1.5);
  assert.strictEqual(F.net('void', 2, 300), 0);
});
test('summarize', () => {
  const s = F.summarize([
    { result: 'win', units: 1, odds: 500 }, { result: 'loss', units: 2, odds: 300 },
    { result: 'void', units: 1, odds: 200 }, { result: null, units: 0.5, odds: 4000 }, { result: null, units: 1, odds: -200 }
  ]);
  assert.deepStrictEqual([s.w, s.l, s.v, s.open], [1, 1, 1, 2]);
  assert.strictEqual(s.net, 3);
  assert.strictEqual(s.risked, 3);
  assert.strictEqual(s.roi, 1);
  assert.strictEqual(s.openRisk, 1.5);
  assert.strictEqual(s.openToWin, 20.5);
});
test('summarize with nothing settled has no ROI', () => {
  assert.strictEqual(F.summarize([{ result: null, units: 1, odds: 100 }]).roi, null);
});
test('usd', () => {
  assert.strictEqual(F.usd(2, false), '$40');
  assert.strictEqual(F.usd(25, true), '+$500');
  assert.strictEqual(F.usd(-0.5, true), '-$10');
  assert.strictEqual(F.usd(50, false), '$1,000');
});
