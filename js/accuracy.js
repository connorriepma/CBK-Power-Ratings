// Model Accuracy page: how far the published line is from the final margin, overall, by size of spread and by week.
// Read-only. It never changes a rating, spread or simulation.
(function () {
  'use strict';

  var C = window.CBK;
  var M = window.CBKMissesMath;
  var A = window.CBKAccuracyMath;
  var X = window.CBKMarketMath;
  var GOAL = 9.65;
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  var model, rows = [], conf = {}, market = {};
  function lookup(e) { return model.buyGame({ date: e.date, home: e.home, away: e.away }); }
  function $(id) { return document.getElementById(id); }
  function fmtDate(iso) { var p = iso.split('-'); return MON[+p[1] - 1] + ' ' + (+p[2]); }
  function sgn(x, d) { var t = Math.abs(x).toFixed(d == null ? 1 : d); return (+t === 0 ? '' : x > 0 ? '+' : '\u2212') + t; }
  var DASH = '<span class="muted">&mdash;</span>';



  // Line chart (season-to-date and daily MAE) over a bar panel (daily change in the season figure). Days with 10+ games only.
  function renderChart() {
    var d = A.byDay(rows, 10);
    if (d.length < 2) { $('ac-goal').innerHTML = $('ac-chart').innerHTML = '<div class="ms-empty"><b>Not enough days yet</b>The chart starts once two days have 10 or more games.</div>'; return; }
    var W = 860, L = 44, R = 118, T = 12, H1 = 250, GAP = 34, H2 = 110, B = 24;
    var H = T + H1 + GAP + H2 + B, pw = W - L - R;
    var lo = 7, hi = 13, i;
    d.forEach(function (x) { if (x.mae < lo) lo = Math.floor(x.mae); if (x.mae > hi) hi = Math.ceil(x.mae); });
    var chgs = d.map(function (x) { return x.chg || 0; });
    var cmin = Math.min(-0.1, Math.min.apply(null, chgs)), cmax = Math.max(0.1, Math.max.apply(null, chgs));
    cmin = Math.floor(cmin * 10) / 10; cmax = Math.ceil(cmax * 10) / 10;
    var xs = function (k) { return L + (d.length === 1 ? 0 : k * pw / (d.length - 1)); };
    var y1 = function (v) { return T + (hi - v) / (hi - lo) * H1; };
    var top2 = T + H1 + GAP;
    var y2 = function (v) { return top2 + (cmax - v) / (cmax - cmin) * H2; };
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Season-to-date and daily MAE by day, with the daily change in season MAE below" class="ac-svg">';
    for (i = lo; i <= hi; i++) s += '<line x1="' + L + '" x2="' + (L + pw) + '" y1="' + y1(i) + '" y2="' + y1(i) + '" class="ac-grid"/><text x="' + (L - 6) + '" y="' + (y1(i) + 4) + '" text-anchor="end" class="ac-ax">' + i + '</text>';
    for (i = Math.round(cmin * 10); i <= Math.round(cmax * 10); i += 2) s += '<line x1="' + L + '" x2="' + (L + pw) + '" y1="' + y2(i / 10) + '" y2="' + y2(i / 10) + '" class="' + (i === 0 ? 'ac-zero' : 'ac-grid') + '"/><text x="' + (L - 6) + '" y="' + (y2(i / 10) + 4) + '" text-anchor="end" class="ac-ax">' + (i > 0 ? '+' : i < 0 ? '−' : '') + Math.abs(i / 10).toFixed(1) + '</text>';
    s += '<text x="' + L + '" y="' + (top2 - 8) + '" class="ac-cap">Daily change in season MAE (up = got worse)</text>';
    var pts = function (f, y) { return d.map(function (x, k) { return xs(k).toFixed(1) + ',' + y(f(x)).toFixed(1); }).join(' '); };
    s += '<polyline points="' + pts(function (x) { return x.mae; }, y1) + '" class="ac-day"/>';
    s += '<polyline points="' + pts(function (x) { return x.cum; }, y1) + '" class="ac-cum"/>';
    var bw = Math.max(3, Math.min(18, pw / d.length * 0.6));
    d.forEach(function (x, k) {
      var tip = fmtDate(x.date) + ': ' + x.n + ' games, daily MAE ' + x.mae.toFixed(2) + ', season ' + x.cum.toFixed(2) + (x.chg === null ? '' : ', change ' + sgn(x.chg, 2));
      s += '<circle cx="' + xs(k).toFixed(1) + '" cy="' + y1(x.mae).toFixed(1) + '" r="3" class="ac-dot"><title>' + tip + '</title></circle>';
      if (x.chg !== null) {
        var yy = y2(Math.max(x.chg, 0)), hh = Math.abs(y2(x.chg) - y2(0));
        s += '<rect x="' + (xs(k) - bw / 2).toFixed(1) + '" y="' + yy.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(hh, 1).toFixed(1) + '" class="ac-bar"><title>' + tip + '</title></rect>';
      }
    });
    var last = d[d.length - 1];
    // End labels: sorted top to bottom and pushed apart so they never overlap.
    var labs = [
      { y: y1(last.cum), t: 'Season ' + last.cum.toFixed(2), c: 'ac-lab-cum' },
      { y: y1(last.mae), t: fmtDate(last.date) + ' ' + last.mae.toFixed(2), c: 'ac-lab-day' }
    ].sort(function (p, q) { return p.y - q.y; });
    for (i = 1; i < labs.length; i++) if (labs[i].y < labs[i - 1].y + 16) labs[i].y = labs[i - 1].y + 16;
    labs.forEach(function (l) { s += '<text x="' + (L + pw + 8) + '" y="' + (l.y + 4).toFixed(1) + '" class="ac-lab ' + l.c + '">' + l.t + '</text>'; });
    var every = Math.max(1, Math.ceil(d.length / 8));
    d.forEach(function (x, k) { if (k % every === 0) s += '<text x="' + xs(k).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle" class="ac-ax">' + fmtDate(x.date) + '</text>'; });
    s += '</svg>';
    $('ac-chart').innerHTML = '<div class="ac-key"><span class="ac-k-cum">Season to date</span><span class="ac-k-day">Daily</span></div>' + s +
      '<div class="ms-foot">Days with 10 or more games (' + d.length + ' days). Smaller days still count toward the season line. Hover a point or bar for the numbers; the By week table below gives the weekly picture.</div>';
  }



  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var NOTE = {
    day: 'Season MAE is the running average through that day, counting every game. Change is against the previous day in the table, so with the 50+ filter on it spans any skipped days.',
    week: 'Weeks run Monday to Sunday and are labeled by their Monday. Season MAE is the running average through that week; change is against the previous week.',
    month: 'Season MAE is the running average through the end of that month; change is against the previous month.'
  };

  function renderPeriod() {
    var by = $('ac-by').value, d, label, head;
    $('ac-bigwrap').hidden = by !== 'day';
    if (by === 'conf') { renderConf(); return; }
    if (by === 'day') { d = A.byDay(rows, $('ac-big').checked ? 50 : 1); label = function (x) { return fmtDate(x.key); }; head = 'Date'; }
    else if (by === 'week') { d = A.byWeek(rows, M.weekStart); label = function (x) { return fmtDate(x.key); }; head = 'Week of'; }
    else { d = A.byMonth(rows); label = function (x) { return MONTHS[+x.key.slice(5) - 1] + ' ' + x.key.slice(0, 4); }; head = 'Month'; }
    d = d.slice().reverse();
    $('ac-period').innerHTML = '<div class="ms-scroll"><table><thead><tr><th>' + head + '</th><th>Games</th><th>MAE</th><th>Season MAE</th><th>Change</th><th>Favorite vs line</th></tr></thead><tbody>' +
      d.map(function (x) {
        return '<tr><td data-l="' + head + '" class="ms-date">' + label(x) + '</td><td data-l="Games" class="ms-num">' + x.n + '</td><td data-l="MAE" class="ms-num">' + x.mae.toFixed(2) +
          '</td><td data-l="Season MAE" class="ms-num">' + x.cum.toFixed(2) + '</td><td data-l="Change" class="ms-num">' + (x.chg === null ? DASH : sgn(x.chg, 2)) +
          '</td><td data-l="Favorite vs line" class="ms-num">' + sgn(x.bias) + '</td></tr>';
      }).join('') + '</tbody></table></div><div class="ms-foot">' + NOTE[by] + '</div>';
  }

  function renderPower() {
    var p = A.powerSplit(rows, conf);
    var line = function (label, o) { return '<tr><td data-l="Group" class="ms-date">' + label + '</td><td data-l="Games" class="ms-num">' + o.n + '</td><td data-l="MAE" class="ms-num">' + (o.mae === null ? DASH : o.mae.toFixed(2)) + '</td></tr>'; };
    $('ac-power').innerHTML = '<div class="ms-scroll"><table><thead><tr><th>Group</th><th>Games</th><th>MAE</th></tr></thead><tbody>' +
      line('All rated games', p.all) + line('Any power-conference team', p.any) + line('Power vs power', p.both) + line('No power-conference team', p.neither) +
      '</tbody></table></div><div class="ms-foot">Power conferences: ' + A.POWER.join(', ') + '.</div>';
  }

  // How the Draft Kings line moved between the open and the close compared with the model's line. Toward = the close landed
  // nearer the model than the open did. Read it as the result of betting the model's side at the opening number.
  function renderMove() {
    var games = X.join(rows, market, 'Draft Kings'), s = X.movement(games);
    if (!s.n) { $('ac-move-sum').innerHTML = ''; $('ac-move').innerHTML = '<div class="ms-empty"><b>No opening lines yet</b>Opening and closing lines are saved for finished games.</div>'; return; }
    var pct = function (x) { return (x * 100).toFixed(1) + '%'; };
    $('ac-move-sum').innerHTML =
      '<div><b>' + pct(s.pctToward) + '</b><span>Closed toward the model (' + s.toward + ' of ' + s.n + ')</span></div>' +
      '<div><b>' + pct(s.pctAway) + '</b><span>Closed away from the model (' + s.away + ')</span></div>' +
      '<div><b>' + sgn(s.avg, 2) + '</b><span>Avg move toward the model (pts)</span></div>' +
      '<div><b>' + s.flat + '</b><span>Did not move</span></div>';
    $('ac-move').innerHTML = '<div class="ms-scroll"><table><thead><tr><th>Model vs open</th><th>Games</th><th>Toward</th><th>Away</th><th>No move</th><th>Avg move toward</th></tr></thead><tbody>' +
      X.moveByGap(games).filter(function (b) { return b.n; }).map(function (b) {
        var label = b.hi === null ? b.lo + '+ pts' : b.lo + '\u2013' + b.hi + ' pts';
        return '<tr><td data-l="Model vs open" class="ms-date">' + label + '</td><td data-l="Games" class="ms-num">' + b.n + '</td><td data-l="Toward" class="ms-num">' + b.toward +
          ' (' + pct(b.pctToward) + ')</td><td data-l="Away" class="ms-num">' + b.away + ' (' + pct(b.pctAway) + ')</td><td data-l="No move" class="ms-num">' + b.flat +
          '</td><td data-l="Avg move toward" class="ms-num">' + sgn(b.avg, 2) + '</td></tr>';
      }).join('') + '</tbody></table></div><div class="ms-foot">Every finished game with a Draft Kings opening and closing line where the model\u2019s line differed from the open. ' +
      'Toward means the closing line landed nearer the model\u2019s number than the opening line did, so betting the model\u2019s side at the open beat the close. ' +
      'The average is in points and is the same thing as the model side\u2019s average closing line value.</div>';
  }

  function renderGoal() {
    var g = A.goal(rows, GOAL, [500, 1000, 2000, 4000]);
    var ok = g.gap <= 0;
    $('ac-goal').innerHTML =
      '<div class="ms-sum"><div><b>' + GOAL.toFixed(2) + '</b><span>Season goal (MAE)</span></div>' +
      '<div><b>' + g.mae.toFixed(2) + '</b><span>Season to date</span></div>' +
      '<div><b>' + (ok ? 'On goal' : sgn(g.gap, 2)) + '</b><span>' + (ok ? 'At or under the goal' : 'Points above the goal') + '</span></div></div>' +
      '<div class="ms-scroll"><table><thead><tr><th>If the next games are</th><th>They need to average</th></tr></thead><tbody>' +
      g.needs.map(function (x) {
        return '<tr><td data-l="Next games" class="ms-date">' + x.next.toLocaleString() + '</td><td data-l="Needed MAE" class="ms-num">' + x.need.toFixed(2) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  var confSort = { col: 'n', dir: -1 };
  function renderConf() {
    var d = A.byConference(rows, conf);
    d.sort(function (a, b) {
      var x = confSort.col === 'conf' ? a.conf : a[confSort.col], y = confSort.col === 'conf' ? b.conf : b[confSort.col];
      return (x < y ? -1 : x > y ? 1 : 0) * confSort.dir;
    });
    var th = function (col, label) { return '<th class="ac-sort" data-col="' + col + '">' + label + (confSort.col === col ? (confSort.dir < 0 ? ' \u25BE' : ' \u25B4') : '') + '</th>'; };
    $('ac-period').innerHTML = '<div class="ms-scroll"><table><thead><tr>' + th('conf', 'Conference') + th('n', 'Games') + th('mae', 'MAE') + '</tr></thead><tbody>' +
      d.map(function (x) {
        return '<tr><td data-l="Conference" class="ms-date">' + x.conf + '</td><td data-l="Games" class="ms-num">' + x.n + '</td><td data-l="MAE" class="ms-num">' + x.mae.toFixed(2) + '</td></tr>';
      }).join('') + '</tbody></table></div><div class="ms-foot">Every rated game a conference\u2019s teams played, including games against other conferences; a game counts once for each conference involved. Click a column to sort. Small conferences have few games, so one bad day moves their number a lot.</div>';
    Array.prototype.forEach.call($('ac-period').querySelectorAll('.ac-sort'), function (h) {
      h.addEventListener('click', function () {
        var c = h.getAttribute('data-col');
        confSort = { col: c, dir: confSort.col === c ? -confSort.dir : (c === 'conf' ? 1 : c === 'mae' ? -1 : -1) };
        renderConf();
      });
    });
  }

  function render() {
    var st = M.summary(rows);
    $('ac-count').textContent = rows.length + (rows.length === 1 ? ' rated game' : ' rated games');
    if (!st) {
      $('ac-sum').innerHTML = '';
      $('ac-chart').innerHTML = $('ac-power').innerHTML = $('ac-line').innerHTML = $('ac-period').innerHTML = '<div class="ms-empty"><b>No results yet</b>Games show up here once final scores are saved on the Schedule page.</div>';
      return;
    }
    $('ac-sum').innerHTML =
      '<div><b>' + st.mae.toFixed(2) + '</b><span>MAE (pts)</span></div>' +
      '<div><b>' + sgn(st.bias) + '</b><span>Favorite vs line (avg pts)</span></div>' +
      '<div><b>' + st.n + '</b><span>Games</span></div>';


    renderGoal();
    renderMove();
    renderChart();
    renderPeriod();
    renderPower();
    renderConf();

    var lines = M.byLine(rows).filter(function (b) { return b.n; });
    $('ac-line').innerHTML = '<div class="ms-scroll"><table><thead><tr><th>Spread</th><th>Games</th><th>MAE</th><th>Avg line</th><th>Avg favorite margin</th><th>Favorite vs line</th><th>Favorite vs line (W-L)</th></tr></thead><tbody>' +
      lines.map(function (b) {
        var label = b.hi === null ? b.lo + '+' : b.lo + '\u2013' + b.hi;
        return '<tr><td data-l="Spread" class="ms-date">' + label + '</td>' +
          '<td data-l="Games" class="ms-num">' + b.n + '</td>' +
          '<td data-l="MAE" class="ms-num">' + b.mae.toFixed(2) + '</td>' +
          '<td data-l="Avg line" class="ms-num">' + b.avgLine.toFixed(1) + '</td>' +
          '<td data-l="Avg favorite margin" class="ms-num">' + sgn(b.avgMargin) + '</td>' +
          '<td data-l="Favorite vs line" class="ms-num">' + sgn(b.bias) + '</td>' +
          '<td data-l="Favorite vs line (W-L)" class="ms-num">' + b.covered + '-' + b.lost + (b.pushed ? '-' + b.pushed : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>';

    $('ac-foot').textContent = 'MAE (mean absolute error) is the average number of points the final margin landed from the line, ignoring direction. ' +
      '“Favorite vs line” is the favorite’s margin minus the line: positive means favorites did better than the line said on average, and zero means no bias. ' +
      'Spread is the size of the published line going into the game. Games against unrated opponents are left out.';
  }

  C.load().then(function (m) {
    model = m;
    m.teams.forEach(function (t) { conf[t.key] = t.conference; });
    $('ac-big').addEventListener('change', renderPeriod);
    $('ac-by').addEventListener('change', renderPeriod);
    C.getJSON('data/market_lines.json').catch(function () { return {}; }).then(function (mk) { market = mk || {}; render(); });
    rows = M.fromLog(m.log, lookup);
    document.addEventListener('cbk-results', function () { rows = M.fromLog(model.log, lookup); render(); });
    render();
  }).catch(function (err) {
    console.error(err);
    $('load-error').hidden = false;
  });
})();
