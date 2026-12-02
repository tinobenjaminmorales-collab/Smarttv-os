/*
  SmartLife OS · navegación con el mando dentro de las páginas web.
  Se inyecta en el WebView del Navegador (que NO tiene acceso al puente de Android).
  El WebView de Android 4.4 no mueve el foco entre enlaces con las flechas;
  este script lo hace: flechas = moverse, OK = abrir, y si no hay nada en esa
  dirección, desplaza la página.
*/
(function () {
  if (window.__slnav) return;
  window.__slnav = 1;
  var cur = null;
  var css = document.createElement('style');
  css.textContent = '.__slf{outline:3px solid #fff !important;outline-offset:2px !important;box-shadow:0 0 0 6px rgba(0,0,0,.65) !important;border-radius:4px}';
  (document.head || document.documentElement).appendChild(css);

  var SEL = 'a[href],button,input,select,textarea,summary,[onclick],[role=button],[role=link],[tabindex]';
  /* Solo mira lo que está cerca de la pantalla y sin calcular estilos: rápido aunque la página sea enorme. */
  var cache = null, cacheAt = 0;
  function cands() {
    var now = Date.now();
    if (cache && now - cacheAt < 700) return cache;
    var l = document.querySelectorAll(SEL), out = [], vh = window.innerHeight, vw = window.innerWidth;
    for (var i = 0; i < l.length && out.length < 400; i++) {
      var e = l[i];
      if (e.disabled || e.type === 'hidden' || !e.offsetParent) continue;
      var r = e.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || r.bottom < -vh || r.top > vh * 2 || r.right < 0 || r.left > vw) continue;
      out.push(e);
    }
    cache = out; cacheAt = now;
    return out;
  }
  window.addEventListener('scroll', function () { cache = null; }, true);
  function set(e) {
    if (cur && cur.classList) cur.classList.remove('__slf');
    cur = e;
    if (!e) return;
    e.classList.add('__slf');
    if (e.scrollIntoViewIfNeeded) e.scrollIntoViewIfNeeded(false); else e.scrollIntoView(false);
  }
  function gap(a1, a2, b1, b2) { return a2 < b1 ? b1 - a2 : (b2 < a1 ? a1 - b2 : 0); }
  function scroll(dir) {
    var dy = window.innerHeight * 0.6, dx = window.innerWidth * 0.6;
    window.scrollBy(dir === 'l' ? -dx : dir === 'r' ? dx : 0, dir === 'u' ? -dy : dir === 'd' ? dy : 0);
  }
  function nav(dir) {
    var l = cands(), i;
    if (!cur || !document.documentElement.contains(cur)) {
      for (i = 0; i < l.length; i++) {
        var rr = l[i].getBoundingClientRect();
        if (rr.top >= 0 && rr.top < window.innerHeight) { set(l[i]); return; }
      }
      scroll(dir);
      return;
    }
    var c = cur.getBoundingClientRect(), cx = (c.left + c.right) / 2, cy = (c.top + c.bottom) / 2, best = null, bs = 1e9;
    for (i = 0; i < l.length; i++) {
      var e = l[i];
      if (e === cur) continue;
      var r = e.getBoundingClientRect(), rx = (r.left + r.right) / 2, ry = (r.top + r.bottom) / 2, p, o, d;
      if (dir === 'r') { if (rx <= cx + 1) continue; p = Math.max(0, r.left - c.right); o = gap(r.top, r.bottom, c.top, c.bottom); d = Math.abs(ry - cy); }
      else if (dir === 'l') { if (rx >= cx - 1) continue; p = Math.max(0, c.left - r.right); o = gap(r.top, r.bottom, c.top, c.bottom); d = Math.abs(ry - cy); }
      else if (dir === 'd') { if (ry <= cy + 1) continue; p = Math.max(0, r.top - c.bottom); o = gap(r.left, r.right, c.left, c.right); d = Math.abs(rx - cx); }
      else { if (ry >= cy - 1) continue; p = Math.max(0, c.top - r.bottom); o = gap(r.left, r.right, c.left, c.right); d = Math.abs(rx - cx); }
      var s = p + o * 2.5 + d * 0.08;
      if (s < bs) { bs = s; best = e; }
    }
    if (best && bs < window.innerHeight * 1.2) set(best); else { scroll(dir); cache = null; }
  }
  function isText(e) {
    if (!e) return false;
    var t = (e.type || '').toLowerCase();
    return e.tagName === 'TEXTAREA' || e.isContentEditable || (e.tagName === 'INPUT' && ['button', 'submit', 'reset', 'checkbox', 'radio', 'image', 'range', 'color', 'file'].indexOf(t) < 0);
  }
  /* OK del mando (lo llama MainActivity). Devuelve "input" si hay que mostrar el teclado. */
  window.__slok = function () {
    if (!cur || !document.documentElement.contains(cur)) { nav('d'); return 'none'; }
    if (isText(cur) || cur.tagName === 'SELECT') { cur.focus(); return 'input'; }
    cur.click();
    return 'click';
  };
  document.addEventListener('keydown', function (ev) {
    var k = ev.keyCode, a = document.activeElement;
    if (isText(a)) {
      if (k === 37 || k === 39) return;
      if (k === 38 || k === 40) a.blur(); else return;
    }
    var d = { 37: 'l', 38: 'u', 39: 'r', 40: 'd' }[k];
    if (d) { ev.preventDefault(); ev.stopPropagation(); nav(d); }
    else if (k === 13 && cur) { ev.preventDefault(); window.__slok(); }
  }, true);
})();
