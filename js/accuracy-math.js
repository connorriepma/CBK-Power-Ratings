// Pure helpers for the Model Accuracy page: daily MAE series, power-conference split and the season goal tracker.
// Rows come from CBKMissesMath.fromLog (one per rated game, with abs = the miss). No DOM, so tests can load it in Node.
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CBKAccuracyMath = api;
})(typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  var POWER = ['ACC', 'Big 12', 'Big Ten', 'SEC', 'Big East', 'Pac-12'];

  function mean(rows) {
    if (!rows.length) return null;
    return rows.reduce(function (s, r) { return s + r.abs; }, 0) / rows.length;
  }

  // One entry per period (a date, a week or a month), oldest first:
  // { key, date, n, mae, bias, cum (season-to-date MAE after that period), chg (change in cum vs the previous listed
  // period, null on the first), cumN }. keyFn maps a row to its period key (sortable text). Every game feeds the running
  // season number; periods with fewer than minGames games are left out of the list but still count toward it.
  // bias is the favorite's margin minus the line (positive: favorites beat the line); null when rows lack pred/miss.
  function byPeriod(rows, keyFn, minGames) {
    var min = minGames == null ? 1 : minGames, map = {};
    rows.forEach(function (r) { var k = keyFn(r); (map[k] = map[k] || []).push(r); });
    var out = [], n = 0, sum = 0, prev = null;
    Object.keys(map).sort().forEach(function (k) {
      var a = map[k], s = a.reduce(function (t, r) { return t + r.abs; }, 0);
      n += a.length; sum += s;
      if (a.length < min) return;
      var cum = sum / n;
      var bias = a.every(function (r) { return typeof r.pred === 'number' && typeof r.miss === 'number'; })
        ? a.reduce(function (t, r) { return t + (r.pred >= 0 ? 1 : -1) * r.miss; }, 0) / a.length : null;
      out.push({ key: k, date: k, n: a.length, mae: s / a.length, bias: bias, cum: cum, cumN: n, chg: prev === null ? null : cum - prev });
      prev = cum;
    });
    return out;
  }

  function byDay(rows, minGames) { return byPeriod(rows, function (r) { return r.date; }, minGames); }
  function byMonth(rows) { return byPeriod(rows, function (r) { return r.date.slice(0, 7); }, 1); }
  // Monday-start weeks, keyed by the Monday's date.
  // A thin first week (a stray early game) is folded into the next week instead of standing alone.
  function byWeek(rows, weekStart) {
    var cnt = {};
    rows.forEach(function (r) { var k = weekStart(r.date); cnt[k] = (cnt[k] || 0) + 1; });
    var keys = Object.keys(cnt).sort(), fold = keys.length > 1 && cnt[keys[0]] < 10 ? { from: keys[0], to: keys[1] } : null;
    return byPeriod(rows, function (r) { var k = weekStart(r.date); return fold && k === fold.from ? fold.to : k; }, 1);
  }

  // MAE for every game a conference's teams played. A game counts once for each conference involved (a conference game
  // counts once). conf: team key -> conference name. Rows whose teams have no conference are left out.
  // Returns [{ conf, n, mae }] sorted by games, most first.
  function byConference(rows, conf) {
    var map = {};
    rows.forEach(function (r) {
      var seen = {};
      [conf[r.home], conf[r.away]].forEach(function (c) {
        if (!c || seen[c]) return;
        seen[c] = true;
        (map[c] = map[c] || []).push(r);
      });
    });
    return Object.keys(map).map(function (c) { return { conf: c, n: map[c].length, mae: mean(map[c]) }; })
      .sort(function (a, b) { return b.n - a.n || (a.conf < b.conf ? -1 : 1); });
  }

  // Power-conference split. conf: team key -> conference name. power: array of conference names (default the six).
  // Returns { all, any, both, anyN... } each { n, mae } (mae null when empty).
  function powerSplit(rows, conf, power) {
    var set = {}; (power || POWER).forEach(function (c) { set[c] = true; });
    var isP = function (k) { return !!set[conf[k]]; };
    var any = rows.filter(function (r) { return isP(r.home) || isP(r.away); });
    var both = rows.filter(function (r) { return isP(r.home) && isP(r.away); });
    var non = rows.filter(function (r) { return !isP(r.home) && !isP(r.away); });
    var f = function (a) { return { n: a.length, mae: mean(a) }; };
    return { all: f(rows), any: f(any), both: f(both), neither: f(non) };
  }

  // Season goal. Season MAE so far, and the average the next `next` games must run to finish at the goal.
  // need = (goal * (n + next) - sum) / next. A value below 0 means the goal can't be missed; null when next is 0.
  function goal(rows, target, nexts) {
    var n = rows.length;
    if (!n) return null;
    var sum = rows.reduce(function (s, r) { return s + r.abs; }, 0);
    return {
      n: n, mae: sum / n, target: target, gap: sum / n - target,
      needs: (nexts || []).map(function (k) { return { next: k, need: (target * (n + k) - sum) / k }; })
    };
  }

  return { POWER: POWER, byPeriod: byPeriod, byDay: byDay, byWeek: byWeek, byMonth: byMonth, byConference: byConference, powerSplit: powerSplit, goal: goal };
});
