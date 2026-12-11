# Informe de pruebas

Fecha de ejecución: 10 de diciembre de 2026.

## Resumen

| Comprobación | Resultado |
| ------------ | --------- |
| `npx tsc --noEmit` | ✅ Sin errores |
| `npm run build` | ✅ Build correcto |
| `npx vitest run` | ✅ **95 pruebas / 9 archivos** |
| PDF de ejemplo | ✅ 3 páginas A4, 462 480 bytes |
| Verificación con pdfjs + canvas | ✅ Texto, tamaño y render correctos |
| Navegador real | ✅ Sin errores de consola; selector de fuentes, arrastre, exportación y validación manual |

## Suite automatizada

```
✓ tests/names.test.ts           (8 tests)
✓ tests/layout.test.ts          (14 tests)
✓ tests/typography.test.ts      (21 tests)
✓ tests/document.test.ts        (16 tests)
✓ tests/persistence.test.ts     (7 tests)
✓ tests/imageStore.test.ts      (4 tests)
✓ tests/pdf/pdf.test.ts         (9 tests)
✓ tests/pdf/fonts-render.test.ts (1 test)
✓ tests/ui/App.test.tsx         (15 tests)

Test Files  9 passed (9)
Tests       95 passed (95)
Duration    ~4.2 s
```

### Cobertura funcional

**Nombres**

- recorte de espacios y omisión de líneas vacías;
- CRLF, CR, BOM y salto final;
- acentos, ñ, griego, chino, emoji;
- nombres compuestos, duplicados y orden;
- HTML/JavaScript tratado como texto literal.

**Persistencia**

- ida y vuelta de todos los campos de la configuración;
- valores por defecto cuando no hay nada guardado;
- carga corrupta detectada y sustituida por los valores por defecto;
- saneado de familia, tamaño, color, alineaciones, ancho máximo y ajuste;
- imagen sobredimensionada omitida sin perder el resto;
- reintento sin imagen cuando se supera la cuota de `localStorage`;
- borrado explícito de lo guardado;
- imagen de 7 MB guardada y leída en IndexedDB (fake-indexeddb), fuera de
  `localStorage`;
- aviso en la interfaz cuando el ajuste automático limita el tamaño escrito.

**Layout**

- 1 tarjeta → 1 página;
- 100×100 / 5 mm / 2 mm / 10 nombres → 4 por página y 3 páginas;
- capacidad y paginación sin pérdidas, duplicados ni páginas vacías;
- ausencia de solapamientos y de tarjetas fuera de la hoja;
- vertical/horizontal, márgenes, huecos y centrado;
- errores de dimensiones cero, negativas, `NaN` e infinitas;
- tarjeta de página completa sin márgenes.

**Tipografía**

- anchura real con métricas;
- autoajuste y mínimo;
- alineaciones izquierda/centro/derecha y arriba/medio/abajo;
- límites del ancla y overflow;
- línea base, colores y selección de archivo de fuente;
- catálogo de las 16 familias, mapeo de cortes reales y fallback de negrita/cursiva.

**Documento**

- preparación de 10 nombres en 3 páginas;
- herencia de la plantilla común;
- imagen ausente/inválida;
- lista vacía, líneas en blanco y duplicados;
- dimensiones/márgenes/huecos/tamaños/color/rotación inválidos;
- aviso de margen relajado no bloqueante;
- nombres demasiado anchos con y sin autoajuste;
- orientación y orden de tarjetas.

**PDF**

- 3 páginas A4 verticales exactas (210×297 mm);
- 3 páginas A4 horizontales (297×210 mm);
- nombres extraíbles y en orden con pdfjs;
- posición X/Y y tamaño de fuente comparados con el modelo de preview;
- color magenta renderizado sobre la imagen;
- autoajuste de nombre largo dentro del ancho;
- líneas de corte sin cambiar la paginación;
- rechazo de documento sin imagen;
- los 25 TTF del catálogo existen y fontkit los abre sin errores;
- render de las 16 familias incrustadas: el nombre pinta píxeles del color pedido.

**Interfaz**

- resumen inicial 10 / 4 / 3;
- 4 tarjetas en la primera página y estilo heredado;
- editor visible y nota de herencia;
- cambio de nombres y recuento de líneas ignoradas;
- error con lista vacía y estado vacío de preview;
- horizontal → 3 páginas;
- color, negrita y familia actualizados en vivo;
- selector con 16 opciones y cada familia en su tipografía;
- fuente sin negrita/cursiva deshabilita esos botones y el PDF usa el corte real;
- movimiento con flechas;
- arrastre con puntero y actualización de X/Y;
- geometría del texto en la vista previa comparada con el modelo del PDF;
- bloqueo de exportación sin imagen.

## Verificación del PDF de ejemplo

Comando:

```bash
npm run sample
node scripts/verify-pdf.mjs
```

Salida:

```
pages=3
page 1: 210.00 x 297.00 mm
María | Carlos | Valentina | Santiago
page 2: 210.00 x 297.00 mm
Luciana | Mateo | Camila | Daniel
page 3: 210.00 x 297.00 mm
Sofía | Benjamín
```

Se renderizaron las tres páginas a PNG con `@napi-rs/canvas` y se revisaron
visualmente: imagen de fondo, texto nítido, 4 tarjetas en las dos primeras páginas
y 2 en la última. El PDF exportado desde el navegador en horizontal también se
verificó: `297 × 210 mm`, 3 páginas, 4 nombres en la primera y cortes visibles.

## Verificación manual en navegador

| Acción | Resultado |
| ------ | --------- |
| Carga inicial | Ejemplo y 10 nombres precargados; sin errores de consola |
| Resumen | 10 nombres · 4 por hoja · 3 páginas · aviso de margen |
| Vista previa | A4 vertical, 4 tarjetas, miniaturas de 3 páginas |
| Arrastrar nombre | X pasó de 50 a 58.08 mm; estado actualizado |
| Restablecer | X/Y volvieron a 50/70 mm |
| Selector de fuentes | 16 opciones, cada una en su tipografía; Inter/Pacifico cargadas |
| Pacifico | Tarjeta y disparador en Pacifico; Negrita y Cursiva deshabilitadas |
| Menú de fuentes | Se abre completo dentro del sidebar, con scroll y volteo si falta espacio |
| Horizontal + cortes | 3 páginas, 4 tarjetas, `viewBox 0 0 297 210` |
| Exportar PDF | `tarjetas_diseno-ejemplo.pdf`, 3 páginas, texto correcto |
| Archivo inválido | Mensaje de contenido no válido; imagen anterior conservada |

## Advertencias conocidas

- El bundle principal ronda 1.44 MB (600 KB gzip) porque incluye `pdf-lib`,
  `fontkit` y React. Vite avisa del tamaño; no impide el build. Se puede dividir con
  importación dinámica en el futuro.
- El nombre se dibuja como contornos vectoriales del mismo TTF que usa la vista
  previa, sin incrustar la fuente, porque pdf-lib corrompe el PDF con varias
  familias al incrustarla completa o por subconjunto. El PDF de ejemplo pesa 462 KB.
- `npm audit` reporta vulnerabilidades transitivas de la cadena de dependencias.
  No se ha aplicado `npm audit fix --force` para no introducir cambios mayores sin
  revisión.
- La regla de casi ajuste de márgenes reduce el margen efectivo en el caso límite;
  es intencionada y visible como aviso (ver `DECISIONS.md`).

## Reproducción

```bash
npm install
npx tsc --noEmit
npm test
npm run build
npm run sample
node scripts/verify-pdf.mjs
```
