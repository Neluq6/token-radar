// Launch Radar dashboard: board, per-protocol detail, filters and the method view.
// Renders entirely from window.RADAR (data.js, written by main.ts beside this page). No network.
(function () {
  'use strict';
  var R = window.RADAR;
  var app = document.getElementById('app');
  var top = document.getElementById('top');
  var foot = document.getElementById('foot');

  function fmt$(n) {
    if (n === null || n === undefined) return '—';
    var a = Math.abs(n);
    if (a >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + n.toFixed(a < 10 && a % 1 !== 0 ? 2 : 0);
  }
  function fmtPct(n) {
    if (n === null || n === undefined) return '—';
    return (n > 0 ? '+' : '') + n.toFixed(1) + '%';
  }
  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function ageLabel(days) {
    if (days === null || days === undefined) return 'age unknown';
    if (days < 365) return Math.round(days / 30) + ' mo old';
    return (days / 365).toFixed(1) + ' yrs old';
  }

  function header() {
    var f = R.fit;
    top.innerHTML =
      '<h1>Launch <span class="radar">Radar</span></h1>' +
      '<p class="sub">Every protocol in the sealed DefiLlama snapshot (' + esc(R.as_of) + ') that records no token, ' +
      'priced by two models fitted on the snapshot itself: a launch value from the traded protocols\' own ' +
      'market caps, and token odds from how many look-alike peers already record a token. ' +
      'Implied value = launch value &times; odds. Every farm plan is costed before its verdict.</p>' +
      '<div class="selfcheck"><b>Self-check:</b> all ' + R.protocol_total + ' protocols accounted for in the strip below &middot; ' +
      'value model tested held-out twice: &times;' + f.value.split_half_x + ' split-half, &times;' + f.value.walk_forward_x + ' walk-forward ' +
      '(flat benchmark &times;' + f.value.flat_benchmark_x + ', placebo &times;' + f.value.placebo_x + ') &middot; ' +
      'odds Brier ' + f.odds.split_half_brier + ' vs base-rate ' + f.odds.base_rate_brier + ' &middot; ' +
      '<a href="#/model">how the models are fitted</a></div>';
  }

  function strip() {
    return '<div class="strip">' + R.lanes.map(function (l) {
      return '<div class="lane"><div class="n">' + l.count + '</div><div class="t">' + esc(l.lane) + '</div><div class="d">' + esc(l.note) + '</div></div>';
    }).join('') + '</div>';
  }

  function parseHash() {
    var h = location.hash.replace(/^#\/?/, '');
    var parts = h.split('?');
    var params = {};
    if (parts[1]) parts[1].split('&').forEach(function (kv) {
      var p = kv.split('=');
      params[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || '');
    });
    return { path: parts[0] || '', params: params };
  }

  function boardView(params) {
    var cats = [];
    R.rows.forEach(function (r) { if (r.category && cats.indexOf(r.category) < 0) cats.push(r.category); });
    cats.sort();
    var q = params.q || '', cat = params.cat || '', verdict = params.verdict || '', watch = params.watch === '1';
    var html = strip();
    html += '<div class="controls">' +
      '<input type="search" id="fq" placeholder="Search name or slug" value="' + esc(q) + '">' +
      '<label>Category <select id="fcat"><option value="">All</option>' +
      cats.map(function (c) { return '<option' + (c === cat ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></label>' +
      '<label>Verdict <select id="fverdict"><option value="">All</option>' +
      ['Farm', 'Thin', 'Skip'].map(function (v) { return '<option' + (v === verdict ? ' selected' : '') + '>' + v + '</option>'; }).join('') + '</select></label>' +
      '<label><input type="checkbox" id="fwatch"' + (watch ? ' checked' : '') + '> Watchlist only (' + R.watchlist_size + ')</label>' +
      '<a class="btn" href="#/live">Live tokens</a><a class="btn" href="#/model">Method &amp; tests</a>' +
      '<span class="count" id="fcount"></span></div>';
    html += '<table><thead><tr>' +
      '<th class="l">#</th><th class="l">Protocol</th><th class="l">Category</th><th>TVL</th><th>7d</th><th class="l">Age</th>' +
      '<th>Launch value</th><th>Odds</th><th>Implied</th><th class="l">Verdict</th><th>Net</th><th>Net/hr</th></tr></thead><tbody id="rows"></tbody></table>';
    app.innerHTML = html;

    function apply() {
      var qv = document.getElementById('fq').value.toLowerCase();
      var cv = document.getElementById('fcat').value;
      var vv = document.getElementById('fverdict').value;
      var wv = document.getElementById('fwatch').checked;
      var shown = R.rows.filter(function (r) {
        if (qv && (r.name + ' ' + r.slug).toLowerCase().indexOf(qv) < 0) return false;
        if (cv && r.category !== cv) return false;
        if (vv && r.verdict !== vv) return false;
        if (wv && !r.watchlist) return false;
        return true;
      });
      document.getElementById('fcount').textContent = shown.length + ' of ' + R.rows.length + ' rows';
      document.getElementById('rows').innerHTML = shown.map(function (r) {
        return '<tr class="row" data-slug="' + esc(r.slug) + '">' +
          '<td class="l">' + r.rank + '</td>' +
          '<td class="l"><span class="name">' + esc(r.name) + '</span>' + (r.watchlist ? '<span class="watch">watchlist</span>' : '') +
          '<br><span class="slug">' + esc(r.slug) + ' &middot; ' + esc(r.chains.slice(0, 3).join(', ')) + '</span></td>' +
          '<td class="l">' + esc(r.category || '—') + '</td>' +
          '<td class="mono">' + fmt$(r.tvl_usd) + '</td>' +
          '<td class="mono ' + (r.change_7d > 0 ? 'pos' : r.change_7d < 0 ? 'neg' : '') + '">' + fmtPct(r.change_7d) + '</td>' +
          '<td class="l">' + ageLabel(r.age_days) + '</td>' +
          '<td class="mono">' + fmt$(r.launch_value_usd) + '</td>' +
          '<td class="mono">' + Math.round(r.token_odds * 100) + '%</td>' +
          '<td class="mono"><b>' + fmt$(r.implied_value_usd) + '</b></td>' +
          '<td class="l"><span class="verdict ' + r.verdict + '">' + r.verdict + '</span></td>' +
          '<td class="mono ' + (r.net_usd > 0 ? 'pos' : 'neg') + '">' + fmt$(r.net_usd) + '</td>' +
          '<td class="mono">' + fmt$(r.net_per_hour_usd) + '</td></tr>';
      }).join('');
      Array.prototype.forEach.call(document.querySelectorAll('tr.row'), function (tr) {
        tr.addEventListener('click', function () { location.hash = '#/p/' + tr.getAttribute('data-slug'); });
      });
      var state = [];
      if (qv) state.push('q=' + encodeURIComponent(qv));
      if (cv) state.push('cat=' + encodeURIComponent(cv));
      if (vv) state.push('verdict=' + encodeURIComponent(vv));
      if (wv) state.push('watch=1');
      history.replaceState(null, '', '#/' + (state.length ? '?' + state.join('&') : ''));
    }
    ['fq', 'fcat', 'fverdict', 'fwatch'].forEach(function (id) {
      document.getElementById(id).addEventListener('input', apply);
      document.getElementById(id).addEventListener('change', apply);
    });
    apply();
  }

  function detailView(slug) {
    var r = null;
    R.rows.forEach(function (x) { if (x.slug === slug) r = x; });
    if (!r) { app.innerHTML = '<p>Unknown protocol. <a href="#/">Back to the board</a></p>'; return; }
    var f = R.fit;
    var logLaunch = Math.log(r.launch_value_usd);
    function term(label, val) {
      var pct = Math.max(2, Math.min(100, Math.abs(val) / Math.max(1, Math.abs(logLaunch)) * 100));
      return '<tr><td>' + label + '</td><td class="mono">' + (val >= 0 ? '+' : '') + val.toFixed(2) + '</td>' +
        '<td style="width:45%"><div class="bar"><div style="width:' + pct + '%"></div></div></td></tr>';
    }
    var html = '<p><a href="#/">&larr; Back to the board</a></p>' +
      '<h1 style="font-size:24px">' + esc(r.name) + (r.watchlist ? '<span class="watch">watchlist</span>' : '') + '</h1>' +
      '<p class="sub">' + esc(r.slug) + ' &middot; ' + esc(r.category || 'uncategorised') + ' &middot; ' + esc(r.chains.join(', ') || 'no chains recorded') +
      ' &middot; tracked since ' + esc(r.listed_at || 'unknown') + ' (' + ageLabel(r.age_days) + ') &middot; records no token in the snapshot</p>' +
      '<div class="cards">' +
      '<div class="card"><div class="k">Implied value (rank #' + r.rank + ')</div><div class="v">' + fmt$(r.implied_value_usd) + '</div><div class="d">launch value &times; token odds</div></div>' +
      '<div class="card"><div class="k">Launch value</div><div class="v">' + fmt$(r.launch_value_usd) + '</div><div class="d">fitted from ' + f.anchors + ' traded peers</div></div>' +
      '<div class="card"><div class="k">Token odds</div><div class="v">' + Math.round(r.token_odds * 100) + '%</div><div class="d">share of look-alikes that already record a token</div></div>' +
      '<div class="card"><div class="k">TVL</div><div class="v">' + fmt$(r.tvl_usd) + '</div><div class="d">7d change ' + fmtPct(r.change_7d) + '</div></div>' +
      '<div class="card"><div class="k">Farm verdict</div><div class="v"><span class="verdict ' + r.verdict + '">' + r.verdict + '</span></div>' +
      '<div class="d">net ' + fmt$(r.net_usd) + ' &middot; ' + fmt$(r.net_per_hour_usd) + '/hr of your time</div></div>' +
      '</div>';
    html += '<section class="panel"><h2>What moves the launch value</h2>' +
      '<p class="sub">log(launch value) = intercept ' + f.value.intercept.toFixed(2) + ' + size + growth + category. ' +
      'Each term below is fitted, none is a constant someone picked.</p>' +
      '<table class="kv">' +
      term('Size: ' + f.value.log_tvl_coef.toFixed(2) + ' &times; log(TVL ' + fmt$(r.tvl_usd) + ')', r.size_term) +
      term('Growth: 7d TVL change ' + fmtPct(r.change_7d), r.growth_term) +
      term('Category offset: ' + esc(r.category || 'none'), r.category_offset) +
      '</table>';
    if (r.peers.length) {
      html += '<h3>Nearest priced peers (' + esc(r.category || '') + ')</h3><table class="kv">' +
        r.peers.map(function (p) {
          return '<tr><td>' + esc(p.name) + '</td><td class="mono">TVL ' + fmt$(p.tvl_usd) + ' &middot; market cap ' + fmt$(p.mcap_usd) + ' &middot; &times;' + (p.mcap_usd / p.tvl_usd).toFixed(2) + '</td></tr>';
        }).join('') + '</table>';
    }
    html += '</section>';
    html += '<section class="panel"><h2>The farm plan, costed</h2>' +
      '<table class="kv">' +
      '<tr><td>Capital the plan puts in</td><td class="mono">' + fmt$(r.capital_usd) + '</td></tr>' +
      '<tr><td>Plan cost (gas + capital at the risk-free rate)</td><td class="mono">' + fmt$(r.plan_cost_usd) + '</td></tr>' +
      '<tr><td>Expected reward (launch &times; odds &times; ' + (R.assumptions.airdrop_share * 100) + '% community share &times; your share of the farming crowd)</td><td class="mono">' + fmt$(r.expected_reward_usd) + '</td></tr>' +
      '<tr><td>Net</td><td class="mono"><b>' + fmt$(r.net_usd) + '</b> &rarr; <span class="verdict ' + r.verdict + '">' + r.verdict + '</span></td></tr></table>' +
      '<ol class="steps">' + r.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol></section>';
    app.innerHTML = html;
    window.scrollTo(0, 0);
  }

  function liveView() {
    var html = '<p><a href="#/">&larr; Back to the board</a></p><h1 style="font-size:24px">Live tokens</h1>' +
      '<p class="sub">Protocols that already record a token, at the market\'s own value. They are the anchors the value model is fitted on; they are never ranked.</p>' +
      '<table><thead><tr><th class="l">Protocol</th><th class="l">Category</th><th>TVL</th><th>Market cap</th><th>7d</th></tr></thead><tbody>' +
      R.live.map(function (p) {
        return '<tr><td class="l"><span class="name">' + esc(p.name) + '</span><br><span class="slug">' + esc(p.slug) + '</span></td>' +
          '<td class="l">' + esc(p.category || '—') + '</td><td class="mono">' + fmt$(p.tvl_usd) + '</td>' +
          '<td class="mono">' + fmt$(p.mcap_usd) + '</td><td class="mono">' + fmtPct(p.change_7d) + '</td></tr>';
      }).join('') + '</tbody></table>';
    app.innerHTML = html;
  }

  function modelView() {
    var f = R.fit, a = R.assumptions;
    var html = '<p><a href="#/">&larr; Back to the board</a></p><h1 style="font-size:24px">Method &amp; tests</h1>' +
      '<p class="sub">Model ' + esc(R.model_version) + ', fitted at run time on the sealed snapshot (' + esc(R.source) + '). ' +
      'The same code fits and scores; change the snapshot and every number below moves.</p>' + strip() +
      '<section class="panel"><h2>Value model</h2>' +
      '<p>log(market cap) = ' + f.value.intercept.toFixed(2) + ' + ' + f.value.log_tvl_coef.toFixed(2) + ' &times; log(TVL) + ' +
      f.value.growth_coef.toFixed(2) + ' &times; 7d growth + a per-category offset shrunk by its anchor count. ' +
      'Fitted on ' + f.anchors + ' traded protocols; ' + f.value.categories_fitted + ' categories carry their own offset.</p>' +
      '<table class="kv">' +
      '<tr><td>Held-out test 1: split-half (both directions)</td><td class="mono">median error &times;' + f.value.split_half_x + '</td></tr>' +
      '<tr><td>Held-out test 2: walk-forward (older fit, newer scored)</td><td class="mono">median error &times;' + f.value.walk_forward_x + '</td></tr>' +
      '<tr><td>Placebo: same fit, market caps shuffled between anchors</td><td class="mono">median error &times;' + f.value.placebo_x + ' — the control fails, as it must if the fit is signal</td></tr>' +
      '<tr><td>Flat benchmark: one median multiple for all (the starter\'s shape)</td><td class="mono">median error &times;' + f.value.flat_benchmark_x + '</td></tr></table></section>' +
      '<section class="panel"><h2>Odds model</h2>' +
      '<p>A logistic fit over all ' + R.protocol_total + ' protocols: the outcome is whether the protocol records a token. ' +
      'Features are size, age, age&sup2;, growth and chain count: the squared term lets the odds bend with age instead of ' +
      'forcing one direction, and the fitted curve follows the peers\' record (age coefficient ' + f.odds.age_coef + ', age&sup2; ' + f.odds.age_sq_coef + '). The base rate is ' + Math.round(f.odds.base_rate * 100) + '%.</p>' +
      '<table class="kv">' +
      '<tr><td>Held-out Brier, split-half</td><td class="mono">' + f.odds.split_half_brier + '</td></tr>' +
      '<tr><td>Held-out Brier, walk-forward</td><td class="mono">' + f.odds.walk_forward_brier + '</td></tr>' +
      '<tr><td>Brier of always answering the base rate</td><td class="mono">' + f.odds.base_rate_brier + '</td></tr></table></section>' +
      '<section class="panel"><h2>Farm costing</h2><table class="kv">' +
      '<tr><td>Community/airdrop share of a launch</td><td class="mono">' + (a.airdrop_share * 100) + '%</td></tr>' +
      '<tr><td>Competing farm capital</td><td class="mono">' + (a.competing_tvl_share * 100) + '% of TVL</td></tr>' +
      '<tr><td>Capital charged at</td><td class="mono">' + (a.risk_free_rate * 100) + '% a year (a T-bill)</td></tr>' +
      '<tr><td>Gas: open / per week / exit</td><td class="mono">$' + a.gas_open_usd + ' / $' + a.gas_week_usd + ' / $' + a.gas_exit_usd + '</td></tr>' +
      '<tr><td>Verdicts</td><td class="mono">Farm: expected reward &ge; 2&times; cost &middot; Thin: expected &gt; cost &middot; Skip: the rest</td></tr></table>' +
      '<p class="sub">A board\'s implied value is the entry\'s own claim from these fits, never a prediction that a token will be issued.</p></section>';
    app.innerHTML = html;
  }

  function render() {
    header();
    var h = parseHash();
    if (h.path.indexOf('p/') === 0) detailView(decodeURIComponent(h.path.slice(2)));
    else if (h.path === 'live') liveView();
    else if (h.path === 'model') modelView();
    else boardView(h.params);
    foot.innerHTML = 'Snapshot: ' + esc(R.source) + ' &middot; model ' + esc(R.model_version) + ' &middot; ' + R.board_size +
      ' rows ranked (' + R.watchlist_size + ' watchlist + ' + R.early_size + ' early), ' + R.protocol_total + ' protocols accounted for.';
  }
  window.addEventListener('hashchange', render);
  render();
})();
