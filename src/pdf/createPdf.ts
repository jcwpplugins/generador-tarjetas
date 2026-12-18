import * as fontkitModule from '@pdf-lib/fontkit';
import {
  PDFDocument,
  type PDFImage,
  clip,
  closePath,
  degrees,
  endPath,
  lineTo,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  rgb,
} from 'pdf-lib';
import type {
  PreparedDocument,
  ResolvedCard,
  ImageMime,
  TextLayer,
} from '../domain/types';
import { MM_TO_PT } from '../domain/types';
import { imageFitRect, imageTransformAnchor } from '../domain/geometry';
import { parseHexColor } from '../domain/typography';
import { issueMessages } from '../domain/document';
import {
  INITIAL_LAYER_ID,
  NAME_ELEMENT_ID,
  fontKey,
  resolveElementOrder,
} from '../domain/layers';

interface GlyphPathCommand {
  command: string;
  args: number[];
}

interface FontkitGlyph {
  id: number;
  advanceWidth: number;
  path: { commands: GlyphPathCommand[] };
}

interface FontkitPosition {
  xAdvance: number;
  xOffset: number;
  yOffset: number;
}

interface FontkitRun {
  glyphs: FontkitGlyph[];
  positions: FontkitPosition[];
}

type FontkitFont = {
  unitsPerEm: number;
  layout: (text: string) => FontkitRun;
};

type FontkitApi = {
  create: (bytes: Uint8Array) => FontkitFont;
};

const fontkit = (
  (fontkitModule as unknown as { default?: FontkitApi }).default ?? fontkitModule
) as unknown as FontkitApi;

function mm(value: number): number {
  return value * MM_TO_PT;
}

function pagePoint(pageHeightMm: number, cardTopMm: number, offsetMm: number): number {
  return mm(pageHeightMm - (cardTopMm + offsetMm));
}

function pushCardClip(
  page: ReturnType<PDFDocument['addPage']>,
  card: ResolvedCard,
  pageHeightMm: number,
): void {
  const x = mm(card.rect.x);
  const y = pagePoint(pageHeightMm, card.rect.y, card.rect.height);
  const width = mm(card.rect.width);
  const height = mm(card.rect.height);
  page.pushOperators(
    pushGraphicsState(),
    moveTo(x, y),
    lineTo(x + width, y),
    lineTo(x + width, y + height),
    lineTo(x, y + height),
    closePath(),
    clip(),
    endPath(),
  );
}

function popCardClip(page: ReturnType<PDFDocument['addPage']>): void {
  page.pushOperators(popGraphicsState());
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/**
 * Converts one glyph outline into SVG path data placed at the pen position.
 * Font units are Y-up, so the vertical axis is flipped for `drawSvgPath`,
 * which expects SVG's Y-down space.
 */
function glyphToSvgPath(
  commands: GlyphPathCommand[],
  penX: number,
  penY: number,
): string {
  const parts: string[] = [];
  for (const { command, args } of commands) {
    switch (command) {
      case 'moveTo':
        parts.push(`M ${round(args[0] + penX)} ${round(-(args[1] + penY))}`);
        break;
      case 'lineTo':
        parts.push(`L ${round(args[0] + penX)} ${round(-(args[1] + penY))}`);
        break;
      case 'quadraticCurveTo':
        parts.push(
          `Q ${round(args[0] + penX)} ${round(-(args[1] + penY))} ${round(args[2] + penX)} ${round(-(args[3] + penY))}`,
        );
        break;
      case 'bezierCurveTo':
        parts.push(
          `C ${round(args[0] + penX)} ${round(-(args[1] + penY))} ${round(args[2] + penX)} ${round(-(args[3] + penY))} ${round(args[4] + penX)} ${round(-(args[5] + penY))}`,
        );
        break;
      case 'closePath':
        parts.push('Z');
        break;
      default:
        break;
    }
  }
  return parts.join(' ');
}

/**
 * Builds a single SVG path with every glyph of the name, using the same
 * shaping (kerning, offsets and substitutions) that the preview applies.
 */
function textOutlinePath(font: FontkitFont, text: string): string {
  const run = font.layout(text);
  const parts: string[] = [];
  let penX = 0;
  for (let index = 0; index < run.glyphs.length; index += 1) {
    const glyph = run.glyphs[index];
    const position = run.positions[index];
    const offsetX = penX + (position?.xOffset ?? 0);
    const offsetY = position?.yOffset ?? 0;
    const svg = glyphToSvgPath(glyph.path.commands, offsetX, offsetY);
    if (svg) parts.push(svg);
    penX += position?.xAdvance ?? glyph.advanceWidth ?? 0;
  }
  return parts.join(' ');
}

export interface PdfImageInput {
  bytes: Uint8Array;
  mimeType: ImageMime;
}

export interface CreatePdfInput {
  document: PreparedDocument;
  /** Background image bytes; `null` when the card background is a solid colour. */
  image: PdfImageInput | null;
  /** Bytes of the TTF variant selected in the template. */
  fontBytes: Uint8Array;
  /**
   * Font bytes for the extra text layers, keyed by `fontKey(family, bold,
   * italic)`. A missing entry falls back to the template font.
   */
  layerFonts?: Record<string, Uint8Array>;
  /** Image bytes for the extra image layers, in `extraImages` order. */
  layerImages?: PdfImageInput[];
}

/**
 * Builds the final document with the same geometry used by the preview.
 * Página, tarjetas y texto se emiten en milímetros convertidos a puntos PDF.
 *
 * El nombre y las capas de texto se dibujan como contornos vectoriales del
 * mismo TTF que usa la vista previa, en lugar de incrustar la fuente: pdf-lib
 * corrompe el PDF con varias familias (Anton SC, Pacifico, Inter) tanto al
 * incrustar la fuente completa como al generar un subconjunto, y el resultado
 * dejaba de coincidir con la vista previa. Con contornos el resultado es
 * idéntico para las 22 familias y sigue siendo vectorial.
 */
export async function createCardPdf({
  document: prepared,
  image,
  fontBytes,
  layerFonts = {},
  layerImages = [],
}: CreatePdfInput): Promise<Uint8Array> {
  if (!prepared.canExport) {
    throw new Error(
      issueMessages(prepared)[0] ??
        'La configuración no es válida para exportar el PDF.',
    );
  }
  if (prepared.pages.length === 0) {
    throw new Error('No hay tarjetas para exportar.');
  }

  const pdf = await PDFDocument.create();
  pdf.setTitle('Tarjetas personalizadas');
  pdf.setSubject('Tarjetas generadas con Studioline');
  pdf.setCreator('Studioline · Generador de tarjetas');
  pdf.setProducer('Studioline · pdf-lib');

  let font: FontkitFont;
  try {
    font = fontkit.create(fontBytes);
  } catch {
    throw new Error(
      'No se pudo leer la fuente tipográfica seleccionada. Prueba con otra familia.',
    );
  }

  const layerFontCache = new Map<string, FontkitFont>();
  function layerFont(layer: TextLayer): FontkitFont {
    const key = fontKey(layer.fontFamily, layer.bold, layer.italic);
    const cached = layerFontCache.get(key);
    if (cached) return cached;
    const bytes = layerFonts[key];
    if (!bytes) return font;
    try {
      const created = fontkit.create(bytes);
      layerFontCache.set(key, created);
      return created;
    } catch {
      return font;
    }
  }

  let embeddedImage: PDFImage | null = null;
  if (image) {
    try {
      embeddedImage =
        image.mimeType === 'image/png'
          ? await pdf.embedPng(image.bytes)
          : await pdf.embedJpg(image.bytes);
    } catch {
      throw new Error(
        'No se pudo incrustar la imagen de fondo. Comprueba que el archivo PNG o JPG no esté dañado.',
      );
    }
  }

  // Each decorative image is embedded once and reused by every card.
  const embeddedLayers: (PDFImage | null)[] = [];
  for (let index = 0; index < prepared.config.extraImages.length; index += 1) {
    const input = layerImages[index];
    if (!input) {
      embeddedLayers.push(null);
      continue;
    }
    try {
      embeddedLayers.push(
        input.mimeType === 'image/png'
          ? await pdf.embedPng(input.bytes)
          : await pdf.embedJpg(input.bytes),
      );
    } catch {
      throw new Error(
        'No se pudo incrustar una imagen decorativa. Comprueba que el archivo PNG o JPG no esté dañado.',
      );
    }
  }

  const template = prepared.config.template;
  const color = parseHexColor(template.color);
  const rotation = ((template.rotationDeg % 360) + 360) % 360;
  const pdfRotation = -rotation;
  const elementOrder = resolveElementOrder(prepared.config);
  const imageIndexById = new Map(
    prepared.config.extraImages.map((layer, index) => [layer.id, index]),
  );

  for (const pageLayout of prepared.layout.pages) {
    const page = pdf.addPage([mm(pageLayout.widthMm), mm(pageLayout.heightMm)]);
    const resolvedCards = prepared.pages[pageLayout.index] ?? [];

    for (const card of resolvedCards) {
      const baselineY = pagePoint(
        pageLayout.heightMm,
        card.rect.y,
        card.text.baselineYmm,
      );
      const textX = mm(card.rect.x + card.text.leftMm);
      const outline = prepared.config.showName
        ? textOutlinePath(font, card.name)
        : '';
      const textScale = card.text.fontSizePt / font.unitsPerEm;

      const drawName = () => {
        if (!outline) return;
        page.drawSvgPath(outline, {
          x: textX,
          y: baselineY,
          scale: textScale,
          color: rgb(color.r, color.g, color.b),
          opacity: template.opacity,
          rotate: degrees(pdfRotation),
        });
      };

      // The background always needs clipping; text is clipped only when the
      // template forbids overflowing the card.
      pushCardClip(page, card, pageLayout.heightMm);
      if (card.background.kind === 'color') {
        const fill = parseHexColor(card.background.colorHex);
        page.drawRectangle({
          x: mm(card.rect.x),
          y: pagePoint(pageLayout.heightMm, card.rect.y, card.rect.height),
          width: mm(card.rect.width),
          height: mm(card.rect.height),
          color: rgb(fill.r, fill.g, fill.b),
        });
      } else if (embeddedImage) {
        const fit = imageFitRect(
          card.rect.width,
          card.rect.height,
          prepared.config.image?.widthPx ?? 1,
          prepared.config.image?.heightPx ?? 1,
          prepared.config.fitMode,
        );
        page.drawImage(embeddedImage, {
          x: mm(card.rect.x + fit.x),
          y: pagePoint(pageLayout.heightMm, card.rect.y + fit.y, fit.height),
          width: mm(fit.width),
          height: mm(fit.height),
          opacity: card.background.imageOpacity,
        });
      }
      popCardClip(page);

      // Every element is painted in the same order shown by the element list,
      // which is also the order used by the card editor and the SVG preview.
      for (const id of elementOrder) {
        if (id === NAME_ELEMENT_ID) {
          if (!prepared.config.showName) continue;
          if (!template.allowOverflow) {
            pushCardClip(page, card, pageLayout.heightMm);
          }
          drawName();
          if (!template.allowOverflow) popCardClip(page);
          continue;
        }
        if (id === INITIAL_LAYER_ID) {
          const initialLayer = prepared.config.initialLayer;
          if (!prepared.config.showInitial || !initialLayer || !card.initial) {
            continue;
          }
          const initialFont = layerFont(initialLayer);
          const initialOutline = textOutlinePath(initialFont, card.initial);
          if (!initialOutline) continue;
          const initialColor = parseHexColor(initialLayer.color);
          const initialPosition = card.initialPosition ?? {
            xMm: initialLayer.xMm,
            yMm: initialLayer.yMm,
          };
          pushCardClip(page, card, pageLayout.heightMm);
          page.drawSvgPath(initialOutline, {
            x: mm(card.rect.x + initialPosition.xMm),
            y: pagePoint(pageLayout.heightMm, card.rect.y, initialPosition.yMm),
            scale: initialLayer.fontSizePt / initialFont.unitsPerEm,
            color: rgb(initialColor.r, initialColor.g, initialColor.b),
            opacity: initialLayer.opacity,
            rotate: degrees(
              -(((initialLayer.rotationDeg % 360) + 360) % 360),
            ),
          });
          popCardClip(page);
          continue;
        }
        const imageIndex = imageIndexById.get(id);
        if (imageIndex !== undefined) {
          const layer = card.extraImages.find((entry) => entry.id === id);
          const embedded = embeddedLayers[imageIndex];
          if (!layer || !embedded || layer.visible === false) continue;
          const imagePosition = prepared.layerPositions[layer.id] ?? {
            xMm: layer.xMm,
            yMm: layer.yMm,
          };
          const anchor = imageTransformAnchor(
            card.rect.x + imagePosition.xMm,
            card.rect.y + imagePosition.yMm,
            layer.widthMm,
            layer.heightMm,
            layer.rotationDeg,
            layer.flipX,
            layer.flipY,
            pageLayout.heightMm,
          );
          pushCardClip(page, card, pageLayout.heightMm);
          page.drawImage(embedded, {
            x: mm(anchor.x),
            y: mm(anchor.y),
            width: mm(layer.flipX ? -layer.widthMm : layer.widthMm),
            height: mm(layer.flipY ? -layer.heightMm : layer.heightMm),
            rotate: degrees(-(((layer.rotationDeg % 360) + 360) % 360)),
            opacity: layer.opacity,
          });
          popCardClip(page);
          continue;
        }
        const layer = card.extraTexts.find((entry) => entry.id === id);
        if (!layer || layer.visible === false) continue;
        if (layer.text.trim().length === 0) continue;
        const fontForLayer = layerFont(layer);
        const layerOutline = textOutlinePath(fontForLayer, layer.text);
        if (!layerOutline) continue;
        const layerColor = parseHexColor(layer.color);
        const textPosition = prepared.layerPositions[layer.id] ?? {
          xMm: layer.xMm,
          yMm: layer.yMm,
        };
        pushCardClip(page, card, pageLayout.heightMm);
        page.drawSvgPath(layerOutline, {
          x: mm(card.rect.x + textPosition.xMm),
          y: pagePoint(pageLayout.heightMm, card.rect.y, textPosition.yMm),
          scale: layer.fontSizePt / fontForLayer.unitsPerEm,
          color: rgb(layerColor.r, layerColor.g, layerColor.b),
          opacity: layer.opacity,
          rotate: degrees(-(((layer.rotationDeg % 360) + 360) % 360)),
        });
        popCardClip(page);
      }

      if (prepared.config.print.cutLines) {
        page.drawRectangle({
          x: mm(card.rect.x),
          y: pagePoint(pageLayout.heightMm, card.rect.y, card.rect.height),
          width: mm(card.rect.width),
          height: mm(card.rect.height),
          borderColor: rgb(0.392, 0.455, 0.545),
          borderWidth: mm(0.18),
          borderOpacity: 0.95,
          borderDashArray: [mm(1.1), mm(0.9)],
        });
      }
    }
  }

  return pdf.save();
}
