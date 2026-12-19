import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  Files,
  Info,
  LayoutGrid,
  Loader2,
  Maximize,
  Minus,
  Plus,
  Save,
  Sparkles,
  Users,
  Wand2,
  X,
  XCircle,
} from 'lucide-react';
import { CardEditor } from './components/CardEditor';
import { DesignsView } from './components/DesignsView';
import {
  PANEL_ITEMS,
  PropertiesPanel,
  type PanelId,
} from './components/PropertiesPanel';
import { PagePreview, PageThumbnails } from './components/PagePreview';
import { StatusPill } from './components/ui';
import { createDefaultConfig } from './domain/defaults';
import {
  createDesign,
  deleteDesign,
  listDesigns,
  saveDesign,
  type DesignRecord,
} from './domain/designs';
import { prepareDocument } from './domain/document';
import { firstLetter, parseNames } from './domain/names';
import {
  clearPersistedConfig,
  loadPersistedConfig,
  savePersistedConfig,
} from './domain/persistence';
import {
  clearStoredImage,
  deleteDesignImage,
  isImageStoreAvailable,
  loadDesignImage,
  loadStoredImage,
  saveDesignImage,
  saveStoredImage,
} from './domain/imageStore';
import type { BackgroundImage } from './domain/types';
import { fitZoomPct, previewPageWidthPx } from './domain/preview';
import type {
  AppConfig,
  CardBackground,
  CardSize,
  ImageLayer,
  PrintSettings,
  TextLayer,
  TextTemplate,
} from './domain/types';
import { createDefaultTemplate, resolveText } from './domain/typography';
import {
  INITIAL_LAYER_ID,
  NAME_ELEMENT_ID,
  clampImageLayer,
  clampTextLayer,
  createImageLayer,
  createInitialLayer,
  createTextLayer,
  moveElementInOrder,
  placeElementInOrder,
  resolveElementOrder,
} from './domain/layers';
import { sampleName } from './domain/document';
import { useFontMetrics } from './hooks/useFontMetrics';
import { useLayerFontMetrics } from './hooks/useLayerFontMetrics';
import { loadSampleBackground, readImageFile } from './lib/image';
import { loadFontMetrics } from './fonts/metrics';
import { buildPdf, downloadBytes, imageFileNameForPdf } from './pdf/exportPdf';

interface ToastState {
  tone: 'success' | 'error' | 'info';
  message: string;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

export default function App() {
  const [initial] = useState(() => loadPersistedConfig());
  const [config, setConfig] = useState<AppConfig>(initial.config);
  const [imageLoading, setImageLoading] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [sampleLoading, setSampleLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [pageIndex, setPageIndex] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [showGuides, setShowGuides] = useState(true);
  const [showThumbs, setShowThumbs] = useState(true);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const restoreNameSelection = useRef(false);
  const restoreInitialSelection = useRef(false);
  const [panel, setPanel] = useState<PanelId | null>(null);
  const [designs, setDesigns] = useState<DesignRecord[]>(() => listDesigns());
  const [activeDesignId, setActiveDesignId] = useState<string | null>(null);
  const [view, setView] = useState<'designs' | 'editor'>(() =>
    listDesigns().length > 0 ? 'designs' : 'editor',
  );
  const [imageStoreAvailable] = useState(() => isImageStoreAvailable());
  // Nothing is saved until the stored image has been read back; otherwise the
  // initial (image-less) state would overwrite it.
  const [hydrated, setHydrated] = useState(
    () => !(initial.externalImage && imageStoreAvailable),
  );
  const userTouchedImage = useRef(false);
  const persistFailureNotified = useRef(false);
  const lastStoredImage = useRef<BackgroundImage | null | undefined>(undefined);
  const previewRef = useRef<HTMLDivElement>(null);
  const previewScrollRef = useRef<HTMLDivElement>(null);

  const fontState = useFontMetrics(
    config.template.family,
    config.template.bold,
    config.template.italic,
  );
  const metrics = fontState.metrics;
  const layerMetrics = useLayerFontMetrics(config);

  const prepared = useMemo(
    () => prepareDocument(config, { metrics, layerMetrics }),
    [config, metrics, layerMetrics],
  );

  const sample = sampleName(prepared.names);
  const sampleInitial = firstLetter(sample);
  const sampleResolved = resolveText(sample, config.template, config.card, { metrics });
  const page = prepared.layout.pages[pageIndex];
  const errors = prepared.issues.filter((entry) => entry.severity === 'error');
  const warnings = prepared.issues.filter((entry) => entry.severity === 'warning');
  const ready = prepared.canExport;

  useEffect(() => {
    // A restored configuration is authoritative: if the user removed the
    // background, reloading must not bring the demo image back.
    let active = true;
    if (initial.restored) {
      if (!(initial.externalImage && imageStoreAvailable)) {
        setSampleLoading(false);
        return;
      }
      loadStoredImage()
        .then((image) => {
          lastStoredImage.current = image;
          if (!active || userTouchedImage.current) return;
          setConfig((current) => ({ ...current, image }));
        })
        .catch(() => {
          if (!active) return;
          setToast({
            tone: 'error',
            message:
              'No se pudo recuperar la imagen guardada. Vuelve a cargarla.',
          });
        })
        .finally(() => {
          if (!active) return;
          setHydrated(true);
          setSampleLoading(false);
        });
      return () => {
        active = false;
      };
    }
    loadSampleBackground()
      .then((image) => {
        if (!active || userTouchedImage.current) return;
        setConfig((current) =>
          current.image ? current : { ...current, image },
        );
      })
      .catch(() => {
        // The app remains fully usable without the demo asset.
      })
      .finally(() => {
        if (active) setSampleLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setPageIndex((current) =>
      Math.min(current, Math.max(0, prepared.pages.length - 1)),
    );
  }, [prepared.pages.length]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 6500);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  // Persist every configuration change (debounced) so a reload restores it.
  // The image goes to IndexedDB (no 5 MB limit); the rest to localStorage.
  useEffect(() => {
    if (!hydrated) return;
    const notifyFailure = () => {
      if (persistFailureNotified.current) return;
      persistFailureNotified.current = true;
      setToast({
        tone: 'error',
        message:
          'No se pudo guardar la configuración en este navegador. Los cambios siguen activos, pero se perderán al recargar.',
      });
    };
    const timeout = window.setTimeout(() => {
      if (!imageStoreAvailable) {
        const result = savePersistedConfig(config);
        if (!result.ok || result.imageOmitted) notifyFailure();
        return;
      }
      const result = savePersistedConfig(config, undefined, { externalImage: true });
      if (!result.ok) notifyFailure();
      const image = config.image;
      if (image === lastStoredImage.current) return;
      saveStoredImage(image)
        .then(() => {
          lastStoredImage.current = image;
        })
        .catch(() => {
          // Last resort: try to keep it inline in localStorage.
          const fallback = savePersistedConfig(config);
          if (!fallback.ok || fallback.imageOmitted) notifyFailure();
        });
    }, 400);
    return () => window.clearTimeout(timeout);
  }, [config, hydrated, imageStoreAvailable]);

  useEffect(() => {
    if (!initial.corrupted) return;
    setToast({
      tone: 'info',
      message:
        'La configuración guardada no se pudo leer. Se cargaron los valores por defecto.',
    });
  }, [initial.corrupted]);

  function patchConfig(patch: Partial<AppConfig>) {
    setConfig((current) => ({ ...current, ...patch }));
  }

  function patchCard(patch: Partial<CardSize>) {
    setConfig((current) => {
      const nextCard = { ...current.card, ...patch };
      if (
        !Number.isFinite(nextCard.widthMm) ||
        !Number.isFinite(nextCard.heightMm) ||
        nextCard.widthMm <= 0 ||
        nextCard.heightMm <= 0
      ) {
        return { ...current, card: nextCard };
      }
      const parsedNames = parseNames(current.namesText);
      const name = sampleName(parsedNames.names);
      const resolved = resolveText(name, current.template, nextCard, { metrics });
      return {
        ...current,
        card: nextCard,
        template: {
          ...current.template,
          xMm: round(resolved.anchorXmm),
          yMm: round(resolved.anchorYmm),
        },
        initialLayer: current.initialLayer
          ? clampTextLayer(current.initialLayer, nextCard)
          : null,
        extraTexts: current.extraTexts.map((layer) =>
          clampTextLayer(layer, nextCard),
        ),
        extraImages: current.extraImages.map((layer) =>
          clampImageLayer(layer, nextCard),
        ),
      };
    });
  }

  function patchPrint(patch: Partial<PrintSettings>) {
    setConfig((current) => ({
      ...current,
      print: { ...current.print, ...patch },
    }));
  }

  function patchTemplate(patch: Partial<TextTemplate>) {
    setConfig((current) => {
      const nextTemplate = { ...current.template, ...patch };
      // Manual X/Y edits detach that axis from automatic centring. Centring
      // buttons send the flag explicitly together with the coordinate.
      if (patch.xMm !== undefined && patch.centerX === undefined) {
        nextTemplate.centerX = false;
      }
      if (patch.yMm !== undefined && patch.centerY === undefined) {
        nextTemplate.centerY = false;
      }
      if (
        (patch.xMm !== undefined || patch.yMm !== undefined) &&
        Number.isFinite(nextTemplate.xMm) &&
        Number.isFinite(nextTemplate.yMm) &&
        !nextTemplate.allowOverflow
      ) {
        const parsedNames = parseNames(current.namesText);
        const name = sampleName(parsedNames.names);
        const resolved = resolveText(name, nextTemplate, current.card, { metrics });
        if (patch.xMm !== undefined) nextTemplate.xMm = round(resolved.anchorXmm);
        if (patch.yMm !== undefined) nextTemplate.yMm = round(resolved.anchorYmm);
      }
      return { ...current, template: nextTemplate };
    });
  }

  function resetTemplate() {
    setConfig((current) => ({
      ...current,
      template: createDefaultTemplate(current.card),
    }));
  }

  function handleSelect(id: string | null) {
    restoreNameSelection.current = false;
    restoreInitialSelection.current = false;
    setSelectedId(id);
    // Selecting on the card never opens the element list; it only closes it.
    setPanel((current) => (current === 'textos' ? null : current));
  }

  function togglePanel(id: PanelId) {
    if (panel === id) {
      setPanel(null);
      return;
    }
    setPanel(id);
    if (id === 'textos') {
      setSelectedId((current) => {
        if (current) return current;
        // Merely opening the list must not steal the pending selection restore
        // of a hidden name or initial layer; picking a row selects explicitly.
        if (restoreNameSelection.current || restoreInitialSelection.current) {
          return current;
        }
        if (config.showName) return NAME_ELEMENT_ID;
        const order = resolveElementOrder(config);
        return order[order.length - 1] ?? null;
      });
    }
  }

  function closePanel() {
    setPanel(null);
  }

  function patchBackground(patch: Partial<CardBackground>) {    setConfig((current) => ({
      ...current,
      cardBackground: { ...current.cardBackground, ...patch },
    }));
  }

  function addTextLayer() {
    const layer = createTextLayer(config.card);
    setConfig((current) => ({
      ...current,
      extraTexts: [...current.extraTexts, layer],
      elementOrder: [...resolveElementOrder(current), layer.id],
    }));
    handleSelect(layer.id);
  }

  async function addImageLayer(file: File) {
    try {
      const image = await readImageFile(file);
      const layer = createImageLayer(image, config.card);
      setConfig((current) => ({
        ...current,
        extraImages: [...current.extraImages, layer],
        elementOrder: [...resolveElementOrder(current), layer.id],
      }));
      handleSelect(layer.id);
      setToast({ tone: 'success', message: 'Imagen decorativa añadida.' });
    } catch (error) {
      setToast({
        tone: 'error',
        message:
          error instanceof Error
            ? error.message
            : 'No se pudo añadir la imagen decorativa.',
      });
    }
  }

  function toggleInitialLayer(enabled: boolean) {
    // Visibility only: the initial layer keeps its own font, size, colour,
    // position, rotation, opacity and stacking slot while hidden. Re-enabling
    // restores that same layer instead of copying the name's style again.
    if (!enabled) {
      // Hiding only flips the flag: the layer keeps its selection, style,
      // position and stacking slot, so the eye can bring it back and the
      // element list still shows it.
      setConfig((current) => ({ ...current, showInitial: false }));
      return;
    }

    const hasLayer = config.initialLayer !== null;
    if (hasLayer) {
      setConfig((current) => ({ ...current, showInitial: true }));
      setSelectedId((current) => {
        if (current === INITIAL_LAYER_ID) return current;
        if (current !== null || !restoreInitialSelection.current) return current;
        restoreInitialSelection.current = false;
        return INITIAL_LAYER_ID;
      });
      return;
    }

    setConfig((current) => {
      if (current.initialLayer) return { ...current, showInitial: true };
      const currentSample = sampleName(parseNames(current.namesText).names);
      return {
        ...current,
        showInitial: true,
        initialLayer: createInitialLayer(current.card, current.template, {
          text: firstLetter(currentSample),
          metrics,
        }),
        elementOrder: [...resolveElementOrder(current), INITIAL_LAYER_ID],
      };
    });
    restoreInitialSelection.current = false;
    setSelectedId(INITIAL_LAYER_ID);
  }

  function toggleShowName(enabled: boolean) {
    // Visibility only: the template properties and the name's slot in the
    // element order stay untouched so re-enabling it restores the same design.
    setConfig((current) => ({ ...current, showName: enabled }));
    if (enabled) {
      setSelectedId((current) => {
        if (current !== null || !restoreNameSelection.current) return current;
        restoreNameSelection.current = false;
        return NAME_ELEMENT_ID;
      });
    }
  }

  function removeLayer(id: string) {
    if (id === INITIAL_LAYER_ID) {
      restoreInitialSelection.current = false;
      setConfig((current) => ({
        ...current,
        showInitial: false,
        initialLayer: null,
        elementOrder: resolveElementOrder(current).filter(
          (entry) => entry !== INITIAL_LAYER_ID,
        ),
      }));
      setSelectedId((current) =>
        current === INITIAL_LAYER_ID
          ? config.showName
            ? NAME_ELEMENT_ID
            : null
          : current,
      );
      return;
    }
    setConfig((current) => ({
      ...current,
      extraTexts: current.extraTexts.filter((layer) => layer.id !== id),
      extraImages: current.extraImages.filter((layer) => layer.id !== id),
      elementOrder: resolveElementOrder(current).filter(
        (entry) => entry !== id,
      ),
    }));
    setSelectedId((current) =>
      current === id ? (config.showName ? NAME_ELEMENT_ID : null) : current,
    );
  }

  function toggleLayerVisibility(id: string) {
    // Hiding never discards the element: it keeps its style, position and
    // stacking slot, so showing it again restores the exact same design.
    if (id === NAME_ELEMENT_ID) {
      toggleShowName(!config.showName);
      return;
    }
    if (id === INITIAL_LAYER_ID) {
      toggleInitialLayer(!config.showInitial);
      return;
    }
    setConfig((current) => ({
      ...current,
      extraTexts: current.extraTexts.map((layer) =>
        layer.id === id ? { ...layer, visible: layer.visible === false } : layer,
      ),
      extraImages: current.extraImages.map((layer) =>
        layer.id === id ? { ...layer, visible: layer.visible === false } : layer,
      ),
    }));
  }

  function moveElement(id: string, delta: number) {
    setConfig((current) => ({
      ...current,
      elementOrder: moveElementInOrder(
        resolveElementOrder(current),
        id,
        delta,
      ),
    }));
  }

  function placeElement(sourceId: string, targetId: string) {
    setConfig((current) => ({
      ...current,
      elementOrder: placeElementInOrder(
        resolveElementOrder(current),
        sourceId,
        targetId,
      ),
    }));
  }

  function patchTextLayer(id: string, patch: Partial<TextLayer>) {
    // Editing a coordinate by hand detaches that axis from automatic centring.
    const nextPatch: Partial<TextLayer> = { ...patch };
    if (patch.xMm !== undefined && patch.centerX === undefined) {
      nextPatch.centerX = false;
    }
    if (patch.yMm !== undefined && patch.centerY === undefined) {
      nextPatch.centerY = false;
    }
    setConfig((current) => {
      if (id === INITIAL_LAYER_ID) {
        if (!current.initialLayer) return current;
        return {
          ...current,
          initialLayer: clampTextLayer(
            { ...current.initialLayer, ...nextPatch },
            current.card,
          ),
        };
      }
      return {
        ...current,
        extraTexts: current.extraTexts.map((layer) => {
          if (layer.id !== id) return layer;
          return clampTextLayer({ ...layer, ...nextPatch }, current.card);
        }),
      };
    });
  }

  function patchImageLayer(id: string, patch: Partial<ImageLayer>) {
    const nextPatch: Partial<ImageLayer> = { ...patch };
    if (patch.xMm !== undefined && patch.centerX === undefined) {
      nextPatch.centerX = false;
    }
    if (patch.yMm !== undefined && patch.centerY === undefined) {
      nextPatch.centerY = false;
    }
    setConfig((current) => ({
      ...current,
      extraImages: current.extraImages.map((layer) => {
        if (layer.id !== id) return layer;
        return clampImageLayer({ ...layer, ...nextPatch }, current.card);
      }),
    }));
  }

  async function handleOpenDesign(id: string) {
    const design = designs.find((entry) => entry.id === id);
    if (!design) return;
    userTouchedImage.current = true;
    restoreNameSelection.current = false;
    restoreInitialSelection.current = false;
    let nextConfig = design.config;
    if (design.imageStore === 'indexeddb' && design.hasImage && imageStoreAvailable) {
      try {
        const image = await loadDesignImage(design.id);
        nextConfig = { ...design.config, image };
      } catch {
        setToast({
          tone: 'error',
          message:
            'No se pudo recuperar la imagen de fondo del diseño. Vuelve a cargarla.',
        });
      }
    }
    setConfig(nextConfig);
    setActiveDesignId(design.id);
    setPageIndex(0);
    setSelectedId(null);
    setPanel(null);
    setView('editor');
  }

  function handleCreateDesign() {
    const design = createDesign(`Diseño ${designs.length + 1}`);
    const result = saveDesign(design);
    setDesigns(listDesigns());
    if (!result.ok) {
      setToast({
        tone: 'error',
        message: result.error ?? 'No se pudo guardar el nuevo diseño.',
      });
      return;
    }
    userTouchedImage.current = true;
    setConfig(design.config);
    setActiveDesignId(design.id);
    setPageIndex(0);
    setSelectedId(null);
    setPanel(null);
    setView('editor');
    setToast({ tone: 'success', message: 'Diseño creado.' });
  }

  async function handleSaveDesign() {
    const current = designs.find((entry) => entry.id === activeDesignId);
    const record: DesignRecord = current
      ? { ...current, config, updatedAt: new Date().toISOString() }
      : { ...createDesign(`Diseño ${designs.length + 1}`, config) };

    let externalImage = false;
    if (imageStoreAvailable && config.image) {
      try {
        await saveDesignImage(record.id, config.image);
        externalImage = true;
      } catch {
        externalImage = false;
      }
    } else if (imageStoreAvailable && !config.image) {
      await deleteDesignImage(record.id);
      externalImage = true;
    }

    const result = saveDesign(record, undefined, { externalImage });
    setDesigns(listDesigns());
    if (!result.ok) {
      setToast({
        tone: 'error',
        message: result.error ?? 'No se pudo guardar el diseño.',
      });
      return;
    }
    setActiveDesignId(record.id);
    setToast({
      tone: result.imageOmitted ? 'info' : 'success',
      message: result.imageOmitted
        ? 'Diseño guardado sin la imagen de fondo: no cabe en el almacenamiento del navegador.'
        : 'Diseño guardado.',
    });
  }

  function handleRenameDesign(name: string) {
    const current = designs.find((entry) => entry.id === activeDesignId);
    if (!current) return;
    const record: DesignRecord = {
      ...current,
      name,
      updatedAt: new Date().toISOString(),
    };
    saveDesign(record);
    setDesigns(listDesigns());
  }

  function handleDeleteDesign(id: string) {
    deleteDesign(id);
    void deleteDesignImage(id);
    setDesigns(listDesigns());
    if (activeDesignId === id) {
      setActiveDesignId(null);
      setView('designs');
    }
    setToast({ tone: 'info', message: 'Diseño eliminado.' });
  }

  function handleResetConfig() {
    restoreNameSelection.current = false;
    restoreInitialSelection.current = false;
    clearPersistedConfig();
    void clearStoredImage();
    lastStoredImage.current = null;
    persistFailureNotified.current = false;
    userTouchedImage.current = false;
    setConfig(createDefaultConfig());
    setPageIndex(0);
    setToast({
      tone: 'info',
      message: 'Configuración restablecida a los valores por defecto.',
    });
    setSampleLoading(true);
    loadSampleBackground()
      .then((image) => setConfig((current) => ({ ...current, image })))
      .catch(() => {
        // The app remains fully usable without the demo asset.
      })
      .finally(() => setSampleLoading(false));
  }

  async function handlePickFile(file: File) {
    userTouchedImage.current = true;
    setImageError(null);
    setImageLoading(true);
    try {
      const image = await readImageFile(file);
      setConfig((current) => ({ ...current, image }));
    } catch (error) {
      setImageError(
        error instanceof Error
          ? error.message
          : 'No se pudo cargar la imagen seleccionada.',
      );
    } finally {
      setImageLoading(false);
    }
  }

  async function handleLoadSample() {
    userTouchedImage.current = true;
    setImageError(null);
    setSampleLoading(true);
    try {
      const image = await loadSampleBackground();
      setConfig((current) => ({ ...current, image }));
    } catch (error) {
      setImageError(
        error instanceof Error
          ? error.message
          : 'No se pudo cargar el diseño de ejemplo.',
      );
    } finally {
      setSampleLoading(false);
    }
  }

  function handleRemoveImage() {
    userTouchedImage.current = true;
    setImageError(null);
    setConfig((current) => ({ ...current, image: null }));
  }

  function handleGenerate() {
    if (errors.length > 0) {
      setToast({ tone: 'error', message: errors[0].message });
      return;
    }
    if (prepared.pages.length === 0) {
      setToast({
        tone: 'error',
        message: 'No hay tarjetas que mostrar. Revisa los nombres y la distribución.',
      });
      return;
    }
    setToast({
      tone: 'success',
      message: `Vista previa generada: ${prepared.summary.nameCount} nombres en ${prepared.summary.pageCount} página${prepared.summary.pageCount === 1 ? '' : 's'}.`,
    });
    if (window.innerWidth < 1200) {
      previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  async function handleExport() {
    if (!prepared.canExport) {
      setToast({
        tone: 'error',
        message: errors[0]?.message ?? 'Revisa la configuración antes de exportar.',
      });
      return;
    }
    setExporting(true);
    try {
      const resolvedMetrics =
        metrics ??
        (await loadFontMetrics(
          config.template.family,
          config.template.bold,
          config.template.italic,
        ));
      const result = await buildPdf(config, resolvedMetrics);
      downloadBytes(result.bytes, imageFileNameForPdf(config));
      setToast({
        tone: 'success',
        message: `PDF exportado con ${result.pageCount} página${result.pageCount === 1 ? '' : 's'}. Revisa la carpeta de descargas.`,
      });
    } catch (error) {
      setToast({
        tone: 'error',
        message:
          error instanceof Error
            ? error.message
            : 'No se pudo generar el PDF. Inténtalo de nuevo.',
      });
    } finally {
      setExporting(false);
    }
  }

  function handleFit() {
    const width = previewScrollRef.current?.clientWidth ?? 0;
    const available = width > 0 ? width : 700;
    setZoom(fitZoomPct(available, prepared.layout.page.widthMm));
  }

  const statusTone = errors.length > 0 ? 'error' : warnings.length > 0 ? 'warning' : ready ? 'ready' : 'neutral';
  const statusLabel =
    errors.length > 0
      ? `${errors.length} punto${errors.length === 1 ? '' : 's'} por resolver`
      : warnings.length > 0
        ? 'Listo con avisos'
        : ready
          ? 'Listo para exportar'
          : 'Faltan datos';

  const pageWidthPx = previewPageWidthPx(page?.widthMm ?? 210, zoom);
  const activeDesign =
    designs.find((entry) => entry.id === activeDesignId) ?? null;

  if (view === 'designs') {
    return (
      <div className="app">
        <header className="topbar">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              <span />
            </span>
            <div className="brand-copy">
              <span className="brand-name">Studioline</span>
              <span className="brand-sub">Generador de tarjetas PDF</span>
            </div>
          </div>
        </header>
        <DesignsView
          designs={designs}
          onCreate={handleCreateDesign}
          onOpen={handleOpenDesign}
          onDelete={handleDeleteDesign}
        />
        {toast ? (
          <div className={`toast toast-${toast.tone}`} role="status">
            {toast.tone === 'success' ? (
              <CheckCircle2 size={18} />
            ) : toast.tone === 'error' ? (
              <AlertTriangle size={18} />
            ) : (
              <Info size={18} />
            )}
            <span>{toast.message}</span>
            <button
              type="button"
              className="toast-close"
              onClick={() => setToast(null)}
              aria-label="Cerrar aviso"
            >
              <X size={15} />
            </button>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <span />
          </span>
          <div className="brand-copy">
            <span className="brand-name">Studioline</span>
            <span className="brand-sub">Generador de tarjetas PDF</span>
          </div>
        </div>

        <div className="summary" aria-label="Resumen del documento">
          <div className="summary-item" title="Nombres válidos">
            <Users size={16} />
            <span>
              <strong>{prepared.summary.nameCount}</strong> nombres
            </span>
          </div>
          <div
            className="summary-item"
            title={`${prepared.summary.columns} columnas × ${prepared.summary.rows} filas por hoja`}
          >
            <LayoutGrid size={16} />
            <span>
              <strong>{prepared.summary.capacity || '—'}</strong> por hoja
            </span>
          </div>
          <div className="summary-item" title="Páginas A4 necesarias">
            <Files size={16} />
            <span>
              <strong>{prepared.summary.pageCount}</strong>{' '}
              {prepared.summary.pageCount === 1 ? 'página' : 'páginas'}
            </span>
          </div>
          <StatusPill tone={statusTone}>
            {errors.length > 0 ? <XCircle size={13} /> : null}
            {errors.length === 0 && warnings.length > 0 ? (
              <AlertTriangle size={13} />
            ) : null}
            {statusTone === 'ready' ? <CheckCircle2 size={13} /> : null}
            {statusLabel}
          </StatusPill>
        </div>

        <nav className="appbar-nav" aria-label="Secciones de configuración">
          {PANEL_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`appbar-icon${panel === item.id ? ' is-active' : ''}`}
              aria-pressed={panel === item.id}
              aria-label={item.label}
              title={item.hint}
              onClick={() => togglePanel(item.id)}
            >
              {item.icon}
            </button>
          ))}
        </nav>

        <div className="topbar-actions">
          <button
            type="button"
            className="icon-button"
            onClick={handleGenerate}
            aria-label="Generar vista previa"
            title="Generar vista previa"
          >
            <Wand2 size={18} />
          </button>
          <button
            type="button"
            className="btn btn-primary btn-export"
            onClick={handleExport}
            disabled={exporting}
            aria-label="Exportar PDF"
            title="Exportar PDF"
          >
            {exporting ? (
              <Loader2 size={16} className="spin" />
            ) : (
              <Download size={16} />
            )}
            <span className="btn-export-label">PDF</span>
          </button>
        </div>
      </header>

      <div className="design-bar">
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => setView('designs')}
          aria-label="Volver a la lista de diseños"
        >
          <ChevronLeft size={15} />
          <span>Diseños</span>
        </button>
        <input
          className="design-name-input"
          type="text"
          value={activeDesign?.name ?? ''}
          onChange={(event) => handleRenameDesign(event.target.value)}
          aria-label="Nombre del diseño"
          placeholder="Nombre del diseño"
        />
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={handleSaveDesign}
          aria-label="Guardar el diseño"
        >
          <Save size={15} />
          <span>Guardar</span>
        </button>
      </div>

      <main className="workspace">
        <div className="stage">
          <div className="stage-inner">
            <section className="editor-panel" aria-label="Editor de la tarjeta modelo">
              <div className="panel-head">
                <div>
                  <h2>Tarjeta modelo</h2>
                  <p>Este diseño se hereda en todas las tarjetas.</p>
                </div>
                <span className="badge">
                  <Sparkles size={13} /> {sample}
                </span>
              </div>
              <CardEditor
                config={config}
                sampleText={sample}
                sampleInitialText={sampleInitial}
                resolved={sampleResolved}
                metrics={metrics}
                layerMetrics={layerMetrics}
                selectedId={selectedId}
                onSelect={handleSelect}
                onTemplateChange={patchTemplate}
                onTextLayerChange={patchTextLayer}
                onImageLayerChange={patchImageLayer}
                onAddText={addTextLayer}
                onAddImage={addImageLayer}
                onRemoveLayer={removeLayer}
                onToggleVisibility={toggleLayerVisibility}
                onResetTemplate={resetTemplate}
              />
              <div className="inheritance-note">
                <Info size={15} />
                <p>
                  Edita el nombre una sola vez. Las{' '}
                  <strong>{prepared.summary.nameCount}</strong> tarjetas usarán la misma
                  fuente, color, tamaño y posición; solo cambia el texto.
                </p>
              </div>
              <div className="editor-metrics">
                <span>
                  Tarjeta <strong>{config.card.widthMm} × {config.card.heightMm} mm</strong>
                </span>
                <span>
                  Cuadrícula{' '}
                  <strong>
                    {prepared.summary.columns} × {prepared.summary.rows}
                  </strong>
                </span>
              </div>
            </section>

            <section className="preview-panel" aria-label="Vista previa del documento" ref={previewRef}>
              <div className="preview-toolbar">
                <div className="preview-title">
                  <h2>Vista previa</h2>
                  <span>
                    Página {prepared.pages.length === 0 ? '0' : pageIndex + 1} de{' '}
                    {prepared.pages.length}
                  </span>
                </div>

                <div className="toolbar-group page-nav">
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => setPageIndex((current) => Math.max(0, current - 1))}
                    disabled={pageIndex <= 0}
                    aria-label="Página anterior"
                    title="Página anterior"
                  >
                    <ChevronLeft size={17} />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() =>
                      setPageIndex((current) =>
                        Math.min(prepared.pages.length - 1, current + 1),
                      )
                    }
                    disabled={pageIndex >= prepared.pages.length - 1}
                    aria-label="Página siguiente"
                    title="Página siguiente"
                  >
                    <ChevronRight size={17} />
                  </button>
                </div>

                <div className="toolbar-group zoom-group">
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => setZoom((current) => Math.max(35, current - 10))}
                    aria-label="Reducir zoom"
                    title="Reducir zoom"
                  >
                    <Minus size={15} />
                  </button>
                  <input
                    type="range"
                    min={35}
                    max={200}
                    step={5}
                    value={zoom}
                    onChange={(event) => setZoom(Number(event.target.value))}
                    aria-label="Zoom de la vista previa"
                    className="zoom-slider"
                  />
                  <span className="zoom-value">{zoom}%</span>
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => setZoom((current) => Math.min(200, current + 10))}
                    aria-label="Aumentar zoom"
                    title="Aumentar zoom"
                  >
                    <Plus size={15} />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    onClick={handleFit}
                    aria-label="Ajustar a la ventana"
                    title="Ajustar a la ventana"
                  >
                    <Maximize size={15} />
                  </button>
                </div>

                <div className="toolbar-group">
                  <button
                    type="button"
                    className={`icon-button${showGuides ? ' is-active' : ''}`}
                    onClick={() => setShowGuides((current) => !current)}
                    aria-pressed={showGuides}
                    aria-label="Mostrar guías de margen y tarjeta"
                    title="Guías de margen y tarjeta"
                  >
                    {showGuides ? <Eye size={16} /> : <EyeOff size={16} />}
                  </button>
                  <button
                    type="button"
                    className={`icon-button${showThumbs ? ' is-active' : ''}`}
                    onClick={() => setShowThumbs((current) => !current)}
                    aria-pressed={showThumbs}
                    aria-label="Mostrar miniaturas de todas las páginas"
                    title="Miniaturas de todas las páginas"
                  >
                    <LayoutGrid size={16} />
                  </button>
                </div>
              </div>

              <div
                className={`preview-scroll${prepared.pages.length === 0 ? ' is-empty' : ''}`}
                ref={previewScrollRef}
              >
                {prepared.pages.length === 0 ? (
                  <div className="empty-state">
                    <span className="empty-icon">
                      <Files size={26} />
                    </span>
                    <h3>Tu vista previa aparecerá aquí</h3>
                    <p>
                      {prepared.layout.error ??
                        'Añade nombres a la lista y ajusta el tamaño de la tarjeta para empezar.'}
                    </p>
                  </div>
                ) : page ? (
                  <>
                    {errors.length > 0 ? (
                      <div className="preview-banner">
                        <AlertTriangle size={16} />
                        <span>
                          {errors[0].message} La vista previa muestra la distribución,
                          pero aún no se puede exportar.
                        </span>
                      </div>
                    ) : null}
                    <div className="page-stage">
                      <div
                        className="page-sheet"
                        style={{ width: `${pageWidthPx}px` }}
                      >
                        <PagePreview
                          prepared={prepared}
                          pageIndex={pageIndex}
                          showGuides={showGuides}
                        />
                      </div>
                    </div>
                    <div className="page-caption">
                      <span>
                        Página {pageIndex + 1} de {prepared.pages.length} · A4{' '}
                        {config.print.orientation === 'portrait'
                          ? 'vertical'
                          : 'horizontal'}
                      </span>
                      <span>
                        {page.cards.length} tarjeta{page.cards.length === 1 ? '' : 's'}{' '}
                        en esta página
                      </span>
                    </div>
                  </>
                ) : null}
              </div>

              {showThumbs && prepared.pages.length > 0 ? (
                <PageThumbnails
                  prepared={prepared}
                  current={pageIndex}
                  onSelect={setPageIndex}
                />
              ) : null}
            </section>
          </div>
        </div>

        <PropertiesPanel
          panel={panel}
          onClose={closePanel}
          config={config}
          prepared={prepared}
          metrics={metrics}
          imageLoading={imageLoading}
          imageError={imageError}
          sampleLoading={sampleLoading}
          selectedId={selectedId}
          exporting={exporting}
          onSelect={handleSelect}
          onPickFile={handlePickFile}
          onLoadSample={handleLoadSample}
          onRemoveImage={handleRemoveImage}
          onAddImage={addImageLayer}
          onRemoveLayer={removeLayer}
          onToggleVisibility={toggleLayerVisibility}
          onPatchConfig={patchConfig}
          onPatchCard={patchCard}
          onPatchPrint={patchPrint}
          onPatchTemplate={patchTemplate}
          onPatchTextLayer={patchTextLayer}
          onPatchImageLayer={patchImageLayer}
          onPatchBackground={patchBackground}
          onToggleInitialLayer={toggleInitialLayer}
          onToggleShowName={toggleShowName}
          onMoveElement={moveElement}
          onPlaceElement={placeElement}
          onResetConfig={handleResetConfig}
          onExport={handleExport}
        />
      </main>

      {toast ? (
        <div className={`toast toast-${toast.tone}`} role="status">
          {toast.tone === 'success' ? (
            <CheckCircle2 size={18} />
          ) : toast.tone === 'error' ? (
            <AlertTriangle size={18} />
          ) : (
            <Info size={18} />
          )}
          <span>{toast.message}</span>
          <button
            type="button"
            className="toast-close"
            onClick={() => setToast(null)}
            aria-label="Cerrar aviso"
          >
            <X size={15} />
          </button>
        </div>
      ) : null}
    </div>
  );
}
