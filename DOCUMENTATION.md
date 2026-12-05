# SmartLife OS 11.0 Lumen Edition — Documentación técnica

## 1. Qué es

Un lanzador (pantalla de inicio, `HOME`) para televisores con **Android 4.4 KitKat (API 19)**,
pensado para la Smartlife SL-TV49LDSMT (4 GB de almacenamiento). No reemplaza Android: se instala
como una app y se elige como pantalla de inicio.

## 2. Arquitectura

```
MainActivity (Java)            ─ ventana, teclas del mando, receptores (USB, red, apps), navegador nativo aislado
 ├─ WebView de la interfaz     ─ assets/os/index.html + os.css + os.js (ES5)
 │    └─ window.Android        ─ OsBridge: métodos @JavascriptInterface (respuestas JSON)
 ├─ WebView del navegador      ─ SIN puente; bloqueo de anuncios, verificación TLS extra, pagenav.js
 ├─ OsBridge  ─ apps, archivos, multimedia, tienda, descargas, instalación, sistema, TV, diagnóstico
 ├─ Guard     ─ validación de rutas, URLs, teclas y nombres (sin dependencias de Android; tiene pruebas)
 ├─ Diag      ─ registro de errores (Error Center), filesDir/diag.json, 200 entradas, 7 días
 ├─ Net       ─ HTTP con TLS 1.2 y raíces modernas (assets/certs) en KitKat
 ├─ Store     ─ catálogos F-Droid en streaming, filtrados por API y ABI
 └─ StreamProxy ─ puente local 127.0.0.1 con clave por sesión para reproducir vídeo https
```

- Sin dependencias externas ni AndroidX. `minSdk 19`, `targetSdk 22`, `compileSdk 34`.
- Android → interfaz: `MainActivity.sendEvent(nombre, datos)` → `OS.onEvent(nombre, datos)`.
- Interfaz → Android: `call('método', ...)` en `os.js`; si el método lanza una excepción se registra en el Error Center.
- Lienzo lógico de 1280×720 escalado con `zoom` a la pantalla real (probado a 1280×720, 1366×768 y 1920×1080).

## 3. Seguridad

| Tema | Cómo se resuelve |
|---|---|
| Puente nativo | Solo la interfaz local (`file:///android_asset`) lo recibe. El navegador no. Todo parámetro se valida con `Guard`. |
| Archivos | `Guard.pathAllowed`: dentro de las raíces de `getStorages()` + almacenamiento externo, con ruta canónica. Las raíces no se pueden borrar. |
| Red | `Guard.publicHttpUrl`: solo `http/https` a internet. Rechaza `localhost`, `.local`, IP privadas, de enlace local, CGNAT, multidifusión, IPv6 locales y formatos numéricos raros. |
| Teclas simuladas | Solo 170 (TV) y 178 (Fuente). |
| Instalación | Siempre la confirma la persona en el instalador de Android. Las apps incluidas exigen SHA-256 correcto. |
| Puente de vídeo | Clave aleatoria de 128 bits por sesión, solo URLs públicas, máximo 4 conexiones. |
| WebView de la interfaz | `allowFileAccessFromFileURLs=false`, `allowUniversalAccessFromFileURLs=false`, no navega fuera de sus archivos. |
| TLS | Nunca se aceptan errores SSL a ciegas: solo `SSL_UNTRUSTED` y solo si el mismo certificado valida con las raíces incluidas. |

## 4. Instalación de apps incluidas (Firefox 68, SkyTube TV)

1. `bundledInfo(nombre)` → tamaño, espacio libre (descargas y sistema), paquete, versión incluida e instalada, si hay huella.
2. La persona pulsa **Instalar** → `installBundled(nombre)`:
   espacio suficiente → copia a `Descargas/SmartLife` con eventos `inst` (`copy`, `verify`) y opción `cancelInstall` →
   SHA-256 igual al de `assets/bundled/manifest.json` → `getPackageArchiveInfo` con el paquete esperado →
   si ya está instalada esa versión o una más nueva: `already` → si no, `confirm` y se abre el instalador de Android.
3. `ACTION_PACKAGE_ADDED` → `onPackageAdded` borra la copia temporal.

El manifiesto lo genera `tools/bundle-manifest.sh` en la compilación (GitHub Actions).

## 5. Preferencias

Clave `sltv` en `localStorage`, versión `v: 12` (Lumen: `theme` = `lumen` | `noche` | `solido`). Copia `sltv.bak` antes de cada guardado.
`validPrefs` comprueba el tipo de cada clave, enumeraciones (`brApp`, `start`, `theme`, `fxSort`), rango de `scale` y formato de `accent`.
Si `sltv` está dañada se usa `sltv.bak`; si tampoco sirve, valores de fábrica. `migratePrefs` solo añade o corrige.

## 6. Error Center

`Diag.log(categoría, mensaje, posible solución, excepción)`. Categorías usadas: apps, archivos, descargas, instalación,
multimedia, navegador, navegación, preferencias, puente, red, seguridad, sistema, sonido, tienda, tv, vídeo, interfaz, diagnóstico.
Bridge: `diagList()`, `diagClear()`, `diagLog(cat, msg)`. Los mensajes se recortan a 300 caracteres y las rutas a su nombre final.

## 7. Rendimiento

- `S.fast` (modo rendimiento) activa `.fast` y `.lite` en `#os`: sin animaciones, sombras ni fondo animado.
- `thumbMax()`: 0 (miniaturas apagadas), 36 (modo rendimiento) o 90.
- `lowBg()`: red cada 120 s en lugar de 30 s; búsqueda de multimedia a los 10 s en lugar de 4 s.
- `navigate()`: busca primero en la fila (`.hs`) actual o la fila vecina; solo si no hay destino mide toda la pantalla.
- Cachés `icons/` y `thumbs/` limitadas a 20 MB; «Liberar memoria» las baja a 8 MB, libera la WebView oculta y descarta pantallas reconstruibles.

## 8. Navegación con el mando

| Tecla | Acción |
|---|---|
| Flechas | Mover el foco |
| OK / Centro | Abrir |
| OK mantenido / Menú (con opciones) | Menú de opciones |
| Menú (sin opciones) | Centro de control (Menú de nuevo lo cierra) |
| Atrás | Cerrar diálogo / volver |
| Inicio | Pantalla de inicio |

Ajustes → Navegación → *Depuración de la navegación* muestra cada salto (dirección, elementos medidos, tiempo)
y registra en el Error Center los puntos sin destino.

## 9. Compilar

Ver `INSTALAR.md` para la TV. Para compilar:

```bash
gradle assembleRelease
```

Requiere Android SDK (compileSdk 34) y Java 17. En GitHub Actions (`.github/workflows/apk.yml`) se compila
SkyTube TV, se descarga Firefox 68.11.0 de Mozilla, se genera el manifiesto de integridad, se ejecutan las
pruebas de `Guard` y se publica `SmartLifeOS.apk` (con las dos apps dentro) en Releases.

Pruebas sin Android:

```bash
javac -d build/gt app/src/main/java/os/smartlife/desktop/Guard.java app/src/test/java/os/smartlife/desktop/GuardTest.java && java -cp build/gt os.smartlife.desktop.GuardTest
```

## 10. Sistema visual LUMEN

Todo el estilo vive en `assets/os/os.css`, ordenado por componentes. No hay variables CSS (el WebView de
Android 4.4 no las admite): los tokens están escritos en la cabecera del archivo y se repiten a mano.

| Token | Valor |
|---|---|
| Fondos | `#0B1014` (tinta), `#11191F` (grafito), `#151D23` (superficie), `#202B33` (elevada), `#26333B` (sutil) |
| Acento | `#78BFB7` verde agua (selección, acciones, indicadores) · `#92D2C8` claro |
| Secundario | `#E6B879` ámbar (fecha, encabezados de sección, avisos) |
| Texto | `#F1F3EF`, `#A7B0AD`, `#737F7D` · borde `#2A373C` · error `#E08A80` |
| Tipo | titular 42/300 · hora 32/300 · sección 22/500 · nombre de app 15 · pie 13 (Roboto del sistema) |
| Márgenes | 56 px a los lados (zona segura) · lienzo 1280 × 720 escalado con `zoom` |
| Foco | controles: relleno de acento y texto `#0B1014`; tarjetas: borde de 1 px + escala 1.04 |
| Movimiento | 120–200 ms (240 ms el panel lateral), solo `transform` y `opacity`, solo con `#os.anim` |

| Componente (concepto) | Clases reales |
|---|---|
| LumenHeader | `#rail`, `.ri`, `.mark`, `.wm`, `#status`, `#clock`, `#cdate` |
| LumenHero | `.hero` (`.hglow`, `.hring`, `.hart`, `.hbg` + `.hscrim` con foto local, `.hx`, `.avail`, `.hacts`) |
| LumenSectionTitle | `.row h3` (+ `small`) |
| Estante de favoritos | `.row.r-fav` |
| LumenAppItem / LumenAppGrid | `.card.c-app` (+ `.tl`), `.grid` |
| Fichas de sistema | `.row.r-chip .c-app` |
| LumenFooter | `.foot` |
| LumenSidebar / LumenPanel | `.se`, `.se-nav`, `.sn`, `.se-main`, `.se-hd`, `.srow`, `h4.shd` |
| LumenControl | `.btn` (`.pri`, `.on`, `.sm`), `.ib`, `.tab`, `.tg`, `.sw`, `.field`, `.bar`, `.mbar` |
| LumenDialog | `#modal .dlg`, `#pop .mi`, `.toast`; panel lateral `#modal.sheet .dlg.ccw` |

Variantes en `#os`: `.anim` (animaciones), `.fast` (modo rendimiento: sin transiciones ni escala),
`.lite` (sin sombras), `.th-noche`, `.th-solido`. El acento que elige la persona se inyecta en
`<style id="accent">` desde `applyLook()` y solo cambia la selección y los indicadores.

`logoBg(color)` y `applyIcon()` tiñen la superficie de una tarjeta con un 10 % del color de la marca o del
icono real (nunca un fondo saturado). El héroe (`heroPick()`) usa solo `S.recents`; sin datos muestra
YouTube (SkyTube si está instalada). La foto de fondo solo sale de `MEDIA` (archivos locales), nunca de internet.
