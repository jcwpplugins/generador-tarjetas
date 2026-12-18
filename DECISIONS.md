# Decisiones técnicas y registro de revisión

## ADR-001 · Stack: Vite + React + TypeScript + pdf-lib

**Decisión.** Aplicación SPA con Vite, React 19 y TypeScript estricto. El PDF se
construye con `pdf-lib` + `@pdf-lib/fontkit`; la vista previa es SVG.

**Motivos.**

- `pdf-lib` permite crear páginas con dimensiones en puntos, incrustar imágenes y
  fuentes TTF y dibujar texto vectorial sin servidor.
- React encaja con un estado de configuración único y recálculo derivado.
- Vite ofrece desarrollo rápido y build estático sin backend.

**Alternativas descartadas.**

- Generar el PDF con capturas (`html2canvas` + jsPDF): produce texto rasterizado,
  pérdida de calidad y tamaños físicos poco fiables.
- Backend Node/Puppeteer: añade infraestructura innecesaria para el alcance.

## ADR-002 · Milímetros como unidad del dominio y SVG como vista previa

**Decisión.** Todo el modelo (`Rect`, tarjetas, márgenes, texto) usa milímetros. La
vista previa dibuja un SVG con `viewBox="0 0 anchoMm altoMm"`; el tamaño visual se
controla por CSS. La conversión a puntos PDF (`mm × 72 / 25.4`) ocurre solo en
`src/pdf/createPdf.ts`.

**Motivos.**

- Una sola fuente de verdad física evita discrepancias preview/PDF.
- El SVG mantiene proporciones exactas, texto nítido y zoom sin pérdida.
- Las coordenadas de texto se guardan desde la esquina superior izquierda de la
  tarjeta y se convierten una vez al sistema PDF (origen inferior izquierdo).

## ADR-003 · Métricas reales compartidas con fontkit

**Decisión.** La anchura del texto, el autoajuste y la línea base se calculan con
las métricas reales del TTF mediante `@pdf-lib/fontkit`. El navegador carga las
mismas fuentes con `@font-face`; mientras llegan las métricas se usa un fallback
aproximado y el documento se recalcula al terminar la carga.

**Motivos.**

- Evita que el PDF recorte o desplace nombres respecto a la vista previa.
- Permite autoajustar con precisión y conservar acentos/Unicode.

**Consecuencia.** El primer render puede cambiar ligeramente al cargar la fuente;
el indicador de estado y la vista previa se actualizan automáticamente.

## ADR-004 · Regla de casi ajuste de márgenes (conflicto del ejemplo)

**Problema.** El caso de aceptación pide tarjetas de `100 × 100 mm`, márgenes de
`5 mm`, separación de `2 mm` y espera 4 tarjetas por página A4 vertical. Dos
tarjetas más el hueco necesitan:

```
2 × 100 + 2 = 202 mm
```

Pero el área imprimible es:

```
210 − 2 × 5 = 200 mm
```

Físicamente no caben con ambos márgenes de 5 mm. Las opciones eran:

1. Mantener 5 mm y aceptar 1 columna (2 tarjetas/página, 5 páginas para 10 nombres),
   incumpliendo el resultado esperado.
2. Reducir el margen automáticamente cuando el exceso es pequeño.

**Decisión.** Se implementa una regla explícita de **casi ajuste** en `fitAxis`:

- se calcula cuántas tarjetas caben con el margen solicitado;
- si la siguiente tarjeta cabe en la hoja pero se pasa del área imprimible por
  **como máximo la separación configurada**, se conserva;
- el margen efectivo de ese eje pasa a `(tamañoHoja − cuadrícula) / 2`;
- se emite un aviso `margin-relaxed-x` o `margin-relaxed-y`;
- preview y PDF usan el mismo `offsetMm` y `effectiveMarginMm`.

En el ejemplo, el margen horizontal efectivo es `(210 − 202) / 2 = 4 mm`. El
resultado son 2 columnas × 2 filas = 4 tarjetas por página y 3 páginas para 10
nombres. La regla también actúa en vertical y en horizontal: en A4 horizontal,
`100 × 100 mm` con los mismos ajustes produce igualmente 4 tarjetas/página con
margen vertical efectivo de 4 mm.

**Limitación documentada.** El margen configurado no siempre se respeta al pie de
la letra; cuando se relaja, la interfaz lo dice. Si se prefiere un margen estricto,
basta aumentar la separación o reducir la tarjeta. La alternativa de incumplir el
caso de aceptación se consideró peor.

## ADR-005 · Recorte de imagen y texto en PDF

**Decisión.** Cada tarjeta dibuja la imagen en un rectángulo calculado por
`imageFitRect` y lo recorta con un `clip` PDF (`pushGraphicsState` → path → `clip` →
`endPath` → `popGraphicsState`). El texto se dibuja dentro del mismo clip salvo que
`allowOverflow` esté activo; en ese caso se dibuja después del clip.

**Motivos.** `cover` necesita recortar sin deformar; el texto no debe invadir otras
tarjetas por defecto. El recorte es vectorial, no una máscara rasterizada.

## ADR-006 · Fuentes de Google empaquetadas y licencia

**Decisión.** Se incluyen 16 familias de Google Fonts (25 TTF) en
`public/fonts/google/`: Inter, Montserrat, Fredoka, Anton SC, Bowlby One,
Bowlby One SC, Cherry Bomb One, Chicle, Fruktur, Kavoon, Knewave, Londrina Solid,
Luckiest Guy, Rubik Spray Paint, Staatliches y Pacifico. La aplicación las sirve
localmente para la vista previa y para incrustarlas en el PDF. Además,
`index.html` conserva el `<link>` de Google Fonts solicitado; los archivos locales
son la fuente de verdad.

**Motivos.** Al usar el mismo TTF en el navegador y en `pdf-lib`, las métricas y
los glifos de la vista previa coinciden con el PDF y la exportación funciona sin
conexión. DejaVu se descartó porque el encargo pedía el conjunto visual de Google
Fonts.

**Consecuencias.** Solo se habilitan negrita y cursiva cuando existe un corte real
(Inter, Montserrat, Fredoka y Londrina Solid en negrita; Fruktur en cursiva). En el
resto, el botón se deshabilita y el estilo se limpia al cambiar de familia: no se
sintetizan cortes falsos, así que preview y PDF nunca divergen. El nombre se dibuja
como contornos del mismo TTF que usa la vista previa, sin incrustar la fuente,
porque pdf-lib corrompe el PDF con varias familias al incrustarla completa o por
subconjunto. Las licencias están en `public/fonts/google/OFL.txt`
(SIL OFL 1.1; Luckiest Guy es Apache 2.0).

## ADR-007 · Persistencia local, sin backend

**Decisión.** El estado vive en memoria y se persiste en el navegador:
`localStorage` guarda la configuración completa (incluidas las capas) e IndexedDB
guarda la imagen de fondo. No hay backend, cuentas ni base de datos.

**Motivos.** El requisito excluye servicios externos y la exportación es local. La
persistencia evita perder el trabajo al recargar sin introducir un servidor. Todo lo
leído se sanea campo por campo para que una copia antigua o corrupta no rompa el
editor; la imagen va a IndexedDB para no chocar con el límite de ~5 MB de
`localStorage`.

## ADR-009 · Capas heredadas y fondo por color

**Decisión.** El diseño de la tarjeta se compone de tres piezas heredadas por todas
las tarjetas: `extraTexts` (textos estáticos), `extraImages` (imágenes decorativas) y
`cardBackground` (imagen o color sólido). El nombre por tarjeta sigue siendo el único
texto variable.

**Geometría.** Las capas usan milímetros desde la esquina superior izquierda de la
tarjeta. En una capa de texto, `xMm`/`yMm` son el inicio de la línea base y la
rotación se aplica alrededor de ese punto; en una capa de imagen, `xMm`/`yMm` son la
esquina superior izquierda, `widthMm`/`heightMm` su caja y la rotación se aplica
alrededor de su centro. La vista previa SVG y el PDF convierten esas coordenadas en
el mismo punto, y ambas recortan las capas al borde de la tarjeta.

**Recorte y transparencia.** Una capa de imagen puede sobresalir de la tarjeta y
medir más que ella: `clampImageLayer` solo exige 3 mm visibles y el redimensionado
admite hasta 1000 mm. El lienzo del editor mide exactamente la tarjeta, sin margen ni
marco visibles; el arrastre fuera funciona por captura de puntero y los tiradores
exteriores se dibujan con `overflow: visible`.
El recorte lo hace el `clipPath` de la vista previa y el `clip` del PDF. La
transparencia es un `opacity` de 0 a 1 por elemento, aplicado con el atributo SVG
`opacity` y la opción `opacity` de `drawSvgPath`/`drawImage`.

**Rotación y volteo de imágenes.** `drawImage` de pdf-lib no acepta `xScale`/
`yScale` y siempre transforma alrededor del ancla que recibe, así que el volteo se
consigue con ancho o alto negativos y `imageTransformAnchor` desplaza el ancla para
que rotación y espejo ocurran alrededor del centro de la caja. La vista previa usa
`translate → rotate → scale` sobre el mismo centro. El resultado está cubierto por
una prueba que renderiza una imagen bicolor y comprueba que las mitades se
intercambian sin mover la caja.

**Orden de dibujo.** Fondo → imágenes decorativas → nombre → textos extra. Así el
nombre queda sobre las imágenes y los textos decorativos quedan encima de todo.

**Exportación.** Cada imagen decorativa se incrusta una sola vez y se reutiliza en
todas las tarjetas. Cada familia de texto extra se dibuja como contornos de su TTF
real, igual que el nombre. En modo color sólido no se exige imagen de fondo.

**Motivos.** Permite un diseño más rico sin romper la herencia ni duplicar recursos
en el PDF, y mantiene la paridad exacta entre vista previa y archivo exportado.

## ADR-008 · Estrategia de pruebas

**Decisión.** Vitest con cuatro capas:

1. dominio puro (nombres, layout, tipografía, documento);
2. PDF real abierto con `pdfjs-dist` para comprobar páginas, tamaño, texto y
   posición;
3. render del PDF a canvas con `@napi-rs/canvas` para verificar color e imagen;
4. UI con Testing Library y polyfill de `PointerEvent` para el arrastre.

**Motivos.** Probar solo el modelo no detecta errores de pdf-lib; probar solo la UI
no garantiza geometría física. La combinación cubre el recorrido completo.

## Registro de revisión

### Revisión 1 · Layout y caso de aceptación

- **Hallazgo:** 2×100 mm + 2 mm no cabe en 200 mm imprimibles.
- **Resolución:** ADR-004, aviso visible y pruebas que fijan 4 tarjetas/página y
  3 páginas.
- **Efecto secundario detectado:** la regla también relaja el eje vertical en A4
  horizontal, dando 4 tarjetas/página en lugar de 2. Se revisaron las pruebas y la
  documentación para reflejar el comportamiento real y coherente.

### Revisión 2 · Nombres y líneas vacías

- **Hallazgo:** un salto de línea final contaba como línea vacía ignorada, inflando
  el mensaje.
- **Resolución:** se descarta un único segmento final vacío antes de contar; las
  líneas vacías intermedias sí se informan. Pruebas actualizadas.

### Revisión 3 · Rotación preview/PDF

- **Hallazgo:** el editor visual rotaba alrededor del ancla, mientras preview y PDF
  rotan alrededor del origen del texto (izquierda/línea base).
- **Resolución:** el editor usa el mismo origen que preview/PDF; la rotación PDF es
  el negativo de la rotación SVG para compensar el eje Y invertido.

### Revisión 4 · Pruebas de interfaz

- **Hallazgo:** Testing Library no limpiaba el DOM entre pruebas y jsdom no
  implementa `PointerEvent`, por lo que el arrastre no recibía `button`/`pointerId`.
- **Resolución:** `cleanup` explícito en `tests/setup.ts`, polyfill mínimo de
  `PointerEvent` y shims de captura de puntero. Las 11 pruebas de UI pasan.

### Revisión 5 · Verificación del PDF real

- **Comprobado:** 3 páginas, `210 × 297 mm`, nombres en orden, texto extraíble
  (`María`, `Sofía`, `Benjamín`), tamaño de fuente, imagen renderizada y cortes.
- **Comprobado en horizontal:** 3 páginas, `297 × 210 mm`, 4 tarjetas/página.
- **Archivo de ejemplo:** `examples/tarjetas_personalizadas.pdf`.

### Revisión 6 · Persistencia de la configuración

- **Hallazgo:** al recargar se perdían todos los ajustes y volvía la lista de ejemplo.
- **Resolución:** `src/domain/persistence.ts` guarda el `AppConfig` completo en
  `localStorage` con una clave versionada y guardado diferido de 400 ms. Al leer se
  sanea campo por campo; si la imagen excede la cuota se reintenta sin ella. La
  imagen de ejemplo solo se carga cuando no hay configuración restaurada, para que
  «Quitar» sobreviva a la recarga.
- **Comprobado:** en Chromium, cambiar la lista a «Ana / Luis» y recargar mantiene
  los 2 nombres y 1 página; 7 pruebas unitarias y 2 de interfaz cubren el flujo.

## Revisión 7 · Imagen en IndexedDB y aviso de autoajuste

- **Hallazgo 1:** una imagen de ~5 MB no cabía en `localStorage`; se guardaba el
  resto sin la imagen y sin avisar, así que al recargar desaparecía.
- **Resolución:** `src/domain/imageStore.ts` guarda la imagen en IndexedDB; en
  `localStorage` solo queda la configuración con `imageStore: 'indexeddb'`. Al
  arrancar no se guarda nada hasta haber leído la imagen, para no sobrescribirla.
- **Hallazgo 2:** con «Ajuste automático» y un «Ancho máximo» pequeño, subir el
  tamaño no cambiaba nada y la interfaz no lo explicaba. Además, pasar a una
  tarjeta pequeña dejaba el ancho máximo recortado al volver a una grande.
- **Resolución:** aviso bajo «Tamaño» con el tamaño real mostrado; el ancho máximo
  que ocupaba toda la tarjeta sigue al nuevo ancho de tarjeta.
- **Comprobado:** en Chromium, PNG de 4,8 MB restaurado tras recargar; con ancho
  máximo de 30 mm el aviso aparece y a 80 mm el texto pasa a 60 pt.

## Revisión 8 · Interfaz simplificada

- **Hallazgo:** el panel acumulaba opciones que el usuario no usa y que estorbaban:
  autoajuste, tamaño mínimo, desbordamiento, alineaciones y ancho máximo, repartidas
  en dos secciones separadas (tipografía y posición).
- **Resolución:** «Tipografía» y «Posición del nombre» pasan a una sola sección
  **Tipografía y posición** justo debajo de la imagen; X/Y y rotación viven en el
  desplegable **Posición y rotación**. Se eliminan autoajuste, tamaño mínimo,
  desbordamiento, alineaciones y ancho máximo. En el modelo quedan fijos
  `hAlign: 'center'`, `vAlign: 'middle'`, `autoFit: false`, `allowOverflow: false` y
  `maxWidthMm: null`, y la lectura de la configuración guardada los fuerza para que
  una copia antigua no reactive opciones retiradas.
- **Comprobado:** `npx tsc --noEmit` sin errores, 95 pruebas en verde y build
  correcto. La comprobación visual en el navegador quedó pendiente por falta de
  permiso de acceso al navegador.

## Revisión 9 · Capas, fondo por color y flujo guiado

- **Hallazgo:** el rediseño pedía que un usuario nuevo entendiera la app en segundos
  y poder añadir textos e imágenes decorativas heredados por todas las tarjetas.
- **Resolución:** modelo de dominio con `TextLayer`, `ImageLayer` y `CardBackground`
  (T9.1); render de capas y fondo por color en la vista previa SVG y el PDF (T9.2);
  editor con lista de elementos, selección e inspector contextual, arrastre y
  teclado de la capa seleccionada (T9.3); barra superior de iconos y panel de
  propiedades contextual que solo aparece al seleccionar (T9.4); tiradores de
  tamaño en las esquinas y de rotación sobre el elemento seleccionado, también para
  imágenes (T9.6), con volteo H/V y rotación continua; recorte por desbordamiento y
  transparencia por elemento (T9.7).
- **Comprobado:** `npx tsc --noEmit` sin errores, **129 pruebas en 10 archivos** en
  verde y `npm run build` limpio. Revisión visual en navegador a 663 px: barra de
  iconos, tarjeta modelo primero, panel inferior con solo las opciones del elemento
  seleccionado y cierre correcto; el layout de escritorio no se pudo ver a ese
  ancho. No se ha hecho `git push`.

## Revisión 10 — Visibilidad, inicial, orden, Times New Roman y centrado

- **Hallazgo 1:** al ocultar y volver a mostrar el nombre o la inicial se perdían
  propiedades y el orden de apilado, y la inicial volvía a copiar el estilo del
  nombre.
- **Resolución 1:** `showName` y `showInitial` solo controlan la visibilidad; la
  plantilla, `initialLayer` y `elementOrder` se conservan. Quitar la inicial desde
  su inspector sí elimina la capa y su posición en el orden. Las configuraciones
  antiguas con `initialLayer` sin `showInitial` migran como visibles.
- **Hallazgo 2:** solo se podían reordenar algunas capas o el orden no coincidía
  entre editor, vista previa y PDF; la lista no incluía nombre ni inicial.
- **Resolución 2:** `elementOrder: string[]` con IDs estables (`name`, `initial` y
  los IDs de capas) gobierna la lista de **Elementos** y el orden de pintado de
  atrás hacia delante en editor, vista previa y PDF. Los IDs nuevos se añaden al
  final y los eliminados se ignoran al resolver.
- **Hallazgo 3:** el marco de selección de la inicial usaba una estimación por
  número de caracteres y no coincidía con la letra dibujada.
- **Resolución 3:** `useLayerFontMetrics` carga las métricas de cada variante de
  fuente del documento y `textLayerBoxMm` calcula la caja real (avance, ascenso y
  descenso) alrededor de la línea base. La inicial se centra al crearse con el
  ancho real de la primera letra.
- **Hallazgo 4:** no había botones para centrar elementos en la tarjeta y una
  rotación podía descentrar la caja visual.
- **Resolución 4:** los desplegables de posición de nombre, inicial, texto e imagen
  incluyen **Horizontal** y **Vertical**; `rotatedTextBoxCenterOffset` calcula el
  desplazamiento del rectángulo girado y las imágenes se centran por su caja sin
  rotar (su pivote es el centro).
- **Hallazgo 5:** el centrado se aplicaba una sola vez y no quedaba reflejado como
  estado activo; además la caja de avance/ascenso no centraba visualmente glifos con
  bearings o descendentes distintos (`C`, `J`, `I`) y la inicial no se recalculaba
  por tarjeta.
- **Resolución 5:** flags opcionales persistentes `centerX`/`centerY` por elemento;
  los botones exponen `aria-pressed` y clase activa; `resolveTextLayerPosition`,
  `resolveImageLayerPosition` y `resolveText` recalculan la posición efectiva en
  editor, vista previa, miniaturas y PDF. El centrado de textos e inicial usa la
  caja de tinta real (`textBoundsUnits`/`measureTextInk`) por glifo y por tarjeta,
  con fallback a las métricas de avance/ascenso si no hay límites de glifo. Mover
  manualmente un eje (arrastre, teclado o X/Y) desactiva solo su flag.
- **Tipografía:** se añade Times New Roman con cuatro cortes TTF reales (regular,
  negrita, cursiva y negrita cursiva), con paridad en vista previa y PDF.
- **Comprobado:** `npx tsc --noEmit` sin errores, **176 pruebas en 10 archivos** en
  verde y `npm run build` limpio.

## Riesgos y mitigaciones

| Riesgo | Mitigación |
| ------ | ---------- |
| Métricas de fuente distintas entre navegador y fontkit | Se usan las métricas de fontkit para posicionar y autoajustar; la fuente visual es la misma familia. |
| Nombres extremadamente largos | Autoajuste con mínimo configurable + aviso si aun así no cabe. |
| Imagen enorme | Se incrusta una sola vez y se reutiliza en todas las tarjetas. |
| Confusión por el margen relajado | Aviso explícito en la UI y documentación. |
| Navegadores sin PointerEvent | La app usa eventos de puntero estándar; la suite polyfilla jsdom, no el navegador real. |
| `localStorage`/IndexedDB bloqueado o lleno | Se avisa una vez; la app sigue funcionando en memoria. La imagen va a IndexedDB para no chocar con el límite de ~5 MB. |
