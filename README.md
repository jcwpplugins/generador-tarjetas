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
- **Tamaño de tarjeta** en milímetros, con presets y validación. Al cambiarlo se
  recalculan cuadrícula, paginación y posición del texto.
- **Lista de nombres** uno por línea: recorta espacios, ignora líneas vacías,
  conserva acentos, Unicode, orden y duplicados intencionados. Nunca interpreta
  HTML/JavaScript.
- **Configuración de impresión**: A4 vertical/horizontal, margen, separaciones X/Y,
  centrado de la cuadrícula y líneas de corte opcionales.
- **Editor visual de la tarjeta modelo**: familia, tamaño, color, negrita, cursiva,
  alineación, rotación, ancho máximo, autoajuste y tamaño mínimo. El nombre se
  arrastra con el ratón o se ajusta con las flechas; las coordenadas X/Y también se
  pueden escribir en milímetros.
- **16 familias de Google Fonts** con selector visual: cada opción se muestra con su
  propia tipografía. Negrita y cursiva solo se habilitan cuando la familia publica
  ese corte real, de modo que la vista previa y el PDF nunca difieren.
- **Herencia total**: todas las tarjetas comparten un único `TextTemplate`; solo
  cambia el texto del nombre.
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

1. Revisa o sustituye la **imagen de fondo** en el panel izquierdo.
2. Ajusta **Tamaño de la tarjeta** (por defecto `100 × 100 mm`).
3. Escribe los nombres en **Lista de nombres**, uno por línea.
4. Configura **Impresión**: orientación, margen, separaciones, centrado y cortes.
5. En **Tarjeta modelo**, edita el nombre de muestra: fuente, color, tamaño,
   alineación y posición. Haz clic y arrastra el nombre, o escribe X/Y en mm.
6. Usa la **Vista previa** para revisar páginas, zoom y miniaturas.
7. Pulsa **Exportar PDF**. El archivo se descarga con un nombre basado en la imagen,
   por ejemplo `tarjetas_diseno-ejemplo.pdf`.

El botón **Restablecer estilo y posición** devuelve el texto al centro de la
tarjeta con los valores tipográficos por defecto, sin tocar nombres ni imagen.

## Tipografías

El selector incluye las 16 familias del encargo, cada una representada con su
propia tipografía:

| Familia | Cortes reales incluidos |
| ------- | ----------------------- |
| Inter | regular y negrita |
| Montserrat | regular (700) y negrita (800) |
| Fredoka | regular y negrita |
| Londrina Solid | regular y negrita |
| Fruktur | regular y cursiva |
| Anton SC, Bowlby One, Bowlby One SC, Cherry Bomb One, Chicle, Kavoon, Knewave, Luckiest Guy, Rubik Spray Paint, Staatliches, Pacifico | regular |

Los TTF se sirven localmente desde `public/fonts/google/` y son los mismos que
`pdf-lib` incrusta en el PDF, así que las métricas de la vista previa coinciden con
las del archivo exportado y la exportación funciona sin conexión. El `<link>` de
Google Fonts del encargo también está en `index.html`; los archivos locales son la
referencia para la vista previa y el PDF.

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
  rotación base, colores y catálogo de fuentes (mapeo de archivos, cortes reales y
  fallback de negrita/cursiva).
- `tests/document.test.ts`: preparación del documento, herencia de plantilla,
  validaciones, duplicados y cambios de orientación.
- `tests/pdf/pdf.test.ts`: 3 páginas A4 exactas, orden de nombres, posición/tamaño
  del texto vectorial, color renderizado, imagen, autoajuste, cortes, rechazo de
  documentos inválidos y presencia de todos los TTF del catálogo.
- `tests/pdf/fonts-render.test.ts`: renderiza un PDF con cada una de las 16 familias
  y comprueba que el texto vectorial pinta píxeles del color configurado.
- `tests/ui/App.test.tsx`: resumen inicial, 4 tarjetas/página, cambio de nombres,
  errores, orientación, estilos en vivo, selector de fuentes con vista previa por
  familia, estilos no disponibles deshabilitados, arrastre/teclado y bloqueo de
  exportación.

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
  domain/       # nombres, geometría, layout, tipografía, validación y tipos
  fonts/        # carga/caché de fuentes y métricas reales con fontkit
  components/   # Sidebar, editor de tarjeta, vista previa SVG y UI reutilizable
  hooks/        # métricas de la fuente activa
  lib/          # lectura/validación de imágenes y utilidades binarias
  pdf/          # creación del PDF con pdf-lib y descarga
  App.tsx       # estado, composición y acciones
public/
  fonts/
    google/     # 25 TTF de las 16 familias + OFL.txt con licencias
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
- El estado vive en memoria: al recargar se vuelve al ejemplo. No se persisten datos
  en el navegador ni en un servidor.
- Solo se admiten cortes reales de cada familia: si una fuente no tiene negrita o
  cursiva, el estilo se deshabilita en lugar de sintetizarse, para que la vista
  previa y el PDF coincidan exactamente.
- El nombre se dibuja como contornos vectoriales del mismo TTF que usa la vista
  previa, sin incrustar la fuente: pdf-lib corrompe el PDF con varias familias
  (Anton SC, Pacifico, Inter) tanto al incrustar la fuente completa como al generar
  un subconjunto. Así el PDF coincide con la vista previa en las 16 familias, pero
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
- El texto es de una sola línea por tarjeta. Los nombres muy largos se reducen si el
  autoajuste está activo; si no, se avisa y se recorta visualmente al borde.
- La rotación se aplica alrededor del origen del texto (izquierda/línea base), igual
  en la vista previa y en el PDF.
- No hay guardado de proyectos ni historial de exportaciones.
