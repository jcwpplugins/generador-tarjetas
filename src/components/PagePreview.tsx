import { useId } from 'react';
import type { PreparedDocument } from '../domain/types';
import { PT_TO_MM } from '../domain/types';
import { FONT_CSS_NAMES, resolveFontVariant } from '../domain/typography';
import {
  INITIAL_LAYER_ID,
  NAME_ELEMENT_ID,
  resolveElementOrder,
} from '../domain/layers';

function safeId(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function PagePreview({
  prepared,
  pageIndex,
  showGuides,
  className = '',
  cardOnly = false,
}: {
  prepared: PreparedDocument;
  pageIndex: number;
  showGuides: boolean;
  className?: string;
  /** Frames the first card instead of the whole sheet. */
  cardOnly?: boolean;
}) {
  const rawId = useId();
  const scope = safeId(rawId);
  const page = prepared.layout.pages[pageIndex];
  const cards = prepared.pages[pageIndex];
  if (!page) return null;
  const firstCard = cardOnly ? cards[0] : undefined;

  const template = prepared.config.template;
  const image = prepared.config.image;
  const rotation = template.rotationDeg;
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
  const imageFit = prepared.config.fitMode === 'cover' ? 'slice' : 'meet';
  const elementOrder = resolveElementOrder(prepared.config);
  const ariaLabel = `Página ${pageIndex + 1} de ${prepared.pages.length} con ${cards.length} tarjeta${cards.length === 1 ? '' : 's'}`;

  return (
    <svg
      className={`page-svg ${className}`}
      viewBox={
        firstCard
          ? `${firstCard.rect.x} ${firstCard.rect.y} ${firstCard.rect.width} ${firstCard.rect.height}`
          : `0 0 ${page.widthMm} ${page.heightMm}`
      }
      role="img"
      aria-label={ariaLabel}
      preserveAspectRatio="xMidYMid meet"
    >
      <title>{ariaLabel}</title>
      <defs>
        {cards.map((card) => (
          <clipPath key={`clip-${card.index}`} id={`${scope}-card-${card.index}`}>
            <rect
              x={card.rect.x}
              y={card.rect.y}
              width={card.rect.width}
              height={card.rect.height}
            />
          </clipPath>
        ))}
      </defs>
      <rect x={0} y={0} width={page.widthMm} height={page.heightMm} fill="#ffffff" />

      {showGuides ? (
        <rect
          x={page.printable.x}
          y={page.printable.y}
          width={page.printable.width}
          height={page.printable.height}
          fill="none"
          stroke="#8fa3bd"
          strokeWidth={0.25}
          strokeDasharray="1.4 1.4"
          opacity={0.85}
        />
      ) : null}

      {cards.map((card) => {
        const textX = card.rect.x + card.text.leftMm;
        const textY = card.rect.y + card.text.baselineYmm;
        const rotationTransform =
          rotation !== 0 ? `rotate(${rotation} ${textX} ${textY})` : undefined;
        const clip = `url(#${scope}-card-${card.index})`;
        const colorBackground = card.background.kind === 'color';

        return (
          <g key={`card-visual-${card.index}`}>
            <g clipPath={clip}>
              <rect
                x={card.rect.x}
                y={card.rect.y}
                width={card.rect.width}
                height={card.rect.height}
                fill={
                  colorBackground
                    ? card.background.colorHex
                    : image
                      ? '#ffffff'
                      : '#334155'
                }
              />
              {!colorBackground && image ? (
                <image
                  href={image.dataUrl}
                  x={card.rect.x}
                  y={card.rect.y}
                  width={card.rect.width}
                  height={card.rect.height}
                  opacity={card.background.imageOpacity}
                  preserveAspectRatio={`xMidYMid ${imageFit}`}
                />
              ) : null}
              {!colorBackground && !image ? (
                <text
                  x={card.rect.x + card.rect.width / 2}
                  y={card.rect.y + card.rect.height / 2}
                  textAnchor="middle"
                  fill="#94a3b8"
                  fontSize={Math.min(card.rect.width, card.rect.height) * 0.045}
                  fontFamily="sans-serif"
                >
                  Sin imagen
                </text>
              ) : null}
            </g>
            {elementOrder.map((id) => {
              if (id === NAME_ELEMENT_ID) {
                if (!prepared.config.showName) return null;
                const nameElement = (
                  <text
                    key={`name-${card.index}`}
                    x={textX}
                    y={textY}
                    fill={template.color}
                    fontSize={card.text.fontSizePt * PT_TO_MM}
                    fontFamily={FONT_CSS_NAMES[template.family]}
                    fontWeight={fontWeight}
                    fontStyle={fontStyle}
                    opacity={template.opacity}
                    textAnchor="start"
                    xmlSpace="preserve"
                  >
                    {card.name}
                  </text>
                );
                return template.allowOverflow ? (
                  <g key={`name-wrap-${card.index}`} transform={rotationTransform}>
                    {nameElement}
                  </g>
                ) : (
                  <g key={`name-wrap-${card.index}`} clipPath={clip}>
                    <g transform={rotationTransform}>{nameElement}</g>
                  </g>
                );
              }
              if (id === INITIAL_LAYER_ID) {
                const layer = prepared.config.initialLayer;
                if (
                  !prepared.config.showInitial ||
                  !layer ||
                  card.initial === null
                ) {
                  return null;
                }
                const initialPosition = card.initialPosition ?? {
                  xMm: layer.xMm,
                  yMm: layer.yMm,
                };
                const initialX = card.rect.x + initialPosition.xMm;
                const initialY = card.rect.y + initialPosition.yMm;
                const variant = resolveFontVariant(
                  layer.fontFamily,
                  layer.bold,
                  layer.italic,
                );
                const initialWeight =
                  variant === 'bold' || variant === 'bolditalic' ? 700 : 400;
                const initialStyle =
                  variant === 'italic' || variant === 'bolditalic'
                    ? 'italic'
                    : 'normal';
                const initialTransform =
                  layer.rotationDeg !== 0
                    ? `rotate(${layer.rotationDeg} ${initialX} ${initialY})`
                    : undefined;
                return (
                  <g key={`initial-wrap-${card.index}`} clipPath={clip}>
                    <text
                      key={`initial-${card.index}`}
                      x={initialX}
                      y={initialY}
                      fill={layer.color}
                      fontSize={layer.fontSizePt * PT_TO_MM}
                      fontFamily={FONT_CSS_NAMES[layer.fontFamily]}
                      fontWeight={initialWeight}
                      fontStyle={initialStyle}
                      opacity={layer.opacity}
                      textAnchor="start"
                      xmlSpace="preserve"
                      transform={initialTransform}
                    >
                      {card.initial}
                    </text>
                  </g>
                );
              }
              const layerImage = card.extraImages.find(
                (layer) => layer.id === id,
              );
              if (layerImage) {
                if (layerImage.visible === false) return null;
                const imagePosition = prepared.layerPositions[layerImage.id] ?? {
                  xMm: layerImage.xMm,
                  yMm: layerImage.yMm,
                };
                const centerX =
                  card.rect.x + imagePosition.xMm + layerImage.widthMm / 2;
                const centerY =
                  card.rect.y + imagePosition.yMm + layerImage.heightMm / 2;
                const transform =
                  layerImage.rotationDeg !== 0 ||
                  layerImage.flipX ||
                  layerImage.flipY
                    ? `translate(${centerX} ${centerY}) rotate(${layerImage.rotationDeg}) scale(${layerImage.flipX ? -1 : 1} ${layerImage.flipY ? -1 : 1}) translate(${-centerX} ${-centerY})`
                    : undefined;
                return (
                  <g
                    key={`layer-image-wrap-${card.index}-${layerImage.id}`}
                    clipPath={clip}
                  >
                    <image
                      key={`layer-image-${card.index}-${layerImage.id}`}
                      href={layerImage.dataUrl}
                      x={card.rect.x + imagePosition.xMm}
                      y={card.rect.y + imagePosition.yMm}
                      width={layerImage.widthMm}
                      height={layerImage.heightMm}
                      preserveAspectRatio="none"
                      transform={transform}
                      opacity={layerImage.opacity}
                    />
                  </g>
                );
              }
              const layerText = card.extraTexts.find((layer) => layer.id === id);
              if (!layerText) return null;
              if (layerText.visible === false) return null;
              const textPosition = prepared.layerPositions[layerText.id] ?? {
                xMm: layerText.xMm,
                yMm: layerText.yMm,
              };
              const layerX = card.rect.x + textPosition.xMm;
              const layerY = card.rect.y + textPosition.yMm;
              const variant = resolveFontVariant(
                layerText.fontFamily,
                layerText.bold,
                layerText.italic,
              );
              const layerWeight =
                variant === 'bold' || variant === 'bolditalic' ? 700 : 400;
              const layerStyle =
                variant === 'italic' || variant === 'bolditalic'
                  ? 'italic'
                  : 'normal';
              const layerTransform =
                layerText.rotationDeg !== 0
                  ? `rotate(${layerText.rotationDeg} ${layerX} ${layerY})`
                  : undefined;
              return (
                <g
                  key={`layer-text-wrap-${card.index}-${layerText.id}`}
                  clipPath={clip}
                >
                  <text
                    key={`layer-text-${card.index}-${layerText.id}`}
                    x={layerX}
                    y={layerY}
                    fill={layerText.color}
                    fontSize={layerText.fontSizePt * PT_TO_MM}
                    fontFamily={FONT_CSS_NAMES[layerText.fontFamily]}
                    fontWeight={layerWeight}
                    fontStyle={layerStyle}
                    opacity={layerText.opacity}
                    textAnchor="start"
                    xmlSpace="preserve"
                    transform={layerTransform}
                  >
                    {layerText.text}
                  </text>
                </g>
              );
            })}
            {showGuides || prepared.config.print.cutLines ? (
              <rect
                x={card.rect.x}
                y={card.rect.y}
                width={card.rect.width}
                height={card.rect.height}
                fill="none"
                stroke={prepared.config.print.cutLines ? '#64748b' : '#c3ccd8'}
                strokeWidth={prepared.config.print.cutLines ? 0.18 : 0.1}
                strokeDasharray={
                  prepared.config.print.cutLines ? '1.1 0.9' : undefined
                }
                opacity={prepared.config.print.cutLines ? 0.95 : 0.8}
              />
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

export function PageThumbnails({
  prepared,
  current,
  onSelect,
}: {
  prepared: PreparedDocument;
  current: number;
  onSelect: (index: number) => void;
}) {
  if (prepared.pages.length === 0) return null;
  return (
    <div className="thumbs" aria-label="Miniaturas de páginas">
      {prepared.pages.map((_, index) => (
        <button
          key={`thumb-${index}`}
          type="button"
          className={`thumb${index === current ? ' is-current' : ''}`}
          onClick={() => onSelect(index)}
          aria-current={index === current ? 'page' : undefined}
          aria-label={`Ir a la página ${index + 1}`}
          title={`Página ${index + 1}`}
        >
          <div className="thumb-sheet">
            <PagePreview
              prepared={prepared}
              pageIndex={index}
              showGuides={false}
            />
          </div>
          <span className="thumb-label">{index + 1}</span>
        </button>
      ))}
    </div>
  );
}
