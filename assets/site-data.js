/* Shows what you upload in admin.html on the public pages. Add this script to backtests, releases and news. */
(function () {
  "use strict";
  var page = (location.pathname.split("/").pop() || "index").replace(/\.html$/, "");
  var MAP = { backtests: "reports", releases: "releases", news: "posts" };
  var what = MAP[page]; if (!what) return;
  var css = document.createElement("style");
  css.textContent = ".sd-sec{padding-block:44px;border-top:1px solid var(--line)}.sd-sec>.head{max-width:80ch;margin-bottom:22px;display:grid;gap:8px}.sd-sec>.head p{color:var(--muted)}" +
    ".sd-files{display:flex;flex-wrap:wrap;gap:10px;margin-top:12px}.sd-fig{margin:0;background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:10px}.sd-fig img{display:block;width:100%;height:auto;border-radius:6px;background:#fff}.sd-fig figcaption{font-size:.84rem;color:var(--muted);padding:8px 4px 0}" +
    ".sd-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px;margin-top:20px}.sd-post{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:16px 20px}.sd-post+.sd-post{margin-top:12px}.sd-post h3{font-size:1.05rem;margin:6px 0}.sd-post p{color:var(--muted);font-size:.95rem;margin-top:8px;white-space:pre-line}.sd-meta{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap;font-size:.8rem;color:var(--muted)}";
  document.head.appendChild(css);
  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function okPath(p) { return typeof p === "string" && /^(reports|downloads|assets\/uploads)\/[A-Za-z0-9._\-\/]+$/.test(p) && p.indexOf("..") < 0; }
  function money(v, d) { var n = Number(v); if (!isFinite(n)) return "–"; return (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function pct(v) { var n = Number(v); return isFinite(n) ? n.toFixed(1) + "%" : "–"; }
  function fdate(s) { var d = new Date(s); return isFinite(d) ? d.toLocaleDateString([], { day: "2-digit", month: "short", year: "numeric" }) : (s || ""); }
  function section(eyebrow, title, intro) {
    var s = el("section", "sd-sec"), h = el("div", "head"); h.appendChild(el("div", "eyebrow", eyebrow)); h.appendChild(el("h2", null, title)); if (intro) h.appendChild(el("p", null, intro)); s.appendChild(h); return s;
  }
  function btn(label, path, dl, primary) { var a = el("a", "btn" + (primary ? " primary" : ""), label); a.href = path; if (dl) a.setAttribute("download", ""); else { a.target = "_blank"; a.rel = "noopener"; } return a; }

  function reports(list) {
    var s = section("Uploaded reports", "More backtest reports", "Added from the Strategy Tester reports. Every report is simulated on past data.");
    var wrap = el("div", "scroll"), t = el("table"), th = el("thead"), tr = el("tr");
    ["Version", "Period", "Net profit (USD)", "PF", "Balance DD", "Equity DD", "Trades", "Win rate", "Recovery", "Report"].forEach(function (h, i) { var c = el("th", i > 1 && i < 9 ? "n" : null, h); tr.appendChild(c); });
    th.appendChild(tr); t.appendChild(th); var tb = el("tbody");
    list.forEach(function (r) {
      var row = el("tr"), v = el("td", "ver", r.version || r.expert || "Report"); if (r.symbol || r.note) v.appendChild(el("small", null, [r.symbol, r.note].filter(Boolean).join(" · "))); row.appendChild(v);
      row.appendChild(el("td", null, r.period || "–"));
      var n = el("td", "n"); n.appendChild(el("span", Number(r.net) >= 0 ? "up" : "dn", money(r.net, 2))); row.appendChild(n);
      row.appendChild(el("td", "n", isFinite(Number(r.pf)) ? Number(r.pf).toFixed(2) : "–"));
      row.appendChild(el("td", "n", pct(r.baldd))); row.appendChild(el("td", "n", pct(r.eqdd)));
      row.appendChild(el("td", "n", isFinite(Number(r.trades)) ? String(Math.round(r.trades)) : "–")); row.appendChild(el("td", "n", isFinite(Number(r.win)) ? Math.round(r.win) + "%" : "–"));
      row.appendChild(el("td", "n", isFinite(Number(r.rf)) ? Number(r.rf).toFixed(1) : "–"));
      var f = el("td"); if (okPath(r.file)) f.appendChild(btn("Open", r.file, false)); row.appendChild(f); tb.appendChild(row);
    });
    t.appendChild(tb); wrap.appendChild(t); s.appendChild(wrap);
    var figs = el("div", "sd-grid");
    list.forEach(function (r) { (r.images || []).forEach(function (p, i) { if (!okPath(p)) return; var f = el("figure", "sd-fig"), im = el("img"); im.src = p; im.alt = (r.version || "Report") + " chart " + (i + 1); im.loading = "lazy"; f.appendChild(im); f.appendChild(el("figcaption", null, (r.version || "Report") + " · " + (r.period || ""))); figs.appendChild(f); }); });
    if (figs.children.length) s.appendChild(figs);
    var anchor = document.getElementById("read") || document.querySelector("footer"); anchor.parentNode.insertBefore(s, anchor);
  }
  function releases(list) {
    var s = section("New uploads", "Latest releases and files", "Newest first.");
    var st = el("div", "stack"); st.style.display = "grid"; st.style.gap = "20px";
    list.forEach(function (r) {
      var a = el("article", "rel"), h = el("div", "relh"); h.appendChild(el("span", "ver", (r.product ? r.product + " " : "") + (r.version || ""))); if (r.latest) h.appendChild(el("span", "pill", "Latest")); h.appendChild(el("span", "date", fdate(r.date))); a.appendChild(h);
      if ((r.notes || []).length) { var ul = el("ul"); r.notes.forEach(function (n) { ul.appendChild(el("li", null, n)); }); a.appendChild(ul); }
      var fs = el("div", "sd-files"); (r.files || []).forEach(function (f) { if (okPath(f.path)) fs.appendChild(btn("Download " + (f.name || "file"), f.path, true, true)); });
      if (fs.children.length) a.appendChild(fs); st.appendChild(a);
    });
    s.appendChild(st);
    var dl = document.getElementById("dl"); if (dl) dl.parentNode.insertBefore(s, dl.nextSibling); else document.querySelector("footer").parentNode.insertBefore(s, document.querySelector("footer"));
  }
  function posts(list) {
    var s = section("Announcements", "From GoldSMC", null); s.style.borderTop = "0"; s.style.paddingBlock = "8px 28px";
    list.forEach(function (p) {
      var a = el("article", "sd-post"), m = el("div", "sd-meta"); if (p.pinned) m.appendChild(el("span", "pill", "Pinned")); m.appendChild(el("span", null, fdate(p.date))); a.appendChild(m); a.appendChild(el("h3", null, p.title || ""));
      if (p.body) a.appendChild(el("p", null, p.body)); s.appendChild(a);
    });
    var first = document.querySelector("section"); first.parentNode.insertBefore(s, first);
  }
  fetch("data/" + what + ".json?t=" + Date.now(), { cache: "no-store" }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (list) {
    if (!Array.isArray(list) || !list.length) return;
    if (what === "reports") reports(list.slice().sort(function (a, b) { return String(b.added || "").localeCompare(String(a.added || "")); }));
    else if (what === "releases") releases(list.slice().sort(function (a, b) { return String(b.date || "").localeCompare(String(a.date || "")); }));
    else posts(list.slice().sort(function (a, b) { return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || String(b.date || "").localeCompare(String(a.date || "")); }));
  }).catch(function () {});
})();
