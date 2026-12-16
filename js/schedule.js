// Schedule page: one day at a time, with spreads and win probabilities.
(function () {
  'use strict';

  var C = window.CBK;
  var esc = C.esc;
  var Store = window.CBKStore;
  var Games = window.CBKGames;
  var model, dates = [], dayIndex = 0, entryMode = false;

  var daySelect = document.getElementById('day-select');
  var confFilter = document.getElementById('conf-filter');
  var confOnly = document.getElementById('conf-only');
  var sortBy = document.getElementById('sort-by');
  var teamSearch = document.getElementById('team-search');
  var searchDate = null;
  var dayAll = [], dayDate = null; // the games on the day being shown (conference filters applied, search ignored)
  var top25 = document.getElementById('top25-only');
  var prevBtn = document.getElementById('day-prev');
  var nextBtn = document.getElementById('day-next');
  var master = document.getElementById('schedule-master');
  var toggle = document.getElementById('entry-toggle');
  var signOut = document.getElementById('owner-signout');
  var entryNote = document.getElementById('entry-note');
  var panel = document.getElementById('owner-panel');
  var gamesById = {};
  var gameTimes = {}; // 'date|team|team' (teams sorted) -> UTC tip time, from data/game_times.json
  var PT = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', minute: '2-digit' });
  var tot = null; // { base, cfg, results, off } for the projected totals column; null if its data did not load

  function fmtDayHeader(iso) {
    return C.parseDate(iso).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  }
  function fmtDayOption(iso) {
    return C.parseDate(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  }

  function confOf(name) {
    var t = model.byName[name];
    return t ? t.conference : null;
  }

  function filteredGames() {
    var c = confFilter.value;
    return model.games.filter(function (g) {
      if (confOnly.checked && !g.conf) return false;
      if (top25.checked && !(model.ap[g.home] || model.ap[g.away])) return false;
      if (!c) return true;
      return confOf(g.home) === c || confOf(g.away) === c;
    });
  }

  function lineHTML(g) { return Games.lineHTML(model, g); }
  function probHTML(g) { return Games.probHTML(model, g); }

  // Projected total: preseason total plus the two teams' offsets from final scores (js/totals-math.js).
  function totalHTML(g) {
    var Tm = window.CBKTotals;
    if (tot.results !== model.results) {
      var rp = Tm.replay(tot.base, tot.cfg, model.results);
      tot.results = model.results; tot.off = rp.off; tot.byId = {};
      rp.log.forEach(function (l) { tot.byId[l.id] = l; });
    }
    if (g.result) {
      // Finished game: show the total going into it (like the spread), then the real total and Over/Under.
      var l = tot.byId[g.id];
      if (!l) return '<div class="g-total"></div>';
      var line = Tm.roundHalf(l.pred), actual = l.actual;
      var miss = actual - line, missTxt = (miss > 0 ? '+' : '') + miss.toFixed(1);
      return '<div class="g-total done" title="Final total ' + actual + '. Miss: ' + missTxt + ' (actual minus total). Exact total going in: ' +
        l.pred.toFixed(2) + '">' + line.toFixed(1) + '</div>';
    }
    var hk = C.teamKey(g.home), ak = C.teamKey(g.away), h = tot.base.teams[hk], a = tot.base.teams[ak];
    if (!h || !a) return '<div class="g-total"></div>';
    var exact = Tm.matchup(tot.base, h, a).total + tot.off[hk] + tot.off[ak];
    return '<div class="g-total" title="Exact total: ' + exact.toFixed(2) + '">' + Tm.roundHalf(exact).toFixed(1) + '</div>';
  }

  function gameRowHTML(g) {
    return '<div class="g-row no-date has-prob' + (tot ? ' has-total' : '') + '">' +
      '<div class="g-tag ' + (g.conf ? '' : 'nc') + '">' + esc(model.confTag(g)) + '</div>' +
      '<div class="g-opp"' + combinedTip(g) + '>' + matchupHTML(g) + '</div>' +
      lineHTML(g) + (tot ? totalHTML(g) : '') + probHTML(g) + '</div>';
  }

  // Hover tip on the matchup: the two teams' current ratings added together (the number the day's games are sorted by).
  function combinedTip(g) {
    var c = Games.combinedRating(model, g);
    if (c === null) return '';
    var h = model.current[C.teamKey(g.home)], a = model.current[C.teamKey(g.away)];
    function r(v) { return C.fmtRating(C.roundHalf(v)); }   // same half-point rounding as the Ratings page
    var s = Games.gameScore(model, g);
    return ' title="' + esc('Combined rating: ' + r(c) + ' (' + g.home + ' ' + r(h) + ' + ' + g.away + ' ' + r(a) + ')' +
      '\nGame score: ' + s.toFixed(1) + ' (combined rating \u2212 ' + Games.SPREAD_WEIGHT + ' \u00d7 predicted spread)') + '"';
  }

  // The day's order: best games first (combined rating, the default), smallest predicted spread first, or by tip time.
  // Games the choice cannot rank (no rating, no confirmed time) go last, in best-first order.
  function sortDay(games) {
    var best = Games.sortByScore(model, games), mode = sortBy.value;
    if (mode === 'blend') return best;
    if (mode === 'best') return Games.sortBestFirst(model, games);
    var rank = {};
    best.forEach(function (g, i) { rank[g.id] = i; });
    function key(g) {
      if (mode === 'spread') return combinedKnown(g) ? Math.abs(model.exactMargin(g)) : null;
      var iso = gameTimes[[g.date].concat([g.home, g.away].sort()).join('|')];
      return iso && !isNaN(new Date(iso)) ? new Date(iso).getTime() : null;
    }
    function combinedKnown(g) { return Games.combinedRating(model, g) !== null; }
    return best.slice().sort(function (x, y) {
      var kx = key(x), ky = key(y);
      if (kx === null && ky === null) return rank[x.id] - rank[y.id];
      if (kx === null) return 1;
      if (ky === null) return -1;
      return kx - ky || rank[x.id] - rank[y.id];
    });
  }

  // Tip time in Pacific Time, only for games not yet played and only when the API had a real time.
  function timeHTML(g) {
    var iso = gameTimes[[g.date].concat([g.home, g.away].sort()).join('|')];
    if (!iso) return '';
    var d = new Date(iso);
    return isNaN(d) ? '' : ' <span class="g-time" title="Tip time, Pacific Time">' + esc(PT.format(d)) + ' PT</span>';
  }

  function timeNote(dayGames) {
    return dayGames.some(function (g) { return !g.result && timeHTML(g); })
      ? '<div class="g-footnote">Tip times are Pacific Time (PT), shown only when the API has a confirmed time.</div>' : '';
  }

  function matchupHTML(g) {
    var site = g.neutral && g.site ? ' <span class="g-site">' + esc(g.site) + '</span>' : '';
    var A = model.apTag(g.away) + esc(g.away), H = model.apTag(g.home) + esc(g.home);
    var m = g.neutral ? A + ' vs ' + H + '*' + (model.hcaMod(g).length ? '&Dagger;' : '') + site : A + ' @ ' + H + (model.hcaMod(g).length ? '&Dagger;' : '');
    var alt = model.altitude(g);
    if (alt) m += ' <span class="g-site" title="Plays at ' + alt.toLocaleString('en-US') + ' ft elevation">&#9968;&#xFE0F;</span>';
    if (g.travelMiles) m += ' <span class="g-site">&#9992;&#xFE0E; ' + g.travelMiles.toLocaleString('en-US') + ' mi</span>';
    var tip = g.result ? '' : timeHTML(g);
    return g.dateTbd ? m + ' <span class="g-site">Date TBA</span>' : m + tip;
  }

  function entryRowHTML(g) {
    var r = g.result;
    function input(label, v) {
      return '<input class="sc-in" type="text" inputmode="numeric" maxlength="3" autocomplete="off" aria-label="' +
        esc(label) + ' score" value="' + (r ? v : '') + '">';
    }
    return '<div class="g-row no-date entry">' +
      '<div class="g-tag ' + (g.conf ? '' : 'nc') + '">' + esc(model.confTag(g)) + '</div>' +
      '<div class="g-opp">' + matchupHTML(g) + '</div>' +
      '<div class="g-entry" data-gid="' + esc(g.id) + '">' + input(g.away, r && r.away) +
      '<span class="sc-at">' + (g.neutral ? 'vs' : '@') + '</span>' + input(g.home, r && r.home) +
      '<span class="sc-ok" aria-live="polite"></span></div></div>';
  }

  // Footnote for games that carry a modified home court (hcaMod in schedule.json).
  function hcaNote(dayGames) {
    var seen = {}, out = [];
    dayGames.forEach(function (g) {
      model.hcaMod(g).forEach(function (m) {
        var t = m.team + ' ' + Math.round(m.pct * 100) + '% of its home court (+' + (Math.round(m.pts * 100) / 100) + ' pts)';
        if (!seen[t]) { seen[t] = 1; out.push(t); }
      });
    });
    return out.length ? '<div class="g-footnote">&Dagger; modified HCA: ' + out.map(esc).join('; ') + '</div>' : '';
  }

  function travelNote(dayGames) {
    return dayGames.some(function (g) { return g.travelMiles; })
      ? '<div class="g-footnote">&#9992;&#xFE0E; long conference trip: miles the road team travels (a note only; ratings and spreads are not adjusted)</div>' : '';
  }

  function altNote(dayGames) {
    return dayGames.some(function (g) { return model.altitude(g); })
      ? '<div class="g-footnote">&#9968;&#xFE0F; played at altitude (host campus at or above ' + C.ALTITUDE_FT.toLocaleString('en-US') + ' ft). A note only; ratings and spreads are not adjusted.</div>' : '';
  }

  // "23/25 final": how many of the day's games have a final score entered. Not shown for days still in the future
  // with nothing entered.
  function finalCountText() {
    var finals = dayAll.filter(function (g) { return g.result; }).length;
    if (!finals && dayDate > todayISO()) return '';
    return ' &middot; ' + finals + '/' + dayAll.length + ' final';
  }
  function updateFinalCount() {
    var el = master.querySelector('.final-count');
    if (el) el.innerHTML = finalCountText();
  }

  function dayHTML(date, dayGames, total) {
    var n = dayGames.length;
    var count = (total && total !== n ? n + ' of ' + total : n) + ' game' + ((total || n) === 1 ? '' : 's');
    if (entryMode) {
      return '<div class="day-group">' +
        '<div class="day-header">' + fmtDayHeader(date) + ' &middot; ' + count + '<span class="final-count">' + finalCountText() + '</span></div>' +
        '<div class="schedule-list">' + dayGames.map(entryRowHTML).join('') + '</div>' +
        '<div class="g-footnote">* designates neutral site &middot; scores are entered away first, then home</div>' + hcaNote(dayGames) + travelNote(dayGames) + altNote(dayGames) + '</div>';
    }
    return '<div class="day-group">' +
      '<div class="day-header">' + fmtDayHeader(date) + ' &middot; ' + count + '<span class="final-count">' + finalCountText() + '</span></div>' +
      '<div class="schedule-list">' +
      '<div class="g-head day' + (tot ? ' has-total' : '') + '"><div></div><div>Matchup</div><div>Spread</div>' + (tot ? '<div class="r">Total</div>' : '') + '<div class="r">Win % / Final</div></div>' +
      dayGames.map(gameRowHTML).join('') + '</div>' +
      '<div class="g-footnote">* designates neutral site &middot; line shown is the home team&rsquo;s</div>' + timeNote(dayGames) + hcaNote(dayGames) + travelNote(dayGames) + altNote(dayGames) +
      '<div class="g-footnote">Win % comes from the predicted margin: a typical game lands about ' + C.SIGMA +
      ' points away from it. The spread is the exact predicted margin rounded to the nearest 0.5, so win % and spread agree. Hover a spread to see the exact line.</div>' +
      (tot ? '<div class="g-footnote">Total is the projected combined score, rounded to the nearest 0.5. Hover it to see the exact number. Once a game is final it shows the total going into the game (hover for the final total and the miss, actual minus total). Games against non-D1 opponents have no total.</div>' : '') +
      '</div>';
  }

  function normName(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, ''); }

  function renderDay(index) {
    if (!dates.length) {
      teamSearch.hidden = true;
      master.innerHTML = '<div class="schedule-empty">No games match this filter</div>';
      prevBtn.disabled = nextBtn.disabled = true;
      return;
    }
    dayIndex = Math.max(0, Math.min(dates.length - 1, index));
    var date = dates[dayIndex];
    var allDay = sortDay(filteredGames().filter(function (g) { return g.date === date; }));
    dayAll = allDay; dayDate = date;
    // A new day starts with a clean search box.
    if (date !== searchDate) { teamSearch.value = ''; searchDate = date; }
    teamSearch.hidden = false;
    var q = normName(teamSearch.value);
    var dayGames = q ? allDay.filter(function (g) { return normName(g.home).indexOf(q) !== -1 || normName(g.away).indexOf(q) !== -1; }) : allDay;
    master.innerHTML = q && !dayGames.length
      ? '<div class="day-group"><div class="day-header">' + fmtDayHeader(date) + ' &middot; 0 of ' + allDay.length + ' games<span class="final-count">' + finalCountText() + '</span></div><div class="schedule-empty">No team on this day matches &ldquo;' + esc(teamSearch.value.trim()) + '&rdquo;</div></div>'
      : dayHTML(date, dayGames, allDay.length);
    daySelect.value = String(dayIndex);
    prevBtn.disabled = dayIndex === 0;
    nextBtn.disabled = dayIndex === dates.length - 1;
  }

  // Rebuild the date list for the current filters, keeping the same day (or the next day with games).
  function rebuildDates(keepDate) {
    var games = filteredGames();
    var seen = {};
    dates = games.map(function (g) { return g.date; })
      .filter(function (d) { return seen[d] ? false : (seen[d] = true); })
      .sort();
    daySelect.innerHTML = dates.map(function (d, i) {
      return '<option value="' + i + '">' + fmtDayOption(d) + '</option>';
    }).join('');
    var idx = 0;
    if (keepDate) {
      var k = dates.findIndex(function (d) { return d >= keepDate; });
      idx = k === -1 ? dates.length - 1 : k;
    }
    document.getElementById('schedule-count').textContent =
      games.length === model.games.length
        ? model.games.length + ' games loaded'
        : games.length + ' of ' + model.games.length + ' games';
    renderDay(idx);
  }

  // ---- Owner-only score entry ----
  function setNote(text, isError) {
    entryNote.textContent = text;
    entryNote.className = 'entry-note' + (isError ? ' err' : '');
  }

  function errorText(err) {
    if (err.status === 401) return 'GitHub rejected the token. Sign out and add a new one.';
    if (err.status === 403 || err.status === 404) return 'The token cannot write to this repo. It needs Contents: Read and write on CBK-Power-Ratings.';
    if (err.status === 422) return 'GitHub could not save this change. Reload the page and try again.';
    return 'Could not save: ' + err.message;
  }

  function activate(rows) {
    model.setResults(rows);
    entryMode = true;
    toggle.classList.add('on');
    toggle.textContent = 'Done';
    signOut.hidden = false;
    setNote('Scores save to GitHub as you enter them and appear on the public site within a couple of minutes.', false);
    renderDay(dayIndex);
  }

  function exitEntry() {
    entryMode = false;
    toggle.classList.remove('on');
    toggle.textContent = 'Enter scores';
    signOut.hidden = true;
    setNote('', false);
    renderDay(dayIndex);
  }

  function showPanel(message) {
    panel.hidden = false;
    document.getElementById('owner-msg').textContent = message || '';
    document.getElementById('token-input').focus();
  }

  function startEntry() {
    if (!Store.getToken()) { showPanel(); return; }
    setNote('Loading the latest results from GitHub\u2026', false);
    Store.refresh().then(activate).catch(function (err) {
      if (err.status === 401) Store.clearToken();
      setNote('', false);
      showPanel(err.status === 401 ? 'GitHub rejected the token.' : errorText(err));
    });
  }

  function saveToken() {
    var input = document.getElementById('token-input');
    var value = input.value.trim();
    if (!value) return;
    Store.setToken(value);
    document.getElementById('owner-msg').textContent = 'Checking the token\u2026';
    Store.refresh().then(function (rows) {
      input.value = '';
      panel.hidden = true;
      activate(rows);
    }).catch(function (err) {
      Store.clearToken();
      document.getElementById('owner-msg').textContent =
        err.status === 401 ? 'GitHub rejected that token.' : errorText(err);
    });
  }

  function parseScore(v) {
    v = v.trim();
    if (v === '') return null;
    return /^\d{1,3}$/.test(v) ? Number(v) : NaN;
  }

  function lockedLine(g) {
    var s = model.homeSpread(g);            // home margin: positive means the home team is favored
    return s === null ? null : (s === 0 ? 0 : -s);
  }

  function existingResult(g) {
    var hk = C.teamKey(g.home), ak = C.teamKey(g.away);
    return model.results.filter(function (r) {
      return r.date === g.date && r.home === hk && r.away === ak;
    })[0];
  }

  function onScoreChange(e) {
    var input = e.target;
    if (!input.classList || !input.classList.contains('sc-in')) return;
    var wrap = input.closest('.g-entry');
    var g = gamesById[wrap.getAttribute('data-gid')];
    var fields = wrap.querySelectorAll('.sc-in');
    var mark = wrap.querySelector('.sc-ok');
    var away = parseScore(fields[0].value), home = parseScore(fields[1].value);
    var hk = C.teamKey(g.home), ak = C.teamKey(g.away);
    var label = g.away + ' @ ' + g.home + ' (' + g.date + ')';

    function done(rows) { model.setResults(rows); updateFinalCount(); mark.textContent = '\u2713'; mark.title = 'Saved'; setNote('', false); }
    function failed(err) { mark.textContent = '!'; mark.title = errorText(err); setNote(errorText(err), true); }

    if (away === null && home === null) {
      if (!g.result) { mark.textContent = ''; return; }
      mark.textContent = '\u2026';
      Store.remove(g.date, hk, ak, 'Remove result: ' + label).then(done, failed);
      return;
    }
    if (away === null || home === null) { mark.textContent = ''; setNote('Enter both scores to save this game.', false); return; }
    if (isNaN(away) || isNaN(home)) { mark.textContent = '!'; setNote('Scores must be whole numbers.', true); return; }
    if (away === home) { mark.textContent = '!'; setNote('A basketball game cannot end in a tie.', true); return; }

    var existing = existingResult(g);
    var entry = {
      date: g.date, home: hk, away: ak, neutral: !!g.neutral,
      homeScore: home, awayScore: away,
      line: existing && 'line' in existing ? existing.line : lockedLine(g),
      ts: new Date().toISOString()
    };
    // Keep the buy-game points inside the locked line so the site can show them after ratings move on.
    var kept = existing && 'line' in existing ? existing.buy : (model.buyGame(g) || {}).bonus;
    if (kept) entry.buy = kept;
    mark.textContent = '\u2026';
    Store.upsert(entry, 'Result: ' + g.away + ' ' + away + ', ' + g.home + ' ' + home + ' (' + g.date + ')').then(done, failed);
  }

  function todayISO() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  C.load().then(function (m) {
    model = m;
    model.games.forEach(function (g) { gamesById[g.id] = g; });

    var confs = {};
    model.games.forEach(function (g) {
      [g.home, g.away].forEach(function (n) { var c = confOf(n); if (c) confs[c] = true; });
    });
    confFilter.innerHTML = '<option value="">All Conferences</option>' +
      Object.keys(confs).sort().map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + '</option>'; }).join('');

    daySelect.addEventListener('change', function () { renderDay(Number(daySelect.value)); });
    prevBtn.addEventListener('click', function () { renderDay(dayIndex - 1); });
    nextBtn.addEventListener('click', function () { renderDay(dayIndex + 1); });
    confFilter.addEventListener('change', function () { rebuildDates(dates[dayIndex]); });
    confOnly.addEventListener('change', function () { rebuildDates(dates[dayIndex]); });
    sortBy.addEventListener('change', function () { renderDay(dayIndex); });
    teamSearch.addEventListener('input', function () { renderDay(dayIndex); });
    top25.addEventListener('change', function () { rebuildDates(dates[dayIndex]); });

    toggle.addEventListener('click', function () { if (entryMode) exitEntry(); else startEntry(); });
    signOut.addEventListener('click', function () { Store.clearToken(); exitEntry(); });
    master.addEventListener('change', onScoreChange);
    document.getElementById('token-save').addEventListener('click', saveToken);
    document.getElementById('token-input').addEventListener('keydown', function (e) { if (e.key === 'Enter') saveToken(); });
    document.getElementById('token-cancel').addEventListener('click', function () { panel.hidden = true; });
    // The entry button is shown only to the owner: a saved token, or the #owner link for first-time setup.
    toggle.hidden = !(Store.getToken() || location.hash === '#owner');

    // The totals column is optional: if its files do not load, the page looks exactly as it did before.
    // Tip times (data/game_times.json, written by the schedule sync) are optional too: no file, no times.
    var timesReady = fetch('data/game_times.json', { cache: 'no-cache' }).then(function (res) { return res.ok ? res.json() : {}; })
      .then(function (d) { gameTimes = d || {}; }, function () {});
    return Promise.all(['data/totals/base.json', 'data/rating_config.json'].map(function (p) {
      return fetch(p, { cache: 'no-cache' }).then(function (res) { if (!res.ok) throw new Error(p); return res.json(); });
    })).then(function (d) { if (window.CBKTotals) tot = { base: d[0], cfg: d[1], results: null, off: null }; }, function () {}).then(function () { return timesReady; }).then(function () {
      rebuildDates(todayISO());
    });
  }).catch(function (err) {
    console.error(err);
    document.getElementById('load-error').hidden = false;
  });
})();
