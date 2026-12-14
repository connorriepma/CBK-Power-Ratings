// Futures tab: the owner's futures bets (national champion, conference champion, Final Four, awards). Reads data/futures.json.
// A futures bet has no game to grade against, so the owner settles it by hand (Win, Loss or Void) when the market is decided.
// Sized by units risked (1u = $20). It never touches a rating, spread or simulation.
(function () {
  'use strict';

  var C = window.CBK;
  var M = window.CBKPlaysMath;      // odds parsing and formatting
  var F = window.CBKFuturesMath;
  var Store = window.CBKStore;
  var esc = C.esc;
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MARKETS = ['National champion', 'Conference champion', 'Final Four / Elite Eight', 'Player awards & other'];
  // The books offered in the entry form, in this order. To add a book, add it to this list.
  var BOOKS = ['BetOnline', 'Circa', 'Stations', 'BetMGM', 'FanDuel', 'Boomers', 'Draft Kings', 'Wynn'];
  var RESULT_LABEL = { win: 'Win', loss: 'Loss', void: 'Void' };
  var BADGE = {
    win: ['pl-b-win', '✓', 'Win'], loss: ['pl-b-loss', '✕', 'Loss'],
    void: ['pl-b-push', '=', 'Void'], open: ['pl-b-pend', '○', 'Open']
  };

  var TYPE_LABEL = { play: 'Play', lean: 'Lean' };   // a play has money on it; a lean is a price you like with no money on it
  var raw = [], rows = [];
  var coll = Store.collection('futures.json'), editMode = false, owner, form, addBtn, editingId = null;
  function $(id) { return document.getElementById(id); }

  function tone(n) { return n > 0.004 ? 'pos' : n < -0.004 ? 'neg' : ''; }
  function u(n, signed) { var v = Math.abs(n) < 0.005 ? 0 : n; return (signed && v > 0 ? '+' : '') + v.toFixed(2) + 'u'; }
  function fmtEntered(ts) {
    var d = ts ? new Date(ts) : null;
    if (!d || isNaN(d.getTime())) return '';
    var h = d.getHours(), m = d.getMinutes();
    return MON[d.getMonth()] + ' ' + d.getDate() + ', ' + (h % 12 || 12) + ':' + (m < 10 ? '0' : '') + m + ' ' + (h < 12 ? 'AM' : 'PM');
  }

  function norm(d) {
    if (!d || !d.id || !d.pick || typeof d.odds !== 'number' || typeof d.units !== 'number') return null;
    return {
      id: String(d.id), market: d.market ? String(d.market) : '', pick: String(d.pick), odds: d.odds, units: d.units,
      type: d.type === 'lean' ? 'lean' : 'play', book: d.book ? String(d.book) : '', result: RESULT_LABEL[d.result] ? d.result : null, ts: d.ts ? String(d.ts) : ''
    };
  }

  function filtered() {
    var st = $('pl-status').value, mk = $('pl-mkt').value, bk = $('pl-book').value, ty = $('pl-type').value;
    return rows.filter(function (p) {
      return p.type === ty && (!st || (p.result || 'open') === st) && (!mk || p.market === mk) && (!bk || p.book === bk);
    }).sort(function (a, b) {
      var ga = a.result ? 1 : 0, gb = b.result ? 1 : 0;
      if (ga !== gb) return ga - gb;                                      // open bets first
      return (b.ts || '').localeCompare(a.ts || '');                      // newest entered first
    });
  }

  function summaryHTML(s, lean) {
    function box(val, label, cls, sub) { return '<div><b class="' + (cls || '') + '">' + val + '</b><span>' + label + '</span></div>'; }
    if (lean) return box(s.w + '-' + s.l + '-' + s.v, 'Record (W-L-V)') + box(String(s.open), 'Open leans');
    return box(s.w + '-' + s.l + '-' + s.v, 'Record (W-L-V)') +
      box(String(s.open), 'Open bets') +
      box(u(s.openRisk) + ' <small class="fu-usd">' + F.usd(s.openRisk) + '</small>', 'At risk (open)') +
      box(u(s.openToWin, true) + ' <small class="fu-usd">' + F.usd(s.openToWin, true) + '</small>', 'To win if all hit') +
      box(u(s.net, true) + ' <small class="fu-usd">' + F.usd(s.net, true) + '</small>', 'Net (settled)', tone(s.net)) +
      box(s.roi === null ? '&mdash;' : M.fmtPct(s.roi, true), 'ROI (settled)', s.roi === null ? '' : tone(s.roi));
  }

  function rowHTML(p) {
    var b = BADGE[p.result || 'open'], win = F.toWin(p.units, p.odds), lean = p.type === 'lean';
    var none = '<span class="pl-none">&mdash;</span>';
    var netCell = lean ? none : p.result ? '<span class="pl-num ' + tone(F.net(p.result, p.units, p.odds)) + '">' + u(F.net(p.result, p.units, p.odds), true) + '</span><small>' + F.usd(F.net(p.result, p.units, p.odds), true) + '</small>'
      : '<span class="pl-none">&mdash;</span>';
    return '<tr class="pl-row">' +
      '<td data-l="Entered" class="pl-ent">' + (fmtEntered(p.ts) || '<span class="pl-none">&mdash;</span>') + (editMode ? '<br><a href="#" data-edit="' + esc(p.id) + '">edit</a>' : '') + '</td>' +
      '<td data-l="Market">' + esc(p.market) + '</td>' +
      '<td data-l="Pick" class="pl-play"><span><b>' + esc(p.pick) + '</b></span></td>' +
      '<td data-l="Odds" class="pl-num">' + M.fmtOdds(p.odds) + '</td>' +
      '<td data-l="Book">' + esc(p.book) + '</td>' +
      (lean ? '<td data-l="Risked">' + none + '</td><td data-l="To win">' + none + '</td>'
        : '<td data-l="Risked" class="pl-un"><span><span class="pl-num">' + u(p.units) + '</span><small>' + F.usd(p.units) + '</small></span></td>' +
          '<td data-l="To win" class="pl-un"><span><span class="pl-num">' + u(win, true) + '</span><small>' + F.usd(win, true) + '</small></span></td>') +
      '<td data-l="Result" class="pl-res"><span><span class="pl-badge ' + b[0] + '"><span aria-hidden="true">' + b[1] + '</span>' + b[2] + '</span></span></td>' +
      '<td data-l="Net" class="pl-net">' + netCell + '</td></tr>';
  }

  function render() {
    var list = filtered();
    var lean = $('pl-type').value === 'lean', n = rows.filter(function (p) { return p.type === (lean ? 'lean' : 'play'); }).length;
    $('pl-count').textContent = n + (lean ? ' lean' : ' bet') + (n === 1 ? '' : 's');
    $('pl-sum').innerHTML = summaryHTML(F.summarize(list.map(function (p) { return { result: p.result, units: p.units, odds: p.odds }; })), $('pl-type').value === 'lean');
    $('pl-foot').textContent = list.length
      ? (lean ? 'Leans are futures prices you like but have no money on, so there are no units or payout: only a record, settled by hand. ' : '') + 'Futures are sized by units risked (1u = $20). To win is the profit if the bet hits; a win pays that, a loss costs the stake, a void returns it. ' +
        'Net and ROI count settled bets only (ROI is net over the units risked on wins and losses). Open bets are marked Open until you settle them with Edit.'
      : '';
    if (!list.length) {
      var filteredOut = rows.length > 0;
      $('pl-body').innerHTML = '<div class="pl-empty"><b>' + (filteredOut ? 'No futures match these filters' : 'No futures yet') + '</b>' +
        (filteredOut ? 'Clear a filter to see the rest.' : 'Futures are entered by the site owner and settled by hand when the market is decided.') + '</div>';
      return;
    }
    $('pl-body').innerHTML = '<div class="pl-scroll"><table><thead><tr><th>Entered</th><th>Market</th><th>Pick</th><th>Odds</th><th>Book</th>' +
      '<th>Risked</th><th>To win</th><th>Result</th><th>Net</th></tr></thead><tbody>' + list.map(rowHTML).join('') + '</tbody></table></div>';
  }

  function find(id) { return raw.filter(function (r) { return r.id === id; })[0]; }

  function refreshFilters() {
    var seen = {}, books = [];
    rows.forEach(function (p) { if (p.book && !seen[p.book.toLowerCase()]) { seen[p.book.toLowerCase()] = 1; books.push(p.book); } });
    books.sort(function (a, b) { return a.localeCompare(b); });
    var sel = $('pl-book'), cur = sel.value;
    sel.innerHTML = '<option value="">All books</option>' + books.map(function (b) { return '<option>' + esc(b) + '</option>'; }).join('');
    sel.value = books.indexOf(cur) >= 0 ? cur : '';
  }

  function setRaw(list) { raw = list; rows = raw.map(norm).filter(Boolean); refreshFilters(); render(); }

  // ---- Owner entry ----
  function label(p) { return (p.type === 'lean' ? 'lean: ' : '') + p.pick + ' ' + M.fmtOdds(p.odds) + ' (' + p.market + ')'; }

  function save(v, editing) {
    return Promise.resolve().then(function () {
      var old = editing ? find(editingId) : null;
      if (MARKETS.indexOf(v.market) < 0) throw new Error('Pick the market.');
      if (!v.pick) throw new Error('Enter what you bet on, like Houston or Kansas to win the Big 12.');
      var odds = M.parseOdds(v.odds);
      if (isNaN(odds)) throw new Error('Enter the odds as American odds, like +1800 or -150.');
      if (!v.book) throw new Error('Pick the book.');
      var type = v.type === TYPE_LABEL.lean ? 'lean' : 'play', units = 0;
      if (type === 'play') {
        units = M.parseUnits(v.units);
        if (isNaN(units)) throw new Error('Enter units risked as a number above 0, like 1 or 0.5.');
      }
      var result = v.result === 'Win' ? 'win' : v.result === 'Loss' ? 'loss' : v.result === 'Void' ? 'void' : null;
      var ts = old && old.ts ? old.ts : new Date().toISOString();
      var id = old ? old.id : 'f_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      var entry = { id: id, type: type, market: v.market, pick: v.pick, odds: odds, units: units, book: v.book, result: result, ts: ts };
      owner.setNote('Saving…', false);
      return coll.mutate(function (list) {
        var hit = false;
        var out = list.map(function (r) { if (r.id === id) { hit = true; return entry; } return r; });
        if (!hit) out.push(entry);
        return out;
      }, 'Futures: ' + (old ? 'update ' : 'add ') + label(entry)).then(function (list) {
        setRaw(list); owner.setNote('Saved.', false);
      }, function (err) { owner.setNote('', false); throw new Error(owner.errorText(err)); });
    });
  }

  function del() {
    var id = editingId, p = find(id);
    owner.setNote('Saving…', false);
    return coll.mutate(function (list) { return list.filter(function (r) { return r.id !== id; }); },
      'Futures: remove ' + (p ? label(p) : id)).then(function (list) {
      setRaw(list); owner.setNote('Deleted.', false);
    }, function (err) { owner.setNote('', false); throw new Error(owner.errorText(err)); });
  }

  // A lean has no money on it, so the units field is hidden.
  function syncType() { $('ed-units').closest('.ed-f').hidden = $('ed-type').value === TYPE_LABEL.lean; }
  function startAdd() { editingId = null; form.open({ type: TYPE_LABEL[$('pl-type').value] || TYPE_LABEL.play, market: MARKETS[0] }, false); syncType(); }
  function startEdit(id) {
    var p = find(id);
    if (!p) return;
    editingId = id;
    form.open({ type: TYPE_LABEL[p.type], market: p.market, pick: p.pick, odds: M.fmtOdds(p.odds), book: p.book, units: String(p.units), result: p.result ? RESULT_LABEL[p.result] : 'Open' }, true);
    syncType();
  }

  function setupOwner() {
    var O = window.CBKOwner, bar = $('pl-bar');
    form = O.form({
      host: $('pl-form-host'), noun: 'future', onSave: save, onDelete: del,
      fields: [
        { k: 'type', label: 'Type', type: 'select', options: [TYPE_LABEL.play, TYPE_LABEL.lean] },
        { k: 'market', label: 'Market', type: 'select', options: MARKETS },
        { k: 'pick', label: 'Bet on (team or player, e.g. Houston)', wide: true },
        { k: 'odds', label: 'Odds (American, e.g. +1800)' },
        { k: 'book', label: 'Book', type: 'select', options: [''].concat(BOOKS) },
        { k: 'units', label: 'Units risked (1u = $20)' },
        { k: 'result', label: 'Result', type: 'select', options: ['Open', 'Win', 'Loss', 'Void'] }
      ]
    });
    $('ed-type').addEventListener('change', syncType);
    owner = O.init({
      bar: bar, before: bar, coll: coll,
      onActive: function (list) {
        editMode = true;
        setRaw(list);
        if (addBtn) return;
        addBtn = document.createElement('button');
        addBtn.type = 'button'; addBtn.className = 'entry-toggle'; addBtn.textContent = 'Add future';
        addBtn.addEventListener('click', startAdd);
        bar.appendChild(addBtn);
      },
      onExit: function () {
        editMode = false; form.close();
        if (addBtn) { addBtn.remove(); addBtn = null; }
        render();
      }
    });
  }

  function init(data) {
    $('pl-type').innerHTML = '<option value="play">Plays (money)</option><option value="lean">Leans (no money)</option>';
    $('pl-status').innerHTML = '<option value="">All results</option><option value="open">Open</option>' +
      '<option value="win">Win</option><option value="loss">Loss</option><option value="void">Void</option>';
    $('pl-mkt').innerHTML = '<option value="">All markets</option>' + MARKETS.map(function (m) { return '<option>' + esc(m) + '</option>'; }).join('');
    ['pl-type', 'pl-status', 'pl-mkt', 'pl-book'].forEach(function (id) { $(id).addEventListener('change', render); });
    $('pl-body').addEventListener('click', function (ev) {
      var t = ev.target.closest('a');
      if (t && t.dataset.edit) { ev.preventDefault(); startEdit(t.dataset.edit); }
    });
    setupOwner();
    setRaw(Array.isArray(data) ? data : []);
  }

  Promise.all([C.load(), C.getJSON('data/futures.json')]).then(function (d) { init(d[1]); }).catch(function (err) {
    console.error(err);
    $('load-error').hidden = false;
  });
})();
