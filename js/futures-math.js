// Pure math for the Futures tab: payout, units won or lost and the summary boxes. No DOM, so tests/futures-math.test.js can load it in Node.
// Futures are sized by units RISKED (1u = $20), unlike Plays, which are sized by units to win.
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CBKFuturesMath = api;
})(typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  var UNIT_USD = 20;

  // Profit if the bet wins, in units. +5000 on 0.5u: 25u. -150 on 3u: 2u.
  function toWin(units, odds) {
    return odds > 0 ? units * odds / 100 : units * 100 / (-odds);
  }

  // Units won or lost once settled. A win is the profit, a loss is the stake, a void returns the stake (0).
  function net(result, units, odds) {
    if (result === 'win') return toWin(units, odds);
    if (result === 'loss') return -units;
    return 0;
  }

  // bets: [{ result: 'win' | 'loss' | 'void' | null, units, odds }]. A null result is still open.
  function summarize(bets) {
    var s = { w: 0, l: 0, v: 0, open: 0, openRisk: 0, openToWin: 0, net: 0, risked: 0, roi: null };
    bets.forEach(function (b) {
      if (b.result === 'win') s.w++;
      else if (b.result === 'loss') s.l++;
      else if (b.result === 'void') s.v++;
      else { s.open++; s.openRisk += b.units; s.openToWin += toWin(b.units, b.odds); return; }
      s.net += net(b.result, b.units, b.odds);
      if (b.result !== 'void') s.risked += b.units;
    });
    if (s.risked > 0) s.roi = s.net / s.risked;
    return s;
  }

  function usd(units, signed) {
    var d = units * UNIT_USD, a = Math.abs(d), t = '$' + a.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    return (d < -0.004 ? '-' : signed && d > 0.004 ? '+' : '') + t;
  }

  return { UNIT_USD: UNIT_USD, toWin: toWin, net: net, summarize: summarize, usd: usd };
});
