/* GoldSMC live signals page. Reads one JSON feed, draws candles, signals, zones and marks. */
(function () {
  "use strict";
  var FEED = window.GSMC_FEED_URL || "";
  var REFRESH = 15000;
  var DEMO = location.search.indexOf("demo") > -1;
  var $ = function (id) { return document.getElementById(id); };
  var data = null, all = [], filter = "all";
  var show = { zones: true, marks: true, ema: true, levels: true, strong: true, panel: false, forecast: true, swings: true, names: true, poc: true, sr: true, pattern: true, dots: true };
  var tfFilter = "all";
  var sideFilter = "all";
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
    if (hasChart) return;
    if (!window.LightweightCharts) { setTimeout(buildChart, 200); return; }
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
    candles = chart.addCandlestickSeries({ upColor: C.up, downColor: C.dn, borderVisible: false, wickUpColor: C.up, wickDownColor: C.dn, priceLineVisible: true });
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
    all.forEach(function (s) {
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
      swingLines(show.swings ? d.sw : [], function (o) { srLines.push(candles.createPriceLine(o)); });
    }
    /* POC and value area sent by MT5 (0 or missing = not drawn) */
    if (show.poc) [["POC", d.poc, C.dark ? "#E7EDF4" : "#111827", 0, 2], ["VAH", d.vah, "#B8860B", 2, 1], ["VAL", d.val, "#B8860B", 2, 1]].forEach(function (p) {
      if (+p[1] > 0) priceLines.push(candles.createPriceLine({ price: +p[1], color: p[2], lineWidth: p[4], lineStyle: p[3], axisLabelVisible: true, title: p[0] }));
    });
    bars = cs; series = candles; findPatterns();
    if (window.gsmcLive && cs.length) window.gsmcLive(all, cs[cs.length - 1].close);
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
  /* FreshBreakDots — circle with BUY/SELL text, matching the Pine script */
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
  function frame() {
    if (!hasChart || !cs.length) return;
    var host = $("chart"), w = host.clientWidth, h = host.clientHeight, dpr = window.devicePixelRatio || 1;
    var last = cs[cs.length - 1], xl = xOf(last.time), xp = cs.length > 1 ? xOf(cs[cs.length - 2].time) : null;
    var sg = [w, h, dpr, xl, xp, yOf(last.close), yOf(last.close + 10), JSON.stringify(show)].join("|");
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
    if (show.levels) all.slice(1, 8).forEach(function (s) {
      var x0 = xOf(T(s.t)); if (x0 == null) return; var x1 = Math.min(paneR, x0 + 14 * sp), buy = s.side === "BUY";
      var ye = yOf(s.entry), ys = yOf(s.sl), yt = yOf(s.tp3); if (ye == null || ys == null || yt == null) return;
      ctx.fillStyle = C.win; ctx.fillRect(x0, Math.min(ye, yt), x1 - x0, Math.abs(yt - ye));
      ctx.fillStyle = C.loss; ctx.fillRect(x0, Math.min(ye, ys), x1 - x0, Math.abs(ys - ye));
      ctx.strokeStyle = C.dark ? "#cbd5e1" : "#334155"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0, ye + .5); ctx.lineTo(x1, ye + .5); ctx.stroke();
    });
    // marks: sweeps, BOS, CHoCH
    used = [];
    var ns = show.levels ? all.slice().sort(function (p, q) { return q.t - p.t; })[0] : null;
    if (ns) ns = Object.assign({ ct: T(ns.t) }, ns);
    tvPlan(cs, ns, xOf, yOf, sp, paneR, /M1$/.test(data.tf || ""));
    if (show.strong) all.slice().sort(function (p, q) { return q.t - p.t; }).filter(function (s) { return (+s.score || 0) >= 6 && (sideFilter === "all" || (sideFilter === "open" ? s.status === "open" : String(s.side).toLowerCase() === sideFilter)); }).slice(0, 6).forEach(function (s) {
      var t = T(s.t), x = xOf(t), c = cs.filter(function (k) { return k.time === t; })[0];
      if (x == null || !c) return;
      var y = yOf(s.side === "BUY" ? c.low : c.high); if (y == null) return;
      strongBox(s, x, y, paneR, h - chart.timeScale().height());
    });
    /* FreshBreakDots for recent strong signals (Pine style) */
    if (show.strong) all.slice().sort(function (p, q) { return q.t - p.t; }).filter(function (s) { return (+s.score || 0) >= 7 && (sideFilter === "all" || (sideFilter === "open" ? s.status === "open" : String(s.side).toLowerCase() === sideFilter)); }).slice(0, 3).forEach(function (s) {
      var t = T(s.t), x = xOf(t), c = cs.filter(function (k) { return k.time === t; })[0];
      if (x == null || !c) return;
      var buy = s.side === "BUY", y = yOf(buy ? c.low : c.high); if (y == null) return;
      freshDot(x, buy ? y + 22 : y - 22, buy ? "BUY" : "SELL", buy ? "#00E676" : "#FF1744");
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
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, paneR, h - chart.timeScale().height()); ctx.clip();
    drawPatterns(chart.timeScale(), paneR);
    ctx.restore();
  }

  var bars = [], series;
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

  /* ---------- fit: every candle inside the box, with room for the tags ---------- */
  var first = true;
  function paneWidth() { return $("chart").clientWidth - chart.priceScale("right").width(); }
  function room() { return Math.min(200, paneWidth() * .3); }
  function fitAll() {
    if (!hasChart || !cs.length) return;
    var pw = paneWidth(); if (pw < 100) { setTimeout(fitAll, 200); return; }
    chart.priceScale("right").applyOptions({ autoScale: true });
    var r = room(), n = cs.length;
    chart.timeScale().setVisibleLogicalRange({ from: -1, to: n - 1 + (n + 1) * r / (pw - r) });
  }
  function toLatest() {
    var v = chart.timeScale().getVisibleLogicalRange(), pw = paneWidth();
    if (v && pw > 100) chart.timeScale().scrollToPosition(room() * (v.to - v.from) / pw, false);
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
  function renderList() {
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
  var ss = document.getElementById("sig-side");
  if (ss) ss.addEventListener("change", function () { filter = ss.value || "all"; renderList(); });
  var tf = document.getElementById("sig-tf");
  if (tf) tf.addEventListener("change", function () { tfFilter = tf.value || "all"; if (data) setData(data); });
  var csid = document.getElementById("sig-chart-side");
  if (csid) csid.addEventListener("change", function () { sideFilter = csid.value || "all"; if (data) setData(data); });
  document.querySelectorAll(".layers button").forEach(function (b) {
    b.addEventListener("click", function () { var k = b.getAttribute("data-l"); show[k] = !show[k]; b.setAttribute("aria-pressed", show[k] ? "true" : "false"); if (data) setData(data); renderPanel(); });
  });
  $("fit").addEventListener("click", function () { fitAll(); });
  var fol = document.getElementById("follow");
  if (fol) fol.addEventListener("click", function () {
    follow = !follow;
    fol.setAttribute("aria-pressed", follow ? "true" : "false");
    fol.textContent = follow ? "Following" : "Follow";
    if (follow && hasChart) toLatest();
  });
  load(); if (!DEMO) setInterval(load, REFRESH);
})();
