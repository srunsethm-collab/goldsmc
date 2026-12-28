/* XAUUSD tab: your daily update (data/daily.json, published from admin) and the ForexSentiment.live widget. */
(function () {
  "use strict";
  function $(i) { return document.getElementById(i); }
  fetch("data/daily.json?t=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
    if (!d || (!d.note && d.buy == null)) return;
    $("dy-date").textContent = d.date || "";
    var b = Number(d.buy);
    if (d.buy != null && b >= 0 && b <= 100) {
      var bar = $("dy-bar"); bar.hidden = false; bar.querySelector("i").style.width = b + "%";
      var t = bar.querySelectorAll("b"); t[0].textContent = "BUY " + b + "%"; t[1].textContent = "SELL " + Math.round((100 - b) * 100) / 100 + "%";
    }
    $("dy-en").textContent = d.note || "";
    $("dy-km").textContent = d.note_km || d.note || "";
    $("daily").hidden = false;
  }).catch(function () {});
  var box = $("live");
  function load() {
    var w = $("forexsentiment-widget"), dark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    w.setAttribute("data-theme", document.documentElement.getAttribute("data-theme") || (dark ? "dark" : "light"));
    var s = document.createElement("script"); s.async = true; s.src = "https://forexsentiment.live/js/min/widget-embed.js?v11"; document.body.appendChild(s);
  }
  if (!window.IntersectionObserver) { load(); return; }
  var io = new IntersectionObserver(function (e) { if (e.some(function (x) { return x.isIntersecting; })) { io.disconnect(); load(); } });
  io.observe(box);
})();
