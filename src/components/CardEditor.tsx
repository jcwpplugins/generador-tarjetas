import { useId, useRef, useState } from 'react';
import { Image as ImageIcon, Move, Type } from 'lucide-react';
import { ElementProperties, NAME_ELEMENT_ID } from './ElementProperties';

export { NAME_ELEMENT_ID };
import type {
  AppConfig,
  FontMetrics,
  ImageLayer,
  ResolvedText,
  TextLayer,
  TextTemplate,
} from '../domain/types';
import { PT_TO_MM } from '../domain/types';
import { FONT_CSS_NAMES, resolveFontVariant, resolveText } from '../domain/typography';
import {
  INITIAL_LAYER_ID,
  clampImageLayer,
  clampTextLayer,
  fontKey,
  resolveElementOrder,
  resolveImageLayerPosition,
  resolveTextLayerPosition,
  textLayerBoxMm,
} from '../domain/layers';

/** Upper bound for an image layer, matching the persistence sanitiser. */
const MAX_IMAGE_MM = 1000;

type DragTarget =
  | { kind: 'name' }
  | { kind: 'initial' }
  | { kind: 'text'; id: string }
  | { kind: 'image'; id: string };

type DragMode = 'move' | 'resize' | 'rotate';

interface DragState {
  pointerId: number;
  mode: DragMode;
  target: DragTarget;
  startPointer: { x: number; y: number };
  start: { x: number; y: number };
  startSize: number;
  startAspect: number;
  startDistance: number;
  startAngle: number;
  lastAngle: number;
  accumulated: number;
  startRotation: number;
  center: { x: number; y: number };
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function layerTextStyle(layer: TextLayer): {
  fontWeight: number;
  fontStyle: 'italic' | 'normal';
} {
  const variant = resolveFontVariant(layer.fontFamily, layer.bold, layer.italic);
  return {
    fontWeight: variant === 'bold' || variant === 'bolditalic' ? 700 : 400,
    fontStyle:
      variant === 'italic' || variant === 'bolditalic' ? 'italic' : 'normal',
  };
}

function SelectionHandles({
  boxX,
  boxY,
  width,
  height,
  testId,
  onResize,
  onRotate,
}: {
  boxX: number;
  boxY: number;
  width: number;
  height: number;
  testId: string;
  onResize: (event: React.PointerEvent<SVGRectElement>) => void;
  onRotate: (event: React.PointerEvent<SVGCircleElement>) => void;
}) {
  const corners: [number, number][] = [
    [boxX, boxY],
    [boxX + width, boxY],
    [boxX, boxY + height],
    [boxX + width, boxY + height],
  ];
  return (
    <g>
      {corners.map(([cx, cy], index) => (
        <rect
          key={`${testId}-corner-${index}`}
          x={cx - 1.3}
          y={cy - 1.3}
          width={2.6}
          height={2.6}
          fill="#e0c270"
          stroke="#0f172a"
          strokeWidth={0.45}
          vectorEffect="non-scaling-stroke"
          style={{ cursor: 'nwse-resize' }}
          onPointerDown={onResize}
          data-testid={`${testId}-resize-${index}`}
        />
      ))}
      <line
        x1={boxX + width / 2}
        y1={boxY}
        x2={boxX + width / 2}
        y2={boxY - 4.5}
        stroke="#e0c270"
        strokeWidth={0.9}
        vectorEffect="non-scaling-stroke"
        pointerEvents="none"
      />
      <circle
        cx={boxX + width / 2}
        cy={boxY - 4.5}
        r={1.5}
        fill="#e0c270"
        stroke="#0f172a"
        strokeWidth={0.45}
        vectorEffect="non-scaling-stroke"
        style={{ cursor: 'grab' }}
        onPointerDown={onRotate}
        data-testid={`${testId}-rotate`}
      />
    </g>
  );
}

export function CardEditor({
  config,
  sampleText,
  sampleInitialText,
  resolved,
  metrics,
  layerMetrics,
  selectedId,
  onSelect,
  onTemplateChange,
  onTextLayerChange,
  onImageLayerChange,
  onAddText,
  onAddImage,
  onRemoveLayer,
  onToggleVisibility,
  onResetTemplate,
}: {
  config: AppConfig;
  sampleText: string;
  sampleInitialText: string;
  resolved: ResolvedText;
  metrics: FontMetrics | null;
  layerMetrics: Record<string, FontMetrics>;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onTemplateChange: (patch: Partial<TextTemplate>) => void;
  onTextLayerChange: (id: string, patch: Partial<TextLayer>) => void;
  onImageLayerChange: (id: string, patch: Partial<ImageLayer>) => void;
  onAddText: () => void;
  onAddImage: (file: File) => void;
  onRemoveLayer: (id: string) => void;
  onToggleVisibility: (id: string) => void;
  onResetTemplate: () => void;
}) {
  const rawId = useId();
  const scope = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const clipId = `${scope}-editor-clip`;
  const svgRef = useRef<SVGSVGElement>(null);
  const addImageRef = useRef<HTMLInputElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const [dragging, setDragging] = useState(false);
  const { card, template, image, fitMode } = config;
  /**
   * The canvas is exactly the card: no empty margin around it. Dragging still
   * works outside because the SVG captures the pointer, and handles drawn
   * outside the card stay visible through `overflow: visible`.
   */
  const viewX = 0;
  const viewY = 0;
  const viewW = card.widthMm;
  const viewH = card.heightMm;
  const colorBackground = config.cardBackground.kind === 'color';
  const imageFit = fitMode === 'cover' ? 'slice' : 'meet';
  const resolvedVariant = resolveFontVariant(
    template.family,
    template.bold,
    template.italic,
  );
  const fontWeight =
    resolvedVariant === 'bold' || resolvedVariant === 'bolditalic' ? 700 : 400;
  const fontStyle =
    resolvedVariant === 'italic' || resolvedVariant === 'bolditalic'
      ? 'italic'
      : 'normal';

  function toCardPoint(event: { clientX: number; clientY: number }) {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    return {
      x: viewX + ((event.clientX - rect.left) / rect.width) * viewW,
      y: viewY + ((event.clientY - rect.top) / rect.height) * viewH,
    };
  }

  function layerMetricsFor(layer: TextLayer): FontMetrics | null {
    return (
      layerMetrics[fontKey(layer.fontFamily, layer.bold, layer.italic)] ?? null
    );
  }

  function textLayerPosition(layer: TextLayer, text: string) {
    return resolveTextLayerPosition(
      layer,
      text,
      card,
      layerMetricsFor(layer),
    );
  }

  function targetAnchor(target: DragTarget): { x: number; y: number } | null {
    if (target.kind === 'name') {
      return { x: resolved.anchorXmm, y: resolved.anchorYmm };
    }
    if (target.kind === 'initial') {
      if (!config.showInitial || !config.initialLayer) return null;
      const position = textLayerPosition(
        config.initialLayer,
        sampleInitialText,
      );
      return { x: position.xMm, y: position.yMm };
    }
    if (target.kind === 'text') {
      const layer = config.extraTexts.find((entry) => entry.id === target.id);
      if (!layer) return null;
      const position = textLayerPosition(layer, layer.text);
      return { x: position.xMm, y: position.yMm };
    }
    const layer = config.extraImages.find((entry) => entry.id === target.id);
    if (!layer) return null;
    const position = resolveImageLayerPosition(layer, card);
    return { x: position.xMm, y: position.yMm };
  }

  function targetCenter(target: DragTarget): { x: number; y: number } | null {
    if (target.kind === 'image') {
      const layer = config.extraImages.find((entry) => entry.id === target.id);
      if (!layer) return null;
      const position = resolveImageLayerPosition(layer, card);
      return {
        x: position.xMm + layer.widthMm / 2,
        y: position.yMm + layer.heightMm / 2,
      };
    }
    return targetAnchor(target);
  }

  function applyMove(target: DragTarget, nextX: number, nextY: number) {
    const current = targetAnchor(target);
    if (!current) return;
    // Only the axes that actually change detach from automatic centring, so
    // dragging horizontally keeps an active vertical centring and vice versa.
    const movedX = Math.abs(nextX - current.x) > 1e-9;
    const movedY = Math.abs(nextY - current.y) > 1e-9;
    if (!movedX && !movedY) return;

    if (target.kind === 'name') {
      const candidate: TextTemplate = { ...template };
      if (movedX) {
        candidate.xMm = nextX;
        candidate.centerX = false;
      }
      if (movedY) {
        candidate.yMm = nextY;
        candidate.centerY = false;
      }
      const clamped = resolveText(sampleText, candidate, card, { metrics });
      const patch: Partial<TextTemplate> = {};
      if (movedX) {
        patch.xMm = round(clamped.anchorXmm);
        patch.centerX = false;
      }
      if (movedY) {
        patch.yMm = round(clamped.anchorYmm);
        patch.centerY = false;
      }
      onTemplateChange(patch);
      return;
    }
    if (target.kind === 'initial') {
      const layer = config.initialLayer;
      if (!layer) return;
      const candidate: TextLayer = { ...layer };
      if (movedX) {
        candidate.xMm = nextX;
        candidate.centerX = false;
      }
      if (movedY) {
        candidate.yMm = nextY;
        candidate.centerY = false;
      }
      const clamped = clampTextLayer(candidate, card);
      const patch: Partial<TextLayer> = {};
      if (movedX) {
        patch.xMm = round(clamped.xMm);
        patch.centerX = false;
      }
      if (movedY) {
        patch.yMm = round(clamped.yMm);
        patch.centerY = false;
      }
      onTextLayerChange(INITIAL_LAYER_ID, patch);
      return;
    }
    if (target.kind === 'text') {
      const layer = config.extraTexts.find((entry) => entry.id === target.id);
      if (!layer) return;
      const candidate: TextLayer = { ...layer };
      if (movedX) {
        candidate.xMm = nextX;
        candidate.centerX = false;
      }
      if (movedY) {
        candidate.yMm = nextY;
        candidate.centerY = false;
      }
      const clamped = clampTextLayer(candidate, card);
      const patch: Partial<TextLayer> = {};
      if (movedX) {
        patch.xMm = round(clamped.xMm);
        patch.centerX = false;
      }
      if (movedY) {
        patch.yMm = round(clamped.yMm);
        patch.centerY = false;
      }
      onTextLayerChange(layer.id, patch);
      return;
    }
    const layer = config.extraImages.find((entry) => entry.id === target.id);
    if (!layer) return;
    const candidate: ImageLayer = { ...layer };
    if (movedX) {
      candidate.xMm = nextX;
      candidate.centerX = false;
    }
    if (movedY) {
      candidate.yMm = nextY;
      candidate.centerY = false;
    }
    const clamped = clampImageLayer(candidate, card);
    const patch: Partial<ImageLayer> = {};
    if (movedX) {
      patch.xMm = round(clamped.xMm);
      patch.centerX = false;
    }
    if (movedY) {
      patch.yMm = round(clamped.yMm);
      patch.centerY = false;
    }
    onImageLayerChange(layer.id, patch);
  }

  function applyResize(
    target: DragTarget,
    pointer: { x: number; y: number },
    drag: DragState,
  ) {
    const anchor = targetAnchor(target);
    if (!anchor) return;
    const distance = Math.hypot(pointer.x - anchor.x, pointer.y - anchor.y);
    const scale = clamp(distance / Math.max(drag.startDistance, 0.5), 0.05, 20);

    if (target.kind === 'name') {
      onTemplateChange({
        fontSizePt: round(clamp(drag.startSize * scale, 1, 500)),
      });
      return;
    }
    if (target.kind === 'initial') {
      onTextLayerChange(INITIAL_LAYER_ID, {
        fontSizePt: round(clamp(drag.startSize * scale, 1, 500)),
      });
      return;
    }
    if (target.kind === 'text') {
      onTextLayerChange(target.id, {
        fontSizePt: round(clamp(drag.startSize * scale, 1, 500)),
      });
      return;
    }
    const layer = config.extraImages.find((entry) => entry.id === target.id);
    if (!layer) return;
    // An image may be larger than the card: the overflow is cropped on export.
    let widthMm = clamp(drag.startSize * scale, 1, MAX_IMAGE_MM);
    let heightMm = widthMm * drag.startAspect;
    if (heightMm > MAX_IMAGE_MM) {
      heightMm = MAX_IMAGE_MM;
      widthMm = heightMm / drag.startAspect;
    }
    onImageLayerChange(layer.id, {
      widthMm: round(widthMm),
      heightMm: round(heightMm),
    });
  }

  function applyRotate(
    target: DragTarget,
    pointer: { x: number; y: number },
    drag: DragState,
  ) {
    const angle =
      (Math.atan2(pointer.y - drag.center.y, pointer.x - drag.center.x) * 180) /
      Math.PI;
    let delta = angle - drag.lastAngle;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    drag.accumulated += delta;
    drag.lastAngle = angle;
    const next = round(
      clamp(drag.startRotation + drag.accumulated, -3600, 3600),
    );
    if (target.kind === 'name') {
      onTemplateChange({ rotationDeg: next });
      return;
    }
    if (target.kind === 'initial') {
      onTextLayerChange(INITIAL_LAYER_ID, { rotationDeg: next });
      return;
    }
    if (target.kind === 'text') {
      onTextLayerChange(target.id, { rotationDeg: next });
      return;
    }
    onImageLayerChange(target.id, { rotationDeg: next });
  }

  function beginDrag(
    event: React.PointerEvent<SVGElement>,
    target: DragTarget,
    mode: DragMode,
    selectId: string,
  ) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const pointer = toCardPoint(event);
    const anchor = targetAnchor(target);
    const center = targetCenter(target);
    if (!anchor || !center) return;

    let startSize = template.fontSizePt;
    let startAspect = 1;
    let startRotation = template.rotationDeg;
    if (target.kind === 'initial') {
      const layer = config.initialLayer;
      if (!layer) return;
      startSize = layer.fontSizePt;
      startRotation = layer.rotationDeg;
    } else if (target.kind === 'text') {
      const layer = config.extraTexts.find((entry) => entry.id === target.id);
      if (!layer) return;
      startSize = layer.fontSizePt;
      startRotation = layer.rotationDeg;
    } else if (target.kind === 'image') {
      const layer = config.extraImages.find((entry) => entry.id === target.id);
      if (!layer) return;
      startSize = layer.widthMm;
      startAspect = layer.widthMm > 0 ? layer.heightMm / layer.widthMm : 1;
      startRotation = layer.rotationDeg;
    }

    dragRef.current = {
      pointerId: event.pointerId,
      mode,
      target,
      startPointer: pointer,
      start: anchor,
      startSize,
      startAspect,
      startDistance: Math.hypot(pointer.x - anchor.x, pointer.y - anchor.y),
      startAngle:
        (Math.atan2(pointer.y - center.y, pointer.x - center.x) * 180) / Math.PI,
      lastAngle:
        (Math.atan2(pointer.y - center.y, pointer.x - center.x) * 180) / Math.PI,
      accumulated: 0,
      startRotation,
      center,
    };
    onSelect(selectId);
    svgRef.current?.setPointerCapture(event.pointerId);
    svgRef.current?.focus({ preventScroll: true });
    setDragging(true);
  }

  function handlePointerMove(event: React.PointerEvent<SVGSVGElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const pointer = toCardPoint(event);
    if (drag.mode === 'move') {
      applyMove(
        drag.target,
        drag.start.x + (pointer.x - drag.startPointer.x),
        drag.start.y + (pointer.y - drag.startPointer.y),
      );
      return;
    }
    if (drag.mode === 'resize') {
      applyResize(drag.target, pointer, drag);
      return;
    }
    applyRotate(drag.target, pointer, drag);
  }

  function endDrag(event: React.PointerEvent<SVGSVGElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    if (svgRef.current?.hasPointerCapture(event.pointerId)) {
      svgRef.current.releasePointerCapture(event.pointerId);
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<SVGSVGElement>) {
    if (!selectedId) return;
    const step = event.shiftKey ? 5 : 0.5;
    let dx = 0;
    let dy = 0;
    if (event.key === 'ArrowLeft') dx = -step;
    else if (event.key === 'ArrowRight') dx = step;
    else if (event.key === 'ArrowUp') dy = -step;
    else if (event.key === 'ArrowDown') dy = step;
    else return;
    event.preventDefault();

    if (selectedId === NAME_ELEMENT_ID) {
      const anchor = targetAnchor({ kind: 'name' });
      if (anchor) {
        applyMove({ kind: 'name' }, anchor.x + dx, anchor.y + dy);
      }
      return;
    }
    if (
      selectedId === INITIAL_LAYER_ID &&
      config.showInitial &&
      config.initialLayer
    ) {
      const anchor = targetAnchor({ kind: 'initial' });
      if (anchor) {
        applyMove({ kind: 'initial' }, anchor.x + dx, anchor.y + dy);
      }
      return;
    }
    const textLayer = config.extraTexts.find((entry) => entry.id === selectedId);
    if (textLayer) {
      const anchor = targetAnchor({ kind: 'text', id: textLayer.id });
      if (anchor) {
        applyMove(
          { kind: 'text', id: textLayer.id },
          anchor.x + dx,
          anchor.y + dy,
        );
      }
      return;
    }
    const imageLayer = config.extraImages.find((entry) => entry.id === selectedId);
    if (imageLayer) {
      const anchor = targetAnchor({ kind: 'image', id: imageLayer.id });
      if (anchor) {
        applyMove(
          { kind: 'image', id: imageLayer.id },
          anchor.x + dx,
          anchor.y + dy,
        );
      }
    }
  }

  const rotation = template.rotationDeg;
  const textX = resolved.leftMm;
  const boxX = textX + resolved.inkLeftOffsetMm;
  const boxY = resolved.baselineYmm + resolved.inkTopOffsetMm;
  const boxWidth = resolved.inkWidthMm > 0 ? resolved.inkWidthMm : resolved.widthMm;
  const boxHeight =
    resolved.inkHeightMm > 0 ? resolved.inkHeightMm : resolved.heightMm;
  const rotationTransform =
    rotation !== 0
      ? `rotate(${rotation} ${resolved.leftMm} ${resolved.baselineYmm})`
      : undefined;
  const nameSelected = config.showName && selectedId === NAME_ELEMENT_ID;
  const elementOrder = resolveElementOrder(config);
  const selectedAnchor =
    (selectedId ? targetAnchorForSelected(selectedId) : null) ?? {
      x: resolved.anchorXmm,
      y: resolved.baselineYmm,
    };

  function targetAnchorForSelected(id: string): { x: number; y: number } | null {
    if (id === NAME_ELEMENT_ID) {
      return config.showName ? targetAnchor({ kind: 'name' }) : null;
    }
    if (id === INITIAL_LAYER_ID) {
      return targetAnchor({ kind: 'initial' });
    }
    if (config.extraTexts.some((layer) => layer.id === id)) {
      return targetAnchor({ kind: 'text', id });
    }
    if (config.extraImages.some((layer) => layer.id === id)) {
      return targetAnchor({ kind: 'image', id });
    }
    return null;
  }

  return (
    <div className="card-editor">
      <div className="card-editor-bar">
        <button
          type="button"
          className="card-editor-add"
          onClick={onAddText}
          aria-label="Añadir texto"
          title="Añadir texto"
        >
          <Type size={17} />
        </button>
        <button
          type="button"
          className="card-editor-add"
          onClick={() => addImageRef.current?.click()}
          aria-label="Añadir imagen"
          title="Añadir imagen"
        >
          <ImageIcon size={17} />
        </button>
        <input
          ref={addImageRef}
          type="file"
          accept="image/png,image/jpeg,.png,.jpg,.jpeg"
          className="visually-hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onAddImage(file);
            event.target.value = '';
          }}
        />
      </div>
      <div className="card-editor-stage">
        <div className="card-props-slot">
          <ElementProperties
            config={config}
            selectedId={selectedId}
            sampleText={sampleText}
            sampleInitialText={sampleInitialText}
            templateMetrics={metrics}
            layerMetrics={layerMetrics}
            onPatchTemplate={onTemplateChange}
            onPatchTextLayer={onTextLayerChange}
            onPatchImageLayer={onImageLayerChange}
            onRemoveLayer={onRemoveLayer}
            onToggleVisibility={onToggleVisibility}
            onResetTemplate={onResetTemplate}
          />
        </div>
        <div className="card-editor-frame">
        <svg
          ref={svgRef}
          className={`card-editor-svg${dragging ? ' is-dragging' : ''}`}
          viewBox={`${viewX} ${viewY} ${viewW} ${viewH}`}
          role="application"
          aria-label="Editor de la tarjeta. Arrastra para mover, usa las esquinas para cambiar el tamaño y el círculo superior para rotar."
          tabIndex={0}
          onPointerDown={() => onSelect(null)}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onKeyDown={handleKeyDown}
        >
          <defs>
            <clipPath id={clipId}>
              <rect x={0} y={0} width={card.widthMm} height={card.heightMm} />
            </clipPath>
            <pattern
              id={`${scope}-checker`}
              width={6}
              height={6}
              patternUnits="userSpaceOnUse"
            >
              <rect width={6} height={6} fill="#263447" />
              <path d="M0 6L6 0" stroke="#314156" strokeWidth={1} />
            </pattern>
          </defs>

          <g clipPath={`url(#${clipId})`}>
            <rect
              x={0}
              y={0}
              width={card.widthMm}
              height={card.heightMm}
              fill={
                colorBackground
                  ? config.cardBackground.colorHex
                  : image
                    ? '#ffffff'
                    : `url(#${scope}-checker)`
              }
            />
            {!colorBackground && image ? (
              <image
                href={image.dataUrl}
                x={0}
                y={0}
                width={card.widthMm}
                height={card.heightMm}
                opacity={config.cardBackground.imageOpacity}
                preserveAspectRatio={`xMidYMid ${imageFit}`}
              />
            ) : null}
          </g>

          {/* Painted in the same back-to-front order as the preview and PDF. */}
          {elementOrder.map((id) => {
            if (id === NAME_ELEMENT_ID) {
              if (!config.showName) return null;
              return (
                <g key="editor-name" transform={rotationTransform}>
                  <text
                    x={textX}
                    y={resolved.baselineYmm}
                    fill={template.color}
                    fontSize={resolved.fontSizePt * PT_TO_MM}
                    fontFamily={FONT_CSS_NAMES[template.family]}
                    fontWeight={fontWeight}
                    fontStyle={fontStyle}
                    opacity={template.opacity}
                    textAnchor="start"
                    xmlSpace="preserve"
                    pointerEvents="none"
                  >
                    {sampleText}
                  </text>
                </g>
              );
            }
            if (id === INITIAL_LAYER_ID) {
              const layer = config.initialLayer;
              if (!config.showInitial || !layer) return null;
              const style = layerTextStyle(layer);
              const position = textLayerPosition(layer, sampleInitialText);
              const transform =
                layer.rotationDeg !== 0
                  ? `rotate(${layer.rotationDeg} ${position.xMm} ${position.yMm})`
                  : undefined;
              return (
                <g
                  key={`editor-initial-${INITIAL_LAYER_ID}`}
                  transform={transform}
                >
                  <text
                    x={position.xMm}
                    y={position.yMm}
                    fill={layer.color}
                    fontSize={layer.fontSizePt * PT_TO_MM}
                    fontFamily={FONT_CSS_NAMES[layer.fontFamily]}
                    fontWeight={style.fontWeight}
                    fontStyle={style.fontStyle}
                    opacity={layer.opacity}
                    textAnchor="start"
                    xmlSpace="preserve"
                    pointerEvents="none"
                  >
                    {sampleInitialText}
                  </text>
                </g>
              );
            }
            const textLayer = config.extraTexts.find((layer) => layer.id === id);
            if (textLayer) {
              if (textLayer.visible === false) return null;
              const style = layerTextStyle(textLayer);
              const position = textLayerPosition(textLayer, textLayer.text);
              const transform =
                textLayer.rotationDeg !== 0
                  ? `rotate(${textLayer.rotationDeg} ${position.xMm} ${position.yMm})`
                  : undefined;
              return (
                <g
                  key={`editor-text-${textLayer.id}`}
                  transform={transform}
                >
                  <text
                    x={position.xMm}
                    y={position.yMm}
                    fill={textLayer.color}
                    fontSize={textLayer.fontSizePt * PT_TO_MM}
                    fontFamily={FONT_CSS_NAMES[textLayer.fontFamily]}
                    fontWeight={style.fontWeight}
                    fontStyle={style.fontStyle}
                    opacity={textLayer.opacity}
                    textAnchor="start"
                    xmlSpace="preserve"
                    pointerEvents="none"
                  >
                    {textLayer.text}
                  </text>
                </g>
              );
            }
            const layer = config.extraImages.find((entry) => entry.id === id);
            if (!layer || layer.visible === false) return null;
            const position = resolveImageLayerPosition(layer, card);
            const centerX = position.xMm + layer.widthMm / 2;
            const centerY = position.yMm + layer.heightMm / 2;
            const transform =
              layer.rotationDeg !== 0 || layer.flipX || layer.flipY
                ? `translate(${centerX} ${centerY}) rotate(${layer.rotationDeg}) scale(${layer.flipX ? -1 : 1} ${layer.flipY ? -1 : 1}) translate(${-centerX} ${-centerY})`
                : undefined;
            return (
              <g key={`editor-image-${layer.id}`} clipPath={`url(#${clipId})`}>
                <image
                  href={layer.dataUrl}
                  x={position.xMm}
                  y={position.yMm}
                  width={layer.widthMm}
                  height={layer.heightMm}
                  preserveAspectRatio="none"
                  transform={transform}
                  opacity={layer.opacity}
                  pointerEvents="none"
                />
              </g>
            );
          })}

          <rect
            x={0.15}
            y={0.15}
            width={card.widthMm - 0.3}
            height={card.heightMm - 0.3}
            fill="none"
            stroke="#94a3b8"
            strokeOpacity={0.75}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
            pointerEvents="none"
          />

          {dragging ? (
            <g pointerEvents="none">
              <line
                x1={0}
                y1={resolved.baselineYmm}
                x2={card.widthMm}
                y2={resolved.baselineYmm}
                stroke="#e0c270"
                strokeWidth={1}
                strokeDasharray="3 3"
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1={resolved.anchorXmm}
                y1={0}
                x2={resolved.anchorXmm}
                y2={card.heightMm}
                stroke="#e0c270"
                strokeWidth={1}
                strokeDasharray="3 3"
                vectorEffect="non-scaling-stroke"
              />
            </g>
          ) : null}

          {/* Interactive hit areas and handles follow the same stacking order. */}
          {elementOrder.map((id) => {
            if (id === NAME_ELEMENT_ID) {
              if (!config.showName) return null;
              return (
                <g key="editor-name-handle" transform={rotationTransform}>
                  <rect
                    x={boxX - 1.2}
                    y={boxY - 1.2}
                    width={boxWidth + 2.4}
                    height={boxHeight + 2.4}
                    fill="transparent"
                    stroke={nameSelected ? '#e0c270' : 'transparent'}
                    strokeWidth={1.5}
                    strokeDasharray="5 3"
                    vectorEffect="non-scaling-stroke"
                    cursor={dragging ? 'grabbing' : 'grab'}
                    onPointerDown={(event) =>
                      beginDrag(
                        event,
                        { kind: 'name' },
                        'move',
                        NAME_ELEMENT_ID,
                      )
                    }
                    data-testid="text-drag-handle"
                  />
                  {nameSelected ? (
                    <SelectionHandles
                      boxX={boxX}
                      boxY={boxY}
                      width={boxWidth}
                      height={boxHeight}
                      testId="name"
                      onResize={(event) =>
                        beginDrag(
                          event,
                          { kind: 'name' },
                          'resize',
                          NAME_ELEMENT_ID,
                        )
                      }
                      onRotate={(event) =>
                        beginDrag(
                          event,
                          { kind: 'name' },
                          'rotate',
                          NAME_ELEMENT_ID,
                        )
                      }
                    />
                  ) : null}
                </g>
              );
            }
            if (id === INITIAL_LAYER_ID) {
              const layer = config.initialLayer;
              if (!config.showInitial || !layer) return null;
              const selected = selectedId === INITIAL_LAYER_ID;
              const position = textLayerPosition(layer, sampleInitialText);
              const box = textLayerBoxMm(
                sampleInitialText,
                { ...layer, xMm: position.xMm, yMm: position.yMm },
                layerMetricsFor(layer),
              );
              const hitWidth = box.widthMm > 0 ? box.widthMm : 2;
              const hitHeight = Math.max(1, box.heightMm);
              const boxX = box.leftMm;
              const boxY = box.topMm;
              const transform =
                layer.rotationDeg !== 0
                  ? `rotate(${layer.rotationDeg} ${position.xMm} ${position.yMm})`
                  : undefined;
              return (
                <g
                  key={`editor-initial-handle-${INITIAL_LAYER_ID}`}
                  transform={transform}
                >
                  <rect
                    x={boxX - 0.8}
                    y={boxY - 0.8}
                    width={hitWidth + 1.6}
                    height={hitHeight + 1.6}
                    fill="transparent"
                    stroke={selected ? '#e0c270' : 'transparent'}
                    strokeWidth={1.5}
                    strokeDasharray="5 3"
                    vectorEffect="non-scaling-stroke"
                    cursor={dragging ? 'grabbing' : 'grab'}
                    onPointerDown={(event) =>
                      beginDrag(
                        event,
                        { kind: 'initial' },
                        'move',
                        INITIAL_LAYER_ID,
                      )
                    }
                    data-testid="initial-layer-handle"
                  />
                  {selected ? (
                    <SelectionHandles
                      boxX={boxX}
                      boxY={boxY}
                      width={hitWidth}
                      height={hitHeight}
                      testId="initial-layer"
                      onResize={(event) =>
                        beginDrag(
                          event,
                          { kind: 'initial' },
                          'resize',
                          INITIAL_LAYER_ID,
                        )
                      }
                      onRotate={(event) =>
                        beginDrag(
                          event,
                          { kind: 'initial' },
                          'rotate',
                          INITIAL_LAYER_ID,
                        )
                      }
                    />
                  ) : null}
                </g>
              );
            }
            const textLayer = config.extraTexts.find((layer) => layer.id === id);
            if (textLayer) {
              if (textLayer.visible === false) return null;
              const selected = selectedId === textLayer.id;
              const position = textLayerPosition(textLayer, textLayer.text);
              const box = textLayerBoxMm(
                textLayer.text,
                { ...textLayer, xMm: position.xMm, yMm: position.yMm },
                layerMetricsFor(textLayer),
              );
              const hitWidth = box.widthMm > 0 ? box.widthMm : 2;
              const hitHeight = Math.max(1, box.heightMm);
              const boxX = box.leftMm;
              const boxY = box.topMm;
              const transform =
                textLayer.rotationDeg !== 0
                  ? `rotate(${textLayer.rotationDeg} ${position.xMm} ${position.yMm})`
                  : undefined;
              return (
                <g
                  key={`editor-text-handle-${textLayer.id}`}
                  transform={transform}
                >
                  <rect
                    x={boxX - 0.8}
                    y={boxY - 0.8}
                    width={hitWidth + 1.6}
                    height={hitHeight + 1.6}
                    fill="transparent"
                    stroke={selected ? '#e0c270' : 'transparent'}
                    strokeWidth={1.5}
                    strokeDasharray="5 3"
                    vectorEffect="non-scaling-stroke"
                    cursor={dragging ? 'grabbing' : 'grab'}
                    onPointerDown={(event) =>
                      beginDrag(
                        event,
                        { kind: 'text', id: textLayer.id },
                        'move',
                        textLayer.id,
                      )
                    }
                    data-testid={`text-layer-handle-${textLayer.id}`}
                  />
                  {selected ? (
                    <SelectionHandles
                      boxX={boxX}
                      boxY={boxY}
                      width={hitWidth}
                      height={hitHeight}
                      testId={`text-layer-${textLayer.id}`}
                      onResize={(event) =>
                        beginDrag(
                          event,
                          { kind: 'text', id: textLayer.id },
                          'resize',
                          textLayer.id,
                        )
                      }
                      onRotate={(event) =>
                        beginDrag(
                          event,
                          { kind: 'text', id: textLayer.id },
                          'rotate',
                          textLayer.id,
                        )
                      }
                    />
                  ) : null}
                </g>
              );
            }
            const layer = config.extraImages.find((entry) => entry.id === id);
            if (!layer || layer.visible === false) return null;
            const selected = selectedId === layer.id;
            const position = resolveImageLayerPosition(layer, card);
            const centerX = position.xMm + layer.widthMm / 2;
            const centerY = position.yMm + layer.heightMm / 2;
            const transform =
              layer.rotationDeg !== 0
                ? `rotate(${layer.rotationDeg} ${centerX} ${centerY})`
                : undefined;
            return (
              <g
                key={`editor-image-handles-${layer.id}`}
                transform={transform}
              >
                <rect
                  x={position.xMm}
                  y={position.yMm}
                  width={layer.widthMm}
                  height={layer.heightMm}
                  fill="transparent"
                  stroke={selected ? '#e0c270' : 'transparent'}
                  strokeWidth={1.5}
                  strokeDasharray="5 3"
                  vectorEffect="non-scaling-stroke"
                  cursor={dragging ? 'grabbing' : 'grab'}
                  onPointerDown={(event) =>
                    beginDrag(
                      event,
                      { kind: 'image', id: layer.id },
                      'move',
                      layer.id,
                    )
                  }
                  data-testid={`image-layer-handle-${layer.id}`}
                />
                {selected ? (
                  <SelectionHandles
                    boxX={position.xMm}
                    boxY={position.yMm}
                    width={layer.widthMm}
                    height={layer.heightMm}
                    testId={`image-layer-${layer.id}`}
                    onResize={(event) =>
                      beginDrag(
                        event,
                        { kind: 'image', id: layer.id },
                        'resize',
                        layer.id,
                      )
                    }
                    onRotate={(event) =>
                      beginDrag(
                        event,
                        { kind: 'image', id: layer.id },
                        'rotate',
                        layer.id,
                      )
                    }
                  />
                ) : null}
              </g>
            );
          })}

          {config.showName ? (
            <circle
              cx={resolved.anchorXmm}
              cy={resolved.baselineYmm}
              r={0.7}
              fill="#e0c270"
              stroke="#0f172a"
              strokeWidth={0.4}
              pointerEvents="none"
            />
          ) : null}
        </svg>
        {!image && !colorBackground ? (
          <div className="editor-no-image">
            <span>Carga una imagen para ver el diseño real</span>
          </div>
        ) : null}
      </div>
      </div>
      <div className="editor-status">
        <Move size={14} />
        <span>
          {selectedId
            ? 'Arrastra para mover · esquinas para tamaño · círculo para rotar'
            : 'Selecciona un elemento en la tarjeta o en la lista'}{' '}
          · X {selectedAnchor.x.toFixed(1)} mm · Y {selectedAnchor.y.toFixed(1)} mm
        </span>
        {resolved.autoFitted ? (
          <span className="auto-fit-badge">Autoajuste {resolved.fontSizePt} pt</span>
        ) : null}
      </div>
    </div>
  );
}
