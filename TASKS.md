# Tareas y estado

## Fase 1 · Base del proyecto

- [x] Crear proyecto Vite + React 19 + TypeScript.
- [x] Configurar Vitest, jsdom, Testing Library y `@testing-library/jest-dom`.
- [x] Instalar `pdf-lib`, `@pdf-lib/fontkit`, `pdfjs-dist`, `@napi-rs/canvas` y
  `lucide-react`.
- [x] Configurar `tsconfig` estricto y build de producción.
- [x] Añadir las 16 familias de Google Fonts en `public/fonts/google` (25 TTF).
- [x] Generar imagen de ejemplo `public/sample-background.png`.

## Fase 2 · Dominio

- [x] Definir tipos, constantes de unidades y opciones.
- [x] Parseo de nombres con Unicode, BOM, CRLF, líneas vacías y duplicados.
- [x] Cálculo de cuadrícula, capacidad y paginación.
- [x] Regla de casi ajuste de márgenes y avisos asociados.
- [x] Geometría de ajuste de imagen `cover`/`contain`.
- [x] Métricas tipográficas con fontkit y fallback mientras carga.
- [x] Autoajuste, ancho máximo, alineaciones, anclajes y línea base.
- [x] Configuración por defecto y datos de ejemplo.
- [x] Validación y preparación del documento con errores/avisos.
- [x] Resolución de texto por tarjeta heredando la plantilla común.

## Fase 3 · PDF

- [x] Crear documento con páginas A4 en milímetros convertidos a puntos.
- [x] Incrustar imagen PNG/JPG y recortarla por tarjeta.
- [x] Dibujar el nombre como contornos del mismo TTF que usa la vista previa, sin
  incrustar la fuente (pdf-lib corrompe el PDF con varias familias).
- [x] Dibujar texto vectorial con color, tamaño y rotación.
- [x] Dibujar líneas de corte opcionales.
- [x] Añadir metadatos del documento.
- [x] Bloquear la generación si el documento no es exportable.
- [x] Descargar con nombre descriptivo.

## Fase 4 · Interfaz

- [x] Barra superior con marca, resumen, estado y acciones.
- [x] Panel lateral de configuración.
- [x] Carga, miniatura, metadatos, sustitución y eliminación de imagen.
- [x] Presets y validación de tamaño de tarjeta.
- [x] Editor de lista de nombres con contador y líneas ignoradas.
- [x] Controles de impresión y cortes.
- [x] Controles tipográficos y de posición.
- [x] Editor visual con arrastre, teclado y coordenadas X/Y.
- [x] Acciones de centrado y restablecimiento.
- [x] Vista previa SVG A4 con guías, cortes y textos reales.
- [x] Navegación de páginas y miniaturas.
- [x] Zoom, ajuste a ventana y paneles conmutables.
- [x] Toasts de éxito/error y banners de validación.
- [x] Diseño responsive.
- [x] Carga automática del ejemplo.
- [x] Persistencia de la configuración en `localStorage` con restauración al recargar.
- [x] Acción para restablecer la configuración guardada.
- [x] Interfaz simplificada: tipografía y posición en una sola sección bajo la imagen,
  X/Y y rotación en un desplegable, sin autoajuste, desbordamiento ni alineaciones.
- [x] Imagen de fondo en IndexedDB (las imágenes grandes ya no se pierden al recargar).
- [x] Aviso cuando el ajuste automático impide aplicar el tamaño de texto escrito.

## Fase 5 · Pruebas

- [x] Pruebas de parseo de nombres (8).
- [x] Pruebas de distribución y paginación (14).
- [x] Pruebas de tipografía, autoajuste, geometría y catálogo de fuentes (21).
- [x] Pruebas de preparación/validación del documento (16).
- [x] Pruebas de PDF con pdfjs-dist: páginas, tamaño A4, texto, color, imagen,
  autoajuste, cortes, errores y TTF del catálogo (9).
- [x] Prueba de render de las 16 familias incrustadas (1).
- [x] Pruebas de persistencia: ida y vuelta, datos corruptos, saneado, cuota e
  imagen sobredimensionada (7).
- [x] Pruebas de interfaz: resumen, nombres, errores, orientación, estilos, selector
  de fuentes, arrastre, teclado, restauración, restablecimiento y aviso de autoajuste (15).
- [x] Pruebas del almacén de imágenes en IndexedDB (4).
- [x] Corregir limpieza de Testing Library y polyfill de `PointerEvent` en jsdom.
- [x] Suite completa en verde: **95 pruebas / 9 archivos**.

## Fase 6 · Ejemplo y documentación

- [x] Script `scripts/create-sample.ts` para generar el PDF sin navegador.
- [x] PDF de ejemplo `examples/tarjetas_personalizadas.pdf` (3 páginas A4).
- [x] Script `scripts/verify-pdf.mjs` con render PNG y extracción de texto.
- [x] Captura de interfaz `examples/vista-general.png`.
- [x] `README.md`.
- [x] `SPEC.md`.
- [x] `TASKS.md`.
- [x] `DECISIONS.md`.
- [x] `TEST-REPORT.md`.

## Fase 7 · Verificación manual

- [x] Abrir la app en navegador y comprobar que no hay errores de consola.
- [x] Verificar resumen inicial 10 nombres / 4 por hoja / 3 páginas.
- [x] Verificar vista previa y miniaturas.
- [x] Probar arrastre real del nombre en el editor.
- [x] Probar restablecimiento de estilo/posición.
- [x] Probar cambio a horizontal y líneas de corte.
- [x] Exportar PDF desde el navegador y validar páginas/tamaño/texto con pdfjs.
- [x] Probar carga de archivo inválido y conservación de la imagen anterior.

## Fase 8 · Migración a Google Fonts

- [x] Sustituir DejaVu por las 16 familias del encargo y descargar sus TTF.
- [x] Definir catálogo, archivos, cortes reales y fallback de estilos.
- [x] Selector visual con cada familia en su tipografía, teclado y typeahead.
- [x] Deshabilitar negrita/cursiva sin corte real y limpiar el estilo al cambiar.
- [x] Añadir el `<link>` de Google Fonts a `index.html` y conservar la copia local.
- [x] Regenerar el PDF de ejemplo y verificar la incrustación de las 16 familias.
- [x] Documentar licencias, limitaciones y script de descarga.

## Fase 9 · Rediseño: capas de texto/imagen y navegación por iconos (completada; pendiente revisión manual)

Objetivo: que un usuario nuevo entienda la app en segundos (barra de iconos y panel
contextual) y poder añadir varios textos estáticos e imágenes decorativas que se
heredan en todas las tarjetas. El nombre por tarjeta sigue siendo el único texto
variable.

Reglas de coordinación: cada tarea declara sus archivos propietarios; nunca dos
tareas tocan el mismo archivo a la vez; tras cada tarea se ejecuta `npm test` y
queda verde antes de pasar a la siguiente. No se hace `git push github` (despliegue)
hasta que el usuario revise.

### T9.1 · Modelo de dominio (capas) — HECHA

- [x] `src/domain/types.ts`: `TextLayer` e `ImageLayer` (con `rotationDeg`);
      `extraTexts`/`extraImages` en `AppConfig`; `cardBackground` imagen/color.
- [x] `src/domain/defaults.ts`: `createDefaultLayers()`; por defecto sin capas extra.
- [x] `src/domain/persistence.ts`: saneado y migración campo a campo.
- [x] `src/domain/document.ts`: capas en el modelo preparado y validaciones.
- [x] Pruebas de dominio: herencia, migración y saneado (`tests/layers.test.ts`).
- [x] `npm test` verde.

### T9.2 · Render de capas (vista previa SVG + PDF) — HECHA

- [x] Vista previa SVG con textos e imágenes en cada tarjeta y fondo por color.
- [x] `src/pdf/createPdf.ts`: textos extra como contornos de su TTF; cada imagen
      incrustada una vez; fondo por color; rotación de imagen alrededor del centro.
- [x] Pruebas PDF: capas en posición, fondo por color y rotación de imagen.
- [x] `npm test` verde.

### T9.3 · Editor de capas (UI) — HECHA

- [x] Edición sobre la tarjeta modelo con inspector contextual y clic fuera.
- [x] Paso "Fondo": imagen o color sólido (hex + swatches).
- [x] Opciones de texto: familia, tamaño, color, negrita/cursiva, rotación, X/Y y
      contenido editable.
- [x] Opciones de imagen: sustituir archivo, tamaño, posición, rotación y quitar.
- [x] Lista de elementos: añadir texto, añadir imagen, seleccionar y quitar.
- [x] `CardEditor`: arrastre, teclado y clic fuera.
- [x] Pruebas UI: selección, alta/baja, estilos, arrastre, persistencia.
- [x] `npm test` verde.

### T9.4 · Navegación por iconos y propiedades del elemento — HECHA

- [x] Barra superior de iconos: Fondo, Tamaño y hoja, Elementos, Nombres y
      Revisar, sin textos visibles y con tooltip/aria-label.
- [x] La tarjeta modelo es lo primero y tiene su propia barra con dos iconos para
      añadir texto o imagen.
- [x] Al seleccionar un elemento aparece a su izquierda una barra vertical de
      iconos con las propiedades de ese elemento; cada icono abre un popup
      flotante con ese único control, que se puede cerrar.
- [x] Hueco fijo reservado para la barra: la tarjeta no cambia de tamaño ni se
      desplaza al seleccionar.
- [x] La lista de elementos solo se abre desde su icono del header y se cierra al
      elegir uno, manteniendo la selección; seleccionar en la tarjeta no la abre.
- [x] La lista de nombres es global y vive en su propio icono del header.
- [x] La transparencia se ajusta con una barra deslizante, no con un campo.
- [x] Lo avanzado (márgenes, huecos, cortes) en el desplegable "Avanzado".
- [x] Pruebas UI actualizadas a la nueva estructura.
- [x] `npm test` verde (131 pruebas).

### T9.5 · Integración, documentación y revisión — HECHA (revisión manual pendiente)

- [x] Suite completa verde (131 pruebas) y `npm run build` limpio.
- [x] `README.md`, `SPEC.md`, `DECISIONS.md` y `TASKS.md` actualizados.
- [ ] Revisión manual con el usuario (sin desplegar hasta su aprobación).

### T9.6 · Manipulación directa en la tarjeta modelo — HECHA

- [x] Tiradores de tamaño en las cuatro esquinas del elemento seleccionado.
- [x] Tirador circular de rotación sobre el elemento seleccionado.
- [x] Texto y nombre: las esquinas escalan el tamaño de fuente; el círculo rota
      alrededor de la línea base.
- [x] Imagen: las esquinas escalan ancho/alto conservando la proporción; el círculo
      rota alrededor del centro, igual en vista previa y PDF.
- [x] Volteo horizontal y vertical de imágenes (`flipX`/`flipY`), con botones en el
      inspector y rotación continua sin el límite de ±180°.
- [x] Pruebas UI de redimensionado y rotación de texto e imagen; pruebas PDF de
      rotación y de volteo H/V de imagen.
- [x] `npm test` verde.

### T9.7 · Recorte por desbordamiento y transparencia — HECHA

- [x] Las imágenes pueden salir de la tarjeta: `clampImageLayer` permite
      coordenadas negativas y solo exige 3 mm visibles sobre la tarjeta.
- [x] Las imágenes se pueden ampliar por encima del tamaño de la tarjeta (hasta
      1000 mm); el desbordamiento se recorta al exportar.
- [x] El lienzo del editor mide exactamente la tarjeta: sin margen, fondo, borde,
      sombra ni radio. El arrastre fuera sigue funcionando por captura de puntero y
      los tiradores exteriores se ven con `overflow: visible`.
- [x] La vista previa y el PDF recortan el desbordamiento al borde de la tarjeta.
- [x] `opacity` (0–1) en nombre, capas de texto y capas de imagen, con control de
      transparencia en porcentaje en el inspector.
- [x] Saneado y validación de `opacity`; migración de configuraciones antiguas a 1.
- [x] Pruebas PDF de recorte y de opacidad; pruebas UI de arrastre fuera de la
      tarjeta y de transparencia.
- [x] `npm test` verde.

### T9.8 · Visibilidad, orden, Times New Roman y centrado — HECHA

- [x] **Mostrar nombre** y **Mostrar Inicial de nombre** conservan propiedades,
  capa y orden al ocultar y volver a mostrar; quitar la inicial sí la elimina.
- [x] Orden de apilado configurable para todos los elementos, aplicado en lista,
  editor, vista previa y PDF.
- [x] Times New Roman con cortes reales regular, negrita, cursiva y negrita cursiva.
- [x] Botones de centrado horizontal y vertical para nombre, inicial, texto e
  imagen, con flags persistentes por eje (`centerX`/`centerY`), estado visual
  activo y geometría basada en la caja de tinta real del glifo/texto con rotación.
- [x] El centrado se recalcula al cambiar tarjeta, tamaño, fuente, texto o rotación
  y se desactiva solo el eje movido manualmente (arrastre, teclado o X/Y).
- [x] Marco de selección de la inicial ajustado a la caja real de la letra.
- [x] Pruebas de regresión de centrado con iniciales distintas, flags, coherencia
  editor/vista previa/PDF y desactivación al mover.
- [x] `npx tsc --noEmit`, `npm test` (176 pruebas) y `npm run build` en verde.

## Trabajo futuro (fuera de alcance)

- [ ] Otros tamaños de papel (Carta, Legal, A5).
- [ ] Sangrado/bleed y marcas de registro.
- [ ] Importación/exportación de configuración JSON.
- [ ] Reducir el tamaño del bundle mediante carga diferida de pdf-lib.
