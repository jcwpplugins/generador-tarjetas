import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Bold,
  CaseSensitive,
  Droplet,
  FlipHorizontal,
  FlipVertical,
  Italic,
  Maximize,
  Move,
  Palette,
  Pencil,
  RotateCw,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import type {
  AppConfig,
  ImageLayer,
  TextLayer,
  TextTemplate,
} from '../domain/types';
import {
  fontSupportsBold,
  fontSupportsItalic,
  isHexColor,
} from '../domain/typography';
import { FontPicker } from './FontPicker';
import { NumberField, RangeField, TextField } from './ui';

export const NAME_ELEMENT_ID = 'name';

type PropId =
  | 'contenido'
  | 'fuente'
  | 'color'
  | 'tamano'
  | 'posicion'
  | 'opacidad'
  | 'giro'
  | 'voltear';

interface PropItem {
  id: PropId;
  label: string;
  icon: ReactNode;
}

const TEXT_PROPS: PropItem[] = [
  { id: 'contenido', label: 'Contenido', icon: <Pencil size={17} /> },
  { id: 'fuente', label: 'Fuente', icon: <Type size={17} /> },
  { id: 'color', label: 'Color', icon: <Palette size={17} /> },
  { id: 'tamano', label: 'Tamaño', icon: <CaseSensitive size={17} /> },
  { id: 'posicion', label: 'Posición y rotación', icon: <Move size={17} /> },
  { id: 'opacidad', label: 'Transparencia', icon: <Droplet size={17} /> },
];

const IMAGE_PROPS: PropItem[] = [
  { id: 'opacidad', label: 'Transparencia', icon: <Droplet size={17} /> },
  { id: 'giro', label: 'Giro', icon: <RotateCw size={17} /> },
  { id: 'tamano', label: 'Tamaño', icon: <Maximize size={17} /> },
  { id: 'posicion', label: 'Posición', icon: <Move size={17} /> },
  { id: 'voltear', label: 'Voltear', icon: <FlipHorizontal size={17} /> },
];

function ColorField({
  label,
  value,
  onChange,
  ariaLabel,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
}) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <span className="color-wrap">
        <input
          type="color"
          className="color-input"
          value={isHexColor(value) ? value : '#ffffff'}
          onChange={(event) => onChange(event.target.value)}
          aria-label={ariaLabel}
        />
        <input
          type="text"
          className={`hex-input${isHexColor(value) ? '' : ' is-invalid'}`}
          value={value}
          spellCheck={false}
          onChange={(event) => onChange(event.target.value)}
          aria-label={`${label} hexadecimal`}
        />
      </span>
    </label>
  );
}

function StyleToggles({
  family,
  bold,
  italic,
  onChange,
}: {
  family: TextLayer['fontFamily'];
  bold: boolean;
  italic: boolean;
  onChange: (patch: { bold?: boolean; italic?: boolean }) => void;
}) {
  const supportsBold = fontSupportsBold(family);
  const supportsItalic = fontSupportsItalic(family);
  return (
    <div className="control-block">
      <span className="field-label">Estilo</span>
      <div className="style-row">
        <button
          type="button"
          className={`icon-toggle${bold ? ' is-active' : ''}`}
          aria-pressed={bold}
          aria-label="Negrita"
          disabled={!supportsBold}
          title={supportsBold ? 'Negrita' : 'Esta familia no tiene negrita real.'}
          onClick={() => onChange({ bold: !bold })}
        >
          <Bold size={16} />
        </button>
        <button
          type="button"
          className={`icon-toggle${italic ? ' is-active' : ''}`}
          aria-pressed={italic}
          aria-label="Cursiva"
          disabled={!supportsItalic}
          title={supportsItalic ? 'Cursiva' : 'Esta familia no tiene cursiva real.'}
          onClick={() => onChange({ italic: !italic })}
        >
          <Italic size={16} />
        </button>
      </div>
    </div>
  );
}

export interface ElementPropertiesProps {
  config: AppConfig;
  selectedId: string | null;
  onPatchTemplate: (patch: Partial<TextTemplate>) => void;
  onPatchTextLayer: (id: string, patch: Partial<TextLayer>) => void;
  onPatchImageLayer: (id: string, patch: Partial<ImageLayer>) => void;
  onRemoveLayer: (id: string) => void;
  onResetTemplate: () => void;
}

/**
 * Floating icon rail drawn over the card. It only exists while an element is
 * selected and each icon opens the control of that single property.
 */
export function ElementProperties({
  config,
  selectedId,
  onPatchTemplate,
  onPatchTextLayer,
  onPatchImageLayer,
  onRemoveLayer,
  onResetTemplate,
}: ElementPropertiesProps) {
  const textLayer =
    config.extraTexts.find((layer) => layer.id === selectedId) ?? null;
  const imageLayer =
    config.extraImages.find((layer) => layer.id === selectedId) ?? null;
  const isName = selectedId === NAME_ELEMENT_ID;
  const isImage = imageLayer !== null;
  const rail = isImage ? IMAGE_PROPS : TEXT_PROPS;
  const [activeProp, setActiveProp] = useState<PropId>(
    isImage ? 'opacidad' : 'fuente',
  );
  const [open, setOpen] = useState(true);
  const imageRef = useRef(isImage);
  imageRef.current = isImage;

  // Selecting an element only reveals the icon rail; the popup stays closed
  // until the user clicks the icon of the property they want to edit.
  useEffect(() => {
    setActiveProp(imageRef.current ? 'opacidad' : 'fuente');
    setOpen(false);
  }, [selectedId]);

  if (!selectedId) return null;
  if (!isName && !textLayer && !imageLayer) return null;

  const activeId: PropId = rail.some((item) => item.id === activeProp)
    ? activeProp
    : rail[0].id;
  const activeLabel =
    rail.find((item) => item.id === activeId)?.label ?? 'Propiedades';
  const template = config.template;

  function renderControl() {
    if (isImage && imageLayer) {
      if (activeId === 'opacidad') {
        return (
          <RangeField
            label="Transparencia"
            value={Math.round(imageLayer.opacity * 100)}
            onChange={(value) =>
              onPatchImageLayer(imageLayer.id, { opacity: value / 100 })
            }
            min={0}
            max={100}
            step={5}
          />
        );
      }
      if (activeId === 'giro') {
        return (
          <NumberField
            label="Rotación"
            value={imageLayer.rotationDeg}
            onChange={(value) =>
              onPatchImageLayer(imageLayer.id, { rotationDeg: value })
            }
            step={1}
            unit="°"
          />
        );
      }
      if (activeId === 'tamano') {
        return (
          <div className="two-col">
            <NumberField
              label="Ancho"
              value={imageLayer.widthMm}
              onChange={(value) =>
                onPatchImageLayer(imageLayer.id, { widthMm: value })
              }
              min={1}
              max={1000}
              unit="mm"
            />
            <NumberField
              label="Alto"
              value={imageLayer.heightMm}
              onChange={(value) =>
                onPatchImageLayer(imageLayer.id, { heightMm: value })
              }
              min={1}
              max={1000}
              unit="mm"
            />
          </div>
        );
      }
      if (activeId === 'voltear') {
        return (
          <div className="button-grid">
            <button
              type="button"
              className={`btn btn-sm ${
                imageLayer.flipX ? 'btn-primary' : 'btn-secondary'
              }`}
              aria-pressed={imageLayer.flipX}
              onClick={() =>
                onPatchImageLayer(imageLayer.id, { flipX: !imageLayer.flipX })
              }
            >
              <FlipHorizontal size={14} /> Voltear H
            </button>
            <button
              type="button"
              className={`btn btn-sm ${
                imageLayer.flipY ? 'btn-primary' : 'btn-secondary'
              }`}
              aria-pressed={imageLayer.flipY}
              onClick={() =>
                onPatchImageLayer(imageLayer.id, { flipY: !imageLayer.flipY })
              }
            >
              <FlipVertical size={14} /> Voltear V
            </button>
          </div>
        );
      }
      return (
        <div className="two-col">
          <NumberField
            label="Posición X"
            value={imageLayer.xMm}
            onChange={(value) =>
              onPatchImageLayer(imageLayer.id, { xMm: value })
            }
            step={0.5}
            unit="mm"
          />
          <NumberField
            label="Posición Y"
            value={imageLayer.yMm}
            onChange={(value) =>
              onPatchImageLayer(imageLayer.id, { yMm: value })
            }
            step={0.5}
            unit="mm"
          />
        </div>
      );
    }

    if (activeId === 'contenido') {
      return textLayer ? (
        <TextField
          label="Contenido"
          value={textLayer.text}
          onChange={(text) => onPatchTextLayer(textLayer.id, { text })}
          placeholder="Texto decorativo"
          maxLength={200}
        />
      ) : (
        <p className="field-hint">
          El nombre cambia en cada tarjeta desde la lista de nombres.
        </p>
      );
    }

    if (activeId === 'fuente') {
      return textLayer ? (
        <>
          <FontPicker
            value={textLayer.fontFamily}
            onChange={(family) => {
              const nextBold = fontSupportsBold(family);
              const nextItalic = fontSupportsItalic(family);
              onPatchTextLayer(textLayer.id, {
                fontFamily: family,
                bold: nextBold ? textLayer.bold : false,
                italic: nextItalic ? textLayer.italic : false,
              });
            }}
          />
          <StyleToggles
            family={textLayer.fontFamily}
            bold={textLayer.bold}
            italic={textLayer.italic}
            onChange={(patch) => onPatchTextLayer(textLayer.id, patch)}
          />
        </>
      ) : (
        <>
          <FontPicker
            value={template.family}
            onChange={(family) => {
              const nextBold = fontSupportsBold(family);
              const nextItalic = fontSupportsItalic(family);
              onPatchTemplate({
                family,
                bold: nextBold ? template.bold : false,
                italic: nextItalic ? template.italic : false,
              });
            }}
          />
          <StyleToggles
            family={template.family}
            bold={template.bold}
            italic={template.italic}
            onChange={(patch) => onPatchTemplate(patch)}
          />
        </>
      );
    }

    if (activeId === 'color') {
      return textLayer ? (
        <ColorField
          label="Color"
          value={textLayer.color}
          onChange={(color) => onPatchTextLayer(textLayer.id, { color })}
          ariaLabel="Color del texto de la capa"
        />
      ) : (
        <ColorField
          label="Color"
          value={template.color}
          onChange={(color) => onPatchTemplate({ color })}
          ariaLabel="Color del texto"
        />
      );
    }

    if (activeId === 'tamano') {
      return textLayer ? (
        <NumberField
          label="Tamaño"
          value={textLayer.fontSizePt}
          onChange={(value) =>
            onPatchTextLayer(textLayer.id, { fontSizePt: value })
          }
          min={1}
          max={500}
          step={0.5}
          unit="pt"
        />
      ) : (
        <NumberField
          label="Tamaño"
          value={template.fontSizePt}
          onChange={(value) => onPatchTemplate({ fontSizePt: value })}
          min={1}
          max={500}
          step={0.5}
          unit="pt"
        />
      );
    }

    if (activeId === 'opacidad') {
      return textLayer ? (
        <RangeField
          label="Transparencia"
          value={Math.round(textLayer.opacity * 100)}
          onChange={(value) =>
            onPatchTextLayer(textLayer.id, { opacity: value / 100 })
          }
          min={0}
          max={100}
          step={5}
        />
      ) : (
        <RangeField
          label="Transparencia"
          value={Math.round(template.opacity * 100)}
          onChange={(value) => onPatchTemplate({ opacity: value / 100 })}
          min={0}
          max={100}
          step={5}
        />
      );
    }

    return textLayer ? (
      <>
        <div className="two-col">
          <NumberField
            label="Posición X"
            value={textLayer.xMm}
            onChange={(value) => onPatchTextLayer(textLayer.id, { xMm: value })}
            step={0.5}
            unit="mm"
          />
          <NumberField
            label="Posición Y"
            value={textLayer.yMm}
            onChange={(value) => onPatchTextLayer(textLayer.id, { yMm: value })}
            step={0.5}
            unit="mm"
          />
        </div>
        <NumberField
          label="Rotación"
          value={textLayer.rotationDeg}
          onChange={(value) =>
            onPatchTextLayer(textLayer.id, { rotationDeg: value })
          }
          step={1}
          unit="°"
        />
      </>
    ) : (
      <>
        <div className="two-col">
          <NumberField
            label="Posición X"
            value={template.xMm}
            onChange={(value) => onPatchTemplate({ xMm: value })}
            step={0.5}
            unit="mm"
          />
          <NumberField
            label="Posición Y"
            value={template.yMm}
            onChange={(value) => onPatchTemplate({ yMm: value })}
            step={0.5}
            unit="mm"
          />
        </div>
        <NumberField
          label="Rotación"
          value={template.rotationDeg}
          onChange={(value) => onPatchTemplate({ rotationDeg: value })}
          step={1}
          unit="°"
        />
      </>
    );
  }

  return (
    <div className="card-props">
      <div
        className="card-prop-rail"
        role="toolbar"
        aria-label="Propiedades del elemento"
      >
        {rail.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`card-prop-btn${
              open && activeId === item.id ? ' is-active' : ''
            }`}
            aria-pressed={open && activeId === item.id}
            aria-label={item.label}
            title={item.label}
            onClick={() => {
              if (activeId === item.id) {
                setOpen((current) => !current);
                return;
              }
              setActiveProp(item.id);
              setOpen(true);
            }}
          >
            {item.icon}
          </button>
        ))}
        <span className="card-prop-divider" />
        <button
          type="button"
          className="card-prop-btn is-danger"
          aria-label={isImage ? 'Quitar esta imagen' : 'Quitar este texto'}
          title={isImage ? 'Quitar esta imagen' : 'Quitar este texto'}
          onClick={() => {
            if (isImage && imageLayer) onRemoveLayer(imageLayer.id);
            else if (textLayer) onRemoveLayer(textLayer.id);
            else onResetTemplate();
          }}
        >
          <Trash2 size={16} />
        </button>
      </div>

      {open ? (
        <div className="card-prop-pop" role="group" aria-label={activeLabel}>
          <header className="card-prop-pop-head">
            <span>{activeLabel}</span>
            <button
              type="button"
              className="card-prop-close"
              aria-label="Cerrar propiedad"
              title="Cerrar propiedad"
              onClick={() => setOpen(false)}
            >
              <X size={13} />
            </button>
          </header>
          <div className="card-prop-body">{renderControl()}</div>
        </div>
      ) : null}
    </div>
  );
}
