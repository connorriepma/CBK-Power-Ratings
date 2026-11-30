// Conference Tournaments: 2027 bracket formats from data/cbk_conference_tournament_templates_2027.json. Display only.
(function () {
  'use strict';

  var esc = window.CBK.esc;

  // 15-team bracket: seeds 1-4 double bye, seeds 5-9 first-round bye, seeds 10-15 play round 1. Matchups not published.
  var ACC_BRACKET = '<svg width="100%" viewBox="0 0 680 360" role="img"><title>ACC 2027 men\'s tournament bracket template</title><desc>15-team single-elimination bracket. Seeds 1-4 get a double bye to the quarterfinals, seeds 5-9 get a first-round bye, seeds 10-15 play in round 1. Matchups not yet published.</desc>' +
    '<text class="ts" x="76" y="22" text-anchor="middle">Round 1</text><text class="ts" x="208" y="22" text-anchor="middle">Round 2</text><text class="ts" x="340" y="22" text-anchor="middle">Quarterfinals</text><text class="ts" x="472" y="22" text-anchor="middle">Semifinals</text><text class="ts" x="604" y="22" text-anchor="middle">Final</text>' +
    [60, 160, 260].map(function (y) { return box('c-gray', 18, y, 'Seeds 10–15', 'Pairing TBD'); }).join('') +
    [40, 120, 200, 280].map(function (y) { return box('c-blue', 150, y, 'Seeds 5–9', 'vs winner'); }).join('') +
    [40, 120, 200, 280].map(function (y) { return box('c-teal', 282, y, 'Seeds 1–4', 'vs winner'); }).join('') +
    [100, 260].map(function (y) { return box('c-purple', 414, y, 'Semifinal', 'Winners meet'); }).join('') +
    box('c-amber', 546, 190, 'Championship', 'Sat, March 13') +
    '<g fill="none" style="stroke:var(--border-strong)" stroke-width="1">' +
    '<path d="M134 80 H142 V60 H150"/><path d="M134 180 H142 V140 H150"/><path d="M134 280 H142 V220 H150"/>' +
    '<path d="M266 60 H282"/><path d="M266 140 H282"/><path d="M266 220 H282"/><path d="M266 300 H282"/>' +
    '<path d="M398 60 H406 V120 H414"/><path d="M398 140 H406 V120"/><path d="M398 220 H406 V280 H414"/><path d="M398 300 H406 V280"/>' +
    '<path d="M530 120 H538 V210 H546"/><path d="M530 280 H538 V210"/></g></svg>';

  function box(cls, x, y, a, b) {
    return '<g class="' + cls + '"><rect x="' + x + '" y="' + y + '" width="116" height="40" rx="8" stroke-width="0.5"/>' +
      '<text class="ts" x="' + (x + 58) + '" y="' + (y + 17) + '" text-anchor="middle">' + a + '</text>' +
      '<text class="ts" x="' + (x + 58) + '" y="' + (y + 32) + '" text-anchor="middle">' + b + '</text></g>';
  }

  function row(label, value) {
    return '<tr><th>' + esc(label) + '</th><td>' + esc(value) + '</td></tr>';
  }

  function card(name, c) {
    var byes = c.byes || {};
    var fr = c.first_round_pairings || {};
    var bracket = name === 'ACC' ? '<div class="ct-bracket">' + ACC_BRACKET + '</div>' : '<p class="page-note">Bracket pending.</p>';
    return '<section class="ct-card"><h2>' + esc(name) + '</h2>' + bracket +
      '<p class="ct-meta"><strong>Dates:</strong> ' + esc(c.dates || 'TBD') + '<br><strong>Venue:</strong> ' + esc(c.venue || 'TBD') + '</p>' +
      '<table class="ct-table"><tbody>' +
      row('Field', c.team_count + ' teams') +
      row('Qualifiers', c.qualifiers) +
      row('Seeding', c.seeding_method) +
      row('Byes', 'Seeds 1–4: ' + (byes.seeds_1_4 || 'none') + '. Seeds 5–9: ' + (byes.seeds_5_9 || 'none') + '.') +
      row('First round', fr.status || 'TBD') +
      '</tbody></table></section>';
  }

  fetch('data/cbk_conference_tournament_templates_2027.json', { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (d) {
      var names = Object.keys(d.conferences);
      document.getElementById('ct-count').textContent = names.length + ' verified, ' +
        (d.pending_conferences || []).length + ' pending';
      document.getElementById('ct-body').innerHTML =
        names.map(function (n) { return card(n, d.conferences[n]); }).join('') +
        '<p class="page-note">Pending: ' + esc((d.pending_conferences || []).join(', ')) + '.</p>';
    })
    .catch(function () {
      document.getElementById('load-error').hidden = false;
    });
})();
