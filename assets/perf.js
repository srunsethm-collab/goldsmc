/* Currency performance against the US dollar, from the free Frankfurter exchange rate API. */
(function () {
  "use strict";
  var box = document.getElementById("perf"); if (!box) return;
  var CUR = ["EUR", "GBP", "JPY", "CHF", "AUD", "CAD", "NZD", "CNY"];
  var days = 1, series = null, busy = false;
  var note = document.getElementById("perfdate");
  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function render() {
    var out = [], latest = "";
    CUR.forEach(function (c) {
      var s = series[c]; if (!s || s.length < 2) return;
      var last = s[s.length - 1], prev = s[s.length - 2], i;
      if (days > 1) { var cut = new Date(Date.parse(last.d) - days * 864e5).toISOString().slice(0, 10); prev = null; for (i = 0; i < s.length; i++) if (s[i].d <= cut) prev = s[i]; }
      if (!prev) return;
      if (last.d > latest) latest = last.d;
      out.push({ c: c, v: (prev.r / last.r - 1) * 100 });
    });
    box.textContent = "";
    if (!out.length) { fail(); return; }
    out.sort(function (a, b) { return b.v - a.v; });
    var max = Math.max.apply(null, out.map(function (o) { return Math.abs(o.v); })) || 1;
    out.forEach(function (o) {
      var row = el("div", "pf"), track = el("div", "pft"), bar = el("i", o.v < 0 ? "neg" : "");
      bar.style.width = (Math.abs(o.v) / max * 50).toFixed(2) + "%"; track.appendChild(bar);
      row.appendChild(el("span", "", o.c)); row.appendChild(track);
      row.appendChild(el("b", o.v < 0 ? "dn" : "up", (o.v > 0 ? "+" : "") + o.v.toFixed(2) + "%"));
      box.appendChild(row);
    });
    note.textContent = "Latest rate date: " + latest + ". Source: Frankfurter (central bank reference rates).";
  }
  function fail() { box.textContent = "Currency rates could not be loaded. Please try again later."; note.textContent = ""; }
  function load() {
    if (busy) return; busy = true;
    var from = new Date(Date.now() - 45 * 864e5).toISOString().slice(0, 10);
    fetch("https://api.frankfurter.dev/v2/rates?from=" + from + "&base=USD&quotes=" + CUR.join(","))
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (rows) {
        series = {};
        rows.forEach(function (x) { if (x.rate > 0) (series[x.quote] = series[x.quote] || []).push({ d: x.date, r: x.rate }); });
        Object.keys(series).forEach(function (k) { series[k].sort(function (a, b) { return a.d.localeCompare(b.d); }); });
        render();
      }).catch(fail).then(function () { busy = false; });
  }
  [].forEach.call(document.querySelectorAll("#perfp button"), function (b) {
    b.addEventListener("click", function () {
      days = +b.getAttribute("data-d");
      [].forEach.call(document.querySelectorAll("#perfp button"), function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
      if (series) render(); else load();
    });
  });
  load();
})();
