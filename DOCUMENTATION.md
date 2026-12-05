# SmartLife OS 11.0 — Documentación técnica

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

Clave `sltv` en `localStorage`, versión `v: 11`. Copia `sltv.bak` antes de cada guardado.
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
