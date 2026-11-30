// Conference Tournaments: 2027 bracket formats from data/cbk_conference_tournament_templates_2027.json. Display only.
(function () {
  'use strict';

  var esc = window.CBK.esc;

  // 15-team bracket: seeds 1-4 double bye, seeds 5-9 first-round bye, seeds 10-15 play round 1.
  // s = projected seed names, index 0 = seed 1. Pairings are projected high-low until the conference publishes them.
  function accBracket(s, sp) {
    var sfx = {};
    (sp || []).forEach(function (l) { sfx[l.favorite] = l.spread === 0 ? ' (PK)' : ' (' + l.spread.toFixed(1).replace(/\.0$/, '') + ')'; });
    var short = { 'North Carolina': 'UNC' };
    var n = function (k) { var t = short[s[k - 1]] || s[k - 1]; return k + ' ' + t + (sfx[s[k - 1]] || ''); };
    return '<svg width="100%" viewBox="0 0 680 360" role="img"><title>ACC 2027 men\'s tournament bracket, projected from current ratings</title><desc>15-team single-elimination bracket with teams projected from current ratings. Matchups not yet published.</desc>' +
      '<text class="ts" x="76" y="22" text-anchor="middle">Round 1</text><text class="ts" x="208" y="22" text-anchor="middle">Round 2</text><text class="ts" x="340" y="22" text-anchor="middle">Quarterfinals</text><text class="ts" x="472" y="22" text-anchor="middle">Semifinals</text><text class="ts" x="604" y="22" text-anchor="middle">Final</text>' +
      box('c-gray', 18, 60, n(10), n(15)) + box('c-gray', 18, 160, n(11), n(14)) + box('c-gray', 18, 260, n(12), n(13)) +
      box('c-blue', 150, 40, n(5), 'vs R1 winner') + box('c-blue', 150, 120, n(6), 'vs R1 winner') + box('c-blue', 150, 200, n(7), 'vs R1 winner') + box('c-blue', 150, 280, n(8), n(9)) +
      box('c-teal', 282, 40, n(1), 'vs R2 winner') + box('c-teal', 282, 120, n(2), 'vs R2 winner') + box('c-teal', 282, 200, n(3), 'vs R2 winner') + box('c-teal', 282, 280, n(4), 'vs R2 winner') +
      box('c-purple', 414, 100, 'Semifinal', 'Winners meet') + box('c-purple', 414, 260, 'Semifinal', 'Winners meet') +
      box('c-amber', 546, 190, 'Championship', 'Sat, March 13') +
      '<g fill="none" style="stroke:var(--border-strong)" stroke-width="1">' +
      '<path d="M134 80 H142 V60 H150"/><path d="M134 180 H142 V140 H150"/><path d="M134 280 H142 V220 H150"/>' +
      '<path d="M266 60 H282"/><path d="M266 140 H282"/><path d="M266 220 H282"/><path d="M266 300 H282"/>' +
      '<path d="M398 60 H406 V120 H414"/><path d="M398 140 H406 V120"/><path d="M398 220 H406 V280 H414"/><path d="M398 300 H406 V280"/>' +
      '<path d="M530 120 H538 V210 H546"/><path d="M530 280 H538 V210"/></g></svg>';
  }

  // 16-team bracket (Big 12): seeds 1-4 double bye, seeds 5-8 first-round bye, seeds 9-16 play round 1. Projected from current ratings.
  function big12Bracket(s, sp, finalLabel) {
    var sfx = {};
    (sp || []).forEach(function (l) { sfx[l.favorite] = l.spread === 0 ? ' (PK)' : ' (' + l.spread.toFixed(1).replace(/\.0$/, '') + ')'; });
    var short = { 'Oklahoma St': 'Okla. St', 'West Virginia': 'W. Virginia', 'Mississippi St': 'Miss. St', 'South Carolina': 'S. Carolina' };
    var n = function (k) { var t = short[s[k - 1]] || s[k - 1]; return k + ' ' + t + (sfx[s[k - 1]] || ''); };
    return '<svg width="100%" viewBox="0 0 680 360" role="img"><title>Big 12 2027 men\'s tournament bracket, projected from current ratings</title><desc>16-team single-elimination bracket with teams projected from current ratings. Matchups not yet published for 2027.</desc>' +
      '<text class="ts" x="76" y="22" text-anchor="middle">Round 1</text><text class="ts" x="208" y="22" text-anchor="middle">Round 2</text><text class="ts" x="340" y="22" text-anchor="middle">Quarterfinals</text><text class="ts" x="472" y="22" text-anchor="middle">Semifinals</text><text class="ts" x="604" y="22" text-anchor="middle">Final</text>' +
      box('c-gray', 18, 40, n(9), n(16)) + box('c-gray', 18, 120, n(10), n(15)) + box('c-gray', 18, 200, n(11), n(14)) + box('c-gray', 18, 280, n(12), n(13)) +
      box('c-blue', 150, 40, n(5), 'vs R1 winner') + box('c-blue', 150, 120, n(6), 'vs R1 winner') + box('c-blue', 150, 200, n(7), 'vs R1 winner') + box('c-blue', 150, 280, n(8), 'vs R1 winner') +
      box('c-teal', 282, 40, n(1), 'vs R2 winner') + box('c-teal', 282, 120, n(2), 'vs R2 winner') + box('c-teal', 282, 200, n(3), 'vs R2 winner') + box('c-teal', 282, 280, n(4), 'vs R2 winner') +
      box('c-purple', 414, 100, 'Semifinal', 'Winners meet') + box('c-purple', 414, 260, 'Semifinal', 'Winners meet') +
      box('c-amber', 546, 190, 'Championship', finalLabel || 'Sat, March 13') +
      '<g fill="none" style="stroke:var(--border-strong)" stroke-width="1">' +
      '<path d="M134 60 H150"/><path d="M134 140 H150"/><path d="M134 220 H150"/><path d="M134 300 H150"/>' +
      '<path d="M266 60 H282"/><path d="M266 140 H282"/><path d="M266 220 H282"/><path d="M266 300 H282"/>' +
      '<path d="M398 60 H406 V120 H414"/><path d="M398 140 H406 V120"/><path d="M398 220 H406 V280 H414"/><path d="M398 300 H406 V280"/>' +
      '<path d="M530 120 H538 V210 H546"/><path d="M530 280 H538 V210"/></g></svg>';
  }

  // 18-team bracket (Big Ten): seeds 1-4 start in the quarterfinals, 5-8 enter round 3, 9-14 enter round 2, 15-18 play round 1.
  function big10Bracket(s, sp) {
    var sfx = {};
    (sp || []).forEach(function (l) { sfx[l.favorite] = l.spread === 0 ? ' (PK)' : ' (' + l.spread.toFixed(1).replace(/\.0$/, '') + ')'; });
    var short = { 'Washington': 'Wash.', 'Northwestern': 'NW', 'Minnesota': 'Minn.', 'Wisconsin': 'Wisc.', 'Michigan St': 'Mich. St' };
    var n = function (k) { var t = short[s[k - 1]] || s[k - 1]; return k + ' ' + t + (sfx[s[k - 1]] || ''); };
    var b = function (cls, x, y, a, c) {
      return '<g class="' + cls + '"><rect x="' + x + '" y="' + y + '" width="100" height="40" rx="8" stroke-width="0.5"/>' +
        '<text class="ts" x="' + (x + 50) + '" y="' + (y + 17) + '" text-anchor="middle">' + a + '</text>' +
        '<text class="ts" x="' + (x + 50) + '" y="' + (y + 32) + '" text-anchor="middle">' + c + '</text></g>';
    };
    var hdr = ['Round 1', 'Round 2', 'Round 3', 'Quarterfinals', 'Semifinals', 'Final'];
    var xs = [10, 122, 234, 346, 458, 570];
    return '<svg width="100%" viewBox="0 0 680 360" role="img"><title>Big Ten 2027 men\'s tournament bracket, projected from current ratings</title><desc>18-team single-elimination bracket with teams projected from current ratings. Matchups not yet published for 2027.</desc>' +
      hdr.map(function (h, i) { return '<text class="ts" x="' + (xs[i] + 50) + '" y="22" text-anchor="middle">' + h + '</text>'; }).join('') +
      b('c-gray', xs[0], 40, n(15), n(18)) + b('c-gray', xs[0], 120, n(16), n(17)) +
      b('c-blue', xs[1], 40, n(9), 'vs R1 winner') + b('c-blue', xs[1], 120, n(10), 'vs R1 winner') +
      b('c-blue', xs[1], 200, n(11), n(14)) + b('c-blue', xs[1], 280, n(12), n(13)) +
      b('c-teal', xs[2], 40, n(5), 'vs R2 winner') + b('c-teal', xs[2], 120, n(6), 'vs R2 winner') + b('c-teal', xs[2], 200, n(7), 'vs R2 winner') + b('c-teal', xs[2], 280, n(8), 'vs R2 winner') +
      b('c-purple', xs[3], 40, n(1), 'vs R3 winner') + b('c-purple', xs[3], 120, n(2), 'vs R3 winner') + b('c-purple', xs[3], 200, n(3), 'vs R3 winner') + b('c-purple', xs[3], 280, n(4), 'vs R3 winner') +
      b('c-gray', xs[4], 100, 'Semifinal', 'Winners meet') + b('c-gray', xs[4], 260, 'Semifinal', 'Winners meet') +
      b('c-amber', xs[5], 190, 'Championship', 'Sun, March 14') +
      '<g fill="none" style="stroke:var(--border-strong)" stroke-width="1">' +
      '<path d="M110 60 H122"/><path d="M110 140 H122"/>' +
      '<path d="M222 60 H234"/><path d="M222 140 H234"/><path d="M222 220 H234"/><path d="M222 300 H234"/>' +
      '<path d="M334 60 H346"/><path d="M334 140 H346"/><path d="M334 220 H346"/><path d="M334 300 H346"/>' +
      '<path d="M446 60 H452 V120 H458"/><path d="M446 140 H452 V120"/><path d="M446 220 H452 V280 H458"/><path d="M446 300 H452 V280"/>' +
      '<path d="M558 120 H564 V210 H570"/><path d="M558 280 H564 V210"/></g></svg>';
  }

  // 11-team bracket (Big East): seeds 1-5 bye into the quarterfinals; 6-11 play round 1 (8v9, 7v10, 6v11).
  function bigEastBracket(s, sp) {
    var sfx = {};
    (sp || []).forEach(function (l) { sfx[l.favorite] = l.spread === 0 ? ' (PK)' : ' (' + l.spread.toFixed(1).replace(/\.0$/, '') + ')'; });
    var n = function (k) { return k + ' ' + s[k - 1] + (sfx[s[k - 1]] || ''); };
    return '<svg width="100%" viewBox="0 0 680 360" role="img"><title>Big East 2027 men\'s tournament bracket, projected from current ratings</title><desc>11-team single-elimination bracket with teams projected from current ratings. Seeds 1-5 bye into the quarterfinals. Matchups not yet published for later rounds.</desc>' +
      '<text class="ts" x="88" y="22" text-anchor="middle">First round</text><text class="ts" x="258" y="22" text-anchor="middle">Quarterfinals</text><text class="ts" x="428" y="22" text-anchor="middle">Semifinals</text><text class="ts" x="598" y="22" text-anchor="middle">Final</text>' +
      box('c-gray', 30, 40, n(8), n(9)) + box('c-gray', 30, 200, n(7), n(10)) + box('c-gray', 30, 280, n(6), n(11)) +
      box('c-teal', 200, 40, n(1), 'vs R1 winner') + box('c-teal', 200, 120, n(4), n(5)) + box('c-teal', 200, 200, n(2), 'vs R1 winner') + box('c-teal', 200, 280, n(3), 'vs R1 winner') +
      box('c-purple', 370, 100, 'Semifinal', 'Winners meet') + box('c-purple', 370, 260, 'Semifinal', 'Winners meet') +
      box('c-amber', 540, 190, 'Championship', 'Sat, March 13') +
      '<g fill="none" style="stroke:var(--border-strong)" stroke-width="1">' +
      '<path d="M146 60 H200"/><path d="M146 220 H200"/><path d="M146 300 H200"/>' +
      '<path d="M316 60 H324 V120 H370"/><path d="M316 140 H324 V120"/><path d="M316 220 H324 V280 H370"/><path d="M316 300 H324 V280"/>' +
      '<path d="M486 120 H494 V210 H540"/><path d="M486 280 H494 V210"/></g></svg>';
  }

  // 9-team bracket (Pac-12): play-in 8v9 on day one; seeds 1-2 double bye to the semis; seeds 3-4 bye to the quarterfinals.
  function pac12Bracket(s, sp) {
    var sfx = {};
    (sp || []).forEach(function (l) { sfx[l.favorite] = l.spread === 0 ? ' (PK)' : ' (-' + l.spread.toFixed(1).replace(/\.0$/, '') + ')'; });
    var short = { 'Washington St': 'Wash. St', 'Colorado St': 'Colo. St' };
    var n = function (k) { var t = s[k - 1]; return k + ' ' + (short[t] || t) + (sfx[t] || ''); };
    return '<svg width="100%" viewBox="0 0 680 320" role="img"><title>Pac-12 2027 men\'s tournament bracket, projected from current ratings</title><desc>9-team single-elimination bracket. Play-in between seeds 8 and 9. Seeds 1-2 double bye to the semifinals; seeds 3-4 single bye to the quarterfinals.</desc>' +
      '<text class="ts" x="88" y="22" text-anchor="middle">First round</text><text class="ts" x="258" y="22" text-anchor="middle">Quarterfinals</text><text class="ts" x="428" y="22" text-anchor="middle">Semifinals</text><text class="ts" x="598" y="22" text-anchor="middle">Final</text>' +
      box('c-gray', 30, 40, n(8), n(9)) + box('c-gray', 30, 120, n(5), 'vs 8/9 winner') + box('c-gray', 30, 240, n(6), n(7)) +
      box('c-teal', 200, 120, n(4), 'vs 5/8-9 winner') + box('c-teal', 200, 240, n(3), 'vs 6/7 winner') +
      box('c-purple', 370, 100, n(1), 'vs QF winner') + box('c-purple', 370, 220, n(2), 'vs QF winner') +
      box('c-amber', 540, 160, 'Championship', 'Sat, March 13') +
      '<g fill="none" style="stroke:var(--border-strong)" stroke-width="1">' +
      '<path d="M76 80 V120"/><path d="M146 140 H200"/><path d="M146 260 H200"/>' +
      '<path d="M316 140 H340 V120 H370"/><path d="M316 260 H340 V220 H370"/>' +
      '<path d="M486 120 H508 V180 H540"/><path d="M486 240 H508 V180"/></g></svg>';
  }

  // 8-team bracket (Big West, MAC): seeds 1-2 double bye to the semis; seeds 3-4 bye to the quarterfinals; 5-8 first round.
  function eightBracket(s, sp, topSeed, botSeed, finalLabel) {
    var sfx = {};
    (sp || []).forEach(function (l) { sfx[l.favorite] = l.spread === 0 ? ' (PK)' : ' (-' + l.spread.toFixed(1).replace(/\.0$/, '') + ')'; });
    var short = { 'Cal St Northridge': 'CSUN', 'UC Santa Barbara': 'UCSB', 'UC San Diego': 'UCSD', 'Sacramento St': 'Sac. St', 'Eastern Michigan': 'E. Michigan', 'Bowling Green': 'Bowling Gr.', 'Western Michigan': 'W. Michigan', 'Cal St Fullerton': 'Cal St Full.', 'San Jose St': 'San Jose St' };
    var n = function (k) { var t = s[k - 1]; return k + ' ' + (short[t] || t) + (sfx[t] || ''); };
    return '<svg width="100%" viewBox="0 0 680 220" role="img"><title>8-team conference tournament bracket, projected from current ratings</title><desc>Single-elimination bracket. Seeds 1-2 double bye to the semifinals; seeds 3-4 bye to the quarterfinals; seeds 5-8 play first round.</desc>' +
      '<text class="ts" x="88" y="22" text-anchor="middle">First round</text><text class="ts" x="258" y="22" text-anchor="middle">Quarterfinals</text><text class="ts" x="428" y="22" text-anchor="middle">Semifinals</text><text class="ts" x="598" y="22" text-anchor="middle">Final</text>' +
      box('c-gray', 30, 40, n(5), n(8)) + box('c-gray', 30, 120, n(6), n(7)) +
      box('c-teal', 200, 40, n(topSeed), 'vs 5/8 winner') + box('c-teal', 200, 120, n(botSeed), 'vs 6/7 winner') +
      box('c-purple', 370, 40, n(1), 'vs QF winner') + box('c-purple', 370, 120, n(2), 'vs QF winner') +
      box('c-amber', 540, 80, 'Championship', finalLabel) +
      '<g fill="none" style="stroke:var(--border-strong)" stroke-width="1">' +
      '<path d="M146 60 H200"/><path d="M146 140 H200"/><path d="M316 60 H370"/><path d="M316 140 H370"/><path d="M486 60 H508 V120 H540"/><path d="M486 140 H508 V120"/></g></svg>';
  }

  // 10-team bracket (Mountain West): seeds 1-6 bye into the quarterfinals; 7-10 first round.
  function mwBracket(s, sp) {
    var sfx = {};
    (sp || []).forEach(function (l) { sfx[l.favorite] = l.spread === 0 ? ' (PK)' : ' (-' + l.spread.toFixed(1).replace(/\.0$/, '') + ')'; });
    var short = { 'Cal St Northridge': 'CSUN', 'UC Santa Barbara': 'UCSB', 'UC San Diego': 'UCSD', 'Sacramento St': 'Sac. St', 'Eastern Michigan': 'E. Michigan', 'Bowling Green': 'Bowling Gr.', 'Western Michigan': 'W. Michigan', 'Cal St Fullerton': 'Cal St Full.', 'San Jose St': 'San Jose St' };
    var n = function (k) { var t = s[k - 1]; return k + ' ' + (short[t] || t) + (sfx[t] || ''); };
    return '<svg width="100%" viewBox="0 0 680 360" role="img"><title>Mountain West 2027 men\'s tournament bracket, projected from current ratings</title><desc>10-team single-elimination bracket. Seeds 1-6 bye into the quarterfinals; seeds 7-10 play first round.</desc>' +
      '<text class="ts" x="88" y="22" text-anchor="middle">First round</text><text class="ts" x="258" y="22" text-anchor="middle">Quarterfinals</text><text class="ts" x="428" y="22" text-anchor="middle">Semifinals</text><text class="ts" x="598" y="22" text-anchor="middle">Final</text>' +
      box('c-gray', 30, 40, n(8), n(9)) + box('c-gray', 30, 200, n(7), n(10)) +
      box('c-teal', 200, 40, n(1), 'vs 8/9 winner') + box('c-teal', 200, 120, n(4), n(5)) + box('c-teal', 200, 200, n(2), 'vs 7/10 winner') + box('c-teal', 200, 280, n(3), n(6)) +
      box('c-purple', 370, 100, 'Semifinal', 'Winners meet') + box('c-purple', 370, 260, 'Semifinal', 'Winners meet') +
      box('c-amber', 540, 180, 'Championship', 'Sat, March 13') +
      '<g fill="none" style="stroke:var(--border-strong)" stroke-width="1">' +
      '<path d="M146 60 H200"/><path d="M146 220 H200"/><path d="M316 60 H340 V120 H370"/><path d="M316 140 H340 V120"/><path d="M316 220 H340 V280 H370"/><path d="M316 300 H340 V280"/><path d="M486 120 H508 V200 H540"/><path d="M486 280 H508 V200"/></g></svg>';
  }

  function box(cls, x, y, a, b) {
    return '<g class="' + cls + '"><rect x="' + x + '" y="' + y + '" width="116" height="40" rx="8" stroke-width="0.5"/>' +
      '<text class="ts" x="' + (x + 58) + '" y="' + (y + 17) + '" text-anchor="middle">' + a + '</text>' +
      '<text class="ts" x="' + (x + 58) + '" y="' + (y + 32) + '" text-anchor="middle">' + b + '</text></g>';
  }

  function card(name, c) {
    var ps = c.projected_seeds;
    var sp = c.projected_spreads && c.projected_spreads.lines;
    var bracket = !ps ? '<p class="page-note">Bracket pending.</p>' : '<div class="ct-bracket">' + (name === 'ACC' ? accBracket(ps.seeds, sp) : name === 'Big Ten' ? big10Bracket(ps.seeds, sp) : name === 'SEC' ? big12Bracket(ps.seeds, sp, 'Sun, March 14') : name === 'Big East' ? bigEastBracket(ps.seeds, sp) : name === 'Pac-12' ? pac12Bracket(ps.seeds, sp) : name === 'Big West' ? eightBracket(ps.seeds, sp, 3, 4, 'Sat, March 13') : name === 'MAC' ? eightBracket(ps.seeds, sp, 4, 3, 'Sat, March 13') : name === 'Mountain West' ? mwBracket(ps.seeds, sp) : big12Bracket(ps.seeds, sp)) + '</div>';
    return '<section class="ct-card"><h2>' + esc(name) + '</h2>' + bracket +
      '<p class="ct-meta"><strong>Dates:</strong> ' + esc(c.dates || 'TBD') + '<br><strong>Venue:</strong> ' + esc(c.venue || 'TBD') + '</p></section>';
  }

  function show(d, name) {
    var body = document.getElementById('ct-body');
    if (d.conferences[name]) {
      body.innerHTML = card(name, d.conferences[name]);
    } else {
      body.innerHTML = '<section class="ct-card"><h2>' + esc(name) + '</h2><p class="page-note">Bracket pending.</p></section>';
    }
  }

  function show(d, name) {
    var body = document.getElementById('ct-body');
    if (d.conferences[name]) {
      body.innerHTML = card(name, d.conferences[name]);
    } else {
      body.innerHTML = '<section class="ct-card"><h2>' + esc(name) + '</h2><p class="page-note">Bracket pending.</p></section>';
    }
  }

  var templates = fetch('data/cbk_conference_tournament_templates_2027.json', { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });

  templates
    .then(function (d) {
      var verified = Object.keys(d.conferences);
      var pending = (d.pending_conferences || []).filter(function (n) { return !d.conferences[n]; });
      var powerSix = ['ACC', 'Big Ten', 'Big 12', 'SEC', 'Big East', 'Pac-12'];
      var everyone = verified.concat(pending);
      var rest = everyone.filter(function (n) { return powerSix.indexOf(n) < 0; })
        .sort(function (a, b) { return a.localeCompare(b); });
      var all = powerSix.filter(function (n) { return everyone.indexOf(n) >= 0; }).concat(rest);
      var bar = document.getElementById('ct-tabs');
      var first = all.filter(function (n) { return d.conferences[n]; })[0] || all[0];
      bar.innerHTML = all.map(function (n) {
        return '<button type="button" class="ct-tab' + (n === first ? ' active' : '') + (d.conferences[n] ? '' : ' pending') +
          '" data-conf="' + esc(n) + '">' + esc(n) + '</button>';
      }).join('');
      bar.addEventListener('click', function (e) {
        var b = e.target.closest('.ct-tab');
        if (!b) return;
        bar.querySelectorAll('.ct-tab').forEach(function (t) { t.classList.toggle('active', t === b); });
        show(d, b.getAttribute('data-conf'));
      });
      document.getElementById('ct-count').textContent = verified.length + ' verified, ' + pending.length + ' pending';
      show(d, first);
    })
    .catch(function () {
      document.getElementById('load-error').hidden = false;
    });
})();
