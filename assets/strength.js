/* Strong / weak ranking for the Forex board, from the same feed as the live tiles. */
(function () {
  "use strict";
  var FX = /^(EUR|GBP|AUD|NZD|USD|CAD|CHF|JPY)\/(EUR|GBP|AUD|NZD|USD|CAD|CHF|JPY)$/;
  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function draw(box, rows) {
    box.textContent = "";
    var max = Math.max.apply(null, rows.map(function (r) { return Math.abs(r[1]); })) || 1;
    rows.sort(function (a, b) { return b[1] - a[1]; }).forEach(function (r) {
      var v = Math.round(r[1] * 100) / 100, line = el("div", "pf st" + (r[0].length > 8 ? " wide" : "")), track = el("div", "pft"), bar = el("i", v < 0 ? "neg" : "");
      bar.style.width = (48 * Math.abs(r[1]) / max).toFixed(1) + "%"; track.appendChild(bar);
      line.appendChild(el("span", "", r[0])); line.appendChild(track);
      line.appendChild(el("b", v > 0 ? "up" : v < 0 ? "dn" : "", (v > 0 ? "+" : v < 0 ? "\u2212" : "") + Math.abs(v).toFixed(2) + "%"));
      box.appendChild(line);
    });
  }
  window.GSMC_STRENGTH = function (items) {
    var pairs = [], usd = { USD: 0 };
    items.forEach(function (it) {
      var m = FX.exec(it.label), p = Number(it.pct);
      if (!isFinite(p)) return;
      pairs.push([it.label, p]);
      if (!m) return;
      /* change of each currency measured in US dollars */
      if (m[2] === "USD") usd[m[1]] = p;
      else if (m[1] === "USD") usd[m[2]] = 100 * (1 / (1 + p / 100) - 1);
    });
    var codes = Object.keys(usd);
    if (!pairs.length || codes.length < 3) return;
    var mean = codes.reduce(function (s, c) { return s + usd[c]; }, 0) / codes.length;
    var cur = codes.map(function (c) { return [c, usd[c] - mean]; });
    draw(document.getElementById("st-cur"), cur);
    draw(document.getElementById("st-pair"), pairs);
    document.getElementById("st-top").textContent = cur[0][0];
    document.getElementById("st-low").textContent = cur[cur.length - 1][0];
    document.getElementById("strength").hidden = false;
  };
})();
