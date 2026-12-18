# Especificación funcional

## 1. Objetivo

Construir una aplicación web ejecutable que reciba una imagen de fondo y una lista
de nombres y produzca un PDF A4 de varias páginas con tarjetas personalizadas. El
diseño visual se configura una sola vez sobre la primera tarjeta y se hereda en
todas las demás; únicamente cambia el texto del nombre.

## 2. Alcance

Incluido:

- carga, previsualización y sustitución de imagen PNG/JPG/JPEG;
- lista de nombres editable con validación;
- medidas físicas de tarjeta en milímetros;
- configuración de impresión A4;
- editor visual y numérico del texto;
- capas heredadas de texto e imagen y fondo de tarjeta por imagen o color sólido;
- barra superior de iconos y panel de propiedades contextual;
- vista previa multipágina con zoom y miniaturas;
- exportación PDF vectorial con imagen y fuentes incrustadas;
- pruebas automatizadas y documentación.

Excluido:

- cuentas, autenticación, base de datos o backend;
- guardado permanente de proyectos;
- otros tamaños de papel distintos de A4;
- edición de varias plantillas distintas en un mismo documento;
- texto multilínea.

## 3. Flujo principal

1. La aplicación arranca con `sample-background.png` y 10 nombres de ejemplo.
2. La tarjeta modelo aparece primero; la barra superior de iconos abre **Fondo**,
   **Tamaño y hoja**, **Textos** o **Revisar**.
3. El panel de propiedades solo se muestra al abrir una sección o seleccionar un
   elemento, y muestra únicamente las opciones de ese elemento.
4. Cada cambio recalcula el documento de forma síncrona y actualiza la vista previa.
5. Al pulsar **Exportar PDF**, si no hay errores, se genera y descarga el PDF.

## 4. Requisitos funcionales

### 4.1 Imagen de fondo

- **RF-IMG-1**: acepta PNG, JPG y JPEG.
- **RF-IMG-2**: muestra miniatura, nombre de archivo, dimensiones originales en
  píxeles y tamaño del archivo.
- **RF-IMG-3**: se puede sustituir sin perder nombres, configuración ni tipografía.
- **RF-IMG-4**: se puede quitar; en modo fondo por imagen la exportación queda
  bloqueada, pero en modo color sólido no se exige imagen.
- **RF-IMG-5**: valida extensión, contenido real, tamaño no vacío y dimensiones.
- **RF-IMG-6**: un archivo inválido muestra un error comprensible y conserva la
  imagen anterior.
- **RF-IMG-7**: admite ajuste `cover` (cubrir, recortando) y `contain` (contener,
  dejando espacio).
- **RF-IMG-8**: la imagen se incrusta en el PDF, no se rasteriza la página.

### 4.2 Lista de nombres

- **RF-NOM-1**: un nombre por línea; se recortan espacios al inicio y al final.
- **RF-NOM-2**: las líneas vacías o con solo espacios se ignoran.
- **RF-NOM-3**: se conservan acentos, ñ, diacríticos, alfabetos no latinos, emoji y
  el orden de entrada.
- **RF-NOM-4**: se conservan nombres compuestos y espacios internos.
- **RF-NOM-5**: los duplicados generan tarjetas independientes y producen un aviso.
- **RF-NOM-6**: el texto se trata siempre como texto plano; nunca como HTML o JS.
- **RF-NOM-7**: si no queda ningún nombre, se muestra un error y no se exporta.
- **RF-NOM-8**: la lista sigue siendo editable después de cambiar cualquier ajuste.

### 4.3 Tamaño de tarjeta

- **RF-TAR-1**: ancho y alto se expresan en milímetros.
- **RF-TAR-2**: deben ser números finitos y mayores que cero.
- **RF-TAR-3**: al cambiar las dimensiones se recalculan cuadrícula, paginación y
  posición del texto.
- **RF-TAR-4**: si la tarjeta no cabe en el área imprimible, se muestra un error
  claro y no se genera un PDF incompleto.
- **RF-TAR-5**: se ofrecen presets `100 × 100`, `85 × 55` y `50 × 50 mm`.

### 4.4 Configuración de impresión

- **RF-IMP-1**: papel A4 y orientación vertical u horizontal.
- **RF-IMP-2**: margen, separación horizontal y separación vertical en mm, no
  negativos.
- **RF-IMP-3**: opción de centrar la cuadrícula completa en el área imprimible.
- **RF-IMP-4**: opción de líneas de corte.
- **RF-IMP-5**: ninguna tarjeta puede solaparse, quedar fuera de la hoja, omitirse o
  duplicarse.
- **RF-IMP-6**: no se generan páginas vacías.
- **RF-IMP-7**: un cambio de orientación, margen, hueco o tamaño recalcula capacidad
  y número de páginas.
- **RF-IMP-8**: si una fila o columna no cabe por muy poco, se aplica la regla de
  casi ajuste documentada en `DECISIONS.md` y se informa con un aviso.

### 4.5 Editor de la tarjeta modelo

- **RF-EDI-1**: familia tipográfica elegida entre 16 Google Fonts y Times New Roman
  (17 familias), con un selector que muestra cada familia en su propia tipografía y
  solo habilita los cortes reales disponibles (regular, negrita, cursiva, negrita
  cursiva).
- **RF-EDI-2**: tamaño en puntos, color hexadecimal, negrita y cursiva. Negrita y
  cursiva solo se ofrecen si la familia tiene ese corte real; en caso contrario el
  control se deshabilita y el estilo se limpia.
- **RF-EDI-3**: el nombre se arrastra dentro de la tarjeta con el ratón.
- **RF-EDI-4**: las flechas mueven el texto; `Shift` usa pasos mayores.
- **RF-EDI-5**: X/Y se pueden editar numéricamente en milímetros, dentro del
  desplegable **Posición y rotación**.
- **RF-EDI-6**: el desplegable de posición de nombre, inicial, texto e imagen
  incluye botones para centrar horizontal y verticalmente la caja visual del
  elemento respecto a la tarjeta, considerando su rotación y la caja de tinta real
  de su glifo o texto (con métricas por tarjeta en la inicial). El centrado se
  guarda por eje (`centerX`/`centerY`), muestra su estado activo, se recalcula al
  cambiar tarjeta, tamaño, fuente, texto o rotación y se desactiva solo el eje
  movido manualmente con arrastre, teclado o campos X/Y.
- **RF-EDI-7**: el texto siempre se mantiene dentro de la tarjeta; no hay opción de
  desbordamiento.
- **RF-EDI-8**: rotación opcional en grados, dentro del mismo desplegable.
- **RF-EDI-9**: el tamaño escrito se aplica tal cual: no hay autoajuste ni tamaño
  mínimo.
- **RF-EDI-10**: la alineación es siempre centrada (horizontal y vertical).
- **RF-EDI-11**: acción de restablecer estilo y posición.
- **RF-EDI-12**: la tarjeta modelo y todas las tarjetas comparten exactamente la
  misma plantilla; solo cambia el nombre.
- **RF-EDI-13**: el nombre, cada texto y cada imagen son elementos seleccionables;
  el inspector contextual muestra solo las opciones del elemento seleccionado y un
  clic fuera de la tarjeta lo deselecciona.
- **RF-EDI-14**: el elemento seleccionado se arrastra con el ratón y se mueve con
  las flechas; el resto de elementos no se desplaza.
- **RF-EDI-15**: el elemento seleccionado muestra cuatro tiradores de tamaño en las
  esquinas y un tirador circular de rotación; en texto y nombre las esquinas escalan
  el tamaño de fuente y el círculo rota alrededor de la línea base; en imágenes las
  esquinas escalan ancho/alto conservando la proporción y el círculo rota alrededor
  del centro.
- **RF-EDI-16**: las imágenes se pueden voltear en horizontal y en vertical sin
  mover su caja; el volteo se aplica igual en la vista previa y en el PDF.
- **RF-EDI-17**: el nombre, cada texto y cada imagen tienen transparencia de 0 a
  100 %, editable en el inspector y aplicada igual en la vista previa y en el PDF.

### 4.6 Vista previa

- **RF-PRE-1**: muestra páginas A4 completas con proporciones físicas correctas.
- **RF-PRE-2**: navegación anterior/siguiente y salto mediante miniaturas.
- **RF-PRE-3**: zoom entre 35 % y 200 %, con ajuste a la ventana.
- **RF-PRE-4**: muestra u oculta guías de margen y bordes de tarjeta.
- **RF-PRE-5**: refleja líneas de corte cuando están activas.
- **RF-PRE-6**: muestra el número de página, total y tarjetas de la página.
- **RF-PRE-7**: usa la misma geometría, fuente, tamaño, color y rotación que el PDF.

### 4.7 Exportación PDF

- **RF-PDF-1**: páginas de `210 × 297 mm` o `297 × 210 mm` exactas.
- **RF-PDF-2**: una página por cada grupo de tarjetas que quepa; sin páginas extra.
- **RF-PDF-3**: todos los nombres aparecen una vez, en orden, con acentos.
- **RF-PDF-4**: texto vectorial dibujado como contornos del mismo TTF que usa la
  vista previa, sin incrustar la fuente (pdf-lib corrompe el PDF con varias
  familias al incrustarla completa o por subconjunto).
- **RF-PDF-5**: imagen de fondo incrustada y recortada según el ajuste.
- **RF-PDF-6**: posición y tamaño del texto equivalentes a la vista previa.
- **RF-PDF-7**: líneas de corte opcionales sin alterar la paginación.
- **RF-PDF-8**: nombre de archivo descriptivo basado en la imagen.
- **RF-PDF-9**: errores claros y bloqueo de exportación ante datos inválidos.

### 4.8 Persistencia local

- **RF-PER-1**: la configuración completa se guarda en `localStorage` y se restaura
  al volver a cargar la aplicación.
- **RF-PER-2**: se guardan tamaño de tarjeta, impresión, tipografía, posición,
  ajuste de imagen, lista de nombres, capas de texto e imagen, fondo de tarjeta e
  imagen de fondo.
- **RF-PER-3**: los datos leídos se validan campo por campo; un valor corrupto o
  fuera de rango cae al valor por defecto sin romper el editor.
- **RF-PER-4**: la imagen de fondo se guarda en IndexedDB para admitir archivos de
  varios MB; solo si IndexedDB no está disponible se intenta `localStorage` y, si no
  cabe, se avisa al usuario de que la imagen no se conservará.
- **RF-PER-5**: existe una acción para borrar lo guardado y volver a los valores por
  defecto.

### 4.9 Capas heredadas y fondo de tarjeta

- **RF-CAP-1**: se pueden añadir varios textos estáticos y varias imágenes
  decorativas; todos se repiten idénticos en cada tarjeta.
- **RF-CAP-2**: cada capa de texto tiene contenido, familia, tamaño, color, negrita,
  cursiva, rotación y posición X/Y en milímetros.
- **RF-CAP-3**: cada capa de imagen tiene archivo, ancho, alto, rotación, volteo
  horizontal/vertical y posición X/Y en milímetros; se puede sustituir o quitar.
- **RF-CAP-4**: las capas se dibujan con la misma geometría en la vista previa y en
  el PDF, recortadas al borde de la tarjeta.
- **RF-CAP-5**: el fondo de tarjeta puede ser la imagen cargada o un color sólido
  hexadecimal; en modo color no se exige imagen para exportar.
- **RF-CAP-6**: las capas y el fondo se validan y se sanean al restaurar la
  configuración guardada; las capas corruptas se descartan campo a campo.
- **RF-CAP-7**: la navegación es una barra superior de iconos (Fondo, Tamaño y
  hoja, Elementos, Nombres, Revisar); la tarjeta modelo tiene su propia barra con
  dos iconos para añadir texto o imagen; al seleccionar un elemento aparece a la
  izquierda de la tarjeta una barra vertical de iconos con sus propiedades y cada
  icono abre un popup flotante con ese único control. La lista de elementos solo
  se abre desde su icono del header y se cierra al elegir uno. La lista de nombres
  es global y se abre desde su propio icono.
- **RF-CAP-8**: una capa de imagen puede sobresalir de la tarjeta para mostrar solo
  la zona deseada y puede ampliarse por encima del tamaño de la tarjeta (hasta
  1000 mm); se exige un mínimo de 3 mm visibles y el desbordamiento se recorta al
  borde en la vista previa y en el PDF.
- **RF-CAP-9**: cada capa guarda su transparencia (0–1) y las configuraciones
  antiguas sin ese campo migran a opaca.
- **RF-CAP-10**: **Mostrar nombre** y **Mostrar Inicial de nombre** solo cambian la
  visibilidad: conservan las propiedades, la capa y el orden de apilado al ocultar
  y volver a mostrar. Quitar la inicial desde su inspector sí elimina la capa.
- **RF-CAP-11**: cada elemento (nombre, inicial, textos e imágenes) ocupa una
  posición propia en una lista de orden que se puede cambiar con flechas o
  arrastrando; ese mismo orden de atrás hacia delante se usa en el editor, la vista
  previa y el PDF.
- **RF-CAP-12**: la inicial y cada capa de texto usan las métricas reales de su
  propia fuente y estilo para dibujar su caja en el editor y calcular su centrado,
  de modo que la letra queda alineada con su marco de selección.

## 5. Requisitos no funcionales

- **RNF-1**: debe ejecutarse con `npm install && npm run dev` y compilar con
  `npm run build`.
- **RNF-2**: no requiere backend, base de datos ni autenticación.
- **RNF-3**: interfaz en español, responsive de escritorio a móvil.
- **RNF-4**: sin dependencias de red en tiempo de ejecución salvo los archivos
  estáticos servidos por la propia aplicación.
- **RNF-5**: accesibilidad básica: etiquetas, roles, foco visible, botones con
  nombre accesible y estados `aria-pressed`.
- **RNF-6**: la generación del PDF no debe bloquear la interfaz de forma
  permanente; muestra estado de carga.
- **RNF-7**: pruebas automatizadas deterministas, sin depender de red.

## 6. Criterios de aceptación

| ID | Criterio | Verificación |
| -- | -------- | ------------ |
| CA-01 | 10 nombres con tarjetas 100×100, márgenes 5 y huecos 2 generan 3 páginas y 4 tarjetas/página | `layout.test.ts`, `document.test.ts`, PDF real |
| CA-02 | Una tarjeta 100×100 y un nombre generan 1 página y 1 tarjeta | `layout.test.ts`, `document.test.ts` |
| CA-03 | A4 vertical mide 210×297 mm y horizontal 297×210 mm en el PDF | `pdf.test.ts` |
| CA-04 | El PDF contiene exactamente los nombres de la lista, sin pérdidas ni duplicados | `pdf.test.ts` |
| CA-05 | Los nombres con tilde/ñ se conservan | `names.test.ts`, `pdf.test.ts` |
| CA-06 | Las líneas vacías no crean tarjetas | `names.test.ts`, UI |
| CA-07 | Un archivo inválido no reemplaza la imagen y muestra error | prueba manual + validación UI |
| CA-08 | Cambiar orientación/márgenes/dimensiones recalcula páginas | `layout.test.ts`, `document.test.ts` |
| CA-09 | No hay solapamientos ni tarjetas fuera de la hoja | `layout.test.ts` |
| CA-10 | La vista previa y el PDF comparten distribución y geometría | `pdf.test.ts` + modelo único |
| CA-11 | La exportación se bloquea con errores y muestra el motivo | `App.test.tsx`, `pdf.test.ts` |
| CA-12 | El PDF contiene texto vectorial, no una captura de la vista previa | `pdf.test.ts` + `verify-pdf.mjs` |
| CA-13 | Las capas de texto e imagen se dibujan en cada tarjeta en su posición | `layers.test.ts`, `pdf.test.ts`, UI |
| CA-14 | El fondo por color sólido exporta sin imagen y pinta la tarjeta | `layers.test.ts`, `pdf.test.ts`, UI |
| CA-15 | Los tiradores redimensionan y rotan texto e imagen en la tarjeta modelo | `App.test.tsx`, `pdf.test.ts` |
| CA-16 | El volteo H/V de una imagen no mueve su caja y se refleja en el PDF | `pdf.test.ts`, `App.test.tsx` |
| CA-17 | Una imagen fuera de la tarjeta se recorta al borde en el PDF | `pdf.test.ts`, `App.test.tsx` |
| CA-19 | Una imagen se puede ampliar por encima del tamaño de la tarjeta | `App.test.tsx` |
| CA-18 | La transparencia de un elemento se aplica en vista previa y PDF | `pdf.test.ts`, `App.test.tsx` |
| CA-20 | Ocultar y volver a mostrar nombre o inicial conserva propiedades, capa y orden | `App.test.tsx`, `persistence.test.ts` |
| CA-21 | El orden de elementos se aplica en editor, vista previa y PDF | `App.test.tsx`, `pdf.test.ts` |
| CA-22 | Los botones de centrado colocan la caja visual de cada elemento en el centro de la tarjeta, mantienen el flag activo por eje y se desactivan al mover manualmente | `layers.test.ts`, `typography.test.ts`, `document.test.ts`, `App.test.tsx`, `pdf.test.ts` |
| CA-23 | El marco de selección de la inicial coincide con la caja real de la letra | `App.test.tsx`, `layers.test.ts` |
| CA-24 | Times New Roman ofrece cortes reales regular, negrita, cursiva y negrita cursiva en pantalla y PDF | `App.test.tsx`, `pdf.test.ts` |

## 7. Casos límite

- Lista vacía o solo espacios.
- Nombre extremadamente largo con y sin autoajuste.
- Tarjeta mayor que el área imprimible.
- Dimensiones `0`, negativas, `NaN` o infinitas.
- Márgenes o huecos negativos.
- Rotación mayor de 360°.
- Color no hexadecimal.
- Una sola tarjeta o una tarjeta a página completa sin márgenes.
- 10 nombres en vertical y horizontal.
- Nombre duplicado intencionado.
- Texto con etiquetas HTML/JS (debe mostrarse literal).
- Archivo con extensión de imagen pero contenido inválido.
