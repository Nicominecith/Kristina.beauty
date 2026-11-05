/* TV-Modus: erkennt Smart-TVs, macht alles per Pfeiltasten/OK bedienbar. */
(function () {
  var ua = navigator.userAgent || '';
  var tv = /Web0S|webOS|SMART-TV|SmartTV|Tizen|HbbTV|NetCast|Android TV|GoogleTV|BRAVIA|AppleTV|CrKey|Viera|Roku|AFT[A-Z]/i.test(ua) ||
           (window.matchMedia && matchMedia('(hover:none) and (pointer:none)').matches);
  if (!tv) return;
  document.documentElement.classList.add('is-tv');

  var SEL = 'a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])';
  function visible(el) { var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; }

  // Klickbare Nicht-Buttons (div/span mit onclick) fokussierbar machen
  var timer;
  function prep() {
    document.querySelectorAll('[onclick]:not(button):not(a):not(input):not(select):not([tabindex])').forEach(function (el) { el.tabIndex = 0; el.setAttribute('role', 'button'); });
  }
  function start() { prep(); new MutationObserver(function () { clearTimeout(timer); timer = setTimeout(prep, 200); }).observe(document.body, { childList: true, subtree: true }); }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);

  document.addEventListener('keydown', function (e) {
    var a = document.activeElement;
    if (e.keyCode === 13 && a && a.matches && a.matches('[role=button][onclick]')) { e.preventDefault(); a.click(); return; }
    var d = { 37: 'l', 38: 'u', 39: 'r', 40: 'd' }[e.keyCode];
    if (!d) return;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && (d === 'l' || d === 'r')) return;
    var from = a && a !== document.body ? a.getBoundingClientRect() : null;
    var cx = from ? from.left + from.width / 2 : innerWidth / 2, cy = from ? from.top + from.height / 2 : 0;
    var best = null, bs = 1e9;
    document.querySelectorAll(SEL).forEach(function (el) {
      if (el === a || !visible(el)) return;
      var r = el.getBoundingClientRect(), dx = r.left + r.width / 2 - cx, dy = r.top + r.height / 2 - cy;
      var ok = d === 'l' ? dx < -4 : d === 'r' ? dx > 4 : d === 'u' ? dy < -4 : dy > 4;
      if (!ok) return;
      var horiz = d === 'l' || d === 'r', main = Math.abs(horiz ? dx : dy), cross = Math.abs(horiz ? dy : dx);
      var s = main + cross * 2.5;
      if (s < bs) { bs = s; best = el; }
    });
    if (best) { e.preventDefault(); best.focus({ preventScroll: true }); best.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' }); }
  });
})();
