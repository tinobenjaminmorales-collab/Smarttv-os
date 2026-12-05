# SmartLife OS 11.0 Lumen Edition — Informe de pruebas

Fecha: 5 de diciembre de 2026. El rediseño LUMEN solo cambia la interfaz (`os.css`, `os.js`); el código
Java no cambió respecto a la 11.0, así que los apartados 2, 5 y 6 siguen valiendo tal cual.

## Lumen: pruebas repetidas tras el rediseño

| Prueba | Resultado |
|---|---|
| `os.js` y `pagenav.js` son ES5 válido | Verificado |
| Pruebas funcionales (Playwright, 1280×720, con simulación del puente) | **24 correctas, 0 fallidas, 0 errores JS** — Verificado |
| Preferencias, migración (ahora v12: «amanecer» → «lumen», azul antiguo → verde agua), resoluciones y navegación | **9 correctas, 0 fallidas** — Verificado |
| Ajustes tiene 8 categorías (nueva: Almacenamiento) | Verificado |
| Centro de control cabe entero en 720 px (antes de corregirlo se cortaba el último bloque) | Verificado en captura |

## Lumen: revisión visual (capturas reales en Chromium de escritorio)

Se capturaron y revisaron: Inicio (sin datos y con una foto reciente), Favoritos con foco, fila Sistema,
Entradas de la TV, Aplicaciones, Centro de control, Ajustes (Apariencia, Navegación, Sistema), Archivos,
Galería, Tienda, Buscar, Navegador, Reproductor con indicador de volumen, diálogo de Energía y menú de
opciones; Inicio también a 1366×768 y 1920×1080, en modo rendimiento y con animaciones.

Problemas encontrados en la revisión y corregidos:
1. El Centro de control se salía por abajo en 720 px → bloques más compactos, cerrar en la cabecera.
2. La luz del héroe se cortaba con un borde recto → luz y anillos dentro del área del héroe.
3. El botón «YouTube» salía repetido cuando YouTube ya era el destacado → se omite.
4. Los fondos de las apps eran colores saturados → grafito teñido al 10 % con el color del icono.
5. Las fichas de Sistema heredaban el fondo de color → fichas transparentes con icono en cuadro.
6. «1 avisos» → «1 aviso».

No probado: el aspecto en la TV real (el WebView de Android 4.4 puede pintar distinto algunos detalles,
por ejemplo los degradados radiales del héroe o el grosor de las fuentes) — **pendiente de prueba física**.

---

# SmartLife OS 11.0 — Informe de pruebas (base, sin cambios en Java)

Fecha: 5 de diciembre de 2026.

**Estados usados**
- **Verificado**: se ejecutó y pasó.
- **Probado en emulador**: no aplica en esta versión — no hubo emulador de Android 4.4 disponible.
- **Inspeccionado estáticamente**: revisado en el código y compilado, pero no ejecutado.
- **Pendiente de prueba física**: solo se puede confirmar en la TV.

Ninguna prueba se ejecutó en el televisor ni en un emulador de Android. Las pruebas de interfaz se hicieron
en Chromium de escritorio (Playwright) con la simulación del puente (`mock` en `os.js`), que imita las
respuestas de Android pero **no** las sustituye.

## 1. Compilación y sintaxis

| Prueba | Herramienta | Estado |
|---|---|---|
| Las 7 clases Java compilan contra las clases reales de Android 4.4 (API 19) | `javac` + `android-all-4.4_r1` | Verificado |
| `os.js` y `pagenav.js` son ES5 válido (sin `let`, `const`, flechas…) | `acorn --ecma5` | Verificado |
| APK firmado generado por Gradle en GitHub Actions | GitHub Actions (ver §5) | Verificado |

## 2. Pruebas unitarias de `Guard` (sin Android)

`GuardTest`: **32 correctas, 0 fallidas** — Verificado (también se ejecutan en cada compilación de CI).
Cubren: rutas dentro/fuera, `..`, prefijo engañoso (`usb2`), carácter nulo, raíz del sistema, enlace simbólico
hacia fuera; URLs `https`/`http` públicas, `ftp`, `file`, `javascript:`, `localhost`, `127.0.0.1`, `10.x`,
`172.16–31`, `192.168`, `169.254.169.254`, IPv6 `::1`, IPv6 mapeada privada, número decimal, `.local`,
vacía, sin host; teclas permitidas y prohibidas; nombres de archivo con rutas y punto inicial.

## 3. Pruebas funcionales de la interfaz (Playwright, 1280×720)

**24 correctas, 0 fallidas, 0 errores de JavaScript** — Verificado (en navegador, con simulación del puente).

| Prueba | Estado |
|---|---|
| La barra superior cabe en 1280 px (con el nuevo botón de Centro de control) | Verificado |
| La sección Películas ya no existe | Verificado |
| Navegación en filas: derecha, abajo, y arriba vuelve a la tarjeta anterior | Verificado |
| Tecla Menú sin opciones abre el Centro de control; Menú lo cierra | Verificado |
| Volumen +/− actualiza el Centro de control | Verificado |
| El foco se mueve dentro del Centro de control | Verificado |
| Monitor del sistema muestra datos; Diagnóstico abre su resultado | Verificado |
| Centro de errores lista entradas; «Borrar todo» (con confirmación) lo vacía | Verificado |
| Ajustes tiene 8 categorías | Verificado |
| Modo rendimiento se alterna; «Liberar memoria» informa la RAM libre | Verificado |
| Tema Noche se aplica | Verificado |
| Prueba DRM muestra formato, códec, MSE, EME y Widevine por separado. En Chromium de escritorio sin Widevine el resultado fue «No compatible / Widevine: No (NotSupportedError)», que es correcto | Verificado |
| Instalar una app incluida muestra tamaño, espacio libre, versión e integridad antes de hacer nada | Verificado |
| Progreso de instalación y aviso final de confirmar en Android | Verificado (simulado) |
| Ocultar una app la quita de la lista; la pestaña Ocultas la muestra | Verificado |
| Archivos: ordenar cambia a Fecha | Verificado |
| El foco se recupera en `onResume` si el elemento desapareció | Verificado |
| Depuración de navegación visible | Verificado |

## 4. Preferencias, resoluciones y rendimiento de la navegación (Playwright)

**9 correctas, 0 fallidas** — Verificado.

| Prueba | Resultado |
|---|---|
| JSON de preferencias dañado → se recupera la copia de seguridad y se avisa | Verificado |
| Migración 10.x → 11: quita `ffTries`, corrige un tipo inválido, conserva acento y tamaño | Verificado |
| Dañado y sin copia → valores de fábrica y la interfaz arranca | Verificado |
| Valores fuera de rango (`scale: 9`, acento inválido, página inexistente) → fábrica; los válidos se mantienen | Verificado |
| Arranca en la página elegida en Ajustes | Verificado |
| 1920×1080: el lienzo llena la pantalla | Verificado |
| 1366×768: el lienzo llena la pantalla (1365×768 por redondeo) | Verificado |
| 1280×720: el lienzo llena la pantalla | Verificado |
| En las filas de Inicio cada pulsación mide solo la fila (6 elementos, < 1 ms en escritorio) | Verificado en escritorio; tiempo en la TV **pendiente de prueba física** |

Capturas: Inicio a 720p, 1366×768 y 1080p; Centro de control; Monitor; Diagnóstico; Centro de errores;
las categorías de Ajustes; tema Noche; prueba DRM; confirmación de instalación; apps ocultas; Archivos; depuración.

## 5. Compilación en CI

Compilación 47466106207 (commit `8cd8ad1`, release `v1.0.36`): **todos los pasos correctos** — Verificado.
SkyTube TV compilado, Firefox 68.11.0 descargado de Mozilla, manifiesto de integridad generado, pruebas de
`Guard` superadas en CI, `SmartLifeOS.apk` firmado (55,8 MB).

Comprobado sobre el APK publicado: contiene `firefox-68.apk` (org.mozilla.firefox 68.11.0), `skytube-tv.apk`
(free.rm.skytube.tv 3.005) y `manifest.json`; el SHA-256 de cada APK incluido coincide con el del manifiesto,
y `os.js` empaquetado es el de la 11.0 — Verificado.

## 6. Inspeccionado estáticamente (compila, no ejecutado en Android)

| Parte | Notas |
|---|---|
| `OsBridge`: validaciones con `Guard` en `listDir`, `openFile`, `deleteFile`, `thumb`, `installApk`, `download`, `fetchText`, `proxyUrl`, `injectKey`, `launchActivity`, `browserGo` | La lógica de validación sí está verificada (§2) |
| `installBundled`: espacio, copia cancelable, SHA-256, paquete esperado, versión ya instalada, borrado de la copia al instalarse | Pendiente de prueba física |
| `StreamProxy`: 403 sin clave, 400 con URL privada, 503 con más de 4 conexiones | No se pudo ejecutar fuera de Android (usa `Diag`/`android.util.Log`) |
| `Diag`: persistencia en `diag.json`, 200 entradas, 7 días, escritura atómica | Pendiente de prueba física |
| `getSysInfo` ampliado (pantalla real, memoria del sistema, versión de la app, caché) | Pendiente de prueba física |
| Recorte de cachés a 20 MB al arrancar | Pendiente de prueba física |
| `setAllowFileAccessFromFileURLs(false)`: iconos, miniaturas y fotos deben seguir viéndose | Pendiente de prueba física |
| Lista de apps con indicador «hecha para TV» (Leanback) | Pendiente de prueba física |

## 7. Pendiente de prueba física en la TV

1. Instalar la 11.0 encima de la 10.1 y comprobar que se conservan favoritos y ajustes.
2. Arrancar sin Firefox y comprobar que **no** aparece ningún instalador por sí solo.
3. Instalar Firefox y SkyTube TV desde Ajustes → Aplicaciones (confirmación, progreso, cancelar, instalar).
4. Fotos, miniaturas e iconos visibles (cambio de acceso a archivos).
5. HDMI/AV/TV desde la fila «Entradas de la TV» (teclas simuladas permitidas).
6. Navegador, YouTube para TV, ElisWorld.
7. Prueba DRM en la TV (se espera «No compatible»: Android 4.4 no trae Widevine para el navegador).
8. Centro de control con la tecla Menú del mando real.
9. Fluidez con el modo rendimiento activado.
