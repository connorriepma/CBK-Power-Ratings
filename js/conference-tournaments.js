// Conference Tournaments: 2027 bracket formats from data/cbk_conference_tournament_templates_2027.json. Display only.
(function () {
  'use strict';

  var esc = window.CBK.esc;

  function row(label, value) {
    return '<tr><th>' + esc(label) + '</th><td>' + esc(value) + '</td></tr>';
  }

  function card(name, c) {
    var byes = c.byes || {};
    var fr = c.first_round_pairings || {};
    return '<section class="ct-card"><h2>' + esc(name) + '</h2>' +
      '<table class="ct-table"><tbody>' +
      row('Dates', c.dates || 'TBD') +
      row('Venue', c.venue || 'TBD') +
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
