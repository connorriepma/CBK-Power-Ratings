// Leans tab: lines the owner likes but has no money on. Reads data/leans.json and grades each lean against the final scores the
// model already holds from data/results.json. A lean has no odds, units or book: only a record. It never touches a rating, spread or simulation.
(function () {
  'use strict';

  var C = window.CBK;
  var M = window.CBKPlaysMath;
  var Store = window.CBKStore;
  var esc = C.esc;
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    // Bet types: the label in the entry form, and the value saved in plays.json. Plays saved before moneyline existed have no type: spread.
  var BADGE = {
    win: ['pl-b-win', '✓', 'Win'], loss: ['pl-b-loss', '✕', 'Loss'],
    push: ['pl-b-push', '=', 'Push'], pending: ['pl-b-pend', '○', 'Pending']
  };

  var closes = {};   // data/market_lines.json: the saved closing line for each finished game
  var upcoming = {};   // data/upcoming_lines.json: Draft Kings opening line for games not played yet
  var model, raw = [], rows = [], gamesById = {}, byDate = {}, dates = [];
  var coll = Store.collection('leans.json'), editMode = false, owner, form, addBtn, editingId = null;
  function $(id) { return document.getElementById(id); }

  function fmtDate(iso) {
    var p = String(iso).split('-');
    return p.length === 3 ? MON[+p[1] - 1] + ' ' + (+p[2]) : String(iso);
  }
  function todayISO() {
    var d = new Date();
    function z(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate());
  }
  // When the play was entered, in the viewer's local time: "Oct 30, 12:22 PM". Empty for a play saved without a timestamp.
  function fmtEntered(ts) {
    var d = ts ? new Date(ts) : null;
    if (!d || isNaN(d.getTime())) return '';
    var h = d.getHours(), m = d.getMinutes();
    return MON[d.getMonth()] + ' ' + d.getDate() + ', ' + (h % 12 || 12) + ':' + (m < 10 ? '0' : '') + m + ' ' + (h < 12 ? 'AM' : 'PM');
  }
  function gameLabel(g) { return g.neutral ? g.away + ' vs ' + g.home + '*' : g.away + ' @ ' + g.home; }
  function signed(n) { return (n > 0 ? '+' : '') + String(n); }
  function tone(n) { return n > 0.004 ? 'pos' : n < -0.004 ? 'neg' : ''; }

  function norm(d) {
    if (!d || !d.id || !d.gameId || !d.date || !d.home || !d.away || !d.pick) return null;
    if (typeof d.line !== 'number') return null;
    return {
      id: String(d.id), gameId: String(d.gameId), date: String(d.date), home: String(d.home), away: String(d.away),
      neutral: !!d.neutral, pick: String(d.pick), type: 'spread', line: d.line,
      modelLine: typeof d.modelLine === 'number' ? d.modelLine : null, ts: d.ts ? String(d.ts) : ''
    };
  }

  // Attach the grade: the pick's score and the opponent's, and win/loss/push against the line (or outright for a moneyline).
  function evaluate(p) {
    var g = gamesById[p.gameId], r = g && g.result;
    var e = { p: p, result: null, pickScore: null, oppScore: null, opp: '' };
    if (!r) return e;
    var pk = C.teamKey(p.pick), hk = C.teamKey(g.home), ak = C.teamKey(g.away);
    if (pk !== hk && pk !== ak) return e;
    var homePick = pk === hk;
    e.pickScore = homePick ? r.home : r.away;
    e.oppScore = homePick ? r.away : r.home;
    e.opp = homePick ? g.away : g.home;
    e.result = M.grade(e.pickScore, e.oppScore, p.line);
    // An underdog (taking points) that won the game outright. A pick'em has no underdog side, so it is not counted.
    e.dogWin = p.line > 0 && e.pickScore > e.oppScore;
    e.dog = p.line > 0;
    return e;
  }

  // Your line minus the model's line, both from the side you took. Positive: you got a better number than the model.
  // A moneyline play has no line to compare, so it has no edge.
  function edgeOf(p) { return p.modelLine === null ? null : p.line - p.modelLine; }

  // Draft Kings spreads for the pick's side (negative = the pick is favored). Reference book is Draft Kings, else the first book listed.
  // The file's convention is the site's: negative = home favored, so the away side flips the sign.
  function dkLine(p, rec) {
    var lines = rec && rec.lines, ln = lines && (lines['Draft Kings'] || lines[Object.keys(lines)[0]]);
    return ln || null;
  }
  function sideOf(p, v) {
    if (typeof v !== 'number') return null;
    var x = C.teamKey(p.pick) === C.teamKey(p.home) ? v : -v;
    return x === 0 ? 0 : x;
  }
  // Closing line: only saved once the game is final. Opening line: also known before the game, from the upcoming lines file.
  function closeOf(p) { var ln = dkLine(p, closes[p.gameId]); return ln ? sideOf(p, ln.spread) : null; }
  function openOf(p) { var ln = dkLine(p, closes[p.gameId] || upcoming[p.gameId]); return ln ? sideOf(p, ln.open) : null; }
  function vsOpenOf(p) { var o = openOf(p); return o === null ? null : M.clv(p.line, o); }
  function clvOf(p) { var c = closeOf(p); return c === null ? null : M.clv(p.line, c); }
  // Average of the vs-spread margin (the pick's margin plus the line you took) across graded leans.
  function coverBox(list) {
    var g = list.filter(function (e) { return e.result; });
    if (!g.length) return '';
    var avg = g.reduce(function (t, e) { return t + (e.pickScore - e.oppScore + e.p.line); }, 0) / g.length;
    return '<div><b class="' + tone(avg) + '">' + (avg > 0.004 ? '+' : '') + avg.toFixed(1) + '</b><span>Avg vs spread (pts)</span></div>';
  }
  function openBox(list) {
    var vals = list.map(function (e) { return vsOpenOf(e.p); }).filter(function (v) { return v !== null; });
    if (!vals.length) return '';
    var avg = vals.reduce(function (t, v) { return t + v; }, 0) / vals.length;
    return '<div><b class="' + tone(avg) + '">' + (avg > 0.004 ? '+' : '') + avg.toFixed(1) + '</b><span>Avg vs open (pts)</span></div>';
  }
  // How the Draft Kings line moved from open to close compared with the line you took: nearer your number, further, or not at all.
  function moveCounts(list) {
    var r = { toward: 0, away: 0, flat: 0 };
    list.forEach(function (e) {
      var o = openOf(e.p), c = closeOf(e.p);
      if (o === null || c === null) return;
      var d = Math.abs(e.p.line - c) - Math.abs(e.p.line - o);
      if (d < 0) r.toward++; else if (d > 0) r.away++; else r.flat++;
    });
    return r;
  }
  function clvBoxes(list) {
    var vals = list.map(function (e) { return clvOf(e.p); }).filter(function (v) { return v !== null; }), s = M.summarizeClv(vals);
    if (!s.n) return '';
    return '<div><b class="' + tone(s.avg) + '">' + (s.avg > 0.004 ? '+' : '') + s.avg.toFixed(1) + '</b><span>Avg CLV (pts)</span></div>' +
      '<div><b>' + s.beat + '/' + s.n + '</b><span>Beat the close</span></div>';
  }

  function filtered() {
    var st = $('pl-status').value;
    var from = $('pl-from').value, to = $('pl-to').value;
    return rows.map(evaluate).filter(function (e) {
      return (!st || (st === 'dogwin' ? e.dogWin : (e.result || 'pending') === st)) &&
        (!from || e.p.date >= from) && (!to || e.p.date <= to);
    }).sort(function (a, b) {
      if (a.p.date !== b.p.date) return a.p.date < b.p.date ? 1 : -1;       // newest game date first
      return (b.p.ts || '').localeCompare(a.p.ts || '') || gameLabel(a.p).localeCompare(gameLabel(b.p));
    });
  }

  function summaryHTML(s) {
    function box(val, label, cls) { return '<div><b class="' + (cls || '') + '">' + val + '</b><span>' + label + '</span></div>'; }
    return box(s.w + '-' + s.l + '-' + s.p, 'ATS record (W-L-P)') +
      box(s.winPct === null ? '&mdash;' : M.fmtPct(s.winPct, false), 'Win %');
  }

  function openCell(p) {
    var v = vsOpenOf(p);
    return v === null ? '<span class="pl-none">&mdash;</span>' : '<span class="pl-num ' + tone(v) + '">' + signed(v) + '</span><small>opened ' + M.fmtLine(openOf(p)) + '</small>';
  }

  function clvCell(p) {
    var v = clvOf(p);
    return v === null ? '<span class="pl-none">&mdash;</span>' : '<span class="pl-num ' + tone(v) + '">' + signed(v) + '</span><small>closed ' + M.fmtLine(closeOf(p)) + '</small>';
  }

  // How much the lean won or lost by against the line you took: the pick's margin plus the line. Empty until there is a final score.
  // Covered by 2.5 on a +1.5 line means the pick lost by 1 or won by 4 and so on; a push is exactly 0.
  function marginCell(e) {
    if (e.pickScore === null) return '<span class="pl-none">&mdash;</span>';
    var d = e.pickScore - e.oppScore + e.p.line;
    return d === 0 ? 'Push' : '<span class="pl-num ' + (d > 0 ? 'pos' : 'neg') + '">' + (d > 0 ? 'Won by ' : 'Lost by ') + String(Math.abs(d)) + '</span>';
  }

  function rowHTML(e) {
    var p = e.p, b = BADGE[e.result || 'pending'], edge = edgeOf(p);
    var mdl = p.modelLine === null ? '&mdash;'
      : '<span class="pl-num">' + M.fmtLine(p.modelLine) + '</span>' +
        (edge === null ? '' : '<small class="' + tone(edge) + '">edge ' + signed(edge) + '</small>');
    var res = '<span class="pl-badge ' + b[0] + '"><span aria-hidden="true">' + b[1] + '</span>' + b[2] + '</span>' + (e.dogWin ? ' <span class="pl-badge pl-b-dog">Outright</span>' : '') +
      (e.result ? '<small>' + esc(p.pick) + ' ' + e.pickScore + ', ' + esc(e.opp) + ' ' + e.oppScore + '</small>' : '');
    return '<tr class="pl-row">' +
      '<td data-l="Date" class="pl-date"><span>' + fmtDate(p.date) + (editMode ? '<br><a href="#" data-edit="' + esc(p.id) + '">edit</a>' : '') + '</span></td>' +
      '<td data-l="Game">' + (p.neutral ? esc(p.away) + ' vs ' + esc(p.home) + '*' : esc(p.away) + ' @ ' + esc(p.home)) + '</td>' +
      '<td data-l="Lean" class="pl-play"><span><b>' + esc(p.pick) + '</b> <span class="pl-num">' + M.fmtLine(p.line) + '</span></span></td>' +
      '<td data-l="Model" class="pl-mdl"><span>' + mdl + '</span></td>' +
      '<td data-l="vs Open" class="pl-mdl"><span>' + openCell(p) + '</span></td>' +
      '<td data-l="CLV" class="pl-mdl"><span>' + clvCell(p) + '</span></td>' +
      '<td data-l="Entered" class="pl-ent">' + (fmtEntered(p.ts) || '<span class="pl-none">&mdash;</span>') + '</td>' +
      '<td data-l="Result" class="pl-res"><span>' + res + '</span></td>' +
      '<td data-l="vs spread" class="pl-mar">' + marginCell(e) + '</td></tr>';
  }

  function render() {
    if (!model) return;
    var list = filtered();
    $('pl-count').textContent = rows.length + ' lean' + (rows.length === 1 ? '' : 's');
    $('pl-sum').innerHTML = summaryHTML(M.summarize(list.map(function (e) {
      return { result: e.result, units: 1, odds: -110 };
    }))) + coverBox(list) + openBox(list) + clvBoxes(list);
    var dogs = list.filter(function (e) { return e.dog && e.result; }), dogWins = dogs.filter(function (e) { return e.dogWin; }).length;
    var mv = moveCounts(list), mvText = (mv.toward + mv.away + mv.flat) ? 'Draft Kings moved toward your number in ' + mv.toward + ' leans, away in ' + mv.away + ' and not at all in ' + mv.flat + '. ' : '';
    $('pl-foot').textContent = list.length
      ? mvText + (dogs.length ? 'Underdogs that won outright: ' + dogWins + ' of ' + dogs.length + ' underdog leans played. ' : '') + 'Leans are lines you like but have no money on, so there are no odds or units: only a record. A moneyline lean wins if the team wins the game outright. ' +
        'Entered is when you first saved the lean, in your local time; editing a lean does not change it. ' +
        'Edge (spread leans only) is your line minus the model’s line from the same side, saved when the lean was entered: positive means you got a better number than the model. ' +
        'vs Open and CLV compare your line with the Draft Kings opening and closing lines, from the same side, in points: positive means you got a better number. CLV fills in once the game is final and the closing line is saved.'
      : '';
    if (!list.length) {
      var filteredOut = rows.length > 0;
      $('pl-body').innerHTML = '<div class="pl-empty"><b>' + (filteredOut ? 'No leans match these filters' : 'No leans yet') + '</b>' +
        (filteredOut ? 'Clear a filter to see the rest.' : 'Leans are picked from the schedule by the site owner. Each one grades itself once the final score is saved.') + '</div>';
      return;
    }
    $('pl-body').innerHTML = '<div class="pl-scroll"><table><thead><tr><th>Game date</th><th>Game</th><th>Lean</th>' +
      '<th>Model</th><th>vs Open</th><th>CLV</th><th>Entered</th><th>Result</th><th>vs spread</th></tr></thead><tbody>' +
      list.map(rowHTML).join('') + '</tbody></table></div>';
  }

  function find(id) { return raw.filter(function (r) { return r.id === id; })[0]; }

  function setRaw(list) { raw = list; rows = raw.map(norm).filter(Boolean); render(); }

  // ---- Owner entry ----
  function fillSelect(sel, items, selected) {
    sel.innerHTML = '<option value=""></option>' + items.map(function (i) {
      return '<option value="' + esc(i.v) + '">' + esc(i.t) + '</option>';
    }).join('');
    sel.value = selected || '';
    if (sel.selectedIndex < 0) sel.selectedIndex = 0;
  }
  function fillDates(selected) {
    fillSelect($('ed-date'), dates.map(function (d) {
      var n = byDate[d].length;
      return { v: d, t: C.parseDate(d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) + ' · ' + n + ' game' + (n === 1 ? '' : 's') };
    }), selected);
  }
  function fillGames(date, selected) {
    var games = (byDate[date] || []).slice().sort(function (a, b) { return a.home.localeCompare(b.home); });
    fillSelect($('ed-game'), games.map(function (g) { return { v: g.id, t: gameLabel(g) }; }), selected);
  }
  function fillPicks(gameId, selected) {
    var g = gamesById[gameId];
    fillSelect($('ed-pick'), g ? [{ v: g.away, t: g.away }, { v: g.home, t: g.home }] : [], selected);
  }
  function openForm(v, isEdit) {
    form.open(v, isEdit);
    fillDates(v.date);
    fillGames($('ed-date').value, v.game);
    fillPicks($('ed-game').value, v.pick);
  }
  function defaultDate() {
    var t = todayISO();
    return dates.filter(function (d) { return d >= t; })[0] || dates[dates.length - 1] || '';
  }
  function startAdd() { editingId = null; openForm({ date: defaultDate() }, false); }
  function startEdit(id) {
    var p = find(id);
    if (!p) return;
    editingId = id;
    openForm({
      date: p.date, game: p.gameId, pick: p.pick, line: M.fmtLine(p.line)
    }, true);
  }

  function label(p) { return p.pick + ' ' + M.fmtLine(p.line) + ' (' + p.away + (p.neutral ? ' vs ' : ' @ ') + p.home + ', ' + p.date + ')'; }

  // Always returns a promise, so a validation message shows in the form instead of throwing out of the submit handler.
  function save(v, editing) {
    return Promise.resolve().then(function () {
      var old = editing ? find(editingId) : null;
      var g = gamesById[v.game];
      if (!g) throw new Error('Pick a day, then a game from the schedule.');
      if (v.pick !== g.home && v.pick !== g.away) throw new Error('Pick the side you took.');
      var line = M.parseLine(v.line);
      if (isNaN(line)) throw new Error('Enter the line in half points, like -4.5 or +3 (PK for pick ’em).');
      var id = g.id + '_' + C.teamKey(v.pick);
      if (!editing && g.result) throw new Error('That game already has a final score. Leans have to be entered before the game.');
      if (!editing && find(id)) throw new Error('There is already a lean on ' + v.pick + ' in this game. Edit that one instead.');
      var snap = old ? old.modelLine : model.teamLine(g, v.pick);   // the model’s line is saved once, when the play is first entered
      var entry = {
        id: id, gameId: g.id, date: g.date, home: g.home, away: g.away, neutral: !!g.neutral, pick: v.pick, type: 'spread',
        line: line,
        modelLine: typeof snap === 'number' ? snap : null,
        ts: old && old.ts ? old.ts : new Date().toISOString()
      };
      owner.setNote('Saving…', false);
      return coll.mutate(function (list) {
        var hit = false;
        var out = list.map(function (r) { if (r.id === id) { hit = true; return entry; } return r; });
        if (!hit) out.push(entry);
        return out;
      }, 'Leans: ' + (old ? 'update ' : 'add ') + label(entry)).then(function (list) {
        setRaw(list); owner.setNote('Saved.', false);
      }, function (err) { owner.setNote('', false); throw new Error(owner.errorText(err)); });
    });
  }

  function del() {
    var id = editingId, p = find(id);
    owner.setNote('Saving…', false);
    return coll.mutate(function (list) { return list.filter(function (r) { return r.id !== id; }); },
      'Leans: remove ' + (p ? label(p) : id)).then(function (list) {
      setRaw(list); owner.setNote('Deleted.', false);
    }, function (err) { owner.setNote('', false); throw new Error(owner.errorText(err)); });
  }

  function setupOwner() {
    var O = window.CBKOwner, bar = $('pl-bar');
    form = O.form({
      host: $('pl-form-host'), noun: 'lean', onSave: save, onDelete: del,
      fields: [
        { k: 'date', label: 'Day', type: 'select', options: [''], lockOnEdit: true },
        { k: 'game', label: 'Game', type: 'select', options: [''], lockOnEdit: true },
        { k: 'pick', label: 'Side you took', type: 'select', options: [''], lockOnEdit: true },
        { k: 'line', label: 'Line you like (your side, e.g. -4.5 or +3)' }
      ]
    });
    $('ed-date').addEventListener('change', function () { fillGames(this.value); fillPicks(''); });
    $('ed-game').addEventListener('change', function () { fillPicks(this.value); });
    owner = O.init({
      bar: bar, before: bar, coll: coll,
      onActive: function (list) {
        editMode = true;
        setRaw(list);
        // Pull the latest scores straight from GitHub so grades and the saved model line are not a deploy behind.
        Store.refresh().then(function (res) { model.setResults(res); }, function () { /* keep the scores the page loaded with */ })
          .then(function () {
            if (!editMode || addBtn) return;
            addBtn = document.createElement('button');
            addBtn.type = 'button'; addBtn.className = 'entry-toggle'; addBtn.textContent = 'Add lean';
            addBtn.addEventListener('click', startAdd);
            bar.appendChild(addBtn);
          });
      },
      onExit: function () {
        editMode = false; form.close();
        if (addBtn) { addBtn.remove(); addBtn = null; }
        render();
      }
    });
  }

  function init(m, data) {
    model = m;
    // The picker offers only games between two Division I teams: a non-Division I opponent has no line to take.
    m.games.forEach(function (g) {
      gamesById[g.id] = g;
      if (g.home !== C.NON_D1 && g.away !== C.NON_D1) (byDate[g.date] = byDate[g.date] || []).push(g);
    });
    dates = Object.keys(byDate).sort();
    $('pl-status').innerHTML = '<option value="">All results</option><option value="pending">Pending</option>' +
      '<option value="win">Win</option><option value="dogwin">Won outright</option><option value="loss">Loss</option><option value="push">Push</option>';
    ['pl-status', 'pl-from', 'pl-to'].forEach(function (id) { $(id).addEventListener('change', render); });
    document.addEventListener('cbk-results', render);
    $('pl-body').addEventListener('click', function (ev) {
      var t = ev.target.closest('a');
      if (t && t.dataset.edit) { ev.preventDefault(); startEdit(t.dataset.edit); }
    });
    setupOwner();
    setRaw(Array.isArray(data) ? data : []);
  }

  Promise.all([C.load(), C.getJSON('data/leans.json'), C.getJSON('data/market_lines.json').catch(function () { return {}; }), C.getJSON('data/upcoming_lines.json').catch(function () { return {}; })]).then(function (d) { closes = d[2] || {}; upcoming = (d[3] && d[3].games) || {}; init(d[0], d[1]); }).catch(function (err) {
    console.error(err);
    $('load-error').hidden = false;
  });
})();
