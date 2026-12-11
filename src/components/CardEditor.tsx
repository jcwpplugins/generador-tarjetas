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
  clampImageLayer,
  clampTextLayer,
  textLayerApproxHeightMm,
  textLayerApproxWidthMm,
} from '../domain/layers';

/** Upper bound for an image layer, matching the persistence sanitiser. */
const MAX_IMAGE_MM = 1000;

type DragTarget =
  | { kind: 'name' }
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
  resolved,
  metrics,
  selectedId,
  onSelect,
  onTemplateChange,
  onTextLayerChange,
  onImageLayerChange,
  onAddText,
  onAddImage,
  onRemoveLayer,
  onResetTemplate,
}: {
  config: AppConfig;
  sampleText: string;
  resolved: ResolvedText;
  metrics: FontMetrics | null;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onTemplateChange: (patch: Partial<TextTemplate>) => void;
  onTextLayerChange: (id: string, patch: Partial<TextLayer>) => void;
  onImageLayerChange: (id: string, patch: Partial<ImageLayer>) => void;
  onAddText: () => void;
  onAddImage: (file: File) => void;
  onRemoveLayer: (id: string) => void;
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

  function targetAnchor(target: DragTarget): { x: number; y: number } | null {
    if (target.kind === 'name') {
      return { x: resolved.anchorXmm, y: resolved.anchorYmm };
    }
    if (target.kind === 'text') {
      const layer = config.extraTexts.find((entry) => entry.id === target.id);
      return layer ? { x: layer.xMm, y: layer.yMm } : null;
    }
    const layer = config.extraImages.find((entry) => entry.id === target.id);
    return layer ? { x: layer.xMm, y: layer.yMm } : null;
  }

  function targetCenter(target: DragTarget): { x: number; y: number } | null {
    if (target.kind === 'image') {
      const layer = config.extraImages.find((entry) => entry.id === target.id);
      if (!layer) return null;
      return {
        x: layer.xMm + layer.widthMm / 2,
        y: layer.yMm + layer.heightMm / 2,
      };
    }
    return targetAnchor(target);
  }

  function applyMove(target: DragTarget, nextX: number, nextY: number) {
    if (target.kind === 'name') {
      const clamped = resolveText(
        sampleText,
        { ...template, xMm: nextX, yMm: nextY },
        card,
        { metrics },
      );
      onTemplateChange({
        xMm: round(clamped.anchorXmm),
        yMm: round(clamped.anchorYmm),
      });
      return;
    }
    if (target.kind === 'text') {
      const layer = config.extraTexts.find((entry) => entry.id === target.id);
      if (!layer) return;
      const clamped = clampTextLayer(
        { ...layer, xMm: nextX, yMm: nextY },
        card,
      );
      onTextLayerChange(layer.id, {
        xMm: round(clamped.xMm),
        yMm: round(clamped.yMm),
      });
      return;
    }
    const layer = config.extraImages.find((entry) => entry.id === target.id);
    if (!layer) return;
    const clamped = clampImageLayer({ ...layer, xMm: nextX, yMm: nextY }, card);
    onImageLayerChange(layer.id, {
      xMm: round(clamped.xMm),
      yMm: round(clamped.yMm),
    });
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
    if (target.kind === 'text') {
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
      applyMove({ kind: 'name' }, template.xMm + dx, template.yMm + dy);
      return;
    }
    const textLayer = config.extraTexts.find((entry) => entry.id === selectedId);
    if (textLayer) {
      applyMove(
        { kind: 'text', id: textLayer.id },
        textLayer.xMm + dx,
        textLayer.yMm + dy,
      );
      return;
    }
    const imageLayer = config.extraImages.find((entry) => entry.id === selectedId);
    if (imageLayer) {
      applyMove(
        { kind: 'image', id: imageLayer.id },
        imageLayer.xMm + dx,
        imageLayer.yMm + dy,
      );
    }
  }

  const rotation = template.rotationDeg;
  const boxX = resolved.leftMm;
  const boxY = resolved.baselineYmm - resolved.ascentMm;
  const rotationTransform =
    rotation !== 0
      ? `rotate(${rotation} ${resolved.leftMm} ${resolved.baselineYmm})`
      : undefined;
  const nameSelected = selectedId === NAME_ELEMENT_ID;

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
            onPatchTemplate={onTemplateChange}
            onPatchTextLayer={onTextLayerChange}
            onPatchImageLayer={onImageLayerChange}
            onRemoveLayer={onRemoveLayer}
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
                preserveAspectRatio={`xMidYMid ${imageFit}`}
              />
            ) : null}
            {config.extraImages.map((layer) => {
              const centerX = layer.xMm + layer.widthMm / 2;
              const centerY = layer.yMm + layer.heightMm / 2;
              const transform =
                layer.rotationDeg !== 0 || layer.flipX || layer.flipY
                  ? `translate(${centerX} ${centerY}) rotate(${layer.rotationDeg}) scale(${layer.flipX ? -1 : 1} ${layer.flipY ? -1 : 1}) translate(${-centerX} ${-centerY})`
                  : undefined;
              return (
                <image
                  key={`editor-image-${layer.id}`}
                  href={layer.dataUrl}
                  x={layer.xMm}
                  y={layer.yMm}
                  width={layer.widthMm}
                  height={layer.heightMm}
                  preserveAspectRatio="none"
                  transform={transform}
                  opacity={layer.opacity}
                  pointerEvents="none"
                />
              );
            })}
          </g>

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

          <g transform={rotationTransform}>
            <rect
              x={boxX - 1.2}
              y={boxY - 1.2}
              width={resolved.widthMm + 2.4}
              height={resolved.heightMm + 2.4}
              fill="transparent"
              stroke={nameSelected ? '#e0c270' : 'rgba(224, 194, 112, 0.55)'}
              strokeWidth={1.5}
              strokeDasharray="5 3"
              vectorEffect="non-scaling-stroke"
              cursor={dragging ? 'grabbing' : 'grab'}
              onPointerDown={(event) =>
                beginDrag(event, { kind: 'name' }, 'move', NAME_ELEMENT_ID)
              }
              data-testid="text-drag-handle"
            />
            <text
              x={boxX}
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
            {nameSelected ? (
              <SelectionHandles
                boxX={boxX}
                boxY={boxY}
                width={resolved.widthMm}
                height={resolved.heightMm}
                testId="name"
                onResize={(event) =>
                  beginDrag(event, { kind: 'name' }, 'resize', NAME_ELEMENT_ID)
                }
                onRotate={(event) =>
                  beginDrag(event, { kind: 'name' }, 'rotate', NAME_ELEMENT_ID)
                }
              />
            ) : null}
          </g>

          {config.extraTexts.map((layer) => {
            const selected = selectedId === layer.id;
            const style = layerTextStyle(layer);
            const ascent = layer.fontSizePt * PT_TO_MM * 0.8;
            const hitWidth = textLayerApproxWidthMm(layer);
            const hitHeight = textLayerApproxHeightMm(layer);
            const transform =
              layer.rotationDeg !== 0
                ? `rotate(${layer.rotationDeg} ${layer.xMm} ${layer.yMm})`
                : undefined;
            return (
              <g key={`editor-text-${layer.id}`} transform={transform}>
                <rect
                  x={layer.xMm - 0.8}
                  y={layer.yMm - ascent - 0.8}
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
                      { kind: 'text', id: layer.id },
                      'move',
                      layer.id,
                    )
                  }
                  data-testid={`text-layer-handle-${layer.id}`}
                />
                <text
                  x={layer.xMm}
                  y={layer.yMm}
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
                  {layer.text}
                </text>
                {selected ? (
                  <SelectionHandles
                    boxX={layer.xMm}
                    boxY={layer.yMm - ascent}
                    width={hitWidth}
                    height={hitHeight}
                    testId={`text-layer-${layer.id}`}
                    onResize={(event) =>
                      beginDrag(
                        event,
                        { kind: 'text', id: layer.id },
                        'resize',
                        layer.id,
                      )
                    }
                    onRotate={(event) =>
                      beginDrag(
                        event,
                        { kind: 'text', id: layer.id },
                        'rotate',
                        layer.id,
                      )
                    }
                  />
                ) : null}
              </g>
            );
          })}

          {config.extraImages.map((layer) => {
            const selected = selectedId === layer.id;
            const centerX = layer.xMm + layer.widthMm / 2;
            const centerY = layer.yMm + layer.heightMm / 2;
            const transform =
              layer.rotationDeg !== 0
                ? `rotate(${layer.rotationDeg} ${centerX} ${centerY})`
                : undefined;
            return (
              <g key={`editor-image-handles-${layer.id}`} transform={transform}>
                <rect
                  x={layer.xMm}
                  y={layer.yMm}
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
                    boxX={layer.xMm}
                    boxY={layer.yMm}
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

          <circle
            cx={resolved.anchorXmm}
            cy={resolved.baselineYmm}
            r={0.7}
            fill="#e0c270"
            stroke="#0f172a"
            strokeWidth={0.4}
            pointerEvents="none"
          />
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
          · X {resolved.anchorXmm.toFixed(1)} mm · Y {resolved.anchorYmm.toFixed(1)} mm
        </span>
        {resolved.autoFitted ? (
          <span className="auto-fit-badge">Autoajuste {resolved.fontSizePt} pt</span>
        ) : null}
      </div>
    </div>
  );
}
