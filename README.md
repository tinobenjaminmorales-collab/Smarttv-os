# SmartLife OS · TV

> **Versión 11.0 · Lumen Edition** — nueva identidad visual LUMEN (grafito y verde agua, pensada para el sofá). Centro de control, Monitor del sistema, Centro de errores, modo rendimiento,
> instalación de apps incluidas solo con tu permiso (con comprobación de integridad) y validación de
> seguridad del puente nativo. Detalles en [CHANGELOG.md](CHANGELOG.md), [DOCUMENTATION.md](DOCUMENTATION.md),
> [TEST_REPORT.md](TEST_REPORT.md) y [AUDIT_REPORT.md](AUDIT_REPORT.md).

Interfaz de Smart TV para la **Smartlife SL-TV49LDSMT** (Android 4.4.4, 4 GB de almacenamiento).
Sustituye la pantalla de inicio de la TV por una interfaz propia con barra lateral, banner destacado,
filas de tarjetas, tienda de aplicaciones, navegador y reproductor. Todo se maneja con el mando.

## Qué incluye

| Pantalla | Qué hace |
|---|---|
| **Entradas de la TV** | Botones **TV / Cable, HDMI 1, HDMI 2, HDMI 3 y AV** en la primera fila de Inicio y en la barra lateral. Abren la app de TV del fabricante; en Ajustes → Entradas de TV puedes asignar a cada botón la pantalla exacta y probarla. |
| **Barra lateral** | Buscar, Inicio, TV / Cable, Aplicaciones, Tienda, Navegador, Multimedia, Ajustes y Energía. Se despliega con nombres al entrar con ◀. |
| **Inicio** | Panel de bienvenida con reloj y accesos rápidos (TV, YouTube, ElisWorld, Navegador). Pestañas *Para ti*, *Aplicaciones* y *Multimedia*. Filas: Entradas de la TV, Ver y escuchar, Recientes, Tus aplicaciones, Favoritos de la web, Fotos y vídeos, Recomendadas en la Tienda. |
| **Tus aplicaciones** | Fila con el color de cada app (sacado de su icono). Al seleccionar una, crece y muestra su nombre. Con **OK mantenido** o **Menú**: Abrir, Mover (◀ ▶), Quitar de Inicio, Información de la app y Desinstalar. Las apps nuevas se añaden solas al final. |
| **Aplicaciones** | Todas las apps instaladas, ordenables por A–Z, más usadas o recientes. |
| **Tienda** | Sección Streaming arriba, fila «Para ver vídeos» (NewPipe, VLC y otros reproductores si hay versión compatible) y solo categorías útiles en una TV: vídeo y música, internet, juegos y lectura. Tres catálogos de apps gratuitas combinados (F-Droid, su archivo de versiones antiguas e IzzyOnDroid), **filtrados a las que funcionan en Android 4.4 y en el procesador de tu TV**. Categorías, búsqueda, ficha de cada app, descarga con progreso, instalación, actualizaciones y desinstalación. También instala .apk desde un USB o desde una dirección web. |
| **Streaming** | **YouTube, Netflix, Disney+ y Crunchyroll** en la fila «Ver y escuchar» de Inicio y en la sección «Streaming» de la Tienda. Se abren en su web oficial con el modo que mejor les va: YouTube en su versión para TV y las demás como navegador de escritorio. |
| **YouTube para TV** | Cualquier enlace de YouTube se abre en **YouTube para TV**, la versión hecha para televisores: pantalla completa, se maneja con las flechas, OK y Atrás del mando. **Menú** vuelve a SmartLife. Acceso directo en la fila «Ver y escuchar». |
| **Navegador** | Optimizado para la TV: **bloquea anuncios y rastreadores**, pide la **versión móvil** de las webs (más ligera), modo **ahorro de datos** sin imágenes, tamaño de texto y zoom. Barra de direcciones, atrás, adelante, recargar, favoritos (★) e historial. Las páginas se recorren con las flechas: el foco salta entre enlaces y botones, y si no hay nada en esa dirección, la página se desplaza. |
| **Multimedia** | Vídeos, fotos y música encontrados en la memoria y los USB (con miniaturas), y un explorador de carpetas. Reproductor y visor a pantalla completa con controles que se ocultan solos, presentación de fotos y teclas multimedia del mando. |
| **Buscar** | Busca a la vez en tus apps, en la Tienda y en internet. |
| **Ajustes** | Color de acento, tamaño de la interfaz, animaciones, modo ligero, reloj 24 h, red, volumen, catálogo de la Tienda, apps y sistema (memoria, almacenamiento, restablecer). |

## Mando a distancia

| Tecla | Acción |
|---|---|
| Flechas | Moverse. ◀ desde el borde abre la barra lateral. Al cambiar de fila se vuelve a la última tarjeta usada en esa fila. |
| OK | Abrir lo seleccionado. En un campo de texto, muestra el teclado. |
| OK mantenido o Menú | Opciones de la tarjeta (mover, quitar, desinstalar…). |
| Atrás | Cierra menús y diálogos, vuelve atrás dentro de una pantalla y después a Inicio. |
| Inicio | Vuelve a Inicio. |
| Play/pausa, siguiente, anterior | Controlan el reproductor. |
| **En una página web** | Flechas: enlaces · OK: abrir · Atrás: página anterior · Menú: volver a la barra de direcciones. |

## Cómo está hecho

- **App nativa mínima en Java, sin librerías.** Se registra como pantalla de inicio de la TV.
- **Toda la interfaz en un único WebView** (`assets/os/`) con HTML, CSS y **JavaScript ES5**, porque
  el WebView de KitKat es Chromium 30–33. Solo se animan `opacity` y `transform`, que van por GPU.
- **Puente Java ↔ JavaScript** (`OsBridge.java`): apps e iconos, abrir/desinstalar, archivos y USB,
  miniaturas, red, volumen, memoria y ajustes de Android. Lo lento va en segundo plano y avisa con eventos.
- **Tienda** (`Store.java`): descarga el índice de F-Droid (unos 10 MB, solo al actualizar), lo lee en
  *streaming* sin cargarlo entero en memoria y guarda solo las apps compatibles (pocos cientos de KB).
  Acepta también un catálogo propio en `.json` (formato en `Store.java`).
- **Conexiones seguras en KitKat** (`Net.java`): activa TLS 1.2 (Android 4.4 lo trae desactivado) y puede
  confiar en certificados raíz extra puestos en `assets/certs/`. **Nunca desactiva la verificación.**
- **Navegador seguro:** las webs se cargan en otro WebView **sin** el puente de Android, encima del área
  de la página, así que ninguna web puede tocar tus archivos ni tus apps. Como el WebView de 4.4 no mueve
  el foco con las flechas, se le inyecta `pagenav.js`.

**Color y animaciones**
- Fondo con manchas de color que se mueven, cada sección con su color, tarjetas que rebotan y brillan al seleccionarlas, filas que entran escalonadas y arranque animado.
- Todo usa solo `transform` y `opacity` (lo mueve la GPU sin redibujar). El modo ligero y el interruptor «Animaciones» lo apagan.

**Rendimiento**
- Sin fuentes descargadas (Roboto del sistema), iconos SVG de pocos bytes.
- Iconos de apps y miniaturas cargados poco a poco y solo cuando hacen falta; las miniaturas
  se generan en un único hilo, con un máximo de 320 px y como mucho 90 en memoria.
- **Modo ligero** (quita sombras y degradados) y **animaciones** desactivables.
- Si Android avisa de poca memoria, se vacían las cachés de imágenes.
- Las tarjetas no reservan memoria gráfica propia: solo la seleccionada se anima.
- Al mantener una flecha, la selección avanza como máximo un paso cada 85 ms, para que no se trabe.
- En las webs: bloqueo de anuncios, versión móvil y opción para quitar sus animaciones.

## Instalar en la TV (fácil)

Sigue la guía **[INSTALAR.md](INSTALAR.md)**: descargas `SmartLifeOS.apk`, lo copias a un pendrive y lo instalas en la TV.
El APK se compila solo en GitHub (pestaña **Actions**) y se publica en **Releases** cada vez que cambia el código.

## Compilar e instalar (para desarrolladores)

1. Abre la carpeta `smartlife-os` en **Android Studio** y espera a que sincronice.
2. **Build → Build App Bundle(s) / APK(s) → Build APK(s)**. El APK queda en `app/build/outputs/apk/`.
3. Cópialo a un USB, conéctalo a la TV y ábrelo (o `adb install`). Si lo pide, activa
   **Orígenes desconocidos** en Ajustes de Android → Seguridad.
4. Pulsa **Inicio** en el mando y elige **SmartLife OS → Siempre**.

Para instalar apps desde la Tienda, Android también necesita **Orígenes desconocidos** activado
(Ajustes → Tienda → «Abrir Seguridad»).

**Volver al launcher original:** Ajustes de Android → Aplicaciones → SmartLife OS →
**Borrar valores predeterminados**, y pulsa Inicio.

## Webs y descargas con certificados modernos (resuelto)

Android 4.4 no reconoce algunos certificados raíz modernos, como el **ISRG Root X1** de Let's Encrypt,
que usan muchísimas webs. **SmartLife OS ya trae esos certificados** (`app/src/main/assets/certs/`,
copiados del almacén oficial de Mozilla) y los usa sin que tengas que hacer nada:

- **Tienda y descargas:** se conectan con TLS 1.2 y confían en esas raíces además de las del sistema.
- **Navegador:** cuando Android 4.4 rechaza un certificado que no conoce, SmartLife vuelve a conectar con
  el servidor, verifica el certificado con esas raíces modernas y comprueba que sea **el mismo** que recibió
  la página. Solo entonces la abre. Si el certificado es realmente inválido, la página no se abre.

La verificación de seguridad **nunca se desactiva**.

## Limitaciones de Android 4.4

| Limitación | Qué hace SmartLife OS |
|---|---|
| Las apps de Android no pueden abrirse dentro de la interfaz. | Se abren a pantalla completa; al salir vuelves a SmartLife. |
| Apagar o reiniciar requiere permisos de sistema. | Se intenta con root; si no hay, se explica y se ofrecen los ajustes de Android. |
| Algunos formatos de vídeo no se reproducen en el WebView. | El reproductor ofrece «Abrir con otra app». |
| La mayoría de apps modernas ya no funcionan en 4.4, y Google Play ya no da soporte a Android 4.4. | La Tienda combina tres catálogos y solo muestra las apps que sí funcionan en tu TV. |
| Android 4.4 no tiene una forma estándar de cambiar de entrada HDMI. | Los botones abren la app de TV del fabricante; puedes asignar la pantalla exacta de cada entrada. Si tu TV no permite elegir la entrada desde fuera, usa el botón Fuente o Input del mando. |
| La página web va en una capa nativa encima de la interfaz. | Al abrir la barra lateral, un menú o un diálogo, la página se oculta un momento. |

## Estructura

```
smartlife-os/
├── app/src/main/
│   ├── AndroidManifest.xml          launcher (Inicio) + entrada en el menú de apps
│   ├── java/os/smartlife/desktop/
│   │   ├── MainActivity.java        WebView de la interfaz, mando, navegador, avisos de USB/red/apps
│   │   ├── OsBridge.java            puente con Android
│   │   ├── Store.java               catálogo de la Tienda (F-Droid o .json propio)
│   │   └── Net.java                 HTTPS con TLS 1.2 y certificados extra
│   ├── assets/os/                   index.html · os.css · os.js · pagenav.js
│   ├── assets/certs/                certificados raíz extra (opcional)
│   └── res/drawable/                icono y banner
├── preview/index.html               vista previa en el navegador con datos de ejemplo
```

## Probar sin la TV

Abre `app/src/main/assets/os/index.html` en Chrome. Sin Android se usan datos de ejemplo.
Teclas: flechas, Enter = OK (mantenido = opciones), M = Menú, Esc = Atrás, Inicio = Inicio.

## Estado de las pruebas

- El Java compila contra las clases reales de Android 4.4 (API 19).
- `os.js` y `pagenav.js` validados como ES5 estricto, sin APIs modernas.
- Interfaz probada en un navegador moderno solo con teclas: Inicio, opciones de apps, barra lateral,
  Tienda, ficha de app, Multimedia, reproductor, Aplicaciones y Navegador, sin errores.
- **Pendiente en la TV real:** compilar el APK, la descarga real del catálogo de F-Droid,
  instalaciones, USB, códecs de vídeo y el navegador nativo.
