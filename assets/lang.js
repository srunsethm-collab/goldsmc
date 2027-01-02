/* GoldSMC language switcher (English / Khmer).
   Needs lang-km.js (the dictionary) loaded first. English is the default text in each page;
   Khmer replaces it block by block. The choice is remembered in the browser. */
(function () {
  'use strict';
  var KM = window.GSMC_KM || {};
  var TITLES = KM.__titles || {};
  var KEY = 'gsmc-lang';
  var root = document.documentElement;
  var lang = 'en';
  var title0 = document.title;
  var done = [];

  function store(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }
  function stored() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function initial() {
    var m = /[?&]lang=(en|km)\b/.exec(location.search);
    if (m) { store(m[1]); return m[1]; }
    var s = stored();
    if (s === 'en' || s === 'km') return s;
    var l = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language || ''];
    for (var i = 0; i < l.length; i++) {
      if (/^km\b/i.test(l[i])) return 'km';
      if (/^en\b/i.test(l[i])) return 'en';
    }
    return 'en';
  }

  /* ---------- styles (only active when <html lang="km">) ---------- */
  var css = [
    ':root{--km:"Noto Sans Khmer","Khmer OS Battambang","Khmer UI","Leelawadee UI",system-ui,sans-serif}',
    '.gs-lang{display:inline-flex;border:1px solid var(--line);border-radius:999px;overflow:hidden;background:var(--surface);align-self:center;margin-left:4px}',
    '.gs-lang button{font:inherit;font-size:.9rem;line-height:1.2;padding:8px 13px;border:0;background:transparent;color:var(--muted);cursor:pointer}',
    '.gs-lang button[aria-pressed="true"]{background:var(--gold);color:var(--on);font-weight:600}',
    '.gs-lang button:focus-visible{outline:2px solid var(--gold);outline-offset:-2px}',
    'html[lang="km"] body{font-family:var(--km),var(--body);line-height:1.85}',
    'html[lang="km"] h1,html[lang="km"] h2,html[lang="km"] h3,html[lang="km"] .btn,html[lang="km"] th,html[lang="km"] .eyebrow,html[lang="km"] header.top nav a{font-family:var(--km),var(--display);letter-spacing:0}',
    'html[lang="km"] h1,html[lang="km"] h2,html[lang="km"] h3{line-height:1.5}',
    'html[lang="km"] .hero h1,html[lang="km"] .pagehead h1{white-space:normal;text-wrap:balance;font-size:clamp(1.35rem,4.6vw,1.9rem)}',
    'html[lang="km"] .eyebrow{text-transform:none;font-size:.85rem}',
    'html[lang="km"] th{white-space:normal}',
    'html[lang="km"] footer p{white-space:normal;font-size:.8rem}',
    'html[lang="km"] .logo{font-family:var(--display)}'
  ].join('\n');
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  function loadFont() {
    if (document.getElementById('gs-km-font')) return;
    var l = document.createElement('link'); l.id = 'gs-km-font'; l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Noto+Sans+Khmer:wght@400;500;600;700&display=swap';
    document.head.appendChild(l);
  }

  /* ---------- finding and replacing text blocks ---------- */
  var INLINE = { A:1, B:1, STRONG:1, EM:1, I:1, U:1, CODE:1, SMALL:1, BR:1, SUP:1, SUB:1, ABBR:1, MARK:1, SPAN:1 };
  var SKIP = { SCRIPT:1, STYLE:1, NOSCRIPT:1, SVG:1, PRE:1, TEXTAREA:1, SELECT:1, OPTION:1, CANVAS:1, HEAD:1, TITLE:1 };
  function norm(s) { return s.replace(/\s+/g, ' ').trim(); }
  function isUnit(el) {
    var has = false, c = el.firstChild;
    for (; c; c = c.nextSibling) {
      if (c.nodeType === 3) { if (/\S/.test(c.nodeValue)) has = true; }
      else if (c.nodeType === 1 && !INLINE[c.tagName.toUpperCase()]) return false;
    }
    return has;
  }
  function collect(el, out) {
    if (!el || el.nodeType !== 1) return;
    if (SKIP[el.tagName.toUpperCase()] || el.id === 'chart' || (el.classList && el.classList.contains('gs-lang'))) return;
    if (isUnit(el)) { out.push(el); return; }
    for (var c = el.firstElementChild; c; c = c.nextElementSibling) collect(c, out);
  }
  function toKm(el) {
    var v = KM[norm(el.textContent)];
    if (typeof v !== 'string' || !Object.prototype.hasOwnProperty.call(KM, norm(el.textContent))) return;
    el.__en = el.innerHTML; el.innerHTML = v; el.__km = el.innerHTML; done.push(el);
  }
  function toEn() {
    for (var i = 0; i < done.length; i++) {
      var el = done[i];
      if (el.isConnected && el.__en != null && el.innerHTML === el.__km) el.innerHTML = el.__en;
      el.__en = null;
    }
    done = [];
  }
  function scan(rootEl) {
    var out = []; collect(rootEl, out);
    for (var i = 0; i < out.length; i++) if (out[i].isConnected) toKm(out[i]);
  }

  /* ---------- switcher ---------- */
  var box = document.createElement('span');
  box.className = 'gs-lang'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Language');
  function btn(code, label, name) {
    var b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.title = name;
    b.setAttribute('data-lang', code); b.setAttribute('lang', code);
    b.addEventListener('click', function () { setLang(code, true); });
    return b;
  }
  box.appendChild(btn('en', 'EN', 'English'));
  box.appendChild(btn('km', 'ខ្មែរ', 'ភាសាខ្មែរ'));
  var nav = document.querySelector('header.top nav') || document.querySelector('header');
  if (nav) nav.appendChild(box);

  function setLang(code, save) {
    if (code !== 'km') code = 'en';
    lang = code;
    if (save) store(code);
    root.setAttribute('lang', code);
    if (code === 'km') { loadFont(); scan(document.body); document.title = TITLES[title0] || title0; }
    else { toEn(); document.title = title0; }
    var bs = box.querySelectorAll('button');
    for (var i = 0; i < bs.length; i++) bs[i].setAttribute('aria-pressed', bs[i].getAttribute('data-lang') === code ? 'true' : 'false');
  }

  /* ---------- text that the page adds later (signals, news) ---------- */
  var pending = [], queued = false;
  function flush() {
    queued = false;
    var list = pending; pending = [];
    if (lang !== 'km') return;
    for (var i = 0; i < list.length; i++) if (list[i].isConnected) scan(list[i]);
  }
  if (window.MutationObserver) {
    new MutationObserver(function (muts) {
      if (lang !== 'km') return;
      for (var i = 0; i < muts.length; i++) {
        var add = muts[i].addedNodes;
        for (var j = 0; j < add.length; j++) {
          var n = add[j], el = n.nodeType === 3 ? n.parentElement : n;
          if (el && el.nodeType === 1) pending.push(el);
        }
      }
      if (pending.length && !queued) { queued = true; (window.requestAnimationFrame || setTimeout)(flush); }
    }).observe(document.body, { childList: true, subtree: true });
  }

  setLang(initial(), false);

  /* on a phone the menu scrolls sideways: bring the current page into view */
  (function () {
    var n = document.querySelector('header.top nav'), a = n && n.querySelector('[aria-current="page"]');
    if (n && a && n.scrollWidth > n.clientWidth) n.scrollLeft = a.offsetLeft - (n.clientWidth - a.offsetWidth) / 2;
  })();
})();

/* Visitor counting (Cloudflare Web Analytics). Every public page loads this file.
   Paste the token from your Cloudflare Web Analytics JS snippet between the quotes. */
(function () {
  'use strict';
  var TOKEN = 'd7064ce8aa1043098890145801a5e1a4';
  if (!TOKEN || !/^https?:$/.test(location.protocol) || /^(localhost|127\.)/.test(location.hostname)) return;
  var s = document.createElement('script');
  s.defer = true; s.src = 'https://static.cloudflareinsights.com/beacon.min.js';
  s.setAttribute('data-cf-beacon', JSON.stringify({ token: d7064ce8aa1043098890145801a5e1a4 }));
  document.head.appendChild(s);
})();
