(function () {
  'use strict';
  var APP = window.__APP__;
  if (!APP) return;
  var T = APP.i18n.results;
  var LOCALES = { en: 'en-US', ru: 'ru-RU', pl: 'pl-PL', uk: 'uk-UA', cs: 'cs-CZ', es: 'es-ES', it: 'it-IT', de: 'de-DE' };
  var locale = LOCALES[APP.lang] || 'en-US';
  var fmtMoney = new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  var fmtNum = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });

  var els = {
    audience: document.getElementById('audience'),
    conversion: document.getElementById('conversion'),
    price: document.getElementById('price'),
    results: document.getElementById('results'),
    chart: document.getElementById('chart'),
  };

  function billing() {
    var r = document.querySelector('input[name="billing"]:checked');
    return r ? r.value : 'annualPerMonth';
  }

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function pickPlan(platform, buyersYear, audience, billingKey) {
    var plans = platform.plans.slice().sort(function (a, b) { return a[billingKey] - b[billingKey]; });
    for (var i = 0; i < plans.length; i++) {
      var lim = plans[i].limits;
      var fits = true;
      if (platform.fitBy === 'students12mo' && lim.students != null && buyersYear > lim.students) fits = false;
      if (platform.fitBy === 'contacts' && lim.contacts != null && audience > lim.contacts) fits = false;
      if (fits) return { plan: plans[i], overLimit: false };
    }
    return { plan: plans[plans.length - 1], overLimit: true };
  }

  function compute() {
    var audience = Math.max(0, Number(els.audience.value) || 0);
    var convPct = Number(els.conversion.value) || 0;
    var price = Math.max(0, Number(els.price.value) || 0);
    var billingKey = billing();

    var buyersYear = audience * convPct / 100;
    var salesMo = buyersYear / 12;

    var rows = APP.platforms.map(function (p) {
      var sel = pickPlan(p, buyersYear, audience, billingKey);
      var plan = sel.plan;
      var feePerSale = price * (plan.transactionFeePct / 100) + price * (p.processing.pct / 100) + p.processing.fixed;
      var margin = price - feePerSale;
      var gross = salesMo * price;
      var fees = salesMo * feePerSale;
      var planCost = plan[billingKey];
      var net = gross - fees - planCost;
      var breakEven = margin > 0 ? Math.ceil(planCost / margin) : null;
      return {
        platform: p, plan: plan, overLimit: sel.overLimit,
        salesMo: salesMo, gross: gross, fees: fees, planCost: planCost,
        netMo: net, netYear: net * 12, breakEven: breakEven,
      };
    });

    var best = rows.reduce(function (a, b) { return b.netMo > a.netMo ? b : a; }, rows[0]);
    renderTable(rows, best);
    renderChart(rows);
  }

  function cls(v) { return v >= 0 ? 'pos' : 'neg'; }

  function renderTable(rows, best) {
    var h = '<div class="table-wrap"><table class="results"><thead><tr>' +
      '<th>' + esc(T.platform) + '</th>' +
      '<th class="num">' + esc(T.salesMo) + '</th>' +
      '<th class="num">' + esc(T.grossMo) + '</th>' +
      '<th class="num">' + esc(T.feesMo) + '</th>' +
      '<th class="num">' + esc(T.planCostMo) + '</th>' +
      '<th class="num">' + esc(T.netMo) + '</th>' +
      '<th class="num">' + esc(T.netYear) + '</th>' +
      '</tr></thead><tbody>';
    rows.forEach(function (r) {
      var isBest = r === best;
      var be = r.breakEven != null
        ? T.breakEven.replace('{n}', String(r.breakEven))
        : T.breakEvenNone;
      h += '<tr' + (isBest ? ' class="winner"' : '') + '>' +
        '<td class="platform-cell"><span class="avatar av-' + r.platform.id + '" aria-hidden="true">' + esc(r.platform.name[0]) + '</span><strong>' + esc(r.platform.name) + '</strong>' +
        (isBest ? '<span class="badge">' + esc(T.bestChoice) + '</span>' : '') +
        (r.overLimit ? '<span class="badge warn">' + esc(T.overLimit) + '</span>' : '') +
        '<div class="plan-name">' + esc(T.plan) + ': ' + esc(r.plan.name) + '</div>' +
        '<div class="plan-name">' + esc(be) + '</div>' +
        '<a class="btn btn-small" target="_blank" rel="sponsored nofollow noopener" href="' + esc(APP.affiliates[r.platform.id]) + '">' +
        esc(APP.i18n.ctaVisit.replace('{name}', r.platform.name)) + '</a></td>' +
        '<td class="num">' + fmtNum.format(r.salesMo) + '</td>' +
        '<td class="num">' + fmtMoney.format(r.gross) + '</td>' +
        '<td class="num">−' + fmtMoney.format(r.fees) + '</td>' +
        '<td class="num">−' + fmtMoney.format(r.planCost) + '</td>' +
        '<td class="num ' + cls(r.netMo) + '"><strong>' + fmtMoney.format(r.netMo) + '</strong></td>' +
        '<td class="num ' + cls(r.netYear) + '">' + fmtMoney.format(r.netYear) + '</td>' +
        '</tr>';
    });
    h += '</tbody></table></div>';
    els.results.innerHTML = h;
  }

  // ----- chart: cumulative net profit, 12 months, 3 series -----
  var W = 720, H = 300, PAD = { l: 56, r: 96, t: 12, b: 28 };

  function renderChart(rows) {
    var series = rows.map(function (r) {
      var pts = [];
      for (var m = 1; m <= 12; m++) pts.push(r.netMo * m);
      return { name: r.platform.name, pts: pts };
    });
    var all = [0];
    series.forEach(function (s) { all = all.concat(s.pts); });
    var min = Math.min.apply(null, all), max = Math.max.apply(null, all);
    if (min === max) max = min + 1;
    var span = max - min;
    min -= span * 0.05; max += span * 0.05;

    function x(m) { return PAD.l + (m - 1) / 11 * (W - PAD.l - PAD.r); }
    function y(v) { return PAD.t + (max - v) / (max - min) * (H - PAD.t - PAD.b); }

    var ticks = niceTicks(min, max, 4);
    var svg = '';
    ticks.forEach(function (tv) {
      svg += '<line class="' + (tv === 0 ? 'zeroline' : 'gridline') + '" x1="' + PAD.l + '" x2="' + (W - PAD.r) + '" y1="' + y(tv) + '" y2="' + y(tv) + '"/>';
      svg += '<text x="' + (PAD.l - 8) + '" y="' + (y(tv) + 4) + '" text-anchor="end">' + shortMoney(tv) + '</text>';
    });
    for (var m = 1; m <= 12; m++) {
      svg += '<text x="' + x(m) + '" y="' + (H - 8) + '" text-anchor="middle">' + m + '</text>';
    }
    series.forEach(function (s, i) {
      var d = s.pts.map(function (v, idx) { return (idx ? 'L' : 'M') + x(idx + 1).toFixed(1) + ' ' + y(v).toFixed(1); }).join('');
      svg += '<path class="series s-' + i + '" d="' + d + '"/>';
      var ly = y(s.pts[11]);
      svg += '<circle class="dot-' + i + '" cx="' + x(12).toFixed(1) + '" cy="' + ly.toFixed(1) + '" r="3.5"/>';
      svg += '<text class="direct-label" x="' + (x(12) + 8) + '" y="' + (ly + 4) + '">' + esc(s.name) + '</text>';
    });
    svg += '<line id="crosshair" class="crosshair" y1="' + PAD.t + '" y2="' + (H - PAD.b) + '" x1="-10" x2="-10" visibility="hidden"/>';
    svg += '<rect id="capture" x="' + PAD.l + '" y="' + PAD.t + '" width="' + (W - PAD.l - PAD.r) + '" height="' + (H - PAD.t - PAD.b) + '" fill="transparent"/>';

    var legend = series.map(function (s, i) {
      return '<span><span class="chip" style="background:var(--series-' + (i + 1) + ')"></span>' + esc(s.name) + '</span>';
    }).join('');

    els.chart.innerHTML =
      '<div class="chart-title">' + esc(T.chartTitle) + '</div>' +
      '<div class="chart-legend">' + legend + '</div>' +
      '<div class="chart-box">' +
      '<svg class="chart-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(T.chartTitle) + '">' + svg + '</svg>' +
      '<div class="chart-tooltip" id="tooltip"></div>' +
      '</div>';

    attachHover(series, x, y);
  }

  function attachHover(series, x, y) {
    var box = els.chart.querySelector('.chart-box');
    var svgEl = els.chart.querySelector('svg');
    var cross = els.chart.querySelector('#crosshair');
    var tip = els.chart.querySelector('#tooltip');
    var capture = els.chart.querySelector('#capture');

    function onMove(ev) {
      var rect = svgEl.getBoundingClientRect();
      var sx = (ev.clientX - rect.left) * (W / rect.width);
      var m = Math.round((sx - PAD.l) / (W - PAD.l - PAD.r) * 11) + 1;
      m = Math.max(1, Math.min(12, m));
      var cx = x(m);
      cross.setAttribute('x1', cx); cross.setAttribute('x2', cx);
      cross.setAttribute('visibility', 'visible');
      var html = '<strong>' + esc(T.chartMonth) + ' ' + m + '</strong><br>';
      series.forEach(function (s, i) {
        html += '<div><span class="chip" style="background:var(--series-' + (i + 1) + ')"></span>' + esc(s.name) +
          '<span class="tt-val">' + fmtMoney.format(s.pts[m - 1]) + '</span></div>';
      });
      tip.innerHTML = html;
      tip.style.display = 'block';
      var bw = box.clientWidth;
      var px = cx / W * bw;
      tip.style.left = Math.min(px + 12, bw - tip.offsetWidth - 4) + 'px';
      tip.style.top = '10px';
    }
    function onLeave() {
      cross.setAttribute('visibility', 'hidden');
      tip.style.display = 'none';
    }
    capture.addEventListener('mousemove', onMove);
    capture.addEventListener('mouseleave', onLeave);
  }

  function niceTicks(min, max, n) {
    var span = max - min;
    var step = Math.pow(10, Math.floor(Math.log10(span / n)));
    var err = span / n / step;
    if (err >= 7.5) step *= 10; else if (err >= 3.5) step *= 5; else if (err >= 1.5) step *= 2;
    var ticks = [];
    for (var v = Math.ceil(min / step) * step; v <= max; v += step) ticks.push(Math.round(v * 100) / 100);
    return ticks;
  }

  function shortMoney(v) {
    var a = Math.abs(v);
    var s = a >= 1e6 ? (a / 1e6).toFixed(1) + 'M' : a >= 1e3 ? (a / 1e3).toFixed(a >= 1e4 ? 0 : 1) + 'k' : String(Math.round(a));
    return (v < 0 ? '−$' : '$') + s;
  }

  ['input', 'change'].forEach(function (evt) {
    document.getElementById('calculator').addEventListener(evt, compute);
  });
  compute();
})();
