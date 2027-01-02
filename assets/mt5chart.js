/* GoldSMC chart in Market Tools > Gold technicals.
   MT5 writes data/mt5-live.json to the "live-data" branch; this page reads it from GitHub. */
(function () {
  "use strict";
  var REPO = "srunsethm-collab/goldsmc", BRANCH = "live-data", FILE = "data/mt5-live.json";
  var LIB = "https://cdn.jsdelivr.net/npm/lightweight-charts@4.1.3/dist/lightweight-charts.standalone.production.js";
  var EVERY = 15000;               /* Cloudflare feed; 15s refresh */
  var TZ = 7 * 3600;               /* Cambodia */
  var host = document.getElementById("mt5-chart"), panel = document.getElementById("p-ta");
  if (!host || !panel) return;
  var chart, series, ema50, ema200, canvas, ctx, data, bars = [], lines = [], sig = "", timer, libAsked = false, first = true;
  var show = { strong: true, zones: true, marks: true, ema: true, levels: true, panel: false, forecast: true, swings: true, names: true, poc: true, sr: true, pattern: true, dots: true };
  var minScore = 7;
  var tfFilter = "all";
  var sideFilter = "all";
  var follow = true;

  function $(i) { return document.getElementById(i); }
  function status(ok, text) { $("mt5-dot").className = "dot " + (ok ? "ok" : "bad"); $("mt5-stat").textContent = text; }
  function css(n, d) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim() || d; }

  var FEED = window.GSMC_FEED_URL || "https://goldsmc-feed.srunseth-m.workers.dev/data";
  
  function normalize(d) {
    if (!d) return d;
    var o = Math.round((Number(d.offset) || 0) / 1800) * 1800;
    function shift(x) { var y = {}; for (var k in x) y[k] = x[k]; y.t = Number(x.t) - o; return y; }
    var out = {};
    for (var k in d) out[k] = d[k];
    out.offset = 0;
    out.candles = (d.candles || []).map(function (r) { return [r[0] - o, r[1], r[2], r[3], r[4]]; });
    out.signals = (d.signals || []).map(shift);
    out.marks = (d.marks || []).map(shift);
    out.zones = (d.zones || []).map(shift);
    out.sw = (d.sw || []).map(shift);
    out.pat = (d.pat || []).map(shift);
    return out;
  }

  function get() {
    function fromFeed() {
      return fetch(FEED + (FEED.indexOf("?") > -1 ? "&" : "?") + "t=" + Date.now(), { cache: "no-store" })
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
    }
    function fromGit() {
      var raw = function () {
        return fetch("https://raw.githubusercontent.com/" + REPO + "/" + BRANCH + "/" + FILE + "?t=" + Date.now(), { cache: "no-store" });
      };
      return fetch("https://api.github.com/repos/" + REPO + "/contents/" + FILE + "?ref=" + BRANCH, { headers: { Accept: "application/vnd.github.raw+json" } })
        .then(function (r) { return r.ok ? r : raw(); }, raw)
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
    }
    return fromFeed().catch(fromGit);
  }

  function build() {
    chart = LightweightCharts.createChart(host, {
      autoSize: true,
      layout: { background: { type: "solid", color: css("--surface", "#fff") }, textColor: css("--muted", "#52606F") },
      grid: { vertLines: { visible: false }, horzLines: { color: "rgba(128,128,128,.15)" } },
      timeScale: { timeVisible: true, secondsVisible: false, rightOffset: 32, barSpacing: 7 },
      rightPriceScale: { scaleMargins: { top: 0.05, bottom: 0.09 } },
      crosshair: { mode: 0 }
    });
    series = chart.addCandlestickSeries({ upColor: "#26a69a", downColor: "#ef5350", borderVisible: false, wickUpColor: "#26a69a", wickDownColor: "#ef5350" });
    var line = function (color, title) { return chart.addLineSeries({ color: color, lineWidth: 1, priceLineVisible: false, title: title, crosshairMarkerVisible: false }); };
    ema50 = line("#2962FF", "EMA 50"); ema200 = line("#FF9800", "EMA 200");
    canvas = document.createElement("canvas");
    canvas.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:5";
    host.appendChild(canvas); ctx = canvas.getContext("2d");
    (function loop() { if (!panel.hidden) draw(); requestAnimationFrame(loop); })();
  }

  /* the two new buttons */
  (function () {
    var row = document.querySelector("#p-ta .layers"); if (!row) return;
    [["pattern", "Pattern lines"], ["dots", "Break dots"]].forEach(function (n) {
      var b = document.createElement("button"); b.type = "button"; b.setAttribute("data-l", n[0]); b.textContent = n[1]; row.appendChild(b);
    });
  })();

  function wireControls() {
    document.querySelectorAll("#p-ta .layers button[data-l]").forEach(function (b) {
      b.setAttribute("aria-pressed", show[b.getAttribute("data-l")] ? "true" : "false");
      b.addEventListener("click", function () {
        var k = b.getAttribute("data-l");
        show[k] = !show[k];
        b.setAttribute("aria-pressed", show[k] ? "true" : "false");
        if (data && chart) render();
      });
    });
    var sel = document.getElementById("mt5-score");
    if (sel) sel.addEventListener("change", function () { minScore = +sel.value || 0; if (data && chart) render(); });
    var tf = document.getElementById("mt5-tf");
    if (tf) tf.addEventListener("change", function () { tfFilter = tf.value || "all"; if (data && chart) render(); });
    var side = document.getElementById("mt5-side");
    if (side) side.addEventListener("change", function () { sideFilter = side.value || "all"; if (data && chart) render(); });
    var fit = document.getElementById("mt5-fit");
    if (fit) fit.addEventListener("click", function () { fitAll(); });
    var rel = document.getElementById("mt5-reload");
    if (rel) rel.addEventListener("click", function () { if (window.LightweightCharts) load(); else start(); });
    var fol = document.getElementById("mt5-follow");
    if (fol) fol.addEventListener("click", function () {
      follow = !follow;
      fol.setAttribute("aria-pressed", follow ? "true" : "false");
      fol.textContent = follow ? "Following" : "Follow";
      if (follow && chart) toLatest();
    });
  }
  wireControls();

  function ema(len) {
    var k = 2 / (len + 1), e = null, out = [];
    bars.forEach(function (b, i) { e = e == null ? b.close : b.close * k + e * (1 - k); if (i >= len - 1) out.push({ time: b.time, value: e }); });
    return out;
  }

  /* free space kept right of the last candle for the tags, in pixels */
  function paneWidth() { return host.clientWidth - chart.priceScale("right").width(); }
  function room() { return Math.min(200, paneWidth() * .3); }
  function fitAll() {
    if (!chart || !bars.length) return;
    var pw = paneWidth(); if (pw < 100) { setTimeout(fitAll, 200); return; }
    chart.priceScale("right").applyOptions({ autoScale: true });
    var r = room(), n = bars.length;
    chart.timeScale().setVisibleLogicalRange({ from: -1, to: n - 1 + (n + 1) * r / (pw - r) });
  }
  function toLatest() {
    var v = chart.timeScale().getVisibleLogicalRange(), pw = paneWidth();
    if (v && pw > 100) chart.timeScale().scrollToPosition(room() * (v.to - v.from) / pw, false);
  }

  /* Chart patterns, trend lines and fresh break dots: the same rules as GoldSMC_TV_v5.41 FreshBreakDots. */
  var PAT = { swing: 5, tol: 0.35, extend: 25, fresh: 8 }, pat = null;
  function findPatterns() {
    var n = bars.length, L = PAT.swing, atr = 0, sum = 0;
    var h = [null, null, null], l = [null, null, null];          /* last, previous, the one before: {p, i} */
    var neck = null, type = 0, dots = [], lastBuy = null, lastSell = null, swings = [], usedH = -1, usedL = -1;
    function pivot(p, key, sign) {
      for (var j = p - L; j <= p + L; j++) {
        if (j === p) continue;
        var d = (bars[p][key] - bars[j][key]) * sign;
        if (d < 0 || (j > p && d === 0)) return false;
      }
      return true;
    }
    bars.forEach(function (b, i) {
      var tr = i ? Math.max(b.high - b.low, Math.abs(b.high - bars[i - 1].close), Math.abs(b.low - bars[i - 1].close)) : b.high - b.low;
      if (i < 14) { sum += tr; atr = i === 13 ? sum / 14 : 0; } else atr = (atr * 13 + tr) / 14;
      var p = i - L;                                              /* a swing is known 5 candles later */
      if (p >= L) {
        if (pivot(p, "high", 1)) h = [{ p: bars[p].high, i: p }, h[0], h[1]];
        if (pivot(p, "low", -1)) l = [{ p: bars[p].low, i: p }, l[0], l[1]];
      }
      if (i === n - 1 || !(atr > 0)) return;                      /* closed candles only */
      var tol = PAT.tol * atr, H = h[0], H1 = h[1], H2 = h[2], W = l[0], W1 = l[1], W2 = l[2];
      if (H && H1 && H.i > H1.i && Math.abs(H.p - H1.p) <= tol) {                 /* double top */
        neck = W && W.i > H1.i && W.i < H.i ? W.p : Math.min(H.p, H1.p) - atr * 0.5; type = 1;
      } else if (W && W1 && W.i > W1.i && Math.abs(W.p - W1.p) <= tol) {          /* double bottom */
        neck = H && H.i > W1.i && H.i < W.i ? H.p : Math.max(W.p, W1.p) + atr * 0.5; type = 2;
      } else if (H2 && H1 && H && Math.abs(H2.p - H.p) <= tol * 1.4 && H1.p > H2.p + tol && H1.p > H.p + tol) {   /* head and shoulders */
        var a = W1 ? W1.p : (H2.p + H.p) / 2; neck = (a + (W ? W.p : a)) / 2; type = 3;
      } else if (W2 && W1 && W && Math.abs(W2.p - W.p) <= tol * 1.4 && W1.p < W2.p - tol && W1.p < W.p - tol) {   /* inverse */
        var c = H1 ? H1.p : (W2.p + W.p) / 2; neck = (c + (H ? H.p : c)) / 2; type = 4;
      } else if (H && H1 && W && W1 && Math.abs(H.p - H1.p) <= tol && W.p > W1.p + tol * 0.3) {                   /* ascending triangle */
        neck = (H.p + H1.p) / 2; type = 5;
      } else if (H && H1 && W && W1 && Math.abs(W.p - W1.p) <= tol && H.p < H1.p - tol * 0.3) {                   /* descending triangle */
        neck = (W.p + W1.p) / 2; type = 6;
      }
      /* extra to the Pine script: a smaller dot on the first close past the latest swing high or low */
      if (i && H && H.i !== usedH && b.close > H.p && bars[i - 1].close <= H.p) { swings.push({ i: i, up: true, atr: atr }); usedH = H.i; }
      if (i && W && W.i !== usedL && b.close < W.p && bars[i - 1].close >= W.p) { swings.push({ i: i, up: false, atr: atr }); usedL = W.i; }
      if (neck == null || !i) return;
      var prev = bars[i - 1].close;
      if ((type === 2 || type === 4 || type === 5) && b.close > neck && prev <= neck) { dots.push({ i: i, up: true, atr: atr }); lastBuy = i; }
      if ((type === 1 || type === 3 || type === 6) && b.close < neck && prev >= neck) { dots.push({ i: i, up: false, atr: atr }); lastSell = i; }
    });
    var fresh = [];
    if (lastBuy != null && n - 1 - lastBuy <= PAT.fresh) fresh.push({ i: n - 1, up: true, atr: atr });
    if (lastSell != null && n - 1 - lastSell <= PAT.fresh) fresh.push({ i: n - 1, up: false, atr: atr });
    pat = { swings: swings.filter(function (d) { return !dots.some(function (x) { return x.i === d.i && x.up === d.up; }); }).slice(-12), dots: dots.slice(-12), fresh: fresh, atr: atr };
    shape(h, l, atr);
  }
  /* the one pattern shown now, with its neckline, guide lines and labels */
  function shape(h, l, atr) {
    var lines = [], tags = [], n = bars.length, xr = n - 1 + PAT.extend, last = bars[n - 1];
    var tol = PAT.tol * atr, H = h[0], H1 = h[1], H2 = h[2], W = l[0], W1 = l[1], W2 = l[2], found = false;
    function line(i0, p0, i1, p1, color, width, dash, ext) { lines.push({ i0: i0, p0: p0, i1: i1, p1: p1, color: color, width: width, dash: dash || [], ext: ext }); }
    function neckline(i0, p) { line(i0, p, xr, p, "#FF9800", 2, [7, 5]); }
    function tag(i, p, text, color, above) { tags.push({ i: i, p: p, text: text, color: color, above: above }); }
    function broke(up, ok, text) { if (ok) tag(n - 1, up ? last.high : last.low, text, up ? "#1B8F3A" : "#E0243F", up); }
    if (!(atr > 0)) { pat.lines = lines; pat.tags = tags; return; }
    if (H && H1) line(H1.i, H1.p, H.i, H.p, "rgba(242,54,69,.75)", 1.2, null, true);      /* trend lines */
    if (W && W1) line(W1.i, W1.p, W.i, W.p, "rgba(8,153,129,.75)", 1.2, null, true);
    if (H && H1 && H.i > H1.i && Math.abs(H.p - H1.p) <= tol) {
      var v = W && W.i > H1.i && W.i < H.i ? W.p : Math.min(last.low, bars[Math.max(0, n - 4)].low); found = true;
      neckline(H1.i, v); line(H1.i, H1.p, H.i, H.p, "rgba(242,54,69,.65)", 2);
      tag(H.i, H.p, "Double Top", "#E0243F", true); broke(false, last.close < v, "SELL ↓ close below neckline");
    }
    if (!found && W && W1 && W.i > W1.i && Math.abs(W.p - W1.p) <= tol) {
      var k = H && H.i > W1.i && H.i < W.i ? H.p : Math.max(last.high, bars[Math.max(0, n - 4)].high); found = true;
      neckline(W1.i, k); line(W1.i, W1.p, W.i, W.p, "rgba(8,153,129,.65)", 2);
      tag(W.i, W.p, "Double Bottom", "#089981", false); broke(true, last.close > k, "BUY ↑ close above neckline");
    }
    if (!found && H2 && H1 && H && Math.abs(H2.p - H.p) <= tol * 1.4 && H1.p > H2.p + tol && H1.p > H.p + tol) {
      var a = W1 ? W1.p : (H2.p + H.p) / 2, s = (a + (W ? W.p : a)) / 2; found = true;
      neckline(H2.i, s); line(H2.i, H2.p, H1.i, H1.p, "#9C27B0", 2); line(H1.i, H1.p, H.i, H.p, "#9C27B0", 2);
      tag(H1.i, H1.p, "Head & Shoulders", "#9C27B0", true); broke(false, last.close < s, "SELL ↓ close below neckline");
    }
    if (!found && W2 && W1 && W && Math.abs(W2.p - W.p) <= tol * 1.4 && W1.p < W2.p - tol && W1.p < W.p - tol) {
      var c = H1 ? H1.p : (W2.p + W.p) / 2, t = (c + (H ? H.p : c)) / 2; found = true;
      neckline(W2.i, t); line(W2.i, W2.p, W1.i, W1.p, "#2E7D32", 2); line(W1.i, W1.p, W.i, W.p, "#2E7D32", 2);
      tag(W1.i, W1.p, "Inv Head & Shoulders", "#2E7D32", false); broke(true, last.close > t, "BUY ↑ close above neckline");
    }
    if (!found && H && H1 && W && W1 && Math.abs(H.p - H1.p) <= tol && W.p > W1.p + tol * 0.3) {
      var f = (H.p + H1.p) / 2; found = true;
      neckline(H1.i, f); line(W1.i, W1.p, W.i, W.p, "#089981", 2, null, true);
      tag(H.i, f, "Ascending Triangle", "#2962FF", true); broke(true, last.close > f, "BUY ↑ close above flat top");
    }
    if (!found && H && H1 && W && W1 && Math.abs(W.p - W1.p) <= tol && H.p < H1.p - tol * 0.3) {
      var g = (W.p + W1.p) / 2; found = true;
      neckline(W1.i, g); line(H1.i, H1.p, H.i, H.p, "#E0243F", 2, null, true);
      tag(W.i, g, "Descending Triangle", "#F57C00", false); broke(false, last.close < g, "SELL ↓ close below flat bottom");
    }
    pat.lines = lines; pat.tags = tags;
  }
  function drawPatterns(ts, right) {
    if (!pat) return;
    var X = function (i) { return ts.logicalToCoordinate(i); }, Y = function (p) { return series.priceToCoordinate(p); };
    if (show.pattern) {
      var edge = Math.ceil(ts.coordinateToLogical(right) || bars.length + PAT.extend);
      pat.lines.forEach(function (l) {
        var i1 = l.i1, p1 = l.p1;
        if (l.ext && edge > i1 && l.i1 !== l.i0) { p1 += (l.p1 - l.p0) / (l.i1 - l.i0) * (edge - i1); i1 = edge; }
        var x0 = X(l.i0), x1 = X(i1), y0 = Y(l.p0), y1 = Y(p1); if (x0 == null || x1 == null || y0 == null || y1 == null) return;
        ctx.strokeStyle = l.color; ctx.lineWidth = l.width; ctx.setLineDash(l.dash); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.setLineDash([]);
      });
      pat.tags.forEach(function (t) {
        var x = X(t.i), y = Y(t.p); if (x == null || y == null) return;
        ctx.font = "700 10px Inter, system-ui, sans-serif";
        var w = ctx.measureText(t.text).width + 12, bx = Math.max(2, Math.min(x - w / 2, right - w - 2)), by = t.above ? y - 40 : y + 24;
        ctx.fillStyle = t.color; ctx.fillRect(bx, by, w, 16);
        ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(t.text, bx + 6, by + 8.5);
      });
    }
    if (show.dots) [[pat.swings, 10, 0.4], [pat.dots, 12, 0.4], [pat.fresh, 19, 0.7]].forEach(function (set) {
      set[0].forEach(function (d) {
        var b = bars[d.i], x = X(d.i), y = Y(d.up ? b.low - d.atr * set[2] : b.high + d.atr * set[2]); if (x == null || y == null) return;
        var r = set[1]; y += d.up ? r * .7 : -r * .7;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = d.up ? "#00E676" : "#FF1744"; ctx.fill();
        if (r === 10) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; ctx.stroke(); }
        ctx.fillStyle = "#fff"; ctx.font = "700 " + (r > 14 ? 11 : r < 11 ? 7 : 8) + "px Inter, system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(d.up ? "BUY" : "SELL", x, y + .5);
      });
    });
  }

  var panelBox;
  function renderPanel() {
    if (!panelBox) { panelBox = document.createElement("div"); panelBox.style.cssText = "position:absolute;left:10px;top:10px;z-index:6;padding:7px 10px;border:1px solid var(--line);border-radius:10px;background:var(--surface);opacity:.94;font:600 .74rem var(--mono,monospace);line-height:1.6;white-space:pre"; }
    if (panelBox.parentNode !== host) host.appendChild(panelBox);
    panelBox.style.display = show.panel ? "block" : "none";
    panelBox.textContent = [(data.symbol || "XAUUSD") + " " + (data.tf || ""), "Price  " + bars[bars.length - 1].close.toFixed(2), "Bias   " + (data.biasTxt || "–"), "RSI 14 " + (data.rsi != null ? (+data.rsi).toFixed(1) : "–")].join("\n");
  }

  function render() {
    var seen = {};
    bars = data.candles.map(function (r) { return { time: r[0] + TZ, open: r[1], high: r[2], low: r[3], close: r[4] }; })
      .filter(function (b) { if (seen[b.time]) return false; seen[b.time] = 1; return true; })
      .sort(function (a, b) { return a.time - b.time; });
    var tfOk = tfFilter === "all" || !data.tf || String(data.tf).toUpperCase().indexOf(tfFilter) >= 0;
    if (!tfOk) { status(false, "Feed is " + (data.tf || "?") + ". Select All TF or " + data.tf + " to see it."); return; }
    series.setData(bars); ema50.setData(show.ema ? ema(50) : []); ema200.setData(show.ema ? ema(200) : []);
    var sigs = (data.signals || []).slice().sort(function (a, b) { return a.t - b.t; });
    series.setMarkers(sigs.filter(function (s) { return seen[s.t + TZ]; }).map(function (s) {
      var buy = s.side === "BUY";
      return { time: s.t + TZ, position: buy ? "belowBar" : "aboveBar", color: buy ? "#0E9F6E" : "#D93A4F", shape: buy ? "arrowUp" : "arrowDown", text: s.side + " " + (s.score == null ? "" : s.score) };
    }));
    lines.forEach(function (l) { series.removePriceLine(l); });
    var px = bars[bars.length - 1].close;
    lines = (show.sr ? data.sr || [] : []).slice(0, 12).map(function (p) { var res = +p > px; return series.createPriceLine({ price: +p, color: res ? "#FF3B5C" : "#00AA5A", lineWidth: 1, lineStyle: 1, axisLabelVisible: true, title: res ? "RES" : "SUP" }); });
    swingLines(show.swings ? data.sw : [], function (o) { lines.push(series.createPriceLine(o)); });
    /* POC and value area sent by MT5 (0 or missing = not drawn) */
    if (show.poc) [["POC", data.poc, css("--fg", "#111827"), 0, 2], ["VAH", data.vah, "#B8860B", 2, 1], ["VAL", data.val, "#B8860B", 2, 1]].forEach(function (p) {
      if (+p[1] > 0) lines.push(series.createPriceLine({ price: +p[1], color: p[2], lineWidth: p[4], lineStyle: p[3], axisLabelVisible: true, title: p[0] }));
    });
    var cur = sigs[sigs.length - 1], done = { sl: "stopped out", tp1: "TP1 hit", tp2: "TP2 hit", tp3: "TP3 hit", open: "open" };
    var last = bars[bars.length - 1];
    $("mt5-info").textContent = (data.symbol || "XAUUSD") + " " + (data.tf || "") + " · " + last.close.toFixed(2) + (data.rsi != null ? " · RSI 14: " + (+data.rsi).toFixed(1) : "") + (data.biasTxt ? " · Bias: " + data.biasTxt : "") +
      (cur ? " · Last signal: " + cur.side + " " + (+cur.entry).toFixed(2) + " (" + (done[cur.status] || cur.status) + ")" : "");
    var age = Date.now() / 1000 - (data.updated || 0), when = new Date((data.updated || 0) * 1000).toLocaleString([], { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
    status(age < 600, (age < 600 ? "Live · updated " : "MT5 feed paused or market closed · last update ") + when);
    if (first) { first = false; fitAll(); }
    else if (follow) toLatest();
    findPatterns();
    renderPanel();
    if (window.gsmcOi) window.gsmcOi(series, last.close);
    if (window.gsmcLive) window.gsmcLive(data.signals || [], last.close);
    sig = "";
  }

  var used = [];                   /* label boxes already drawn, so labels do not cover each other */
  function place(x, y, w, h, above) {
    for (var n = 0; n < 4; n++) {
      var top = above ? y - 6 - h - n * (h + 2) : y + 6 + n * (h + 2), r = [x - w / 2, top, x + w / 2, top + h];
      if (!used.some(function (u) { return r[0] < u[2] && r[2] > u[0] && r[1] < u[3] && r[3] > u[1]; })) { used.push(r); return r; }
    }
    return null;                   /* no free space: skip (zoom in to see it) */
  }
  function tag(x, y, text, color, above) {
    ctx.font = "600 9px Inter, system-ui, sans-serif";
    var r = place(x, y, ctx.measureText(text).width + 8, 13, above); if (!r) return;
    ctx.fillStyle = color; ctx.fillRect(r[0], r[1], r[2] - r[0], 13);
    ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, x, r[1] + 7);
  }
  var SWC = { HH: "#009678", LH: "#c85a3c", HL: "#096ec8", LL: "#5a46c8" };
  /* lines at the last two swing highs and lows */
  function swingLines(sw, add) {
    [false, true].forEach(function (low) {
      (sw || []).filter(function (m) { return m.up === low; }).slice(-2).reverse().forEach(function (m, i) {
        add({ price: +m.p, color: SWC[m.k], lineWidth: i ? 1 : 2, lineStyle: i ? 2 : 0, axisLabelVisible: true, title: (i ? "Prev " : "") + m.k });
      });
    });
  }
  function badge(x, y, text, color, above) {
    ctx.font = "600 10px Inter, system-ui, sans-serif";
    var r = place(x, y, ctx.measureText(text).width + 10, 16, above); if (!r) return;
    ctx.fillStyle = color; ctx.fillRect(r[0], r[1], r[2] - r[0], 16);
    ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, x, r[1] + 8.5);
  }
  function freshDot(x, y, text, color) {
    ctx.font = "700 11px Inter, system-ui, sans-serif";
    var r = 16;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = color; ctx.fill();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(text, x, y + 0.5);
    used.push([x - r, y - r, x + r, y + r]);
  }

  /* STRONG BUY / SELL box, as on the MT5 chart. Kept inside the pane so it can always be read. */
  function strongBox(s, x, y, w, h) {
    var buy = s.side === "BUY", q = +s.score || 0, hit = { tp1: 1, tp2: 2, tp3: 3 }[s.status] || 0;
    var f = function (v) { return (+v).toFixed(2); };
    var rows = ["Q" + q + " " + (q >= 8 ? "A+" : q >= 6 ? "A" : q >= 4 ? "B" : "C") + " ★", (buy ? "▲ STRONG BUY" : "▼ STRONG SELL") + (s.tag ? " [" + String(s.tag).split(" ")[0] + "]" : ""),
      "E " + f(s.entry), (s.status === "sl" ? "X SL HIT " : "X SL ") + f(s.sl),
      "TP1 " + f(s.tp1) + (hit >= 1 ? "  hit" : ""), "TP2 " + f(s.tp2) + (hit >= 2 ? "  hit" : ""), "TP3 " + f(s.tp3) + (hit >= 3 ? "  hit" : "")];
    ctx.font = "700 10px Inter, system-ui, sans-serif";
    var bw = Math.max.apply(null, rows.map(function (t) { return ctx.measureText(t).width; })) + 14, bh = rows.length * 13 + 6;
    var bx = Math.max(2, Math.min(x - 8, w - bw - 2)), by = Math.max(2, Math.min(buy ? y + 16 : y - bh - 16, h - bh - 2));
    ctx.fillStyle = q >= 7 ? (buy ? "rgba(0,140,70,.94)" : "rgba(205,35,50,.94)") : (buy ? "rgba(96,160,120,.94)" : "rgba(215,110,118,.94)");
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    rows.forEach(function (t, i) { ctx.fillText(t, bx + 7, by + 10 + i * 13); });
    used.push([bx, by, bx + bw, by + bh]);
  }

  /* Entry / SL / TP zones, lines, price tags and forecast, as in the TradingView script (v5.36) */
  function tvPlan(c, s, xOf, yOf, sp, right, m1) {
    var n = c.length, last = c[n - 1], xl = xOf(last.time); if (xl == null) return;
    var f = function (v) { return (+v).toFixed(2); };
    ctx.font = "600 10px Inter, system-ui, sans-serif";
    if (s) {
      var buy = s.side === "BUY", x0 = xOf(s.ct), hit = { tp1: 1, tp2: 2, tp3: 3 }[s.status] || 0;
      var lv = [["ENTRY", s.entry, buy ? "#2196F3" : "#FF9800", []], ["SL", s.sl, "#FF3B5C", [6, 4]], ["TP1", s.tp1, "#00A85A", []], ["TP2", s.tp2, "#00923F", []], ["TP3", s.tp3, "#00796B", [2, 3]]];
      var tags = lv.map(function (l, i) { return (i > 1 && hit >= i - 1 ? "✓ " : "") + l[0] + " " + f(l[1]); });
      var tw = Math.max.apply(null, tags.map(function (t) { return ctx.measureText(t).width; })) + 12;
      var x1 = xl + sp * Math.max(4, Math.min(25, (right - xl - tw - 4) / sp)), y = lv.map(function (l) { return yOf(+l[1]); });
      if (x0 != null && y.every(function (v) { return v != null; })) {
        [[0, 1, "255,59,92", .13], [0, 2, "0,230,118", .14], [2, 3, "0,200,83", .11], [3, 4, "0,150,36", .09]].forEach(function (z) {
          ctx.fillStyle = "rgba(" + z[2] + "," + z[3] + ")"; ctx.fillRect(x0, Math.min(y[z[0]], y[z[1]]), x1 - x0, Math.abs(y[z[1]] - y[z[0]]));
        });
        lv.forEach(function (l, i) {
          ctx.strokeStyle = l[2]; ctx.lineWidth = i < 2 ? 2 : 1.5; ctx.setLineDash(l[3]);
          ctx.beginPath(); ctx.moveTo(x0, y[i]); ctx.lineTo(x1, y[i]); ctx.stroke(); ctx.setLineDash([]);
        });
        var prev = -1e9;            /* keep the five tags from covering each other */
        [0, 1, 2, 3, 4].sort(function (a, b) { return y[a] - y[b]; }).forEach(function (i) {
          var ty = Math.max(y[i], prev + 16); prev = ty;
          ctx.fillStyle = lv[i][2]; ctx.fillRect(x1, ty - 7.5, tw, 15);
          ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(tags[i], x1 + 6, ty + .5);
          used.push([x1, ty - 7.5, x1 + tw, ty + 7.5]);
        });
      }
    }
    if (n < 30 || !show.forecast) return;
    /* forecast: 24-bar slope, damping 0.5, small EMA bias, 10 bars ahead */
    var emaLast = function (len) { var k = 2 / (len + 1), e = c[0].close; c.forEach(function (b) { e = b.close * k + e * (1 - k); }); return e; };
    var atr = 0;
    for (var i = 1; i < n; i++) {
      var tr = Math.max(c[i].high - c[i].low, Math.abs(c[i].high - c[i - 1].close), Math.abs(c[i].low - c[i - 1].close));
      atr = i <= 14 ? (atr * (i - 1) + tr) / i : (atr * 13 + tr) / 14;
    }
    var ef = emaLast(m1 ? 34 : 50), es = emaLast(m1 ? 144 : 200);
    var drift = (last.close - c[n - 25].close) / 24 * 0.5 + (ef > es ? .02 : ef < es ? -.02 : 0) * atr;
    var end = last.close + drift * 10, ya = yOf(last.close), yb = yOf(end); if (ya == null || yb == null) return;
    var col = drift >= 0 ? "#00C853" : "#FF3B5C", xe = xl + 10 * sp;
    ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(xl, ya); ctx.lineTo(xe, yb); ctx.stroke();
    var txt = "Forecast " + (drift >= 0 ? "▲ " : "▼ ") + f(end), w = ctx.measureText(txt).width + 10;
    var r = place(Math.min(xe + w / 2, right - w / 2 - 2), yb, w, 15, drift >= 0); if (!r) return;
    ctx.fillStyle = col; ctx.fillRect(r[0], r[1], w, 15);
    ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillText(txt, r[0] + 5, r[1] + 8);
  }

  function draw() {
    if (!data || !bars.length) return;
    var w = host.clientWidth, h = host.clientHeight, dpr = window.devicePixelRatio || 1, ts = chart.timeScale(), last = bars[bars.length - 1];
    var now = [w, h, dpr, ts.timeToCoordinate(last.time), series.priceToCoordinate(last.close), series.priceToCoordinate(last.close + 10)].join("|");
    if (now === sig) return; sig = now;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var right = w - chart.priceScale("right").width();
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, right, h - ts.height()); ctx.clip();
    if (show.zones) (data.zones || []).forEach(function (z) {
      var t = z.t + TZ, x = ts.timeToCoordinate(t); if (x == null) { if (t < bars[0].time) x = 0; else return; }
      var a = series.priceToCoordinate(z.hi), b = series.priceToCoordinate(z.lo); if (a == null || b == null) return;
      var c = z.k === "FVG" ? "60,140,230" : z.k === "OB" || z.k === "STAR" ? (z.up ? "0,150,70" : "210,40,50") : "150,80,200";
      ctx.fillStyle = "rgba(" + c + ",.13)"; ctx.fillRect(x, a, right - x, b - a);
      ctx.strokeStyle = "rgb(" + c + ")"; ctx.strokeRect(x + 0.5, a + 0.5, right - x, b - a);
      ctx.fillStyle = "rgb(" + c + ")"; ctx.font = "600 11px Inter, system-ui, sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillText(z.k === "OB" ? (z.up ? "Bull OB" : "Bear OB") : z.k === "FVG" ? "FVG " + (z.up ? "▲" : "▼") : (z.lbl || "Zone"), x + 4, a + 3);
    });
    used = [];
    var ns = show.levels ? (data.signals || []).slice().sort(function (p, q) { return q.t - p.t; })[0] : null;
    if (ns) ns = Object.assign({ ct: ns.t + TZ }, ns);
    var sp = chart.timeScale().options().barSpacing;
    tvPlan(bars, ns, function (t) { return ts.timeToCoordinate(t); }, function (p) { return series.priceToCoordinate(p); }, sp, right, /M1$/.test(data.tf || ""));
    (data.signals || []).slice().sort(function (p, q) { return q.t - p.t; }).filter(function (s) { return show.strong && (+s.score || 0) >= minScore && (sideFilter === "all" || (sideFilter === "open" ? s.status === "open" : String(s.side).toLowerCase() === sideFilter)); }).slice(0, 5).forEach(function (s) {
      var t = s.t + TZ, x = ts.timeToCoordinate(t), c = bars.filter(function (b) { return b.time === t; })[0];
      if (x == null || !c) return;
      var y = series.priceToCoordinate(s.side === "BUY" ? c.low : c.high); if (y == null) return;
      strongBox(s, x, y, right, h - ts.height());
    });
    if (show.strong) (data.signals || []).slice().sort(function (p, q) { return q.t - p.t; }).filter(function (s) { return (+s.score || 0) >= minScore && (sideFilter === "all" || (sideFilter === "open" ? s.status === "open" : String(s.side).toLowerCase() === sideFilter)); }).slice(0, 3).forEach(function (s) {
      var t = s.t + TZ, x = ts.timeToCoordinate(t), c = bars.filter(function (b) { return b.time === t; })[0];
      if (x == null || !c) return;
      var buy = s.side === "BUY", y = series.priceToCoordinate(buy ? c.low : c.high); if (y == null) return;
      freshDot(x, buy ? y + 22 : y - 22, buy ? "BUY" : "SELL", buy ? "#00E676" : "#FF1744");
    });
    if (show.marks) (data.marks || []).forEach(function (m) {
      var x = ts.timeToCoordinate(m.t + TZ), y = series.priceToCoordinate(m.p); if (x == null || y == null) return;
      if (m.k === "Sweep") badge(x, y, "Sweep " + (m.up ? "▲" : "▼"), m.up ? "#16b88f" : "#e53950", !m.up);
      else badge(x, y, m.k + (m.up ? " ▲" : " ▼"), m.k === "BOS" ? "#0f8f86" : "#e08a00", m.up);
    });
    (show.swings ? data.sw || [] : []).slice().sort(function (p, q) { return q.t - p.t; }).forEach(function (m) {
      var x = ts.timeToCoordinate(m.t + TZ), y = series.priceToCoordinate(m.p); if (x == null || y == null) return;
      tag(x, y, m.k, SWC[m.k], !m.up);
    });
    (show.names ? data.pat || [] : []).slice().reverse().forEach(function (m) {
      var x = ts.timeToCoordinate(m.t + TZ), y = series.priceToCoordinate(m.p); if (x == null || y == null) return;
      tag(x, y, m.k, m.up ? "rgba(0,150,120,.85)" : "rgba(200,70,50,.85)", !m.up);
    });
    drawPatterns(ts, right);
    ctx.restore();
  }

  function load() {
    if (panel.hidden || document.hidden || !window.LightweightCharts) return;
    get().then(function (d) {
      if (!d || !d.candles || !d.candles.length) throw new Error("empty or no candles");
      data = normalize(d);
      if (!chart) build();
      render();
      setTimeout(function () {
        if (chart && host.clientWidth > 0) {
          try { chart.resize(host.clientWidth, host.clientHeight); } catch (e) {}
        }
      }, 50);
      status(true, "Live · " + (data.symbol || "XAUUSD") + " " + (data.tf || "") + " · " + data.candles.length + " bars");
    }).catch(function (err) {
      console.warn("MT5 chart load failed", err);
      status(false, data ? "Could not refresh. Showing the last data received." : "No data: " + (err && err.message ? err.message : "feed error"));
      if (data && !chart) { try { build(); render(); } catch (e) { console.error(e); } }
    });
  }

  function start() {
    if (panel.hidden || timer) return;
    if (!window.LightweightCharts) {
      status(false, "Chart library not loaded");
      return;
    }
    load();
    timer = setInterval(load, EVERY);
  }
  function onVisible() {
    if (!panel.hidden) {
      start();
      if (chart) {
        try { chart.resize(host.clientWidth, host.clientHeight); fitAll(); } catch (e) {}
      }
    }
  }
  new MutationObserver(onVisible).observe(panel, { attributes: true, attributeFilter: ["hidden"] });
  onVisible();
})();
