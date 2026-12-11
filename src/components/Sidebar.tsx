import { useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  Bold,
  CaseSensitive,
  Image as ImageIcon,
  Italic,
  Loader2,
  Move,
  Palette,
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
  CardSize,
  FontMetrics,
  HorizontalAlign,
  PreparedDocument,
  PrintSettings,
  TextTemplate,
  VerticalAlign,
} from '../domain/types';
import { parseNames } from '../domain/names';
import {
  fontSupportsBold,
  fontSupportsItalic,
  isHexColor,
} from '../domain/typography';
import { formatBytes } from '../lib/image';
import { FontPicker } from './FontPicker';
import { IssueList, NumberField, Section, Segmented, Toggle } from './ui';

const CARD_PRESETS: { label: string; widthMm: number; heightMm: number }[] = [
  { label: '100 × 100', widthMm: 100, heightMm: 100 },
  { label: '85 × 55', widthMm: 85, heightMm: 55 },
  { label: '50 × 50', widthMm: 50, heightMm: 50 },
];

export interface SidebarProps {
  config: AppConfig;
  prepared: PreparedDocument;
  metrics: FontMetrics | null;
  imageLoading: boolean;
  imageError: string | null;
  sampleLoading: boolean;
  onPickFile: (file: File) => void;
  onLoadSample: () => void;
  onRemoveImage: () => void;
  onPatchConfig: (patch: Partial<AppConfig>) => void;
  onPatchCard: (patch: Partial<CardSize>) => void;
  onPatchPrint: (patch: Partial<PrintSettings>) => void;
  onPatchTemplate: (patch: Partial<TextTemplate>) => void;
  onResetTemplate: () => void;
  onResetConfig: () => void;
}

export function Sidebar({
  config,
  prepared,
  metrics,
  imageLoading,
  imageError,
  sampleLoading,
  onPickFile,
  onLoadSample,
  onRemoveImage,
  onPatchConfig,
  onPatchCard,
  onPatchPrint,
  onPatchTemplate,
  onResetTemplate,
  onResetConfig,
}: SidebarProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const parsed = parseNames(config.namesText);
  const template = config.template;
  const supportsBold = fontSupportsBold(template.family);
  const supportsItalic = fontSupportsItalic(template.family);
  // Auto-fit can cap the size the user typed; say so instead of failing silently.
  const resolvedCards = prepared.pages.flat();
  const shrunkCards = resolvedCards.filter(
    (card) => card.text.fontSizePt < template.fontSizePt - 0.01,
  );
  const largestShownPt = resolvedCards.reduce(
    (max, card) => Math.max(max, card.text.fontSizePt),
    0,
  );
  const smallestShownPt = shrunkCards.reduce(
    (min, card) => Math.min(min, card.text.fontSizePt),
    Infinity,
  );
  const fitLimit =
    template.maxWidthMm !== null && Number.isFinite(template.maxWidthMm)
      ? `el ancho máximo (${template.maxWidthMm} mm)`
      : 'la tarjeta';
  const formatPt = (value: number) => `${Math.round(value * 10) / 10} pt`;
  let sizeNotice: string | null = null;
  if (shrunkCards.length > 0 && shrunkCards.length === resolvedCards.length) {
    sizeNotice = `A ${formatPt(template.fontSizePt)} ningún nombre cabe en ${fitLimit}: se muestran a ${formatPt(largestShownPt)} como máximo. Aumenta «Ancho máximo» o desactiva «Ajuste automático».`;
  } else if (shrunkCards.length > 0) {
    sizeNotice = `${shrunkCards.length} de ${resolvedCards.length} nombres se reducen (hasta ${formatPt(smallestShownPt)}) para caber en ${fitLimit}.`;
  }
  const relaxedIssues = prepared.issues.filter((entry) =>
    entry.code.startsWith('margin-relaxed'),
  );

  function openPicker() {
    inputRef.current?.click();
  }

  return (
    <aside className="sidebar" aria-label="Configuración del documento">
      <div className="sidebar-scroll">
        <Section
          step="01"
          title="Diseño de fondo"
          hint="Se aplicará a todas las tarjetas y al PDF."
          action={
            <button type="button" className="btn btn-ghost btn-sm" onClick={onLoadSample}>
              <Sparkles size={14} /> Ejemplo
            </button>
          }
        >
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
              aria-label={config.image ? 'Cambiar imagen de fondo' : 'Seleccionar imagen de fondo'}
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
                    <Loader2 size={12} className="spin" /> Cargando ejemplo…
                  </span>
                ) : null}
              </div>
            </div>
          </div>
          <p className="drop-hint">
            Arrastra un archivo aquí o pulsa la miniatura. Los nombres y el estilo se
            conservan al cambiar la imagen.
          </p>
          {imageError ? <div className="inline-error">{imageError}</div> : null}

          <div className="field-block">
            <span className="field-label">Ajuste de la imagen</span>
            <Segmented
              ariaLabel="Ajuste de la imagen de fondo"
              value={config.fitMode}
              onChange={(value) => onPatchConfig({ fitMode: value })}
              options={[
                { value: 'cover', label: 'Cubrir', title: 'Rellena la tarjeta, recortando si es necesario' },
                { value: 'contain', label: 'Contener', title: 'Muestra la imagen completa sin recortar' },
              ]}
            />
            <span className="field-hint">
              {config.fitMode === 'cover'
                ? 'La imagen rellena la tarjeta y se recorta por los lados si hace falta.'
                : 'La imagen completa cabe dentro de la tarjeta; pueden quedar franjas blancas.'}
            </span>
          </div>
        </Section>

        <Section
          step="02"
          title="Tamaño de la tarjeta"
          hint="Dimensiones físicas reales, en milímetros."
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
                className={`preset${config.card.widthMm === preset.widthMm && config.card.heightMm === preset.heightMm ? ' is-active' : ''}`}
                onClick={() =>
                  onPatchCard({ widthMm: preset.widthMm, heightMm: preset.heightMm })
                }
              >
                {preset.label}
              </button>
            ))}
          </div>
        </Section>

        <Section
          step="03"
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
            onChange={(event) => onPatchConfig({ namesText: event.target.value })}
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
              <span>{parsed.ignoredLines} línea(s) vacía(s) ignorada(s)</span>
            ) : null}
          </div>
        </Section>

        <Section
          step="04"
          title="Impresión"
          hint="Hoja, márgenes y separación de la cuadrícula."
          icon={<Settings2 size={16} />}
        >
          <div className="field-block">
            <span className="field-label">Formato de papel</span>
            <div className="static-input">
              A4 · 210 × 297 mm
              <span className="static-tag">Fijo</span>
            </div>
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
        </Section>

        <Section
          step="05"
          title="Tipografía"
          hint="La primera tarjeta define el estilo de todas."
          icon={<Type size={16} />}
          className="section-fonts"
        >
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
            <label className="field">
              <span className="field-label">Color</span>
              <span className="color-wrap">
                <input
                  type="color"
                  className="color-input"
                  value={isHexColor(template.color) ? template.color : '#ffffff'}
                  onChange={(event) => onPatchTemplate({ color: event.target.value })}
                  aria-label="Color del texto"
                />
                <input
                  type="text"
                  className={`hex-input${isHexColor(template.color) ? '' : ' is-invalid'}`}
                  value={template.color}
                  spellCheck={false}
                  onChange={(event) => onPatchTemplate({ color: event.target.value })}
                  aria-label="Color hexadecimal"
                />
              </span>
            </label>
          </div>
          {sizeNotice ? (
            <p className="field-hint is-warning" role="status">
              {sizeNotice}
            </p>
          ) : null}

          <div className="control-block">
            <span className="field-label">Estilo</span>
            <div className="style-row">
              <button
                type="button"
                className={`icon-toggle${template.bold ? ' is-active' : ''}`}
                aria-pressed={template.bold}
                aria-label="Negrita"
                disabled={!supportsBold}
                title={
                  supportsBold
                    ? 'Negrita'
                    : 'Esta familia solo incluye un peso; no tiene negrita real.'
                }
                onClick={() => onPatchTemplate({ bold: !template.bold })}
              >
                <Bold size={16} />
              </button>
              <button
                type="button"
                className={`icon-toggle${template.italic ? ' is-active' : ''}`}
                aria-pressed={template.italic}
                aria-label="Cursiva"
                disabled={!supportsItalic}
                title={
                  supportsItalic
                    ? 'Cursiva'
                    : 'Esta familia no incluye una variante cursiva real.'
                }
                onClick={() => onPatchTemplate({ italic: !template.italic })}
              >
                <Italic size={16} />
              </button>
              <span className="style-divider" />
              <span className="mini-label">
                <Palette size={13} />
                {template.bold || template.italic
                  ? [template.bold ? 'Negrita' : '', template.italic ? 'Cursiva' : '']
                      .filter(Boolean)
                      .join(' · ')
                  : 'Regular'}
              </span>
            </div>
            {!supportsBold || !supportsItalic ? (
              <span className="field-hint">
                {[
                  !supportsBold ? 'sin negrita' : '',
                  !supportsItalic ? 'sin cursiva' : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}{' '}
                — el PDF incrusta exactamente la variante que ves.
              </span>
            ) : null}
          </div>

          <div className="control-block">
            <span className="field-label">Alineación horizontal</span>
            <Segmented
              ariaLabel="Alineación horizontal del texto"
              compact
              value={template.hAlign}
              onChange={(value: HorizontalAlign) => onPatchTemplate({ hAlign: value })}
              options={[
                { value: 'left', label: <AlignLeft size={15} />, title: 'Izquierda' },
                { value: 'center', label: <AlignCenter size={15} />, title: 'Centro' },
                { value: 'right', label: <AlignRight size={15} />, title: 'Derecha' },
              ]}
            />
          </div>

          <div className="control-block">
            <span className="field-label">Alineación vertical</span>
            <Segmented
              ariaLabel="Alineación vertical del texto"
              compact
              value={template.vAlign}
              onChange={(value: VerticalAlign) => onPatchTemplate({ vAlign: value })}
              options={[
                {
                  value: 'top',
                  label: <AlignVerticalJustifyStart size={15} />,
                  title: 'Arriba',
                },
                {
                  value: 'middle',
                  label: <AlignVerticalJustifyCenter size={15} />,
                  title: 'Centro',
                },
                {
                  value: 'bottom',
                  label: <AlignVerticalJustifyEnd size={15} />,
                  title: 'Abajo',
                },
              ]}
            />
          </div>

          <div className="two-col">
            <label className="field">
              <span className="field-label">Ancho máximo</span>
              <span className="number-wrap">
                <input
                  type="number"
                  className="number-input"
                  value={template.maxWidthMm ?? ''}
                  min={1}
                  step={1}
                  placeholder="Sin límite"
                  onChange={(event) => {
                    const raw = event.target.value;
                    onPatchTemplate({
                      maxWidthMm: raw === '' ? null : Number(raw),
                    });
                  }}
                />
                <span className="number-unit">mm</span>
              </span>
            </label>
            <NumberField
              label="Rotación"
              value={template.rotationDeg}
              onChange={(value) => onPatchTemplate({ rotationDeg: value })}
              step={1}
              unit="°"
            />
          </div>

          <Toggle
            label="Ajuste automático"
            description="Reduce solo los nombres que no caben."
            checked={template.autoFit}
            onChange={(checked) => onPatchTemplate({ autoFit: checked })}
          />
          {template.autoFit ? (
            <NumberField
              label="Tamaño mínimo"
              value={template.minFontSizePt}
              onChange={(value) => onPatchTemplate({ minFontSizePt: value })}
              min={1}
              max={template.fontSizePt}
              step={0.5}
              unit="pt"
            />
          ) : null}
          <Toggle
            label="Permitir desbordamiento"
            description="El texto puede salir del borde de la tarjeta."
            checked={template.allowOverflow}
            onChange={(checked) => onPatchTemplate({ allowOverflow: checked })}
          />
        </Section>

        <Section
          step="06"
          title="Posición del nombre"
          hint="Coordenadas en mm desde la esquina superior izquierda."
          icon={<Move size={16} />}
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
          <div className="button-grid">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onPatchTemplate({ xMm: config.card.widthMm / 2 })}
            >
              <AlignCenter size={14} /> Centrar H
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onPatchTemplate({ yMm: config.card.heightMm / 2 })}
            >
              <AlignVerticalJustifyCenter size={14} /> Centrar V
            </button>
          </div>
          <button type="button" className="btn btn-ghost btn-block" onClick={onResetTemplate}>
            <RefreshCw size={14} /> Restablecer estilo y posición
          </button>
        </Section>

        <Section title="Estado del documento" hint="Validación en tiempo real." icon={<CaseSensitive size={16} />}>
          <IssueList issues={prepared.issues} />
          {metrics === null ? (
            <p className="field-hint">
              Cargando métricas tipográficas para el ajuste preciso...
            </p>
          ) : null}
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
      </div>
    </aside>
  );
}
