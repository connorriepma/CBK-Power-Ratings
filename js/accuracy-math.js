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

  // One entry per date, oldest first: { date, n, mae, cum (season-to-date MAE after that day), chg (change in cum vs the
  // previous listed day, null on the first), cumN }. Every day feeds the running season number; days with fewer than
  // minGames games are left out of the list (a 2-game day is noise) but still count toward the season-to-date figure.
  function byDay(rows, minGames) {
    var min = minGames == null ? 1 : minGames, map = {};
    rows.forEach(function (r) { (map[r.date] = map[r.date] || []).push(r); });
    var out = [], n = 0, sum = 0, prev = null;
    Object.keys(map).sort().forEach(function (d) {
      var a = map[d], s = a.reduce(function (t, r) { return t + r.abs; }, 0);
      n += a.length; sum += s;
      if (a.length < min) return;
      var cum = sum / n;
      out.push({ date: d, n: a.length, mae: s / a.length, cum: cum, cumN: n, chg: prev === null ? null : cum - prev });
      prev = cum;
    });
    return out;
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

  return { POWER: POWER, byDay: byDay, powerSplit: powerSplit, goal: goal };
});
