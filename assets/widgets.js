/* Free TradingView widgets. Any <div class="tvw" data-widget="..." data-h="500"> loads when it becomes visible. */
(function () {
  "use strict";
  var SYM = "OANDA:XAUUSD";
  var CONF = {
    calendar: ["events", "Economic calendar", "economic-calendar/", { importanceFilter: "0,1", countryFilter: "us,eu,gb,jp,cn,ch,au,ca,nz" }],
    news: ["timeline", "Gold headlines", "news/", { feedMode: "symbol", symbol: SYM, displayMode: "regular" }],
    fxnews: ["timeline", "Forex headlines", "news/", { feedMode: "market", market: "forex", displayMode: "regular" }],
    cross: ["forex-cross-rates", "Forex cross rates", "markets/currencies/forex-cross-rates/", { currencies: ["EUR", "USD", "JPY", "GBP", "CHF", "AUD", "CAD", "NZD", "CNY"] }],
    heat: ["forex-heat-map", "Forex heatmap", "markets/currencies/forex-heat-map/", { currencies: ["EUR", "USD", "JPY", "GBP", "CHF", "AUD", "CAD", "NZD", "CNY"] }],
    quotes: ["market-quotes", "Market quotes", "markets/", { showSymbolLogo: true, symbolsGroups: [
      { name: "Gold and metals", symbols: [{ name: "OANDA:XAUUSD", displayName: "Gold" }, { name: "OANDA:XAGUSD", displayName: "Silver" }] },
      { name: "Gold drivers", symbols: [{ name: "CAPITALCOM:DXY", displayName: "US Dollar Index" }, { name: "FX:EURUSD" }, { name: "FX:USDJPY" }, { name: "FX:GBPUSD" }] }] }],
    chart: ["advanced-chart", "XAUUSD chart", "symbols/XAUUSD/", { symbol: SYM, interval: "1", timezone: "Asia/Bangkok", style: "1", allow_symbol_change: false }],
    ta: ["technical-analysis", "Gold technical analysis", "symbols/XAUUSD/technicals/", { symbol: SYM, interval: "1m", showIntervalTabs: true }]
  };
  var dark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  var theme = document.documentElement.getAttribute("data-theme") || (dark ? "dark" : "light");
  function load(box) {
    var c = CONF[box.getAttribute("data-widget")];
    if (!c || box.getAttribute("data-loaded")) return;
    box.setAttribute("data-loaded", "1");
    var h = +box.getAttribute("data-h") || 500;
    var wrap = document.createElement("div"); wrap.className = "tradingview-widget-container";
    var inner = document.createElement("div"); inner.className = "tradingview-widget-container__widget";
    var credit = document.createElement("div"); credit.className = "tvw-credit";
    var a = document.createElement("a"); a.href = "https://www.tradingview.com/" + c[2]; a.target = "_blank"; a.rel = "noopener nofollow"; a.textContent = c[1] + " by TradingView";
    credit.appendChild(a);
    var cfg = { colorTheme: theme, isTransparent: false, locale: "en", width: "100%", height: h };
    Object.keys(c[3]).forEach(function (k) { cfg[k] = c[3][k]; });
    if (c[0] === "advanced-chart") { cfg.theme = theme; wrap.style.height = h + "px"; inner.style.height = (h - 32) + "px"; cfg.height = h - 32; }
    var s = document.createElement("script"); s.async = true;
    s.src = "https://s3.tradingview.com/external-embedding/embed-widget-" + c[0] + ".js";
    s.text = JSON.stringify(cfg);
    s.onerror = function () { inner.className = "tvw-fail"; inner.textContent = "This widget could not load. An ad blocker or the connection may be blocking TradingView."; };
    wrap.appendChild(inner); wrap.appendChild(credit); wrap.appendChild(s); box.appendChild(wrap);
  }
  var boxes = [].slice.call(document.querySelectorAll(".tvw"));
  if (!window.IntersectionObserver) { boxes.forEach(load); return; }
  var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { load(e.target); io.unobserve(e.target); } }); }, { rootMargin: "300px" });
  boxes.forEach(function (b) { b.style.minHeight = (+b.getAttribute("data-h") || 500) + "px"; io.observe(b); });
})();
