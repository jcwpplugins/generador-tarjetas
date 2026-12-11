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
- vista previa multipágina con zoom y miniaturas;
- exportación PDF vectorial con imagen y fuentes incrustadas;
- pruebas automatizadas y documentación.

Excluido:

- cuentas, autenticación, base de datos o backend;
- guardado permanente de proyectos;
- otros tamaños de papel distintos de A4;
- edición de varias plantillas distintas en un mismo documento;
- texto multilínea o varios campos de texto por tarjeta.

## 3. Flujo principal

1. La aplicación arranca con `sample-background.png` y 10 nombres de ejemplo.
2. El usuario puede cambiar imagen, tamaño de tarjeta, nombres e impresión.
3. El usuario edita la tarjeta modelo (tipografía, color, alineación, posición,
   rotación, ancho máximo y autoajuste).
4. Cada cambio recalcula el documento de forma síncrona y actualiza la vista previa.
5. Al pulsar **Exportar PDF**, si no hay errores, se genera y descarga el PDF.

## 4. Requisitos funcionales

### 4.1 Imagen de fondo

- **RF-IMG-1**: acepta PNG, JPG y JPEG.
- **RF-IMG-2**: muestra miniatura, nombre de archivo, dimensiones originales en
  píxeles y tamaño del archivo.
- **RF-IMG-3**: se puede sustituir sin perder nombres, configuración ni tipografía.
- **RF-IMG-4**: se puede quitar; sin imagen la exportación queda bloqueada.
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

- **RF-EDI-1**: familia tipográfica elegida entre 16 Google Fonts, con un selector
  que muestra cada familia en su propia tipografía.
- **RF-EDI-2**: tamaño en puntos, color hexadecimal, negrita, cursiva y alineación
  horizontal/vertical. Negrita y cursiva solo se ofrecen si la familia tiene ese
  corte real; en caso contrario el control se deshabilita y el estilo se limpia.
- **RF-EDI-3**: el nombre se arrastra dentro de la tarjeta con el ratón.
- **RF-EDI-4**: las flechas mueven el texto; `Shift` usa pasos mayores.
- **RF-EDI-5**: X/Y se pueden editar numéricamente en milímetros.
- **RF-EDI-6**: hay acciones para centrar horizontal y verticalmente.
- **RF-EDI-7**: por defecto el texto no puede salir de la tarjeta; la opción
  **Permitir desbordamiento** lo autoriza explícitamente.
- **RF-EDI-8**: rotación opcional en grados.
- **RF-EDI-9**: autoajuste opcional con tamaño mínimo; el tamaño se reduce solo si
  el nombre supera el ancho máximo.
- **RF-EDI-10**: ancho máximo opcional, limitado al ancho de la tarjeta.
- **RF-EDI-11**: acción de restablecer estilo y posición.
- **RF-EDI-12**: la tarjeta modelo y todas las tarjetas comparten exactamente la
  misma plantilla; solo cambia el nombre.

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
  ajuste de imagen, lista de nombres e imagen de fondo.
- **RF-PER-3**: los datos leídos se validan campo por campo; un valor corrupto o
  fuera de rango cae al valor por defecto sin romper el editor.
- **RF-PER-4**: la imagen de fondo se guarda en IndexedDB para admitir archivos de
  varios MB; solo si IndexedDB no está disponible se intenta `localStorage` y, si no
  cabe, se avisa al usuario de que la imagen no se conservará.
- **RF-PER-5**: existe una acción para borrar lo guardado y volver a los valores por
  defecto.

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
