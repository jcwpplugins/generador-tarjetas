import { useId, useRef, useState } from 'react';
import { Move } from 'lucide-react';
import type {
  AppConfig,
  FontMetrics,
  ResolvedText,
  TextTemplate,
} from '../domain/types';
import { PT_TO_MM } from '../domain/types';
import { FONT_CSS_NAMES, resolveFontVariant, resolveText } from '../domain/typography';

interface DragState {
  pointerId: number;
  startPointer: { x: number; y: number };
  startAnchor: { x: number; y: number };
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

export function CardEditor({
  config,
  sampleText,
  resolved,
  metrics,
  onTemplateChange,
}: {
  config: AppConfig;
  sampleText: string;
  resolved: ResolvedText;
  metrics: FontMetrics | null;
  onTemplateChange: (patch: Partial<TextTemplate>) => void;
}) {
  const rawId = useId();
  const scope = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const clipId = `${scope}-editor-clip`;
  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const [dragging, setDragging] = useState(false);
  const { card, template, image, fitMode } = config;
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
      x: ((event.clientX - rect.left) / rect.width) * card.widthMm,
      y: ((event.clientY - rect.top) / rect.height) * card.heightMm,
    };
  }

  function moveTo(next: TextTemplate) {
    const clamped = resolveText(sampleText, next, card, { metrics });
    onTemplateChange({
      xMm: round(clamped.anchorXmm),
      yMm: round(clamped.anchorYmm),
    });
  }

  function handlePointerDown(event: React.PointerEvent<SVGElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const pointer = toCardPoint(event);
    dragRef.current = {
      pointerId: event.pointerId,
      startPointer: pointer,
      startAnchor: { x: resolved.anchorXmm, y: resolved.anchorYmm },
    };
    svgRef.current?.setPointerCapture(event.pointerId);
    svgRef.current?.focus({ preventScroll: true });
    setDragging(true);
  }

  function handlePointerMove(event: React.PointerEvent<SVGSVGElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const pointer = toCardPoint(event);
    moveTo({
      ...template,
      xMm: drag.startAnchor.x + (pointer.x - drag.startPointer.x),
      yMm: drag.startAnchor.y + (pointer.y - drag.startPointer.y),
    });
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
    const step = event.shiftKey ? 5 : 0.5;
    let dx = 0;
    let dy = 0;
    if (event.key === 'ArrowLeft') dx = -step;
    else if (event.key === 'ArrowRight') dx = step;
    else if (event.key === 'ArrowUp') dy = -step;
    else if (event.key === 'ArrowDown') dy = step;
    else return;
    event.preventDefault();
    moveTo({ ...template, xMm: template.xMm + dx, yMm: template.yMm + dy });
  }

  const rotation = template.rotationDeg;
  const boxX = resolved.leftMm;
  const boxY = resolved.baselineYmm - resolved.ascentMm;
  const rotationTransform =
    rotation !== 0
      ? `rotate(${rotation} ${resolved.leftMm} ${resolved.baselineYmm})`
      : undefined;

  return (
    <div className="card-editor">
      <div className="card-editor-frame">
        <svg
          ref={svgRef}
          className={`card-editor-svg${dragging ? ' is-dragging' : ''}`}
          viewBox={`0 0 ${card.widthMm} ${card.heightMm}`}
          role="application"
          aria-label="Editor de la tarjeta. Arrastra el nombre para cambiar su posición; usa las flechas para ajustar con precisión."
          tabIndex={0}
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
              fill={image ? '#ffffff' : `url(#${scope}-checker)`}
            />
            {image ? (
              <image
                href={image.dataUrl}
                x={0}
                y={0}
                width={card.widthMm}
                height={card.heightMm}
                preserveAspectRatio={`xMidYMid ${imageFit}`}
              />
            ) : null}
          </g>

          <rect
            x={0.15}
            y={0.15}
            width={card.widthMm - 0.3}
            height={card.heightMm - 0.3}
            fill="none"
            stroke="#ffffff"
            strokeOpacity={0.55}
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
              stroke="#e0c270"
              strokeWidth={1.5}
              strokeDasharray="5 3"
              vectorEffect="non-scaling-stroke"
              cursor={dragging ? 'grabbing' : 'grab'}
              onPointerDown={handlePointerDown}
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
              textAnchor="start"
              xmlSpace="preserve"
              pointerEvents="none"
            >
              {sampleText}
            </text>
            {[
              [boxX, boxY],
              [boxX + resolved.widthMm, boxY],
              [boxX, boxY + resolved.heightMm],
              [boxX + resolved.widthMm, boxY + resolved.heightMm],
            ].map(([cx, cy], index) => (
              <rect
                key={`handle-${index}`}
                x={cx - 0.9}
                y={cy - 0.9}
                width={1.8}
                height={1.8}
                fill="#e0c270"
                stroke="#0f172a"
                strokeWidth={0.6}
                vectorEffect="non-scaling-stroke"
                pointerEvents="none"
              />
            ))}
          </g>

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
        {!image ? (
          <div className="editor-no-image">
            <span>Carga una imagen para ver el diseño real</span>
          </div>
        ) : null}
      </div>
      <div className="editor-status">
        <Move size={14} />
        <span>
          Arrastra el nombre para moverlo · X {resolved.anchorXmm.toFixed(1)} mm · Y{' '}
          {resolved.anchorYmm.toFixed(1)} mm
        </span>
        {resolved.autoFitted ? (
          <span className="auto-fit-badge">Autoajuste {resolved.fontSizePt} pt</span>
        ) : null}
      </div>
    </div>
  );
}
