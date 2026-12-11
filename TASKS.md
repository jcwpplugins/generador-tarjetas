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

## Trabajo futuro (fuera de alcance)

- [ ] Persistencia local de proyectos.
- [ ] Otros tamaños de papel (Carta, Legal, A5).
- [ ] Múltiples campos de texto o texto multilínea.
- [ ] Sangrado/bleed y marcas de registro.
- [ ] Importación/exportación de configuración JSON.
- [ ] Reducir el tamaño del bundle mediante carga diferida de pdf-lib.
