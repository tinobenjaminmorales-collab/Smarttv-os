/*
  SmartLife OS · TV
  Interfaz de Smart TV para Android 4.4. JavaScript ES5 puro, sin librerías
  (el WebView de KitKat es Chromium 30–33).

    SL       puente con Android (window.Android) o simulación en el navegador
    foco     navegación con el mando: flechas, OK, OK mantenido, atrás, menú
    páginas  Inicio, Buscar, Aplicaciones, Tienda, Navegador, Multimedia, Ajustes
    capas    menú de opciones, diálogos, reproductor a pantalla completa, avisos
*/
(function () {
'use strict';
var D = document, W = window;

/* =========================================================
   Utilidades
   ========================================================= */
function $(s, r) { return (r || D).querySelector(s); }
function $$(s, r) { return Array.prototype.slice.call((r || D).querySelectorAll(s)); }
function h(tag, cls, html) { var e = D.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ESC[c]; }); }
function J(s) { if (s == null || s === '') return null; try { return JSON.parse(s); } catch (e) { return null; } }
function pad2(n) { return (n < 10 ? '0' : '') + n; }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function closest(e, cls) { while (e && e.nodeType === 1) { if (e.classList.contains(cls)) return e; e = e.parentNode; } return null; }
function fmtSize(b) {
  if (b == null || b < 0 || isNaN(b)) return '—';
  var u = ['B', 'KB', 'MB', 'GB', 'TB'], i = 0;
  while (b >= 1024 && i < 4) { b /= 1024; i++; }
  return (i ? b.toFixed(b < 10 ? 1 : 0) : b) + ' ' + u[i];
}
function fmtDur(s) {
  if (!isFinite(s) || s < 0) s = 0;
  s = Math.floor(s);
  var hh = Math.floor(s / 3600), mm = Math.floor(s % 3600 / 60), ss = s % 60;
  return (hh ? hh + ':' + pad2(mm) : mm) + ':' + pad2(ss);
}
function ago(ts) {
  var m = Math.round((Date.now() - ts) / 60000);
  if (m < 2) return 'ahora mismo';
  if (m < 60) return 'hace ' + m + ' min';
  if (m < 1440) return 'hace ' + Math.round(m / 60) + ' h';
  return 'hace ' + Math.round(m / 1440) + ' días';
}
var DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
var MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
function ext(n) { var i = n.lastIndexOf('.'); return i < 0 ? '' : n.slice(i + 1).toLowerCase(); }
function join(a, b) { return a.charAt(a.length - 1) === '/' ? a + b : a + '/' + b; }
function parentDir(p) { var i = p.lastIndexOf('/'); return i <= 0 ? '/' : p.slice(0, i); }
function baseName(p) { return p.slice(p.lastIndexOf('/') + 1); }
function fileUrl(p) { return 'file://' + encodeURI(p).replace(/#/g, '%23').replace(/\?/g, '%3F'); }
function domain(u) { var m = /^https?:\/\/(www\.)?([^\/?#]+)/i.exec(u || ''); return m ? m[2] : u; }
function setTf(e, v) { e.style.webkitTransform = v; e.style.transform = v; }

var KINDS = { image: 'jpg jpeg png gif bmp webp', video: 'mp4 mkv avi mov webm 3gp m4v ts flv wmv mpg mpeg', audio: 'mp3 wav ogg m4a aac flac wma opus', apk: 'apk', text: 'txt md log srt' };
var EXT_KIND = {};
(function () { for (var k in KINDS) { var l = KINDS[k].split(' '); for (var i = 0; i < l.length; i++) EXT_KIND[l[i]] = k; } })();
function kindOf(n) { return EXT_KIND[ext(n)] || 'file'; }

/* paleta para tarjetas sin imagen, derivada de un texto */
var TINTS = ['#2f4ea8', '#6a35b5', '#a83a5c', '#b4552a', '#2b7a5a', '#26708f', '#5b4bb0', '#8a3f9a'];
function tintOf(s) { var n = 0; s = String(s); for (var i = 0; i < s.length; i++) n = (n * 31 + s.charCodeAt(i)) | 0; return TINTS[Math.abs(n) % TINTS.length]; }

/* =========================================================
   Iconos propios (SVG de trazo)
   ========================================================= */
var I = {
  logo: '<rect x="3.5" y="3.5" width="17" height="17" rx="5.5"/><path d="M7 15.5a5 5 0 0 1 10 0"/><path d="M7 15.5h10"/><circle cx="12" cy="8.6" r="1.5" class="fill"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  home: '<path d="M4 11 12 4.5l8 6.5"/><path d="M6.5 9.5V19.5h11V9.5"/>',
  apps: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/>',
  store: '<path d="M5 8h14l-1.2 11.2a1.5 1.5 0 0 1-1.5 1.3H7.7a1.5 1.5 0 0 1-1.5-1.3z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/>',
  browser: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 2.5 14.4 0 17M12 3.5c-2.5 2.6-2.5 14.4 0 17"/>',
  media: '<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="M10.5 9.3v5.4l4.4-2.7z" class="fill"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>',
  power: '<path d="M12 3.5v8"/><path d="M7 6.5a7.5 7.5 0 1 0 10 0"/>',
  restart: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4.5v4h4"/>',
  reload: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4h-4"/>',
  back: '<path d="M14.5 6 8.5 12l6 6"/>',
  fwd: '<path d="M9.5 6l6 6-6 6"/>',
  close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5"/><circle cx="12" cy="8" r=".9" class="fill"/>',
  trash: '<path d="M5 7h14M10 7V5h4v2M7 7l1 12.5h8L17 7"/>',
  move: '<path d="M8 8l-4 4 4 4M16 8l4 4-4 4M4 12h16"/>',
  star: '<path d="M12 4l2.4 5 5.4.7-4 3.7 1 5.4L12 16.2 7.2 18.8l1-5.4-4-3.7 5.4-.7z"/>',
  starOn: '<path class="fill" d="M12 4l2.4 5 5.4.7-4 3.7 1 5.4L12 16.2 7.2 18.8l1-5.4-4-3.7 5.4-.7z"/>',
  download: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5"/><path d="M5 19.5h14"/>',
  usb: '<path d="M12 3v13"/><circle cx="12" cy="18.5" r="2"/><path d="M12 13l-4-2.5V8M12 11l4-2V6.5"/><rect x="14.8" y="4.5" width="2.4" height="2.4"/><circle cx="8" cy="7" r="1.2"/>',
  drive: '<rect x="3.5" y="7" width="17" height="10" rx="2"/><path d="M10 13.5h6"/><circle cx="7" cy="13.5" r=".9" class="fill"/>',
  folder: '<path d="M3 7.5A1.5 1.5 0 0 1 4.5 6H9l2 2h8.5A1.5 1.5 0 0 1 21 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/>',
  file: '<path d="M7 3h7l4 4v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M14 3v4h4"/>',
  image: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l5-5 4 4 2.5-2.5L20 18"/>',
  video: '<rect x="3.5" y="6" width="12" height="12" rx="2"/><path d="M15.5 10.5 20.5 8v8l-5-2.5"/>',
  audio: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
  apk: '<rect x="6" y="3" width="12" height="18" rx="2.5"/><path d="M10.5 18h3"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z" class="fill"/>',
  pause: '<rect x="7" y="5.5" width="3.5" height="13" rx="1" class="fill"/><rect x="13.5" y="5.5" width="3.5" height="13" rx="1" class="fill"/>',
  prev: '<path d="M7 5.5v13"/><path d="M18 5.5v13L9 12z" class="fill"/>',
  next: '<path d="M17 5.5v13"/><path d="M6 5.5v13L15 12z" class="fill"/>',
  rew: '<path d="M11.5 6.5v11L4 12z" class="fill"/><path d="M20 6.5v11L12.5 12z" class="fill"/>',
  ffw: '<path d="M12.5 6.5v11L20 12z" class="fill"/><path d="M4 6.5v11l7.5-5.5z" class="fill"/>',
  ethernet: '<rect x="7" y="9" width="10" height="9" rx="1.5"/><path d="M10 18v2M14 18v2M12 4v5"/>',
  netoff: '<path d="M4 4l16 16"/><path d="M5 10a10 10 0 0 1 5-2.6M14 7.6A10 10 0 0 1 19 10M8 13.5a6 6 0 0 1 3-1.4"/><circle cx="12" cy="18" r=".9" class="fill"/>',
  vol: '<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  android: '<rect x="6" y="9" width="12" height="9" rx="2"/><path d="M8 9a4 4 0 0 1 8 0M9 6l-1-1.5M15 6l1-1.5"/>',
  palette: '<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.4-1.4-1.6-1.4-3 0-1 .8-1.8 1.8-1.8H17a3.5 3.5 0 0 0 3.5-3.5c0-3.9-3.8-7-8.5-7z"/><circle cx="8" cy="11" r="1" class="fill"/><circle cx="11" cy="7.5" r="1" class="fill"/><circle cx="15.5" cy="8.5" r="1" class="fill"/>',
  tv: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8.5 20.5h7"/>',
  history: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4.5v4h4M12 8v4.5l3 2"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7L11.5 6.8"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.5-1.5"/>',
  shield: '<path d="M12 3.5 5 6v5.5c0 4.2 3 7.6 7 9 4-1.4 7-4.8 7-9V6z"/>',
  hdmi: '<path d="M3.5 8.5h17v4.5l-2 2.5h-13l-2-2.5z"/><path d="M7 11.5h10"/>',
  av: '<circle cx="7" cy="12" r="3"/><circle cx="17" cy="12" r="3"/><path d="M7 9V5M17 9V5"/>',
  zin: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5M8 11h6M11 8v6"/>',
  zout: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5M8 11h6"/>',
  block: '<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>'
};
function ic(n, cls) { return '<svg viewBox="0 0 24 24" class="i' + (cls ? ' ' + cls : '') + '">' + (I[n] || I.file) + '</svg>'; }
function wifiIcon(level) {
  var arcs = ['M9.2 15.6a4 4 0 0 1 5.6 0', 'M6.4 12.8a8 8 0 0 1 11.2 0', 'M3.6 10a12 12 0 0 1 16.8 0'];
  var lv = Math.min(3, Math.ceil((level || 0) * 3 / 4)), p = '<circle cx="12" cy="18.6" r="1.1" class="fill"/>';
  for (var i = 0; i < 3; i++) p += '<path d="' + arcs[i] + '"' + (i + 1 > lv ? ' class="dim"' : '') + '/>';
  return '<svg viewBox="0 0 24 24" class="i">' + p + '</svg>';
}

/* =========================================================
   Ajustes guardados en la TV
   ========================================================= */
var DEF = {
  accent: '#5b8cff', anim: true, lite: false, fast: true, scale: 1, h24: true, brApp: 'auto',
  dock: null, known: null, bookmarks: [
    { t: 'Wikipedia', u: 'https://es.m.wikipedia.org/' },
    { t: 'Buscador', u: 'https://lite.duckduckgo.com/lite/' },
    { t: 'Noticias', u: 'https://news.google.com/?hl=es' }
  ],
  history: [], recents: [], counts: {}, inputs: {},
  br: { adblock: true, mobile: true, noimg: false, calm: true, text: 100 },
  repos: 'https://f-droid.org/repo, https://f-droid.org/archive, https://apt.izzysoft.de/fdroid/repo'
};
var S = loadS();
function loadS() {
  var s = null, o = {};
  try { s = J(W.localStorage.getItem('sltv')); } catch (e) { s = null; }
  for (var k in DEF) {
    if (s && s[k] !== undefined) o[k] = s[k];
    else o[k] = DEF[k] && typeof DEF[k] === 'object' ? J(JSON.stringify(DEF[k])) : DEF[k];
  }
  return o;
}
function saveS() { try { W.localStorage.setItem('sltv', JSON.stringify(S)); } catch (e) { /* sin almacenamiento: se usa la memoria */ } }

/* =========================================================
   Puente con Android (o simulación para probar en un navegador)
   ========================================================= */
var native = W.Android || null;
var MOCK_APPS = [
  ['com.tv.live', 'TV en vivo', '#1d4ed8'], ['com.video.play', 'Cine en casa', '#b91c1c'], ['com.tube.videos', 'Videos', '#dc2626'],
  ['com.music.stream', 'Música', '#15803d'], ['com.radio.fm', 'Radio FM', '#7c3aed'], ['com.kids.tv', 'Infantil', '#ea580c'],
  ['com.news.tv', 'Noticias 24', '#0369a1'], ['com.sports.live', 'Deportes', '#0f766e'], ['com.weather.app', 'El tiempo', '#0891b2'],
  ['com.games.arcade', 'Arcade', '#9333ea'], ['com.android.gallery3d', 'Galería', '#4f46e5'], ['com.tv.source', 'Fuente de entrada', '#334155'],
  ['com.android.settings', 'Ajustes de Android', '#475569'], ['com.mirror.cast', 'Duplicar pantalla', '#be185d']
];
var MOCK_STORE = [
  ['org.schabi.newpipe', 'NewPipe', 'Reproductor de YouTube libre y ligero, sin anuncios.', 'Multimedia'],
  ['org.media.player', 'Reproductor Libre', 'Reproduce casi cualquier formato de vídeo y audio, también desde la red.', 'Multimedia'],
  ['org.tv.podcast', 'Pódcast', 'Escucha y descarga pódcast sin cuenta.', 'Multimedia'],
  ['org.radio.world', 'Radio del Mundo', 'Miles de emisoras de radio por internet.', 'Multimedia'],
  ['org.browser.light', 'Navegador Ligero', 'Navegador rápido y con bloqueo de anuncios.', 'Internet'],
  ['org.feed.reader', 'Lector de noticias', 'Sigue tus webs favoritas por RSS.', 'Internet'],
  ['org.files.manager', 'Gestor de archivos', 'Copia, mueve y comprime archivos.', 'System'],
  ['org.chess.game', 'Ajedrez', 'Juega contra la máquina en varios niveles.', 'Games'],
  ['org.puzzle.blocks', 'Bloques', 'Puzle de bloques clásico.', 'Games'],
  ['org.sudoku.app', 'Sudoku', 'Miles de sudokus de todas las dificultades.', 'Games'],
  ['org.clock.world', 'Reloj mundial', 'Hora en todas las ciudades y alarmas.', 'Time'],
  ['org.photo.view', 'Visor de fotos', 'Galería sencilla con presentaciones.', 'Graphics'],
  ['org.remote.ctrl', 'Control remoto', 'Controla la TV desde el móvil en la misma red.', 'Connectivity']
];
var mockVol = 9, mockDl = {};
function mockSvg(w, hgt, bg, label, icon) {
  var s = '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + hgt + '"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + bg + '"/><stop offset="1" stop-color="#111"/></linearGradient></defs>' +
    '<rect width="100%" height="100%" fill="url(#g)"/>' + (icon || '') +
    (label ? '<text x="50%" y="56%" font-family="Arial" font-size="' + Math.round(hgt / 2.4) + '" font-weight="bold" fill="#fff" text-anchor="middle">' + label + '</text>' : '') + '</svg>';
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
}
function mockEvent(n, d, ms) { setTimeout(function () { OS.onEvent(n, typeof d === 'string' ? d : JSON.stringify(d)); }, ms || 200); }
var mock = {
  getApps: function () { return JSON.stringify(MOCK_APPS.map(function (a, i) { return { pkg: a[0], cls: a[0] + '.Main', label: a[1], inst: 1735689600000 + i * 86400000 * 9 }; })); },
  getAppIcon: function (pkg) {
    var a = null;
    MOCK_APPS.forEach(function (x) { if (x[0] === pkg) a = x; });
    if (!a) return '';
    return JSON.stringify({ i: mockSvg(72, 72, a[2], a[1].charAt(0)), c: a[2] });
  },
  launchApp: function () { toast('En la TV, aquí se abre la aplicación.', 'android'); return 'ok'; },
  uninstallApp: function (p) { toast('En la TV, Android pregunta si quieres desinstalar ' + p + '.', 'trash'); },
  appDetails: function () { toast('En la TV, aquí se abren los detalles de la app en Android.', 'android'); },
  installedVersions: function () { return JSON.stringify({ 'org.chess.game': 3 }); },
  getStorages: function () {
    return JSON.stringify([
      { name: 'Almacenamiento interno', path: '/storage/emulated/0', type: 'internal', total: 2254857830, free: 734003200 },
      { name: 'USB · USB_DISK0', path: '/mnt/usb_storage/USB_DISK0', type: 'usb', total: 16008609792, free: 9234567168 }
    ]);
  },
  listDir: function (p) {
    var tree = {
      '/storage/emulated/0': ['DCIM/', 'Download/', 'Movies/', 'Music/', 'Pictures/'],
      '/storage/emulated/0/Download': ['SmartLife/', 'manual_tv.pdf', 'SkyTubeTV.apk', 'fondo.jpg'],
      '/storage/emulated/0/Download/SmartLife': ['org.media.player_10.apk'],
      '/mnt/usb_storage/USB_DISK0': ['Películas/', 'Fotos/', 'Concierto.mkv', 'Leeme.txt'],
      '/mnt/usb_storage/USB_DISK0/Películas': ['Documental del océano.mp4', 'Viaje en tren.mp4'],
      '/mnt/usb_storage/USB_DISK0/Fotos': ['Playa 01.jpg', 'Playa 02.jpg', 'Montaña.jpg']
    };
    var l = tree[p];
    if (!l) return JSON.stringify({ ok: true, items: [] });
    return JSON.stringify({ ok: true, items: l.map(function (n, i) { var d = n.charAt(n.length - 1) === '/'; return { n: d ? n.slice(0, -1) : n, d: d, s: d ? 0 : 734003200 / (i + 1), m: 1735689600000 + i * 3e8 }; }) });
  },
  openFile: function () { toast('En la TV, este archivo se abre con la app de Android adecuada.', 'android'); return 'ok'; },
  getNet: function () { return JSON.stringify({ type: 'wifi', ssid: 'Casa', level: 3 }); },
  getVolume: function () { return JSON.stringify({ cur: mockVol, max: 15 }); },
  setVolume: function (v) { mockVol = v; },
  openSettings: function () { toast('En la TV, aquí se abren los ajustes de Android.', 'android'); },
  getSysInfo: function () { return JSON.stringify({ maker: 'Smartlife', model: 'SL-TV49LDSMT', android: '4.4.4', sdk: 19, abi: 'armeabi-v7a', cores: 4, ramTotal: 1073741824, ramAvail: 402653184, heap: 96, uptime: 9240000 }); },
  power: function () { mockEvent('power', 'noroot', 300); },
  showKeyboard: function () {},
  findMedia: function () {
    var t = 1764000000000, l = [
      ['/mnt/usb_storage/USB_DISK0/Películas/Documental del océano.mp4', 'video'], ['/storage/emulated/0/Movies/Viaje a la costa.mp4', 'video'],
      ['/mnt/usb_storage/USB_DISK0/Concierto.mkv', 'video'], ['/storage/emulated/0/DCIM/Camera/Cumpleaños.mp4', 'video'],
      ['/mnt/usb_storage/USB_DISK0/Fotos/Playa 01.jpg', 'image'], ['/mnt/usb_storage/USB_DISK0/Fotos/Montaña.jpg', 'image'],
      ['/storage/emulated/0/Pictures/Atardecer.jpg', 'image'], ['/storage/emulated/0/DCIM/Camera/Familia.jpg', 'image'], ['/storage/emulated/0/Pictures/Lago.jpg', 'image'],
      ['/storage/emulated/0/Music/Amanecer.mp3', 'audio'], ['/storage/emulated/0/Music/Camino largo.mp3', 'audio'], ['/storage/emulated/0/Music/Luces de ciudad.mp3', 'audio']
    ];
    mockEvent('media', l.map(function (x, i) { return { p: x[0], k: x[1], n: baseName(x[0]), s: 4e7, m: t - i * 9e7 }; }), 300);
  },
  thumb: function (p) {
    var hues = ['#2563eb', '#0f766e', '#b45309', '#7c3aed', '#be123c', '#0e7490'];
    mockEvent('thumb', { p: p, d: mockSvg(320, 180, hues[p.length % hues.length], '', '<path d="M0 140 L90 90 L150 125 L220 70 L320 150 L320 180 L0 180Z" fill="rgba(0,0,0,.35)"/><circle cx="250" cy="45" r="18" fill="rgba(255,255,255,.5)"/>') }, 120);
  },
  storeData: function () {
    if (!mock._store) return '';
    return JSON.stringify({ repo: S.repos, sources: 3, time: mock._store, apps: MOCK_STORE.map(function (a, i) {
      return { p: a[0], n: a[1], s: a[2], c: [a[3]], f: a[0] === 'org.schabi.newpipe' ? 1 : 0, v: '2.' + i, vc: 10 + i, z: 3e6 + i * 7e5, a: '', i: mockSvg(96, 96, tintOf(a[0]), a[1].charAt(0)) };
    }) });
  },
  storeRefresh: function () {
    [10, 35, 70, 95].forEach(function (p, i) { mockEvent('store', { state: 'loading', pct: p }, 250 * (i + 1)); });
    setTimeout(function () { mock._store = Date.now(); OS.onEvent('store', JSON.stringify({ state: 'ready', count: MOCK_STORE.length })); }, 1300);
  },
  download: function (id) {
    mockDl[id] = 0;
    var tick = function () {
      if (mockDl[id] === -1) return;
      mockDl[id] += 20;
      if (mockDl[id] >= 100) { OS.onEvent('dl', JSON.stringify({ id: id, state: 'done', pct: 100, path: '/storage/emulated/0/Download/SmartLife/' + id + '.apk' })); toast('En la TV ahora se abre el instalador de Android.', 'download'); return; }
      OS.onEvent('dl', JSON.stringify({ id: id, state: 'progress', pct: mockDl[id] }));
      setTimeout(tick, 400);
    };
    setTimeout(tick, 300);
  },
  cancelDownload: function (id) { mockDl[id] = -1; mockEvent('dl', { id: id, state: 'error', msg: 'Descarga cancelada.' }, 50); },
  installApk: function () { toast('En la TV ahora se abre el instalador de Android.', 'download'); },
  findApks: function () { mockEvent('apks', [{ path: '/mnt/usb_storage/USB_DISK0/juego_cartas.apk', label: 'Juego de cartas', pkg: 'org.cards.game', ver: '1.4', size: 8400000 }], 500); },
  browserShow: function () {}, browserHide: function () {}, browserGo: function () {}, browserCmd: function () {}, browserFocus: function () {}, browserClose: function () {}, browserConfig: function () {},
  tvApps: function () { return JSON.stringify([{ pkg: 'com.mstar.tv.tvplayer.ui', cls: 'com.mstar.tv.tvplayer.ui.RootActivity', app: 'TV', label: 'RootActivity', score: 17 }, { pkg: 'com.mstar.tv.tvplayer.ui', cls: 'com.mstar.tv.tvplayer.ui.SourceListActivity', app: 'TV', label: 'Fuente de entrada', score: 15 }]); },
  openTv: function () { toast('En la TV, aquí se abre la app de TV del fabricante.', 'tv'); return 'ok:TV'; },
  launchActivity: function () { toast('En la TV, aquí se abre la entrada asignada.', 'tv'); return 'ok'; },
  fetchText: function (id) {
    var t = ['His Girl Friday', 'Charlie Chaplin Festival', 'My Favorite Brunette', 'Royal Wedding', 'McLintock!', 'Scarlet Street', 'Penny Serenade', 'Road to Bali'];
    mockEvent('fetch', { id: id, ok: true, text: JSON.stringify({ response: { docs: t.map(function (x, i) { return { identifier: 'demo_' + i, title: x, year: 1938 + i * 3 }; }) } }) }, 300);
  },
  proxyUrl: function (u) { return u; },
  freeForApp: function () {},
  openUrlWith: function () { toast('En la TV, aquí se abre Firefox.', 'browser'); return 'ok'; },
  injectKey: function (k) { toast(k === 178 ? 'En la TV, aquí aparece su menú de fuentes.' : 'En la TV, aquí se pulsa la tecla TV.', 'tv'); },
  hasBundled: function (f) { return f === 'firefox-68.apk' ? 'no' : 'yes'; },
  installBundled: function () { toast('En la TV ahora se abre el instalador de Android.', 'download'); },
  deleteFile: function () { return 'ok'; }
};
var SL = native || mock;
function call(name) {
  var fn = SL[name];
  if (typeof fn !== 'function') return null;
  try { return fn.apply(SL, Array.prototype.slice.call(arguments, 1)); } catch (e) { return null; }
}

/* =========================================================
   Datos de la TV
   ========================================================= */
var mediaSig = '';
var AAPPS = [], AMAP = {}, MEDIA = null, STORE = null, INSTALLED = {}, DL = {}, APKS = null, STORAGES = null;
var NET = { type: 'none' }, VOL = { cur: 0, max: 15 };
function storages(force) { if (!STORAGES || force) STORAGES = J(call('getStorages')) || []; return STORAGES; }
function loadApps() {
  AAPPS = (J(call('getApps')) || []).sort(function (a, b) { return a.label.toLowerCase() < b.label.toLowerCase() ? -1 : 1; });
  AMAP = {};
  AAPPS.forEach(function (a) { AMAP['and:' + a.pkg + '/' + a.cls] = a; });
  INSTALLED = J(call('installedVersions')) || {};
  var keys = AAPPS.map(function (a) { return 'and:' + a.pkg + '/' + a.cls; });
  var SKY = ['free.rm.skytube.tv', 'free.rm.skytube.oss', 'free.rm.skytube.extra'];
  S.skyDone = S.skyDone || {};
  if (S.dock) AAPPS.forEach(function (a) {
    var k = 'and:' + a.pkg + '/' + a.cls;
    if (SKY.indexOf(a.pkg) >= 0 && !S.skyDone[k]) { S.skyDone[k] = 1; if (S.dock.indexOf(k) < 0) S.dock.unshift(k); }
  });
  if (!S.dock) {
    S.dock = ['st:youtube', 'st:netflix', 'st:disney', 'st:crunchyroll', 'sys:browser', 'sys:store', 'sys:media'].concat(keys.slice(0, 10)).concat(['sys:settings']);
    S.known = keys;
  } else {
    // apps recién instaladas: se añaden al final de la fila de Inicio
    var known = S.known || [];
    keys.forEach(function (k) { if (known.indexOf(k) < 0 && S.dock.indexOf(k) < 0) S.dock.push(k); });
    S.known = keys;
  }
  saveS();
}

/* iconos de apps de Android: carga diferida, de a pocos */
var ICO = {}, icoQ = [], icoBusy = false;
function loadIcons(root) {
  $$('[data-ico]', root).forEach(function (el) {
    var k = el.getAttribute('data-ico');
    if (ICO[k] !== undefined) applyIcon(el, ICO[k]); else icoQ.push(el);
  });
  if (!icoBusy) pumpIcons();
}
function applyIcon(el, v) {
  if (!v) return;
  if (el.tagName === 'IMG') el.src = v.i;
  var card = closest(el, 'card');
  if (card && card.getAttribute('data-tint') === '1' && v.c) card.style.backgroundColor = v.c;
}
function pumpIcons() {
  icoBusy = icoQ.length > 0;
  if (!icoBusy) return;
  for (var n = 0; n < 6 && icoQ.length; n++) {
    var el = icoQ.shift(), k = el.getAttribute('data-ico');
    if (ICO[k] === undefined) { var p = k.split('|'); ICO[k] = J(call('getAppIcon', p[0], p[1])) || null; }
    applyIcon(el, ICO[k]);
  }
  setTimeout(pumpIcons, 24);
}

/* miniaturas de fotos y vídeos (las genera Android en segundo plano) */
var THUMB = {}, thumbOrder = [], thumbWait = {};
function loadThumbs(root) {
  $$('[data-thumb]', root).forEach(function (el) {
    var p = el.getAttribute('data-thumb');
    if (THUMB[p]) { el.style.backgroundImage = 'url("' + THUMB[p] + '")'; return; }
    if (!thumbWait[p]) { thumbWait[p] = true; call('thumb', p, kindOf(p)); }
  });
}
function gotThumb(p, d) {
  delete thumbWait[p];
  if (!d) return;
  THUMB[p] = d;
  thumbOrder.push(p);
  if (thumbOrder.length > 90) delete THUMB[thumbOrder.shift()];
  $$('[data-thumb]').forEach(function (el) { if (el.getAttribute('data-thumb') === p) el.style.backgroundImage = 'url("' + d + '")'; });
}

/* =========================================================
   Entradas: apps del sistema, apps de Android, accesos
   ========================================================= */
var SYS = {
  browser: { n: 'Navegador', i: 'browser', c: '#1e4fd8', run: function () { if (useFirefox()) openFirefox(''); else go('browser'); } },
  store: { n: 'Tienda', i: 'store', c: '#6d28d9', run: function () { go('store'); } },
  media: { n: 'Multimedia', i: 'media', c: '#c2410c', run: function () { go('media'); } },
  apps: { n: 'Aplicaciones', i: 'apps', c: '#0f766e', run: function () { go('apps'); } },
  settings: { n: 'Ajustes', i: 'settings', c: '#3f4a5c', run: function () { go('settings'); } },
  search: { n: 'Buscar', i: 'search', c: '#334155', run: function () { go('search'); } },
  sources: { n: 'Fuentes', i: 'apps', c: '#0f766e', run: function () { openSource('sources'); } },
  tv: { n: 'TV / Cable', i: 'tv', c: '#0e7490', run: function () { openSource('tv'); } },
  hdmi1: { n: 'HDMI 1', i: 'hdmi', c: '#1e3a8a', run: function () { openSource('hdmi1'); } },
  hdmi2: { n: 'HDMI 2', i: 'hdmi', c: '#312e81', run: function () { openSource('hdmi2'); } },
  hdmi3: { n: 'HDMI 3', i: 'hdmi', c: '#4c1d95', run: function () { openSource('hdmi3'); } },
  av: { n: 'AV', i: 'av', c: '#7c2d12', run: function () { openSource('av'); } },
  youtube: { n: 'YouTube', i: 'play', c: '#dc2626', run: function () { go('browser', { url: YT_TV }); } }
};
var YT_TV = 'https://www.youtube.com/tv';
var STREAM = [
  { id: 'youtube', n: 'YouTube', u: YT_TV, c: '#dc2626', s: 'Versión para TV: pantalla completa y se maneja con el mando.' },
  { id: 'netflix', n: 'Netflix', u: 'https://www.netflix.com/browse', c: '#991b1b', s: 'Se abre la web oficial de Netflix.' },
  { id: 'disney', n: 'Disney+', u: 'https://www.disneyplus.com/', c: '#1e40af', s: 'Se abre la web oficial de Disney+.' },
  { id: 'crunchyroll', n: 'Crunchyroll', u: 'https://www.crunchyroll.com/', c: '#ea580c', s: 'Se abre la web oficial de Crunchyroll.' }
];
function streamById(id) { for (var i = 0; i < STREAM.length; i++) if (STREAM[i].id === id) return STREAM[i]; return null; }
/* emblema propio para cada plataforma: disco claro con la inicial en su color (no es el logotipo oficial) */
function streamLetter(x) { return '<span class="em" style="color:' + x.c + '">' + esc(x.n.charAt(0)) + '</span>'; }
function openStream(x) { addRecent({ k: 'st:' + x.id, t: x.n }); go('browser', { url: x.u }); }
function streamDialog(x) {
  var key = 'st:' + x.id, inDock = S.dock.indexOf(key) >= 0;
  dialog('<div class="hd"><span class="ph-ic logo" style="' + logoBg(x.c) + '">' + streamLetter(x) + '</span><div><h3>' + esc(x.n) + '</h3><div class="meta">Streaming · ' + esc(domain(x.u)) + '</div></div></div><p>' + esc(x.s) + '</p>',
    [{ l: 'Abrir', i: 'play', pri: true, fn: function () { openStream(x); } },
     inDock ? { l: 'Quitar de Inicio', i: 'minus', fn: function () { S.dock.splice(S.dock.indexOf(key), 1); saveS(); homeDirty = true; toast(x.n + ' quitada de Inicio.', 'check'); } }
            : { l: 'Añadir a Inicio', i: 'plus', fn: function () { S.dock.unshift(key); saveS(); homeDirty = true; toast(x.n + ' añadida a Inicio.', 'check'); } },
     { l: 'Cerrar', i: 'close' }]);
}
function streamCard(x) {
  return '<button class="f card c-store" data-key="st:' + x.id + '" data-c="' + act(function () { streamDialog(x); }) + '"><span class="ph-ic logo" style="' + logoBg(x.c) + '">' + streamLetter(x) + '</span>' +
    '<span class="tx"><b>' + esc(x.n) + '</b><span>' + esc(x.s) + '</span><em class="ok">' + (S.dock.indexOf('st:' + x.id) >= 0 ? 'En Inicio' : 'Gratis · web') + '</em></span></button>';
}
function isTvSite(u) { return /^https?:\/\/(www\.|m\.)?youtube\.com\/tv/i.test(u || ''); }
function ytTv(u) {
  var m = /^https?:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)(\/[^?#]*)?(\?[^#]*)?/i.exec(u || '');
  if (!m || isTvSite(u)) return u;
  var id = /[?&]v=([\w-]{6,})/.exec(m[4] || '') || (m[2].toLowerCase() === 'youtu.be' ? /^\/([\w-]{6,})/.exec(m[3] || '') : null);
  return YT_TV + (id ? '#/watch?v=' + id[1] : '');
}
var INPUTS = ['tv', 'hdmi1', 'hdmi2', 'hdmi3', 'av'];
var INPUT_ROW = ['sources', 'tv', 'hdmi1', 'hdmi2', 'hdmi3', 'av'];
/* Abre una entrada: la pantalla que la persona asignó, o la app de TV del fabricante. */
function openSource(kind) {
  closePop();
  var a = S.inputs[kind], name = SYS[kind].n;
  if (a && call('launchActivity', a.pkg, a.cls) === 'ok') { addRecent({ k: 'sys:' + kind, t: name }); return; }
  addRecent({ k: 'sys:' + kind, t: name });
  if (kind === 'sources') { sourceMenu(); return; }
  if (kind !== 'tv') {
    // HDMI y AV: el menú de fuentes propio de la TV es lo que mejor funciona en Android 4.4
    sourceMenu();
    toast('Elige ' + name + ' en el menú de fuentes de la TV. Si no aparece, asígnala en Ajustes → Entradas de TV.', 'tv');
    return;
  }
  var r = String(call('openTv', kind) || 'none');
  if (r.indexOf('ok') === 0) return;
  call('injectKey', 170); // tecla «TV» del mando
  setTimeout(sourceMenu, 700);
  toast('Abriendo la TV… Si no aparece, asigna la app en Ajustes → Entradas de TV.', 'tv');
}
/* Abre el menú de entradas de la propia TV, como el botón Fuente / Input del mando. */
function sourceMenu() { call('injectKey', 178); }
function entry(key) {
  if (key.indexOf('st:') === 0) {
    var x = streamById(key.slice(3));
    if (!x) return null;
    return { key: key, name: x.n, color: x.c, art: streamLetter(x), label: true, run: function () { openStream(x); } };
  }
  if (key.indexOf('sys:') === 0) {
    var s = SYS[key.slice(4)];
    if (!s) return null;
    return { key: key, name: s.n, color: s.c, art: ic(s.i), run: s.run };
  }
  var a = AMAP[key];
  if (!a) return null;
  return { key: key, name: a.label, pkg: a.pkg, color: null, ico: a.pkg + '|' + a.cls, run: function () { launch(key); } };
}
function launch(key) {
  var a = AMAP[key];
  if (!a) return;
  closePop();
  if (call('launchApp', a.pkg, a.cls) !== 'ok') { toast('No se pudo abrir ' + a.label + '.', 'info'); return; }
  S.counts[key] = (S.counts[key] || 0) + 1;
  addRecent({ k: key, t: a.label });
}
function addRecent(r) {
  r.ts = Date.now();
  S.recents = S.recents.filter(function (x) { return x.k !== r.k; });
  S.recents.unshift(r);
  if (S.recents.length > 12) S.recents.length = 12;
  saveS();
  homeDirty = true;
}

/* =========================================================
   Foco y mando a distancia
   ========================================================= */
var F = { cur: null, zone: 'page' };
var page = null, popEl = null, modalEl = null, playerOpen = false, moving = null, Z = 1;

function scopeEl() {
  if (modalEl) return modalEl;
  if (popEl) return popEl;
  if (playerOpen) return $('#player');
  if (F.zone === 'rail') return $('#rail');
  return page ? page.el : null;
}
function isVis(e) { if (!e.offsetParent) return false; var r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }
function focusables(sc) { return sc ? $$('.f', sc).filter(function (e) { return !e.disabled && isVis(e); }) : []; }
function setFocus(e, quiet) {
  var prev = F.cur;
  if (prev && prev !== e) { prev.classList.remove('focus'); if (prev._onb) prev._onb(prev); }
  F.cur = e || null;
  if (!e) return;
  e.classList.add('focus');
  var sc = scopeEl();
  if (sc && sc.contains(e)) sc._last = e;
  var t = closest(e, 'hs');
  if (t) t._last = e;
  if (!quiet) reveal(e);
  if (e._onf) e._onf(e);
}
function focusScope(prefer) {
  var sc = scopeEl(), l = focusables(sc);
  var t = (prefer && l.indexOf(prefer) >= 0) ? prefer : (sc && sc._last && l.indexOf(sc._last) >= 0 ? sc._last : l[0]);
  setFocus(t || null);
}
function gap(a1, a2, b1, b2) { return a2 < b1 ? b1 - a2 : (b2 < a1 ? a1 - b2 : 0); }
function navigate(dir) {
  hoverLock = true;
  if (moving) { moveCard(dir); return; }
  var sc = scopeEl(), l = focusables(sc);
  if (!F.cur || l.indexOf(F.cur) < 0) { focusScope(); return; }
  var c = F.cur.getBoundingClientRect(), cx = (c.left + c.right) / 2, cy = (c.top + c.bottom) / 2, best = null, bs = 1e9;
  for (var i = 0; i < l.length; i++) {
    var e = l[i];
    if (e === F.cur) continue;
    var r = e.getBoundingClientRect(), rx = (r.left + r.right) / 2, ry = (r.top + r.bottom) / 2, p, o, d;
    if (dir === 'r') { if (rx <= cx + 1) continue; p = Math.max(0, r.left - c.right); o = gap(r.top, r.bottom, c.top, c.bottom); d = Math.abs(ry - cy); }
    else if (dir === 'l') { if (rx >= cx - 1) continue; p = Math.max(0, c.left - r.right); o = gap(r.top, r.bottom, c.top, c.bottom); d = Math.abs(ry - cy); }
    else if (dir === 'd') { if (ry <= cy + 1) continue; p = Math.max(0, r.top - c.bottom); o = gap(r.left, r.right, c.left, c.right); d = Math.abs(rx - cx); }
    else { if (ry >= cy - 1) continue; p = Math.max(0, c.top - r.bottom); o = gap(r.left, r.right, c.left, c.right); d = Math.abs(rx - cx); }
    var s = p + o * 2.5 + d * 0.08;
    if ((dir === 'u' || dir === 'd') && o > 0) s += 400; // prefiere lo que está justo encima o debajo
    if (s < bs) { bs = s; best = e; }
  }
  if (best) {
    // al cambiar de fila, volver a la tarjeta que se usó la última vez en esa fila
    var t = closest(best, 'hs');
    if (t && t !== closest(F.cur, 'hs') && (dir === 'u' || dir === 'd') && t._last && t.contains(t._last) && isVis(t._last)) best = t._last;
    setFocus(best);
  } else edge(dir);
}
function edge(dir) {
  if (modalEl || popEl || playerOpen) return;
  if (F.zone === 'page' && dir === 'u') setZone('rail');
  else if (F.zone === 'rail' && dir === 'd') setZone('page');
}
function setZone(z, prefer) {
  F.zone = z;
  $('#rail').classList.toggle('open', z === 'rail');
  if (z === 'rail') focusScope(prefer || $('.ri.cur'));
  else focusScope(prefer);
  syncBrowser();
}
/* desplaza filas y páginas para que lo seleccionado siempre se vea */
/* posición de un elemento dentro de la pantalla lógica de 1280×720, teniendo en cuenta filas desplazadas */
function posIn(e) {
  var x = 0, y = 0, os = $('#os'), n = e;
  while (n && n !== os) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
  n = e.parentNode;
  while (n && n !== os) { if (n._x) x -= n._x; if (n._y) y -= n._y; n = n.parentNode; }
  var pg = $('#pages'), k = S.scale || 1;
  if (pg.contains(e) && k !== 1) { x = x * k; y = 76 + (y - 76) * k; }
  return { x: x, y: y };
}
function offsetIn(e, anc) { var y = 0; while (e && e !== anc) { y += e.offsetTop; e = e.offsetParent; } return y; }
function reveal(e) {
  var t = closest(e, 'hs');
  if (t) {
    var vp = t.parentNode, view = vp.clientWidth - 48 - 48, x = e.offsetLeft, w = e.offsetWidth, cur = t._x || 0;
    if (x < cur) cur = x; else if (x + w > cur + view) cur = x + w - view;
    cur = clamp(cur, 0, Math.max(0, t.scrollWidth - view));
    if (cur !== t._x) { t._x = cur; setTf(t, 'translateX(' + (-cur) + 'px)'); }
  }
  var v = closest(e, 'vs');
  if (v) {
    var vh = v.parentNode.clientHeight, y, row = closest(e, 'row');
    if (v._snap) y = row && +row.getAttribute('data-i') > 0 ? row.offsetTop - 30 : 0;
    else {
      var top = offsetIn(e, v), hh = e.offsetHeight;
      y = v._y || 0;
      if (top - y < 110) y = top - 110;
      else if (top + hh - y > vh - 50) y = top + hh - vh + 50;
    }
    y = clamp(y, 0, Math.max(0, v.offsetHeight - vh));
    if (y !== v._y) { v._y = y; setTf(v, 'translateY(' + (-y) + 'px)'); }
  } else if (!t && e.scrollIntoViewIfNeeded) e.scrollIntoViewIfNeeded(false);
}
function isTyping() { var a = D.activeElement; return !!(a && a.tagName === 'INPUT'); }
function ok() {
  var e = F.cur;
  if (moving) { endMove(); return; }
  if (!e) { focusScope(); return; }
  if (e.tagName === 'INPUT') { e.focus(); call('showKeyboard'); return; }
  if (playerOpen) osdShow();
  if (!S.fast && e.classList.contains('card')) { e.classList.add('press'); setTimeout(function () { e.classList.remove('press'); }, 220); }
  e.click();
}
function back() {
  if (isTyping()) { D.activeElement.blur(); return; }
  if (moving) { endMove(); return; }
  if (modalEl) { closeModal(); return; }
  if (popEl) { closePop(); return; }
  if (playerOpen) { closePlayer(); return; }
  if (F.zone === 'rail') { setZone('page'); return; }
  if (page && page.onBack && page.onBack()) return;
  if (page && page.id !== 'home') go('home');
  else {
    var v = $('.vs', page.el);
    if (v && v._y) { focusScope($('.heroCta', page.el)); }
  }
}

var okDown = false, okLong = false, lastNav = 0;
D.addEventListener('keydown', function (e) {
  var k = e.keyCode;
  if (playerOpen) osdShow();
  if (isTyping()) {
    var a = D.activeElement;
    if (k === 27) { a.blur(); e.preventDefault(); return; }
    if (k === 13) { if (a._enter) a._enter(a.value); a.blur(); e.preventDefault(); return; }
    if (k === 38 || k === 40) a.blur(); else return;
  }
  var dir = { 37: 'l', 38: 'u', 39: 'r', 40: 'd' }[k];
  if (dir) {
    e.preventDefault();
    var now = Date.now();
    if (e.repeat && now - lastNav < 85) return;
    lastNav = now;
    navigate(dir);
    return;
  }
  if (k === 13) {
    e.preventDefault();
    if (e.repeat || okDown) { if (!okLong) { okLong = true; openOptions(F.cur); } return; }
    okDown = true;
    return;
  }
  if (k === 27 || k === 8) { back(); e.preventDefault(); return; }
  if (k === 93 || k === 77) { openOptions(F.cur); e.preventDefault(); return; }
  if (k === 36) { go('home'); e.preventDefault(); }
}, true);
D.addEventListener('keyup', function (e) {
  if (e.keyCode !== 13) return;
  var wasLong = okLong, wasDown = okDown;
  okDown = false; okLong = false;
  if (wasDown && !wasLong && !isTyping()) ok();
}, true);
/* también con ratón o mando con puntero */
D.addEventListener('mousedown', function (e) {
  var t = e.target;
  if (modalEl && !modalEl.contains(t)) return;
  if (popEl && !popEl.contains(t)) closePop();
  if ($('#rail').contains(t)) F.zone = 'rail'; else if (!modalEl && !popEl && !playerOpen) F.zone = 'page';
  var f = closest(t, 'f');
  if (f) setFocus(f, true);
}, true);
var hoverTm = 0, hoverLock = false, mouseX = -1, mouseY = -1;
D.addEventListener('mousemove', function (e) {
  if (e.clientX !== mouseX || e.clientY !== mouseY) { mouseX = e.clientX; mouseY = e.clientY; hoverLock = false; }
}, true);
D.addEventListener('mouseover', function (e) {
  var f = closest(e.target, 'f');
  if (hoverLock || !f || f === F.cur || modalEl && !modalEl.contains(f) || popEl && !popEl.contains(f)) return;
  var now = Date.now();
  if (now - hoverTm < 40) return;
  hoverTm = now;
  if ($('#rail').contains(f)) { if (F.zone !== 'rail') { F.zone = 'rail'; $('#rail').classList.add('open'); } }
  else if (!modalEl && !popEl && !playerOpen && F.zone !== 'page') { F.zone = 'page'; $('#rail').classList.remove('open'); syncBrowser(); }
  setFocus(f, true);
}, true);
D.addEventListener('mouseout', function (e) {
  if (F.zone === 'rail' && !$('#rail').contains(e.relatedTarget)) { F.zone = 'page'; $('#rail').classList.remove('open'); syncBrowser(); }
}, true);
var wheelTm = 0;
function onWheel(e) {
  var now = Date.now();
  e.preventDefault();
  if (now - wheelTm < 110) return;
  wheelTm = now;
  var dy = e.wheelDeltaY != null ? -e.wheelDeltaY : e.deltaY, dx = e.wheelDeltaX != null ? -e.wheelDeltaX : e.deltaX;
  // rueda = arriba/abajo; con Mayús o rueda horizontal = izquierda/derecha dentro de una fila
  if (Math.abs(dx) > Math.abs(dy) || (closest(e.target, 'vp') && e.shiftKey)) navigate((dx || dy) > 0 ? 'r' : 'l');
  else if (dy) navigate(dy > 0 ? 'd' : 'u');
}
// el WebView de Android 4.4 usa «mousewheel»; los navegadores nuevos, «wheel» (el intervalo evita contar dos veces)
D.addEventListener('mousewheel', onWheel, false);
D.addEventListener('wheel', onWheel, false);
D.addEventListener('contextmenu', function (e) { var f = closest(e.target, 'f'); if (f) { e.preventDefault(); setFocus(f, true); openOptions(f); } });

/* =========================================================
   Páginas
   ========================================================= */
var PAGES = {}, homeDirty = false;
var RAIL = [['search', 'Buscar', 'search'], ['home', 'Inicio', 'home'], ['movies', 'Películas', 'video'], ['tv', 'TV', 'tv'], ['apps', 'Apps', 'apps'], ['store', 'Tienda', 'store'], ['files', 'Archivos', 'folder'],
  ['browser', 'Web', 'browser'], ['media', 'Galería', 'media'], ['settings', 'Ajustes', 'settings']];
function go(id, opt) {
  var p = PAGES[id];
  if (!p) return;
  closePop();
  if (page === p) { if (p.onShow) p.onShow(opt); setZone('page'); return; }
  var old = page;
  if (old) {
    if (old.onHide) old.onHide();
    old.el.hidden = true;
  }
  page = p;
  if (!p.el) {
    p.el = h('div', 'page');
    p.el.id = 'p-' + id;
    $('#pages').appendChild(p.el);
    p.build();
  }
  p.el.hidden = false;
  if (S.anim && !S.fast) { p.el.classList.add('fx'); p.el.classList.add('leave'); p.el.offsetWidth; p.el.classList.remove('leave'); }
  if (p.onShow) p.onShow(opt);
  $$('.ri[data-p]').forEach(function (r) { r.classList.toggle('cur', r.getAttribute('data-p') === id); });
  $('#os').classList.toggle('still', id === 'browser' || playerOpen);
  F.zone = 'page';
  $('#rail').classList.remove('open');
  focusScope(p.first ? p.first() : null);
  syncBrowser();
}

/* ---------- tarjetas ---------- */
var ACT = [];
function act(fn) { ACT.push(fn); return ACT.length - 1; }
function bindCards(root) {
  root.onclick = function (e) {
    var f = closest(e.target, 'f');
    if (f && f.getAttribute('data-c') !== null && root.contains(f)) { var fn = ACT[+f.getAttribute('data-c')]; if (fn) fn(f); }
  };
}
/* colores derivados para los degradados de los logos */
function shade(hex, f) {
  var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  function m(v) { return Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)); }
  return 'rgb(' + m(r) + ',' + m(g) + ',' + m(b) + ')';
}
function logoBg(c) { return 'background-color:' + c + ';background-image:linear-gradient(135deg,' + shade(c, 0.32) + ' 0%,' + c + ' 52%,' + shade(c, -0.38) + ' 100%)'; }
function appCard(key, extra) {
  var en = entry(key);
  if (!en) return '';
  var inner = en.ico ? '<img data-ico="' + esc(en.ico) + '" alt="">'
    : '<span class="lg-ring"></span><span class="lg-ring r2"></span><span class="lg-em">' + en.art + '</span>' + (en.label ? '<span class="lg-nm">' + esc(en.name) + '</span>' : '');
  return '<button class="f card c-app' + (en.ico ? '' : ' logo') + '" data-tint="' + (en.ico ? '1' : '0') + '" data-key="' + esc(key) + '" data-m="app" data-c="' + act(function () { en.run(); }) + '"' +
    ' style="' + (en.ico ? 'background-color:' + (en.color || '#2a2f40') : logoBg(en.color || '#334155')) + '"><span class="mv" style="left:-36px">' + ic('back') + '</span>' + inner +
    '<span class="mv" style="right:-36px">' + ic('fwd') + '</span>' + (extra || (en.label ? '' : '<span class="tl">' + esc(en.name) + '</span>')) + '</button>';
}
function bigCard(opt) {
  var bg = opt.thumb ? ' data-thumb="' + esc(opt.thumb) + '"' : '';
  return '<button class="f card c-big" data-c="' + act(opt.run) + '"' + (opt.menu ? ' data-m="' + opt.menu + '" data-key="' + esc(opt.key) + '"' : '') +
    ' style="background-color:' + (opt.color || '#1e2230') + '"><span class="pic"' + bg + (opt.img ? ' style="background-image:url(&quot;' + esc(opt.img) + '&quot;)"' : '') + '></span>' +
    (opt.art ? '<span style="position:absolute;left:0;right:0;top:34px;display:flex;justify-content:center;color:#fff">' + opt.art + '</span>' : '') +
    (opt.badge ? '<span class="badge">' + opt.badge + '</span>' : '') +
    '<span class="cap">' + esc(opt.title) + (opt.sub ? '<small>' + esc(opt.sub) + '</small>' : '') + '</span></button>';
}
function riseIn(root) {
  var groups = $$('.hs', root);
  if (!groups.length) groups = [root];
  var all = [];
  groups.forEach(function (g, gi) {
    $$('.card', g).slice(0, 9).forEach(function (c, i) { c.style.webkitAnimationDelay = c.style.animationDelay = (gi * 70 + i * 45) + 'ms'; c.classList.add('rise'); all.push(c); });
  });
  setTimeout(function () { all.forEach(function (c) { c.classList.remove('rise'); c.style.webkitAnimationDelay = c.style.animationDelay = ''; }); }, 1400);
}
function rowHtml(i, title, cards, sub, names) {
  if (!cards) return '';
  return '<div class="row" data-i="' + i + '"><h3>' + esc(title) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</h3>' +
    '<div class="vp"' + (names ? ' style="height:150px"' : '') + '><div class="hs">' + cards + '</div>' + (names ? '<span class="appname"></span>' : '') + '</div></div>';
}
function afterRows(root, rise) {
  bindCards(root);
  if (rise && S.anim && !S.lite && !S.fast) riseIn(root);
  loadIcons(root);
  loadThumbs(root);
  // nombre de la app bajo la tarjeta seleccionada, como en las TV
  $$('.c-app', root).forEach(function (c) {
    var lab = $('.appname', c.parentNode.parentNode);
    if (!lab) return;
    c._onf = function () {
      var en = entry(c.getAttribute('data-key'));
      lab.textContent = en ? en.name : '';
      lab.style.left = (48 + c.offsetLeft - (c.parentNode._x || 0)) + 'px';
      lab.style.width = c.offsetWidth + 'px';
      lab.style.textAlign = 'center';
      lab.classList.add('on');
    };
    c._onb = function () { lab.classList.remove('on'); };
  });
}

/* =========================================================
   Inicio
   ========================================================= */
var heroTimer = null, heroIdx = 0, heroSlides = [], homeTab = 'para';
PAGES.home = {
  id: 'home',
  build: function () {
    var el = this.el;
    el.innerHTML = '<div class="vs"><div class="hero"><div class="slides"></div><button class="f btn pri heroCta"></button><div class="dots"></div></div>' +
      '<div class="tabs"><button class="f tab" data-t="para">Para ti</button><button class="f tab" data-t="apps">Aplicaciones</button><button class="f tab" data-t="media">Multimedia</button></div>' +
      '<div class="rows"></div></div>';
    $('.vs', el)._snap = true;
    $('.heroCta', el).onclick = function () { var s = heroSlides[heroIdx]; if (s) s.run(); };
    $$('.tab', el).forEach(function (t) {
      t.onclick = function () { setTab(t.getAttribute('data-t')); };
      t._onf = function () { clearTimeout(t._tm); t._tm = setTimeout(function () { if (F.cur === t) setTab(t.getAttribute('data-t'), true); }, 260); };
    });
    renderHome();
  },
  first: function () { return $('.heroCta', this.el) || $('.row .card', this.el); },
  onShow: function () { if (homeDirty) renderHome(true); startHero(); },
  onHide: function () { clearInterval(heroTimer); }
};
function setTab(t, keepFocus) {
  if (homeTab === t) return;
  homeTab = t;
  renderRows();
  if (!keepFocus) focusScope($('.row .card', PAGES.home.el));
}
function renderHome(keep) {
  homeDirty = false;
  buildHero();
  renderRows(keep);
}
function skyKey() { for (var i = 0; i < AAPPS.length; i++) if (AAPPS[i].pkg.indexOf('free.rm.skytube') === 0) return 'and:' + AAPPS[i].pkg + '/' + AAPPS[i].cls; return null; }
function wlTime() {
  var d = new Date(), hh = d.getHours(), mm = pad2(d.getMinutes());
  return S.h24 ? pad2(hh) + ':' + mm : ((hh % 12) || 12) + ':' + mm;
}
function buildHero() {
  var el = PAGES.home.el, d = new Date(), hr = d.getHours();
  var greet = hr < 6 ? 'Buenas noches' : hr < 13 ? 'Buenos días' : hr < 20 ? 'Buenas tardes' : 'Buenas noches';
  var qs = [
    ['TV / Cable', 'tv', '#0e7490', function () { openSource('tv'); }],
    ['YouTube', 'play', '#dc2626', function () { var k = skyKey(); if (k) launch(k); else openStream(streamById('youtube')); }],
    ['Navegador', 'browser', '#2563eb', function () { SYS.browser.run(); }],
    ['Tienda', 'store', '#7c3aed', function () { go('store'); }]
  ];
  heroSlides = [];
  var box = $('.hero', el);
  box.innerHTML = '<div class="wl"><div class="wl-t"><div class="wl-g">' + greet + '</div><div class="wl-c">' + wlTime() + '</div>' +
    '<div class="wl-d">' + DAYS[d.getDay()].charAt(0).toUpperCase() + DAYS[d.getDay()].slice(1) + ', ' + d.getDate() + ' de ' + MONTHS[d.getMonth()] + '</div></div><div class="wl-q">' +
    qs.map(function (q, i) { return '<button class="f qa' + (i === 0 ? ' heroCta' : '') + '" data-c="' + act(q[3]) + '" style="' + logoBg(q[2]) + '">' + ic(q[1]) + '<span>' + q[0] + '</span></button>'; }).join('') +
    '</div></div>';
  bindCards(box);
  startHero();
}
function buildHeroOld() {
  var el = PAGES.home.el, hr = new Date().getHours();
  var greet = hr < 6 ? 'Buenas noches' : hr < 13 ? 'Buenos días' : hr < 20 ? 'Buenas tardes' : 'Buenas noches';
  heroSlides = [{ kick: 'SmartLife OS', title: greet, text: 'Todas tus apps, la web y tus vídeos del USB en un solo lugar.', bg: 'linear-gradient(120deg, #1b2a66 0%, #3b2a7a 55%, #0c0e14 100%)', art: ic('tv'), cta: 'Ver aplicaciones', run: function () { go('apps'); } }];
  var last = null;
  S.recents.forEach(function (r) { if (!last && r.k.indexOf('and:') === 0 && AMAP[r.k]) last = r; });
  if (last) {
    var a = AMAP[last.k];
    heroSlides.push({ kick: 'Continuar', title: a.label, text: 'La abriste ' + ago(last.ts) + '.', bg: 'linear-gradient(120deg, #0f3d3a 0%, #145a52 50%, #0c0e14 100%)',
      art: '<img data-ico="' + esc(a.pkg + '|' + a.cls) + '" alt="">', cta: 'Abrir ' + a.label, run: function () { launch(last.k); } });
  }
  heroSlides.push({ kick: 'Tienda', title: 'Descarga aplicaciones', text: 'Apps gratuitas y compatibles con tu TV, listas para instalar.', bg: 'linear-gradient(120deg, #4c1d95 0%, #7e22ce 50%, #0c0e14 100%)', art: ic('store'), cta: 'Ir a la Tienda', run: function () { go('store'); } });
  var photo = null;
  (MEDIA || []).forEach(function (m) { if (!photo && m.k === 'image') photo = m; });
  if (photo) heroSlides.push({ kick: 'Tus recuerdos', title: baseName(photo.p).replace(/\.[^.]+$/, ''), text: 'Fotos y vídeos de la TV y de tus USB.', thumb: photo.p, bg: '#111', cta: 'Ver fotos', run: function () { openPlayer(MEDIA.filter(function (m) { return m.k === 'image'; }), 0); } });
  heroSlides.push({ kick: 'Navegador', title: 'Internet en grande', text: 'Navega a pantalla completa y muévete por las páginas con el mando.', bg: 'linear-gradient(120deg, #0c3a6b 0%, #1d4ed8 50%, #0c0e14 100%)', art: ic('browser'), cta: 'Abrir el navegador', run: function () { go('browser'); } });
  var html = '', dots = '';
  heroSlides.forEach(function (s, i) {
    html += '<div class="slide' + (i === 0 ? ' on' : '') + (s.thumb ? ' photo' : '') + '" style="background:' + s.bg + '"' + (s.thumb ? ' data-thumb="' + esc(s.thumb) + '"' : '') + '>' +
      (s.art ? '<div class="art"><span class="orb"></span><span class="orb2"></span>' + s.art + '</div>' : '') + '<div class="shade"></div>' +
      '<div class="txt"><div class="kick">' + esc(s.kick) + '</div><h2>' + esc(s.title) + '</h2><p>' + esc(s.text) + '</p></div></div>';
    dots += '<span' + (i === 0 ? ' class="on"' : '') + '></span>';
  });
  $('.slides', el).innerHTML = html;
  $('.dots', el).innerHTML = dots;
  loadIcons($('.slides', el));
  loadThumbs($('.slides', el));
  heroIdx = 0;
  $('.heroCta', el).innerHTML = ic('play') + '<span>' + esc(heroSlides[0].cta) + '</span>';
  startHero();
}
function startHero() {
  clearInterval(heroTimer);
  heroTimer = setInterval(function () { var c = $('.wl-c'); if (c && page === PAGES.home) c.textContent = wlTime(); }, 20000);
  return;
  heroTimer = setInterval(function () {
    if (page !== PAGES.home || playerOpen || modalEl) return;
    if (S.fast) return;
    showSlide((heroIdx + 1) % heroSlides.length);
  }, 8000);
}
function showSlide(i) {
  var el = PAGES.home.el;
  heroIdx = i;
  $$('.slide', el).forEach(function (s, k) { s.classList.toggle('on', k === i); });
  $$('.dots span', el).forEach(function (s, k) { s.classList.toggle('on', k === i); });
  $('.heroCta', el).innerHTML = ic('play') + '<span>' + esc(heroSlides[i].cta) + '</span>';
}
function renderRows(keep) {
  var el = PAGES.home.el, box = $('.rows', el), keepKey = keep && F.cur && box.contains(F.cur) ? F.cur.getAttribute('data-key') : null;
  $$('.tab', el).forEach(function (t) { t.classList.toggle('on', t.getAttribute('data-t') === homeTab); });
  var html = '', i = 0;
  function add(title, cards, sub, names) { if (cards) html += rowHtml(i++, title, cards, sub, names); }
  if (homeTab === 'para') {
    add('Entradas de la TV', INPUT_ROW.map(function (k) { return appCard('sys:' + k); }).join(''), 'Fuentes, TV por cable, HDMI y AV', true);
    var sky = AAPPS.filter(function (a) { return a.pkg.indexOf('free.rm.skytube') === 0; }).map(function (a) { return appCard('and:' + a.pkg + '/' + a.cls); }).join('');
    add('Ver y escuchar', sky + STREAM.map(function (x) { return appCard('st:' + x.id); }).join('') + appCard('sys:media'), 'SkyTube, YouTube, Netflix, Disney+ y Crunchyroll', true);
    var mvc = MV.comedy && MV.comedy !== 'loading' ? MV.comedy.slice(0, 14).map(posterCard).join('') : '';
    add('Películas gratis: comedia', mvc, 'Clásicos libres y legales');
    var mvr = MV.romance && MV.romance !== 'loading' ? MV.romance.slice(0, 14).map(posterCard).join('') : '';
    add('Películas gratis: romance', mvr);
    add('Recientes', recentCards());
    add('Tus aplicaciones', S.dock.map(function (k) { return appCard(k); }).join('') + (S.dock.indexOf('sys:apps') < 0 ? appCard('sys:apps') : ''), 'OK mantenido o Menú: opciones', true);
    add('Favoritos de la web', S.bookmarks.map(webCard).join(''));
    add('Fotos y vídeos', mediaCards(null, 14));
    add('Recomendadas en la Tienda', storeCards(10));
  } else if (homeTab === 'apps') {
    var used = AAPPS.map(function (a) { return 'and:' + a.pkg + '/' + a.cls; }).filter(function (k) { return S.counts[k]; })
      .sort(function (a, b) { return S.counts[b] - S.counts[a]; }).slice(0, 12);
    add('Más usadas', used.map(function (k) { return appCard(k); }).join(''), '', true);
    var newest = AAPPS.slice().sort(function (a, b) { return (b.inst || 0) - (a.inst || 0); }).slice(0, 12);
    add('Instaladas hace poco', newest.map(function (a) { return appCard('and:' + a.pkg + '/' + a.cls); }).join(''), '', true);
    add('Todas', AAPPS.map(function (a) { return appCard('and:' + a.pkg + '/' + a.cls); }).join(''), AAPPS.length + ' aplicaciones', true);
  } else {
    add('Vídeos', mediaCards('video', 20));
    add('Fotos', mediaCards('image', 20));
    add('Música', mediaCards('audio', 20));
    add('Unidades', storages().map(drvCard).join(''));
  }
  if (!html) html = '<div class="empty">' + (MEDIA === null && homeTab === 'media' ? 'Buscando fotos y vídeos…' : 'Aquí aparecerá contenido cuando uses la TV.') + '</div>';
  box.innerHTML = html;
  afterRows(box, !keep);
  if (keepKey) { var c = $('[data-key="' + keepKey + '"]', box); if (c) setFocus(c); }
}
function recentCards() {
  return S.recents.map(function (r) {
    if (r.k.indexOf('and:') === 0) {
      var a = AMAP[r.k];
      if (!a) return '';
      return bigCard({ title: a.label, sub: ago(r.ts), color: '#1e2230', art: '<span class="card c-app" data-tint="1" style="width:84px;height:84px;border-radius:22px;background:#2a2f40;margin:0"><img data-ico="' + esc(a.pkg + '|' + a.cls) + '" alt="" style="width:56px;height:56px"></span>',
        badge: ic('apps') + 'App', run: function () { launch(r.k); }, menu: 'recent', key: r.k });
    }
    if (r.k.indexOf('st:') === 0) {
      var sx = streamById(r.k.slice(3));
      if (!sx) return '';
      return bigCard({ title: sx.n, sub: ago(r.ts), color: sx.c, art: streamLetter(sx), badge: ic('play') + 'Streaming', run: function () { openStream(sx); }, menu: 'recent', key: r.k });
    }
    if (r.k.indexOf('web:') === 0) {
      return bigCard({ title: r.t || domain(r.k.slice(4)), sub: domain(r.k.slice(4)) + ' · ' + ago(r.ts), color: tintOf(domain(r.k.slice(4))), art: '<b style="font-size:44px;font-weight:300">' + esc(domain(r.k.slice(4)).charAt(0).toUpperCase()) + '</b>',
        badge: ic('browser') + 'Web', run: function () { go('browser', { url: r.k.slice(4) }); }, menu: 'recent', key: r.k });
    }
    if (r.k.indexOf('file:') === 0) {
      var p = r.k.slice(5), k = kindOf(p);
      return bigCard({ title: baseName(p), sub: ago(r.ts), thumb: k === 'audio' ? null : p, color: '#20263a', art: k === 'audio' ? ic('audio') : '', badge: ic(k === 'image' ? 'image' : k === 'audio' ? 'audio' : 'video') + (k === 'image' ? 'Foto' : k === 'audio' ? 'Música' : 'Vídeo'),
        run: function () { openPlayer([{ p: p, k: k, n: baseName(p) }], 0); }, menu: 'recent', key: r.k });
    }
    return '';
  }).join('');
}
function webCard(b) {
  return '<button class="f card c-web" data-m="bm" data-key="' + esc(b.u) + '" style="background-color:' + tintOf(domain(b.u)) + '" data-c="' + act(function () { go('browser', { url: b.u }); }) + '">' +
    '<b>' + esc(domain(b.u).charAt(0).toUpperCase()) + '</b><span>' + esc(b.t) + '</span></button>';
}
function mediaCards(kind, max) {
  if (!MEDIA) return '';
  var l = MEDIA.filter(function (m) { return !kind || m.k === kind; }).slice(0, max);
  return l.map(function (m, i) {
    return bigCard({ title: m.n.replace(/\.[^.]+$/, ''), sub: storageName(m.p), thumb: m.k === 'audio' ? null : m.p, color: m.k === 'audio' ? tintOf(m.n) : '#20263a', art: m.k === 'audio' ? ic('audio') : '',
      badge: ic(m.k) + (m.k === 'image' ? 'Foto' : m.k === 'audio' ? 'Música' : 'Vídeo'), run: function () { openPlayer(l, i); } });
  }).join('');
}
function drvCard(d) {
  var used = d.total ? Math.round((d.total - d.free) / d.total * 100) : 0;
  return '<button class="f card c-drv" data-c="' + act(function () { go('files', { path: d.path }); }) + '">' + ic(d.type === 'usb' ? 'usb' : 'drive') +
    '<b>' + esc(d.name) + '</b><div class="bar"><div style="width:' + used + '%"></div></div><small>' + fmtSize(d.free) + ' libres de ' + fmtSize(d.total) + '</small></button>';
}
function storageName(p) { var s = storages(), n = ''; s.forEach(function (d) { if (p.indexOf(d.path) === 0) n = d.type === 'usb' ? 'USB' : d.type === 'sd' ? 'Tarjeta SD' : 'Memoria interna'; }); return n; }
function storeCards(max) {
  if (!STORE || !STORE.apps.length) return '';
  return STORE.apps.slice(0, max).map(storeCard).join('');
}

/* ---------- mover y quitar apps de la fila ---------- */
function startMove(card) {
  moving = card;
  card.classList.add('moving');
  toast('Usa ◀ ▶ para mover la app y OK para terminar.', 'move');
}
function moveCard(dir) {
  if (dir !== 'l' && dir !== 'r') return;
  var key = moving.getAttribute('data-key'), i = S.dock.indexOf(key), j = i + (dir === 'r' ? 1 : -1);
  if (i < 0 || j < 0 || j >= S.dock.length) return;
  S.dock[i] = S.dock[j];
  S.dock[j] = key;
  var other = dir === 'r' ? moving.nextSibling : moving.previousSibling;
  if (other && other.getAttribute('data-key') === S.dock[i]) {
    if (dir === 'r') moving.parentNode.insertBefore(other, moving); else moving.parentNode.insertBefore(moving, other);
  }
  reveal(moving);
  if (moving._onf) moving._onf();
}
function endMove() {
  if (!moving) return;
  moving.classList.remove('moving');
  moving = null;
  saveS();
}

/* =========================================================
   Menú de opciones (Menú u OK mantenido)
   ========================================================= */
function openOptions(el) {
  if (!el || modalEl || playerOpen) return;
  var m = el.getAttribute('data-m'), key = el.getAttribute('data-key');
  if (!m) return;
  var items = [];
  if (m === 'app') {
    var en = entry(key);
    if (!en) return;
    items.push(['Abrir', 'play', function () { en.run(); }]);
    var inDock = S.dock.indexOf(key) >= 0, inHomeRow = closest(el, 'rows') && homeTab === 'para';
    if (inDock && inHomeRow) items.push(['Mover', 'move', function () { startMove(el); }]);
    if (inDock) items.push(['Quitar de Inicio', 'minus', function () { S.dock.splice(S.dock.indexOf(key), 1); saveS(); renderHome(true); toast(en.name + ' ya no está en Inicio.', 'check'); }]);
    else items.push(['Añadir a Inicio', 'plus', function () { S.dock.push(key); saveS(); homeDirty = true; toast(en.name + ' añadida a Inicio.', 'check'); }]);
    if (en.pkg) {
      items.push(['Información de la app', 'info', function () { call('appDetails', en.pkg); }]);
      items.push(['Desinstalar', 'trash', function () { call('uninstallApp', en.pkg); }, true]);
    }
  } else if (m === 'bm') {
    items.push(['Abrir', 'browser', function () { go('browser', { url: key }); }]);
    items.push(['Eliminar de favoritos', 'trash', function () { toggleBookmark(key); renderHome(true); }, true]);
  } else if (m === 'recent') {
    items.push(['Quitar de Recientes', 'close', function () { S.recents = S.recents.filter(function (r) { return r.k !== key; }); saveS(); renderHome(true); }]);
  } else if (m === 'file') {
    var isDir = el.getAttribute('data-d') === '1';
    items.push(['Abrir', isDir ? 'folder' : 'play', function () { el.click(); }]);
    if (!isDir && kindOf(key) === 'apk') items.push(['Instalar', 'download', function () { call('installApk', key); }]);
    items.push(['Información', 'info', function () { fileInfo(el); }]);
    items.push(['Eliminar', 'trash', function () { fileDelete(el); }, true]);
  } else if (m === 'store') {
    items.push(['Ver detalles', 'info', function () { storeDetail(key); }]);
  } else return;
  var pop = $('#pop');
  pop.innerHTML = '';
  items.forEach(function (it) {
    var b = h('button', 'f mi' + (it[3] ? ' danger' : ''), ic(it[1]) + '<span>' + esc(it[0]) + '</span>');
    b.onclick = function () { closePop(); it[2](); };
    pop.appendChild(b);
  });
  var q = posIn(el), x = q.x, y = q.y + el.offsetHeight + 12;
  if (y + items.length * 48 + 20 > 700) y = q.y - items.length * 48 - 28;
  pop.style.left = clamp(x, 90, 1280 - 280) + 'px';
  pop.style.top = clamp(y, 10, 700) + 'px';
  pop._from = el;
  pop.hidden = false;
  popEl = pop;
  syncBrowser();
  focusScope();
}
function closePop() {
  if (!popEl) return;
  var from = popEl._from;
  popEl.hidden = true;
  popEl = null;
  if (from && isVis(from)) setFocus(from, true); else focusScope();
  syncBrowser();
}

/* =========================================================
   Diálogos y avisos
   ========================================================= */
var modalPrev = null;
function dialog(html, btns, onClose) {
  closePop();
  var m = $('#modal');
  m.innerHTML = '<div class="dlg">' + html + '<div class="acts"></div></div>';
  var box = $('.acts', m);
  btns.forEach(function (b) {
    var e = h('button', 'f btn sm' + (b.pri ? ' pri' : ''), (b.i ? ic(b.i) : '') + '<span>' + esc(b.l) + '</span>');
    if (b.id) e.setAttribute('data-id', b.id);
    e.onclick = function () { if (!b.keep) closeModal(); if (b.fn) b.fn(); };
    box.appendChild(e);
  });
  modalPrev = F.cur;
  m._onClose = onClose || null;
  m.hidden = false;
  modalEl = m;
  syncBrowser();
  focusScope();
  return m;
}
function closeModal() {
  if (!modalEl) return;
  var m = modalEl;
  m.hidden = true;
  modalEl = null;
  if (m._onClose) m._onClose();
  if (modalPrev && isVis(modalPrev)) setFocus(modalPrev, true); else focusScope();
  syncBrowser();
}
function toast(msg, icon) {
  var box = $('#toasts');
  if (!box) return;
  var t = h('div', 'toast', ic(icon || 'info') + '<span>' + esc(msg) + '</span>');
  box.appendChild(t);
  while (box.children.length > 3) box.removeChild(box.firstChild);
  setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 4200);
}

/* =========================================================
   Aplicaciones (rejilla completa)
   ========================================================= */
var appsSort = 'az';
PAGES.apps = {
  id: 'apps',
  build: function () {
    this.el.innerHTML = '<div class="vs"><div class="ph"><h1>Aplicaciones</h1><p class="ap-n"></p></div>' +
      '<div class="toolbar"><button class="f tab" data-s="az">A–Z</button><button class="f tab" data-s="used">Más usadas</button><button class="f tab" data-s="new">Recientes</button></div><div class="grid"></div></div>';
    var self = this;
    $$('.toolbar .tab', this.el).forEach(function (t) { t.onclick = function () { appsSort = t.getAttribute('data-s'); self.render(); }; });
  },
  render: function () {
    var el = this.el, l = AAPPS.slice();
    if (appsSort === 'used') l.sort(function (a, b) { return (S.counts['and:' + b.pkg + '/' + b.cls] || 0) - (S.counts['and:' + a.pkg + '/' + a.cls] || 0); });
    if (appsSort === 'new') l.sort(function (a, b) { return (b.inst || 0) - (a.inst || 0); });
    $('.ap-n', el).textContent = l.length + ' aplicaciones instaladas · OK mantenido o Menú para más opciones';
    $$('.toolbar .tab', el).forEach(function (t) { t.classList.toggle('on', t.getAttribute('data-s') === appsSort); });
    var g = $('.grid', el);
    g.innerHTML = l.map(function (a) { var k = 'and:' + a.pkg + '/' + a.cls; return appCard(k, '<span class="gname">' + esc(a.label) + '</span>'); }).join('') || '<div class="empty">No se encontraron aplicaciones.</div>';
    bindCards(g);
    loadIcons(g);
    if (S.anim && !S.lite && !S.fast) riseIn(g);
  },
  first: function () { return $('.grid .card', this.el); },
  onShow: function () { this.render(); }
};

/* =========================================================
   Tienda
   ========================================================= */
var CAT_ES = { 'Multimedia': 'Vídeo y música', 'Internet': 'Internet', 'Games': 'Juegos', 'Navigation': 'Mapas', 'Reading': 'Lectura', 'Science & Education': 'Educación',
  'Security': 'Seguridad', 'Sports & Health': 'Deportes y salud', 'System': 'Sistema', 'Theming': 'Personalización', 'Time': 'Reloj y tiempo', 'Writing': 'Escritura',
  'Connectivity': 'Conectividad', 'Development': 'Desarrollo', 'Graphics': 'Gráficos', 'Money': 'Dinero', 'Phone & SMS': 'Teléfono' };
var storeTab = 'explore', storeQuery = '', storeState = { state: 'idle', pct: 0 };
function loadStore() {
  var d = J(call('storeData'));
  STORE = d && d.apps ? d : null;
  INSTALLED = J(call('installedVersions')) || {};
}
var BROWSERS = ['org.mozilla.fennec_fdroid', 'us.spotco.fennec_dos', 'org.mozilla.firefox', 'org.mozilla.focus', 'org.mozilla.klar',
  'acr.browser.lightning', 'acr.browser.barebones', 'de.baumann.browser', 'com.duckduckgo.mobile.android', 'org.bromite.bromite', 'org.chromium.chrome'];
/* apps que vienen dentro de SmartLife (no necesitan internet para instalarse) */
var FIREFOX = { pkg: 'org.mozilla.firefox', n: 'Firefox 68', c: '#ea580c',
  url: 'https://ftp.mozilla.org/pub/mobile/releases/68.11.0/android-api-16/multi/fennec-68.11.0.multi.android-arm.apk',
  s: 'Navegador oficial de Mozilla. Motor propio, mucho más moderno que el de Android 4.4.' };
function hasFirefox() { return INSTALLED[FIREFOX.pkg] != null; }
function openFirefox(url) {
  ICO = {}; THUMB = {}; thumbOrder = [];
  call('freeForApp');
  return call('openUrlWith', FIREFOX.pkg, url || '');
}
function useFirefox() { return S.brApp !== 'smartlife' && hasFirefox(); }
function installFirefox() {
  if (call('hasBundled', 'firefox-68.apk') === 'yes') { toast('Instalando Firefox…', 'download'); call('installBundled', 'firefox-68.apk'); return; }
  if (DL[FIREFOX.pkg] && DL[FIREFOX.pkg].state === 'progress') { toast('Firefox ya se está descargando: ' + DL[FIREFOX.pkg].pct + '%', 'download'); return; }
  DL[FIREFOX.pkg] = { name: FIREFOX.n, pct: 0, state: 'progress' };
  call('download', FIREFOX.pkg, FIREFOX.url, 'firefox-68.apk');
  toast('Descargando Firefox desde Mozilla (unos 50 MB)…', 'download');
  if (page === PAGES.store) PAGES.store.render(true);
}
function firefoxCard() {
  var inst = hasFirefox(), d = DL[FIREFOX.pkg];
  var badge = inst ? 'Instalado · Abrir' : d && d.state === 'progress' ? 'Descargando ' + d.pct + '%' : 'Instalar';
  return '<button class="f card c-store" data-key="bd:' + FIREFOX.pkg + '" data-c="' + act(function () {
    if (inst) openFirefox(''); else installFirefox();
  }) + '"><span class="ph-ic logo" style="' + logoBg(FIREFOX.c) + '">' + ic('browser') + '</span><span class="tx"><b>' + esc(FIREFOX.n) + '</b><span>' + esc(FIREFOX.s) + '</span><em class="ok">' + badge + '</em></span></button>';
}
var BUNDLED = [{ file: 'skytube-tv.apk', pkg: 'free.rm.skytube.tv', n: 'SkyTube TV', s: 'YouTube sin anuncios, con botón de calidad. Versión mejorada para tu TV.', c: '#be185d' }];
function bundledCards() {
  return BUNDLED.filter(function (b) { return call('hasBundled', b.file) === 'yes'; }).map(function (b) {
    var inst = INSTALLED[b.pkg] != null;
    return '<button class="f card c-store" data-key="bd:' + b.pkg + '" data-c="' + act(function () {
      if (inst) { var k = keyForPkg(b.pkg); if (k) launch(k); } else { toast('Preparando la instalación de ' + b.n + '…', 'download'); call('installBundled', b.file); }
    }) + '"><span class="ph-ic logo" style="' + logoBg(b.c) + '">' + ic('play') + '</span><span class="tx"><b>' + esc(b.n) + '</b><span>' + esc(b.s) + '</span><em class="ok">' + (inst ? 'Instalada · Abrir' : 'Instalar') + '</em></span></button>';
  }).join('');
}
function storeById(p) { if (!STORE) return null; for (var i = 0; i < STORE.apps.length; i++) if (STORE.apps[i].p === p) return STORE.apps[i]; return null; }
function storeBadge(a) {
  var iv = INSTALLED[a.p];
  if (DL[a.p] && DL[a.p].state === 'progress') return '<em>Descargando ' + DL[a.p].pct + '%</em>';
  if (iv == null) return '<em>' + fmtSize(a.z) + '</em>';
  return iv < a.vc ? '<em>Actualización disponible</em>' : '<em class="ok">Instalada</em>';
}
function storeCard(a) {
  return '<button class="f card c-store" data-m="store" data-key="' + esc(a.p) + '" data-c="' + act(function () { storeDetail(a.p); }) + '">' +
    (a.i ? '<img src="' + esc(a.i) + '" alt="" onerror="this.style.visibility=\'hidden\'">' : '<span class="ph-ic">' + ic('apk') + '</span>') +
    '<span class="tx"><b>' + esc(a.n) + '</b><span>' + esc(a.s || '') + '</span>' + storeBadge(a) + '</span></button>';
}
PAGES.store = {
  id: 'store',
  build: function () {
    this.el.innerHTML = '<div class="vs"><div class="ph"><h1>Tienda</h1><p>Aplicaciones gratuitas compatibles con Android 4.4.</p></div>' +
      '<div class="toolbar"><button class="f tab" data-s="explore">Explorar</button><button class="f tab" data-s="device">En tus dispositivos</button><button class="f tab" data-s="dl">Descargas</button><span class="grow"></span>' +
      '<button class="f btn sm" data-a="url">' + ic('link') + '<span>Instalar desde una dirección</span></button></div><div class="sb"></div></div>';
    var self = this;
    $$('.toolbar .tab', this.el).forEach(function (t) { t.onclick = function () { storeTab = t.getAttribute('data-s'); self.render(); }; });
    $('[data-a="url"]', this.el).onclick = installFromUrl;
  },
  render: function (keep) {
    var el = this.el, box = $('.sb', el), html = '', keepKey = keep && F.cur && box.contains(F.cur) ? (F.cur.getAttribute('data-key') || F.cur.getAttribute('data-a')) : null;
    $$('.toolbar .tab', el).forEach(function (t) { t.classList.toggle('on', t.getAttribute('data-s') === storeTab); });
    if (storeTab === 'explore') {
      if (storeState.state === 'loading') html += '<div class="note">' + ic('download') + '<span class="grow">Descargando el catálogo… ' + storeState.pct + '%<div class="bar" style="margin-top:8px"><div style="width:' + storeState.pct + '%"></div></div></span></div>';
      else if (storeState.state === 'error') html += '<div class="note">' + ic('info') + '<span class="grow">No se pudo actualizar el catálogo: ' + esc(storeState.msg || '') + '</span><button class="f btn sm" data-a="refresh">Reintentar</button></div>';
      if (!storeQuery) html += rowHtml(79, 'Instalación directa', bundledCards() + firefoxCard(), 'SkyTube TV (incluida) y Firefox (desde Mozilla)');
      if (!storeQuery) html += rowHtml(80, 'Streaming', STREAM.map(streamCard).join(''), 'Ábrelas o añádelas a Inicio');
      if (!STORE) {
        if (storeState.state !== 'loading') html += '<div class="note">' + ic('store') + '<span class="grow">Descarga el catálogo de aplicaciones (unos 30 MB, solo la primera vez y al actualizar; puede tardar unos minutos).</span><button class="f btn sm pri" data-a="refresh">Descargar catálogo</button></div>';
      } else {
        html += '<div class="note">' + ic('check') + '<span class="grow">' + STORE.apps.length + ' apps compatibles con tu TV · actualizado ' + ago(STORE.time) + ' · ' + (STORE.sources || 1) + ' catálogos</span><button class="f btn sm" data-a="refresh">' + ic('reload') + '<span>Actualizar</span></button></div>' +
          '<div style="display:flex;padding:0 48px 6px"><input class="f field" data-a="q" style="flex:1" placeholder="Buscar en la Tienda" value="' + esc(storeQuery) + '"></div>';
        var i = 0;
        if (storeQuery) {
          var q = storeQuery.toLowerCase(), res = STORE.apps.filter(function (a) { return (a.n + ' ' + (a.s || '')).toLowerCase().indexOf(q) >= 0; }).slice(0, 60);
          var sres = STREAM.filter(function (x) { return x.n.toLowerCase().indexOf(q) >= 0; });
          if (sres.length) html += rowHtml(i++, 'Streaming', sres.map(streamCard).join(''));
          html += res.length ? rowHtml(i++, 'Resultados', res.map(storeCard).join(''), res.length + ' apps') : '<div class="empty">No hay apps que coincidan con «' + esc(storeQuery) + '».</div>';
        } else {
          var cats = {};
          STORE.apps.forEach(function (a) { (a.c || ['Otras']).forEach(function (c) { (cats[c] = cats[c] || []).push(a); }); });
          var feat = STORE.apps.filter(function (a) { return a.f && BROWSERS.indexOf(a.p) < 0; });
          if (feat.length) html += rowHtml(i++, 'Para ver vídeos', feat.map(storeCard).join(''), 'Reproductores compatibles con tu TV');
          var brs = STORE.apps.filter(function (a) { return BROWSERS.indexOf(a.p) >= 0; });
          if (brs.length) html += rowHtml(i++, 'Navegadores', brs.map(storeCard).join(''), 'Firefox y otros navegadores compatibles con tu TV');
          ['Multimedia', 'Internet', 'Games', 'Reading'].forEach(function (c) {
            if (cats[c]) html += rowHtml(i++, CAT_ES[c] || c, cats[c].slice(0, 24).map(storeCard).join(''), cats[c].length + ' apps');
          });
        }
      }
    } else if (storeTab === 'device') {
      if (APKS === null) { call('findApks'); html = '<div class="empty">Buscando instaladores (.apk) en la memoria y en los USB…</div>'; APKS = false; }
      else if (APKS === false) html = '<div class="empty">Buscando instaladores (.apk) en la memoria y en los USB…</div>';
      else if (!APKS.length) html = '<div class="note">' + ic('usb') + '<span class="grow">No hay archivos .apk. Copia un instalador a un USB, conéctalo y vuelve a buscar.</span><button class="f btn sm" data-a="rescan">Buscar otra vez</button></div>';
      else {
        html = '<div class="note">' + ic('shield') + '<span class="grow">Instala solo apps que conozcas. Android te pedirá confirmación.</span><button class="f btn sm" data-a="rescan">Buscar otra vez</button></div><div class="grid">' +
          APKS.map(function (a) {
            return '<button class="f card c-store" data-key="' + esc(a.path) + '" data-c="' + act(function () { apkDialog(a); }) + '"><span class="ph-ic">' + (a.i ? '<img src="' + esc(a.i) + '" alt="" style="width:48px;height:48px;margin:0">' : ic('apk')) + '</span>' +
              '<span class="tx"><b>' + esc(a.label || baseName(a.path)) + '</b><span>' + esc(baseName(a.path)) + '</span><em>' + esc(a.ver ? 'versión ' + a.ver : '') + ' · ' + fmtSize(a.size) + '</em></span></button>';
          }).join('') + '</div>';
      }
    } else {
      var ids = Object.keys(DL);
      if (!ids.length) html = '<div class="empty">No hay descargas. Elige una app en Explorar e instálala.</div>';
      ids.forEach(function (id) {
        var d = DL[id];
        html += '<div class="dl">' + ic(d.state === 'done' ? 'check' : d.state === 'error' ? 'info' : 'download') + '<span class="tx"><b>' + esc(d.name) + '</b>' +
          (d.state === 'progress' ? '<div class="bar"><div style="width:' + d.pct + '%"></div></div>' : '<span style="color:#9aa1b5">' + esc(d.state === 'done' ? 'Descargada · lista para instalar' : (d.msg || 'Error')) + '</span>') + '</span>' +
          (d.state === 'progress' ? '<button class="f btn sm" data-key="' + esc(id) + '" data-c="' + act(function () { call('cancelDownload', id); }) + '">Cancelar</button>'
            : d.state === 'done' ? '<button class="f btn sm pri" data-key="' + esc(id) + '" data-c="' + act(function () { call('installApk', d.path); }) + '">Instalar</button>' : '') + '</div>';
      });
    }
    box.innerHTML = html;
    afterRows(box, !keep);
    $$('[data-a]', box).forEach(function (b) {
      var a = b.getAttribute('data-a');
      if (a === 'refresh') b.onclick = function () { storeState = { state: 'loading', pct: 0 }; call('storeRefresh', S.repos); PAGES.store.render(true); };
      else if (a === 'rescan') b.onclick = function () { APKS = null; PAGES.store.render(true); };
      else if (a === 'q') b._enter = function (v) { storeQuery = v; PAGES.store.render(); focusScope($('.sb .card', el) || $('[data-a="q"]', el)); };
    });
    if (keepKey) { var k = $('[data-key="' + keepKey + '"]', box) || $('[data-a="' + keepKey + '"]', box); if (k) setFocus(k, true); }
  },
  first: function () { return $('.sb .card', this.el) || $('.sb .f', this.el) || $('.toolbar .tab', this.el); },
  onShow: function () {
    if (!STORE) loadStore();
    if (!STORE && storeState.state === 'idle') { storeState = { state: 'loading', pct: 0 }; call('storeRefresh', S.repos); }
    this.render();
  },
  onBack: function () { if (storeQuery) { storeQuery = ''; this.render(); focusScope(); return true; } return false; }
};
function storeDetail(p) {
  var a = storeById(p);
  if (!a) return;
  var iv = INSTALLED[a.p], d = DL[a.p], btns = [];
  if (d && d.state === 'progress') btns.push({ l: 'Cancelar descarga', i: 'close', fn: function () { call('cancelDownload', a.p); } });
  else if (iv == null) btns.push({ l: 'Instalar', i: 'download', pri: true, fn: function () { startDownload(a); } });
  else {
    if (iv < a.vc) btns.push({ l: 'Actualizar', i: 'download', pri: true, fn: function () { startDownload(a); } });
    btns.push({ l: 'Abrir', i: 'play', pri: iv >= a.vc, fn: function () { var k = keyForPkg(a.p); if (k) launch(k); else toast('No se encontró la app instalada.', 'info'); } });
    btns.push({ l: 'Desinstalar', i: 'trash', fn: function () { call('uninstallApp', a.p); } });
  }
  btns.push({ l: 'Cerrar', i: 'close' });
  dialog('<div class="hd">' + (a.i ? '<img src="' + esc(a.i) + '" alt="">' : '<span class="ph-ic">' + ic('apk') + '</span>') + '<div><h3>' + esc(a.n) + '</h3><div class="meta">Versión ' + esc(a.v) + ' · ' + fmtSize(a.z) +
    (a.c ? ' · ' + esc(a.c.map(function (c) { return CAT_ES[c] || c; }).join(', ')) : '') + '</div></div></div><p>' + esc(a.s || '') + '</p>' +
    '<div class="bar" ' + (d && d.state === 'progress' ? '' : 'hidden') + '><div style="width:' + (d ? d.pct : 0) + '%"></div></div>', btns);
}
function keyForPkg(p) { for (var k in AMAP) if (AMAP[k].pkg === p) return k; return null; }
function startDownload(a) {
  if (!a.a) { toast('Vista previa: en la TV aquí empieza la descarga.', 'download'); }
  DL[a.p] = { name: a.n, pct: 0, state: 'progress' };
  call('download', a.p, a.a, a.p + '_' + a.vc + '.apk');
  toast('Descargando ' + a.n + '…', 'download');
  if (page === PAGES.store) PAGES.store.render(true);
}
function installFromUrl() {
  var m = dialog('<h3>Instalar desde una dirección</h3><p>Escribe la dirección de un archivo .apk. Instala solo apps de sitios en los que confíes.</p>' +
    '<input class="f field" data-a="u" style="width:100%;margin-bottom:14px" placeholder="https://…/app.apk" spellcheck="false">',
    [{ l: 'Descargar', i: 'download', pri: true, fn: function () { go2(); } }, { l: 'Cancelar', i: 'close' }]);
  var inp = $('[data-a="u"]', m);
  function go2() {
    var u = (inp.value || '').replace(/^\s+|\s+$/g, '');
    if (!/^https?:\/\//i.test(u)) { toast('La dirección debe empezar por http:// o https://', 'info'); return; }
    var id = 'url-' + Date.now();
    DL[id] = { name: baseName(u.split('?')[0]) || 'app.apk', pct: 0, state: 'progress' };
    call('download', id, u, DL[id].name.toLowerCase().indexOf('.apk') > 0 ? DL[id].name : DL[id].name + '.apk');
    storeTab = 'dl';
    if (page === PAGES.store) PAGES.store.render();
  }
  inp._enter = function () { closeModal(); go2(); };
  setFocus(inp);
}
function apkDialog(a) {
  dialog('<div class="hd"><span class="ph-ic">' + ic('apk') + '</span><div><h3>' + esc(a.label || baseName(a.path)) + '</h3><div class="meta">' + esc(a.pkg || '') + (a.ver ? ' · versión ' + esc(a.ver) : '') + ' · ' + fmtSize(a.size) + '</div></div></div>' +
    '<p>' + esc(a.path) + '</p>', [{ l: 'Instalar', i: 'download', pri: true, fn: function () { call('installApk', a.path); } }, { l: 'Cancelar', i: 'close' }]);
}

/* =========================================================
   Multimedia
   ========================================================= */
var mediaTab = 'video', filesPath = null, filesHist = [];
PAGES.media = {
  id: 'media',
  build: function () {
    this.el.innerHTML = '<div class="vs"><div class="ph"><h1>Multimedia</h1><p>Fotos, vídeos y música de la TV y de tus USB.</p></div>' +
      '<div class="toolbar"><button class="f tab" data-s="video">Vídeos</button><button class="f tab" data-s="image">Fotos</button><button class="f tab" data-s="audio">Música</button><button class="f tab" data-s="files">Carpetas</button><span class="grow"></span>' +
      '<button class="f btn sm" data-a="rescan">' + ic('reload') + '<span>Buscar de nuevo</span></button></div><div class="mb"></div></div>';
    var self = this;
    $$('.toolbar .tab', this.el).forEach(function (t) { t.onclick = function () { if (t.getAttribute('data-s') === 'files') { go('files'); return; } mediaTab = t.getAttribute('data-s'); self.render(); }; });
    $('[data-a="rescan"]', this.el).onclick = function () { MEDIA = null; call('findMedia'); self.render(); toast('Buscando fotos y vídeos…', 'reload'); };
  },
  render: function () {
    var el = this.el, box = $('.mb', el), html = '';
    $$('.toolbar .tab', el).forEach(function (t) { t.classList.toggle('on', t.getAttribute('data-s') === mediaTab); });
    if (mediaTab === 'files') {
      if (!filesPath) {
        html = '<div class="grid">' + storages(true).map(drvCard).join('') + '</div>';
      } else {
        var r = J(call('listDir', filesPath)) || { ok: false };
        html = '<div class="note">' + ic('folder') + '<span class="grow">' + esc(filesPath) + '</span><button class="f btn sm" data-a="up">' + ic('back') + '<span>Atrás</span></button></div>';
        if (!r.ok) html += '<div class="empty">' + esc(r.error || 'No se puede abrir esta carpeta.') + '</div>';
        else {
          var items = r.items.sort(function (a, b) { return a.d !== b.d ? (a.d ? -1 : 1) : (a.n.toLowerCase() < b.n.toLowerCase() ? -1 : 1); }).slice(0, 400);
          var siblings = items.filter(function (x) { return !x.d && kindOf(x.n) !== 'file'; }).map(function (x) { return { p: join(filesPath, x.n), k: kindOf(x.n), n: x.n }; });
          html += '<div style="padding:0 48px 60px">' + (items.length ? items.map(function (x) {
            var k = x.d ? 'folder' : kindOf(x.n), p = join(filesPath, x.n);
            return '<button class="f srow" style="width:100%;min-height:58px" data-key="' + esc(p) + '" data-c="' + act(function () { openPath(p, x.d, siblings); }) + '"><span class="l" style="display:flex;align-items:center">' + ic(k === 'file' || k === 'text' ? 'file' : k) +
              '<b style="margin-left:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(x.n) + '</b></span><span class="r" style="color:#9aa1b5">' + (x.d ? '' : fmtSize(x.s)) + '</span></button>';
          }).join('') : '<div class="empty">Carpeta vacía.</div>') + '</div>';
        }
      }
    } else if (MEDIA === null) html = '<div class="empty">Buscando ' + (mediaTab === 'video' ? 'vídeos' : mediaTab === 'image' ? 'fotos' : 'música') + ' en la memoria y en los USB…</div>';
    else {
      var l = MEDIA.filter(function (m) { return m.k === mediaTab; });
      html = l.length ? '<div class="grid">' + l.map(function (m, i) {
        return bigCard({ title: m.n.replace(/\.[^.]+$/, ''), sub: storageName(m.p) + ' · ' + fmtSize(m.s), thumb: m.k === 'audio' ? null : m.p, color: m.k === 'audio' ? tintOf(m.n) : '#20263a', art: m.k === 'audio' ? ic('audio') : '', run: function () { openPlayer(l, i); } });
      }).join('') + '</div>' : '<div class="empty">No se encontraron archivos. Conecta un USB y pulsa «Buscar de nuevo».</div>';
    }
    box.innerHTML = html;
    afterRows(box, true);
    var up = $('[data-a="up"]', box);
    if (up) up.onclick = function () { mediaFilesBack(); };
  },
  first: function () { return $('.mb .card', this.el) || $('.mb .f', this.el) || $('.toolbar .tab', this.el); },
  onShow: function (opt) {
    if (opt && opt.tab) { mediaTab = opt.tab; if (opt.path) { filesHist = []; filesPath = opt.path; } }
    this.render();
  },
  onBack: function () { if (mediaTab === 'files' && filesPath) { mediaFilesBack(); return true; } return false; }
};
function mediaFilesBack() {
  var s = storages(), atRoot = false;
  s.forEach(function (d) { if (d.path === filesPath) atRoot = true; });
  filesPath = atRoot ? null : parentDir(filesPath);
  PAGES.media.render();
  focusScope();
}
function openPath(p, isDir, siblings) {
  if (isDir) { filesPath = p; PAGES.media.render(); focusScope(); return; }
  var k = kindOf(p);
  if (k === 'video' || k === 'audio' || k === 'image') {
    var same = siblings.filter(function (x) { return k === 'image' ? x.k === 'image' : x.k === 'video' || x.k === 'audio'; }), idx = 0;
    same.forEach(function (x, i) { if (x.p === p) idx = i; });
    openPlayer(same, idx);
  } else if (k === 'apk') apkDialog({ path: p, size: 0 });
  else if (call('openFile', p) === 'noapp') toast('Ninguna aplicación de la TV puede abrir este archivo.', 'info');
}

/* ---------- Películas gratis ----------
   Películas de dominio público de la colección «feature_films» de Internet Archive (archive.org).
   Se reproducen en el reproductor de SmartLife a través del puente local de vídeo. */
var MV_CATS = [['comedy', 'Comedia'], ['romance', 'Romance'], ['drama', 'Drama'], ['adventure', 'Aventura'], ['western', 'Western'],
  ['musical', 'Musical'], ['horror', 'Terror'], ['animation', 'Animación'], ['science fiction', 'Ciencia ficción']];
var MV = {}, mvCat = 'comedy', FETCHCB = {}, fetchSeq = 0;
function fetchJ(url, cb) { var id = 'f' + (++fetchSeq); FETCHCB[id] = cb; call('fetchText', id, url); }
function prox(u) { var r = call('proxyUrl', u); return r || u; }
function mvUrl(subj) {
  var q = 'collection:feature_films AND subject:("' + subj + '") AND format:("h.264" OR "512Kb MPEG4")';
  return 'https://archive.org/advancedsearch.php?q=' + encodeURIComponent(q) + '&fl%5B%5D=identifier&fl%5B%5D=title&fl%5B%5D=year&sort%5B%5D=downloads+desc&rows=48&output=json';
}
function loadMovies(cat, cb) {
  if (MV[cat] && MV[cat] !== 'loading') { if (cb) cb(); return; }
  MV[cat] = 'loading';
  fetchJ(mvUrl(cat), function (r) {
    var d = r && r.ok ? J(r.text) : null;
    MV[cat] = d && d.response ? d.response.docs.filter(function (x) { return x.title && x.identifier.indexOf('.') < 0; }) : null;
    if (!MV[cat]) toast('No se pudo cargar el catálogo de películas. Revisa la conexión a internet.', 'info');
    if (cb) cb();
  });
}
function posterCard(m) {
  var img = native ? prox('https://archive.org/services/img/' + m.identifier) : mockSvg(150, 222, tintOf(m.identifier), '');
  return '<button class="f card c-poster" data-key="mv:' + esc(m.identifier) + '" data-c="' + act(function () { movieDialog(m); }) + '">' +
    '<span class="pic" style="background-image:url(&quot;' + esc(img) + '&quot;)"></span><span class="cap">' + esc(m.title) + (m.year ? '<small>' + esc(m.year) + '</small>' : '') + '</span></button>';
}
function movieDialog(m) {
  dialog('<div class="hd"><span class="ph-ic logo" style="' + logoBg('#7c3aed') + '">' + ic('video') + '</span><div><h3>' + esc(m.title) + '</h3><div class="meta">' + (m.year ? esc(m.year) + ' · ' : '') + 'Dominio público · Internet Archive</div></div></div>' +
    '<p>Película libre y gratuita. «Ver» usa la mejor calidad (480p); «Liviana» (240p) va más fluida en conexiones lentas.</p>',
    [{ l: 'Ver', i: 'play', pri: true, fn: function () { playMovie(m, true); } }, { l: 'Liviana', i: 'bolt', fn: function () { playMovie(m, false); } }, { l: 'Cerrar', i: 'close' }]);
}
function playMovie(m, hi) {
  if (!native) { openPlayer([{ p: 'https://archive.org/download/' + m.identifier, k: 'video', n: m.title, url: true }], 0); return; }
  toast('Preparando «' + m.title + '»…', 'video');
  fetchJ('https://archive.org/metadata/' + encodeURIComponent(m.identifier) + '/files', function (r) {
    var d = r && r.ok ? J(r.text) : null, files = d ? (d.result || d.files || []) : [], best = null, low = null;
    files.forEach(function (f) {
      var n = (f.name || '').toLowerCase();
      if (n.slice(-4) !== '.mp4') return;
      if (f.format === '512Kb MPEG4') low = low || f; else if (f.format === 'h.264' || f.format === 'MPEG4') best = best || f;
    });
    var f = hi ? (best || low) : (low || best);
    if (!f) { toast('Esta película no tiene un vídeo compatible. Prueba otra.', 'info'); return; }
    var u = 'https://archive.org/download/' + encodeURIComponent(m.identifier) + '/' + f.name.split('/').map(encodeURIComponent).join('/');
    addRecent({ k: 'mv:' + m.identifier, t: m.title });
    openPlayer([{ p: prox(u), k: 'video', n: m.title, url: true }], 0);
  });
}
PAGES.movies = {
  id: 'movies',
  build: function () {
    var tabs = MV_CATS.map(function (c) { return '<button class="f tab" data-s="' + c[0] + '">' + c[1] + '</button>'; }).join('');
    this.el.innerHTML = '<div class="vs"><div class="ph"><h1>Películas gratis</h1><p>Clásicos libres y legales: dominio público de Internet Archive.</p></div>' +
      '<div class="toolbar" style="flex-wrap:wrap">' + tabs + '</div><div class="grid mvg"></div></div>';
    var self = this;
    $$('.toolbar .tab', this.el).forEach(function (t) { t.onclick = function () { mvCat = t.getAttribute('data-s'); self.render(); }; });
  },
  render: function () {
    var el = this.el, g = $('.mvg', el), self = this;
    $$('.toolbar .tab', el).forEach(function (t) { t.classList.toggle('on', t.getAttribute('data-s') === mvCat); });
    var l = MV[mvCat];
    if (!l || l === 'loading') {
      g.innerHTML = '<div class="empty">Cargando películas…</div>';
      var cat = mvCat;
      loadMovies(cat, function () { if (page === PAGES.movies && mvCat === cat) { self.render(); focusScope($('.mvg .card', el)); } });
      return;
    }
    g.innerHTML = l.map(posterCard).join('') || '<div class="empty">No hay películas en esta categoría.</div>';
    bindCards(g);
  },
  first: function () { return $('.mvg .card', this.el) || $('.toolbar .tab.on', this.el); },
  onShow: function () { this.render(); }
};

/* ---------- Archivos ---------- */
var FX = { path: null };
function filePlaces() {
  var ip = null, l = [];
  storages().forEach(function (d) { if (d.type === 'internal' && !ip) ip = d.path; });
  if (ip) l.push(['Descargas', 'download', join(ip, 'Download')], ['Descargas de SmartLife', 'store', join(ip, 'Download/SmartLife')],
    ['Documentos', 'file', join(ip, 'Documents')], ['Imágenes', 'image', join(ip, 'Pictures')], ['Cámara', 'image', join(ip, 'DCIM')],
    ['Vídeos', 'video', join(ip, 'Movies')], ['Música', 'audio', join(ip, 'Music')]);
  storages().forEach(function (d) { l.push([d.name, d.type === 'usb' ? 'usb' : 'drive', d.path]); });
  return l;
}
PAGES.files = {
  id: 'files',
  build: function () {
    this.el.innerHTML = '<div class="se"><div class="se-nav"><h1>Archivos</h1><div class="fx-places"></div></div><div class="se-main"><div class="vs"></div></div></div>';
  },
  render: function (keepKey) {
    var el = this.el, nav = $('.fx-places', el), v = $('.se-main .vs', el), html = '';
    nav.innerHTML = filePlaces().map(function (pl) { return '<button class="f sn' + (FX.path === pl[2] ? ' cur' : '') + '" data-p="' + esc(pl[2]) + '">' + ic(pl[1]) + '<span>' + esc(pl[0]) + '</span></button>'; }).join('');
    $$('.sn', nav).forEach(function (b) { b.onclick = function () { FX.path = b.getAttribute('data-p'); PAGES.files.render(); focusScope($('.se-main .f', el)); }; });
    if (!FX.path) html = '<div class="empty">Elige una carpeta a la izquierda: Descargas, Documentos, Imágenes, un USB…</div>';
    else {
      var r = J(call('listDir', FX.path)) || { ok: false };
      html = '<div class="note" style="margin:0 0 12px">' + ic('folder') + '<span class="grow">' + esc(FX.path) + '</span><button class="f btn sm" data-a="up">' + ic('back') + '<span>Subir</span></button></div>';
      if (!r.ok) html += '<div class="empty">' + esc(r.error || 'No se puede abrir esta carpeta.') + '</div>';
      else if (!r.items.length) html += '<div class="empty">Esta carpeta está vacía.</div>';
      else {
        var items = r.items.sort(function (a, b) { return a.d !== b.d ? (a.d ? -1 : 1) : (a.n.toLowerCase() < b.n.toLowerCase() ? -1 : 1); }).slice(0, 500);
        var sib = items.filter(function (x) { return !x.d && kindOf(x.n) !== 'file'; }).map(function (x) { return { p: join(FX.path, x.n), k: kindOf(x.n), n: x.n }; });
        html += items.map(function (x) {
          var k = x.d ? 'folder' : kindOf(x.n), p = join(FX.path, x.n);
          return '<button class="f srow fx-it" style="width:100%;min-height:58px" data-m="file" data-key="' + esc(p) + '" data-d="' + (x.d ? 1 : 0) + '" data-s="' + x.s + '" data-t="' + x.m + '" data-c="' + act(function () { if (x.d) { FX.path = p; PAGES.files.render(); focusScope($('.fx-it', PAGES.files.el)); } else openPath(p, false, sib); }) + '">' +
            '<span class="l" style="display:flex;align-items:center">' + ic(k === 'file' || k === 'text' ? 'file' : k) + '<b style="margin-left:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(x.n) + '</b></span>' +
            '<span class="r" style="color:#9aa1b5">' + (x.d ? 'Carpeta' : fmtSize(x.s)) + '</span></button>';
        }).join('');
      }
    }
    v.innerHTML = html;
    v._y = 0; setTf(v, 'translateY(0)');
    bindCards(v);
    var up = $('[data-a="up"]', v);
    if (up) up.onclick = function () { PAGES.files.onBack(); };
    if (keepKey) { var k = $('[data-key="' + keepKey + '"]', v); if (k) setFocus(k, true); }
  },
  first: function () { return $('.se-main .fx-it', this.el) || $('.sn', this.el); },
  onShow: function (opt) { if (opt && opt.path) FX.path = opt.path; this.render(); },
  onBack: function () {
    if (!FX.path) return false;
    var root = false;
    filePlaces().forEach(function (pl) { if (pl[2] === FX.path) root = true; });
    FX.path = root ? null : parentDir(FX.path);
    this.render();
    focusScope();
    return true;
  }
};
function fileInfo(el) {
  var p = el.getAttribute('data-key'), d = el.getAttribute('data-d') === '1';
  dialog('<h3>' + esc(baseName(p)) + '</h3><p>' + (d ? 'Carpeta' : fmtSize(+el.getAttribute('data-s'))) + ' · ' + new Date(+el.getAttribute('data-t')).toLocaleString() + '<br>' + esc(p) + '</p>', [{ l: 'Cerrar', i: 'close', pri: true }]);
}
function fileDelete(el) {
  var p = el.getAttribute('data-key');
  dialog('<h3>¿Eliminar «' + esc(baseName(p)) + '»?</h3><p>Se borrará de la TV. No se puede deshacer.</p>', [
    { l: 'Eliminar', i: 'trash', pri: true, fn: function () {
      var r = String(call('deleteFile', p));
      toast(r === 'ok' ? 'Eliminado.' : r === 'notempty' ? 'La carpeta no está vacía: borra primero su contenido.' : 'No se pudo eliminar (puede que el USB sea solo de lectura).', r === 'ok' ? 'check' : 'info');
      MEDIA = null; call('findMedia');
      PAGES.files.render();
      focusScope();
    } },
    { l: 'Cancelar', i: 'close' }]);
}

/* ---------- reproductor y visor a pantalla completa ---------- */
var PL = null, osdTimer = null;
function openPlayer(list, i) {
  if (!list || !list.length) return;
  closePop();
  PL = { list: list, i: i || 0, show: false };
  var p = $('#player');
  p.innerHTML = '<video preload="metadata"></video><img class="full" alt="" hidden><div class="pmsg" hidden></div>' +
    '<div class="osd"><h2></h2><div class="tl"><span class="t0">0:00</span><div class="bar"><div></div></div><span class="t1">0:00</span></div><div class="ctl">' +
    '<button class="f ib" data-a="prev">' + ic('prev') + '</button><button class="f ib" data-a="rew">' + ic('rew') + '</button>' +
    '<button class="f ib big" data-a="toggle">' + ic('pause') + '</button><button class="f ib" data-a="ffw">' + ic('ffw') + '</button>' +
    '<button class="f ib" data-a="next">' + ic('next') + '</button><button class="f ib" data-a="close">' + ic('close') + '</button></div></div>';
  p.hidden = false;
  playerOpen = true;
  $('#os').classList.add('still');
  var v = PL.v = $('video', p);
  PL.img = $('img.full', p);
  v.onplay = function () { $('[data-a="toggle"]', p).innerHTML = ic('pause'); };
  v.onpause = function () { $('[data-a="toggle"]', p).innerHTML = ic('play'); osdShow(); };
  v.onended = function () { if (PL.i < PL.list.length - 1) { PL.i++; plLoad(); } else osdShow(); };
  v.ontimeupdate = function () {
    var s = Math.floor(v.currentTime);
    if (s === PL.sec) return;
    PL.sec = s;
    $('.t0', p).textContent = fmtDur(v.currentTime);
    $('.t1', p).textContent = fmtDur(v.duration);
    $('.tl .bar div', p).style.width = (v.duration ? v.currentTime / v.duration * 100 : 0) + '%';
  };
  v.onerror = function () { plMsg('La TV no puede reproducir este archivo aquí.', true); };
  $$('[data-a]', p).forEach(function (b) { b.onclick = function () { plCmd(b.getAttribute('data-a')); }; });
  syncBrowser();
  plLoad();
  focusScope($('[data-a="toggle"]', p));
}
function plLoad() {
  var p = $('#player'), it = PL.list[PL.i], v = PL.v;
  $('.pmsg', p).hidden = true;
  $('h2', p).textContent = it.n || baseName(it.p);
  PL.sec = -1;
  if (!it.url) addRecent({ k: 'file:' + it.p, t: it.n || baseName(it.p) });
  clearInterval(PL.slide);
  if (it.k === 'image') {
    v.pause(); v.removeAttribute('src'); v.hidden = true;
    PL.img.hidden = false;
    PL.img.src = native ? fileUrl(it.p) : (THUMB[it.p] || mockSvg(960, 540, tintOf(it.p), ''));
    $('.tl', p).style.visibility = 'hidden';
    $('[data-a="toggle"]', p).innerHTML = ic('play');
  } else {
    PL.img.hidden = true; PL.img.removeAttribute('src');
    v.hidden = false;
    $('.tl', p).style.visibility = '';
    if (!native) { v.removeAttribute('src'); plMsg('Vista previa: en la TV aquí se reproduce «' + (it.n || baseName(it.p)) + '».', false); osdShow(); return; }
    v.src = it.url ? it.p : fileUrl(it.p);
    try { v.play(); } catch (e) { /* algunos formatos tardan en cargar */ }
  }
  osdShow();
}
function plMsg(t, ext2) {
  var m = $('#player .pmsg'), it = PL.list[PL.i];
  m.hidden = false;
  m.innerHTML = '<p>' + esc(t) + '</p>' + (ext2 && native ? '<button class="f btn" data-a="ext">' + ic('android') + '<span>Abrir con otra app</span></button>' : '');
  var b = $('[data-a="ext"]', m);
  if (b) b.onclick = function () { if (call('openFile', it.p) === 'noapp') toast('Ninguna aplicación puede abrir este archivo.', 'info'); };
}
function plCmd(a) {
  var v = PL.v, it = PL.list[PL.i];
  if (a === 'close') closePlayer();
  else if (a === 'prev') { if (PL.i > 0) { PL.i--; plLoad(); } }
  else if (a === 'next') { if (PL.i < PL.list.length - 1) { PL.i++; plLoad(); } }
  else if (a === 'rew') { if (v.duration) v.currentTime = Math.max(0, v.currentTime - 10); }
  else if (a === 'ffw') { if (v.duration) v.currentTime = Math.min(v.duration - 1, v.currentTime + 10); }
  else if (a === 'toggle') {
    if (it.k === 'image') {
      if (PL.slide) { clearInterval(PL.slide); PL.slide = null; $('[data-a="toggle"]', $('#player')).innerHTML = ic('play'); }
      else { PL.slide = setInterval(function () { PL.i = (PL.i + 1) % PL.list.length; plLoad(); }, 5000); $('[data-a="toggle"]', $('#player')).innerHTML = ic('pause'); }
    } else if (v.src) { if (v.paused) v.play(); else v.pause(); }
  }
}
function osdShow() {
  if (!playerOpen) return;
  var o = $('#player .osd');
  o.classList.remove('off');
  clearTimeout(osdTimer);
  osdTimer = setTimeout(function () { if (PL && PL.v && !PL.v.paused) o.classList.add('off'); }, 4000);
}
function closePlayer() {
  if (!playerOpen) return;
  var v = PL.v;
  clearInterval(PL.slide);
  v.pause(); v.removeAttribute('src');
  try { v.load(); } catch (e) { /* libera el decodificador de vídeo */ }
  $('#player').hidden = true;
  $('#player').innerHTML = '';
  playerOpen = false;
  PL = null;
  $('#os').classList.toggle('still', !!(page && page.id === 'browser'));
  focusScope();
  syncBrowser();
}

/* =========================================================
   Navegador
   La página se muestra en un WebView nativo SIN acceso al puente de Android,
   colocado encima del área de la página. Así ninguna web toca archivos ni apps.
   ========================================================= */
var BR = { url: '', title: '' };
PAGES.browser = {
  id: 'browser',
  build: function () {
    var el = this.el;
    el.innerHTML = '<div class="brbar"><button class="f ib" data-a="back">' + ic('back') + '</button><button class="f ib" data-a="fwd">' + ic('fwd') + '</button>' +
      '<button class="f ib" data-a="reload">' + ic('reload') + '</button><button class="f ib" data-a="home">' + ic('home') + '</button>' +
      '<input class="f field" data-a="url" placeholder="Busca o escribe una dirección" spellcheck="false" autocomplete="off">' +
      '<button class="f ib" data-a="zoomout">' + ic('zout') + '</button><button class="f ib" data-a="zoomin">' + ic('zin') + '</button>' +
      '<button class="f ib" data-a="star">' + ic('star') + '</button></div><div class="brload"></div>' +
      '<div class="brview"><div class="brstart" style="position:absolute;left:0;top:0;right:0;bottom:0;overflow:hidden"><div class="vs"></div></div><button class="f brpage" hidden></button></div>';
    var inp = $('[data-a="url"]', el);
    inp._enter = function (v) { brOpen(v); };
    $$('.brbar .ib', el).forEach(function (b) {
      b.onclick = function () {
        var a = b.getAttribute('data-a');
        if (a === 'home') brStart();
        else if (a === 'star') { if (BR.url) { toggleBookmark(BR.url, BR.title); brStar(); } }
        else if (BR.url) call('browserCmd', a);
      };
    });
    var pg = $('.brpage', el);
    pg._onf = function () { if (isTvSite(BR.url)) { brImm(true); syncBrowser(); } if (native && BR.url) call('browserFocus'); };
    pg.onclick = pg._onf;
    brStart();
  },
  first: function () { return BR.url ? $('.brpage', this.el) : $('.brstart .field', this.el); },
  onShow: function (opt) { if (opt && opt.url) brOpen(opt.url); },
  onHide: function () { call('browserHide'); },
  onBack: function () { if (BR.url) { brStart(); return true; } return false; }
};
function brNormalize(s) {
  s = (s || '').replace(/^\s+|\s+$/g, '');
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  if (s.indexOf(' ') < 0 && /\.[a-z]{2,}(\/|$)/i.test(s)) return 'http://' + s;
  return 'https://lite.duckduckgo.com/lite/?q=' + encodeURIComponent(s);
}
function brOpen(raw) {
  var u = ytTv(brNormalize(raw)), el = PAGES.browser.el;
  if (!u) return;
  if (useFirefox() && !isTvSite(u)) {
    if (openFirefox(u) === 'ok') { addHistory(u, domain(u)); return; }
  }
  if (page !== PAGES.browser) { go('browser', { url: u }); return; }
  BR.url = u; BR.title = '';
  brImm(isTvSite(u));
  $('[data-a="url"]', el).value = u;
  $('.brstart', el).hidden = true;
  var pg = $('.brpage', el);
  pg.hidden = false;
  pg.innerHTML = ic('browser') + '<b>' + esc(domain(u)) + '</b><span>' + (native ? 'Cargando…' : 'Vista previa: en la TV la página se muestra aquí, a pantalla completa.') + '</span>';
  brStar();
  call('browserGo', u);
  if (!native) addHistory(u, domain(u));
  syncBrowser();
  setFocus(pg);
}
function brImm(on) {
  BR.imm = !!on;
  if (PAGES.browser.el) PAGES.browser.el.classList.toggle('imm', BR.imm);
}
function brStart() {
  var el = PAGES.browser.el;
  BR.url = '';
  brImm(false);
  call('browserHide');
  $('.brpage', el).hidden = true;
  var st = $('.brstart', el);
  st.hidden = false;
  $('[data-a="url"]', el).value = '';
  $('.brload', el).style.display = '';
  var v = $('.vs', st), i = 0;
  v.innerHTML = '<div class="bigsearch"><input class="f field" data-a="big" placeholder="¿Qué quieres buscar?" spellcheck="false"></div>' +
    rowHtml(i++, 'Favoritos', S.bookmarks.map(webCard).join('') || '') +
    rowHtml(i++, 'Historial', S.history.slice(0, 16).map(function (x) {
      return '<button class="f card c-web" data-c="' + act(function () { brOpen(x.u); }) + '" style="background-color:#1e2230"><b style="font-size:22px">' + esc(x.t || domain(x.u)) + '</b><span>' + esc(domain(x.u)) + ' · ' + ago(x.ts) + '</span></button>';
    }).join(''));
  afterRows(v);
  $('[data-a="big"]', v)._enter = function (val) { brOpen(val); };
  brStar();
  if (page === PAGES.browser) focusScope($('[data-a="big"]', v));
}
function brStar() { var b = $('#p-browser [data-a="star"]'); if (b) b.innerHTML = ic(isBookmarked(BR.url) ? 'starOn' : 'star'); }
function isBookmarked(u) { for (var i = 0; i < S.bookmarks.length; i++) if (S.bookmarks[i].u === u) return true; return false; }
function toggleBookmark(u, t) {
  if (isBookmarked(u)) { S.bookmarks = S.bookmarks.filter(function (b) { return b.u !== u; }); toast('Quitado de favoritos.', 'star'); }
  else { S.bookmarks.unshift({ u: u, t: t || domain(u) }); toast('Añadido a favoritos.', 'starOn'); }
  saveS();
  homeDirty = true;
}
function addHistory(u, t) {
  S.history = S.history.filter(function (x) { return x.u !== u; });
  S.history.unshift({ u: u, t: t, ts: Date.now() });
  if (S.history.length > 40) S.history.length = 40;
  addRecent({ k: 'web:' + u, t: t });
}
function syncBrowser() {
  if (!native) return;
  var show = page === PAGES.browser && BR.url && !popEl && !modalEl && !playerOpen;
  if (!show) { call('browserHide'); return; }
  // área de la página: a la derecha de la barra lateral y bajo la barra de direcciones
  if (BR.imm) { call('browserShow', 0, 0, Math.round(1280 * Z), Math.round(720 * Z)); return; }
  var k = S.scale || 1;
  call('browserShow', 0, Math.round((76 + 72 * k) * Z), Math.round(1280 * Z), Math.round((720 - 76 - 72 * k) * Z));
}

/* =========================================================
   Buscar
   ========================================================= */
var searchQ = '', searchTm = null;
PAGES.search = {
  id: 'search',
  build: function () {
    this.el.innerHTML = '<div class="vs"><div class="ph"><h1>Buscar</h1><p>Apps instaladas, apps de la Tienda y la web.</p></div>' +
      '<div style="display:flex;padding:0 48px 10px"><input class="f field" data-a="q" style="flex:1;height:60px;font-size:20px" placeholder="Escribe lo que buscas" spellcheck="false"></div><div class="sr"></div></div>';
    var inp = $('[data-a="q"]', this.el), self = this;
    inp._enter = function (v) { searchQ = v; self.render(); };
    inp.addEventListener('input', function () { clearTimeout(searchTm); searchTm = setTimeout(function () { searchQ = inp.value; self.render(); }, 350); });
  },
  render: function () {
    var box = $('.sr', this.el), q = searchQ.toLowerCase().replace(/^\s+|\s+$/g, ''), html = '', i = 0;
    if (!q) { box.innerHTML = '<div class="empty">Escribe el nombre de una app, una web o lo que quieras buscar en internet.</div>'; return; }
    var apps = AAPPS.filter(function (a) { return a.label.toLowerCase().indexOf(q) >= 0; }).map(function (a) { return appCard('and:' + a.pkg + '/' + a.cls); }).join('');
    html += rowHtml(i++, 'Aplicaciones', apps, '', true);
    var sh = STREAM.filter(function (x) { return x.n.toLowerCase().indexOf(q) >= 0; });
    if (sh.length) html += rowHtml(i++, 'Streaming', sh.map(function (x) { return appCard('st:' + x.id); }).join(''), '', true);
    if (!STORE) loadStore();
    if (STORE) html += rowHtml(i++, 'En la Tienda', STORE.apps.filter(function (a) { return (a.n + ' ' + (a.s || '')).toLowerCase().indexOf(q) >= 0; }).slice(0, 20).map(storeCard).join(''));
    html += rowHtml(i++, 'Web', '<button class="f card c-web" style="background-color:#1e4fd8;width:320px" data-c="' + act(function () { go('browser', { url: searchQ }); }) + '"><b style="font-size:22px">Buscar en internet</b><span>«' + esc(searchQ) + '»</span></button>' +
      S.bookmarks.filter(function (b) { return (b.t + b.u).toLowerCase().indexOf(q) >= 0; }).map(webCard).join(''));
    box.innerHTML = html;
    afterRows(box);
  },
  first: function () { return $('[data-a="q"]', this.el); }
};

/* =========================================================
   Ajustes
   ========================================================= */
var ACCENTS = [['#5b8cff', 'Azul'], ['#8b5cf6', 'Violeta'], ['#f472b6', 'Rosa'], ['#fb7185', 'Coral'], ['#f59e0b', 'Ámbar'], ['#22c55e', 'Verde']];
var SEC = [['look', 'Apariencia', 'palette'], ['inputs', 'Entradas de TV', 'tv'], ['browser', 'Navegador', 'browser'], ['net', 'Red', 'link'], ['sound', 'Sonido', 'vol'], ['store', 'Tienda', 'store'], ['apps', 'Aplicaciones', 'apps'], ['sys', 'Sistema', 'info']];
var secCur = 'look';
PAGES.settings = {
  id: 'settings',
  build: function () {
    var html = '<div class="se"><div class="se-nav"><h1>Ajustes</h1>';
    SEC.forEach(function (s) { html += '<button class="f sn" data-s="' + s[0] + '">' + ic(s[2]) + '<span>' + s[1] + '</span></button>'; });
    this.el.innerHTML = html + '</div><div class="se-main"><div class="vs"></div></div></div>';
    $$('.sn', this.el).forEach(function (b) {
      b.onclick = function () { secCur = b.getAttribute('data-s'); seRender(); focusScope($('.se-main .f', PAGES.settings.el)); };
      b._onf = function () { if (secCur !== b.getAttribute('data-s')) { secCur = b.getAttribute('data-s'); seRender(); } };
    });
  },
  first: function () { return $('.sn[data-s="' + secCur + '"]', this.el); },
  onShow: function () { seRender(); }
};
function srow(t, d, r) { return '<div class="srow"><div class="l"><b>' + t + '</b>' + (d ? '<span>' + d + '</span>' : '') + '</div><div class="r">' + r + '</div></div>'; }
function tgl(a, on) { return '<button class="f tg' + (on ? ' on' : '') + '" data-a="' + a + '"><span class="k"></span></button>'; }
function bt(a, l, i, pri) { return '<button class="f btn sm' + (pri ? ' pri' : '') + '" data-a="' + a + '">' + (i ? ic(i) : '') + '<span>' + l + '</span></button>'; }
function seRender(keepA) {
  var el = PAGES.settings.el, v = $('.se-main .vs', el), html = '';
  $$('.sn', el).forEach(function (b) { b.classList.toggle('cur', b.getAttribute('data-s') === secCur); });
  if (secCur === 'look') {
    html += srow('Rendimiento máximo', 'Recomendado en esta TV: quita los efectos que la hacen ir lenta (fondo animado, brillos, sombras).', tgl('fast', S.fast)) +
      srow('Color de acento', 'Se usa en indicadores y barras de progreso.', ACCENTS.map(function (c) { return '<button class="f sw' + (S.accent === c[0] ? ' on' : '') + '" data-a="ac:' + c[0] + '" title="' + c[1] + '" style="background:' + c[0] + '"></button>'; }).join(''));
    var sc = '';
    [0.9, 1, 1.1, 1.2].forEach(function (x) { sc += '<button class="f btn sm' + (S.scale === x ? ' on' : '') + '" data-a="sc:' + x + '">' + Math.round(x * 100) + '%</button>'; });
    html += srow('Tamaño de la interfaz', 'Agrándala si ves la TV desde lejos.', '<span class="seg">' + sc + '</span>') +
      srow('Animaciones', 'Transiciones suaves entre pantallas y al seleccionar.', tgl('anim', S.anim)) +
      srow('Modo ligero', 'Quita sombras y degradados. Úsalo si notas la TV lenta.', tgl('lite', S.lite)) +
      srow('Reloj de 24 horas', '18:30 en lugar de 6:30 p. m.', tgl('h24', S.h24));
  } else if (secCur === 'inputs') {
    html += '<p style="color:#9aa1b5;margin:0 0 14px 4px;max-width:640px">Por defecto, HDMI y AV abren el menú de fuentes de la TV. Si tu TV tiene una pantalla propia para cada entrada, elígela con «Elegir» (puedes ver todas las apps del sistema) y pulsa «Probar».</p>' +
      srow('Menú de fuentes de la TV', 'Lo mismo que el botón Fuente o Input del mando.', bt('srcmenu', 'Probar', 'play'));
    INPUTS.forEach(function (k) {
      var a = S.inputs[k];
      html += srow(SYS[k].n, a ? esc(a.app + ' · ' + a.label) : 'Automático: app de TV del fabricante', bt('pick:' + k, 'Elegir', 'apps') + bt('test:' + k, 'Probar', 'play') + (a ? bt('auto:' + k, 'Automático', 'restart') : ''));
    });
  } else if (secCur === 'browser') {
    var tz = '';
    [90, 100, 125, 150].forEach(function (x) { tz += '<button class="f btn sm' + (S.br.text === x ? ' on' : '') + '" data-a="tz:' + x + '">' + x + '%</button>'; });
    html += srow('Navegador predeterminado', hasFirefox() ? 'Firefox muestra mucho mejor las webs modernas. YouTube sigue abriéndose en su versión para TV.' : 'Instala Firefox para ver mejor las webs modernas.',
        hasFirefox() ? '<span class="seg"><button class="f btn sm' + (useFirefox() ? ' on' : '') + '" data-a="brapp:firefox">Firefox</button><button class="f btn sm' + (useFirefox() ? '' : ' on') + '" data-a="brapp:smartlife">SmartLife</button></span>'
          : bt('ffinstall', 'Instalar Firefox', 'download', true)) +
      srow('Bloquear anuncios y rastreadores', 'Las páginas cargan mucho más rápido y gastan menos memoria.', tgl('br:adblock', S.br.adblock)) +
      srow('Pedir la versión móvil de las webs', 'Más ligera y fluida en esta TV. Desactívala si una web se ve incompleta.', tgl('br:mobile', S.br.mobile)) +
      srow('Ahorro de datos', 'No carga imágenes: lo más rápido para leer noticias o buscar.', tgl('br:noimg', S.br.noimg)) +
      srow('Quitar animaciones de las webs', 'Las páginas se mueven más fluidas en esta TV.', tgl('br:calm', S.br.calm !== false)) +
      srow('Modo ultraligero', 'Sin JavaScript: noticias y blogs vuelan, pero algunas webs dejan de funcionar. YouTube para TV no se ve afectado.', tgl('br:nojs', !!S.br.nojs)) +
      srow('Optimizar Firefox', 'Ajustes de Firefox que lo hacen ir mucho más rápido en esta TV.', bt('ffguide', 'Ver cómo', 'bolt')) +
      srow('Probar Netflix y Disney+', 'Comprueba en esta TV si el navegador puede reproducir series y películas protegidas.', bt('drmtest', 'Probar ahora', 'play', true)) +
      srow('YouTube en modo TV', 'YouTube se abre en su versión para televisores, a pantalla completa y manejable con el mando. Menú: volver a SmartLife.', ic('check')) +
      srow('Tamaño del texto', 'Para leer cómodo desde el sofá.', '<span class="seg">' + tz + '</span>') +
      srow('Borrar historial', S.history.length + ' páginas visitadas.', bt('clearhist', 'Borrar', 'trash'));
  } else if (secCur === 'net') {
    updateNet();
    html += srow(esc(netText(NET)), NET.type === 'wifi' ? 'Intensidad de la señal: ' + ['muy débil', 'débil', 'media', 'buena', 'excelente'][clamp(NET.level || 0, 0, 4)] : '', NET.type === 'wifi' ? wifiIcon(NET.level) : ic(NET.type === 'none' ? 'netoff' : 'ethernet')) +
      srow('Redes Wi‑Fi', 'Buscar redes y escribir contraseñas.', bt('wifi', 'Abrir', 'browser')) +
      srow('Más opciones de red', 'Cable, proxy y otras opciones de Android.', bt('netmore', 'Abrir', 'android'));
  } else if (secCur === 'sound') {
    updateVol();
    html += srow('Volumen', 'Volumen general de la TV.', '<button class="f ib" data-a="v-">' + ic('minus') + '</button><span class="val">' + VOL.cur + ' / ' + VOL.max + '</span><button class="f ib" data-a="v+">' + ic('plus') + '</button>') +
      srow('Ajustes de sonido de Android', 'Salida de audio y efectos.', bt('sound', 'Abrir', 'android'));
  } else if (secCur === 'store') {
    html += srow('Catálogos de apps', 'Separados por comas: repositorios F-Droid o catálogos .json propios.', '<input class="f field" data-a="repo" style="width:380px;height:44px;font-size:14px" value="' + esc(S.repos) + '" spellcheck="false">') +
      srow('Actualizar el catálogo', STORE ? STORE.apps.length + ' apps · actualizado ' + ago(STORE.time) : 'Todavía no se ha descargado.', bt('refresh', 'Actualizar', 'reload')) +
      srow('Permitir instalar apps', 'Activa «Orígenes desconocidos» en Seguridad de Android para poder instalar.', bt('security', 'Abrir Seguridad', 'shield')) +
      srow('Certificados modernos', 'Incluidos: la Tienda, las descargas y el navegador funcionan con webs actuales (Let\u2019s Encrypt y otras).', ic('check'));
  } else if (secCur === 'apps') {
    html += srow('Aplicaciones instaladas', AAPPS.length + ' apps de Android.', bt('apprefresh', 'Actualizar lista', 'reload')) +
      srow('Gestionar aplicaciones', 'Desinstalar, borrar datos o forzar cierre.', bt('appman', 'Abrir', 'android')) +
      srow('Fila «Tus aplicaciones»', 'Vuelve al orden de fábrica.', bt('resetdock', 'Restablecer', 'restart'));
  } else if (secCur === 'sys') {
    var x = J(call('getSysInfo')) || {}, used = x.ramTotal ? Math.round((x.ramTotal - x.ramAvail) / x.ramTotal * 100) : 0;
    html += srow('SmartLife OS', 'Versión 2.0 · ' + esc((x.maker || '') + ' ' + (x.model || '')) + ' · Android ' + esc(x.android || '?'), '') +
      srow('Memoria RAM', x.ramTotal ? fmtSize(x.ramTotal - x.ramAvail) + ' en uso de ' + fmtSize(x.ramTotal) + '<span class="bar" style="display:block;margin-top:8px;width:320px"><span style="display:block;height:100%;width:' + used + '%;background:#fff"></span></span>' : '—', '');
    storages(true).forEach(function (d) { html += srow(esc(d.name), fmtSize(d.free) + ' libres de ' + fmtSize(d.total), ''); });
    html += srow('Fecha y hora', 'Se ajusta desde Android.', bt('date', 'Abrir', 'android')) +
      srow('Ajustes de Android', 'Todas las opciones del sistema original.', bt('android', 'Abrir', 'android')) +
      srow('Reiniciar la interfaz', 'Recarga SmartLife OS sin apagar la TV.', bt('reload', 'Reiniciar', 'reload')) +
      srow('Restablecer SmartLife OS', 'Borra preferencias, favoritos e historial. Tus apps y archivos no se tocan.', bt('factory', 'Restablecer', 'restart'));
  }
  v.innerHTML = html;
  v._y = 0; setTf(v, 'translateY(0)');
  $$('[data-a]', v).forEach(function (b) { b.onclick = function () { seAct(b.getAttribute('data-a')); }; });
  var rp = $('[data-a="repo"]', v);
  if (rp) { rp.onclick = null; rp._enter = function (val) { S.repos = val.replace(/^\s+|\s+$/g, '') || DEF.repos; saveS(); toast('Catálogos guardados. Actualiza para cargarlos.', 'check'); }; }
  if (keepA) { var k = $('[data-a="' + keepA + '"]', v); if (k) setFocus(k, true); }
}
/* Prueba lo que Netflix y Disney+ exigen para reproducir: reproductor por fragmentos (MSE)
   y protección Widevine (EME). Se ejecuta en el motor de páginas de esta TV. */
function drmTest() {
  var v = D.createElement('video'), res = [], done = false;
  var mse = !!(W.MediaSource || W.WebKitMediaSource);
  var MS = W.MediaSource || W.WebKitMediaSource;
  var h264 = mse && MS.isTypeSupported ? MS.isTypeSupported('video/mp4; codecs="avc1.42E01E, mp4a.40.2"') : false;
  res.push(['Reproductor por fragmentos (MSE)', mse && h264]);
  var oldEme = !!(v.canPlayType && (v.canPlayType('video/mp4', 'com.widevine.alpha') || (v.webkitGenerateKeyRequest && v.canPlayType('video/mp4; codecs="avc1.42E01E"', 'com.widevine.alpha'))));
  function show(wv) {
    if (done) return;
    done = true;
    res.push(['Protección Widevine (DRM)', wv]);
    var okAll = res[0][1] && wv;
    dialog('<h3>' + (okAll ? 'Compatible' : 'No compatible') + '</h3>' +
      res.map(function (r) { return '<p style="margin:0 0 6px">' + (r[1] ? '✓ ' : '✗ ') + esc(r[0]) + ': ' + (r[1] ? 'disponible' : 'no disponible') + '</p>'; }).join('') +
      '<p>' + (okAll ? 'El navegador de SmartLife tiene lo necesario. Prueba a reproducir algo en Netflix o Disney+.'
        : 'El navegador de SmartLife no puede reproducir Netflix ni Disney+ en esta TV: Android 4.4 no trae la protección que exigen. Se puede iniciar sesión y ver el catálogo, pero no reproducir.') + '</p>' +
      '<p style="color:#9aa1b5">Firefox no se puede comprobar desde aquí: ábrelo, entra en netflix.com o disneyplus.com y dale a reproducir a cualquier título.</p>',
      [{ l: 'Entendido', i: 'check', pri: true }]);
  }
  if (navigator.requestMediaKeySystemAccess) {
    try {
      navigator.requestMediaKeySystemAccess('com.widevine.alpha', [{ videoCapabilities: [{ contentType: 'video/mp4; codecs="avc1.42E01E"' }] }])
        .then(function () { show(true); }, function () { show(false); });
    } catch (e) { show(oldEme); }
    setTimeout(function () { show(false); }, 4000);
  } else show(oldEme);
}
function pickInput(kind, all) {
  var list = J(call('tvApps', all ? 'all' : '')) || [];
  if (!list.length && !all) { pickInput(kind, true); return; }
  if (!list.length) { dialog('<h3>No encontré apps de TV</h3><p>Tu TV no tiene ninguna app que parezca la de TV del fabricante. Usa el botón Fuente o Input del mando.</p>', [{ l: 'Cerrar', i: 'close' }]); return; }
  dialog('<h3>' + esc(SYS[kind].n) + '</h3><p>Elige la pantalla que abre esta entrada. Las primeras son las más probables. Después pulsa «Probar».</p>',
    list.map(function (x) {
      return { l: x.app + ' · ' + x.label, i: 'tv', fn: function () { S.inputs[kind] = { pkg: x.pkg, cls: x.cls, app: x.app, label: x.label }; saveS(); seRender('test:' + kind); toast(SYS[kind].n + ' asignada.', 'check'); } };
    }).concat(all ? [] : [{ l: 'Ver todas las apps del sistema', i: 'apps', fn: function () { pickInput(kind, true); } }]).concat([{ l: 'Cancelar', i: 'close' }]));
}
function seAct(a) {
  if (a.indexOf('ac:') === 0) { S.accent = a.slice(3); applyLook(); }
  else if (a.indexOf('sc:') === 0) { S.scale = +a.slice(3); applyScale(); }
  else if (a === 'anim' || a === 'lite' || a === 'h24' || a === 'fast') { S[a] = !S[a]; applyLook(); tick(); if (a === 'fast') renderHome(); }
  else if (a.indexOf('brapp:') === 0) { S.brApp = a.slice(6); toast(a.slice(6) === 'firefox' ? 'Las webs se abrirán en Firefox.' : 'Las webs se abrirán en el navegador de SmartLife.', 'check'); }
  else if (a === 'ffinstall') { installFirefox(); return; }
  else if (a === 'drmtest') { drmTest(); return; }
  else if (a === 'ffguide') {
    dialog('<h3>Firefox más rápido</h3>' +
      '<p style="margin:0 0 6px">SmartLife ya libera memoria y se detiene por completo cuando abres Firefox. Además, dentro de Firefox (menú ⋮ → Ajustes):</p>' +
      '<p style="margin:0 0 6px">1. <b>Privacidad → Protección contra rastreo: activada.</b> Bloquea rastreadores: las páginas cargan bastante más rápido.</p>' +
      '<p style="margin:0 0 6px">2. <b>Avanzado → Restaurar pestañas: no.</b> Firefox arranca vacío y más rápido.</p>' +
      '<p style="margin:0 0 6px">3. <b>Avanzado → Mostrar imágenes: solo con Wi-Fi o bloqueadas</b> si quieres máxima velocidad para leer.</p>' +
      '<p>4. Cierra las pestañas que no uses: cada una ocupa memoria.</p>',
      [{ l: 'Abrir Firefox', i: 'browser', pri: true, fn: function () { openFirefox(''); } }, { l: 'Cerrar', i: 'close' }]);
    return;
  }
  else if (a.indexOf('br:') === 0) { S.br[a.slice(3)] = !S.br[a.slice(3)]; call('browserConfig', JSON.stringify(S.br)); }
  else if (a.indexOf('tz:') === 0) { S.br.text = +a.slice(3); call('browserConfig', JSON.stringify(S.br)); }
  else if (a === 'clearhist') { S.history = []; S.recents = S.recents.filter(function (r) { return r.k.indexOf('web:') !== 0; }); homeDirty = true; toast('Historial borrado.', 'check'); }
  else if (a.indexOf('test:') === 0) { openSource(a.slice(5)); return; }
  else if (a === 'srcmenu') { sourceMenu(); return; }
  else if (a.indexOf('auto:') === 0) { delete S.inputs[a.slice(5)]; }
  else if (a.indexOf('pick:') === 0) { pickInput(a.slice(5)); return; }
  else if (a === 'v-' || a === 'v+') changeVol(a === 'v+' ? 1 : -1);
  else if (a === 'wifi') call('openSettings', 'wifi');
  else if (a === 'netmore') call('openSettings', 'net');
  else if (a === 'sound') call('openSettings', 'sound');
  else if (a === 'security') call('openSettings', 'security');
  else if (a === 'appman') call('openSettings', 'apps');
  else if (a === 'date') call('openSettings', 'date');
  else if (a === 'android') call('openSettings', 'main');
  else if (a === 'refresh') { storeState = { state: 'loading', pct: 0 }; call('storeRefresh', S.repos); toast('Actualizando el catálogo…', 'download'); }
  else if (a === 'apprefresh') { loadApps(); homeDirty = true; toast('Lista actualizada.', 'check'); }
  else if (a === 'resetdock') { S.dock = null; loadApps(); homeDirty = true; toast('Fila restablecida.', 'check'); }
  else if (a === 'reload') { W.location.reload(); return; }
  else if (a === 'factory') {
    dialog('<h3>¿Restablecer SmartLife OS?</h3><p>Se borrarán preferencias, favoritos, historial y el orden de las apps. Tus apps y archivos no se tocan.</p>',
      [{ l: 'Sí, restablecer', i: 'restart', pri: true, fn: function () { try { W.localStorage.removeItem('sltv'); } catch (e) { /* nada */ } W.location.reload(); } }, { l: 'Cancelar', i: 'close' }]);
    return;
  } else return;
  saveS();
  seRender(a);
}

/* =========================================================
   Estado: reloj, red, volumen, energía
   ========================================================= */
function tick() {
  var d = new Date(), hh = d.getHours(), mm = pad2(d.getMinutes());
  var t = S.h24 ? pad2(hh) + ':' + mm : ((hh % 12) || 12) + ':' + mm + (hh < 12 ? ' a. m.' : ' p. m.');
  $('#clock').textContent = t;
}
function netText(n) { return n.type === 'wifi' ? 'Wi‑Fi · ' + (n.ssid || 'conectado') : n.type === 'ethernet' ? 'Conectado por cable' : n.type === 'other' ? 'Conectado' : 'Sin conexión'; }
function updateNet() {
  NET = J(call('getNet')) || { type: 'none' };
  $('#net').innerHTML = NET.type === 'wifi' ? wifiIcon(NET.level) : ic(NET.type === 'none' ? 'netoff' : 'ethernet');
}
function updateVol() { VOL = J(call('getVolume')) || VOL; }
function changeVol(d) { updateVol(); var v = clamp(VOL.cur + d, 0, VOL.max); call('setVolume', v); VOL.cur = v; }
function powerMenu() {
  dialog('<h3>Energía</h3><p>Elige qué quieres hacer.</p>', [
    { l: 'Reiniciar la TV', i: 'restart', fn: function () { call('power', 'reboot'); } },
    { l: 'Apagar la TV', i: 'power', fn: function () { call('power', 'off'); } },
    { l: 'Ajustes de Android', i: 'android', fn: function () { call('openSettings', 'main'); } },
    { l: 'Reiniciar la interfaz', i: 'reload', fn: function () { W.location.reload(); } },
    { l: 'Cancelar', i: 'close' }
  ]);
}

/* =========================================================
   Apariencia y escala
   ========================================================= */
function applyLook() {
  var r = $('#os');
  r.classList.toggle('lite', !!S.lite || !!S.fast);
  r.classList.toggle('anim', !!S.anim);
  r.classList.toggle('fast', !!S.fast);
  var a = S.accent, st = $('#accent');
  st.textContent = '.ri.cur:before,.bar div,.tg.on,.brload{background:' + a + '}.card.moving{box-shadow:0 0 0 3px ' + a + '}';
  applyScale();
}
function applyScale() {
  var vw = W.innerWidth || 1280, vh = W.innerHeight || 720, s = Math.min(vw / 1280, vh / 720);
  Z = s;
  var os = $('#os');
  // el lienzo de 1280×720 se escala para llenar la pantalla; «Tamaño de la interfaz» agranda el contenido
  setTf(os, '');
  os.style.zoom = s === 1 ? '' : String(s);
  os.style.left = Math.round((vw - 1280 * s) / 2 / s) + 'px';
  os.style.top = Math.round((vh - 720 * s) / 2 / s) + 'px';
  var k = S.scale || 1, pg = $('#pages');
  setTf(pg, k === 1 ? '' : 'scale(' + k + ')');
  pg.style.webkitTransformOrigin = pg.style.transformOrigin = '0 0';
  pg.style.width = Math.round(1280 / k) + 'px';
  pg.style.height = Math.round((720 - 76) / k) + 'px';
  pg.style.right = 'auto'; pg.style.bottom = 'auto';
  syncBrowser();
}

/* =========================================================
   Arranque
   ========================================================= */
function buildShell() {
  var os = $('#os'), rail = '<span class="ri logo"><span class="badge-logo">' + ic('logo') + '</span></span>';
  RAIL.forEach(function (r) { rail += '<button class="f ri" data-p="' + r[0] + '">' + ic(r[2]) + '<span class="lb">' + r[1] + '</span></button>'; });
  os.innerHTML = '<div id="ambient"><span class="a1"></span><span class="a2"></span><span class="a3"></span></div><div id="pages"></div>' +
    '<div id="rail"><div class="rline"></div><div class="rbg fx"></div><div class="rlist">' + rail + '<span class="sp"></span>' +
    '<div id="status"><span id="net"></span><b id="clock"></b></div>' +
    '<button class="f ri" data-a="power">' + ic('power') + '<span class="lb">Energía</span></button></div></div>' +
    '<div id="pop" hidden></div><div id="player" hidden></div><div id="modal" hidden></div><div id="toasts"></div>' +
    '<div id="splash"><span class="badge-logo big">' + ic('logo') + '</span><b>SmartLife</b><small>Tu TV, más simple</small></div><style id="accent"></style>';
  $$('.ri .lb').forEach(function (l) { l.classList.add('fx'); });
  $$('.ri[data-p]').forEach(function (b) { b.onclick = function () {
    var p = b.getAttribute('data-p');
    if (p === 'tv') openSource('tv');
    else if (p === 'browser' && useFirefox()) openFirefox('');
    else go(p);
  }; });
  $('.ri[data-a="power"]').onclick = powerMenu;
}
function boot() {
  buildShell();
  applyLook();
  loadApps();
  storages();
  loadStore();
  tick();
  updateNet();
  setInterval(tick, 15000);
  setInterval(updateNet, 30000);
  W.addEventListener('resize', applyScale);
  setTimeout(function () { call('findMedia'); }, 4000);
  setTimeout(function () { loadMovies('comedy', function () { loadMovies('romance', function () { if (page === PAGES.home && !popEl && !modalEl) renderRows(true); }); }); }, 7000);
  // Firefox viene dentro de SmartLife: se instala solo la primera vez (hasta 2 intentos si se cancela)
  setTimeout(function () {
    if (hasFirefox() || (S.ffTries || 0) >= 2 || call('hasBundled', 'firefox-68.apk') !== 'yes') return;
    S.ffTries = (S.ffTries || 0) + 1;
    saveS();
    toast('Instalando Firefox como navegador. Si Android lo pide, pulsa «Instalar».', 'browser');
    call('installBundled', 'firefox-68.apk');
  }, 6000);
  call('browserConfig', JSON.stringify(S.br));
  go('home');
  setTimeout(function () {
    var s = $('#splash');
    s.classList.add('out');
    setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 500);
  }, 450);
}

/* llamadas desde la parte nativa (MainActivity) */
var OS = W.OS = {
  back: back,
  ok: function () { if (isTyping()) call('showKeyboard'); else ok(); },
  longOk: function () { openOptions(F.cur); },
  menuKey: function () { if (F.cur && F.cur.getAttribute('data-m')) openOptions(F.cur); else setZone('rail'); },
  home: function () { closeModal(); closePop(); closePlayer(); go('home'); },
  mediaKey: function (c) { if (playerOpen) plCmd(c === 'toggle' ? 'toggle' : c); },
  onResume: function () { tick(); updateNet(); INSTALLED = J(call('installedVersions')) || INSTALLED; if (page && page.id === 'store') PAGES.store.render(true); },
  lowMemory: function () { ICO = {}; THUMB = {}; thumbOrder = []; toast('La TV tiene poca memoria libre; se liberaron imágenes en caché.', 'info'); },
  onEvent: function (name, data) {
    var d = J(data);
    if (name === 'usb') {
      storages(true);
      toast(d && d.state === 'mounted' ? 'USB conectado. Buscando fotos y vídeos…' : 'USB desconectado.', 'usb');
      MEDIA = null; APKS = null; call('findMedia');
      if (page && page.id === 'media') PAGES.media.render();
    } else if (name === 'net') updateNet();
    else if (name === 'apps') {
      var hadFf = hasFirefox();
      loadApps(); homeDirty = true;
      if (!hadFf && hasFirefox() && S.brApp !== 'smartlife') toast('Firefox instalado: ahora es tu navegador.', 'check');
      if (page && page.id === 'apps') PAGES.apps.render();
      if (page && page.id === 'store') PAGES.store.render(true);
      if (page && page.id === 'home') renderHome(true);
    } else if (name === 'media') {
      var sig = (d || []).map(function (m) { return m.p; }).join('|');
      if (sig === mediaSig && MEDIA) return;
      mediaSig = sig;
      MEDIA = d || [];
      homeDirty = true;
      if (page && page.id === 'home' && !popEl && !modalEl && !playerOpen && !moving) renderRows(true);
      if (page && page.id === 'media') PAGES.media.render();
    } else if (name === 'thumb') { if (d) gotThumb(d.p, d.d); }
    else if (name === 'store') {
      storeState = d || { state: 'error' };
      if (storeState.state === 'ready') { loadStore(); toast('Catálogo listo: ' + (STORE ? STORE.apps.length : 0) + ' apps compatibles.', 'store'); homeDirty = true; }
      if (page && page.id === 'store' && (storeState.state !== 'loading' || storeState.pct % 10 === 0)) PAGES.store.render(true);
    } else if (name === 'dl') {
      if (!d) return;
      var x = DL[d.id] || (DL[d.id] = { name: d.id, pct: 0 });
      x.state = d.state; x.pct = d.pct || x.pct; x.path = d.path || x.path; x.msg = d.msg;
      if (d.state === 'error') toast(d.msg || 'La descarga falló.', 'info');
      if (page && page.id === 'store') PAGES.store.render(true);
      if (modalEl) { var bar = $('.dlg .bar', modalEl); if (bar) { bar.hidden = d.state !== 'progress'; $('div', bar).style.width = x.pct + '%'; } }
    } else if (name === 'apks') { APKS = d || []; if (page && page.id === 'store') PAGES.store.render(true); }
    else if (name === 'power' && data !== 'ok') {
      dialog('<h3>No se puede desde aquí</h3><p>Tu TV no deja que las aplicaciones la apaguen o la reinicien. Usa el botón de encendido del mando.</p>', [{ l: 'Entendido', i: 'check', pri: true }]);
    } else if (name === 'br') {
      if (!d) return;
      var el = PAGES.browser.el;
      if (!el) return;
      $('#p-browser .brbar').parentNode.classList.toggle('brl', !!d.loading);
      if (d.url) { BR.url = d.url; if (!isTyping()) $('[data-a="url"]', el).value = d.url; if (isTvSite(d.url) !== !!BR.imm && F.cur === $('.brpage', el)) { brImm(isTvSite(d.url)); syncBrowser(); } }
      if (d.title) BR.title = d.title;
      if (!d.loading && d.url) addHistory(d.url, d.title || domain(d.url));
      $('.brpage', el).innerHTML = ic('browser') + '<b>' + esc(BR.title || domain(BR.url)) + '</b><span>' + (isTvSite(BR.url) ? 'YouTube para TV · Menú: volver a esta barra' : 'OK para usar la página · Atrás: página anterior · Menú: volver a esta barra') + '</span>';
      brStar();
    } else if (name === 'key' && data !== 'ok') {
      toast('Tu TV no aceptó la tecla. Asigna la app de TV en Ajustes → Entradas de TV.', 'info');
    } else if (name === 'fetch') {
      if (d && FETCHCB[d.id]) { var cb = FETCHCB[d.id]; delete FETCHCB[d.id]; cb(d); }
    } else if (name === 'brssl') {
      toast('Esta web tiene un certificado de seguridad no válido y no se abrió para protegerte.', 'shield');
    } else if (name === 'brfocus') {
      if (page === PAGES.browser) { brImm(false); syncBrowser(); setFocus($('[data-a="url"]', PAGES.browser.el)); }
    }
  }
};

if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', boot);
else boot();
})();
