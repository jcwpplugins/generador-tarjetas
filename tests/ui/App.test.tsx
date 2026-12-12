import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/App';
import { createDefaultConfig } from '../../src/domain/defaults';
import { prepareDocument } from '../../src/domain/document';
import { STORAGE_KEY } from '../../src/domain/persistence';
import { PT_TO_MM } from '../../src/domain/types';
import { readImageFile } from '../../src/lib/image';

vi.mock('../../src/lib/image', () => ({
  loadSampleBackground: vi.fn().mockRejectedValue(new Error('sin ejemplo')),
  readImageFile: vi.fn(),
  formatBytes: (bytes: number) => `${bytes} B`,
}));

vi.mock('../../src/fonts/metrics', () => ({
  getCachedMetrics: () => null,
  loadFontMetrics: vi.fn().mockRejectedValue(new Error('sin fuentes')),
  loadFontBytes: vi.fn().mockRejectedValue(new Error('sin fuentes')),
  metricsFromBytes: vi.fn(),
  clearFontCaches: vi.fn(),
}));

function pageNames(container: HTMLElement): string[] {
  const texts = Array.from(
    container.querySelectorAll('.page-sheet .page-svg text'),
  )
    .map((node) => node.textContent ?? '')
    .filter((text) => text.length > 0);
  return texts.filter((text) => !text.startsWith('Sin imagen'));
}

async function renderApp() {
  const result = render(<App />);
  await screen.findByRole('button', { name: 'Generar vista previa' });
  return result;
}

async function openProp(label: string) {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: label }));
}

async function openPositionFields() {
  await openProp('Posición y rotación');
}

async function openStep(label: string) {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: label }));
}

function mockEditorRect(editor: SVGSVGElement) {
  Object.assign(editor, {
    getBoundingClientRect: () => ({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 300,
      bottom: 300,
      width: 300,
      height: 300,
      toJSON: () => ({}),
    }),
    setPointerCapture: vi.fn(),
    hasPointerCapture: () => false,
    releasePointerCapture: vi.fn(),
  });
}

/**
 * Converts card millimetres into client pixels for the mocked 300×300 editor.
 * The canvas is exactly the card, so there is no padding to compensate.
 */
function editorPoint(
  xMm: number,
  yMm: number,
  cardW = 50,
  cardH = 70,
): { clientX: number; clientY: number } {
  return {
    clientX: (xMm / cardW) * 300,
    clientY: (yMm / cardH) * 300,
  };
}

describe('application interface', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.innerWidth = 1400;
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('shows the 10-name / 12-per-sheet / 1-page summary on startup', async () => {
    await renderApp();
    const summary = screen.getByLabelText('Resumen del documento');
    expect(summary).toHaveTextContent('10 nombres');
    expect(summary).toHaveTextContent('12 por hoja');
    expect(summary).toHaveTextContent('1 página');
    expect(screen.getByRole('heading', { name: 'Vista previa' })).toBeInTheDocument();
    expect(screen.getByText('Página 1 de 1')).toBeInTheDocument();
  });

  it('renders all ten cards on the first preview page with the inherited style', async () => {
    const { container } = await renderApp();
    expect(pageNames(container)).toEqual([
      'María',
      'Carlos',
      'Valentina',
      'Santiago',
      'Luciana',
      'Mateo',
      'Camila',
      'Daniel',
      'Sofía',
      'Benjamín',
    ]);

    const firstPage = container.querySelector('.page-sheet .page-svg');
    expect(firstPage).not.toBeNull();
    const texts = Array.from(firstPage!.querySelectorAll('text')).filter(
      (node) => node.textContent === 'María',
    );
    expect(texts).toHaveLength(1);
    expect(texts[0].getAttribute('fill')).toBe('#ffffff');
    expect(texts[0].getAttribute('font-family')).toBe('Tarjetas Inter');
    expect(texts[0].getAttribute('font-size')).toBeTruthy();
  });

  it('shows the card editor and its inheritance note', async () => {
    const { container } = await renderApp();
    expect(screen.getByText('Tarjeta modelo')).toBeInTheDocument();
    expect(container.querySelector('.card-editor-svg')).not.toBeNull();
    expect(container.querySelectorAll('.card-editor-svg text')).toHaveLength(1);
    expect(screen.getByText(/se hereda/i)).toBeInTheDocument();
    expect(screen.getByText(/Edita el nombre una sola vez/i)).toBeInTheDocument();
  });

  it('draws preview text at the same card-relative geometry as the PDF model', async () => {
    const { container } = await renderApp();
    const prepared = prepareDocument(createDefaultConfig());
    const card = prepared.pages[0][0];
    const node = Array.from(
      container.querySelectorAll('.page-sheet .page-svg text'),
    ).find((element) => element.textContent === card.name);

    expect(node).toBeTruthy();
    expect(Number(node!.getAttribute('x'))).toBeCloseTo(
      card.rect.x + card.text.leftMm,
      5,
    );
    expect(Number(node!.getAttribute('y'))).toBeCloseTo(
      card.rect.y + card.text.baselineYmm,
      5,
    );
    expect(Number(node!.getAttribute('font-size'))).toBeCloseTo(
      card.text.fontSizePt * PT_TO_MM,
      5,
    );
  });

  it('updates the page count when names change and ignores blank lines', async () => {
    const { container } = await renderApp();
    await openStep('Nombres');
    const textarea = screen.getByRole('textbox', { name: /Lista de nombres/i });
    fireEvent.change(textarea, { target: { value: 'María\n\n  \nCarlos' } });

    await waitFor(() => {
      expect(screen.getByLabelText('Resumen del documento')).toHaveTextContent(
        '2 nombres',
      );
    });
    expect(screen.getByText('Página 1 de 1')).toBeInTheDocument();
    expect(pageNames(container)).toEqual(['María', 'Carlos']);
    expect(screen.getByText(/2 línea\(s\) vacía\(s\) ignorada/i)).toBeInTheDocument();
  });

  it('shows a validation error when the name list is empty', async () => {
    await renderApp();
    await openStep('Nombres');
    const textarea = screen.getByRole('textbox', { name: /Lista de nombres/i });
    fireEvent.change(textarea, { target: { value: '' } });

    await waitFor(() => {
      expect(
        screen.getAllByText(/Añade al menos un nombre/i).length,
      ).toBeGreaterThan(0);
    });
    expect(screen.getByText('Tu vista previa aparecerá aquí')).toBeInTheDocument();
  });

  it('recomputes to 1 landscape page for 10 names', async () => {
    await renderApp();
    await openStep('Tamaño y hoja');
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Horizontal' }));

    await waitFor(() => {
      expect(screen.getByLabelText('Resumen del documento')).toHaveTextContent(
        '1 página',
      );
    });
    expect(screen.getByText('Página 1 de 1')).toBeInTheDocument();
    expect(screen.getByText(/A4 horizontal/i)).toBeInTheDocument();
  });

  it('updates the preview text colour, weight and font family immediately', async () => {
    const { container } = await renderApp();
    await openStep('Elementos');
    const user = userEvent.setup();
    await openProp('Color');
    const colour = screen.getByRole('textbox', { name: /Color hexadecimal/i });
    fireEvent.change(colour, { target: { value: '#ff0000' } });
    await openProp('Fuente');
    await user.click(screen.getByRole('button', { name: 'Negrita' }));
    await user.click(screen.getByRole('button', { name: /Familia/ }));
    await user.click(screen.getByRole('option', { name: 'Montserrat' }));

    await waitFor(() => {
      const maria = Array.from(
        container.querySelectorAll('.page-sheet .page-svg text'),
      ).find((node) => node.textContent === 'María');
      expect(maria?.getAttribute('fill')).toBe('#ff0000');
      expect(maria?.getAttribute('font-weight')).toBe('700');
      expect(maria?.getAttribute('font-family')).toBe('Tarjetas Montserrat');
    });
  });

  it('previews every font in its own typeface and disables unsupported styles', async () => {
    const { container } = await renderApp();
    await openStep('Elementos');
    const user = userEvent.setup();
    await openProp('Fuente');
    const trigger = screen.getByRole('button', { name: /Familia/ });
    expect(trigger).toHaveTextContent('Inter');

    await user.click(trigger);
    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(16);
    const pacifico = screen.getByRole('option', { name: 'Pacifico' });
    expect(
      pacifico.querySelector('.font-option-name')?.getAttribute('style'),
    ).toContain('Tarjetas Pacifico');
    expect(
      screen.getByRole('option', { name: 'Bowlby One SC' })
        .querySelector('.font-option-name')
        ?.getAttribute('style'),
    ).toContain('Tarjetas Bowlby One SC');

    await user.click(pacifico);
    expect(screen.getByRole('button', { name: 'Negrita' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cursiva' })).toBeDisabled();
    expect(trigger).toHaveTextContent('Pacifico');

    await waitFor(() => {
      const maria = Array.from(
        container.querySelectorAll('.page-sheet .page-svg text'),
      ).find((node) => node.textContent === 'María');
      expect(maria?.getAttribute('font-family')).toBe('Tarjetas Pacifico');
      expect(maria?.getAttribute('font-weight')).toBe('400');
    });
  });

  it('moves the name with the arrow keys and updates the X coordinate', async () => {
    const { container } = await renderApp();
    await openStep('Elementos');
    await openPositionFields();
    const editor = container.querySelector('.card-editor-svg') as SVGSVGElement;
    expect(editor).not.toBeNull();
    fireEvent.keyDown(editor, { key: 'ArrowRight' });

    await waitFor(() => {
      expect(
        screen.getByRole('spinbutton', { name: /Posición X/i }),
      ).toHaveValue(25.5);
    });
  });

  it('moves the name by dragging it inside the card', async () => {
    const { container } = await renderApp();
    await openStep('Elementos');
    await openPositionFields();
    const editor = container.querySelector('.card-editor-svg') as SVGSVGElement;
    const handle = screen.getByTestId('text-drag-handle');
    Object.assign(editor, {
      getBoundingClientRect: () => ({
        x: 0,
        y: 0,
        left: 0,
        top: 0,
        right: 300,
        bottom: 300,
        width: 300,
        height: 300,
        toJSON: () => ({}),
      }),
      setPointerCapture: vi.fn(),
      hasPointerCapture: () => false,
      releasePointerCapture: vi.fn(),
    });

    fireEvent.pointerDown(handle, {
      button: 0,
      pointerId: 7,
      ...editorPoint(25, 35),
    });
    fireEvent.pointerMove(editor, {
      pointerId: 7,
      ...editorPoint(27.5, 38.5),
    });
    fireEvent.pointerUp(editor, { pointerId: 7 });

    await waitFor(() => {
      expect(
        screen.getByRole('spinbutton', { name: /Posición X/i }),
      ).toHaveValue(27.5);
      expect(
        screen.getByRole('spinbutton', { name: /Posición Y/i }),
      ).toHaveValue(52.5);
    });
  });

  it('restores the saved configuration after a reload', async () => {
    const first = await renderApp();
    await openStep('Nombres');
    const textarea = screen.getByRole('textbox', { name: /Lista de nombres/i });
    fireEvent.change(textarea, { target: { value: 'Ana\nLuis' } });

    await waitFor(
      () => {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        expect(raw).toBeTruthy();
        expect(JSON.parse(raw!).config.namesText).toBe('Ana\nLuis');
      },
      { timeout: 3000 },
    );

    first.unmount();
    await renderApp();
    await openStep('Nombres');

    expect(screen.getByLabelText('Resumen del documento')).toHaveTextContent(
      '2 nombres',
    );
    expect(screen.getByRole('textbox', { name: /Lista de nombres/i })).toHaveValue(
      'Ana\nLuis',
    );
  });

  it('resets the stored configuration to the defaults', async () => {
    await renderApp();
    await openStep('Nombres');
    const user = userEvent.setup();
    const textarea = screen.getByRole('textbox', { name: /Lista de nombres/i });
    fireEvent.change(textarea, { target: { value: 'Ana\nLuis' } });

    await waitFor(() => {
      expect(screen.getByLabelText('Resumen del documento')).toHaveTextContent(
        '2 nombres',
      );
    });

    await openStep('Revisar');
    await user.click(
      screen.getByRole('button', { name: /Restablecer configuración guardada/i }),
    );

    await waitFor(() => {
      expect(screen.getByLabelText('Resumen del documento')).toHaveTextContent(
        '10 nombres',
      );
    });
    await openStep('Nombres');
    expect(screen.getByRole('textbox', { name: /Lista de nombres/i })).toHaveValue(
      createDefaultConfig().namesText,
    );
  });

  it('shows only the selected element properties in the icon rail', async () => {
    await renderApp();
    await openStep('Elementos');
    expect(screen.queryByText('Ajuste automático')).not.toBeInTheDocument();
    expect(screen.queryByText('Permitir desbordamiento')).not.toBeInTheDocument();
    expect(screen.queryByText('Alineación horizontal')).not.toBeInTheDocument();
    expect(screen.queryByText('Alineación vertical')).not.toBeInTheDocument();
    expect(screen.queryByText('Ancho máximo')).not.toBeInTheDocument();
    expect(screen.queryByText('Tamaño mínimo')).not.toBeInTheDocument();
    expect(screen.queryByText('Posición del nombre')).not.toBeInTheDocument();

    expect(
      screen.getByRole('toolbar', { name: 'Propiedades del elemento' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('spinbutton', { name: /Posición X/i }),
    ).not.toBeInTheDocument();

    await openPositionFields();
    expect(
      screen.getByRole('spinbutton', { name: /Posición X/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('spinbutton', { name: /Posición Y/i }),
    ).toBeInTheDocument();
  });

  it('keeps the property popup closed until its icon is clicked', async () => {
    await renderApp();
    await openStep('Elementos');

    expect(
      screen.getByRole('toolbar', { name: 'Propiedades del elemento' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Fuente' })).not.toBeInTheDocument();

    await openProp('Fuente');
    expect(screen.getByRole('group', { name: 'Fuente' })).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Añadir texto/i }));
    expect(
      screen.getByRole('toolbar', { name: 'Propiedades del elemento' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Fuente' })).not.toBeInTheDocument();
  });

  it('keeps the global name list out of the element panel and in the header', async () => {
    vi.mocked(readImageFile).mockResolvedValueOnce({
      dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      mimeType: 'image/png',
      widthPx: 100,
      heightPx: 100,
      fileName: 'figura.png',
      sizeBytes: 10,
    });
    const { container } = await renderApp();
    await openStep('Elementos');
    const inputs = container.querySelectorAll('input[type="file"]');
    fireEvent.change(inputs[0], {
      target: { files: [new File(['x'], 'figura.png', { type: 'image/png' })] },
    });
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Quitar esta imagen/i }),
      ).toBeInTheDocument();
    });

    expect(
      screen.queryByRole('textbox', { name: /Lista de nombres/i }),
    ).not.toBeInTheDocument();

    await openStep('Nombres');
    expect(
      screen.getByLabelText('Propiedades: Nombres'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('textbox', { name: /Lista de nombres/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('list', { name: 'Elementos de la tarjeta' }),
    ).not.toBeInTheDocument();
  });

  it('opens the element list only from the header icon and closes it on pick', async () => {
    await renderApp();
    await openStep('Elementos');
    expect(screen.getByLabelText('Propiedades: Elementos')).toBeInTheDocument();
    expect(
      document.querySelector('.properties-backdrop'),
    ).not.toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getAllByRole('listitem')[0]);

    await waitFor(() => {
      expect(
        screen.queryByLabelText('Propiedades: Elementos'),
      ).not.toBeInTheDocument();
    });
    expect(
      screen.getByRole('toolbar', { name: 'Propiedades del elemento' }),
    ).toBeInTheDocument();
  });

  it('adds a text layer, edits it and removes it', async () => {
    const { container } = await renderApp();
    await openStep('Elementos');
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: /Añadir texto/i }));
    await openProp('Contenido');
    expect(
      screen.getByRole('textbox', { name: 'Contenido' }),
    ).toBeInTheDocument();

    const content = screen.getByRole('textbox', { name: 'Contenido' });
    fireEvent.change(content, { target: { value: 'Hola' } });

    await waitFor(() => {
      const painted = Array.from(
        container.querySelectorAll('.page-sheet .page-svg text'),
      ).filter((node) => node.textContent === 'Hola');
      expect(painted).toHaveLength(10);
    });

    await openProp('Color');
    fireEvent.change(screen.getByRole('textbox', { name: /Color hexadecimal/i }), {
      target: { value: '#00ff00' },
    });
    await waitFor(() => {
      const painted = Array.from(
        container.querySelectorAll('.page-sheet .page-svg text'),
      ).find((node) => node.textContent === 'Hola');
      expect(painted?.getAttribute('fill')).toBe('#00ff00');
    });

    await user.click(screen.getByRole('button', { name: /Quitar este texto/i }));
    await waitFor(() => {
      expect(
        Array.from(container.querySelectorAll('.page-sheet .page-svg text')).some(
          (node) => node.textContent === 'Hola',
        ),
      ).toBe(false);
    });
  });

  it('moves the selected text layer with the arrow keys', async () => {
    const { container } = await renderApp();
    await openStep('Elementos');
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Añadir texto/i }));

    const details = screen.getByRole('toolbar', {
      name: 'Propiedades del elemento',
    });
    expect(details).toBeInTheDocument();
    await openPositionFields();
    expect(screen.getByRole('spinbutton', { name: /Posición X/i })).toHaveValue(25);

    const editor = container.querySelector('.card-editor-svg') as SVGSVGElement;
    fireEvent.keyDown(editor, { key: 'ArrowRight' });

    await waitFor(() => {
      expect(screen.getByRole('spinbutton', { name: /Posición X/i })).toHaveValue(
        25.5,
      );
    });
  });

  it('resizes the selected text layer with a corner handle', async () => {
    const { container } = await renderApp();
    await openStep('Elementos');
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Añadir texto/i }));
    await openPositionFields();

    const editor = container.querySelector('.card-editor-svg') as SVGSVGElement;
    mockEditorRect(editor);
    const handle = container.querySelector(
      '[data-testid^="text-layer-"][data-testid$="-resize-3"]',
    ) as SVGRectElement;
    expect(handle).not.toBeNull();

    fireEvent.pointerDown(handle, {
      button: 0,
      pointerId: 11,
      clientX: 226,
      clientY: 157,
    });
    fireEvent.pointerMove(editor, {
      pointerId: 11,
      clientX: 302,
      clientY: 165,
    });
    fireEvent.pointerUp(editor, { pointerId: 11 });

    await openProp('Tamaño');
    await waitFor(() => {
      const size = Number(
        (screen.getByRole('spinbutton', { name: /Tamaño/i }) as HTMLInputElement)
          .value,
      );
      expect(size).toBeGreaterThan(20);
    });
  });

  it('rotates the selected text layer with the rotation handle', async () => {
    const { container } = await renderApp();
    await openStep('Elementos');
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Añadir texto/i }));
    await openPositionFields();

    const editor = container.querySelector('.card-editor-svg') as SVGSVGElement;
    mockEditorRect(editor);
    const handle = container.querySelector(
      '[data-testid^="text-layer-"][data-testid$="-rotate"]',
    ) as SVGCircleElement;
    expect(handle).not.toBeNull();

    fireEvent.pointerDown(handle, {
      button: 0,
      pointerId: 12,
      ...editorPoint(35, 35),
    });
    fireEvent.pointerMove(editor, {
      pointerId: 12,
      ...editorPoint(25, 45),
    });
    fireEvent.pointerUp(editor, { pointerId: 12 });

    await waitFor(() => {
      const rotation = Number(
        (
          screen.getByRole('spinbutton', {
            name: /Rotación/i,
          }) as HTMLInputElement
        ).value,
      );
      expect(rotation).toBeCloseTo(90, 0);
    });
  });

  it('resizes and rotates a decorative image with its handles', async () => {
    vi.mocked(readImageFile).mockResolvedValueOnce({
      dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      mimeType: 'image/png',
      widthPx: 100,
      heightPx: 100,
      fileName: 'figura.png',
      sizeBytes: 10,
    });
    const { container } = await renderApp();
    await openStep('Elementos');
    const inputs = container.querySelectorAll('input[type="file"]');
    fireEvent.change(inputs[0], {
      target: { files: [new File(['x'], 'figura.png', { type: 'image/png' })] },
    });
    await waitFor(() => {
      expect(readImageFile).toHaveBeenCalled();
    });
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Quitar esta imagen/i }),
      ).toBeInTheDocument();
    });
    expect(screen.queryByText(/archivo inválido/i)).not.toBeInTheDocument();

    const editor = container.querySelector('.card-editor-svg') as SVGSVGElement;
    mockEditorRect(editor);
    const resizeHandle = container.querySelector(
      '[data-testid^="image-layer-"][data-testid$="-resize-3"]',
    ) as SVGRectElement;
    expect(resizeHandle).not.toBeNull();
    fireEvent.pointerDown(resizeHandle, {
      button: 0,
      pointerId: 13,
      ...editorPoint(35, 45),
    });
    fireEvent.pointerMove(editor, {
      pointerId: 13,
      ...editorPoint(55, 65),
    });
    fireEvent.pointerUp(editor, { pointerId: 13 });

    await openProp('Tamaño');
    await waitFor(() => {
      const width = Number(
        (screen.getByRole('spinbutton', { name: /Ancho/i }) as HTMLInputElement)
          .value,
      );
      expect(width).toBeCloseTo(40, 0);
    });

    await openProp('Giro');
    const rotateHandle = container.querySelector(
      '[data-testid^="image-layer-"][data-testid$="-rotate"]',
    ) as SVGCircleElement;
    expect(rotateHandle).not.toBeNull();
    fireEvent.pointerDown(rotateHandle, {
      button: 0,
      pointerId: 14,
      ...editorPoint(35, 20.5),
    });
    fireEvent.pointerMove(editor, {
      pointerId: 14,
      ...editorPoint(45, 45),
    });
    fireEvent.pointerUp(editor, { pointerId: 14 });

    await waitFor(() => {
      const rotation = Number(
        (
          screen.getByRole('spinbutton', {
            name: /Rotación/i,
          }) as HTMLInputElement
        ).value,
      );
      expect(rotation).toBeCloseTo(90, 0);
    });
  });

  it('selects an element by clicking it on the card and opens its inspector', async () => {
    vi.mocked(readImageFile).mockResolvedValueOnce({
      dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      mimeType: 'image/png',
      widthPx: 100,
      heightPx: 100,
      fileName: 'figura.png',
      sizeBytes: 10,
    });
    const { container } = await renderApp();
    await openStep('Elementos');
    const inputs = container.querySelectorAll('input[type="file"]');
    fireEvent.change(inputs[0], {
      target: { files: [new File(['x'], 'figura.png', { type: 'image/png' })] },
    });
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Quitar esta imagen/i }),
      ).toBeInTheDocument();
    });

    const editor = container.querySelector('.card-editor-svg') as SVGSVGElement;
    mockEditorRect(editor);
    fireEvent.pointerDown(editor);
    await waitFor(() => {
      expect(screen.queryByLabelText(/Propiedades:/)).not.toBeInTheDocument();
    });

    await openStep('Fondo');
    const hit = container.querySelector(
      '[data-testid^="image-layer-handle-"]',
    ) as SVGRectElement;
    expect(hit).not.toBeNull();
    fireEvent.pointerDown(hit, {
      button: 0,
      pointerId: 21,
      clientX: 100,
      clientY: 100,
    });
    fireEvent.pointerUp(editor, { pointerId: 21 });

    await openProp('Tamaño');
    await waitFor(() => {
      expect(
        screen.getByRole('spinbutton', { name: /Ancho/i }),
      ).toBeInTheDocument();
    });
  });

  it('flips a decorative image horizontally and vertically from the inspector', async () => {
    vi.mocked(readImageFile).mockResolvedValueOnce({
      dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      mimeType: 'image/png',
      widthPx: 100,
      heightPx: 100,
      fileName: 'figura.png',
      sizeBytes: 10,
    });
    const { container } = await renderApp();
    await openStep('Elementos');
    const inputs = container.querySelectorAll('input[type="file"]');
    fireEvent.change(inputs[0], {
      target: { files: [new File(['x'], 'figura.png', { type: 'image/png' })] },
    });
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Quitar esta imagen/i }),
      ).toBeInTheDocument();
    });

    await openProp('Voltear');
    const horizontal = screen.getByRole('button', { name: /Voltear H/i });
    const vertical = screen.getByRole('button', { name: /Voltear V/i });
    expect(horizontal).toHaveAttribute('aria-pressed', 'false');
    expect(vertical).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(horizontal);
    await waitFor(() => {
      expect(horizontal).toHaveAttribute('aria-pressed', 'true');
    });
    await waitFor(() => {
      const transforms = Array.from(
        container.querySelectorAll('.page-sheet .page-svg image'),
      ).map((node) => node.getAttribute('transform') ?? '');
      expect(transforms.some((value) => value.includes('scale(-1 1)'))).toBe(true);
    });

    fireEvent.click(vertical);
    await waitFor(() => {
      expect(vertical).toHaveAttribute('aria-pressed', 'true');
    });
    await waitFor(() => {
      const transforms = Array.from(
        container.querySelectorAll('.page-sheet .page-svg image'),
      ).map((node) => node.getAttribute('transform') ?? '');
      expect(transforms.some((value) => value.includes('scale(-1 -1)'))).toBe(true);
    });

    await waitFor(
      () => {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        expect(raw).toBeTruthy();
        const saved = JSON.parse(raw!).config;
        expect(saved.extraImages[0].flipX).toBe(true);
        expect(saved.extraImages[0].flipY).toBe(true);
      },
      { timeout: 3000 },
    );
  });

  it('drags an image layer outside the card so only part of it shows', async () => {
    vi.mocked(readImageFile).mockResolvedValueOnce({
      dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      mimeType: 'image/png',
      widthPx: 100,
      heightPx: 100,
      fileName: 'figura.png',
      sizeBytes: 10,
    });
    const { container } = await renderApp();
    await openStep('Elementos');
    const inputs = container.querySelectorAll('input[type="file"]');
    fireEvent.change(inputs[0], {
      target: { files: [new File(['x'], 'figura.png', { type: 'image/png' })] },
    });
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Quitar esta imagen/i }),
      ).toBeInTheDocument();
    });

    const editor = container.querySelector('.card-editor-svg') as SVGSVGElement;
    mockEditorRect(editor);
    const handle = container.querySelector(
      '[data-testid^="image-layer-handle-"]',
    ) as SVGRectElement;
    fireEvent.pointerDown(handle, {
      button: 0,
      pointerId: 31,
      ...editorPoint(25, 35),
    });
    fireEvent.pointerMove(editor, {
      pointerId: 31,
      ...editorPoint(0, 35),
    });
    fireEvent.pointerUp(editor, { pointerId: 31 });

    await openProp('Posición');
    await waitFor(() => {
      expect(
        screen.getByRole('spinbutton', { name: /Posición X/i }),
      ).toHaveValue(-10);
    });
    const painted = container.querySelector(
      '.page-sheet .page-svg image[transform], .page-sheet .page-svg image',
    );
    expect(painted).not.toBeNull();
  });

  it('changes the transparency of the selected element', async () => {
    vi.mocked(readImageFile).mockResolvedValueOnce({
      dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      mimeType: 'image/png',
      widthPx: 100,
      heightPx: 100,
      fileName: 'figura.png',
      sizeBytes: 10,
    });
    const { container } = await renderApp();
    await openStep('Elementos');
    const inputs = container.querySelectorAll('input[type="file"]');
    fireEvent.change(inputs[0], {
      target: { files: [new File(['x'], 'figura.png', { type: 'image/png' })] },
    });
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Quitar esta imagen/i }),
      ).toBeInTheDocument();
    });

    await openProp('Transparencia');
    const opacity = screen.getByRole('slider', {
      name: /Transparencia/i,
    }) as HTMLInputElement;
    expect(opacity).toHaveValue('100');
    fireEvent.change(opacity, { target: { value: '40' } });

    await waitFor(() => {
      const images = Array.from(
        container.querySelectorAll('.page-sheet .page-svg image'),
      );
      expect(images.some((node) => node.getAttribute('opacity') === '0.4')).toBe(
        true,
      );
    });
  });

  it('enlarges an image layer beyond the card size', async () => {
    vi.mocked(readImageFile).mockResolvedValueOnce({
      dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      mimeType: 'image/png',
      widthPx: 100,
      heightPx: 100,
      fileName: 'figura.png',
      sizeBytes: 10,
    });
    const { container } = await renderApp();
    await openStep('Elementos');
    const inputs = container.querySelectorAll('input[type="file"]');
    fireEvent.change(inputs[0], {
      target: { files: [new File(['x'], 'figura.png', { type: 'image/png' })] },
    });
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Quitar esta imagen/i }),
      ).toBeInTheDocument();
    });

    const editor = container.querySelector('.card-editor-svg') as SVGSVGElement;
    mockEditorRect(editor);
    const handle = container.querySelector(
      '[data-testid^="image-layer-"][data-testid$="-resize-3"]',
    ) as SVGRectElement;
    fireEvent.pointerDown(handle, {
      button: 0,
      pointerId: 41,
      ...editorPoint(35, 45),
    });
    // Drag far past the card edge: the layer must keep growing.
    fireEvent.pointerMove(editor, {
      pointerId: 41,
      ...editorPoint(120, 130),
    });
    fireEvent.pointerUp(editor, { pointerId: 41 });

    await openProp('Tamaño');
    await waitFor(() => {
      const width = Number(
        (screen.getByRole('spinbutton', { name: /Ancho/i }) as HTMLInputElement)
          .value,
      );
      expect(width).toBeGreaterThan(50);
    });
  });

  it('deselects the element when clicking outside it', async () => {
    const { container } = await renderApp();
    await openStep('Elementos');
    const editor = container.querySelector('.card-editor-svg') as SVGSVGElement;
    fireEvent.pointerDown(editor);

    await waitFor(() => {
      expect(screen.queryByLabelText(/Propiedades:/)).not.toBeInTheDocument();
    });
  });

  it('switches the card background to a solid colour and keeps export enabled', async () => {
    const { container } = await renderApp();
    await openStep('Fondo');
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Color sólido' }));
    fireEvent.change(
      screen.getByRole('textbox', { name: /Color de fondo hexadecimal/i }),
      { target: { value: '#00ff00' } },
    );

    expect(
      screen.queryByText(/Selecciona una imagen de fondo/i),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText('Resumen del documento')).toHaveTextContent(
      'Listo para exportar',
    );

    await waitFor(() => {
      const fills = Array.from(
        container.querySelectorAll('.page-sheet .page-svg rect'),
      ).map((node) => node.getAttribute('fill'));
      expect(fills).toContain('#00ff00');
    });
  });

  it('persists added layers after a reload', async () => {
    const first = await renderApp();
    await openStep('Elementos');
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Añadir texto/i }));
    await openProp('Contenido');
    fireEvent.change(screen.getByRole('textbox', { name: 'Contenido' }), {
      target: { value: 'Hola' },
    });

    await waitFor(
      () => {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        expect(raw).toBeTruthy();
        const saved = JSON.parse(raw!).config;
        expect(saved.extraTexts).toHaveLength(1);
        expect(saved.extraTexts[0].text).toBe('Hola');
      },
      { timeout: 3000 },
    );

    first.unmount();
    const second = await renderApp();
    await openStep('Elementos');
    expect(
      Array.from(
        second.container.querySelectorAll('.page-sheet .page-svg text'),
      ).some((node) => node.textContent === 'Hola'),
    ).toBe(true);
  });

  it('warns that the image is missing and blocks export', async () => {
    await renderApp();
    const user = userEvent.setup();
    expect(screen.getAllByText(/Selecciona una imagen de fondo/i).length).toBeGreaterThan(
      0,
    );
    await user.click(screen.getByRole('button', { name: 'Exportar PDF' }));
    const toast = await screen.findByRole('status');
    expect(toast).toHaveTextContent(/imagen de fondo/i);
  });
});
