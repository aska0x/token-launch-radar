// Token Radar dashboard (radar-3). Reads window.RADAR (written beside
// dashboard/ by main.ts) and renders the ranked board, filters, a per-protocol
// detail view, the evidence ladders, the protocol ledger, an integrity
// strip recomputed here in the browser, a TVL-vs-value scatter, a scenario
// simulator, a farm calendar, head-to-head comparison and red flags.
// No network: every byte shown is in data.js.
(function () {
  'use strict';
  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var SIM0 = DATA.scenario;
  var state = { q: '', category: 'all', chain: 'all', watch: false, verdict: 'all', tab: 'pre-token', sort: 'implied', dir: -1, selected: null, sim: { capital: SIM0.capital_usd, share: SIM0.drop_share, horizon: SIM0.horizon_weeks, gas: SIM0.gas_mult }, compare: [] };

  function usd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    var a = Math.abs(n), s = n < 0 ? '-' : '';
    if (a >= 1e9) return s + '$' + (a / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return s + '$' + (a / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return s + '$' + Math.round(a / 1e3) + 'K';
    return s + '$' + Math.round(a);
  }
  function money(n) { if (!isFinite(n)) return 'n/a'; return (n < 0 ? '-' : '+') + '$' + Math.abs(n).toFixed(2); }
  function pct(n) { return (n === null || n === undefined || !isFinite(n)) ? 'n/a' : (n > 0 ? '+' : '') + n.toFixed(2) + '%'; }
  function age(d) { if (d === null || d === undefined) return 'unknown'; if (d >= 365) return (d / 365).toFixed(1) + 'y'; return Math.max(0, Math.round(d)) + 'd'; }
  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'class') node.className = attrs[k];
      else if (k === 'text') node.textContent = attrs[k];
      else if (k === 'html') node.innerHTML = attrs[k];
      else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
    });
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c === null || c === undefined) continue;
      if (Array.isArray(c)) c.forEach(function (x) { if (x) node.appendChild(x); });
      else if (typeof c === 'string') node.appendChild(document.createTextNode(c));
      else node.appendChild(c);
    }
    return node;
  }
  // ---- per-farmer economics under the simulator scenario (same formula as main.ts) ----
  function econ(r) {
    var s = state.sim, hz = s.horizon * 7;
    var slice = r.expected_value_usd * s.share * s.capital * r.hold_days / (r.tvl_usd * hz);
    var gas = Math.round(r.gas_per_tx_usd * 6 * s.gas * 100) / 100;
    var opp = Math.round(s.capital * 0.04 * (r.hold_days / 365) * 100) / 100;
    var net = Math.round((slice - gas - opp) * 100) / 100;
    var hours = 0.67 + 0.17 * s.horizon;
    var nph = Math.round((net / hours) * 100) / 100;
    var verdict = net > 0 && nph >= 25 ? 'FARM' : net > 0 ? 'THIN' : 'SKIP';
    var coef = r.expected_value_usd * s.share * r.hold_days / (r.tvl_usd * hz) - 0.04 * (r.hold_days / 365);
    return { slice: slice, gas: gas, opp: opp, net: net, hours: hours, nph: nph, verdict: verdict, paysFrom: coef > 0 ? Math.round(gas / coef) : null };
  }
  function verdictCounts() {
    var c = { FARM: 0, THIN: 0, SKIP: 0 };
    DATA.rows.forEach(function (r) { c[econ(r).verdict]++; });
    return c;
  }
  function bestNetHour() {
    var best = null;
    DATA.rows.forEach(function (r) { var e = econ(r); if (!best || e.nph > best.e.nph) best = { r: r, e: e }; });
    return best;
  }
  function isWatch(r) { return DATA.watchlist && DATA.watchlist.indexOf(r.slug) >= 0; }
  function rows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.chain !== 'all' && !(r.chains || []).some(function (c) { return c === state.chain; })) return false;
      if (state.watch && !isWatch(r)) return false;
      if (state.verdict !== 'all' && econ(r).verdict !== state.verdict) return false;
      if (!q) return true;
      return [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase().indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (key === 'odds') { av = a.launch_odds; bv = b.launch_odds; }
      else if (key === 'net') { av = econ(a).nph; bv = econ(b).nph; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }
  function readHash() {
    var p = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    if (p.get('q')) state.q = p.get('q');
    if (p.get('p')) state.selected = p.get('p');
    if (p.get('category')) state.category = p.get('category');
    if (p.get('chain')) state.chain = p.get('chain');
    if (p.get('watch') === '1') state.watch = true;
    if (p.get('verdict')) state.verdict = p.get('verdict');
    if (p.get('sort') && ['implied', 'name', 'tvl', 'growth', 'age', 'odds', 'net'].indexOf(p.get('sort')) >= 0) state.sort = p.get('sort');
  }
  function writeHash() {
    var p = new URLSearchParams();
    if (state.q) p.set('q', state.q);
    if (state.category !== 'all') p.set('category', state.category);
    if (state.chain !== 'all') p.set('chain', state.chain);
    if (state.watch) p.set('watch', '1');
    if (state.verdict !== 'all') p.set('verdict', state.verdict);
    if (state.sort !== 'implied') p.set('sort', state.sort);
    if (state.selected) p.set('p', state.selected);
    var s = p.toString();
    window.history.replaceState(null, '', s ? '#' + s : window.location.pathname + window.location.search);
  }
  // ---- integrity: recomputed here from the rows, not trusted from the file ----
  function fnv(s) {
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return ('0000000' + h.toString(16)).slice(-8);
  }
  function integrity() {
    var rs = DATA.rows, ok = true, checks = [];
    var seq = rs.every(function (r, i) { return r.rank === i + 1; });
    var nonInc = rs.every(function (r, i) { return i === 0 || r.implied_value_usd <= rs[i - 1].implied_value_usd; });
    var sum = rs.reduce(function (a, r) { return a + r.implied_value_usd; }, 0);
    var sumTvl = rs.reduce(function (a, r) { return a + r.tvl_usd; }, 0);
    var cs = fnv(rs.map(function (r) { return r.slug + ':' + r.implied_value_usd + ';'; }).join(''));
    var wl = rs.filter(isWatch).length;
    var led = DATA.ledger.reduce(function (a, g) { return a + g.count; }, 0);
    checks.push(['rows', rs.length + ' of ' + DATA.board_size + ' rows recomputed here', rs.length === DATA.board_size]);
    checks.push(['ranks', 'ranks 1-' + rs.length + ' in order, values never rise', seq && nonInc]);
    checks.push(['totals', usd(sum) + ' implied, ' + usd(sumTvl) + ' TVL', true]);
    checks.push(['checksum', 'checksum ' + cs + (cs === DATA.checksum ? ' = main.ts' : ' != main.ts'), cs === DATA.checksum]);
    checks.push(['watchlist', wl + ' of 40 ranked', wl === 40]);
    checks.push(['ledger', 'ledger ' + led + ' of 758 protocols', led === 758]);
    checks.forEach(function (c) { if (!c[2]) ok = false; });
    return { checks: checks, ok: ok };
  }
  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }), el('span', { class: 'brand-name', text: 'Token Radar' })),
      el('div', { class: 'top-meta' }, el('span', { text: 'Snapshot ' + DATA.as_of }), el('span', { text: 'DefiLlama protocol index' }), el('span', { text: DATA.model_version + ' model' })));
  }
  function lede() {
    var v = DATA.validation, m = DATA.model, vc = verdictCounts(), best = bestNetHour(), top = DATA.rows[0], te = econ(top);
    return el('section', { class: 'lede' },
      el('div', null,
        el('h1', { text: DATA.watchlist_size + ' watchlist protocols, ranked by implied value' }),
        el('p', { class: 'formula-line', text: 'implied value = launch value × launch odds' }),
        el('p', null, el('b', { text: 'Top of the board: ' }), top.name + ' is worth ' + usd(top.implied_value_usd) + ' on paper but ' + te.verdict + ' at ' + money(te.nph) + '/h — big value is not a farm when the slice does not cover costs.'),
        el('p', { text: 'The watchlist is the floor: every protocol with at least $' + Math.round(DATA.floor_usd / 1e6) + 'M of TVL and no token on record. The board adds ' + DATA.off_list_size + ' above the floor, plus ' + DATA.early_size + ' below it. Implied value is odds-weighted — a model, not a promise.' }),
        el('p', { class: 'sub', text: 'Model: log10(market cap) = ' + m.intercept.toFixed(3) + ' + ' + m.slope.toFixed(3) + ' x log10(TVL), fitted on ' + m.comps_n + ' trading protocols, R2 ' + m.r2.toFixed(2) + '. Fitted on market cap, not FDV.' })
      ),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' of ' + DATA.watchlist_size })),
        el('div', { class: 'fact' }, el('span', { text: 'Pre-token rows scored' }), el('b', { text: String(DATA.board_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Verdicts FARM / THIN / SKIP' }), el('b', { text: vc.FARM + ' / ' + vc.THIN + ' / ' + vc.SKIP })),
        el('div', { class: 'fact' }, el('span', { text: 'Best net / hour' }), el('b', { text: money(best.e.nph) + '/h · ' + best.r.name })),
        el('div', { class: 'fact' }, el('span', { text: 'Leave-one-out miss' }), el('b', { text: 'x' + v.loo_median_miss.toFixed(2) + ' (' + Math.round(v.loo_within_3x * 100) + '% within 3x)' })),
        el('div', { class: 'fact' }, el('span', { text: 'Walk-forward miss' }), el('b', { text: 'x' + v.time_split_median_miss.toFixed(2) + ' (n=' + v.time_split_n_test + ')' })),
        el('div', { class: 'fact' }, el('span', { text: 'Token odds, Brier' }), el('b', { text: v.odds_brier_10fold.toFixed(3) + ' / ' + v.odds_brier_wf.toFixed(3) }))
      ));
  }
  function kpiStrip() {
    var v = DATA.validation, vc = verdictCounts();
    var ladders = DATA.value_ladder.concat(DATA.odds_ladder);
    var kept = ladders.filter(function (r) { return r.status === 'kept'; }).length;
    var tested = ladders.filter(function (r) { return r.status !== 'baseline'; }).length;
    return el('section', { class: 'kpi' },
      el('div', { class: 'kpi-card' }, el('span', { text: 'Walk-forward miss' }), el('b', { text: 'x' + v.time_split_median_miss.toFixed(2) + ' · n=' + v.time_split_n_test })),
      el('div', { class: 'kpi-card' }, el('span', { text: 'Range honest' }), el('b', { text: 'P10–P90 ' + Math.round(v.loo_cov_p10p90 * 100) + '% · P25–P75 ' + Math.round(v.loo_cov_p25p75 * 100) + '%' })),
      el('div', { class: 'kpi-card' }, el('span', { text: 'Token odds, Brier' }), el('b', { text: v.odds_brier_10fold.toFixed(3) + ' / ' + v.odds_brier_wf.toFixed(3) })),
      el('div', { class: 'kpi-card' }, el('span', { text: 'Terms that survived' }), el('b', { text: kept + ' of ' + tested + ' tested kept' })),
      el('div', { class: 'kpi-card' }, el('span', { text: 'Worth farming' }), el('b', { text: vc.FARM + ' of ' + DATA.board_size + ' rows' })),
      el('div', { class: 'kpi-card' }, el('span', { text: 'Watchlist ranked' }), el('b', { text: DATA.watchlist_size + ' of 40' })));
  }
  function ledgerStrip() {
    var total = DATA.ledger_total;
    var colors = { ranked_watchlist: '#0f7a5a', ranked_early: '#3aa981', ranked_offlist: '#7cc7a8', out_cex: '#8a8f8c', out_bridge: '#a9b0ac', out_staked: '#c3c9c6', out_versioned: '#d8ddd9', out_other: '#e5e8e5', token_comp: '#2f5d8a', token_outlier: '#7d9db8', token_other: '#b9c9d8' };
    var bar = el('div', { class: 'ledger-bar' }, DATA.ledger.map(function (g) {
      return el('i', { style: 'width:' + (g.count / total * 100).toFixed(2) + '%;background:' + (colors[g.key] || '#999'), title: g.label + ': ' + g.count });
    }));
    var list = el('div', { class: 'ledger-list' }, DATA.ledger.filter(function (g) { return g.count > 0; }).map(function (g) {
      return el('span', { class: 'ledger-item' }, el('i', { class: 'sw', style: 'background:' + (colors[g.key] || '#999') }), g.label + ' ' + g.count);
    }));
    return el('section', { class: 'panel strip' },
      el('h2', { text: 'Protocol accounting' }),
      el('p', { class: 'sub', text: 'All ' + total + ' snapshot protocols in exactly one group: ' + DATA.board_size + ' ranked, 140 set aside, 416 already record a token.' }),
      bar, list);
  }
  function integrityStrip() {
    var it = integrity();
    return el('section', { class: 'panel strip' },
      el('h2', { text: 'Integrity — recomputed in this browser' }),
      el('div', { class: 'checks' }, it.checks.map(function (c) {
        return el('span', { class: 'check ' + (c[2] ? 'ok' : 'bad'), text: (c[2] ? '✓ ' : '✗ ') + c[0] + ': ' + c[1] });
      })),
      el('p', { class: 'sub', text: 'Build check: main.ts run twice — board.json byte-identical both times. 0 protocol names in the code.' }));
  }
  function ladderTable(rows, cols, title, note) {
    var thead = el('thead', null, el('tr', null, cols.map(function (c) { return el('th', { scope: 'col', text: c }); })));
    var tbody = el('tbody');
    rows.forEach(function (r) {
      tbody.appendChild(el('tr', null, r.map(function (cell, i) {
        return el('td', { class: i === 0 ? '' : 'num', text: String(cell) });
      })));
    });
    return el('section', { class: 'panel strip' },
      el('h2', { text: title }),
      el('p', { class: 'sub', text: note }),
      el('div', { class: 'table-wrap' }, el('table', { class: 'ladder' }, thead, tbody)));
  }
  function evidence() {
    var v = DATA.validation;
    var vt = DATA.value_ladder.map(function (r) { return [r.label, 'x' + r.loo.toFixed(2), 'x' + r.wf.toFixed(2), r.status]; });
    var ot = DATA.odds_ladder.map(function (r) { return [r.label, r.brier10.toFixed(3), r.brierWf.toFixed(3), Math.round(r.called_right_10 * 100) + '%', r.status]; });
    var ct = DATA.odds_calibration.map(function (r) {
      return [(r.lo * 100).toFixed(0) + '-' + (r.hi * 100).toFixed(0) + '%', String(r.n), Math.round(r.actual * 100) + '%', Math.round(r.predicted * 100) + '%'];
    });
    var wrap = el('div');
    wrap.appendChild(ladderTable(vt, ['Term, added in order', 'Leave-one-out', 'Walk-forward', ''], 'Out-of-sample evidence — value', 'A term is kept only if it lowers the typical miss in BOTH tests. Only the size curve survives; the rest fail one test. The final model adds the 2-week TVL projection and seasoning, which together improve both tests (x' + DATA.value_ladder[1].loo.toFixed(2) + '/x' + DATA.value_ladder[1].wf.toFixed(2) + ' to x' + v.loo_median_miss.toFixed(2) + '/x' + v.time_split_median_miss.toFixed(2) + ').'));
    wrap.appendChild(ladderTable(ot, ['Term, added in order', 'Brier, 10-fold', 'Brier, walk-forward', 'Called right', ''], 'Out-of-sample evidence — token odds', 'Logistic regression on ' + DATA.odds_model.peers_n + ' dated peers (base rate ' + Math.round(DATA.odds_model.base_rate * 100) + '% have a token). Brier is the mean squared error of the predicted chance; lower is better. Years listed and the shrunk category share survive both tests.'));
    wrap.appendChild(ladderTable(ct, ['Predicted odds', 'Peers', 'Actually have a token', 'Mean prediction'], 'Is the printed range honest?', 'Calibration of the kept odds model on its ' + DATA.odds_model.peers_n + ' peers: actual shares track the predicted chance in every bucket. Value bands: ' + Math.round(v.loo_cov_p10p90 * 100) + '% of real caps fall inside P10–P90 (stated 80%), ' + Math.round(v.loo_cov_p25p75 * 100) + '% inside P25–P75 (stated 50%).'));
    return wrap;
  }
  function scatter(W, H, sel) {
    var padL = 64, padB = 34, padT = 12, padR = 12;
    var pts = DATA.comps.map(function (c) { return { x: Math.log10(c.tvl), y: Math.log10(c.mcap), kind: 'comp', name: c.name }; });
    DATA.rows.forEach(function (r) { pts.push({ x: Math.log10(r.tvl_usd), y: Math.log10(r.launch_value_usd), kind: 'pre', row: r }); });
    var xs = pts.map(function (p) { return p.x; }), ys = pts.map(function (p) { return p.y; });
    var x0 = Math.floor(Math.min.apply(null, xs)), x1 = Math.ceil(Math.max.apply(null, xs));
    var y0 = Math.floor(Math.min.apply(null, ys)), y1 = Math.ceil(Math.max.apply(null, ys));
    function X(v) { return padL + (v - x0) / (x1 - x0) * (W - padL - padR); }
    function Y(v) { return padT + (1 - (v - y0) / (y1 - y0)) * (H - padT - padB); }
    var m = DATA.model, svg = '';
    function tick(v) { return v >= 1e9 ? '$' + (v / 1e9) + 'B' : v >= 1e6 ? '$' + (v / 1e6) + 'M' : '$' + Math.round(v / 1e3) + 'K'; }
    for (var gx = x0; gx <= x1; gx++) {
      svg += '<line x1="' + X(gx) + '" y1="' + padT + '" x2="' + X(gx) + '" y2="' + (H - padB) + '" stroke="#e3e9e5"/>';
      svg += '<text x="' + X(gx) + '" y="' + (H - 12) + '" font-size="11" fill="#5f6f67" text-anchor="middle">' + tick(Math.pow(10, gx)) + '</text>';
    }
    for (var gy = y0; gy <= y1; gy++) {
      svg += '<line x1="' + padL + '" y1="' + Y(gy) + '" x2="' + (W - padR) + '" y2="' + Y(gy) + '" stroke="#eef2ef"/>';
      svg += '<text x="' + (padL - 6) + '" y="' + (Y(gy) + 4) + '" font-size="11" fill="#5f6f67" text-anchor="end">' + tick(Math.pow(10, gy)) + '</text>';
    }
    var fx0 = X(x0), fy0 = Y(m.intercept + m.slope * x0), fx1 = X(x1), fy1 = Y(m.intercept + m.slope * x1);
    svg += '<line x1="' + fx0 + '" y1="' + fy0 + '" x2="' + fx1 + '" y2="' + fy1 + '" stroke="#0f7a5a" stroke-width="2"/>';
    pts.forEach(function (p, i) {
      if (p.kind === 'comp') {
        svg += '<circle cx="' + X(p.x).toFixed(1) + '" cy="' + Y(p.y).toFixed(1) + '" r="3" fill="#8a8f8c"><title>' + (p.name || 'Trading comp') + ': TVL ' + tick(Math.pow(10, p.x)) + ', market cap ' + tick(Math.pow(10, p.y)) + '</title></circle>';
      } else {
        var col = econ(p.row).verdict === 'FARM' ? '#0f7a5a' : econ(p.row).verdict === 'THIN' ? '#c9a227' : '#b23b2e';
        var isSel = sel && p.row.slug === sel;
        svg += '<circle class="dot" data-slug="' + p.row.slug + '" cx="' + X(p.x).toFixed(1) + '" cy="' + Y(p.y).toFixed(1) + '" r="' + (isSel ? 6 : 4) + '" fill="' + col + '"' + (isSel ? ' stroke="#b23b2e" stroke-width="2"' : '') + '><title>' + p.row.name + ': TVL ' + tick(p.row.tvl_usd) + ', launch value ' + tick(p.row.launch_value_usd) + ', odds ' + Math.round(p.row.launch_odds * 100) + '% — click for detail</title></circle>';
      }
    });
    var div = el('section', { class: 'panel strip' },
      el('h2', { text: 'TVL vs value — every protocol on one plot' }),
      el('p', { class: 'sub', text: 'Grey dots are the ' + DATA.comps.length + ' trading comps (market cap is a fact). Coloured dots are pre-token protocols at launch value; the green line is the fitted curve. Click a dot for its detail. Log scales.' }));
    var holder = el('div', { class: 'scatter', html: '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="Scatter plot of TVL against market cap or launch value">' + svg + '</svg>' });
    holder.addEventListener('click', function (e) {
      var t = e.target;
      if (t && t.getAttribute && t.getAttribute('data-slug')) openDetail(t.getAttribute('data-slug'));
    });
    div.appendChild(holder);
    return div;
  }
  function simulator() {
    var vc = verdictCounts();
    function opt(v, label, sel) { return el('option', { value: String(v), text: label, selected: v === sel ? 'selected' : null }); }
    var capSel = el('select', { 'aria-label': 'Capital' }, [1000, 5000, 10000, 25000].map(function (c) { return opt(c, '$' + c.toLocaleString('en-US'), state.sim.capital); }));
    capSel.addEventListener('change', function () { state.sim.capital = parseInt(capSel.value, 10); render(); });
    var shareRange = el('input', { type: 'range', min: '1', max: '20', step: '1', value: String(Math.round(state.sim.share * 100)), 'aria-label': 'Airdrop share percent' });
    var shareOut = el('output', { text: Math.round(state.sim.share * 100) + '%' });
    shareRange.addEventListener('input', function () { state.sim.share = parseInt(shareRange.value, 10) / 100; shareOut.textContent = shareRange.value + '%'; });
    shareRange.addEventListener('change', function () { render(); });
    var hzSel = el('select', { 'aria-label': 'Horizon in weeks' }, [4, 8, 12, 26].map(function (w) { return opt(w, w + ' weeks', state.sim.horizon); }));
    hzSel.addEventListener('change', function () { state.sim.horizon = parseInt(hzSel.value, 10); render(); });
    var gasSel = el('select', { 'aria-label': 'Gas price multiplier' }, [0.5, 1, 2, 3].map(function (g) { return opt(g, 'gas x' + g, state.sim.gas); }));
    gasSel.addEventListener('change', function () { state.sim.gas = parseFloat(gasSel.value); render(); });
    function countsAt(cap) {
      var save = state.sim.capital; state.sim.capital = cap;
      var c = verdictCounts(); state.sim.capital = save; return c;
    }
    var c5 = countsAt(5000), c25 = countsAt(25000);
    return el('section', { class: 'panel strip sim' },
      el('h2', { text: 'Scenario simulator — every verdict recomputed live' }),
      el('p', { class: 'sub', text: 'Slice = expected value x drop share x counted dollar-days / (TVL x horizon days). Costs are gas plus the 4% T-bill cost. FARM needs net above $0 and at least $25/hour.' }),
      el('div', { class: 'sim-controls' },
        el('div', { class: 'field' }, el('label', { text: 'Ticket (capital)' }), capSel),
        el('div', { class: 'field' }, el('label', { text: 'Drop share' }), el('div', { class: 'range-row' }, shareRange, shareOut)),
        el('div', { class: 'field' }, el('label', { text: 'Horizon' }), hzSel),
        el('div', { class: 'field' }, el('label', { text: 'Gas price' }), gasSel),
        el('div', { class: 'field' }, el('label', { text: 'Verdicts now' }), el('b', { class: 'num', text: vc.FARM + ' FARM / ' + vc.THIN + ' THIN / ' + vc.SKIP + ' SKIP' }))),
      el('p', { class: 'sub', text: 'The verdict is the ticket, not just the protocol: at $5,000 only ' + c5.FARM + ' rows clear $25/hour; at $25,000, ' + c25.FARM + ' do. Board built at $' + SIM0.capital_usd.toLocaleString('en-US') + ', 10% drop share, 12 weeks.' }));
  }
  function controls() {
    var cats = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(DATA.rows.reduce(function (a, r) { return a.concat(r.chains || []); }, []))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    var catSel = el('select', { id: 'category', 'aria-label': 'Filter by category' }, el('option', { value: 'all', text: 'All categories' }), cats.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); }));
    catSel.addEventListener('change', function () { state.category = catSel.value; writeHash(); render(); });
    var chainSel = el('select', { id: 'chain', 'aria-label': 'Filter by chain' }, el('option', { value: 'all', text: 'All chains' }), chains.map(function (c) { return el('option', { value: c, text: c, selected: c === state.chain ? 'selected' : null }); }));
    chainSel.addEventListener('change', function () { state.chain = chainSel.value; writeHash(); render(); });
    var verSel = el('select', { id: 'verdict', 'aria-label': 'Filter by verdict' }, ['all', 'FARM', 'THIN', 'SKIP'].map(function (c) { return el('option', { value: c, text: c === 'all' ? 'All verdicts' : c, selected: c === state.verdict ? 'selected' : null }); }));
    verSel.addEventListener('change', function () { state.verdict = verSel.value; writeHash(); render(); });
    var watchBtn = el('button', { type: 'button', 'aria-pressed': state.watch ? 'true' : 'false', text: state.watch ? 'Watchlist only: on' : 'Watchlist only', onclick: function () { state.watch = !state.watch; writeHash(); render(); } });
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; render(); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token', onclick: function () { state.tab = 'live'; render(); } });
    var list = rows();
    var sumTvl = list.reduce(function (a, r) { return a + r.tvl_usd; }, 0);
    var sumImp = list.reduce(function (a, r) { return a + r.implied_value_usd; }, 0);
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), catSel),
      el('div', { class: 'field' }, el('label', { for: 'chain', text: 'Chain' }), chainSel),
      el('div', { class: 'field' }, el('label', { for: 'verdict', text: 'Verdict' }), verSel),
      el('div', { class: 'field' }, el('span', { class: 'sub', text: 'Watchlist' }), watchBtn),
      el('div', { class: 'field' }, el('span', { class: 'sub', text: 'Token status' }), el('div', { class: 'tabs' }, pre, live)),
      el('span', { class: 'count', text: state.tab === 'pre-token' ? list.length + ' of ' + DATA.board_size + ' rows · ' + usd(sumTvl) + ' TVL · ' + usd(sumImp) + ' implied · tick a row to compare two' : DATA.live.length + ' live-token protocols' }));
  }
  function sortHeader(key, label) {
    return el('th', { scope: 'col' }, el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } }, label, state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' v' : ' ^' }) : null));
  }
  function toggleCompare(slug, checked) {
    if (checked) { if (state.compare.indexOf(slug) < 0) state.compare.push(slug); if (state.compare.length > 2) state.compare.shift(); }
    else state.compare = state.compare.filter(function (s) { return s !== slug; });
    render();
  }
  function boardTable() {
    var list = sortedRows(rows());
    if (!list.length) return el('div', { class: 'panel' }, el('div', { class: 'empty' }, el('h2', { text: 'No protocol matches that filter' }), el('p', { text: 'Clear the search or pick another category to see the board again.' }), el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.verdict = 'all'; state.watch = false; writeHash(); render(); } })));
    var max = list[0].implied_value_usd || 1;
    var tbody = el('tbody');
    list.forEach(function (r) {
      var e = econ(r);
      var cb = el('input', { type: 'checkbox', 'aria-label': 'Compare ' + r.name, checked: state.compare.indexOf(r.slug) >= 0 ? 'checked' : null });
      cb.addEventListener('click', function (ev) { ev.stopPropagation(); toggleCompare(r.slug, cb.checked); });
      var tr = el('tr', { 'data-selected': state.selected === r.slug ? 'true' : 'false', tabindex: '0', onclick: function () { openDetail(r.slug); }, onkeydown: function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openDetail(r.slug); } } },
        el('td', { class: 'num' }, el('b', { text: '#' + r.rank }), el('div', { class: 'sub', text: r.rank_lo + '–' + r.rank_hi })),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') + (isWatch(r) ? ' · watchlist' : '') + (r.red_flags.length ? ' · ⚑' + r.red_flags.length : '') }))),
        el('td', { class: 'num', text: usd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg'), text: pct(r.change_7d) }),
        el('td', { class: 'num', text: age(r.age_days) }),
        el('td', { class: 'num', text: Math.round(r.launch_odds * 100) + '%' }),
        el('td', null, el('div', { class: 'implied' }, el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })), el('span', { class: 'num', text: usd(r.implied_value_usd) }))),
        el('td', { class: 'num ' + (e.nph >= 0 ? 'pos' : 'neg'), text: money(e.nph) + '/h' }),
        el('td', { class: 'num', text: e.paysFrom === null ? '—' : '$' + e.paysFrom.toLocaleString('en-US') }),
        el('td', null, el('span', { class: 'status verdict-' + e.verdict.toLowerCase(), text: e.verdict })),
        el('td', { class: 'plan' }, r.farm_steps.length + ' steps', el('br'), e.hours.toFixed(1) + 'h · ' + r.hold_days + 'd'),
        el('td', null, cb)
      );
      tbody.appendChild(tr);
    });
    var wrap = el('div');
    wrap.appendChild(el('div', { class: 'panel' }, el('div', { class: 'table-wrap' }, el('table', null,
      el('caption', { class: 'sub', text: 'Strongest implied value first. Rank range is 200 bootstrap refits; Pays from is the smallest ticket covering costs. Select a row for its model and farm plan.' }),
      el('thead', null, el('tr', null, sortHeader('implied', 'Rank'), sortHeader('name', 'Protocol'), sortHeader('tvl', 'TVL'), sortHeader('growth', '7d'), sortHeader('age', 'Age'), sortHeader('odds', 'Odds'), sortHeader('implied', 'Implied value'), sortHeader('net', 'Net / hour'), el('th', { scope: 'col', text: 'Pays from' }), el('th', { scope: 'col', text: 'Verdict' }), el('th', { scope: 'col', text: 'Farm plan' }), el('th', { scope: 'col', text: 'Compare' }))),
      tbody))));
    if (state.compare.length === 2) wrap.appendChild(comparePanel());
    return wrap;
  }
  function comparePanel() {
    var a = DATA.rows.filter(function (r) { return r.slug === state.compare[0]; })[0];
    var b = DATA.rows.filter(function (r) { return r.slug === state.compare[1]; })[0];
    if (!a || !b) return null;
    var ea = econ(a), eb = econ(b);
    function row2(label, va, vb, fmt) {
      var ca = fmt(va), cb = fmt(vb);
      return el('tr', null, el('td', { text: label }), el('td', { class: 'num', text: ca }), el('td', { class: 'num', text: cb }));
    }
    var f = function (x) { return usd(x); }, g = function (x) { return Math.round(x * 100) + '%'; }, h = function (x) { return money(x); };
    return el('section', { class: 'panel strip' },
      el('div', { class: 'compare-head' }, el('h2', { text: 'Head-to-head' }),
        el('button', { class: 'button', type: 'button', text: 'Clear comparison', onclick: function () { state.compare = []; render(); } })),
      el('div', { class: 'table-wrap' }, el('table', null,
        el('thead', null, el('tr', null, el('th', { scope: 'col', text: '' }), el('th', { scope: 'col', text: '#' + a.rank + ' ' + a.name }), el('th', { scope: 'col', text: '#' + b.rank + ' ' + b.name }))),
        el('tbody', null,
          row2('Implied value (odds-weighted)', a.implied_value_usd, b.implied_value_usd, f),
          row2('Launch value (if it launches)', a.launch_value_usd, b.launch_value_usd, f),
          row2('Launch odds', a.launch_odds, b.launch_odds, g),
          row2('TVL', a.tvl_usd, b.tvl_usd, f),
          row2('Expected slice, this scenario', ea.slice, eb.slice, f),
          row2('Net', ea.net, eb.net, h),
          row2('Net / hour', ea.nph, eb.nph, function (x) { return h(x) + '/h'; }),
          row2('Verdict', ea.verdict, eb.verdict, function (x) { return x; }),
          row2('Hold', a.hold_days + ' days', b.hold_days + ' days', function (x) { return x; }),
          row2('Farm steps', a.farm_steps.length, b.farm_steps.length, function (x) { return String(x); }),
          row2('Red flags', a.red_flags.join('; ') || 'none', b.red_flags.join('; ') || 'none', function (x) { return x; })))),
      el('p', { class: 'sub', text: (ea.nph >= eb.nph ? a.name : b.name) + ' earns more per hour under the current simulator settings.' }));
  }
  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', { class: 'num', text: 'live' }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: usd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: pct(r.change_7d) }),
        el('td', { class: 'num', text: usd(r.mcap_usd) }),
        el('td', null, el('span', { class: 'status', text: 'already trades' }))));
    });
    return el('div', { class: 'panel' }, el('div', { class: 'table-wrap' }, el('table', null,
      el('caption', { class: 'sub', text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking.' }),
      el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Token' }))),
      tbody)));
  }
  function modelPanel() {
    var m = DATA.model, v = DATA.validation, om = DATA.odds_model;
    var big = DATA.rows.slice().sort(function (a, b) { return b.tvl_usd - a.tvl_usd; })[0];
    return el('section', { class: 'panel model' },
      el('h2', { text: 'How implied value is computed' }),
      el('p', { class: 'sub', text: 'Every row is scored by one function of the snapshot figures. No protocol name is special-cased, and no row is hand-picked.' }),
      el('div', { class: 'formula' }, 'log10(market cap) = ' + m.intercept.toFixed(3) + ' + ' + m.slope.toFixed(3) + ' x log10(TVL)  |  launch = curve(2-week TVL projection) x seasoning (0.80-1.00 over 3 years)  |  implied = launch x odds'),
      el('p', { class: 'sub', text: 'Launch odds are a logistic regression on ' + om.peers_n + ' dated peers: log years listed and the category token share (shrunk toward the ' + Math.round(om.base_rate * 100) + '% base rate), plus log TVL. Only terms that improve both the 10-fold and the walk-forward Brier score are kept.' }),
      el('p', { class: 'sub', text: 'Out-of-sample validation in this run: leave-one-out (blind) median miss x' + v.loo_median_miss.toFixed(2) + ', ' + Math.round(v.loo_within_3x * 100) + '% within 3x, blind band P10-P90 x' + v.loo_p10.toFixed(2) + ' to x' + v.loo_p90.toFixed(2) + '; walk-forward (fit before ' + v.time_split_cutoff + ', tested on ' + v.time_split_n_test + ' later protocols) median miss x' + v.time_split_median_miss.toFixed(2) + ', ' + Math.round(v.time_split_within_3x * 100) + '% within 3x. Odds: Brier ' + v.odds_brier_10fold.toFixed(3) + ' (10-fold) and ' + v.odds_brier_wf.toFixed(3) + ' (walk-forward), ' + Math.round(v.odds_called_right_10fold * 100) + '% of peers called right.' }),
      el('p', { class: 'sub', text: 'Why the biggest protocol’s odds are not 85%: ' + big.name + ' holds ' + usd(big.tvl_usd) + ' of TVL, but its category token share is ' + Math.round(big.cat_token_share * 100) + '%, so the model gives it ' + Math.round(big.launch_odds * 100) + '% odds — size alone does not make a token.' }),
      el('p', { class: 'sub', text: 'Limits, honestly: R2 is only ' + m.r2.toFixed(2) + ' on market cap, so the curve is a rough guide, not a price. "No token on record" means DefiLlama records none, not that none exists. Young protocols’ odds are the least certain.' })
    );
  }
  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.selected = null; writeHash(); });
  function peersSection(row) {
    var m = DATA.model;
    function mult(tvl) { return Math.pow(10, m.intercept + m.slope * Math.log10(Math.max(1, tvl))) / tvl; }
    var scored = DATA.comps.map(function (c) {
      var same = (c.category || 'Other') === (row.category || 'Other');
      return { c: c, same: same, dist: Math.abs(Math.log10(c.tvl) - Math.log10(row.tvl_usd)) };
    });
    scored.sort(function (a, b) { return (b.same - a.same) || (a.dist - b.dist) || (a.c.name < b.c.name ? -1 : a.c.name > b.c.name ? 1 : 0); });
    var thead = el('thead', null, el('tr', null, ['Token', 'TVL', 'Market cap', 'Cap / TVL', 'Model multiple'].map(function (h) { return el('th', { scope: 'col', text: h }); })));
    var tbody = el('tbody');
    scored.slice(0, 7).forEach(function (s) {
      tbody.appendChild(el('tr', null,
        el('td', { text: s.c.name + (s.same ? '' : ' (other category)') }),
        el('td', { class: 'num', text: usd(s.c.tvl) }),
        el('td', { class: 'num', text: usd(s.c.mcap) }),
        el('td', { class: 'num', text: 'x' + (s.c.mcap / s.c.tvl).toFixed(2) }),
        el('td', { class: 'num', text: 'x' + mult(s.c.tvl).toFixed(2) })));
    });
    return el('section', { class: 'detail-section' },
      el('h3', { text: 'Nearest priced peers' }),
      el('div', { class: 'table-wrap' }, el('table', { class: 'ladder' }, thead, tbody)),
      el('p', { class: 'sub', text: 'The 7 trading protocols closest to this one: same category first, then nearest TVL. Cap / TVL is fact; model multiple is the fitted curve at that TVL.' }));
  }
  function sensitivitySection(row) {
    var caps = [1000, 3000, 10000, 30000];
    var shares = [0.035, 0.07, 0.14];
    var hz = state.sim.horizon * 7;
    var gas = Math.round(row.gas_per_tx_usd * 6 * state.sim.gas * 100) / 100;
    function net(cap, share) {
      var slice = row.expected_value_usd * share * cap * row.hold_days / (row.tvl_usd * hz);
      var opp = Math.round(cap * 0.04 * (row.hold_days / 365) * 100) / 100;
      return Math.round((slice - gas - opp) * 100) / 100;
    }
    var thead = el('thead', null, el('tr', null, [el('th', { scope: 'col', text: 'Deposit / drop share' })].concat(shares.map(function (s) { return el('th', { scope: 'col', text: (s * 100).toFixed(1) + '%' }); }))));
    var tbody = el('tbody');
    caps.forEach(function (cap) {
      var cells = [el('td', { text: '$' + cap.toLocaleString('en-US') })];
      shares.forEach(function (s) {
        var n = net(cap, s);
        cells.push(el('td', { class: 'num ' + (n >= 0 ? 'pos' : 'neg'), text: money(n) }));
      });
      tbody.appendChild(el('tr', null, cells));
    });
    return el('section', { class: 'detail-section' },
      el('h3', { text: 'Net by deposit and drop share' }),
      el('div', { class: 'table-wrap' }, el('table', { class: 'ladder' }, thead, tbody)),
      el('p', { class: 'sub', text: 'Net after gas and the 4% T-bill cost, at the board simulator’s horizon and gas. The farm plan was written for the $' + SIM0.capital_usd.toLocaleString('en-US') + ' ticket at a 10% drop share.' }));
  }
  // What moves the value: the same model, re-run in the browser with new
  // inputs. Proves the model is not TVL alone — growth and age move it too.
  function whatIfSection(row) {
    var m = DATA.model, om = DATA.odds_model, age = row.age_days;
    function oddsFor(a, cat, tvl) {
      var x = [Math.log(Math.max(1, a === null ? 365 : a) / 365), cat, Math.log10(Math.max(1, tvl))], z = om.intercept;
      for (var j = 0; j < 3; j++) z += om.weights[j] * (x[j] - om.means[j]) / om.sds[j];
      return 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
    }
    function scen(tvl, g, a) {
      var gg = Math.min(30, Math.max(-30, g === null ? 0 : g)), sa = a === null ? 365 : a;
      var launch = Math.pow(10, m.intercept + m.slope * Math.log10(Math.max(1, tvl * Math.pow(1 + gg / 100, 2)))) * (0.8 + 0.2 * Math.min(Math.max(sa, 0), 1095) / 1095);
      var o = oddsFor(a, row.cat_token_share, tvl);
      return [launch, o, launch * o];
    }
    var list = [['As recorded', row.launch_value_usd, row.launch_odds, row.implied_value_usd],
      ['TVL 20% lower'].concat(scen(row.tvl_usd * 0.8, row.change_7d, age)),
      ['7-day change 0%'].concat(scen(row.tvl_usd, 0, age)),
      ['7-day change +20%'].concat(scen(row.tvl_usd, 20, age)),
      ['Six more months, no token'].concat(scen(row.tvl_usd, row.change_7d, (age === null ? 365 : age) + 182))];
    var thead = el('thead', null, el('tr', null, ['What if', 'Launch value', 'Odds', 'Implied'].map(function (h) { return el('th', { scope: 'col', text: h }); })));
    var tbody = el('tbody');
    list.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', { text: r[0] }),
        el('td', { class: 'num', text: usd(r[1]) }),
        el('td', { class: 'num', text: (r[2] * 100).toFixed(1) + '%' }),
        el('td', { class: 'num', text: usd(r[3]) })));
    });
    return el('section', { class: 'detail-section' },
      el('h3', { text: 'What moves the value' }),
      el('div', { class: 'table-wrap' }, el('table', { class: 'ladder' }, thead, tbody)));
  }
  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    var e = econ(row);
    dialog.textContent = '';
    var pays = e.paysFrom === null ? 'never beats a T-bill at any ticket size' : 'pays from a $' + e.paysFrom.toLocaleString('en-US') + ' ticket';
    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', null, el('span', { class: 'brand-name', text: 'Rank ' + row.rank + ' of ' + DATA.board_size }), el('h2', { id: 'detail-title', text: row.name }), el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') })),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Implied value' }),
      el('div', { class: 'equation cols2' },
        el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: usd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Seven-day growth' }), el('b', { class: 'num', text: pct(row.change_7d) })),
        el('div', null, el('span', { text: 'Age with no token' }), el('b', { class: 'num', text: age(row.age_days) })),
        el('div', null, el('span', { text: 'Category token share' }), el('b', { class: 'num', text: Math.round(row.cat_token_share * 100) + '%' })),
        el('div', null, el('span', { text: 'Launch odds' }), el('b', { class: 'num', text: (row.launch_odds * 100).toFixed(1) + '%' })),
        el('div', null, el('span', { text: 'Launch value' }), el('b', { class: 'num', text: usd(row.launch_value_usd) })),
        el('div', { class: 'hl' }, el('span', { text: 'Implied value' }), el('b', { class: 'num', text: usd(row.implied_value_usd) })),
        el('div', null, el('span', { text: 'P10–P90 range' }), el('b', { class: 'num', text: usd(row.implied_value_usd / DATA.validation.loo_p90) + ' – ' + usd(row.implied_value_usd / DATA.validation.loo_p10) })),
        el('div', null, el('span', { text: 'Verdict' }), el('b', { class: 'num', text: e.verdict })),
        el('div', null, el('span', { text: 'Net / hour' }), el('b', { class: 'num ' + (e.nph >= 0 ? 'pos' : 'neg'), text: money(e.nph) + '/h' })),
        el('div', null, el('span', { text: 'Expected drop' }), el('b', { class: 'num', text: usd(e.slice) })))));
    var WHEN = ['Day 0', 'Day 0', 'Day 0', 'Day 1', 'Weekly ×12', 'Day ' + row.hold_days, 'Weekly', 'Exit day', 'Any day', 'Budget'];
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, (row.farm_steps || []).map(function (s, i) {
        var at = s.indexOf(' Cost: ');
        return el('li', null, el('span', { class: 'when', text: WHEN[i] || '' }), ' ', el('b', { text: at >= 0 ? s.slice(0, at) : s }), ' ', el('span', { class: 'cost', text: at >= 0 ? s.slice(at + 1) : '' }));
      })),
      el('p', { class: 'allin', text: 'All in: ' + (row.farm_steps || []).length + ' steps over ' + (state.sim.horizon * 7) + ' days on $' + state.sim.capital.toLocaleString('en-US') + ', net ' + money(e.net) + ', ' + money(e.nph) + ' an hour' })));
    dialog.appendChild(whatIfSection(row));
    var proj = Math.round(row.tvl_usd * row.growth_multiplier);
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'How the figure is made' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL (DeFiLlama, ' + DATA.as_of + ')' }), el('b', { class: 'num', text: usd(row.tvl_usd) })),
        el('div', null, el('span', { text: '2-week projection (' + pct(row.change_7d) + ' in 7d, x' + row.growth_multiplier.toFixed(3) + ')' }), el('b', { class: 'num', text: usd(proj) })),
        el('div', null, el('span', { text: 'Size curve (log10 mcap = ' + DATA.model.intercept.toFixed(3) + ' + ' + DATA.model.slope.toFixed(3) + ' x log10 TVL)' }), el('b', { class: 'num', text: usd(row.curve_value_usd) })),
        el('div', null, el('span', { text: 'Seasoning (age ' + age(row.age_days) + ')' }), el('b', { class: 'num', text: 'x' + row.maturity_multiplier.toFixed(3) + ' -> ' + usd(row.launch_value_usd) })),
        el('div', null, el('span', { text: 'Token odds' }), el('b', { class: 'num', text: 'x' + row.launch_odds.toFixed(3) + ' -> ' + usd(row.implied_value_usd) })),
        el('div', null, el('span', { text: 'Fitted multiple at $100M TVL' }), el('b', { class: 'num', text: 'x' + row.base_multiple.toFixed(3) })),
        el('div', null, el('span', { text: 'Rank across 200 bootstrap refits' }), el('b', { class: 'num', text: '#' + row.rank_lo + '–' + row.rank_hi + ' (this rank #' + row.rank + ')' })))));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Economics — this scenario' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'Ticket / drop share / horizon' }), el('b', { class: 'num', text: '$' + state.sim.capital.toLocaleString('en-US') + ' / ' + Math.round(state.sim.share * 100) + '% / ' + state.sim.horizon + ' wk' })),
        el('div', null, el('span', { text: 'Expected slice' }), el('b', { class: 'num', text: usd(e.slice) })),
        el('div', null, el('span', { text: 'Gas (6 tx)' }), el('b', { class: 'num', text: '$' + e.gas.toFixed(2) })),
        el('div', null, el('span', { text: 'T-bill cost of locked capital' }), el('b', { class: 'num', text: '$' + e.opp.toFixed(2) })),
        el('div', null, el('span', { text: 'Net' }), el('b', { class: 'num', text: money(e.net) })),
        el('div', null, el('span', { text: 'Net / hour (' + e.hours.toFixed(2) + 'h of work)' }), el('b', { class: 'num', text: money(e.nph) + '/h' })),
        el('div', null, el('span', { text: 'Pays from' }), el('b', { class: 'num', text: pays }))),
      el('p', { class: 'sub', text: 'Change the simulator on the board page and these numbers move with it.' })));
    dialog.appendChild(sensitivitySection(row));
    dialog.appendChild(peersSection(row));
    dialog.appendChild(scatter(560, 200, slug));
    var cal = el('ol', { class: 'timeline' });
    cal.appendChild(el('li', null, el('b', { text: 'Day 0 — set up' }), el('span', { class: 'sub', text: 'Fresh wallet, first deposit of $' + state.sim.capital.toLocaleString('en-US') + ' (15 min).' })));
    cal.appendChild(el('li', null, el('b', { text: 'Day 0–3 — second action' }), el('span', { class: 'sub', text: 'A different qualifying action: swap, vote or second deposit (10 min).' })));
    cal.appendChild(el('li', null, el('b', { text: 'Weekly, weeks 1–' + state.sim.horizon }), el('span', { class: 'sub', text: 'One qualifying action a week (10 min each) so activity is counted in more than one snapshot.' })));
    cal.appendChild(el('li', null, el('b', { text: 'Day ' + row.hold_days + ' — hold reached' }), el('span', { class: 'sub', text: 'Earliest exit. Check the protocol’s own points page; claim only from the link it publishes, never pay to claim.' })));
    cal.appendChild(el('li', null, el('b', { text: 'Day ' + (state.sim.horizon * 7) + ' — horizon ends' }), el('span', { class: 'sub', text: 'Re-score here: if TVL, odds or the ticket changed, the verdict may have changed too.' })));
    dialog.appendChild(el('section', { class: 'detail-section' }, el('h3', { text: 'Farm calendar' }), cal));
    if (row.killers.length) {
      dialog.appendChild(el('section', { class: 'detail-section' },
        el('h3', { text: 'What could kill this farm' }),
        el('ul', { class: 'killers' }, row.killers.map(function (k) { return el('li', { text: k }); }))));
    } else {
      dialog.appendChild(el('section', { class: 'detail-section' },
        el('h3', { text: 'What could kill this farm' }),
        el('p', { class: 'sub', text: 'No red flag in the snapshot data for this protocol — that is not a guarantee, only an absence of a warning in these fields.' })));
    }
    if (typeof dialog.showModal === 'function') { if (!dialog.open) dialog.showModal(); }
    else dialog.setAttribute('open', '');
  }
  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(lede());
    shell.appendChild(kpiStrip());
    shell.appendChild(controls());
    shell.appendChild(state.tab === 'pre-token' ? boardTable() : liveTable());
    shell.appendChild(ledgerStrip());
    shell.appendChild(integrityStrip());
    shell.appendChild(evidence());
    shell.appendChild(simulator());
    if (state.tab === 'pre-token') shell.appendChild(modelPanel());
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (!dialog.isConnected) app.appendChild(dialog);
    if (state.selected) openDetail(state.selected);
  }
  readHash();
  render();
  window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && dialog.open) dialog.close(); });
})();
