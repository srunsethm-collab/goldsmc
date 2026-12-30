/* GoldSMC chart in Market Tools > Gold technicals.
   MT5 writes data/mt5-live.json to the "live-data" branch; this page reads it from GitHub. */
(function () {
  "use strict";
  var REPO = "srunsethm-collab/goldsmc", BRANCH = "live-data", FILE = "data/mt5-live.json";
  var LIB = "https://cdn.jsdelivr.net/npm/lightweight-charts@4.1.3/dist/lightweight-charts.standalone.production.js";
  var EVERY = 90000;               /* GitHub allows 60 anonymous requests an hour per visitor */
  var TZ = 7 * 3600;               /* Cambodia */
  var host = document.getElementById("mt5-chart"), panel = document.getElementById("p-ta");
  if (!host || !panel) return;
  var chart, series, ema50, ema200, canvas, ctx, data, bars = [], lines = [], sig = "", timer, libAsked = false, first = true;
  var panelBox, on = { panel: false, strong: true, zones: true, marks: true, ema: true, levels: true, forecast: true, swings: true, names: true, poc: true, sr: true }, filter = "all";
  var minScore = 6;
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
    var none = function () { return null; };
    return Promise.all([fromGit().catch(none), fromFeed().catch(none)]).then(function (r) {
      var list = r.filter(function (d) { return d && d.candles && d.candles.length; }).map(normalize);
      if (!list.length) throw new Error("no data from either feed");
      list.sort(function (a, b) { return (b.updated || 0) - (a.updated || 0); });
      var best = list[0];
      list.slice(1).forEach(function (d) { ["sw", "pat", "poc", "vah", "val", "sr", "signals"].forEach(function (k) { if (best[k] == null || best[k].length === 0) best[k] = d[k]; }); });
      return best;
    });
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
    series = chart.addCandlestickSeries({ upColor: "#26a69a", downColor: "#ef5350", borderVisible: false, wickUpColor: "#26a69a", wickDownColor: "#ef5350", autoscaleInfoProvider: function (base) {   /* keep the newest signal's SL and TP3 inside the box */
      var r = base(), s = data && on.levels ? visible()[0] : null;
      if (r && r.priceRange && s && +s.sl > 0 && +s.tp3 > 0) {
        r.priceRange.minValue = Math.min(r.priceRange.minValue, +s.sl, +s.tp3);
        r.priceRange.maxValue = Math.max(r.priceRange.maxValue, +s.sl, +s.tp3);
      }
      return r;
    } });
    var line = function (color, title) { return chart.addLineSeries({ color: color, lineWidth: 1, priceLineVisible: false, title: title, crosshairMarkerVisible: false }); };
    ema50 = line("#2962FF", "EMA 50"); ema200 = line("#FF9800", "EMA 200");
    canvas = document.createElement("canvas");
    canvas.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:5";
    host.appendChild(canvas); ctx = canvas.getContext("2d");
    (function loop() { if (!panel.hidden) draw(); requestAnimationFrame(loop); 
})();
  }

  function visible() {             /* newest first: BUY / SELL / Open filter plus the minimum score */
    return ((data && data.signals) || []).slice().sort(function (a, b) { return b.t - a.t; }).filter(function (s) {
      if ((+s.score || 0) < minScore) return false;
      if (filter === "buy") return s.side === "BUY"; if (filter === "sell") return s.side === "SELL"; if (filter === "open") return s.status === "open"; return true;
    });
  }
  /* tap a box above the chart: move the chart to that candle so the box and arrow show there */
  function jumpTo(s) {
    var t = s.t + TZ, i = -1;
    bars.forEach(function (c, k) { if (c.time === t) i = k; });
    if (i < 0 || !chart) return;
    follow = false;
    var b = document.getElementById("mt5-follow"); if (b) { b.textContent = "Follow"; b.setAttribute("aria-pressed", "false"); }
    chart.timeScale().setVisibleLogicalRange({ from: i - 45, to: i + 55 });
    host.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  /* info panel on the chart: price and bias, plus where the last BUY and SELL are */
  function renderPanel() {
    if (!panelBox) {
      panelBox = document.createElement("div");
      panelBox.style.cssText = "position:absolute;left:10px;top:10px;z-index:6;min-width:158px;padding:7px 10px;border:1px solid var(--line);border-radius:10px;background:var(--surface);opacity:.94;font-size:.74rem;line-height:1.6";
    }
    if (panelBox.parentNode !== host) host.appendChild(panelBox);
    panelBox.style.display = on.panel ? "block" : "none";
    panelBox.textContent = "";
    var row = function (name, value, color, s) {
      var d = document.createElement("div"), a = document.createElement("span"), b = document.createElement("b");
      d.style.cssText = "display:flex;justify-content:space-between;gap:12px";
      a.textContent = name; a.style.color = "var(--muted)"; b.textContent = value; b.style.cssText = "font-family:var(--mono);font-weight:600" + (color ? ";color:" + color : "");
      d.appendChild(a); d.appendChild(b); panelBox.appendChild(d);
      if (s) { d.style.cursor = "pointer"; d.title = "Show this signal on the chart"; d.addEventListener("click", function () { jumpTo(s); }); }
    };
    row("Symbol", (data.symbol || "XAUUSD") + " " + (data.tf || ""));
    row("Price", bars[bars.length - 1].close.toFixed(2));
    row("Bias", (data.biasTxt || "–") + (data.bias != null ? " (" + data.bias + ")" : ""));
    row("RSI 14", data.rsi != null ? (+data.rsi).toFixed(1) : "–");
    ["BUY", "SELL"].forEach(function (side) {
      var s = (data.signals || []).filter(function (x) { return x.side === side; }).sort(function (a, b) { return b.t - a.t; })[0];
      var color = side === "BUY" ? "var(--up)" : "var(--down)";
      if (!s) { row("Last " + side, "none yet", color); return; }
      var seen = bars.some(function (c) { return c.time === s.t + TZ; });
      var time = new Date((s.t + TZ) * 1000).toLocaleString([], { timeZone: "UTC", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
      row("Last " + side, (+s.entry).toFixed(2), color, seen ? s : null);
      row("", time + (seen ? " · show ▶" : " · too old"), color, seen ? s : null);
    });
  }
  /* green BUY / red SELL boxes above the chart, newest first */
  function renderBoxes(list, offsetSec, zone) {
    var host = document.getElementById("boxes"); if (!host) return; host.textContent = ""; host.style.display = on.strong ? "grid" : "none";
    var mk = function (text, css) { var d = document.createElement("div"); if (text != null) d.textContent = text; if (css) d.style.cssText = css; return d; };
    if (!list.length) { host.appendChild(mk("No signals match this filter.")); return; }
    list.slice(0, 6).forEach(function (s) {
      var buy = s.side === "BUY", hit = { tp1: 1, tp2: 2, tp3: 3 }[s.status] || 0, f = function (v) { return (+v).toFixed(2); };
      var card = mk(null, "background:" + (buy ? "#0A7F4A" : "#C42B40") + ";color:#fff;border-radius:6px;padding:4px 6px;font-size:.6rem;line-height:1.3;text-align:center;font-family:var(--mono)");
      var o = { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }; if (zone) o.timeZone = zone;
      [(buy ? "▲ STRONG BUY" : "▼ STRONG SELL") + "  Q" + (+s.score || 0), new Date((s.t + offsetSec) * 1000).toLocaleString([], o),
       "Entry " + f(s.entry), "SL " + f(s.sl) + (s.status === "sl" ? "  HIT" : ""),
       "TP1 " + f(s.tp1) + (hit >= 1 ? "  ✓" : ""), "TP2 " + f(s.tp2) + (hit >= 2 ? "  ✓" : ""), "TP3 " + f(s.tp3) + (hit >= 3 ? "  ✓" : "")
      ].forEach(function (t, i) { card.appendChild(mk(t, i ? "" : "font-weight:700")); });
      var seen = bars.some(function (c) { return c.time === s.t + TZ; });
      var note = mk(seen ? "▼ show on chart" : "not on chart: too old", "margin-top:2px;opacity:.85");
      card.appendChild(note);
      if (seen) { card.style.cursor = "pointer"; card.addEventListener("click", function () { jumpTo(s); }); }
      host.appendChild(card);
    });
  }
  function wireControls() {
    document.querySelectorAll("#p-ta .layers button[data-l]").forEach(function (b) {
      b.setAttribute("aria-pressed", on[b.getAttribute("data-l")] ? "true" : "false");
      b.addEventListener("click", function () {
        var k = b.getAttribute("data-l");
        on[k] = !on[k];
        b.setAttribute("aria-pressed", on[k] ? "true" : "false");
        if (chart && data) show();
      });
    });
    var sel = document.getElementById("mt5-score");
    if (sel) sel.addEventListener("change", function () { minScore = +sel.value || 0; if (chart && data) show(); });
    var fbs = document.querySelectorAll(".mt5-filters button[data-f]");
    fbs.forEach(function (b) {
      b.addEventListener("click", function () {
        filter = b.getAttribute("data-f");
        fbs.forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
        if (chart && data) show();
      });
    });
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

  /* free space kept right of the last candle for the tags, in pixels, so it stays the same at any zoom */
  function paneWidth() { return host.clientWidth - chart.priceScale("right").width(); }
  function room() { return Math.min(200, paneWidth() * .3); }
  function fitAll() {                     /* every candle inside the box, with room for the tags */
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

  function show() {
    var seen = {};
    bars = data.candles.map(function (r) { return { time: r[0] + TZ, open: r[1], high: r[2], low: r[3], close: r[4] }; })
      .filter(function (b) { if (seen[b.time]) return false; seen[b.time] = 1; return true; })
      .sort(function (a, b) { return a.time - b.time; });
    series.setData(bars); ema50.setData(on.ema ? ema(50) : []); ema200.setData(on.ema ? ema(200) : []);
    renderBoxes(visible(), TZ, "UTC");
    renderPanel();
    if (window.gsmcOi) window.gsmcOi(series, bars[bars.length - 1].close);
    if (window.gsmcLive) window.gsmcLive(data.signals, bars[bars.length - 1].close);
    var sigs = (data.signals || []).slice().sort(function (a, b) { return a.t - b.t; });
    series.setMarkers(sigs.filter(function (s) { return visible().indexOf(s) > -1; }).filter(function (s) { return seen[s.t + TZ]; }).map(function (s) {
      var buy = s.side === "BUY";
      return { time: s.t + TZ, position: buy ? "belowBar" : "aboveBar", color: buy ? "#0E9F6E" : "#D93A4F", shape: buy ? "arrowUp" : "arrowDown", text: s.side + " " + (s.score == null ? "" : s.score) };
    }));
    lines.forEach(function (l) { series.removePriceLine(l); });
    var px = bars[bars.length - 1].close;
    lines = (on.sr ? data.sr || [] : []).slice(0, 12).map(function (p) { var res = +p > px; return series.createPriceLine({ price: +p, color: res ? "#FF3B5C" : "#00AA5A", lineWidth: 1, lineStyle: 1, axisLabelVisible: true, title: res ? "RES" : "SUP" }); });
    swingLines(on.swings ? data.sw : [], function (o) { lines.push(series.createPriceLine(o)); });
    /* POC and value area sent by MT5 (0 or missing = not drawn) */
    if (on.poc) [["POC", data.poc, css("--fg", "#111827"), 0, 2], ["VAH", data.vah, "#B8860B", 2, 1], ["VAL", data.val, "#B8860B", 2, 1]].forEach(function (p) {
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

  /* small STRONG BUY / SELL box with a line to its signal candle (x, y) */
  function strongBox(s, x, y, w, h, old) {
    var buy = s.side === "BUY", q = +s.score || 0, hit = { tp1: 1, tp2: 2, tp3: 3 }[s.status] || 0;
    var f = function (v) { return (+v).toFixed(2); };
    var rows = [(old ? "◀ " : "") + (buy ? "▲ BUY" : "▼ SELL") + " Q" + q, "E " + f(s.entry), "SL " + f(s.sl) + (s.status === "sl" ? " ✗" : ""),
      "TP1 " + f(s.tp1) + (hit >= 1 ? " ✓" : ""), "TP2 " + f(s.tp2) + (hit >= 2 ? " ✓" : ""), "TP3 " + f(s.tp3) + (hit >= 3 ? " ✓" : "")];
    ctx.font = "700 8.5px Inter, system-ui, sans-serif";
    var bw = Math.max.apply(null, rows.map(function (t) { return ctx.measureText(t).width; })) + 10, bh = rows.length * 10 + 4;
    var top = function (bx) { return on.panel && bx < 200 ? 175 : 2; };       /* stay clear of the info panel */
    var bx = old ? x : x - bw / 2, by = buy ? y + 46 : y - bh - 46;
    bx = Math.max(2, Math.min(bx, w - bw - 2)); by = Math.max(top(bx), Math.min(by, h - bh - 2));
    if (!old && x >= bx && x <= bx + bw && y >= by - 8 && y <= by + bh + 8) bx = Math.max(2, x - bw - 28);   /* never on top of its candle */
    for (var n = 0; n < 6 && used.some(function (u) { return bx < u[2] && bx + bw > u[0] && by < u[3] && by + bh > u[1]; }); n++)
      bx = old || bx - bw - 6 < 2 ? Math.min(w - bw - 2, bx + bw + 6) : bx - bw - 6;
    var col = q >= 7 ? (buy ? "#008c46" : "#cd2332") : (buy ? "#60a078" : "#d76e76");
    if (!old) {
      var ex = Math.max(bx, Math.min(x, bx + bw)), ey = Math.max(by, Math.min(y, by + bh));
      ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.stroke();
      var an = Math.atan2(y - ey, x - ex);          /* arrow head on the signal candle */
      ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 9 * Math.cos(an - .45), y - 9 * Math.sin(an - .45)); ctx.lineTo(x - 9 * Math.cos(an + .45), y - 9 * Math.sin(an + .45)); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = col; ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    rows.forEach(function (t, i) { ctx.fillText(t, bx + 5, by + 7 + i * 10); });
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
      var x1 = Math.min(right - tw - 2, xl + sp * Math.max(4, Math.min(25, (right - xl - tw - 4) / sp))), y = lv.map(function (l) { return yOf(+l[1]); });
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
    if (n < 30 || !on.forecast) return;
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
    if (on.zones) (data.zones || []).forEach(function (z) {
      var t = z.t + TZ, x = ts.timeToCoordinate(t); if (x == null) { if (t < bars[0].time) x = 0; else return; }
      var a = series.priceToCoordinate(z.hi), b = series.priceToCoordinate(z.lo); if (a == null || b == null) return;
      var c = z.k === "FVG" ? "60,140,230" : z.k === "OB" || z.k === "STAR" ? (z.up ? "0,150,70" : "210,40,50") : "150,80,200";
      ctx.fillStyle = "rgba(" + c + ",.13)"; ctx.fillRect(x, a, right - x, b - a);
      ctx.strokeStyle = "rgb(" + c + ")"; ctx.strokeRect(x + 0.5, a + 0.5, right - x, b - a);
      ctx.fillStyle = "rgb(" + c + ")"; ctx.font = "600 11px Inter, system-ui, sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillText(z.k === "OB" ? (z.up ? "Bull OB" : "Bear OB") : z.k === "FVG" ? "FVG " + (z.up ? "▲" : "▼") : (z.lbl || "Zone"), x + 4, a + 3);
    });
    used = [];
    var ns = on.levels ? visible()[0] : null;
    if (ns) ns = Object.assign({ ct: ns.t + TZ }, ns);
    var sp = chart.timeScale().options().barSpacing;
    tvPlan(bars, ns, function (t) { return ts.timeToCoordinate(t); }, function (p) { return series.priceToCoordinate(p); }, sp, right, /M1$/.test(data.tf || ""));
    if (on.strong) visible().slice(0, 5).forEach(function (s, i) {
      var t = s.t + TZ, x = ts.timeToCoordinate(t), c = bars.filter(function (b) { return b.time === t; })[0], old = t < bars[0].time;
      if (old || !c || x == null || x < 0 || x > right) return;   /* a box is drawn only when its candle is on screen */
      var y = series.priceToCoordinate(old ? +s.entry : (s.side === "BUY" ? c.low : c.high)); if (y == null) return;
      strongBox(s, x, y, right, h - ts.height(), old);
    });
    if (on.marks) (data.marks || []).forEach(function (m) {
      var x = ts.timeToCoordinate(m.t + TZ), y = series.priceToCoordinate(m.p); if (x == null || y == null) return;
      if (m.k === "Sweep") badge(x, y, "Sweep " + (m.up ? "▲" : "▼"), m.up ? "#16b88f" : "#e53950", !m.up);
      else badge(x, y, m.k + (m.up ? " ▲" : " ▼"), m.k === "BOS" ? "#0f8f86" : "#e08a00", m.up);
    });
    (on.swings ? data.sw || [] : []).slice().sort(function (p, q) { return q.t - p.t; }).forEach(function (m) {
      var x = ts.timeToCoordinate(m.t + TZ), y = series.priceToCoordinate(m.p); if (x == null || y == null) return;
      tag(x, y, m.k, SWC[m.k], !m.up);
    });
    (on.names ? data.pat || [] : []).slice().reverse().forEach(function (m) {
      var x = ts.timeToCoordinate(m.t + TZ), y = series.priceToCoordinate(m.p); if (x == null || y == null) return;
      tag(x, y, m.k, m.up ? "rgba(0,150,120,.85)" : "rgba(200,70,50,.85)", !m.up);
    });
    ctx.restore();
  }

  function load() {
    if (panel.hidden || document.hidden || !window.LightweightCharts) return;
    get().then(function (d) {
      if (!d || !d.candles || !d.candles.length) throw new Error("empty or no candles");
      data = normalize(d);
      if (!chart) build();
      show();
      setTimeout(function () {
        if (chart && host.clientWidth > 0) {
          try { chart.resize(host.clientWidth, host.clientHeight); } catch (e) {}
        }
      }, 50);
      status(true, "Live · " + (data.symbol || "XAUUSD") + " " + (data.tf || "") + " · " + data.candles.length + " bars");
    }).catch(function (err) {
      console.warn("MT5 chart load failed", err);
      status(false, data ? "Could not refresh. Showing the last data received." : "No data: " + (err && err.message ? err.message : "feed error"));
      if (data && !chart) { try { build(); show(); } catch (e) { console.error(e); } }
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
