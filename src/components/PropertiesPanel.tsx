import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  ClipboardCheck,
  Download,
  Image as ImageIcon,
  Layers,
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
  X,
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
import { isHexColor } from '../domain/typography';
import { formatBytes } from '../lib/image';
import { NAME_ELEMENT_ID } from './ElementProperties';
import {
  Collapsible,
  IssueList,
  NumberField,
  Segmented,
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

export type PanelId = 'fondo' | 'hoja' | 'textos' | 'nombres' | 'exportar';

export const PANEL_ITEMS: {
  id: PanelId;
  label: string;
  hint: string;
  icon: ReactNode;
}[] = [
  {
    id: 'fondo',
    label: 'Fondo',
    hint: 'Imagen o color de la tarjeta',
    icon: <ImageIcon size={18} />,
  },
  {
    id: 'hoja',
    label: 'Tamaño y hoja',
    hint: 'Medidas y distribución A4',
    icon: <Ruler size={18} />,
  },
  {
    id: 'textos',
    label: 'Elementos',
    hint: 'Lista de elementos de la tarjeta',
    icon: <Layers size={18} />,
  },
  {
    id: 'nombres',
    label: 'Nombres',
    hint: 'Lista de nombres, uno por línea',
    icon: <Users size={18} />,
  },
  {
    id: 'exportar',
    label: 'Revisar',
    hint: 'Comprobaciones y PDF final',
    icon: <ClipboardCheck size={18} />,
  },
];

export interface PropertiesPanelProps {
  panel: PanelId | null;
  onClose: () => void;
  config: AppConfig;
  prepared: PreparedDocument;
  metrics: FontMetrics | null;
  imageLoading: boolean;
  imageError: string | null;
  sampleLoading: boolean;
  selectedId: string | null;
  exporting: boolean;
  onSelect: (id: string | null) => void;
  onPickFile: (file: File) => void;
  onLoadSample: () => void;
  onRemoveImage: () => void;
  onAddImage: (file: File) => void;
  onRemoveLayer: (id: string) => void;
  onPatchConfig: (patch: Partial<AppConfig>) => void;
  onPatchCard: (patch: Partial<CardSize>) => void;
  onPatchPrint: (patch: Partial<PrintSettings>) => void;
  onPatchTemplate: (patch: Partial<TextTemplate>) => void;
  onPatchTextLayer: (id: string, patch: Partial<TextLayer>) => void;
  onPatchImageLayer: (id: string, patch: Partial<ImageLayer>) => void;
  onPatchBackground: (patch: Partial<CardBackground>) => void;
  onResetConfig: () => void;
  onExport: () => void;
}

function Group({
  title,
  icon,
  action,
  children,
}: {
  title: string;
  icon?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="panel-group">
      <header className="panel-group-head">
        <span className="panel-group-title">
          {icon}
          {title}
        </span>
        {action}
      </header>
      {children}
    </section>
  );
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

export function PropertiesPanel({
  panel,
  onClose,
  config,
  prepared,
  metrics,
  imageLoading,
  imageError,
  sampleLoading,
  selectedId,
  exporting,
  onSelect,
  onPickFile,
  onLoadSample,
  onRemoveImage,
  onAddImage,
  onRemoveLayer,
  onPatchConfig,
  onPatchCard,
  onPatchPrint,
  onPatchBackground,
  onResetConfig,
  onExport,
}: PropertiesPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const layerImageRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const parsed = parseNames(config.namesText);
  const relaxedIssues = prepared.issues.filter((entry) =>
    entry.code.startsWith('margin-relaxed'),
  );

  if (!panel) return null;

  const meta = PANEL_ITEMS.find((entry) => entry.id === panel) ?? PANEL_ITEMS[0];
  const floating = panel === 'textos';

  function openPicker() {
    inputRef.current?.click();
  }

  return (
    <>
      {floating ? null : (
        <div
          className="properties-backdrop"
          aria-hidden="true"
          onClick={onClose}
        />
      )}
      <aside
        className={`properties${floating ? ' is-floating' : ''}`}
        aria-label={`Propiedades: ${meta.label}`}
      >
        <header className="properties-head">
          <span className="properties-icon">{meta.icon}</span>
          <div className="properties-title">
            <h2>{meta.label}</h2>
            <p>{meta.hint}</p>
          </div>
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label="Cerrar propiedades"
            title="Cerrar propiedades"
          >
            <X size={17} />
          </button>
        </header>

        <div className="properties-body">
          {panel === 'fondo' ? (
            <>
              <Group title="Tipo de fondo" icon={<ImageIcon size={13} />}>
                <Segmented
                  ariaLabel="Tipo de fondo de la tarjeta"
                  value={config.cardBackground.kind}
                  onChange={(value) => onPatchBackground({ kind: value })}
                  options={[
                    { value: 'image', label: 'Imagen' },
                    { value: 'color', label: 'Color sólido' },
                  ]}
                />
              </Group>

              {config.cardBackground.kind === 'image' ? (
                <>
                  <Group
                    title="Imagen"
                    icon={<UploadCloud size={13} />}
                    action={
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={onLoadSample}
                      >
                        <Sparkles size={13} /> Ejemplo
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
                          <button
                            type="button"
                            className="text-btn"
                            onClick={openPicker}
                          >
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
                              <Loader2 size={12} className="spin" /> Cargando
                              ejemplo...
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                    <p className="drop-hint">
                      Arrastra un archivo aquí o pulsa la miniatura. Los nombres y
                      el estilo se conservan al cambiar la imagen.
                    </p>
                    {imageError ? (
                      <div className="inline-error">{imageError}</div>
                    ) : null}
                  </Group>

                  <Group title="Ajuste" icon={<Move size={13} />}>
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
                  </Group>
                </>
              ) : (
                <Group title="Color" icon={<Palette size={13} />}>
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
                    Con un color sólido no necesitas subir una imagen para
                    exportar.
                  </p>
                </Group>
              )}
            </>
          ) : null}

          {panel === 'hoja' ? (
            <>
              <Group title="Medidas" icon={<Ruler size={13} />}>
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
              </Group>

              <Group title="Papel" icon={<Settings2 size={13} />}>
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
              </Group>

              <Group title="Avanzado" icon={<Scissors size={13} />}>
                <Collapsible
                  title="Márgenes y separación"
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
                      onChange={(checked) =>
                        onPatchPrint({ centerGrid: checked })
                      }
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
              </Group>
            </>
          ) : null}

          {panel === 'textos' ? (
            <Group title="Elementos" icon={<Type size={13} />}>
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
                    <span className="element-meta">
                      {prepared.names[0] ?? 'María'}
                    </span>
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
                        {Math.round(layer.widthMm)} ×{' '}
                        {Math.round(layer.heightMm)} mm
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
              <p className="field-hint">
                Añade textos e imágenes con los iconos de la barra de la tarjeta
                modelo. Sus propiedades aparecen en la barra lateral de la
                tarjeta al seleccionarlos.
              </p>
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
              <button
                type="button"
                className="btn btn-secondary btn-block"
                onClick={() => layerImageRef.current?.click()}
              >
                <ImageIcon size={14} /> Añadir imagen
              </button>
            </Group>
          ) : null}

          {panel === 'nombres' ? (
            <Group
              title="Lista de nombres"
              icon={<Users size={13} />}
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
                rows={12}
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
            </Group>
          ) : null}

          {panel === 'exportar' ? (
            <>
              <Group title="Revisión" icon={<ClipboardCheck size={13} />}>
                <IssueList issues={prepared.issues} />
                {metrics === null ? (
                  <p className="field-hint">
                    Cargando métricas tipográficas para el ajuste preciso...
                  </p>
                ) : null}
              </Group>
              <Group title="PDF" icon={<Download size={13} />}>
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
              </Group>
            </>
          ) : null}
        </div>
      </aside>
    </>
  );
}
