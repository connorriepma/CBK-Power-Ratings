// Tests for js/accuracy-math.js. Run from the repo root:  node --test tests/accuracy-math.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../js/accuracy-math.js');

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' vs ' + b);
const row = (date, home, away, abs) => ({ date, home, away, abs });

test('byDay: daily MAE, running season MAE and the change; thin days stay in the season number but not the list', () => {
  const rows = [
    row('2026-11-02', 'a', 'b', 10), row('2026-11-02', 'c', 'd', 10),
    row('2026-11-03', 'a', 'c', 4),
    row('2026-11-04', 'b', 'd', 6), row('2026-11-04', 'a', 'd', 8)
  ];
  const all = A.byDay(rows, 1);
  assert.equal(all.length, 3);
  near(all[0].mae, 10); near(all[0].cum, 10); assert.equal(all[0].chg, null);
  near(all[1].cum, 8); near(all[1].chg, -2);
  near(all[2].mae, 7); near(all[2].cum, 38 / 5); near(all[2].chg, 38 / 5 - 8);
  const thin = A.byDay(rows, 2);
  assert.deepEqual(thin.map(d => d.date), ['2026-11-02', '2026-11-04']);
  near(thin[1].cum, 38 / 5);          // the 1-game day still counted in the season figure
  near(thin[1].chg, 38 / 5 - 10);     // change is against the previous listed day
});

test('powerSplit: all, any power team, power vs power, and neither', () => {
  const conf = { duke: 'ACC', unc: 'ACC', kansas: 'Big 12', vermont: 'America East', maine: 'America East' };
  const rows = [row('d', 'duke', 'unc', 8), row('d', 'duke', 'vermont', 12), row('d', 'vermont', 'maine', 4), row('d', 'kansas', 'maine', 6)];
  const s = A.powerSplit(rows, conf);
  assert.equal(s.all.n, 4); near(s.all.mae, 7.5);
  assert.equal(s.any.n, 3); near(s.any.mae, 26 / 3);
  assert.equal(s.both.n, 1); near(s.both.mae, 8);
  assert.equal(s.neither.n, 1); near(s.neither.mae, 4);
  assert.equal(A.powerSplit([], conf).both.mae, null);
});

test('goal: season MAE, gap and the average the next games must run', () => {
  const rows = [row('d', 'a', 'b', 10), row('d', 'a', 'c', 9)]; // 19 over 2 = 9.5
  const g = A.goal(rows, 9, [2, 8]);
  near(g.mae, 9.5); near(g.gap, 0.5);
  near(g.needs[0].need, (9 * 4 - 19) / 2);   // 8.5
  near(g.needs[1].need, (9 * 10 - 19) / 8);  // 8.875
  assert.equal(A.goal([], 9, [10]), null);
});

test('byMonth and byWeek group by period and keep the running season MAE', () => {
  const rows = [row('2026-11-30', 'a', 'b', 10), row('2026-12-01', 'a', 'c', 6), row('2026-12-02', 'b', 'c', 8)];
  const m = A.byMonth(rows);
  assert.deepEqual(m.map(x => x.key), ['2026-11', '2026-12']);
  near(m[0].mae, 10); near(m[1].mae, 7); near(m[1].cum, 8); near(m[1].chg, -2);
  const wk = A.byWeek(rows, d => (d <= '2026-11-30' ? '2026-11-30' : '2026-11-30')); // same Monday for all three
  assert.equal(wk.length, 1); near(wk[0].mae, 8);
});

test('byPeriod bias: favorite margin minus the line, null when rows lack pred/miss', () => {
  const r = [{ date: 'd', home: 'a', away: 'b', abs: 3, pred: 5, miss: 3 }, { date: 'd', home: 'a', away: 'b', abs: 2, pred: -4, miss: 2 }];
  near(A.byDay(r)[0].bias, (3 + -2) / 2);
  assert.equal(A.byDay([row('d', 'a', 'b', 1)])[0].bias, null);
});

test('byWeek folds a thin first week into the next one', () => {
  const wk = d => (d < '2026-11-02' ? '2026-10-26' : '2026-11-02');
  const rows = [row('2026-10-30', 'a', 'b', 8)];
  for (let i = 0; i < 12; i++) rows.push(row('2026-11-03', 'a', 'c' + i, 10));
  const w = A.byWeek(rows, wk);
  assert.equal(w.length, 1); assert.equal(w[0].key, '2026-11-02'); assert.equal(w[0].n, 13);
});

test('byConference: a game counts once for each conference involved, conference games once', () => {
  const conf = { duke: 'ACC', unc: 'ACC', vermont: 'America East', maine: 'America East' };
  const rows = [row('d', 'duke', 'unc', 8), row('d', 'duke', 'vermont', 12), row('d', 'vermont', 'maine', 4), row('d', 'duke', 'unknown', 20)];
  const c = A.byConference(rows, conf);
  const acc = c.find(x => x.conf === 'ACC'), ae = c.find(x => x.conf === 'America East');
  assert.equal(acc.n, 3); near(acc.mae, (8 + 12 + 20) / 3);
  assert.equal(ae.n, 2); near(ae.mae, 8);
  assert.equal(c.length, 2);
  assert.equal(c[0].conf, 'ACC');
});
