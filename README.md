# Studioline · Generador de tarjetas

Aplicación web que genera un PDF A4 de varias páginas con tarjetas personalizadas:
una imagen de fondo compartida, un diseño de texto configurado una sola vez y una
lista de nombres (uno por tarjeta). La vista previa y el PDF usan exactamente la
misma geometría física en milímetros.

![Vista general de la aplicación](examples/vista-general.png)

![Vista previa A4 con cuatro tarjetas](examples/vista-previa.png)

## Características

- **Imagen de fondo** PNG/JPG/JPEG con miniatura, nombre, tamaño de archivo y
  dimensiones originales. Se puede sustituir sin perder nombres ni tipografía.
- **Ajuste de imagen** `Cubrir` (cover, recorta) o `Contener` (contain, deja aire).
  La imagen se incrusta en el PDF; no se usan capturas de pantalla.
- **Fondo por color sólido** además de la imagen: en modo color no se exige subir
  una imagen para exportar.
- **Capas heredadas**: varios textos estáticos e imágenes decorativas que se repiten
  en todas las tarjetas, con posición y tamaño en milímetros. El nombre por tarjeta
  sigue siendo el único texto variable.
- **Nombre opcional, inicial y orden de capas**: la casilla **Mostrar nombre**
  oculta o muestra el nombre sin perder sus propiedades ni su posición; **Mostrar
  Inicial de nombre** añade una capa opcional con la primera letra. La lista de
  **Elementos** permite reordenar todas las capas con flechas o arrastrando, y ese
  orden se aplica al editor, a la vista previa y al PDF.
- **Tamaño de tarjeta** en milímetros, con presets y validación. Al cambiarlo se
  recalculan cuadrícula, paginación y posición del texto.
- **Lista de nombres** uno por línea: recorta espacios, ignora líneas vacías,
  conserva acentos, Unicode, orden y duplicados intencionados. Nunca interpreta
  HTML/JavaScript.
- **Configuración de impresión**: A4 vertical/horizontal, margen, separaciones X/Y,
  centrado de la cuadrícula y líneas de corte opcionales.
- **Editor visual de la tarjeta modelo**: selecciona el nombre, un texto o una
  imagen y edita solo sus opciones (familia, tamaño, color, negrita, cursiva,
  rotación y X/Y). El elemento seleccionado se arrastra con el ratón, se
  redimensiona con las cuatro esquinas y se rota con el tirador circular; las
  flechas ajustan la posición y un clic fuera lo deselecciona. En el desplegable de
  posición de cualquier elemento (nombre, inicial, texto o imagen) hay botones
  **Horizontal** y **Vertical** que centran su caja visual en la tarjeta teniendo en
  cuenta la rotación. El centrado queda activo por eje (los botones muestran su
  estado) y se recalcula al cambiar tarjeta, tamaño, fuente, texto o rotación; mover
  manualmente el elemento en un eje desactiva solo ese eje. El nombre, los textos y
  la inicial se centran por la caja de tinta real de su glifo o texto, con métricas
  por tarjeta para la inicial. Las imágenes además se pueden voltear en horizontal y en
  vertical, salir de la tarjeta para recortar la zona visible y ajustar su
  transparencia.
- **22 familias tipográficas** (21 de Google Fonts y Times New Roman) con selector
  visual: cada opción se muestra con su propia tipografía. Negrita y cursiva solo se
  habilitan cuando la familia publica ese corte real, de modo que la vista previa y
  el PDF nunca difieren.
- **Herencia total**: todas las tarjetas comparten un único `TextTemplate`, las
  mismas capas y el mismo fondo; solo cambia el texto del nombre.
- **Interfaz mobile-first**: barra superior de iconos (Fondo, Tamaño y hoja,
  Elementos, Nombres, Revisar) y la tarjeta modelo siempre primero, con su propia
  barra de dos iconos para añadir texto o imagen. Al seleccionar un elemento
  aparece a la izquierda de la tarjeta una barra vertical de iconos con sus
  propiedades (transparencia, giro, tamaño, posición, voltear en imagen;
  contenido, fuente, color, tamaño, posición y transparencia en texto); cada
  icono abre un popup flotante con ese único control, que se puede cerrar. La
  lista de elementos solo se abre desde su icono del header y se cierra al elegir
  uno, manteniendo la selección. La lista de nombres es global y vive en su propio
  icono. Lo avanzado (márgenes, separación, cortes) vive en un desplegable
  **Avanzado**.
- **Vista previa A4 real** en SVG con navegación de páginas, miniaturas, zoom,
  guías de margen/cartulina y proporciones físicas.
- **PDF vectorial** con páginas A4 exactas, el nombre dibujado como contornos del
  mismo TTF que usa la vista previa, imagen incrustada, líneas de corte opcionales
  y nombre de archivo descriptivo.
- **Validación en vivo** con errores bloqueantes y avisos no bloqueantes.
- **Persistencia local**: la configuración completa (tamaño de tarjeta, impresión,
  tipografía, posición y lista de nombres) se guarda en `localStorage` y la imagen
  de fondo en IndexedDB (sin el límite de ~5 MB), y todo se restaura al recargar. Incluye una acción para restablecer los valores por defecto.

## Requisitos

- Node.js 20 o superior (probado con Node 25).
- npm 10 o superior.
- Navegador moderno con soporte de `PointerEvent`, `FileReader` y SVG.

No necesita base de datos, autenticación ni servicios externos. Funciona como
aplicación estática de Vite.

## Instalación y ejecución

```bash
npm install
npm run dev
```

Abre la URL que muestra Vite (por defecto `http://localhost:5173`). La aplicación
carga automáticamente un diseño de ejemplo y 10 nombres para que el resultado sea
visible desde el primer segundo.

Compilación de producción:

```bash
npm run build
npm run preview
```

El resultado queda en `dist/`.

## Uso rápido

1. En **Fondo**, elige imagen o color sólido y ajusta la imagen si la usas.
2. En **Tamaño y hoja**, define las medidas de la tarjeta y la distribución A4.
3. En **Textos**, selecciona el nombre o añade textos e imágenes decorativas; el
   inspector muestra solo las opciones del elemento seleccionado.
4. Escribe los nombres en **Lista de nombres**, uno por línea.
5. En **Exportar**, revisa los avisos y pulsa **Exportar PDF**. El archivo se
   descarga con un nombre basado en la imagen, por ejemplo
   `tarjetas_diseno-ejemplo.pdf`.

El botón **Restablecer estilo y posición** devuelve el nombre al centro de la
tarjeta con los valores tipográficos por defecto, sin tocar nombres, capas ni fondo.

## Tipografías

El selector incluye las 21 familias de Google Fonts y Times New Roman,
cada una representada con su propia tipografía:

| Familia | Cortes reales incluidos |
| ------- | ----------------------- |
| Inter | regular y negrita |
| Montserrat | regular (700) y negrita (800) |
| Fredoka | regular y negrita |
| Londrina Solid | regular y negrita |
| Fruktur | regular y cursiva |
| Times New Roman | regular, negrita, cursiva y negrita cursiva |
| Anton SC, Bowlby One, Bowlby One SC, Cherry Bomb One, Chicle, Kavoon, Knewave, Luckiest Guy, Rubik Spray Paint, Staatliches, Pacifico, Bellarina, Photograph Signature, Amarillo, Charline, Crafting | regular |

Los TTF se sirven localmente desde `public/fonts/google/` y son los mismos que
`pdf-lib` incrusta en el PDF, así que las métricas de la vista previa coinciden con
las del archivo exportado y la exportación funciona sin conexión. Los cuatro cortes
de Times New Roman provienen de las fuentes del sistema de Windows y no del script
de descarga de Google Fonts; consulta `public/fonts/README.md` antes de redistribuir
la aplicación. El `<link>` de Google Fonts del encargo también está en `index.html`;
los archivos locales son la referencia para la vista previa y el PDF.

Si una familia no tiene negrita o cursiva real, el botón correspondiente se
deshabilita y el estilo se limpia al cambiar de familia: no se sintetizan cortes
falsos. Las licencias (SIL OFL 1.1 y Apache 2.0 para Luckiest Guy) están en
`public/fonts/google/OFL.txt`, y `scripts/download-google-fonts.mjs` permite
regenerar los archivos.

## Validaciones y mensajes

La exportación se bloquea si:

- falta la imagen o su contenido no es un PNG/JPG válido;
- no hay ningún nombre;
- el ancho/alto de la tarjeta no es positivo;
- el margen o las separaciones son negativos;
- la tarjeta no cabe en el área imprimible;
- el tamaño de fuente, el color o la posición no son válidos;
- el PDF no puede incrustar la imagen o la fuente.

Los avisos no bloquean la exportación: nombres duplicados, nombres que siguen sin
caber incluso con el tamaño mínimo, rotación fuera de rango o el ajuste automático
de margen descrito más abajo.

## Pruebas

```bash
npm test          # una pasada
npm run test:watch
```

La suite usa Vitest + Testing Library + `pdfjs-dist`:

- `tests/names.test.ts`: líneas vacías, CRLF/BOM, acentos, Unicode, HTML literal.
- `tests/layout.test.ts`: capacidad, paginación, orientación, márgenes, huecos,
  centrado, errores de tamaño y ausencia de solapamientos/páginas vacías.
- `tests/typography.test.ts`: métricas, autoajuste, anclajes, alineaciones,
  rotación base, centrado de la plantilla con rotación, colores y catálogo de
  fuentes (mapeo de archivos, cortes reales y fallback de negrita/cursiva).
- `tests/document.test.ts`: preparación del documento, herencia de plantilla,
  validaciones, duplicados y cambios de orientación.
- `tests/layers.test.ts`: defaults de capas, migración de configuraciones antiguas,
  saneado campo a campo, herencia por tarjeta, orden de elementos, caja real de
  texto, centrado con rotación, flags persistentes por eje, centrado por tinta/glifo
  con iniciales distintas y modos de fondo imagen/color.
- `tests/pdf/pdf.test.ts`: 3 páginas A4 exactas, orden de nombres, posición/tamaño
  del texto vectorial, color renderizado, imagen, capas de texto e imagen, fondo por
  color, autoajuste, cortes, rechazo de documentos inválidos y presencia de todos los
  TTF del catálogo.
- `tests/pdf/fonts-render.test.ts`: renderiza un PDF con cada una de las 22 familias
  y comprueba que el texto vectorial pinta píxeles del color configurado.
- `tests/ui/App.test.tsx`: resumen inicial, 4 tarjetas/página, cambio de nombres,
  errores, orientación, estilos en vivo, selector de fuentes con vista previa por
  familia, estilos no disponibles deshabilitados, arrastre/teclado, tiradores de
  tamaño y rotación de texto e imagen, volteo H/V de imagen, recorte por
  desbordamiento, transparencia, alta/baja de capas, visibilidad de nombre e
  inicial sin perder ajustes, orden de apilado, caja del editor de la inicial,
  botones de centrado de todos los elementos, estado activo y persistencia de los
  flags, desactivación al mover con campos X/Y, teclado o arrastre, coherencia de
  posiciones entre editor y vista previa, fondo por color, persistencia de capas y
  bloqueo de exportación.

La suite completa suma **176 pruebas en 10 archivos**.

También se incluye una verificación offline del PDF de ejemplo:

```bash
npm run sample                       # regenera examples/tarjetas_personalizadas.pdf
node scripts/verify-pdf.mjs          # imprime páginas/tamaño/texto y renderiza PNG
```

`verify-pdf.mjs` crea `examples/render/page-N.png` y `text-report.json` para revisar
visualmente el resultado con `@napi-rs/canvas` y `pdfjs-dist`.

## PDF de ejemplo

- `examples/tarjetas_personalizadas.pdf`: 3 páginas A4 verticales, 10 nombres,
  4 tarjetas por página, imagen y fuente incrustadas.
- `examples/render/`: render de cada página para inspección visual.
- `examples/vista-general.png` y `examples/vista-previa.png`: capturas de la interfaz.
- `examples/vista-selector-fuentes.jpg`: selector con cada familia en su tipografía.
- `examples/vista-fuente-pacifico.jpg`: Pacifico aplicado y estilos no disponibles
  deshabilitados.

## Estructura

```
src/
  domain/       # nombres, geometría, layout, tipografía, capas, validación y tipos
  fonts/        # carga/caché de fuentes y métricas reales con fontkit
  components/   # panel de propiedades, editor de tarjeta, vista previa SVG y UI
  hooks/        # métricas de la fuente activa
  lib/          # lectura/validación de imágenes y utilidades binarias
  pdf/          # creación del PDF con pdf-lib y descarga
  App.tsx       # estado, composición y acciones
public/
  fonts/
    google/     # 31 archivos (27 de Google Fonts, Bellarina en OTF, + 4 cortes de Times New Roman) + OFL.txt
  sample-background.png
scripts/        # generación y verificación del PDF de ejemplo
tests/          # pruebas unitarias, de integración, PDF y UI
```

## Decisiones y limitación conocida

La regla física del ejemplo `2 × 100 mm + 2 mm = 202 mm` no cabe en los `200 mm`
imprimibles que dejan dos márgenes de `5 mm` en A4 vertical. Para que el caso de
aceptación produzca 4 tarjetas por página, el layout aplica una **regla de casi
ajuste**: si una fila/columna se pasa del área imprimible por **como máximo la
separación configurada** y aun así cabe en la hoja, se conserva la fila/columna y
se reduce el margen efectivo de ese eje, mostrando un aviso. En el ejemplo el margen
horizontal efectivo pasa a ~`4 mm`; el PDF y la vista previa usan ese mismo valor.
Está documentado con detalle en `DECISIONS.md`.

Otras decisiones:

- La vista previa es SVG, no un lienzo rasterizado, para que las proporciones y el
  texto sean nítidos y coincidan con el PDF vectorial.
- Las coordenadas del texto se guardan en mm desde la esquina superior izquierda de
  la tarjeta; la conversión al sistema PDF (origen inferior izquierdo) se hace en un
  único punto.
- El estado vive en memoria y se persiste en el navegador: `localStorage` guarda la
  configuración y las capas, e IndexedDB la imagen de fondo. No hay servidor ni
  cuentas.
- Solo se admiten cortes reales de cada familia: si una fuente no tiene negrita o
  cursiva, el estilo se deshabilita en lugar de sintetizarse, para que la vista
  previa y el PDF coincidan exactamente.
- El nombre se dibuja como contornos vectoriales del mismo TTF que usa la vista
  previa, sin incrustar la fuente: pdf-lib corrompe el PDF con varias familias
  (Anton SC, Pacifico, Inter) tanto al incrustar la fuente completa como al generar
  un subconjunto. Así el PDF coincide con la vista previa en las 22 familias, pero
  el texto no es seleccionable.
- Solo se admite A4; el tipo `PaperFormat` deja la puerta abierta a otros tamaños.

## Scripts disponibles

| Comando             | Descripción                                              |
| ------------------- | -------------------------------------------------------- |
| `npm run dev`       | Servidor de desarrollo Vite.                             |
| `npm run build`     | TypeScript + build de producción.                        |
| `npm run preview`   | Sirve el build de producción.                            |
| `npm test`          | Ejecuta toda la suite una vez.                           |
| `npm run test:watch`| Vitest en modo vigilancia.                               |
| `npm run sample`    | Genera `examples/tarjetas_personalizadas.pdf`.           |

## Limitaciones

- Una tarjeta debe caber físicamente en el área imprimible; si no, se muestra un
  error claro y no se genera un PDF incompleto.
- El nombre y cada capa de texto son de una sola línea. Los nombres muy largos se
  avisan y se recortan visualmente al borde; no hay autoajuste.
- Las capas se heredan: no se pueden personalizar por tarjeta. Su coordenada Y es la
  línea base del texto y la rotación se aplica alrededor de ese punto, igual en la
  vista previa y en el PDF. En las imágenes, la rotación se aplica alrededor del
  centro de su caja y el volteo H/V no mueve la caja.
- La rotación se aplica alrededor del origen del texto (izquierda/línea base), igual
  en la vista previa y en el PDF.
- No hay guardado de proyectos ni historial de exportaciones.
