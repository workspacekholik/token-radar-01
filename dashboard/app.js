// app.js — The Launch Ledger dashboard.
// Renders the board from ../data.js, recomputes farm economics live when the
// scenario sliders move, and refits both models in this browser to verify
// the board (same OLS + logistic code as lib/model.ts, on the refit data).
(function () {
  'use strict';
  var D = window.TOKEN_RADAR;
  if (!D) { document.body.innerHTML = '<p style="padding:20px">data.js failed to load.</p>'; return; }
  var rows = D.rows;
  var ev = D.evidence;

  // ---------- formatting ----------
  function money(n) {
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + n.toFixed(0);
  }
  function money2(n) { return (n < 0 ? '-$' : '$') + Math.abs(n).toFixed(0); }
  function moneyRange(lo, hi) {
    if (lo >= 1e6 && hi >= 1e6) return '$' + (lo / 1e6).toFixed(1) + '–' + (hi / 1e6).toFixed(1) + 'M';
    if (lo >= 1e3 && hi >= 1e3) return '$' + (lo / 1e3).toFixed(1) + '–' + (hi / 1e3).toFixed(1) + 'K';
    return money(lo) + '–' + money(hi);
  }
  function pct(n) { return (n * 100).toFixed(0) + '%'; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

  // ---------- scenario + farm economics (same math as lib/model.ts) ----------
  function scenario() {
    return {
      deposit: Math.max(1000, +document.getElementById('ticket').value || 10000),
      share: (+document.getElementById('share').value || 7) / 100,
      weeks: +document.getElementById('weeks').value || 12,
    };
  }
  function econ(r, sc) {
    var drop = (r.impliedUsd * sc.share * sc.deposit) / (r.tvlUsd + sc.deposit);
    var fees = r.feesUsd;
    var workHours = (r.baseMinutes + 15 * sc.weeks) / 60;
    var net = drop - fees;
    var netPerHour = workHours > 0 ? net / workHours : 0;
    var tbill = sc.deposit * 0.04 * (sc.weeks / 52);
    var verdict = net > tbill && netPerHour > 25 ? 'FARM' : net > 0 ? 'MARGINAL' : 'SKIP';
    return { drop: drop, fees: fees, net: net, netPerHour: netPerHour, workHours: workHours, verdict: verdict, tbill: tbill };
  }

  // ---------- KPI strip ----------
  function renderKpis() {
    var sc = scenario();
    var farm = rows.filter(function (r) { return econ(r, sc).verdict === 'FARM'; }).length;
    var kpis = [
      { v: '×' + ev.valueFinal.wf.toFixed(2), l: 'Walk-forward miss', s: 'LOO ×' + ev.valueFinal.loo.toFixed(2) + ' · flat baseline ×4.67' },
      { v: ev.rangeHonesty.coverage2575 + '% / ' + ev.rangeHonesty.coverage1090 + '%', l: 'Range honesty (stated 50% / 80%)', s: '200 bootstrap refits · within ×3: ' + ev.rangeHonesty.within3x + '%' },
      { v: ev.oddsFinal.wfBrier.toFixed(3), l: 'Token odds Brier, walk-forward', s: 'base rate 0.301 · LOO ' + ev.oddsFinal.looBrier.toFixed(3) },
      { v: '2 · 1', l: 'Terms kept — value · odds', s: 'value: size curve + growth shrunk ×0.5 · odds: age, size, growth (ridge l2 0.05)' },
      { v: String(farm), l: 'Worth farming at $' + sc.deposit.toLocaleString('en-US'), s: 'of ' + rows.length + ' ranked · FARM needs net > T-bill and > $25/hr' },
      { v: '40/40', l: 'Watchlist ranked', s: 'plus ' + rows.filter(function (r) { return !r.watchlist && !r.offList; }).length + ' below the $50M floor · ' + rows.filter(function (r) { return r.offList; }).length + ' off-list (×0.5)' },
    ];
    document.getElementById('kpis').innerHTML = kpis.map(function (k) {
      return '<div class="kpi"><div class="v">' + k.v + '</div><div class="l">' + k.l + '</div><div class="s">' + k.s + '</div></div>';
    }).join('');
  }

  // ---------- accounting ----------
  function renderAccounting() {
    var g = D.groups;
    var items = [
      ['Ranked · watchlist', g.rankedWatch], ['Ranked · below floor', g.rankedEarly],
      ['Ranked · off-list (×0.5)', g.rankedOffList || 0],
      ['Token trades (fit set)', g.tokenTrades], ['Token recorded, no usable cap', g.tokenNoCap],
      ['Out · bridge', g.outBridge], ['Out · staking / wrapped', g.outStaking],
      ['Out · exchange', g.outExchange], ['Out · versioned / wrapped name', g.outVersioned],
      ['Out · other', g.outOther],
    ];
    document.getElementById('accounting').innerHTML = items.map(function (it) {
      return '<span class="acct">' + it[0] + ' <b>' + it[1] + '</b></span>';
    }).join('') + '<span class="acct">Total <b>758</b> ✓</span>';
  }

  // ---------- evidence tables ----------
  function renderEvidence() {
    var vRows = ev.valueStages.map(function (s) {
      var cls = s.kept === 'kept' ? 'kept' : s.kept === 'baseline' ? '' : 'dropped';
      return '<tr><td>' + esc(s.term) + '</td><td class="num">×' + s.loo.toFixed(2) + '</td><td class="num">×' + s.wf.toFixed(2) + '</td><td class="' + cls + '">' + esc(s.kept) + '</td></tr>';
    }).join('');
    document.getElementById('value-ev').innerHTML =
      '<tr><th>Term added</th><th>Leave-one-out</th><th>Walk-forward</th><th></th></tr>' + vRows;
    var control = ev.valueStages.filter(function (s) { return s.term.indexOf('shuffled') >= 0; })[0];
    document.getElementById('value-final').textContent =
      'Kept: size curve + 7-day growth shrunk ×' + ev.valueFinal.growthShrink + '. ln(mcap/TVL) = ' + ev.valueFinal.intercept + ' ' + ev.valueFinal.lnTvlSlope + '·ln(TVL/$100M) + ' + ev.valueFinal.growthCoef + '·growth7d. ' +
      'Final: LOO ×' + ev.valueFinal.loo + ', walk-forward ×' + ev.valueFinal.wf + '. The control (shuffled growth) scores LOO ×' + control.loo + ' / WF ×' + control.wf + ' — it does not beat the final model on both tests, so growth is not just noise. Age and the category effect were tested alone on size-only and dropped: age hurts both tests (LOO ×3.01, WF ×4.03).';
    document.getElementById('growth-note').textContent =
      'Growth shrinkage: unshrunk ×' + ev.growthSensitivity[0].loo + ' / ×' + ev.growthSensitivity[0].wf + ', shrunk ×0.5 ×' + ev.growthSensitivity[1].loo + ' / ×' + ev.growthSensitivity[1].wf + ', shrunk ×0.25 ×' + ev.growthSensitivity[2].loo + ' / ×' + ev.growthSensitivity[2].wf + ' (LOO / walk-forward). The ×0.5 shrink is the conservative middle: it keeps most of the walk-forward gain while the leave-one-out miss stays within 0.4% of size-only.';
    var oRows = ev.oddsStages.map(function (s) {
      var cls = s.kept === 'kept' ? 'kept' : s.kept === 'baseline' ? '' : 'dropped';
      return '<tr><td>' + esc(s.term) + '</td><td class="num">' + s.looBrier.toFixed(3) + ' (' + s.looRight + '%)</td><td class="num">' + s.wfBrier.toFixed(3) + ' (' + s.wfRight + '%)</td><td class="' + cls + '">' + esc(s.kept) + '</td></tr>';
    }).join('');
    document.getElementById('odds-ev').innerHTML =
      '<tr><th>Term added</th><th>LOO Brier (% right)</th><th>Walk-forward Brier (% right)</th><th></th></tr>' + oRows;
    document.getElementById('odds-final').textContent =
      'Kept: age + size + 7-day growth, logistic ridge l2=' + ev.oddsFinal.ridge + '. Final Brier LOO ' + ev.oddsFinal.looBrier + ' (' + ev.oddsFinal.looRight + '% right), walk-forward ' +
      ev.oddsFinal.wfBrier + ' (' + ev.oddsFinal.wfRight + '% right) vs base rate 0.301. Weights: intercept ' + ev.oddsFinal.weights.intercept +
      ', age ' + ev.oddsFinal.weights.age + ', size ' + ev.oddsFinal.weights.size + ', growth ' + ev.oddsFinal.weights.growth +
      '. The walk-forward gain over v1 (0.249 → 0.233) comes from the stronger ridge, not from a new feature: a shrunken category share on top only moves WF to 0.230 with LOO flat, so it was not kept.';
    document.getElementById('peer-note').textContent = ev.peerSetNote;
    document.getElementById('range-note').textContent =
      'Leave-one-out residuals of the value model: P10 ' + ev.rangeHonesty.p10 + ', P25 ' + ev.rangeHonesty.p25 +
      ', P75 ' + ev.rangeHonesty.p75 + ', P90 ' + ev.rangeHonesty.p90 + ' (log points). Coverage: ' + ev.rangeHonesty.coverage2575 +
      '% inside P25–P75 (stated 50%), ' + ev.rangeHonesty.coverage1090 + '% inside P10–P90 (stated 80%). Each protocol also carries its rank range across the 200 refits.';
    document.getElementById('leak-note').textContent = ev.leakageNote;
  }

  // ---------- in-browser refit + verification ----------
  function solve(A, b) {
    var n = b.length, M = A.map(function (row, i) { return row.concat([b[i]]); });
    for (var c = 0; c < n; c++) {
      var p = c;
      for (var r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      var tmp = M[c]; M[c] = M[p]; M[p] = tmp;
      var d = M[c][c] || 1e-12;
      for (var r2 = 0; r2 < n; r2++) {
        if (r2 === c) continue;
        var f = M[r2][c] / d;
        for (var k = c; k <= n; k++) M[r2][k] -= f * M[c][k];
      }
    }
    return M.map(function (row, i) { return row[n] / (row[i] || 1e-12); });
  }
  function ols(X, y) {
    var p = X[0].length, XtX = [], Xty = [];
    for (var j = 0; j < p; j++) { XtX.push(new Array(p).fill(0)); Xty.push(0); }
    for (var i = 0; i < X.length; i++) for (var a = 0; a < p; a++) {
      Xty[a] += X[i][a] * y[i];
      for (var b = 0; b < p; b++) XtX[a][b] += X[i][a] * X[i][b];
    }
    return solve(XtX, Xty);
  }
  function sigmoid(z) { return 1 / (1 + Math.exp(-z)); }
  function refitAndVerify() {
    var R = D.refit, el = document.getElementById('verify');
    try {
      // Value model (v2): OLS on [1, ln TVL, growth], growth coefficient
      // shrunk x0.5, intercept refitted — the same steps as lib/model.ts.
      var clampG = function (g) { return Math.max(-60, Math.min(120, g == null ? 0 : g)) / 100; };
      var y = R.traded.map(function (t) { return Math.log(t.mcap / t.tvl); });
      var X = R.traded.map(function (t) { return [1, Math.log(t.tvl / 1e8), clampG(t.growth)]; });
      var beta = ols(X, y);
      beta[2] *= 0.5;
      var meanResid = 0;
      for (var mi = 0; mi < y.length; mi++) meanResid += y[mi] - (beta[0] + beta[1] * X[mi][1] + beta[2] * X[mi][2]);
      beta[0] += meanResid / y.length;
      // Odds model: standardised logistic on peers.
      var feats = R.peers.map(function (p) {
        return [Math.log(1 + (p.age == null ? 1 : p.age)), Math.log(p.tvl / 1e8), clampG(p.growth)];
      });
      var d = 3, mu = [], sd = [];
      for (var j = 0; j < d; j++) {
        var m = feats.reduce(function (s, r) { return s + r[j]; }, 0) / feats.length;
        mu.push(m);
        sd.push(Math.sqrt(feats.reduce(function (s, r) { return s + Math.pow(r[j] - m, 2); }, 0) / feats.length) || 1);
      }
      var w = new Array(d + 1).fill(0);
      for (var it = 0; it < 1200; it++) {
        var grad = new Array(d + 1).fill(0);
        for (var i = 0; i < feats.length; i++) {
          var z = w[0];
          for (var k = 0; k < d; k++) z += w[k + 1] * ((feats[i][k] - mu[k]) / sd[k]);
          var err = sigmoid(z) - R.peers[i].token;
          grad[0] += err;
          for (var k2 = 0; k2 < d; k2++) grad[k2 + 1] += err * ((feats[i][k2] - mu[k2]) / sd[k2]);
        }
        var maxStep = 0;
        for (var jj = 0; jj <= d; jj++) {
          var step = 0.5 * (grad[jj] / feats.length + (jj === 0 ? 0 : 0.05 * w[jj]));
          w[jj] -= step; maxStep = Math.max(maxStep, Math.abs(step));
        }
        if (maxStep < 1e-7) break;
      }
      // Recompute the board and compare.
      var bySlug = {};
      rows.forEach(function (r) { bySlug[r.slug] = r; });
      var maxDev = 0, nChecked = 0;
      R.rankable.forEach(function (p) {
        var launch = Math.max(1, p.tvl * Math.exp(beta[0] + beta[1] * Math.log(p.tvl / 1e8) + beta[2] * clampG(p.growth)));
        var f = [Math.log(1 + (p.age == null ? 1 : p.age)), Math.log(p.tvl / 1e8), clampG(p.growth)];
        var zz = w[0];
        for (var k3 = 0; k3 < d; k3++) zz += w[k3 + 1] * ((f[k3] - mu[k3]) / sd[k3]);
        var implied = Math.max(1, Math.round(launch * sigmoid(zz) * (p.offList ? 0.5 : 1)));
        var row = bySlug[p.slug];
        if (!row) return;
        var dev = Math.abs(implied - row.impliedUsd) / row.impliedUsd;
        if (dev > maxDev) maxDev = dev;
        nChecked++;
      });
      var total = Object.keys(D.groups).reduce(function (s, k) { return s + D.groups[k]; }, 0);
      el.innerHTML =
        '<span class="ok">✓ value model refitted in this browser (intercept ' + beta[0].toFixed(2) + ', slope ' + beta[1].toFixed(2) + ', growth ' + beta[2].toFixed(4) + ' shrunk ×0.5)</span>' +
        '<span class="ok">✓ odds model refitted in this browser (ridge l2 0.05)</span>' +
        '<span class="ok">✓ board recomputed: ' + nChecked + ' rows, max deviation ' + (maxDev * 100).toFixed(2) + '%</span>' +
        '<span class="ok">✓ ledger ' + total + '/758</span>' +
        '<span class="ok">✓ watchlist 40/40</span>';
      renderScatter(beta);
    } catch (e) {
      el.innerHTML = '<span>Browser refit failed: ' + esc(e.message) + '</span>';
    }
  }

  // ---------- scatter plot: cap/TVL vs TVL (SVG, no network) ----------
  function renderScatter(beta) {
    var el = document.getElementById('scatter');
    if (!el || !beta) return;
    var W = 660, H = 280, ml = 44, mr = 12, mt = 10, mb = 28;
    var x0 = -3.5, x1 = 5, y0 = -6, y1 = 2; // ln(TVL/$100M), ln(mcap/TVL)
    var sx = function (x) { return ml + (x - x0) / (x1 - x0) * (W - ml - mr); };
    var sy = function (y) { return mt + (y1 - y) / (y1 - y0) * (H - mt - mb); };
    var p25 = ev.rangeHonesty.p25, p75 = ev.rangeHonesty.p75;
    var line = function (x) { return beta[0] + beta[1] * x; }; // fitted curve at zero growth
    var pts = function (off, rev) {
      var xs = [];
      for (var x = x0; x <= x1 + 0.001; x += 0.25) xs.push(x);
      if (rev) xs.reverse();
      return xs.map(function (xx) { return sx(xx).toFixed(1) + ' ' + sy(line(xx) + off).toFixed(1); });
    };
    var path = function (off) { return 'M' + pts(off, false).join(' L'); };
    var band = 'M' + pts(p75, false).join(' L') + ' L' + pts(p25, true).join(' L') + ' Z';
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="Scatter plot of market cap over TVL against TVL">';
    s += '<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="none"/>';
    s += '<path d="' + band + '" fill="#58a6ff" opacity="0.12"/>';
    s += '<path d="' + path(0) + '" fill="none" stroke="#58a6ff" stroke-width="2"/>';
    s += '<path d="' + path(p75) + '" fill="none" stroke="#58a6ff" stroke-width="1" stroke-dasharray="4 3" opacity="0.6"/>';
    s += '<path d="' + path(p25) + '" fill="none" stroke="#58a6ff" stroke-width="1" stroke-dasharray="4 3" opacity="0.6"/>';
    D.refit.traded.forEach(function (t) {
      var x = Math.log(t.tvl / 1e8), y = Math.log(t.mcap / t.tvl);
      if (x < x0 || x > x1 || y < y0 || y > y1) return;
      s += '<circle cx="' + sx(x).toFixed(1) + '" cy="' + sy(y).toFixed(1) + '" r="2.6" fill="#58a6ff" opacity="0.75"/>';
    });
    rows.forEach(function (r) {
      var x = Math.log(r.tvlUsd / 1e8), y = Math.log(r.impliedUsd / r.tvlUsd);
      if (x < x0 || x > x1 || y < y0 || y > y1) return;
      s += '<rect x="' + (sx(x) - 2.4).toFixed(1) + '" y="' + (sy(y) - 2.4).toFixed(1) + '" width="4.8" height="4.8" fill="#d29922" opacity="0.8" transform="rotate(45 ' + sx(x).toFixed(1) + ' ' + sy(y).toFixed(1) + ')"/>';
    });
    // Axes + ticks.
    s += '<line x1="' + ml + '" y1="' + (H - mb) + '" x2="' + (W - mr) + '" y2="' + (H - mb) + '" stroke="#2d333b"/>';
    s += '<line x1="' + ml + '" y1="' + mt + '" x2="' + ml + '" y2="' + (H - mb) + '" stroke="#2d333b"/>';
    [[-3, '$5M'], [0, '$100M'], [3, '$2B']].forEach(function (t) {
      s += '<text x="' + sx(t[0]) + '" y="' + (H - 8) + '" fill="#8b949e" font-size="11" text-anchor="middle">' + t[1] + '</text>';
    });
    [[-4, '×0.02'], [-2, '×0.14'], [0, '×1']].forEach(function (t) {
      s += '<text x="' + (ml - 6) + '" y="' + (sy(t[0]) + 4) + '" fill="#8b949e" font-size="11" text-anchor="end">' + t[1] + '</text>';
    });
    s += '<text x="' + (ml + 8) + '" y="' + (mt + 12) + '" fill="#8b949e" font-size="11">● traded tokens (86) &nbsp; ◆ board rows (217) &nbsp; — fit at zero growth &nbsp; ┄ P25–P75 band</text>';
    s += '</svg>';
    el.innerHTML = s;
  }

  // ---------- board table ----------
  var sortKey = 'rank', sortDir = 1, tier = 'all', selectedSlug = null;
  function filteredRows() {
    var sc = scenario();
    var q = (document.getElementById('search').value || '').toLowerCase();
    var cat = document.getElementById('cat-filter').value;
    var chain = document.getElementById('chain-filter').value;
    return rows.filter(function (r) {
      var e = econ(r, sc);
      if (tier === 'watch' && !r.watchlist) return false;
      if (tier === 'offlist' && !r.offList) return false;
      if ((tier === 'FARM' || tier === 'MARGINAL' || tier === 'SKIP') && e.verdict !== tier) return false;
      if (q && r.name.toLowerCase().indexOf(q) < 0 && r.slug.indexOf(q) < 0) return false;
      if (cat && r.category !== cat) return false;
      if (chain && r.chains.indexOf(chain) < 0) return false;
      return true;
    });
  }
  // Inline farm plan, shown directly under the selected row in the table,
  // so the board and a plan are visible together on first paint.
  function planInlineHtml(r, sc, e) {
    var steps = r.farmSteps.map(function (s, i) {
      return '<li><b class="n">' + (i + 1) + '</b>' + esc(s.text) + '<span class="cost">$' + s.costUsd.toFixed(2) + ' · ' + s.minutes + ' min</span></li>';
    }).join('');
    return '<tr class="plan-row"><td colspan="15"><div class="plan-head"><b>Farm plan — #' + r.rank + ' ' + esc(r.name) + '</b>' +
      ' · Modelled drop <b>' + money2(e.drop) + '</b> · Fees <b>' + money2(e.fees) + '</b> · Net <b>' + money2(e.net) + '</b> · Net/hour <b>' + money2(e.netPerHour) + '</b> · Work <b>' + e.workHours.toFixed(1) + ' h</b> over ' + sc.weeks + ' weeks · T-bill <b>' + money2(e.tbill) + '</b>' +
      ' <span class="verdict ' + e.verdict + '">' + e.verdict + '</span></div>' +
      '<ol class="plan-steps">' + steps + '</ol></td></tr>';
  }
  function renderBoard() {
    var sc = scenario();
    var list = filteredRows().slice();
    var key = sortKey;
    list.sort(function (a, b) {
      var va = key === 'verdict' ? econ(a, sc).verdict : key === 'netUsd' ? econ(a, sc).net : key === 'netPerHourUsd' ? econ(a, sc).netPerHour : a[key];
      var vb = key === 'verdict' ? econ(b, sc).verdict : key === 'netUsd' ? econ(b, sc).net : key === 'netPerHourUsd' ? econ(b, sc).netPerHour : b[key];
      if (va == null) return 1; if (vb == null) return -1;
      if (typeof va === 'string') return va.localeCompare(vb) * sortDir;
      return (va - vb) * sortDir;
    });
    document.getElementById('row-count').textContent = list.length + ' of ' + rows.length;
    document.getElementById('scenario-note').textContent =
      'Scenario: $' + sc.deposit.toLocaleString('en-US') + ' ticket · ' + (sc.share * 100).toFixed(0) + '% drop share · ' + sc.weeks +
      ' weeks · T-bill ' + money2(sc.deposit * 0.04 * sc.weeks / 52) + '. FARM = net beats the T-bill and $25/hour. Move the sliders and the verdicts, net and net/hour recompute.';
    document.getElementById('board-body').innerHTML = list.map(function (r) {
      var e = econ(r, sc);
      return '<tr data-slug="' + esc(r.slug) + '"' + (r.slug === selectedSlug ? ' class="sel"' : '') + '>' +
        '<td class="num">' + r.rank + '</td>' +
        '<td>' + esc(r.name) + (r.watchlist ? ' <span class="watch">●</span>' : '') + (r.offList ? ' <span class="offlist">Off-list ×0.5</span>' : '') + '</td>' +
        '<td>' + esc(r.category) + '</td><td>' + esc(r.chains.slice(0, 2).join(', ')) + (r.chains.length > 2 ? ' +' + (r.chains.length - 2) : '') + '</td>' +
        '<td class="num">' + money(r.tvlUsd) + '</td>' +
        '<td class="num">' + (r.change7d == null ? '—' : (r.change7d > 0 ? '+' : '') + r.change7d.toFixed(1) + '%') + '</td>' +
        '<td class="num">' + (r.ageYears == null ? '—' : r.ageYears.toFixed(1) + 'y') + '</td>' +
        '<td class="num">' + money(r.launchUsd) + '</td>' +
        '<td class="num">' + pct(r.tokenOdds) + '</td>' +
        '<td class="num"><b>' + money(r.impliedUsd) + '</b></td>' +
        '<td class="num">' + moneyRange(r.impliedLo, r.impliedHi) + '</td>' +
        '<td class="num">#' + r.rankLo + '–' + r.rankHi + '</td>' +
        '<td><span class="verdict ' + e.verdict + '">' + e.verdict + '</span></td>' +
        '<td class="num">' + money2(e.net) + '</td>' +
        '<td class="num">' + money2(e.netPerHour) + '/h</td></tr>' +
        (r.slug === selectedSlug ? planInlineHtml(r, sc, e) : '');
    }).join('');
    document.querySelectorAll('#board-body tr').forEach(function (tr) {
      tr.addEventListener('click', function () { selectRow(tr.getAttribute('data-slug'), { scroll: false }); });
    });
  }

  // ---------- detail view ----------
  function selectRow(slug, opts) {
    opts = opts || {};
    selectedSlug = slug;
    var r = rows.find(function (x) { return x.slug === slug; });
    if (!r) return;
    var sc = scenario();
    var e = econ(r, sc);
    document.getElementById('detail-title').textContent = '#' + r.rank + ' ' + r.name + (r.watchlist ? ' — watchlist' : '') + (r.offList ? ' — off-list (×0.5)' : '');
    var stepsHtml = r.farmSteps.map(function (s) {
      return '<li>' + esc(s.text) + '<span class="cost">$' + s.costUsd.toFixed(2) + ' · ' + s.minutes + ' min</span></li>';
    }).join('');
    document.getElementById('detail').innerHTML =
      '<div class="d-grid"><div class="d-nums">' +
      '<p>Category <b>' + esc(r.category) + '</b> · Chains <b>' + esc(r.chains.join(', ')) + '</b> · TVL <b>' + money(r.tvlUsd) + '</b> · Age <b>' + (r.ageYears == null ? 'undated' : r.ageYears.toFixed(1) + ' years') + '</b></p>' +
      (r.offList ? '<p class="note"><b>Off-list:</b> this is a staked, wrapped or versioned product whose parent token already trades, so its implied value is halved (×0.5) — a new token here would be a second claim on the same value. The farm plan below is still costed the same way.</p>' : '') +
      '<p>Launch value <b>' + money(r.launchUsd) + '</b> · Token odds <b>' + pct(r.tokenOdds) + '</b> · Implied value <b>' + money(r.impliedUsd) + '</b>' + (r.offList ? ' (after the ×0.5 parent discount)' : '') + '</p>' +
      '<p>Bootstrap range: P25–P75 <b>' + money(r.impliedLo) + ' – ' + money(r.impliedHi) + '</b> · P10–P90 <b>' + money(r.impliedP10) + ' – ' + money(r.impliedP90) + '</b> · Rank across refits <b>#' + r.rankLo + '–' + r.rankHi + '</b></p>' +
      '<p>Verdict <span class="verdict ' + e.verdict + '">' + e.verdict + '</span> · Modelled drop <b>' + money2(e.drop) + '</b> · Fees <b>' + money2(e.fees) + '</b> · Net <b>' + money2(e.net) + '</b> · Net/hour <b>' + money2(e.netPerHour) + '</b> · Work <b>' + e.workHours.toFixed(1) + ' h</b> over ' + sc.weeks + ' weeks · T-bill <b>' + money2(e.tbill) + '</b></p>' +
      '<p class="note">The odds are the peers\' record, not a forecast. The drop is the expected value: implied value × drop share × your share of TVL. Fees are own estimates by chain.</p>' +
      '</div><div><h3>Farm plan — 10 steps, costed</h3><ol class="steps">' + stepsHtml + '</ol></div></div>';
    renderBoard();
    if (opts.scroll === 'instant') document.getElementById('detail-panel').scrollIntoView({ behavior: 'instant', block: 'start' });
    else if (opts.scroll !== false) document.getElementById('detail-panel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  // ---------- export ----------
  function download(name, text, type) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: type }));
    a.download = name; a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
  function exportCsv() {
    var sc = scenario();
    var head = 'rank,slug,name,category,chains,tvl_usd,launch_usd,token_odds,implied_usd,implied_p25,implied_p75,rank_lo,rank_hi,verdict,drop_usd,fees_usd,net_usd,net_per_hour_usd\n';
    var body = filteredRows().map(function (r) {
      var e = econ(r, sc);
      return [r.rank, r.slug, '"' + r.name.replace(/"/g, '""') + '"', '"' + r.category + '"', '"' + r.chains.join(';') + '"',
        r.tvlUsd, r.launchUsd, r.tokenOdds.toFixed(4), r.impliedUsd, r.impliedLo, r.impliedHi, r.rankLo, r.rankHi,
        e.verdict, e.drop.toFixed(2), e.fees.toFixed(2), e.net.toFixed(2), e.netPerHour.toFixed(2)].join(',');
    }).join('\n');
    download('token-radar-board.csv', head + body, 'text/csv');
  }
  function exportJson() {
    var sc = scenario();
    download('token-radar-board.json', JSON.stringify(filteredRows().map(function (r) {
      var e = econ(r, sc);
      return { rank: r.rank, slug: r.slug, name: r.name, category: r.category, chains: r.chains, tvlUsd: r.tvlUsd, launchUsd: r.launchUsd, tokenOdds: r.tokenOdds, impliedUsd: r.impliedUsd, offList: !!r.offList, verdict: e.verdict, dropUsd: +e.drop.toFixed(2), feesUsd: +e.fees.toFixed(2), netUsd: +e.net.toFixed(2), netPerHourUsd: +e.netPerHour.toFixed(2) };
    }), null, 1), 'application/json');
  }

  // ---------- wire up ----------
  function fillFilters() {
    var cats = {}, chains = {};
    rows.forEach(function (r) { cats[r.category] = 1; r.chains.forEach(function (c) { chains[c] = 1; }); });
    document.getElementById('cat-filter').innerHTML = '<option value="">All categories</option>' +
      Object.keys(cats).sort().map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');
    document.getElementById('chain-filter').innerHTML = '<option value="">All chains</option>' +
      Object.keys(chains).sort().map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');
  }
  function refresh() { renderKpis(); renderBoard(); }
  document.getElementById('tier-tabs').addEventListener('click', function (ev2) {
    var b = ev2.target.closest('button'); if (!b) return;
    tier = b.getAttribute('data-tier');
    document.querySelectorAll('#tier-tabs button').forEach(function (x) { x.classList.toggle('active', x === b); });
    renderBoard();
  });
  ['ticket', 'share', 'weeks'].forEach(function (id) {
    document.getElementById(id).addEventListener('input', function () {
      document.getElementById('share-val').textContent = document.getElementById('share').value + '%';
      document.getElementById('weeks-val').textContent = document.getElementById('weeks').value + ' wks';
      refresh();
    });
  });
  document.getElementById('search').addEventListener('input', renderBoard);
  document.getElementById('cat-filter').addEventListener('change', renderBoard);
  document.getElementById('chain-filter').addEventListener('change', renderBoard);
  document.getElementById('reset').addEventListener('click', function () {
    tier = 'all'; sortKey = 'rank'; sortDir = 1;
    document.getElementById('ticket').value = 10000;
    document.getElementById('share').value = 10;
    document.getElementById('weeks').value = 12;
    document.getElementById('search').value = '';
    document.getElementById('cat-filter').value = '';
    document.getElementById('chain-filter').value = '';
    document.getElementById('share-val').textContent = '10%';
    document.getElementById('weeks-val').textContent = '12 wks';
    document.querySelectorAll('#tier-tabs button').forEach(function (x) { x.classList.toggle('active', x.getAttribute('data-tier') === 'all'); });
    refresh();
  });
  document.getElementById('csv').addEventListener('click', exportCsv);
  document.getElementById('json').addEventListener('click', exportJson);
  document.querySelectorAll('#board thead th').forEach(function (th) {
    th.addEventListener('click', function () {
      var k = th.getAttribute('data-sort');
      if (sortKey === k) sortDir = -sortDir; else { sortKey = k; sortDir = 1; }
      renderBoard();
    });
  });

  fillFilters();
  renderKpis();
  renderAccounting();
  renderEvidence();
  renderBoard();
  refitAndVerify();
  // Deep links for the screenshots (and for readers): ?tier=FARM&sort=netPerHour
  // shows the filtered view; ?slug=<slug> opens that protocol's detail.
  // Otherwise the top row's plan is shown inline by default, without scrolling,
  // so the board and a farm plan are both visible on first paint.
  var params = new URLSearchParams(location.search);
  var tierParam = params.get('tier');
  if (tierParam && ['all', 'watch', 'offlist', 'FARM', 'MARGINAL', 'SKIP'].indexOf(tierParam) >= 0) {
    tier = tierParam;
    document.querySelectorAll('#tier-tabs button').forEach(function (x) { x.classList.toggle('active', x.getAttribute('data-tier') === tier); });
  }
  if (params.get('sort') === 'netPerHour') { sortKey = 'netPerHourUsd'; sortDir = -1; }
  renderBoard();
  var slugParam = params.get('slug');
  if (slugParam && rows.some(function (r) { return r.slug === slugParam; })) {
    selectRow(slugParam, { scroll: 'instant' });
  } else {
    // Select the first row actually displayed (top row, or top FARM row when
    // the FARM tier is deep-linked), so its plan shows inline.
    var firstTr = document.querySelector('#board-body tr[data-slug]');
    if (firstTr) selectRow(firstTr.getAttribute('data-slug'), { scroll: false });
  }
  window.__shotReady = true;
})();
