(function () {
  "use strict";
  var URL_ = window.GSMC_NEWS_URL || "", REFRESH = 600000, filter = "all", data = null;
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function when(t) {
    var d = new Date(t * 1000), s = (Date.now() / 1000 - t);
    var abs = d.toLocaleString([], { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
    if (s < 0) return abs;
    var rel = s < 3600 ? Math.max(1, Math.round(s / 60)) + " min ago" : s < 86400 ? Math.round(s / 3600) + " h ago" : Math.round(s / 86400) + " d ago";
    return abs + " · " + rel;
  }
  function render() {
    var list = $("list"); list.textContent = "";
    if (!data) return;
    var items = data.items.filter(function (i) { return filter === "all" || i.tag === filter; });
    $("none").hidden = items.length > 0;
    items.forEach(function (i) {
      var a = el("article", "news");
      var top = el("div", "newsh"); top.appendChild(el("span", "pill", i.tag)); top.appendChild(el("span", "src", i.name)); top.appendChild(el("span", "date", when(i.t))); a.appendChild(top);
      var h = el("h3"); var l = el("a", null, i.title); l.href = i.link; l.target = "_blank"; l.rel = "noopener"; h.appendChild(l); a.appendChild(h);
      if (i.summary) a.appendChild(el("p", null, i.summary));
      list.appendChild(a);
    });
  }
  function filters() {
    var box = $("filters"); box.textContent = "";
    var tags = ["all"]; data.items.forEach(function (i) { if (tags.indexOf(i.tag) < 0) tags.push(i.tag); });
    tags.forEach(function (t) {
      var b = el("button", null, t === "all" ? "All" : t); b.type = "button"; b.setAttribute("aria-pressed", t === filter ? "true" : "false");
      b.addEventListener("click", function () { filter = t; filters(); render(); }); box.appendChild(b);
    });
  }
  function status(ok, text) { $("dot").className = "dot " + (ok ? "ok" : "bad"); $("stat").textContent = text; }
  function load() {
    if (!URL_) { status(false, "News feed not set up yet."); return; }
    fetch(URL_, { cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) {
      data = d; filters(); render();
      var bad = d.sources.filter(function (s) { return !s.ok; }).map(function (s) { return s.name; });
      status(d.items.length > 0, "Updated " + new Date(d.updated * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) + (bad.length ? " · unavailable right now: " + bad.join(", ") : ""));
    }).catch(function () { status(false, "News not reachable. Retrying every 10 minutes."); });
  }
  load(); setInterval(load, REFRESH);
})();
