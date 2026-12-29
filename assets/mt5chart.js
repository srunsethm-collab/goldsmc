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

  function $(i) { return document.getElementById(i); }
  function status(ok, text) { $("mt5-dot").className = "dot " + (ok ? "ok" : "bad"); $("mt5-stat").textContent = text; }
  function css(n, d) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim() || d; }

  function get() {
    var raw = function () {
      return fetch("https://raw.githubusercontent.com/" + REPO + "/" + BRANCH + "/" + FILE + "?t=" + Date.now(), { cache: "no-store" });
    };
    return fetch("https://api.github.com/repos/" + REPO + "/contents/" + FILE + "?ref=" + BRANCH, { headers: { Accept: "application/vnd.github.raw+json" } })
      .then(function (r) { return r.ok ? r : raw(); }, raw)
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }

  function build() {
    chart = LightweightCharts.createChart(host, {
      autoSize: true,
      layout: { background: { type: "solid", color: css("--surface", "#fff") }, textColor: css("--muted", "#52606F") },
      grid: { vertLines: { visible: false }, horzLines: { color: "rgba(128,128,128,.15)" } },
      timeScale: { timeVisible: true, secondsVisible: false, rightOffset: 12, barSpacing: 7 },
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

  function ema(len) {
    var k = 2 / (len + 1), e = null, out = [];
    bars.forEach(function (b, i) { e = e == null ? b.close : b.close * k + e * (1 - k); if (i >= len - 1) out.push({ time: b.time, value: e }); });
    return out;
  }

  function show() {
    var seen = {};
    bars = data.candles.map(function (r) { return { time: r[0] + TZ, open: r[1], high: r[2], low: r[3], close: r[4] }; })
      .filter(function (b) { if (seen[b.time]) return false; seen[b.time] = 1; return true; })
      .sort(function (a, b) { return a.time - b.time; });
    series.setData(bars); ema50.setData(ema(50)); ema200.setData(ema(200));
    var sigs = (data.signals || []).slice().sort(function (a, b) { return a.t - b.t; });
    series.setMarkers(sigs.filter(function (s) { return seen[s.t + TZ]; }).map(function (s) {
      var buy = s.side === "BUY";
      return { time: s.t + TZ, position: buy ? "belowBar" : "aboveBar", color: buy ? "#0E9F6E" : "#D93A4F", shape: buy ? "arrowUp" : "arrowDown", text: s.side + " " + (s.score == null ? "" : s.score) };
    }));
    lines.forEach(function (l) { series.removePriceLine(l); });
    lines = (data.sr || []).slice(0, 12).map(function (p) { return series.createPriceLine({ price: +p, color: "#8A94A0", lineWidth: 1, lineStyle: 1, axisLabelVisible: false, title: "" }); });
    /* POC and value area sent by MT5 (0 or missing = not drawn) */
    [["POC", data.poc, css("--fg", "#111827"), 0, 2], ["VAH", data.vah, "#B8860B", 2, 1], ["VAL", data.val, "#B8860B", 2, 1]].forEach(function (p) {
      if (+p[1] > 0) lines.push(series.createPriceLine({ price: +p[1], color: p[2], lineWidth: p[4], lineStyle: p[3], axisLabelVisible: true, title: p[0] }));
    });
    var cur = sigs[sigs.length - 1], done = { sl: "stopped out", tp1: "TP1 hit", tp2: "TP2 hit", tp3: "TP3 hit", open: "open" };
    if (cur) [["Entry", cur.entry, "#2962FF", 0], ["SL", cur.sl, "#D93A4F", 2], ["TP1", cur.tp1, "#0E9F6E", 2], ["TP2", cur.tp2, "#0E9F6E", 2], ["TP3", cur.tp3, "#0E9F6E", 2]].forEach(function (p) {
      lines.push(series.createPriceLine({ price: +p[1], color: p[2], lineWidth: 1, lineStyle: p[3], axisLabelVisible: true, title: p[0] }));
    });
    var last = bars[bars.length - 1];
    $("mt5-info").textContent = (data.symbol || "XAUUSD") + " " + (data.tf || "") + " · " + last.close.toFixed(2) + (data.rsi != null ? " · RSI 14: " + (+data.rsi).toFixed(1) : "") + (data.biasTxt ? " · Bias: " + data.biasTxt : "") +
      (cur ? " · Last signal: " + cur.side + " " + (+cur.entry).toFixed(2) + " (" + (done[cur.status] || cur.status) + ")" : "");
    var age = Date.now() / 1000 - (data.updated || 0), when = new Date((data.updated || 0) * 1000).toLocaleString([], { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
    status(age < 600, (age < 600 ? "Live · updated " : "MT5 feed paused or market closed · last update ") + when);
    if (first) { first = false; chart.timeScale().scrollToPosition(12, false); }
    sig = "";
  }

  function badge(x, y, text, color, above) {
    ctx.font = "600 10px Inter, system-ui, sans-serif";
    var w = ctx.measureText(text).width + 10, top = above ? y - 22 : y + 6;
    ctx.fillStyle = color; ctx.fillRect(x - w / 2, top, w, 16);
    ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, x, top + 8.5);
  }

  function draw() {
    if (!data || !bars.length) return;
    var w = host.clientWidth, h = host.clientHeight, dpr = window.devicePixelRatio || 1, ts = chart.timeScale(), last = bars[bars.length - 1];
    var now = [w, h, dpr, ts.timeToCoordinate(last.time), series.priceToCoordinate(last.close), series.priceToCoordinate(last.close + 10)].join("|");
    if (now === sig) return; sig = now;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var right = w - chart.priceScale("right").width();
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, right, h - ts.height()); ctx.clip();
    (data.zones || []).forEach(function (z) {
      var t = z.t + TZ, x = ts.timeToCoordinate(t); if (x == null) { if (t < bars[0].time) x = 0; else return; }
      var a = series.priceToCoordinate(z.hi), b = series.priceToCoordinate(z.lo); if (a == null || b == null) return;
      var c = z.k === "FVG" ? "60,140,230" : z.k === "OB" || z.k === "STAR" ? (z.up ? "0,150,70" : "210,40,50") : "150,80,200";
      ctx.fillStyle = "rgba(" + c + ",.13)"; ctx.fillRect(x, a, right - x, b - a);
      ctx.strokeStyle = "rgb(" + c + ")"; ctx.strokeRect(x + 0.5, a + 0.5, right - x, b - a);
      ctx.fillStyle = "rgb(" + c + ")"; ctx.font = "600 11px Inter, system-ui, sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillText(z.k === "OB" ? (z.up ? "Bull OB" : "Bear OB") : z.k === "FVG" ? "FVG " + (z.up ? "▲" : "▼") : (z.lbl || "Zone"), x + 4, a + 3);
    });
    (data.marks || []).forEach(function (m) {
      var x = ts.timeToCoordinate(m.t + TZ), y = series.priceToCoordinate(m.p); if (x == null || y == null) return;
      if (m.k === "Sweep") badge(x, y, "Sweep " + (m.up ? "▲" : "▼"), m.up ? "#16b88f" : "#e53950", !m.up);
      else badge(x, y, m.k + (m.up ? " ▲" : " ▼"), m.k === "BOS" ? "#0f8f86" : "#e08a00", m.up);
    });
    ctx.restore();
  }

  function load() {
    if (panel.hidden || document.hidden || !window.LightweightCharts) return;
    get().then(function (d) {
      if (!d || !d.candles || !d.candles.length) throw new Error("empty");
      data = d; if (!chart) build(); show();
    }).catch(function () { status(false, data ? "Could not refresh. Showing the last data received." : "No data from MT5 yet."); });
  }

  function start() {
    if (panel.hidden || timer || libAsked) return;
    libAsked = true;
    var s = document.createElement("script"); s.src = LIB;
    s.onload = function () { load(); timer = setInterval(load, EVERY); };
    s.onerror = function () { libAsked = false; status(false, "The chart could not load. Check the connection or ad blocker."); };
    document.head.appendChild(s);
  }
  new MutationObserver(function () { start(); }).observe(panel, { attributes: true, attributeFilter: ["hidden"] });
  start();
})();
