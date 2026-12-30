/* GoldSMC live signals page. Reads one JSON feed, draws candles, signals, zones and marks. */
(function () {
  "use strict";
  var FEED = window.GSMC_FEED_URL || "";
  var REFRESH = 30000;
  var DEMO = location.search.indexOf("demo") > -1;
  var $ = function (id) { return document.getElementById(id); };
  var data = null, all = [], filter = "all";
  var show = { zones: true, marks: true, ema: true, levels: true, strong: true, forecast: true, swings: true, names: true, poc: true, sr: true };
  /* Info panel starts hidden when the page has a button to switch it on */
  var panelBtn = document.querySelector('button[data-l="panel"]');
  show.panel = !panelBtn; if (panelBtn) panelBtn.setAttribute("aria-pressed", "false");
  var minScore = 6;
  var follow = true;

  /* ---------- helpers ---------- */
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function num(v, d) { var x = Number(v); return isFinite(x) ? x.toFixed(d == null ? 2 : d) : "–"; }
  function css(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }
  function isDark() {
    var t = document.documentElement.getAttribute("data-theme");
    if (t) return t === "dark";
    return !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
  }
  function ago(t) {
    var s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 90) return "just now"; if (s < 3600) return Math.round(s / 60) + " min ago";
    if (s < 86400) return Math.round(s / 3600) + " h ago"; return Math.round(s / 86400) + " d ago";
  }
  var STATUS = { open: ["Open", ""], tp1: ["TP1 hit", "win"], tp2: ["TP2 hit", "win"], tp3: ["TP3 hit", "win"], sl: ["Stopped", "loss"] };
  function badge(st) { var d = STATUS[st] || [st, ""]; return el("span", "badge " + d[1], d[0]); }

  /* ---------- demo data (made up, clearly labelled) ---------- */
  function demoData() {
    var seed = 7; function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    var n = 400, now = Math.floor(Date.now() / 60000) * 60, t0 = now - (n - 1) * 60, p = 2650, c = [], i;
    for (i = 0; i < n; i++) {
      var o = p, drift = Math.sin(i / 38) * 0.12, cl = o + drift + (rnd() - 0.5) * 3;
      var h = Math.max(o, cl) + rnd() * 0.9, l = Math.min(o, cl) - rnd() * 0.9;
      c.push([t0 + i * 60, +o.toFixed(2), +h.toFixed(2), +l.toFixed(2), +cl.toFixed(2)]); p = cl;
    }
    function sig(i, side, st, score) {
      var e = c[i][4], r = 2.6, s = side === "BUY" ? 1 : -1;
      return { t: c[i][0], side: side, entry: +e.toFixed(2), sl: +(e - s * r).toFixed(2), tp1: +(e + s * r).toFixed(2), tp2: +(e + s * r * 1.8).toFixed(2), tp3: +(e + s * r * 2.8).toFixed(2), score: score, status: st, tag: "DEMO" };
    }
    var hi = function (a, b) { var m = -1, k = a, j; for (j = a; j <= b; j++) if (c[j][2] > m) { m = c[j][2]; k = j; } return k; };
    var lo = function (a, b) { var m = 1e9, k = a, j; for (j = a; j <= b; j++) if (c[j][3] < m) { m = c[j][3]; k = j; } return k; };
    var a1 = hi(120, 150), a2 = lo(200, 240), a3 = hi(280, 320), a4 = lo(330, 360);
    return {
      symbol: "XAUUSD", tf: "M1", offset: 0, bias: 38, biasTxt: "BUY lean", rsi: 58.4, updated: now, candles: c,
      signals: [sig(a2 + 8, "BUY", "tp2", 9), sig(a3 + 6, "SELL", "sl", 8), sig(a4 + 9, "BUY", "open", 9)].concat(older(c, sig)),
      zones: [
        { k: "OB", up: false, t: c[a3 - 3][0], hi: c[a3][2], lo: c[a3][3] + 1.2 },
        { k: "OB", up: true, t: c[a2 - 2][0], hi: c[a2][2], lo: c[a2][3] },
        { k: "FVG", up: true, t: c[a4 + 4][0], hi: c[a4 + 6][3] + 0.1, lo: c[a4 + 4][2] },
        { k: "RANGE", up: true, t: c[160][0], hi: c[hi(160, 195)][2], lo: c[lo(160, 195)][3], lbl: "SPR" }
      ],
      marks: [
        { k: "Sweep", up: false, t: c[a1][0], p: c[a1][2] }, { k: "Sweep", up: true, t: c[a2][0], p: c[a2][3] },
        { k: "Sweep", up: false, t: c[a3][0], p: c[a3][2] }, { k: "Sweep", up: true, t: c[a4][0], p: c[a4][3] },
        { k: "BOS", up: true, t: c[a2 + 14][0], p: c[a2 + 14][2] }, { k: "CHoCH", up: false, t: c[a3 + 12][0], p: c[a3 + 12][3] }
      ],
      sr: [c[a3][2] + 1, c[a2][3] - 1]
    };
  }

  function older(c, sig) {
    var out = [], days = [9, 12, 20, 26, 38, 45, 52, 58, 66, 75], st = ["tp1", "sl", "tp3", "tp2", "sl", "tp1", "tp2", "sl", "tp3", "tp1"], i, s;
    for (i = 0; i < days.length; i++) { s = sig(300, i % 2 ? "SELL" : "BUY", st[i], 8); s.t = c[300][0] - days[i] * 86400 - i * 3600; out.push(s); }
    return out;
  }
  /* ---------- chart ---------- */
  var chart, candles, emaF, emaS, canvas, ctx, hasChart = false, priceLines = [], lastSig = "", srLines = [];
  var C = {};
  function palette() {
    var d = isDark();
    C = {
      bg: css("--surface") || (d ? "#121D2A" : "#FFFFFF"), fg: css("--fg") || "#0F1B2A", muted: css("--muted") || "#52606F",
      grid: d ? "#1c2a3a" : "#E8ECF0", up: "#26a69a", dn: "#ef5350", dark: d,
      obUp: d ? "rgba(45,212,160,.16)" : "rgba(0,150,70,.13)", obUpB: d ? "#2DD4A0" : "#00964A",
      obDn: d ? "rgba(255,107,127,.16)" : "rgba(210,40,50,.12)", obDnB: d ? "#FF6B7F" : "#D22832",
      fvg: d ? "rgba(120,180,255,.14)" : "rgba(60,140,230,.12)", fvgB: d ? "#78B4FF" : "#3C8CE6",
      rg: d ? "rgba(190,140,255,.14)" : "rgba(150,80,200,.11)", rgB: d ? "#BE8CFF" : "#9650C8",
      win: d ? "rgba(45,212,160,.18)" : "rgba(14,159,110,.15)", loss: d ? "rgba(255,107,127,.18)" : "rgba(217,58,79,.13)"
    };
  }
  function buildChart() {
    if (hasChart || !window.LightweightCharts) return;
    palette();
    var host = $("chart");
    chart = LightweightCharts.createChart(host, {
      autoSize: true,
      layout: { background: { type: "solid", color: C.bg }, textColor: C.muted, fontFamily: "Inter, system-ui, sans-serif" },
      grid: { vertLines: { visible: false }, horzLines: { color: C.grid } },
      rightPriceScale: { borderColor: C.grid, scaleMargins: { top: 0.05, bottom: 0.09 } },
      timeScale: { borderColor: C.grid, timeVisible: true, secondsVisible: false, rightOffset: 32, barSpacing: 7 },
      crosshair: { mode: 0 }
    });
    candles = chart.addCandlestickSeries({ upColor: C.up, downColor: C.dn, borderVisible: false, wickUpColor: C.up, wickDownColor: C.dn, priceLineVisible: true, autoscaleInfoProvider: function (base) {   /* keep the newest signal's SL and TP3 inside the box */
      var r = base(), s = data && show.levels ? chartList()[0] : null;
      if (r && r.priceRange && s && +s.sl > 0 && +s.tp3 > 0) {
        r.priceRange.minValue = Math.min(r.priceRange.minValue, +s.sl, +s.tp3);
        r.priceRange.maxValue = Math.max(r.priceRange.maxValue, +s.sl, +s.tp3);
      }
      return r;
    } });
    emaF = chart.addLineSeries({ color: "#2962FF", lineWidth: 1, priceLineVisible: false, lastValueVisible: true, title: "EMA 50", crosshairMarkerVisible: false });
    emaS = chart.addLineSeries({ color: "#FF9800", lineWidth: 1, priceLineVisible: false, lastValueVisible: true, title: "EMA 200", crosshairMarkerVisible: false });
    canvas = document.createElement("canvas");
    canvas.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:5";
    host.appendChild(canvas); ctx = canvas.getContext("2d");
    hasChart = true;
    (function loop() { frame(); requestAnimationFrame(loop); })();
    if (window.matchMedia) {
      var mq = window.matchMedia("(prefers-color-scheme: dark)");
      (mq.addEventListener ? mq.addEventListener.bind(mq, "change") : mq.addListener.bind(mq))(function () { restyle(); });
    }
  }
  function restyle() {
    if (!hasChart) return; palette();
    chart.applyOptions({ layout: { background: { type: "solid", color: C.bg }, textColor: C.muted }, grid: { horzLines: { color: C.grid } }, rightPriceScale: { borderColor: C.grid }, timeScale: { borderColor: C.grid } });
    lastSig = "";
  }
  function emaCalc(cs, len) {
    var k = 2 / (len + 1), out = [], e = null, i;
    for (i = 0; i < cs.length; i++) { e = e == null ? cs[i].close : cs[i].close * k + e * (1 - k); if (i >= len - 1) out.push({ time: cs[i].time, value: e }); }
    return out;
  }
  var cs = [], off = 0;
  function T(t) { return t - off; }
  /* free space kept right of the last candle for the tags, in pixels, so it stays the same at any zoom */
  function paneWidth() { return $("chart").clientWidth - chart.priceScale("right").width(); }
  function room() { return Math.min(200, paneWidth() * .3); }
  function fitAll() {                     /* every candle inside the box, with room for the tags */
    if (!chart || !cs.length) return;
    var pw = paneWidth(); if (pw < 100) { setTimeout(fitAll, 200); return; }
    chart.priceScale("right").applyOptions({ autoScale: true });
    var r = room(), n = cs.length;
    chart.timeScale().setVisibleLogicalRange({ from: -1, to: n - 1 + (n + 1) * r / (pw - r) });
  }
  function toLatest() {
    var v = chart.timeScale().getVisibleLogicalRange(), pw = paneWidth();
    if (v && pw > 100) chart.timeScale().scrollToPosition(room() * (v.to - v.from) / pw, false);
  }
  var first = true;
  function setData(d) {
    data = d; off = Number(d.offset) || 0;
    cs = []; var seen = {}, i;
    for (i = 0; i < d.candles.length; i++) {
      var r = d.candles[i], tt = T(r[0]); if (seen[tt]) continue; seen[tt] = 1;
      cs.push({ time: tt, open: r[1], high: r[2], low: r[3], close: r[4] });
    }
    cs.sort(function (a, b) { return a.time - b.time; });
    if (!hasChart) return;
    candles.setData(cs);
    emaF.setData(show.ema ? emaCalc(cs, 50) : []); emaS.setData(show.ema ? emaCalc(cs, 200) : []);
    // signal arrows
    var mk = [];
    chartList().forEach(function (s) {
      var tt = T(s.t); if (!cs.length || tt < cs[0].time) return;
      mk.push({ time: tt, position: s.side === "BUY" ? "belowBar" : "aboveBar", color: s.side === "BUY" ? "#0E9F6E" : "#D93A4F", shape: s.side === "BUY" ? "arrowUp" : "arrowDown", text: s.side + " " + (s.score == null ? "" : s.score) });
    });
    mk.sort(function (a, b) { return a.time - b.time; });
    candles.setMarkers(mk);
    // price lines: latest open signal levels and support / resistance
    priceLines.forEach(function (l) { candles.removePriceLine(l); }); priceLines = [];
    srLines.forEach(function (l) { candles.removePriceLine(l); }); srLines = [];
    if (show.levels) {
      var px = cs.length ? cs[cs.length - 1].close : 0;
      (show.sr ? d.sr || [] : []).forEach(function (p) { var res = +p > px; srLines.push(candles.createPriceLine({ price: +p, color: res ? "#FF3B5C" : "#00AA5A", lineWidth: 1, lineStyle: 1, axisLabelVisible: true, title: res ? "RES" : "SUP" })); });
    }
    if (show.swings) swingLines(d.sw, function (o) { srLines.push(candles.createPriceLine(o)); });
    if (window.gsmcOi && cs.length) window.gsmcOi(candles, cs[cs.length - 1].close);
    /* POC and value area sent by MT5 (0 or missing = not drawn) */
    if (show.poc) [["POC", d.poc, C.dark ? "#E7EDF4" : "#111827", 0, 2], ["VAH", d.vah, "#B8860B", 2, 1], ["VAL", d.val, "#B8860B", 2, 1]].forEach(function (p) {
      if (+p[1] > 0) priceLines.push(candles.createPriceLine({ price: +p[1], color: p[2], lineWidth: p[4], lineStyle: p[3], axisLabelVisible: true, title: p[0] }));
    });
    lastSig = "";
    if (first && cs.length) { first = false; fitAll(); }
    else if (follow && chart) toLatest();
  }

  /* ---------- overlay drawing ---------- */
  function xOf(t) { var x = chart.timeScale().timeToCoordinate(t); return x; }
  function yOf(p) { return candles.priceToCoordinate(p); }
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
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
  function badgeDraw(x, y, text, bg, above) {
    ctx.font = "600 10px Inter, system-ui, sans-serif";
    var r = place(x, y, ctx.measureText(text).width + 12, 17, above); if (!r) return;
    ctx.fillStyle = bg; rr(r[0], r[1], r[2] - r[0], 17, 4); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.textBaseline = "middle"; ctx.textAlign = "center"; ctx.fillText(text, x, r[1] + 9);
  }
  /* small STRONG BUY / SELL box with a line to its signal candle (x, y) */
  function strongBox(s, x, y, w, h, old) {
    var buy = s.side === "BUY", q = +s.score || 0, hit = { tp1: 1, tp2: 2, tp3: 3 }[s.status] || 0;
    var f = function (v) { return (+v).toFixed(2); };
    var rows = [(old ? "◀ " : "") + (buy ? "▲ BUY" : "▼ SELL") + " Q" + q, "E " + f(s.entry), "SL " + f(s.sl) + (s.status === "sl" ? " ✗" : ""),
      "TP1 " + f(s.tp1) + (hit >= 1 ? " ✓" : ""), "TP2 " + f(s.tp2) + (hit >= 2 ? " ✓" : ""), "TP3 " + f(s.tp3) + (hit >= 3 ? " ✓" : "")];
    ctx.font = "700 8.5px Inter, system-ui, sans-serif";
    var bw = Math.max.apply(null, rows.map(function (t) { return ctx.measureText(t).width; })) + 10, bh = rows.length * 10 + 4;
    var top = function (bx) { return show.panel && bx < 175 ? 105 : 2; };       /* stay clear of the info panel */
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
  function frame() {
    if (!hasChart || !cs.length) return;
    var host = $("chart"), w = host.clientWidth, h = host.clientHeight, dpr = window.devicePixelRatio || 1;
    var last = cs[cs.length - 1], xl = xOf(last.time), xp = cs.length > 1 ? xOf(cs[cs.length - 2].time) : null;
    var sg = [w, h, dpr, xl, xp, yOf(last.close), yOf(last.close + 10), show.zones, show.marks, show.levels, show.strong, show.forecast, show.swings, show.names, filter, minScore].join("|");
    if (sg === lastSig) return; lastSig = sg;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    if (xl == null || xp == null) return;
    var sp = xl - xp, paneR = w - chart.priceScale("right").width(), i;
    // zones
    if (show.zones && data.zones) data.zones.forEach(function (z) {
      var tt = T(z.t), x0 = xOf(tt); if (x0 == null) x0 = tt < cs[0].time ? 0 : null; if (x0 == null) return;
      var ya = yOf(z.hi), yb = yOf(z.lo); if (ya == null || yb == null) return;
      var x1 = paneR, k = z.k, fill, bd, lbl;
      if (k === "OB") { fill = z.up ? C.obUp : C.obDn; bd = z.up ? C.obUpB : C.obDnB; lbl = z.up ? "Bull OB" : "Bear OB"; }
      else if (k === "FVG") { fill = C.fvg; bd = C.fvgB; lbl = "FVG " + (z.up ? "▲" : "▼"); }
      else if (k === "RANGE") { fill = C.rg; bd = C.rgB; lbl = z.lbl || "Range"; x1 = Math.min(paneR, x0 + 40 * sp); }
      else { fill = z.up ? C.obUp : C.obDn; bd = z.up ? C.obUpB : C.obDnB; lbl = k; x1 = Math.min(paneR, x0 + 20 * sp); }
      if (x1 <= x0) return;
      ctx.fillStyle = fill; ctx.fillRect(x0, Math.min(ya, yb), x1 - x0, Math.abs(yb - ya));
      ctx.strokeStyle = bd; ctx.lineWidth = 1; ctx.strokeRect(x0 + .5, Math.min(ya, yb) + .5, x1 - x0, Math.abs(yb - ya));
      ctx.fillStyle = bd; ctx.font = "600 11px Inter, system-ui, sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "top"; ctx.fillText(lbl, x0 + 5, Math.min(ya, yb) + 3);
    });
    // signal boxes
    if (show.levels) chartList().slice(1, 8).forEach(function (s) {
      var x0 = xOf(T(s.t)); if (x0 == null) return; var x1 = Math.min(paneR, x0 + 14 * sp), buy = s.side === "BUY";
      var ye = yOf(s.entry), ys = yOf(s.sl), yt = yOf(s.tp3); if (ye == null || ys == null || yt == null) return;
      ctx.fillStyle = C.win; ctx.fillRect(x0, Math.min(ye, yt), x1 - x0, Math.abs(yt - ye));
      ctx.fillStyle = C.loss; ctx.fillRect(x0, Math.min(ye, ys), x1 - x0, Math.abs(ys - ye));
      ctx.strokeStyle = C.dark ? "#cbd5e1" : "#334155"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0, ye + .5); ctx.lineTo(x1, ye + .5); ctx.stroke();
    });
    // marks: sweeps, BOS, CHoCH
    used = [];
    var ns = show.levels ? chartList()[0] : null;
    if (ns) ns = Object.assign({ ct: T(ns.t) }, ns);
    tvPlan(cs, ns, xOf, yOf, sp, paneR, /M1$/.test(data.tf || ""));
    if (show.strong) chartList().slice(0, 6).forEach(function (s, i) {
      var t = T(s.t), x = xOf(t), c = cs.filter(function (k) { return k.time === t; })[0], old = t < cs[0].time;
      if (old || !c || x == null || x < 0 || x > paneR) return;   /* a box is drawn only when its candle is on screen */
      var y = yOf(old ? +s.entry : (s.side === "BUY" ? c.low : c.high)); if (y == null) return;
      strongBox(s, x, y, paneR, h - chart.timeScale().height(), old);
    });
    if (show.marks && data.marks) data.marks.forEach(function (m) {
      var x = xOf(T(m.t)); if (x == null) return; var y = yOf(m.p); if (y == null) return;
      if (m.k === "Sweep") badgeDraw(x, y, m.up ? "▲ Sweep" : "Sweep ▼", m.up ? "#16b88f" : "#e53950", !m.up ? true : false);
      else badgeDraw(x, y, m.k + (m.up ? " ▲" : " ▼"), m.k === "BOS" ? "#0f8f86" : "#e08a00", m.up);
    });
    // swing points and candle names
    {
      (show.swings ? data.sw || [] : []).slice().sort(function (p, q) { return q.t - p.t; }).forEach(function (m) {
        var x = xOf(T(m.t)), y = yOf(m.p); if (x == null || y == null) return;
        tag(x, y, m.k, SWC[m.k], !m.up);
      });
      (show.names ? data.pat || [] : []).slice().reverse().forEach(function (m) {
        var x = xOf(T(m.t)), y = yOf(m.p); if (x == null || y == null) return;
        tag(x, y, m.k, m.up ? "rgba(0,150,120,.85)" : "rgba(200,70,50,.85)", !m.up);
      });
    }
  }

  /* ---------- table, latest, facts ---------- */
  function visible() {
    return all.filter(function (s) {
      if (filter === "buy") return s.side === "BUY";
      if (filter === "sell") return s.side === "SELL";
      if (filter === "open") return s.status === "open";
      if (filter === "strong") return (+s.score || 0) >= 7;
      return true;
    });
  }
  /* signals for the chart and the boxes: BUY / SELL / Open filter plus the minimum score */
  function chartList() { return visible().filter(function (s) { return (+s.score || 0) >= minScore; }); }
  /* tap a box above the chart: move the chart to that candle so the box and arrow show there */
  function jumpTo(s) {
    var t = T(s.t), i = -1;
    cs.forEach(function (c, k) { if (c.time === t) i = k; });
    if (i < 0 || !chart) return;
    follow = false;
    var b = document.getElementById("follow"); if (b) { b.textContent = "Follow"; b.setAttribute("aria-pressed", "false"); }
    chart.timeScale().setVisibleLogicalRange({ from: i - 45, to: i + 55 });
    $("chart").scrollIntoView({ behavior: "smooth", block: "center" });
  }
  /* green BUY / red SELL boxes above the chart, newest first */
  function renderBoxes(list, offsetSec, zone) {
    var host = document.getElementById("boxes"); if (!host) return; host.textContent = ""; host.style.display = show.strong ? "grid" : "none";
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
      var seen = cs.some(function (c) { return c.time === T(s.t); });
      var note = mk(seen ? "▼ show on chart" : "not on chart: too old", "margin-top:2px;opacity:.85");
      card.appendChild(note);
      if (seen) { card.style.cursor = "pointer"; card.addEventListener("click", function () { jumpTo(s); }); }
      host.appendChild(card);
    });
  }
  function renderList() {
    renderBoxes(chartList(), -off);
    var rows = $("rows"), latest = $("latest"), facts = $("facts"), none = $("none"), list = visible();
    rows.textContent = ""; latest.textContent = ""; none.hidden = list.length > 0;
    list.forEach(function (s) {
      var tr = document.createElement("tr");
      tr.appendChild(el("td", null, new Date(s.t * 1000 - off * 1000).toLocaleString([], { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })));
      tr.appendChild(el("td", "tag " + s.side.toLowerCase(), s.side));
      [s.entry, s.sl, s.tp1, s.tp2, s.tp3].forEach(function (v) { tr.appendChild(el("td", "n", num(v))); });
      tr.appendChild(el("td", "n", s.score == null ? "–" : String(s.score)));
      var td = document.createElement("td"); td.appendChild(badge(s.status)); tr.appendChild(td); rows.appendChild(tr);
    });
    if (list.length) {
      var s = list[0], box = el("div", "latest"), top = el("div", "top2");
      top.appendChild(el("span", "side " + s.side.toLowerCase(), s.side + " " + (data && data.symbol ? data.symbol : "XAUUSD")));
      top.appendChild(badge(s.status)); top.appendChild(el("span", null, "Score " + (s.score == null ? "–" : s.score) + " / 10"));
      var a = el("span", null, ago(s.t * 1000 - off * 1000)); a.style.cssText = "color:var(--muted);margin-left:auto"; top.appendChild(a); box.appendChild(top);
      var dl = el("dl", "lv");
      [["Entry", s.entry], ["Stop loss", s.sl], ["TP1", s.tp1], ["TP2", s.tp2], ["TP3", s.tp3]].forEach(function (p) { var d = document.createElement("div"); d.appendChild(el("dt", null, p[0])); d.appendChild(el("dd", null, num(p[1]))); dl.appendChild(d); });
      box.appendChild(dl); latest.appendChild(box);
    }
    var o = 0, hit = 0, st = 0; all.forEach(function (s) { if (s.status === "open") o++; else if (s.status === "sl") st++; else hit++; });
    renderMonthly();
    facts.textContent = "";
    [["Signals", all.length], ["Open", o], ["Target hit", hit], ["Stopped out", st]].forEach(function (p) { var d = document.createElement("div"); d.appendChild(el("dt", null, p[0])); d.appendChild(el("dd", null, String(p[1]))); facts.appendChild(d); });
  }
  /* ---------- monthly report ---------- */
  var lot = 0.01;
  try { var sv = parseFloat(localStorage.getItem("gsmc_lot")); if (sv > 0) lot = sv; } catch (e) {}
  function sigResult(s) {                       // returns {r: result in R, p: price move} or null while open
    var risk = Math.abs(Number(s.entry) - Number(s.sl));
    if (!(risk > 0) || s.status === "open") return null;
    var move;
    if (s.status === "sl") move = -risk;
    else if (s.status === "tp1" || s.status === "tp2" || s.status === "tp3") move = Math.abs(Number(s[s.status]) - Number(s.entry));
    else return null;
    if (!isFinite(move)) return null;
    return { r: move / risk, p: move };
  }
  function renderMonthly() {
    var body = $("mrows"), foot = $("mfoot"); if (!body) return;
    body.textContent = ""; foot.textContent = "";
    var months = {}, tot = { n: 0, w: 0, l: 0, r: 0, p: 0 };
    all.forEach(function (s) {
      var res = sigResult(s); if (!res) return;
      var d = new Date((s.t - off) * 1000), key = d.getUTCFullYear() + "-" + ("0" + (d.getUTCMonth() + 1)).slice(-2);
      var m = months[key] || (months[key] = { key: key, y: d.getUTCFullYear(), mo: d.getUTCMonth(), n: 0, w: 0, l: 0, r: 0, p: 0 });
      m.n++; res.p > 0 ? m.w++ : m.l++; m.r += res.r; m.p += res.p;
      tot.n++; res.p > 0 ? tot.w++ : tot.l++; tot.r += res.r; tot.p += res.p;
    });
    var list = Object.keys(months).sort().reverse().map(function (k) { return months[k]; });
    $("mnone").hidden = list.length > 0; $("mwrap").hidden = list.length === 0;
    var maxR = 1; list.forEach(function (m) { maxR = Math.max(maxR, Math.abs(m.r)); });
    var names = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    function usd(p) { return p * 100 * lot; }
    function sgn(v, d, pre) { return (v > 0 ? "+" : v < 0 ? "−" : "") + (pre || "") + Math.abs(v).toFixed(d); }
    function row(tr, m, label) {
      var td = el("td", "ver", label); tr.appendChild(td);
      tr.appendChild(el("td", "n", String(m.n))); tr.appendChild(el("td", "n up", String(m.w))); tr.appendChild(el("td", "n dn", String(m.l)));
      tr.appendChild(el("td", "n", m.n ? Math.round(m.w / m.n * 100) + "%" : "–"));
      var tr_ = el("td", "n"); var sp = el("span", m.r >= 0 ? "up" : "dn", sgn(m.r, 2) + " R"); tr_.appendChild(sp);
      if (label !== "Total") { var bar = el("span", "bar" + (m.r < 0 ? " neg" : "")); bar.style.width = Math.max(2, Math.abs(m.r) / maxR * 100) + "%"; tr_.appendChild(bar); }
      tr.appendChild(tr_);
      tr.appendChild(el("td", "n " + (m.p >= 0 ? "up" : "dn"), sgn(m.p, 2)));
      tr.appendChild(el("td", "n " + (m.p >= 0 ? "up" : "dn"), sgn(usd(m.p), 2, "$")));
    }
    list.forEach(function (m) { var tr = document.createElement("tr"); row(tr, m, names[m.mo] + " " + m.y); body.appendChild(tr); });
    if (list.length) { var t = document.createElement("tr"); t.className = "tot"; row(t, tot, "Total"); foot.appendChild(t); }
  }
  var lotEl = $("lot");
  if (lotEl) {
    lotEl.value = String(lot);
    lotEl.addEventListener("input", function () {
      var v = parseFloat(lotEl.value); if (!(v > 0)) return; lot = v;
      try { localStorage.setItem("gsmc_lot", String(v)); } catch (e) {}
      renderMonthly();
    });
  }
  function renderPanel() {
    var p = $("panel"); if (!data || !show.panel) { p.hidden = true; return; } p.hidden = false; p.textContent = "";
    var last = cs.length ? cs[cs.length - 1] : null;
    [["Symbol", (data.symbol || "XAUUSD") + " " + (data.tf || "")], ["Price", last ? num(last.close) : "–"], ["Bias", (data.biasTxt || "–") + (data.bias != null ? " (" + data.bias + ")" : "")], ["RSI 14", data.rsi != null ? num(data.rsi, 1) : "–"]].forEach(function (r) {
      var d = el("div"); d.appendChild(el("span", null, r[0])); d.appendChild(el("b", null, r[1])); p.appendChild(d);
    });
  }
  function setStatus(ok, text) { $("dot").className = "dot " + (ok ? "ok" : "bad"); $("stat").textContent = text; }

  /* ---------- load ---------- */
  function normSignals(list) {
    return (Array.isArray(list) ? list : []).map(function (s) {
      return { t: Number(s.t), side: String(s.side).toUpperCase() === "BUY" ? "BUY" : "SELL", entry: s.entry, sl: s.sl, tp1: s.tp1, tp2: s.tp2, tp3: s.tp3, score: s.score, status: String(s.status || "open").toLowerCase() };
    }).filter(function (s) { return isFinite(s.t); }).sort(function (a, b) { return b.t - a.t; });
  }
  function apply(d, label) {
    if (!d || !Array.isArray(d.candles) || !d.candles.length) { setStatus(false, "No chart data yet. Waiting for the MT5 feed."); all = normSignals(d && d.signals); renderList(); renderPanel(); return; }
    all = normSignals(d.signals); buildChart(); setData(d); renderList(); renderPanel();
    if (window.gsmcLive && cs.length) window.gsmcLive(all, cs[cs.length - 1].close);
    var age = Math.round(Date.now() / 1000 - (d.updated || 0));
    setStatus(age < 600 || DEMO, label + (DEMO ? "" : (age < 600 ? " · updated " + new Date((d.updated || 0) * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : " · feed paused or market closed (last update " + ago((d.updated || 0) * 1000) + ")")));
  }
  /* Two sources: the Cloudflare feed, and the file MT5 writes to GitHub (the same one Market Tools uses).
     The newer one supplies the chart, and the signal lists of both are combined. */
  var GH_API = "https://api.github.com/repos/srunsethm-collab/goldsmc/contents/data/mt5-live.json?ref=live-data";
  var GH_RAW = "https://raw.githubusercontent.com/srunsethm-collab/goldsmc/live-data/data/mt5-live.json";
  var GH_EVERY = 90000;            /* GitHub allows 60 anonymous requests an hour per visitor */
  var ghData = null, ghAt = 0;

  function json(r) { if (!r.ok) throw new Error(r.status); return r.json(); }
  function getCloud() {
    if (!FEED) return Promise.resolve(null);
    return fetch(FEED + (FEED.indexOf("?") > -1 ? "&" : "?") + "t=" + Date.now(), { cache: "no-store" }).then(json).catch(function () { return null; });
  }
  function getGit() {
    if (Date.now() - ghAt < GH_EVERY) return Promise.resolve(ghData);
    ghAt = Date.now();
    var raw = function () { return fetch(GH_RAW + "?t=" + Date.now(), { cache: "no-store" }).then(json); };
    return fetch(GH_API, { headers: { Accept: "application/vnd.github.raw+json" } }).then(json).catch(raw)
      .then(function (d) { ghData = d; return d; }, function () { return ghData; });
  }
  /* move every time in a feed to UTC, so the two feeds can be compared */
  function toUtc(d) {
    if (!d) return null;
    var o = Math.round((Number(d.offset) || 0) / 1800) * 1800, out = {};
    Object.keys(d).forEach(function (k) { out[k] = d[k]; });
    function shift(x) { var y = {}; Object.keys(x).forEach(function (k) { y[k] = x[k]; }); y.t = Number(x.t) - o; return y; }
    out.offset = 0;
    out.candles = (d.candles || []).map(function (r) { return [r[0] - o, r[1], r[2], r[3], r[4]]; });
    out.signals = (d.signals || []).map(shift);
    out.marks = (d.marks || []).map(shift);
    out.zones = (d.zones || []).map(function (z) { var y = shift(z); if (y.k === "STAR") y.k = y.lbl || "STAR"; return y; });
    return out;
  }
  function merge(a, b) {
    var list = [a, b].filter(Boolean);
    if (!list.length) return null;
    list.sort(function (x, y) {      /* feed with candles first, then the newer one */
      return ((y.candles.length > 0) - (x.candles.length > 0)) || ((y.updated || 0) - (x.updated || 0));
    });
    var best = list[0], seen = {}, all = [];
    list.forEach(function (d) {
      d.signals.forEach(function (s) {
        var key = String(s.side).toUpperCase() + Math.round(s.t / 60), old = seen[key];
        if (!old) { seen[key] = s; all.push(s); }
        else if (String(old.status || "open").toLowerCase() === "open" && s.status) old.status = s.status;
      });
    });
    best.signals = all;
    list.forEach(function (d) { ["sw", "pat", "poc", "vah", "val", "sr"].forEach(function (k) { if (best[k] == null && d[k] != null) best[k] = d[k]; }); });
    return best;
  }
  function load() {
    if (DEMO) { $("demo").hidden = false; apply(demoData(), "Demo mode"); return; }
    Promise.all([getCloud(), getGit()]).then(function (r) {
      var d = merge(toUtc(r[0]), toUtc(r[1]));
      $("setup").hidden = !!d;
      if (!d) { setStatus(false, "Feed not reachable. Retrying every 30 seconds."); renderList(); return; }
      apply(d, "Live");
    }).catch(function () { setStatus(false, "Feed not reachable. Retrying every 30 seconds."); renderList(); });
  }
  document.querySelectorAll(".filters button[data-f]").forEach(function (b) {
    b.addEventListener("click", function () { filter = b.getAttribute("data-f"); document.querySelectorAll(".filters button[data-f]").forEach(function (x) { x.setAttribute("aria-pressed", x.getAttribute("data-f") === filter ? "true" : "false"); }); if (data) setData(data); renderList(); });
  });
  document.querySelectorAll(".layers button").forEach(function (b) {
    b.addEventListener("click", function () { var k = b.getAttribute("data-l"); show[k] = !show[k]; b.setAttribute("aria-pressed", show[k] ? "true" : "false"); if (data) setData(data); renderList(); renderPanel(); });
  });
  $("fit").addEventListener("click", function () { if (hasChart) fitAll(); });
  var sc = $("score");
  if (sc) sc.addEventListener("change", function () { minScore = +sc.value || 0; if (data) setData(data); renderList(); });
  var fol = document.getElementById("follow");
  if (fol) fol.addEventListener("click", function () {
    follow = !follow;
    fol.setAttribute("aria-pressed", follow ? "true" : "false");
    fol.textContent = follow ? "Following" : "Follow";
    if (follow && hasChart) toLatest();
  });
  load(); if (!DEMO) setInterval(load, REFRESH);
})();
