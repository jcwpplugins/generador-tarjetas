import { useRef, useState } from 'react';
import {
  AlignCenter,
  AlignVerticalJustifyCenter,
  Bold,
  CaseSensitive,
  ChevronLeft,
  ChevronRight,
  Download,
  FlipHorizontal,
  FlipVertical,
  Image as ImageIcon,
  Italic,
  Loader2,
  Move,
  Palette,
  Plus,
  RefreshCw,
  Ruler,
  Scissors,
  Settings2,
  Sparkles,
  Trash2,
  Type,
  UploadCloud,
  Users,
} from 'lucide-react';
import type {
  AppConfig,
  CardBackground,
  CardSize,
  FontMetrics,
  ImageLayer,
  PreparedDocument,
  PrintSettings,
  TextLayer,
  TextTemplate,
} from '../domain/types';
import { parseNames } from '../domain/names';
import {
  fontSupportsBold,
  fontSupportsItalic,
  isHexColor,
} from '../domain/typography';
import { formatBytes } from '../lib/image';
import { FontPicker } from './FontPicker';
import {
  Collapsible,
  IssueList,
  NumberField,
  Section,
  Segmented,
  TextField,
  Toggle,
} from './ui';

const CARD_PRESETS: { label: string; widthMm: number; heightMm: number }[] = [
  { label: '50 × 70', widthMm: 50, heightMm: 70 },
  { label: '100 × 100', widthMm: 100, heightMm: 100 },
  { label: '85 × 55', widthMm: 85, heightMm: 55 },
  { label: '50 × 50', widthMm: 50, heightMm: 50 },
];

const COLOR_SWATCHES = [
  '#ffffff',
  '#0f172a',
  '#e0c270',
  '#ef4444',
  '#f97316',
  '#22c55e',
  '#3b82f6',
  '#a855f7',
];

export type StepId = 'fondo' | 'hoja' | 'textos' | 'exportar';

const STEPS: { id: StepId; label: string; hint: string }[] = [
  { id: 'fondo', label: 'Fondo', hint: 'Imagen o color de la tarjeta' },
  { id: 'hoja', label: 'Tamaño y hoja', hint: 'Medidas y distribución A4' },
  { id: 'textos', label: 'Textos', hint: 'Nombre y capas heredadas' },
  { id: 'exportar', label: 'Exportar', hint: 'Revisión y PDF final' },
];

export const NAME_ELEMENT_ID = 'name';

export interface SidebarProps {
  config: AppConfig;
  prepared: PreparedDocument;
  metrics: FontMetrics | null;
  imageLoading: boolean;
  imageError: string | null;
  sampleLoading: boolean;
  selectedId: string | null;
  exporting: boolean;
  step: StepId;
  onStepChange: (step: StepId) => void;
  onSelect: (id: string | null) => void;
  onPickFile: (file: File) => void;
  onLoadSample: () => void;
  onRemoveImage: () => void;
  onAddText: () => void;
  onAddImage: (file: File) => void;
  onRemoveLayer: (id: string) => void;
  onPatchConfig: (patch: Partial<AppConfig>) => void;
  onPatchCard: (patch: Partial<CardSize>) => void;
  onPatchPrint: (patch: Partial<PrintSettings>) => void;
  onPatchTemplate: (patch: Partial<TextTemplate>) => void;
  onPatchTextLayer: (id: string, patch: Partial<TextLayer>) => void;
  onPatchImageLayer: (id: string, patch: Partial<ImageLayer>) => void;
  onPatchBackground: (patch: Partial<CardBackground>) => void;
  onResetTemplate: () => void;
  onResetConfig: () => void;
  onExport: () => void;
}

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
          title={
            supportsBold
              ? 'Negrita'
              : 'Esta familia solo incluye un peso; no tiene negrita real.'
          }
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
          title={
            supportsItalic
              ? 'Cursiva'
              : 'Esta familia no incluye una variante cursiva real.'
          }
          onClick={() => onChange({ italic: !italic })}
        >
          <Italic size={16} />
        </button>
        <span className="style-divider" />
        <span className="mini-label">
          <Palette size={13} />
          {bold || italic
            ? [bold ? 'Negrita' : '', italic ? 'Cursiva' : '']
                .filter(Boolean)
                .join(' · ')
            : 'Regular'}
        </span>
      </div>
      {!supportsBold || !supportsItalic ? (
        <span className="field-hint">
          {[!supportsBold ? 'sin negrita' : '', !supportsItalic ? 'sin cursiva' : '']
            .filter(Boolean)
            .join(' · ')}{' '}
          — el PDF dibuja exactamente la variante que ves.
        </span>
      ) : null}
    </div>
  );
}

export function Sidebar({
  config,
  prepared,
  metrics,
  imageLoading,
  imageError,
  sampleLoading,
  selectedId,
  exporting,
  step,
  onStepChange,
  onSelect,
  onPickFile,
  onLoadSample,
  onRemoveImage,
  onAddText,
  onAddImage,
  onRemoveLayer,
  onPatchConfig,
  onPatchCard,
  onPatchPrint,
  onPatchTemplate,
  onPatchTextLayer,
  onPatchImageLayer,
  onPatchBackground,
  onResetTemplate,
  onResetConfig,
  onExport,
}: SidebarProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const layerImageRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const parsed = parseNames(config.namesText);
  const template = config.template;
  const relaxedIssues = prepared.issues.filter((entry) =>
    entry.code.startsWith('margin-relaxed'),
  );
  const stepIndex = STEPS.findIndex((entry) => entry.id === step);
  const sample = prepared.names[0] ?? 'María';

  const selectedTextLayer =
    config.extraTexts.find((layer) => layer.id === selectedId) ?? null;
  const selectedImageLayer =
    config.extraImages.find((layer) => layer.id === selectedId) ?? null;

  function openPicker() {
    inputRef.current?.click();
  }

  function goTo(index: number) {
    const next = STEPS[Math.min(Math.max(index, 0), STEPS.length - 1)];
    if (next) onStepChange(next.id);
  }

  return (
    <aside className="sidebar" aria-label="Configuración del documento">
      <div className="sidebar-scroll">
        <nav className="step-nav" aria-label="Pasos de configuración">
          {STEPS.map((entry, index) => (
            <button
              key={entry.id}
              type="button"
              className={`step-chip${step === entry.id ? ' is-active' : ''}${
                index < stepIndex ? ' is-done' : ''
              }`}
              aria-current={step === entry.id ? 'step' : undefined}
              onClick={() => onStepChange(entry.id)}
              title={entry.hint}
            >
              <span className="step-chip-num">{index + 1}</span>
              <span className="step-chip-label">{entry.label}</span>
            </button>
          ))}
        </nav>

        {step === 'fondo' ? (
          <Section
            step="01"
            title="Fondo de la tarjeta"
            hint="Se aplica a todas las tarjetas y al PDF."
            icon={<ImageIcon size={16} />}
            action={
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={onLoadSample}
              >
                <Sparkles size={14} /> Ejemplo
              </button>
            }
          >
            <div className="field-block">
              <span className="field-label">Tipo de fondo</span>
              <Segmented
                ariaLabel="Tipo de fondo de la tarjeta"
                value={config.cardBackground.kind}
                onChange={(value) => onPatchBackground({ kind: value })}
                options={[
                  { value: 'image', label: 'Imagen' },
                  { value: 'color', label: 'Color sólido' },
                ]}
              />
            </div>

            {config.cardBackground.kind === 'image' ? (
              <>
                <input
                  ref={inputRef}
                  type="file"
                  accept="image/png,image/jpeg,.png,.jpg,.jpeg"
                  className="visually-hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) onPickFile(file);
                    event.target.value = '';
                  }}
                />
                <div
                  className={`image-card${dragOver ? ' is-drag-over' : ''}${imageError ? ' has-error' : ''}`}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(event) => {
                    event.preventDefault();
                    setDragOver(false);
                    const file = event.dataTransfer.files?.[0];
                    if (file) onPickFile(file);
                  }}
                >
                  <button
                    type="button"
                    className="image-thumb"
                    onClick={openPicker}
                    aria-label={
                      config.image
                        ? 'Cambiar imagen de fondo'
                        : 'Seleccionar imagen de fondo'
                    }
                  >
                    {config.image ? (
                      <img src={config.image.dataUrl} alt="" />
                    ) : (
                      <ImageIcon size={28} />
                    )}
                    {imageLoading ? (
                      <span className="image-loading">
                        <Loader2 size={20} className="spin" />
                      </span>
                    ) : null}
                  </button>
                  <div className="image-meta">
                    <span className="image-name">
                      {config.image?.fileName ?? 'Sin imagen seleccionada'}
                    </span>
                    {config.image ? (
                      <span className="image-sub">
                        {config.image.widthPx} × {config.image.heightPx} px ·{' '}
                        {formatBytes(config.image.sizeBytes)} ·{' '}
                        {config.image.mimeType === 'image/png' ? 'PNG' : 'JPG'}
                      </span>
                    ) : (
                      <span className="image-sub">PNG, JPG o JPEG</span>
                    )}
                    <div className="image-actions">
                      <button type="button" className="text-btn" onClick={openPicker}>
                        <UploadCloud size={13} />
                        {config.image ? 'Cambiar' : 'Seleccionar'}
                      </button>
                      {config.image ? (
                        <button
                          type="button"
                          className="text-btn text-btn-danger"
                          onClick={onRemoveImage}
                        >
                          <Trash2 size={13} /> Quitar
                        </button>
                      ) : null}
                      {sampleLoading ? (
                        <span className="sample-loading">
                          <Loader2 size={12} className="spin" /> Cargando ejemplo...
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>
                <p className="drop-hint">
                  Arrastra un archivo aquí o pulsa la miniatura. Los nombres y el
                  estilo se conservan al cambiar la imagen.
                </p>
                {imageError ? <div className="inline-error">{imageError}</div> : null}

                <div className="field-block">
                  <span className="field-label">Ajuste de la imagen</span>
                  <Segmented
                    ariaLabel="Ajuste de la imagen de fondo"
                    value={config.fitMode}
                    onChange={(value) => onPatchConfig({ fitMode: value })}
                    options={[
                      {
                        value: 'cover',
                        label: 'Cubrir',
                        title: 'Rellena la tarjeta, recortando si es necesario',
                      },
                      {
                        value: 'contain',
                        label: 'Contener',
                        title: 'Muestra la imagen completa sin recortar',
                      },
                    ]}
                  />
                  <span className="field-hint">
                    {config.fitMode === 'cover'
                      ? 'La imagen rellena la tarjeta y se recorta por los lados si hace falta.'
                      : 'La imagen completa cabe dentro de la tarjeta; pueden quedar franjas blancas.'}
                  </span>
                </div>
              </>
            ) : (
              <>
                <ColorField
                  label="Color de fondo"
                  value={config.cardBackground.colorHex}
                  onChange={(colorHex) => onPatchBackground({ colorHex })}
                  ariaLabel="Color de fondo"
                />
                <div className="swatch-row" aria-label="Colores sugeridos">
                  {COLOR_SWATCHES.map((swatch) => (
                    <button
                      key={swatch}
                      type="button"
                      className={`swatch${
                        config.cardBackground.colorHex.toLowerCase() === swatch
                          ? ' is-active'
                          : ''
                      }`}
                      style={{ background: swatch }}
                      aria-label={`Usar color ${swatch}`}
                      onClick={() => onPatchBackground({ colorHex: swatch })}
                    />
                  ))}
                </div>
                <p className="field-hint">
                  Con un color sólido no necesitas subir una imagen para exportar.
                </p>
              </>
            )}
          </Section>
        ) : null}

        {step === 'hoja' ? (
          <Section
            step="02"
            title="Tamaño y hoja"
            hint="Dimensiones reales de la tarjeta y distribución en A4."
            icon={<Ruler size={16} />}
          >
            <div className="two-col">
              <NumberField
                label="Ancho (W)"
                value={config.card.widthMm}
                onChange={(value) => onPatchCard({ widthMm: value })}
                min={1}
                max={600}
                unit="mm"
              />
              <NumberField
                label="Alto (H)"
                value={config.card.heightMm}
                onChange={(value) => onPatchCard({ heightMm: value })}
                min={1}
                max={600}
                unit="mm"
              />
            </div>
            <div className="preset-row">
              <span className="preset-label">Presets</span>
              {CARD_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  className={`preset${
                    config.card.widthMm === preset.widthMm &&
                    config.card.heightMm === preset.heightMm
                      ? ' is-active'
                      : ''
                  }`}
                  onClick={() =>
                    onPatchCard({
                      widthMm: preset.widthMm,
                      heightMm: preset.heightMm,
                    })
                  }
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="field-block">
              <span className="field-label">Orientación</span>
              <Segmented
                ariaLabel="Orientación del papel"
                value={config.print.orientation}
                onChange={(value) => onPatchPrint({ orientation: value })}
                options={[
                  { value: 'portrait', label: 'Vertical' },
                  { value: 'landscape', label: 'Horizontal' },
                ]}
              />
            </div>

            <Collapsible
              title="Avanzado"
              hint="Márgenes, separación y líneas de corte."
              icon={<Settings2 size={14} />}
            >
              <div className="two-col">
                <NumberField
                  label="Margen"
                  value={config.print.marginMm}
                  onChange={(value) => onPatchPrint({ marginMm: value })}
                  min={0}
                  max={100}
                  unit="mm"
                />
                <div />
                <NumberField
                  label="Separación X"
                  value={config.print.gapXMm}
                  onChange={(value) => onPatchPrint({ gapXMm: value })}
                  min={0}
                  max={100}
                  unit="mm"
                />
                <NumberField
                  label="Separación Y"
                  value={config.print.gapYMm}
                  onChange={(value) => onPatchPrint({ gapYMm: value })}
                  min={0}
                  max={100}
                  unit="mm"
                />
              </div>
              <div className="switch-stack">
                <Toggle
                  label="Centrar la cuadrícula"
                  description="Distribuye el espacio libre a ambos lados."
                  checked={config.print.centerGrid}
                  onChange={(checked) => onPatchPrint({ centerGrid: checked })}
                />
                <Toggle
                  label="Líneas de corte"
                  description="Marca el borde de cada tarjeta en el PDF."
                  checked={config.print.cutLines}
                  onChange={(checked) => onPatchPrint({ cutLines: checked })}
                />
              </div>
              {relaxedIssues.length > 0 ? (
                <div className="inline-warning">
                  <Scissors size={14} />
                  <span>{relaxedIssues[0].message}</span>
                </div>
              ) : null}
            </Collapsible>
          </Section>
        ) : null}

        {step === 'textos' ? (
          <>
            <Section
              step="03"
              title="Elementos de la tarjeta"
              hint="Selecciona un elemento para editar solo sus opciones."
              icon={<Type size={16} />}
            >
              <div
                className="element-list"
                role="list"
                aria-label="Elementos de la tarjeta"
              >
                <div className="element-row-wrap">
                  <button
                    type="button"
                    role="listitem"
                    className={`element-row${
                      selectedId === NAME_ELEMENT_ID ? ' is-selected' : ''
                    }`}
                    onClick={() => onSelect(NAME_ELEMENT_ID)}
                  >
                    <Users size={14} />
                    <span className="element-name">Nombre</span>
                    <span className="element-meta">{sample}</span>
                  </button>
                </div>
                {config.extraTexts.map((layer) => (
                  <div className="element-row-wrap" key={layer.id}>
                    <button
                      type="button"
                      role="listitem"
                      className={`element-row${
                        selectedId === layer.id ? ' is-selected' : ''
                      }`}
                      onClick={() => onSelect(layer.id)}
                    >
                      <Type size={14} />
                      <span className="element-name">Texto</span>
                      <span className="element-meta">
                        {layer.text.trim() || 'vacío'}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="element-remove"
                      aria-label={`Quitar texto ${layer.text || 'vacío'}`}
                      onClick={() => onRemoveLayer(layer.id)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
                {config.extraImages.map((layer, index) => (
                  <div className="element-row-wrap" key={layer.id}>
                    <button
                      type="button"
                      role="listitem"
                      className={`element-row${
                        selectedId === layer.id ? ' is-selected' : ''
                      }`}
                      onClick={() => onSelect(layer.id)}
                    >
                      <ImageIcon size={14} />
                      <span className="element-name">Imagen {index + 1}</span>
                      <span className="element-meta">
                        {Math.round(layer.widthMm)} × {Math.round(layer.heightMm)} mm
                      </span>
                    </button>
                    <button
                      type="button"
                      className="element-remove"
                      aria-label={`Quitar imagen ${index + 1}`}
                      onClick={() => onRemoveLayer(layer.id)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
              <div className="element-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={onAddText}
                >
                  <Plus size={14} /> Añadir texto
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => layerImageRef.current?.click()}
                >
                  <ImageIcon size={14} /> Añadir imagen
                </button>
                <input
                  ref={layerImageRef}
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
            </Section>

            <Section
              title="Opciones del elemento"
              hint="Solo se muestran los ajustes del elemento seleccionado."
              icon={<Move size={16} />}
            >
              {selectedId === NAME_ELEMENT_ID ? (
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
                  <div className="two-col">
                    <NumberField
                      label="Tamaño"
                      value={template.fontSizePt}
                      onChange={(value) => onPatchTemplate({ fontSizePt: value })}
                      min={1}
                      max={500}
                      step={0.5}
                      unit="pt"
                    />
                    <ColorField
                      label="Color"
                      value={template.color}
                      onChange={(color) => onPatchTemplate({ color })}
                      ariaLabel="Color del texto"
                    />
                  </div>
                  <StyleToggles
                    family={template.family}
                    bold={template.bold}
                    italic={template.italic}
                    onChange={(patch) => onPatchTemplate(patch)}
                  />
                  <NumberField
                    label="Transparencia"
                    value={Math.round(template.opacity * 100)}
                    onChange={(value) =>
                      onPatchTemplate({ opacity: value / 100 })
                    }
                    min={0}
                    max={100}
                    step={5}
                    unit="%"
                  />
                  <Collapsible
                    title="Posición y rotación"
                    hint="Coordenadas en mm desde la esquina superior izquierda."
                    icon={<Move size={14} />}
                  >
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
                    <div className="button-grid">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() =>
                          onPatchTemplate({ xMm: config.card.widthMm / 2 })
                        }
                      >
                        <AlignCenter size={14} /> Centrar H
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() =>
                          onPatchTemplate({ yMm: config.card.heightMm / 2 })
                        }
                      >
                        <AlignVerticalJustifyCenter size={14} /> Centrar V
                      </button>
                    </div>
                  </Collapsible>
                  <button
                    type="button"
                    className="btn btn-ghost btn-block"
                    onClick={onResetTemplate}
                  >
                    <RefreshCw size={14} /> Restablecer estilo y posición
                  </button>
                </>
              ) : selectedTextLayer ? (
                <>
                  <TextField
                    label="Contenido"
                    value={selectedTextLayer.text}
                    onChange={(text) =>
                      onPatchTextLayer(selectedTextLayer.id, { text })
                    }
                    placeholder="Texto decorativo"
                    maxLength={200}
                  />
                  <FontPicker
                    value={selectedTextLayer.fontFamily}
                    onChange={(family) => {
                      const nextBold = fontSupportsBold(family);
                      const nextItalic = fontSupportsItalic(family);
                      onPatchTextLayer(selectedTextLayer.id, {
                        fontFamily: family,
                        bold: nextBold ? selectedTextLayer.bold : false,
                        italic: nextItalic ? selectedTextLayer.italic : false,
                      });
                    }}
                  />
                  <div className="two-col">
                    <NumberField
                      label="Tamaño"
                      value={selectedTextLayer.fontSizePt}
                      onChange={(value) =>
                        onPatchTextLayer(selectedTextLayer.id, {
                          fontSizePt: value,
                        })
                      }
                      min={1}
                      max={500}
                      step={0.5}
                      unit="pt"
                    />
                    <ColorField
                      label="Color"
                      value={selectedTextLayer.color}
                      onChange={(color) =>
                        onPatchTextLayer(selectedTextLayer.id, { color })
                      }
                      ariaLabel="Color del texto de la capa"
                    />
                  </div>
                  <StyleToggles
                    family={selectedTextLayer.fontFamily}
                    bold={selectedTextLayer.bold}
                    italic={selectedTextLayer.italic}
                    onChange={(patch) =>
                      onPatchTextLayer(selectedTextLayer.id, patch)
                    }
                  />
                  <NumberField
                    label="Transparencia"
                    value={Math.round(selectedTextLayer.opacity * 100)}
                    onChange={(value) =>
                      onPatchTextLayer(selectedTextLayer.id, {
                        opacity: value / 100,
                      })
                    }
                    min={0}
                    max={100}
                    step={5}
                    unit="%"
                  />
                  <Collapsible
                    title="Posición y rotación"
                    hint="La coordenada Y es la línea base del texto."
                    icon={<Move size={14} />}
                  >
                    <div className="two-col">
                      <NumberField
                        label="Posición X"
                        value={selectedTextLayer.xMm}
                        onChange={(value) =>
                          onPatchTextLayer(selectedTextLayer.id, { xMm: value })
                        }
                        step={0.5}
                        unit="mm"
                      />
                      <NumberField
                        label="Posición Y"
                        value={selectedTextLayer.yMm}
                        onChange={(value) =>
                          onPatchTextLayer(selectedTextLayer.id, { yMm: value })
                        }
                        step={0.5}
                        unit="mm"
                      />
                    </div>
                    <NumberField
                      label="Rotación"
                      value={selectedTextLayer.rotationDeg}
                      onChange={(value) =>
                        onPatchTextLayer(selectedTextLayer.id, {
                          rotationDeg: value,
                        })
                      }
                      step={1}
                      unit="°"
                    />
                  </Collapsible>
                  <button
                    type="button"
                    className="btn btn-ghost btn-block text-btn-danger"
                    onClick={() => onRemoveLayer(selectedTextLayer.id)}
                  >
                    <Trash2 size={14} /> Quitar este texto
                  </button>
                </>
              ) : selectedImageLayer ? (
                <>
                  <div className="image-card">
                    <span className="image-thumb">
                      <img src={selectedImageLayer.dataUrl} alt="" />
                    </span>
                    <div className="image-meta">
                      <span className="image-name">Imagen decorativa</span>
                      <span className="image-sub">
                        {selectedImageLayer.mimeType === 'image/png'
                          ? 'PNG'
                          : 'JPG'}{' '}
                        · se repite en todas las tarjetas
                      </span>
                      <div className="image-actions">
                        <button
                          type="button"
                          className="text-btn"
                          onClick={() => layerImageRef.current?.click()}
                        >
                          <UploadCloud size={13} /> Sustituir
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="two-col">
                    <NumberField
                      label="Ancho"
                      value={selectedImageLayer.widthMm}
                      onChange={(value) =>
                        onPatchImageLayer(selectedImageLayer.id, {
                          widthMm: value,
                        })
                      }
                      min={1}
                      max={1000}
                      unit="mm"
                    />
                    <NumberField
                      label="Alto"
                      value={selectedImageLayer.heightMm}
                      onChange={(value) =>
                        onPatchImageLayer(selectedImageLayer.id, {
                          heightMm: value,
                        })
                      }
                      min={1}
                      max={1000}
                      unit="mm"
                    />
                  </div>
                  <div className="button-grid">
                    <button
                      type="button"
                      className={`btn btn-sm ${
                        selectedImageLayer.flipX ? 'btn-primary' : 'btn-secondary'
                      }`}
                      aria-pressed={selectedImageLayer.flipX}
                      onClick={() =>
                        onPatchImageLayer(selectedImageLayer.id, {
                          flipX: !selectedImageLayer.flipX,
                        })
                      }
                    >
                      <FlipHorizontal size={14} /> Voltear H
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${
                        selectedImageLayer.flipY ? 'btn-primary' : 'btn-secondary'
                      }`}
                      aria-pressed={selectedImageLayer.flipY}
                      onClick={() =>
                        onPatchImageLayer(selectedImageLayer.id, {
                          flipY: !selectedImageLayer.flipY,
                        })
                      }
                    >
                      <FlipVertical size={14} /> Voltear V
                    </button>
                  </div>
                  <NumberField
                    label="Transparencia"
                    value={Math.round(selectedImageLayer.opacity * 100)}
                    onChange={(value) =>
                      onPatchImageLayer(selectedImageLayer.id, {
                        opacity: value / 100,
                      })
                    }
                    min={0}
                    max={100}
                    step={5}
                    unit="%"
                  />
                  <Collapsible
                    title="Posición y rotación"
                    hint="Coordenadas en mm desde la esquina superior izquierda."
                    icon={<Move size={14} />}
                  >
                    <div className="two-col">
                      <NumberField
                        label="Posición X"
                        value={selectedImageLayer.xMm}
                        onChange={(value) =>
                          onPatchImageLayer(selectedImageLayer.id, { xMm: value })
                        }
                        step={0.5}
                        unit="mm"
                      />
                      <NumberField
                        label="Posición Y"
                        value={selectedImageLayer.yMm}
                        onChange={(value) =>
                          onPatchImageLayer(selectedImageLayer.id, { yMm: value })
                        }
                        step={0.5}
                        unit="mm"
                      />
                    </div>
                    <NumberField
                      label="Rotación"
                      value={selectedImageLayer.rotationDeg}
                      onChange={(value) =>
                        onPatchImageLayer(selectedImageLayer.id, {
                          rotationDeg: value,
                        })
                      }
                      step={1}
                      unit="°"
                    />
                  </Collapsible>
                  <button
                    type="button"
                    className="btn btn-ghost btn-block text-btn-danger"
                    onClick={() => onRemoveLayer(selectedImageLayer.id)}
                  >
                    <Trash2 size={14} /> Quitar esta imagen
                  </button>
                </>
              ) : (
                <p className="field-hint">
                  Selecciona el nombre, un texto o una imagen en la tarjeta modelo o
                  en la lista para ver sus opciones.
                </p>
              )}
            </Section>

            <Section
              title="Lista de nombres"
              hint="Un nombre por línea. Las líneas vacías se ignoran."
              icon={<Users size={16} />}
              action={
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => onPatchConfig({ namesText: '' })}
                  disabled={config.namesText.length === 0}
                >
                  Vaciar
                </button>
              }
            >
              <textarea
                className="names-textarea"
                value={config.namesText}
                onChange={(event) =>
                  onPatchConfig({ namesText: event.target.value })
                }
                spellCheck={false}
                rows={9}
                placeholder={'María\nCarlos\nValentina\nSantiago'}
                aria-label="Lista de nombres, uno por línea"
              />
              <div className="names-meta">
                <span className="count-badge">
                  <strong>{prepared.names.length}</strong> nombre
                  {prepared.names.length === 1 ? '' : 's'} válido
                  {prepared.names.length === 1 ? '' : 's'}
                </span>
                {parsed.ignoredLines > 0 ? (
                  <span>
                    {parsed.ignoredLines} línea(s) vacía(s) ignorada(s)
                  </span>
                ) : null}
              </div>
              {prepared.names.length === 0 ? (
                <div className="inline-error">
                  Añade al menos un nombre, uno por línea, para generar las
                  tarjetas.
                </div>
              ) : null}
            </Section>
          </>
        ) : null}

        {step === 'exportar' ? (
          <Section
            step="04"
            title="Revisión y exportación"
            hint="Comprueba el estado antes de descargar el PDF."
            icon={<CaseSensitive size={16} />}
          >
            <IssueList issues={prepared.issues} />
            {metrics === null ? (
              <p className="field-hint">
                Cargando métricas tipográficas para el ajuste preciso...
              </p>
            ) : null}
            <button
              type="button"
              className="btn btn-primary btn-block"
              onClick={onExport}
              disabled={exporting}
            >
              {exporting ? (
                <Loader2 size={16} className="spin" />
              ) : (
                <Download size={16} />
              )}
              {exporting ? 'Generando...' : 'Exportar PDF'}
            </button>
            <p className="field-hint">
              Los ajustes se guardan automáticamente en este navegador.
            </p>
            <button
              type="button"
              className="btn btn-ghost btn-block"
              onClick={onResetConfig}
            >
              <RefreshCw size={14} /> Restablecer configuración guardada
            </button>
          </Section>
        ) : null}

        <div className="step-footer">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => goTo(stepIndex - 1)}
            disabled={stepIndex <= 0}
          >
            <ChevronLeft size={14} /> Anterior
          </button>
          <span className="step-footer-label">
            Paso {stepIndex + 1} de {STEPS.length}
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => goTo(stepIndex + 1)}
            disabled={stepIndex >= STEPS.length - 1}
          >
            Siguiente <ChevronRight size={14} />
          </button>
        </div>
      </div>
    </aside>
  );
}
