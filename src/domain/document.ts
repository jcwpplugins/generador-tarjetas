import { computeLayout } from './layout';
import { firstLetter, parseNames } from './names';
import type {
  AppConfig,
  DocumentSummary,
  FontMetrics,
  LayerPositionMm,
  PreparedDocument,
  ResolvedCard,
  ValidationIssue,
} from './types';
import { FONT_FAMILIES, pageInfo } from './types';
import {
  fontKey,
  resolveImageLayerPosition,
  resolveTextLayerPosition,
} from './layers';
import { resolveText, isHexColor } from './typography';

export interface PrepareOptions {
  metrics?: FontMetrics | null;
  /** Metrics of the extra text/initial layer font variants, keyed by fontKey. */
  layerMetrics?: Record<string, FontMetrics> | null;
}

const VALID_FAMILIES = new Set<string>(FONT_FAMILIES);
const VALID_H = new Set(['left', 'center', 'right']);
const VALID_V = new Set(['top', 'middle', 'bottom']);

function issue(
  issues: ValidationIssue[],
  severity: ValidationIssue['severity'],
  code: string,
  field: string,
  message: string,
): void {
  issues.push({ severity, code, field, message });
}

export function prepareDocument(
  config: AppConfig,
  options: PrepareOptions = {},
): PreparedDocument {
  const metrics = options.metrics ?? null;
  const parsed = parseNames(config.namesText);
  const names = parsed.names;
  const layout = computeLayout({
    card: config.card,
    print: config.print,
    nameCount: names.length,
  });
  const issues: ValidationIssue[] = [];

  // Card background -----------------------------------------------------
  const background = config.cardBackground;
  const backgroundKind =
    background !== null && (background.kind === 'image' || background.kind === 'color')
      ? background.kind
      : null;
  if (backgroundKind === null) {
    issue(
      issues,
      'error',
      'card-background-invalid',
      'cardBackground',
      'El fondo de la tarjeta debe ser una imagen o un color sólido.',
    );
  } else if (backgroundKind === 'color' && !isHexColor(background.colorHex)) {
    issue(
      issues,
      'error',
      'card-background-invalid',
      'cardBackground.colorHex',
      'El color de fondo no es un valor hexadecimal válido.',
    );
  } else if (
    !Number.isFinite(background.imageOpacity) ||
    background.imageOpacity < 0 ||
    background.imageOpacity > 1
  ) {
    issue(
      issues,
      'error',
      'card-background-invalid',
      'cardBackground.imageOpacity',
      'La transparencia de la imagen de fondo debe estar entre 0 % y 100 %.',
    );
  }

  // Image (only required while the background mode is 'image') --------------
  if (backgroundKind !== 'color') {
    if (!config.image) {
      issue(
        issues,
        'error',
        'image-missing',
        'image',
        'Selecciona una imagen de fondo PNG o JPG antes de exportar el PDF.',
      );
    } else if (
      !config.image.dataUrl.startsWith('data:image/') ||
      config.image.widthPx <= 0 ||
      config.image.heightPx <= 0
    ) {
      issue(
        issues,
        'error',
        'image-invalid',
        'image',
        'La imagen seleccionada no es válida. Vuelve a cargar un archivo PNG o JPG.',
      );
    }
  }

  // Names ---------------------------------------------------------------
  if (names.length === 0) {
    issue(
      issues,
      'error',
      'names-empty',
      'namesText',
      'Añade al menos un nombre, uno por línea, para generar las tarjetas.',
    );
  }

  const duplicates = new Set<string>();
  const seen = new Set<string>();
  for (const name of names) {
    if (seen.has(name)) duplicates.add(name);
    seen.add(name);
  }
  if (duplicates.size > 0) {
    issue(
      issues,
      'info',
      'names-duplicates',
      'namesText',
      `La lista contiene ${duplicates.size} nombre(s) repetido(s); se generará una tarjeta por cada aparición.`,
    );
  }

  // Card and print ------------------------------------------------------
  if (
    !Number.isFinite(config.card.widthMm) ||
    !Number.isFinite(config.card.heightMm) ||
    config.card.widthMm <= 0 ||
    config.card.heightMm <= 0
  ) {
    issue(
      issues,
      'error',
      'card-size-invalid',
      'card',
      'El ancho y el alto de la tarjeta deben ser números positivos.',
    );
  }
  if (!Number.isFinite(config.print.marginMm) || config.print.marginMm < 0) {
    issue(
      issues,
      'error',
      'margin-invalid',
      'print.marginMm',
      'El margen debe ser un número mayor o igual que cero.',
    );
  }
  if (!Number.isFinite(config.print.gapXMm) || config.print.gapXMm < 0) {
    issue(
      issues,
      'error',
      'gapx-invalid',
      'print.gapXMm',
      'La separación horizontal debe ser un número mayor o igual que cero.',
    );
  }
  if (!Number.isFinite(config.print.gapYMm) || config.print.gapYMm < 0) {
    issue(
      issues,
      'error',
      'gapy-invalid',
      'print.gapYMm',
      'La separación vertical debe ser un número mayor o igual que cero.',
    );
  }
  if (config.print.paper !== 'A4' || !pageInfo(config.print.orientation)) {
    issue(
      issues,
      'error',
      'paper-invalid',
      'print.paper',
      'El formato de papel o la orientación no son válidos.',
    );
  }

  // Template ------------------------------------------------------------
  const template = config.template;
  if (!VALID_FAMILIES.has(template.family)) {
    issue(
      issues,
      'error',
      'font-invalid',
      'template.family',
      'La familia tipográfica seleccionada no es válida.',
    );
  }
  if (!isHexColor(template.color)) {
    issue(
      issues,
      'error',
      'color-invalid',
      'template.color',
      'El color del texto no es un valor hexadecimal válido.',
    );
  }
  if (
    !Number.isFinite(template.fontSizePt) ||
    template.fontSizePt <= 0 ||
    template.fontSizePt > 500
  ) {
    issue(
      issues,
      'error',
      'fontsize-invalid',
      'template.fontSizePt',
      'El tamaño de fuente debe estar entre 1 y 500 puntos.',
    );
  }
  if (
    !Number.isFinite(template.minFontSizePt) ||
    template.minFontSizePt <= 0
  ) {
    issue(
      issues,
      'error',
      'minsize-invalid',
      'template.minFontSizePt',
      'El tamaño mínimo de fuente debe ser mayor que cero.',
    );
  } else if (template.minFontSizePt > template.fontSizePt) {
    issue(
      issues,
      'warning',
      'minsize-greater',
      'template.minFontSizePt',
      'El tamaño mínimo es mayor que el tamaño base; se usará el tamaño base como mínimo.',
    );
  }
  if (!VALID_H.has(template.hAlign) || !VALID_V.has(template.vAlign)) {
    issue(
      issues,
      'error',
      'align-invalid',
      'template.align',
      'La alineación del texto no es válida.',
    );
  }
  if (!Number.isFinite(template.rotationDeg)) {
    issue(
      issues,
      'error',
      'rotation-invalid',
      'template.rotationDeg',
      'La rotación debe ser un número.',
    );
  } else if (Math.abs(template.rotationDeg) > 360) {
    issue(
      issues,
      'warning',
      'rotation-range',
      'template.rotationDeg',
      'La rotación se normalizará al rango de 0 a 360 grados.',
    );
  }
  if (!Number.isFinite(template.xMm) || !Number.isFinite(template.yMm)) {
    issue(
      issues,
      'error',
      'position-invalid',
      'template.position',
      'Las coordenadas X e Y deben ser números.',
    );
  }
  if (
    template.maxWidthMm !== null &&
    (!Number.isFinite(template.maxWidthMm) || template.maxWidthMm <= 0)
  ) {
    issue(
      issues,
      'error',
      'maxwidth-invalid',
      'template.maxWidthMm',
      'El ancho máximo de texto debe ser mayor que cero o quedar vacío.',
    );
  }
  if (
    template.maxWidthMm !== null &&
    Number.isFinite(template.maxWidthMm) &&
    template.maxWidthMm > config.card.widthMm + 1e-6
  ) {
    issue(
      issues,
      'warning',
      'maxwidth-too-large',
      'template.maxWidthMm',
      'El ancho máximo supera el ancho de la tarjeta; se usará el ancho de la tarjeta.',
    );
  }

  // Extra layers ---------------------------------------------------------
  // Layers are inherited by every card, so a problem in one of them affects
  // the whole document. Empty texts are a non-blocking warning; structurally
  // broken layers are reported as errors, like the template checks above.
  for (let i = 0; i < config.extraTexts.length; i += 1) {
    const layer = config.extraTexts[i];
    const field = `extraTexts[${i}]`;
    if (typeof layer.text !== 'string' || layer.text.trim().length === 0) {
      issue(
        issues,
        'warning',
        'layers-empty',
        `${field}.text`,
        'Hay una capa de texto vacía; no se dibujará en las tarjetas.',
      );
    }
    if (!VALID_FAMILIES.has(layer.fontFamily)) {
      issue(
        issues,
        'error',
        'font-invalid',
        `${field}.fontFamily`,
        'La familia tipográfica de una capa de texto no es válida.',
      );
    }
    if (!isHexColor(layer.color)) {
      issue(
        issues,
        'error',
        'color-invalid',
        `${field}.color`,
        'El color de una capa de texto no es un valor hexadecimal válido.',
      );
    }
    if (
      !Number.isFinite(layer.fontSizePt) ||
      layer.fontSizePt <= 0 ||
      layer.fontSizePt > 500
    ) {
      issue(
        issues,
        'error',
        'fontsize-invalid',
        `${field}.fontSizePt`,
        'El tamaño de fuente de una capa de texto debe estar entre 1 y 500 puntos.',
      );
    }
    if (!Number.isFinite(layer.rotationDeg)) {
      issue(
        issues,
        'error',
        'rotation-invalid',
        `${field}.rotationDeg`,
        'La rotación de una capa de texto debe ser un número.',
      );
    }
    if (
      !Number.isFinite(layer.opacity) ||
      layer.opacity < 0 ||
      layer.opacity > 1
    ) {
      issue(
        issues,
        'error',
        'opacity-invalid',
        `${field}.opacity`,
        'La transparencia de una capa de texto debe estar entre 0 y 1.',
      );
    }
    if (!Number.isFinite(layer.xMm) || !Number.isFinite(layer.yMm)) {
      issue(
        issues,
        'error',
        'position-invalid',
        field,
        'Las coordenadas de una capa de texto deben ser números.',
      );
    } else if (
      layer.xMm < -1e-6 ||
      layer.yMm < -1e-6 ||
      layer.xMm > config.card.widthMm + 1e-6 ||
      layer.yMm > config.card.heightMm + 1e-6
    ) {
      issue(
        issues,
        'warning',
        'layers-out-of-card',
        field,
        'Una capa de texto queda fuera de los límites de la tarjeta.',
      );
    }
  }
  const initialLayer = config.showInitial ? config.initialLayer : null;
  if (initialLayer !== null) {
    const field = 'initialLayer';
    if (!VALID_FAMILIES.has(initialLayer.fontFamily)) {
      issue(
        issues,
        'error',
        'font-invalid',
        `${field}.fontFamily`,
        'La familia tipográfica de la capa de inicial no es válida.',
      );
    }
    if (!isHexColor(initialLayer.color)) {
      issue(
        issues,
        'error',
        'color-invalid',
        `${field}.color`,
        'El color de la capa de inicial no es un valor hexadecimal válido.',
      );
    }
    if (
      !Number.isFinite(initialLayer.fontSizePt) ||
      initialLayer.fontSizePt <= 0 ||
      initialLayer.fontSizePt > 500
    ) {
      issue(
        issues,
        'error',
        'fontsize-invalid',
        `${field}.fontSizePt`,
        'El tamaño de fuente de la capa de inicial debe estar entre 1 y 500 puntos.',
      );
    }
    if (!Number.isFinite(initialLayer.rotationDeg)) {
      issue(
        issues,
        'error',
        'rotation-invalid',
        `${field}.rotationDeg`,
        'La rotación de la capa de inicial debe ser un número.',
      );
    }
    if (
      !Number.isFinite(initialLayer.opacity) ||
      initialLayer.opacity < 0 ||
      initialLayer.opacity > 1
    ) {
      issue(
        issues,
        'error',
        'opacity-invalid',
        `${field}.opacity`,
        'La transparencia de la capa de inicial debe estar entre 0 y 1.',
      );
    }
    if (!Number.isFinite(initialLayer.xMm) || !Number.isFinite(initialLayer.yMm)) {
      issue(
        issues,
        'error',
        'position-invalid',
        field,
        'Las coordenadas de la capa de inicial deben ser números.',
      );
    } else if (
      initialLayer.xMm < -1e-6 ||
      initialLayer.yMm < -1e-6 ||
      initialLayer.xMm > config.card.widthMm + 1e-6 ||
      initialLayer.yMm > config.card.heightMm + 1e-6
    ) {
      issue(
        issues,
        'warning',
        'layers-out-of-card',
        field,
        'La capa de inicial queda fuera de los límites de la tarjeta.',
      );
    }
  }
  for (let i = 0; i < config.extraImages.length; i += 1) {
    const layer = config.extraImages[i];
    const field = `extraImages[${i}]`;
    if (
      !Number.isFinite(layer.widthMm) ||
      !Number.isFinite(layer.heightMm) ||
      layer.widthMm <= 0 ||
      layer.heightMm <= 0
    ) {
      issue(
        issues,
        'error',
        'image-layer-invalid',
        field,
        'Una capa de imagen tiene dimensiones no positivas; ajústalas o quítala.',
      );
    }
    if (!Number.isFinite(layer.xMm) || !Number.isFinite(layer.yMm)) {
      issue(
        issues,
        'error',
        'position-invalid',
        field,
        'Las coordenadas de una capa de imagen deben ser números.',
      );
    }
    if (!Number.isFinite(layer.rotationDeg)) {
      issue(
        issues,
        'error',
        'rotation-invalid',
        `${field}.rotationDeg`,
        'La rotación de una capa de imagen debe ser un número.',
      );
    }
    if (
      !Number.isFinite(layer.opacity) ||
      layer.opacity < 0 ||
      layer.opacity > 1
    ) {
      issue(
        issues,
        'error',
        'opacity-invalid',
        `${field}.opacity`,
        'La transparencia de una capa de imagen debe estar entre 0 y 1.',
      );
    }
  }

  if (layout.error) {
    issue(issues, 'error', 'layout-error', 'layout', layout.error);
  }
  issues.push(...layout.issues);

  // Per-name text checks ------------------------------------------------
  const maxWidthMm =
    template.maxWidthMm !== null && template.maxWidthMm > 0
      ? Math.min(template.maxWidthMm, config.card.widthMm)
      : config.card.widthMm;
  let tooWideNames = 0;
  let firstWideName = '';
  if (config.showName) {
    for (const name of names) {
      const resolved = resolveText(name, template, config.card, { metrics });
      if (resolved.widthMm > maxWidthMm + 0.01) {
        tooWideNames += 1;
        if (!firstWideName) firstWideName = name;
      }
    }
  }
  if (tooWideNames > 0) {
    if (template.autoFit) {
      issue(
        issues,
        'warning',
        'names-overflow-minsize',
        'template.autoFit',
        `${tooWideNames} nombre(s), por ejemplo «${firstWideName}», siguen superando el ancho máximo incluso con el tamaño mínimo (${template.minFontSizePt} pt). Reduce el tamaño mínimo o amplía el ancho máximo.`,
      );
    } else {
      issue(
        issues,
        'warning',
        'names-overflow',
        'template.autoFit',
        `${tooWideNames} nombre(s), por ejemplo «${firstWideName}», superan el ancho disponible. Activa el ajuste automático o reduce el tamaño de fuente.`,
      );
    }
  }
  // Safety net: verify every card is inside its sheet.
  for (const page of layout.pages) {
    for (const card of page.cards) {
      if (
        card.rect.x < -1e-6 ||
        card.rect.y < -1e-6 ||
        card.rect.x + card.rect.width > page.widthMm + 1e-6 ||
        card.rect.y + card.rect.height > page.heightMm + 1e-6
      ) {
        issue(
          issues,
          'error',
          'card-out-of-page',
          'layout',
          'La distribución ha producido una tarjeta fuera de la hoja. Revisa los márgenes y las dimensiones.',
        );
        break;
      }
    }
  }

  const layerMetrics = options.layerMetrics ?? {};
  const textMetricsFor = (layer: {
    fontFamily: AppConfig['template']['family'];
    bold: boolean;
    italic: boolean;
  }): FontMetrics | null =>
    layerMetrics[fontKey(layer.fontFamily, layer.bold, layer.italic)] ?? null;

  // Inherited layers are resolved once because they are identical on every
  // card; the initial depends on each card's letter and is resolved below.
  const layerPositions: Record<string, LayerPositionMm> = {};
  for (const layer of config.extraTexts) {
    layerPositions[layer.id] = resolveTextLayerPosition(
      layer,
      layer.text,
      config.card,
      textMetricsFor(layer),
    );
  }
  for (const layer of config.extraImages) {
    layerPositions[layer.id] = resolveImageLayerPosition(layer, config.card);
  }

  const pages: ResolvedCard[][] = [];
  if (!layout.error) {
    for (const page of layout.pages) {
      const resolvedPage = page.cards.map<ResolvedCard>((card) => {
        const name = names[card.index] ?? '';
        const initial =
          config.showInitial && config.initialLayer ? firstLetter(name) : null;
        const initialPosition =
          initial !== null && config.initialLayer
            ? resolveTextLayerPosition(
                config.initialLayer,
                initial,
                config.card,
                textMetricsFor(config.initialLayer),
              )
            : null;
        return {
          ...card,
          name,
          text: resolveText(name, template, config.card, { metrics }),
          initial,
          initialPosition,
          // Layers and background are inherited: every card shares the very
          // same design, only the name changes.
          extraTexts: config.extraTexts,
          extraImages: config.extraImages,
          background: config.cardBackground,
        };
      });
      pages.push(resolvedPage);
    }
  }

  const summary: DocumentSummary = {
    nameCount: names.length,
    capacity: layout.error ? 0 : layout.capacity,
    pageCount: pages.length,
    columns: layout.error ? 0 : layout.columns.count,
    rows: layout.error ? 0 : layout.rows.count,
  };

  const hasErrors = issues.some((entry) => entry.severity === 'error');
  // In 'color' background mode the card background does not depend on an
  // image, so the export is not blocked by a missing one.
  const backgroundReady =
    backgroundKind === 'color' || config.image !== null;
  const canExport = !hasErrors && !layout.error && backgroundReady && names.length > 0;

  return {
    config,
    names,
    layout,
    pages,
    layerPositions,
    issues,
    summary,
    canExport,
  };
}

export function sampleName(names: string[]): string {
  return names[0] ?? 'María';
}

export function issueMessages(document: PreparedDocument): string[] {
  return document.issues
    .filter((entry) => entry.severity === 'error')
    .map((entry) => entry.message);
}
