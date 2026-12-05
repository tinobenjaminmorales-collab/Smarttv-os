# Cambios de SmartLife OS

## 11.0 Lumen Edition — 5 de diciembre de 2026

Nueva identidad visual completa, **LUMEN**, sobre la misma 11.0 (misma arquitectura, mismas funciones,
mismo puente con Android). Copia de seguridad de la versión anterior en la rama `backup-11.0`.
Se descartó una primera propuesta («Nebula», azul y violeta) que no gustó; no llegó a publicarse.

### Identidad
- Paleta grafito (#0B1014 → #26333B) con **verde agua #78BFB7** como color de selección y acción, y
  **ámbar #E6B879** solo para fecha, encabezados de sección y avisos. Texto #F1F3EF / #A7B0AD / #737F7D.
- Marca nueva: disco a medio iluminar + logotipo «LUMEN · SmartLife OS» (SVG propio, sin recursos externos).
- Tipografía del sistema (Roboto) con jerarquía clara: titular 42, hora 32, secciones 22, apps 15, pie 13.
- Foco visible desde el sofá: los controles se rellenan de verde agua con texto oscuro; las tarjetas
  crecen un 4 % con un borde fino. El color de acento elegido en Ajustes se aplica a la selección.
- Se quitó el fondo animado, los degradados saturados de las tarjetas y las animaciones permanentes.
  Las animaciones son de 120–200 ms (240 ms el panel lateral), solo con transform/opacity, y se apagan
  con el modo rendimiento o el interruptor de animaciones.

### Pantallas
- **Inicio**: encabezado con marca, hora, fecha y conexión; **héroe** sin caja que muestra lo último
  que abriste desde SmartLife (dato real) o, si no hay nada, YouTube/SkyTube, con estado real de
  disponibilidad (avisa «Sin conexión» si hace falta internet). Si hay una foto local y no está activo el
  modo rendimiento, se funde con el fondo; si no, una composición de luz y anillos en CSS.
  Debajo: estante de **Favoritos**, **Recientes**, **Sistema** (fichas horizontales: Aplicaciones,
  Multimedia, Navegador, Archivos, Ajustes, Control), Entradas de la TV, Ver y escuchar, Web, Fotos,
  Tienda y un **pie** con la versión real, el televisor y los atajos del mando.
- **Aplicaciones**: iconos grandes sobre grafito apenas teñido por el color del propio icono.
- **Centro de control**: panel lateral a pantalla completa con hora, fecha y estado del televisor;
  conectividad, sonido (volumen real), sistema (memoria y almacenamiento reales, modo rendimiento,
  liberar memoria) y accesos (Ajustes, Monitor, Diagnóstico, Información, Errores, Android,
  Reiniciar interfaz). Sin controles simulados.
- **Ajustes**: 8 categorías (Apariencia, Aplicaciones, Navegación —incluye el navegador web—,
  Rendimiento, Multimedia, **Almacenamiento** —nueva, con cada unidad y su espacio real—, Sistema,
  Información), cabecera por sección e interruptores grandes de 76 × 40 px.
- **Archivos**: icono por tipo en color discreto, ubicación legible («Memoria interna › DCIM › Camera»),
  tamaño y fecha.
- **Reproductor**: controles grandes, barra de progreso y un indicador de volumen propio.
- Diálogos, menú de opciones, avisos, Tienda, Buscar y Navegador con el mismo lenguaje visual.

### Datos
- Preferencias versión 12: el fondo «Amanecer» pasa a «Lumen» y el azul de fábrica antiguo al verde agua.
  Se conservan favoritos, historial, apps ocultas y el resto de ajustes.
- `versionCode 16`, `versionName '11.0 Lumen'`.

## 11.0 — 5 de diciembre de 2026

Versión de estabilidad, seguridad y diagnóstico. Parte de la 10.1 (rama `backup-10.1`) sin reconstruir nada:
misma arquitectura (Java + WebView + ES5), mismo aspecto «Amanecer» y misma compatibilidad con Android 4.4.

### Seguridad
- **Ya no se instala nada sin tu permiso** (C1). Se eliminó la instalación silenciosa con root (`su pm install`)
  y la instalación automática de Firefox al arrancar. Firefox 68 y SkyTube TV se instalan desde la Tienda
  o desde Ajustes → Aplicaciones, con una ventana que muestra tamaño, espacio libre, versión incluida
  y versión instalada. El archivo se copia con progreso, se puede cancelar, se comprueba su huella SHA-256
  (generada al compilar), se valida que sea el paquete esperado, no se reinstala si ya tienes esa versión
  y al final Android pide confirmación. La copia temporal se borra cuando la app queda instalada.
- **Validación de todo lo que llega al puente nativo** (A1), con la nueva clase `Guard`:
  - archivos solo dentro de los almacenamientos detectados (interno, USB, SD), con rutas canónicas
    (sin `..` ni enlaces simbólicos hacia fuera) y nunca la raíz de una unidad para borrar;
  - descargas, textos y vídeo solo por `http/https` hacia internet (nunca `localhost` ni la red local);
  - teclas simuladas solo TV (170) y Fuente (178);
  - «pantallas asignadas» solo si la app las ofrece (`exported`);
  - el navegador solo abre `http`, `https` y `about:blank`.
- **Puente de vídeo local protegido** (A2/M6): clave aleatoria por sesión (sin clave → 403), solo URLs públicas
  y como máximo 4 conexiones a la vez.
- `setAllowFileAccessFromFileURLs(false)` en la interfaz (M1).
- Caché de certificados verificados con SHA-256 del certificado en lugar de `hashCode` (B2).

### Diagnóstico
- **SMARTLIFE ERROR CENTER** (Ajustes → Sistema, Monitor o Centro de control): lista de problemas con
  categoría, mensaje, posible solución, identificador y fecha. Máximo 200 entradas, caducan a los 7 días,
  se pueden borrar. No guarda contenido de archivos ni contraseñas; las rutas se acortan.
- Los 32 `catch` que ignoraban errores ahora los registran (o explican por qué es normal ignorarlos,
  por ejemplo cuando el reproductor corta la conexión al adelantar) (A3).
- Los fallos de llamadas al puente y los errores de JavaScript también llegan al registro.
- **SMARTLIFE SYSTEM MONITOR**: fabricante, modelo, Android, API, CPU, RAM total/libre, memoria del
  sistema, cada almacenamiento, resolución y densidad reales, red, versión de SmartLife, memoria de la app,
  motor web, estado de la interfaz, caché y errores. Barras de uso, actualización controlada y botón
  **Diagnóstico** con comprobaciones reales (✓ / ✗ / ? no comprobable).
- **Prueba de Netflix y Disney+ reescrita** (A5): formato, códec, MSE, API EME y Widevine por separado,
  cada uno «sí», «no» o «no comprobable». Solo dice «Compatible» si `requestMediaKeySystemAccess`
  confirma Widevine; ya no usa el segundo argumento de `canPlayType`.

### Rendimiento
- **SMARTLIFE PERFORMANCE MODE** (Ajustes → Rendimiento y Centro de control): un interruptor general que
  apaga animaciones y efectos, limita las miniaturas (36 por pantalla) y reduce el trabajo en segundo
  plano (red cada 2 minutos en vez de 30 s, búsqueda de archivos más tarde al arrancar). Opciones finas:
  animaciones, efectos, miniaturas sí/no, menos actividad en segundo plano. Botón **Liberar memoria**
  que muestra la RAM libre real antes y después (M7).
- Navegación más barata (M5): en las filas solo se mide la fila actual o la vecina; antes se medían todos
  los elementos de la pantalla en cada pulsación.
- Cachés de iconos y miniaturas con límite de 20 MB (se recortan al arrancar) (B1).
- Con poca memoria se descartan las pantallas ocultas que se pueden reconstruir (Monitor, Errores).

### Funciones nuevas
- **SMARTLIFE CONTROL CENTER**: botón en la barra superior o tecla **Menú** cuando lo seleccionado no tiene
  opciones. Red (estado + Wi‑Fi y opciones de red), sonido (volumen − / + y ajustes), rendimiento (modo,
  RAM, almacenamiento, liberar memoria) y sistema (Ajustes, Android, Monitor, Errores, Almacenamiento,
  reiniciar interfaz). Se maneja con el mando; Menú lo cierra.
- **Aplicaciones**: pestañas *Favoritas* y *Ocultas*; ocultar una app sin desinstalarla (desaparece de
  Inicio, Apps y Buscar); ficha de la app (paquete, versión, fecha, usos, si declara lanzador de TV).
- **Archivos**: ordenar por nombre, fecha o tamaño y botón Actualizar.
- **Reproductor**: volumen − / + y ficha con duración y resolución reales.
- **Ajustes en 8 categorías**: Apariencia, Aplicaciones, Navegación, Rendimiento, Multimedia, Navegador,
  Sistema e Información. Nuevo: fondo (Amanecer / Noche / Sólido), pantalla al encender, depuración de
  la navegación, restaurar copia de las preferencias.
- **Foco**: se recupera al volver de otra app o tras cambios en la lista de apps o USB (M2).
- **Depuración de la navegación** (Ajustes → Navegación): muestra cada salto y registra los callejones sin salida.

### Datos
- **Preferencias versionadas** (A4): versión 11, validación de cada clave por tipo y rango, copia de
  seguridad automática antes de cada cambio, recuperación desde la copia si se dañan, migración desde 10.x
  (quita `ffTries`) y aviso cuando algo se corrigió.

### Limpieza
- Eliminado el código muerto de la sección Películas (ya fuera del menú desde la 10.1), el carrusel antiguo
  del Inicio y sus estilos (M3). Se conserva el puente de vídeo, ahora protegido.
- La versión que muestra Ajustes → Información se lee del APK (antes decía «2.0» fijo).

### Compilación
- CI genera `assets/bundled/manifest.json` (SHA-256, tamaño, paquete y versión de cada APK incluido)
  y ejecuta las pruebas de `Guard` antes de compilar.
- `versionCode 15`, `versionName '11.0'`.
