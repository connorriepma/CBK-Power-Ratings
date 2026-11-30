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
  function big12Bracket(s, sp) {
    var sfx = {};
    (sp || []).forEach(function (l) { sfx[l.favorite] = l.spread === 0 ? ' (PK)' : ' (' + l.spread.toFixed(1).replace(/\.0$/, '') + ')'; });
    var short = { 'Oklahoma St': 'Okla. St', 'West Virginia': 'W. Virginia' };
    var n = function (k) { var t = short[s[k - 1]] || s[k - 1]; return k + ' ' + t + (sfx[s[k - 1]] || ''); };
    return '<svg width="100%" viewBox="0 0 680 360" role="img"><title>Big 12 2027 men\'s tournament bracket, projected from current ratings</title><desc>16-team single-elimination bracket with teams projected from current ratings. Matchups not yet published for 2027.</desc>' +
      '<text class="ts" x="76" y="22" text-anchor="middle">Round 1</text><text class="ts" x="208" y="22" text-anchor="middle">Round 2</text><text class="ts" x="340" y="22" text-anchor="middle">Quarterfinals</text><text class="ts" x="472" y="22" text-anchor="middle">Semifinals</text><text class="ts" x="604" y="22" text-anchor="middle">Final</text>' +
      box('c-gray', 18, 40, n(9), n(16)) + box('c-gray', 18, 120, n(10), n(15)) + box('c-gray', 18, 200, n(11), n(14)) + box('c-gray', 18, 280, n(12), n(13)) +
      box('c-blue', 150, 40, n(5), 'vs R1 winner') + box('c-blue', 150, 120, n(6), 'vs R1 winner') + box('c-blue', 150, 200, n(7), 'vs R1 winner') + box('c-blue', 150, 280, n(8), 'vs R1 winner') +
      box('c-teal', 282, 40, n(1), 'vs R2 winner') + box('c-teal', 282, 120, n(2), 'vs R2 winner') + box('c-teal', 282, 200, n(3), 'vs R2 winner') + box('c-teal', 282, 280, n(4), 'vs R2 winner') +
      box('c-purple', 414, 100, 'Semifinal', 'Winners meet') + box('c-purple', 414, 260, 'Semifinal', 'Winners meet') +
      box('c-amber', 546, 190, 'Championship', 'Sat, March 13') +
      '<g fill="none" style="stroke:var(--border-strong)" stroke-width="1">' +
      '<path d="M134 60 H150"/><path d="M134 140 H150"/><path d="M134 220 H150"/><path d="M134 300 H150"/>' +
      '<path d="M266 60 H282"/><path d="M266 140 H282"/><path d="M266 220 H282"/><path d="M266 300 H282"/>' +
      '<path d="M398 60 H406 V120 H414"/><path d="M398 140 H406 V120"/><path d="M398 220 H406 V280 H414"/><path d="M398 300 H406 V280"/>' +
      '<path d="M530 120 H538 V210 H546"/><path d="M530 280 H538 V210"/></g></svg>';
  }

  function box(cls, x, y, a, b) {
    return '<g class="' + cls + '"><rect x="' + x + '" y="' + y + '" width="116" height="40" rx="8" stroke-width="0.5"/>' +
      '<text class="ts" x="' + (x + 58) + '" y="' + (y + 17) + '" text-anchor="middle">' + a + '</text>' +
      '<text class="ts" x="' + (x + 58) + '" y="' + (y + 32) + '" text-anchor="middle">' + b + '</text></g>';
  }

  function card(name, c) {
    var ps = c.projected_seeds;
    var sp = c.projected_spreads && c.projected_spreads.lines;
    var bracket = !ps ? '<p class="page-note">Bracket pending.</p>' : '<div class="ct-bracket">' + (name === 'ACC' ? accBracket(ps.seeds, sp) : big12Bracket(ps.seeds, sp)) + '</div>';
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

  // Conference average rating, the same measure as the Conference Rankings page (highest first).
  function rankIndex(model) {
    var by = {};
    model.teams.forEach(function (t) {
      var r = model.current[t.key];
      if (typeof r !== 'number') return;
      (by[t.conference] = by[t.conference] || []).push(r);
    });
    var avg = Object.keys(by).map(function (cn) {
      return { cn: cn, a: by[cn].reduce(function (x, y) { return x + y; }, 0) / by[cn].length };
    });
    avg.sort(function (x, y) { return y.a - x.a || x.cn.localeCompare(y.cn); });
    var idx = {};
    avg.forEach(function (x, i) { idx[x.cn] = i; });
    return idx;
  }

  var templates = fetch('data/cbk_conference_tournament_templates_2027.json', { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  var ranks = window.CBK.load().then(rankIndex).catch(function () { return {}; });

  Promise.all([templates, ranks])
    .then(function (both) {
      var d = both[0], idx = both[1];
      var verified = Object.keys(d.conferences);
      var pending = (d.pending_conferences || []).filter(function (n) { return !d.conferences[n]; });
      var powerSix = ['ACC', 'Big 12', 'Big East', 'Big Ten', 'Pac-12', 'SEC'].sort(function (a, b) {
        var ia = idx[a] === undefined ? 1e9 : idx[a], ib = idx[b] === undefined ? 1e9 : idx[b];
        return ia - ib || a.localeCompare(b);
      });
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
