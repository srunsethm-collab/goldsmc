/* Latest strong signal: status, age, Entry / SL / TP diagram and an optional sound alert.
   Used by the Live signals page and Market Tools. */
(function () {
  "use strict";
  var FRESH = 3 * 60;                       /* seconds after the signal candle closes */
  var box, state = null, lastKey = null, alerts = false, audio = null;

  function mk(tag, text, css) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (css) e.style.cssText = css; return e; }
  function f(v) { return (+v).toFixed(2); }

  function beep(buy) {
    if (!audio) return;
    [0, .25, .5].forEach(function (d) {
      var o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + d;
      o.frequency.value = buy ? 880 : 440; g.gain.setValueAtTime(.2, t); g.gain.exponentialRampToValueAtTime(.001, t + .2);
      o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + .2);
    });
  }

  /* what a trader needs to know before acting */
  function judge(s, price, age) {
    var buy = s.side === "BUY", moved = (price - s.entry) * (buy ? 1 : -1), risk = Math.abs(s.entry - s.sl);
    if (s.status === "sl") return ["CLOSED: stop loss hit. Do not enter.", false];
    if (s.status !== "open") return ["CLOSED TO NEW ENTRIES: " + s.status.toUpperCase() + " already hit.", false];
    if (age > FRESH) return ["OLD SIGNAL. Wait for the next one.", false];
    if (moved > risk * .5) return ["TOO LATE: price already moved " + f(moved) + ". Do not chase.", false];
    if (-moved >= risk) return ["INVALID: price is past the stop loss.", false];
    return ["NEW " + s.side + " signal. Price is still near Entry.", true];
  }

  function ladder(s, price) {
    var H = 200, all = [+s.sl, +s.entry, +s.tp1, +s.tp2, +s.tp3, price], hi = Math.max.apply(null, all), lo = Math.min.apply(null, all);
    var y = function (p) { return 10 + (hi - p) / (hi - lo || 1) * (H - 20); };
    var wrap = mk("div", null, "position:relative;height:" + H + "px;flex:1 1 260px;min-width:230px");
    var zone = function (a, b, color) { wrap.appendChild(mk("div", null, "position:absolute;left:0;right:92px;top:" + Math.min(y(a), y(b)) + "px;height:" + Math.abs(y(a) - y(b)) + "px;background:" + color)); };
    zone(s.entry, s.sl, "rgba(255,59,92,.25)"); zone(s.entry, s.tp1, "rgba(0,200,110,.32)"); zone(s.tp1, s.tp2, "rgba(0,200,110,.22)"); zone(s.tp2, s.tp3, "rgba(0,200,110,.14)");
    var prev = -99;
    [["TP1", s.tp1, "#00894f"], ["TP2", s.tp2, "#00894f"], ["TP3", s.tp3, "#00894f"], ["ENTRY", s.entry, "#1976d2"], ["SL", s.sl, "#d32f45"]]
      .sort(function (a, b) { return b[1] - a[1]; }).forEach(function (l) {
        var yy = y(+l[1]), ty = Math.max(yy, prev + 17); prev = ty;
        wrap.appendChild(mk("div", null, "position:absolute;left:0;right:92px;top:" + yy + "px;border-top:2px solid " + l[2]));
        wrap.appendChild(mk("div", l[0] + " " + f(l[1]), "position:absolute;right:0;width:90px;top:" + (ty - 8) + "px;height:16px;line-height:16px;border-radius:4px;text-align:center;color:#fff;font:600 10px var(--mono,monospace);background:" + l[2]));
      });
    wrap.appendChild(mk("div", "● now " + f(price), "position:absolute;left:4px;top:" + (y(price) - 8) + "px;padding:0 6px;border-radius:4px;font:600 10px var(--mono,monospace);line-height:16px;background:var(--fg,#111);color:var(--surface,#fff)"));
    return wrap;
  }

  function render() {
    if (!box || !state) return;
    box.textContent = "";
    var s = state.s, price = state.price;
    var bell = mk("button", alerts ? "🔔 Alerts on" : "🔕 Alerts off", "font:inherit;font-size:.72rem;padding:3px 10px;border-radius:999px;border:1px solid var(--line);background:var(--surface);color:var(--fg);cursor:pointer");
    bell.type = "button";
    bell.addEventListener("click", function () {
      alerts = !alerts;
      if (alerts) {
        var A = window.AudioContext || window.webkitAudioContext;
        if (A) { audio = audio || new A(); audio.resume(); beep(true); }
        if (window.Notification && Notification.permission === "default") Notification.requestPermission();
      }
      render();
    });
    if (!s) { box.style.borderColor = "var(--line)"; box.appendChild(mk("div", "No strong signal yet.")); box.appendChild(bell); return; }
    var buy = s.side === "BUY", age = Math.max(0, Date.now() / 1000 - (s.t + 60)), color = buy ? "#0A7F4A" : "#C42B40";
    var j = judge(s, price, age);
    var ago = age < 90 ? Math.round(age) + " s ago" : age < 5400 ? Math.round(age / 60) + " min ago" : Math.round(age / 3600) + " h ago";
    box.style.borderColor = color;
    var info = mk("div", null, "flex:1 1 220px;display:grid;gap:8px;align-content:start;justify-items:start");
    info.appendChild(mk("div", "LATEST STRONG SIGNAL · " + ago, "font-size:.72rem;color:var(--muted);font-weight:600"));
    info.appendChild(mk("div", (buy ? "▲ BUY " : "▼ SELL ") + f(s.entry) + "  Q" + (+s.score || 0), "font-size:1.35rem;font-weight:700;color:#fff;background:" + color + ";padding:6px 14px;border-radius:8px"));
    info.appendChild(mk("div", j[0], "font-size:.82rem;font-weight:600;padding:6px 10px;border-radius:6px;" + (j[1] ? "background:" + color + ";color:#fff" : "background:var(--gold-soft);color:var(--fg)")));
    var copy = mk("button", "Copy Entry / SL / TP", bell.style.cssText);
    copy.type = "button";
    copy.addEventListener("click", function () {
      if (navigator.clipboard) navigator.clipboard.writeText(s.side + " XAUUSD\nEntry " + f(s.entry) + "\nSL " + f(s.sl) + "\nTP1 " + f(s.tp1) + "\nTP2 " + f(s.tp2) + "\nTP3 " + f(s.tp3)).then(function () { copy.textContent = "Copied"; });
    });
    var row = mk("div", null, "display:flex;gap:6px;flex-wrap:wrap"); row.appendChild(bell); row.appendChild(copy); info.appendChild(row);
    box.appendChild(info); box.appendChild(ladder(s, price));
  }

  /* small live card inside the chart, in the empty space right of the last candle */
  var card, showCard = false;           /* hidden until the visitor switches it on */
  try { showCard = localStorage.getItem("gsmc-signal-card") === "on"; } catch (e) {}
  /* "Signal card" button next to the other chart buttons: shows or hides only this card */
  function cardButton() {
    var row = document.querySelector(".ctl .layers"); if (!row || document.getElementById("card-btn")) return;
    if (window.GSMC_KM) window.GSMC_KM["Signal card"] = "កាតសញ្ញា";
    var b = mk("button", "Signal card"); b.type = "button"; b.id = "card-btn";
    b.setAttribute("aria-pressed", showCard ? "true" : "false");
    b.addEventListener("click", function () {
      showCard = !showCard; b.setAttribute("aria-pressed", showCard ? "true" : "false");
      try { localStorage.setItem("gsmc-signal-card", showCard ? "on" : "off"); } catch (e) {}
      chartCard();
    });
    row.insertBefore(b, row.children[1] || null);
  }
  /* Second button row: Buy / Sell boxes, Signal card and Info panel sit after "Min score"; "Following" is hidden.
     The buttons are moved, not copied, so they keep working. Runs after the page scripts have set up their clicks. */
  function arrange() {
    cardButton();
    [["score", "follow", "fit", ".ctl .layers"], ["mt5-score", "mt5-follow", "mt5-fit", "#p-ta .layers"]].forEach(function (ids) {
      var score = document.getElementById(ids[0]); if (!score || score.getAttribute("data-arranged")) return;
      var from = document.querySelector(ids[3]) || document.querySelector(".ctl .layers"); if (!from) return;
      var list = [from.querySelector('button[data-l="strong"]'), from.querySelector("#card-btn"), from.querySelector('button[data-l="panel"]')].filter(Boolean);
      if (!list.length) return;
      if (!document.getElementById("gs-moved-css")) {
        var st = document.createElement("style"); st.id = "gs-moved-css";
        st.textContent = "button.gs-moved.gs-moved{font:inherit;font-size:.86rem;padding:6px 13px;border:1px solid var(--line);border-radius:999px;background:var(--surface);color:var(--muted);cursor:pointer;white-space:nowrap;flex:1 1 auto}button.gs-moved.gs-moved[aria-pressed=true]{border-color:var(--gold);color:var(--fg)}";
        document.head.appendChild(st);
      }
      var anchor = score.closest("label") || score, ref = anchor.nextSibling;
      list.forEach(function (b) { b.classList.add("gs-moved"); anchor.parentNode.insertBefore(b, ref); });
      score.setAttribute("data-arranged", "1");
      var fol = document.getElementById(ids[1]), fit = document.getElementById(ids[2]);
      if (fol) fol.style.display = "none";
      /* without the Following button, Fit chart also starts following new candles again */
      if (fol && fit) fit.addEventListener("click", function () { if (fol.getAttribute("aria-pressed") === "false") fol.click(); });
    });
  }
  if (document.readyState === "complete") setTimeout(arrange, 0); else window.addEventListener("load", arrange);

  function chartCard() {
    var host = document.getElementById("mt5-chart") || document.getElementById("chart"); if (!host || !state) return;
    if (document.readyState === "complete") arrange();
    if (!showCard) { if (card && card.parentNode) card.parentNode.removeChild(card); return; }
    if (!card) card = mk("div");
    if (card.parentNode !== host) host.appendChild(card);
    var s = state.s, narrow = host.clientWidth < 700;
    card.textContent = "";
    card.style.cssText = "position:absolute;z-index:7;top:8px;right:" + (narrow ? 70 : 150) + "px;width:" + (narrow ? 128 : 160) + "px;border-radius:10px;overflow:hidden;background:var(--surface);box-shadow:0 2px 10px rgba(0,0,0,.18);font:600 11px var(--mono,monospace);line-height:1.6;text-align:center;border:2px solid var(--line)";
    if (!s) { card.appendChild(mk("div", "Waiting for a strong signal", "padding:8px")); return; }
    var buy = s.side === "BUY", color = buy ? "#0A7F4A" : "#C42B40", age = Math.max(0, Date.now() / 1000 - (s.t + 60)), j = judge(s, state.price, age);
    var ago = age < 5400 ? Math.round(age / 60) + " min ago" : Math.round(age / 3600) + " h ago";
    card.style.borderColor = color;
    card.appendChild(mk("div", (buy ? "▲ BUY " : "▼ SELL ") + "Q" + (+s.score || 0), "background:" + color + ";color:#fff;font-size:14px;font-weight:700;padding:3px"));
    card.appendChild(mk("div", j[1] ? "NEW · " + ago : (s.status === "open" ? "OLD · " : "CLOSED · ") + ago, "padding:2px;background:" + (j[1] ? "#FFD54F;color:#111" : "var(--gold-soft);color:var(--fg)")));
    [["Entry", s.entry, "#1976d2"], ["SL", s.sl, "#d32f45"], ["TP1", s.tp1, "#00894f"], ["TP2", s.tp2, "#00894f"], ["TP3", s.tp3, "#00894f"]].forEach(function (r) {
      var d = mk("div", null, "display:flex;justify-content:space-between;padding:0 8px;color:" + r[2]);
      d.appendChild(mk("span", r[0])); d.appendChild(mk("span", f(r[1]))); card.appendChild(d);
    });
  }

  /* signals: any order, times in UTC seconds; price: last close */
  window.gsmcLive = function (signals, price) {
    if (!box) {
      var at = document.getElementById("boxes"); if (!at) return;
      box = mk("div", null, "display:flex;flex-wrap:wrap;gap:16px;border:2px solid var(--line);border-radius:12px;background:var(--surface);padding:12px 14px;margin-bottom:10px");
      at.parentNode.insertBefore(box, at);
      setInterval(function () { render(); chartCard(); }, 10000);
    }
    var s = (signals || []).slice().sort(function (a, b) { return b.t - a.t; })[0] || null;
    state = { s: s, price: +price };
    var key = s ? s.side + s.t : "";
    if (lastKey !== null && s && key !== lastKey && alerts && Date.now() / 1000 - s.t < 600) {
      beep(s.side === "BUY");
      if (window.Notification && Notification.permission === "granted")
        new Notification("GoldSMC " + s.side + " " + f(s.entry), { body: "SL " + f(s.sl) + "  TP1 " + f(s.tp1) });
    }
    lastKey = key;
    render();
    chartCard();
  };
})();

/* Call / Put open interest lines on the price chart, from the Market Tools heatmap.
   Green: Call bigger than Put. Red: Put bigger than Call. Thicker line: more open interest. */
(function () {
  "use strict";
  var NEAR = 45, MAX = 6, on = true, data = null, series = null, price = 0, lines = [];

  function read(u) { return fetch(u + "?t=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }
  function load() {
    Promise.all(["data/oi-heatmap.json", "assets/oi-heatmap.json"].map(read)).then(function (a) {
      var d = a.filter(Boolean).sort(function (x, y) { return String(y.added || "").localeCompare(String(x.added || "")); })[0];
      if (d && Array.isArray(d.rows) && Array.isArray(d.columns)) { data = d; draw(); }
    });
  }
  function levels() {                 /* the biggest strikes near the current price, all expiries added up */
    return data.rows.map(function (r) {
      var c = 0, p = 0;
      r.values.forEach(function (v, i) { if (v == null) return; var k = String(data.columns[i]).charAt(0).toUpperCase(); if (k === "C") c += v; else if (k === "P") p += v; });
      return { k: r.strike, c: c, p: p };
    }).filter(function (x) { return Math.abs(x.k - price) <= NEAR && x.c !== x.p; })
      .sort(function (a, b) { return (b.c + b.p) - (a.c + a.p); }).slice(0, MAX);
  }
  function short(v) { return v >= 1000 ? (v / 1000).toFixed(1) + "k" : String(v); }
  function draw() {
    if (!series) return;
    lines.forEach(function (l) { try { series.removePriceLine(l); } catch (e) {} }); lines = [];
    if (!on || !data) return;
    var list = levels(), top = list.length ? list[0].c + list[0].p : 1;
    list.forEach(function (x) {
      var buy = x.c > x.p, share = (x.c + x.p) / top;
      lines.push(series.createPriceLine({ price: x.k, color: buy ? "#00A651" : "#E0243F", lineWidth: share > .66 ? 4 : share > .33 ? 3 : 2, lineStyle: 0,
        axisLabelVisible: true, title: (buy ? "BUY " : "SELL ") + "C" + short(x.c) + " P" + short(x.p) }));
    });
  }
  function button() {
    var row = document.querySelector(".ctl .layers"); if (!row || row.querySelector("#oi-btn")) return;
    var b = document.createElement("button"); b.type = "button"; b.id = "oi-btn"; b.textContent = "Call / Put lines"; b.setAttribute("aria-pressed", "true");
    b.addEventListener("click", function () { on = !on; b.setAttribute("aria-pressed", on ? "true" : "false"); draw(); });
    row.appendChild(b);
  }
  /* the chart scripts call this after each data update */
  window.gsmcOi = function (s, p) { if (s !== series) lines = []; series = s; price = +p; button(); draw(); };
  load(); setInterval(load, 10 * 60 * 1000);
})();

/* "Full screen" button next to "Fit chart": the chart fills the whole window. Close with the button or Esc. */
(function () {
  "use strict";
  function setup() {
    var fit = document.getElementById("mt5-fit") || document.getElementById("fit");
    var host = document.getElementById("mt5-chart") || document.getElementById("chart");
    if (!fit || !host || document.getElementById("gs-full")) return;
    if (window.GSMC_KM) { window.GSMC_KM["Full screen"] = "ពេញអេក្រង់"; window.GSMC_KM["Close"] = "បិទ"; }
    var saved = null, overflow = "";
    var open = document.createElement("button"); open.type = "button"; open.id = "gs-full"; open.textContent = "Full screen";
    open.className = fit.className; open.style.cssText = fit.style.cssText; open.style.marginLeft = "0";
    if (!fit.className) open.style.cssText += ";font:inherit;font-size:.86rem;padding:6px 13px;border:1px solid var(--line);border-radius:999px;background:var(--surface);color:var(--muted);cursor:pointer";
    var close = document.createElement("button"); close.type = "button"; close.textContent = "✕ Close";
    close.style.cssText = "position:absolute;left:50%;top:8px;transform:translateX(-50%);z-index:20;font:600 13px Inter,system-ui,sans-serif;padding:7px 18px;border:0;border-radius:999px;background:#111827;color:#fff;cursor:pointer";
    function refit() { setTimeout(function () { fit.click(); }, 250); }
    function set(full) {
      if (full === (saved !== null)) return;
      if (full) {
        saved = host.style.cssText; overflow = document.documentElement.style.overflow;
        host.style.cssText = saved + ";position:fixed;left:0;top:0;width:100vw;height:100vh;height:100dvh;margin:0;border:0;border-radius:0;z-index:9999";
        document.documentElement.style.overflow = "hidden"; host.appendChild(close);
      } else {
        host.style.cssText = saved; saved = null;
        document.documentElement.style.overflow = overflow; if (close.parentNode) close.parentNode.removeChild(close);
      }
      refit();
    }
    open.addEventListener("click", function () { set(true); });
    close.addEventListener("click", function () { set(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") set(false); });
    fit.parentNode.insertBefore(open, fit.nextSibling);
  }
  if (document.readyState === "complete") setTimeout(setup, 0); else window.addEventListener("load", setup);
})();
