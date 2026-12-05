# SmartLife OS — Informe de auditoría (base: versión 10.1)

Fecha: 5 de diciembre de 2026 · Alcance: proyecto fuente completo (no solo el APK).

## Cómo se hizo

- **Fuente auditada:** el repositorio `smartlife-os` completo (Java, HTML/CSS/JS, Manifest, Gradle, CI).
  El APK 10.1 (`v1.0.32`) se generó a partir de este mismo código (commit `97810d1`); su contenido
  (`classes.dex`, `assets/os/*`, `assets/bundled/*`) se corresponde con estas fuentes.
- **Inspección estática** de los 9 archivos de código (4.961 líneas): 6 clases Java, `os.js`, `pagenav.js`,
  `os.css`, `index.html` y `AndroidManifest.xml`.
- **Comprobaciones ejecutadas:** compilación de Java contra las clases reales de Android 4.4 (API 19);
  análisis sintáctico de `os.js` y `pagenav.js` como ES5 estricto; búsquedas dirigidas
  (catch vacíos, temporizadores, entradas sin validar, inserciones de HTML).
- **Lo que no se pudo hacer:** ejecutar en un televisor ni en un emulador de Android 4.4.
  Los fallos marcados «pendiente de prueba física» no se pueden confirmar ni descartar desde aquí.

## Resumen

| Gravedad | Cantidad |
|---|---|
| CRÍTICO | 1 |
| ALTO | 5 |
| MEDIO | 7 |
| BAJO | 4 |

No se encontraron inyecciones de HTML: los datos externos (nombres de apps, archivos, catálogos)
pasan por `esc()` antes de insertarse (inspección estática).

---

## CRÍTICO

### C1 · Instalación de aplicaciones sin consentimiento
- **Archivos / funciones:** `OsBridge.java` → `installBundled()` + `silentInstall()`; `os.js` → `boot()` (instalación de Firefox a los 6 s, hasta 2 intentos con `S.ffTries`).
- **Causa técnica:** al arrancar, SmartLife inicia por su cuenta la instalación de Firefox. En TV con root, `silentInstall()` ejecuta `su -c pm install` y la app se instala **sin ninguna confirmación**.
- **Solución propuesta:** eliminar `silentInstall()` y el disparo en `boot()`. Firefox pasa a ser una app disponible con instalación manual: confirmación previa, tamaño, espacio libre, verificación de integridad (SHA-256), evitar duplicados y opción de cancelar.
- **Riesgo de la modificación:** bajo. Cambia la experiencia (ya no se instala solo), pero no rompe nada.
- **Prueba necesaria:** arrancar sin Firefox y comprobar que no aparece ningún instalador; instalar desde Tienda y desde Ajustes.

## ALTO

### A1 · Puente nativo sin validación de entradas
- **Archivo:** `OsBridge.java` → `deleteFile`, `openFile`, `installApk`, `listDir`, `thumb`, `fetchText`, `download`, `proxyUrl`, `injectKey`, `launchActivity`.
- **Causa técnica:** los 42 métodos expuestos aceptan cualquier ruta, URL o código de tecla. Por ejemplo, `deleteFile` puede intentar borrar archivos privados de la propia app, y `fetchText` puede pedir `http://127.0.0.1:…`. Hoy solo la página interna (`file:///android_asset`) llega al puente, pero no hay defensa en profundidad.
- **Solución propuesta:**
  - **Archivos:** solo dentro de los almacenamientos detectados (interno y USB), con rutas canónicas para evitar `../`.
  - **URLs:** solo `http`/`https`, sin `localhost` ni direcciones de red privada.
  - **Teclas:** lista cerrada (170 TV, 178 Fuente).
  - **Rechazos:** que queden registrados en el Error Center.
- **Riesgo:** medio. Si la lista de almacenamientos falla en algún modelo, se bloquearían rutas legítimas. Mitigación: incluir siempre las raíces que devuelve `getStorages()`.
- **Prueba necesaria:** pruebas unitarias de las validaciones (rutas con `..`, enlaces simbólicos, esquemas, IP privadas).

### A2 · Puente de vídeo local abierto a cualquier app
- **Archivo:** `StreamProxy.java`.
- **Causa técnica:** escucha en `127.0.0.1` sin autenticación. Cualquier otra app instalada puede usarlo para descargar cualquier URL, incluidas direcciones de la red local.
- **Solución propuesta:** token aleatorio por sesión en la URL, solo `https`/`http` públicos y un límite de conexiones simultáneas.
- **Riesgo:** bajo.
- **Prueba necesaria:** una petición sin token debe devolver 403.

### A3 · Errores silenciados
- **Archivos:** 32 `catch` vacíos o ignorados en Java; `os.js` → `call()` devuelve `null` sin registrar nada.
- **Causa técnica:** cuando algo falla en la TV no queda rastro, lo que hace imposible diagnosticar a distancia.
- **Solución propuesta:** un registro central (`Diag`) en Java y JS, con límite de 200 entradas y caducidad de 7 días, más una pantalla **SMARTLIFE ERROR CENTER**. Los `catch` que realmente deben ignorarse (por ejemplo, el cierre de conexión al adelantar un vídeo) quedan documentados.
- **Riesgo:** bajo.
- **Prueba necesaria:** provocar errores conocidos (ruta inexistente, URL inválida) y verlos en el Error Center.

### A4 · Preferencias sin versión ni recuperación
- **Archivo:** `os.js` → `loadS()` / `saveS()`.
- **Causa técnica:** si el JSON guardado se corrompe, `J()` devuelve `null` y se pierden **todas** las preferencias en silencio. No hay número de versión, ni migración, ni copia de respaldo, ni validación de tipos.
- **Solución propuesta:** esquema versionado (`v: 11`), validación de cada clave por tipo, copia de respaldo (`sltv.bak`) antes de guardar, recuperación desde el respaldo y migraciones explícitas entre versiones.
- **Riesgo:** medio, porque toca datos del usuario. Mitigación: la migración solo agrega o corrige claves, nunca borra.
- **Prueba necesaria:** cargar JSON corrupto o de versiones antiguas y comprobar el resultado.

### A5 · Prueba de DRM con comprobaciones que pueden dar falsos positivos
- **Archivo:** `os.js` → `drmTest()`.
- **Causa técnica:** se usa `canPlayType(tipo, 'com.widevine.alpha')`. El segundo argumento solo existía en el EME prefijado de 2013 (`webkitGenerateKeyRequest`). En motores actuales se ignora y la llamada responde solo si el códec es compatible, así que puede indicar «Widevine disponible» cuando no lo está. Tampoco distingue entre «no disponible» y «no comprobable».
- **Solución propuesta:** cinco resultados separados (formato, códec, API EME presente, Widevine confirmado o rechazado, no comprobable). Solo se declara compatible si `requestMediaKeySystemAccess` lo confirma.
- **Riesgo:** bajo.
- **Prueba necesaria:** navegador con y sin EME (inspección y prueba en Chromium de escritorio); prueba física en la TV.

## MEDIO

### M1 · Acceso a archivos entre páginas locales activado sin necesidad
- **Archivo:** `MainActivity.java` → `setAllowFileAccessFromFileURLs(true)`.
- **Causa:** la interfaz no lee archivos con XHR. Solo los muestra con `<img>` y `<video>`, y eso funciona con `setAllowFileAccess(true)`.
- **Solución:** desactivarlo.
- **Riesgo:** bajo.
- **Prueba:** que los iconos, las miniaturas y las fotos sigan viéndose.

### M2 · Foco sin restaurar al volver de otra app
- **Archivo:** `os.js` → `OS.onResume`.
- **Causa:** si mientras estabas en otra app se volvió a dibujar una fila (por ejemplo, tras instalar una app), el elemento con foco ya no existe y la primera pulsación del mando se pierde.
- **Solución:** comprobar y restaurar el foco en `onResume`, y una herramienta de depuración del foco.
- **Pendiente de prueba física.**

### M3 · Código muerto
- **Archivo:** `os.js`. Los restos son:
  - la sección **Películas**, que quedó fuera de la barra en la 10.1: `PAGES.movies`, `posterCard`, `movieDialog`, `playMovie`, `loadMovies`, `mvUrl`, `MV_CATS`;
  - `buildHeroOld`, `showSlide`;
  - el carrusel inalcanzable dentro de `startHero` (código después de un `return`).
- **Solución:** eliminarlo. El puente de vídeo (`StreamProxy`) se conserva porque es reutilizable.
- **Riesgo:** bajo.

### M4 · Hoja de estilos con capas superpuestas por versión
- **Archivo:** `os.css`. Tiene 9 bloques de sobrescritura (v3–v10) que redefinen las mismas reglas varias veces, por ejemplo `.card.focus` en 6 lugares.
- **Causa:** crecimiento incremental del proyecto.
- **Solución:** consolidar en una sola hoja, ordenada por componentes.
- **Riesgo:** medio, por posibles regresiones visuales.
- **Prueba:** capturas en 720p y 1080p antes y después.

### M5 · Coste de cada pulsación del mando
- **Archivo:** `os.js` → `navigate()`.
- **Causa:** en cada pulsación recorre **todos** los elementos con foco del ámbito y llama a `getBoundingClientRect()` en cada uno. En Aplicaciones, con 100 o más apps, son más de 100 lecturas de diseño por tecla.
- **Solución:** limitar los candidatos a la zona cercana (la fila actual y las adyacentes) antes de medir.
- **Pendiente de prueba física de tiempos.**

### M6 · Puente de vídeo con un hilo por conexión sin límite
- **Archivo:** `StreamProxy.java`.
- **Solución:** como máximo 4 conexiones simultáneas y cierre de las que queden huérfanas.

### M7 · Modo de rendimiento disperso
- **Archivo:** `os.js`. Hay tres interruptores con efectos solapados (`fast`, `lite`, `anim`) y no hay control sobre las miniaturas ni sobre las tareas en segundo plano.
- **Solución:** unificarlos en **SMARTLIFE PERFORMANCE MODE**, con opciones claras.

## BAJO

- **B1 · Cachés de iconos y miniaturas sin límite en disco** (`OsBridge.getAppIcon/thumb`). Android puede vaciar `cacheDir`, pero conviene recortarlas a 20 MB.
- **B2 · Clave de caché SSL basada en `Arrays.hashCode`** (`MainActivity.onReceivedSslError`). Una colisión es muy improbable y solo reutilizaría una verificación ya hecha. Se cambiará por SHA-256 del certificado.
- **B3 · Simulación (`mock`) incluida en el APK de producción** (unos 6 KB). Se mantiene a propósito para la vista previa en el navegador; no afecta a la TV.
- **B4 · `web.freeMemory()` en desuso** (API 19 lo mantiene). Se conserva, pero protegido.

## Notas que no son fallos de código

- **Netflix y Disney+:** la imposibilidad de reproducirlas en Android 4.4 es una limitación del sistema (no hay Widevine), no un error.
- **ElisWorld:** el acceso abre un sitio externo que no se pudo verificar desde aquí. Se abre en el navegador aislado, sin acceso al puente nativo.

## Orden de trabajo propuesto

1. **Fase 4:** C1, A3 (registro central), A4.
2. **Fase 5:** A1, A2, M1, B2.
3. **Fase 6:** M5, M6, M7, B1.
4. **Fase 7:** M2 y depuración de foco.
5. **Fases 8–9:** Control Center, System Monitor, Error Center, gestor de apps y archivos, M3, M4.
6. **Fases 10–11:** pruebas y compilación 11.0.
