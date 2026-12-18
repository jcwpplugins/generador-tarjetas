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

async function openProp(label: string | RegExp) {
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
    const listbox = screen.getByRole('listbox');
    expect(listbox.parentElement).toBe(document.body);
    expect(listbox.style.position).toBe('fixed');
    expect(listbox.closest('.card-prop-pop')).toBeNull();
    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(22);
    const pacifico = screen.getByRole('option', { name: 'Pacifico' });
    expect(
      pacifico.querySelector('.font-option-name')?.getAttribute('style'),
    ).toContain('Tarjetas Pacifico');
    const times = screen.getByRole('option', { name: 'Times New Roman' });
    expect(
      times.querySelector('.font-option-name')?.getAttribute('style'),
    ).toContain('Tarjetas Times New Roman');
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

  it('previews Times New Roman with its real bold and italic cuts', async () => {
    const { container } = await renderApp();
    await openStep('Elementos');
    const user = userEvent.setup();
    await openProp('Fuente');
    await user.click(screen.getByRole('button', { name: /Familia/ }));
    await user.click(screen.getByRole('option', { name: 'Times New Roman' }));

    expect(screen.getByRole('button', { name: 'Negrita' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Cursiva' })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Negrita' }));
    await user.click(screen.getByRole('button', { name: 'Cursiva' }));

    await waitFor(() => {
      const times = Array.from(
        container.querySelectorAll('.page-sheet .page-svg text'),
      ).find(
        (node) =>
          node.getAttribute('font-family') === 'Tarjetas Times New Roman',
      );
      expect(times?.getAttribute('font-weight')).toBe('700');
      expect(times?.getAttribute('font-style')).toBe('italic');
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

  it('hides a text layer with the eye and restores it without losing it', async () => {
    const { container } = await renderApp();
    await openStep('Elementos');
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: /Añadir texto/i }));
    await openProp('Contenido');
    fireEvent.change(screen.getByRole('textbox', { name: 'Contenido' }), {
      target: { value: 'Hola' },
    });
    await waitFor(() => {
      expect(
        Array.from(
          container.querySelectorAll('.page-sheet .page-svg text'),
        ).filter((node) => node.textContent === 'Hola'),
      ).toHaveLength(10);
    });

    await user.click(screen.getByRole('button', { name: 'Ocultar elemento' }));
    await waitFor(() => {
      expect(
        Array.from(
          container.querySelectorAll('.page-sheet .page-svg text'),
        ).some((node) => node.textContent === 'Hola'),
      ).toBe(false);
    });
    expect(
      screen.getByRole('button', { name: 'Mostrar elemento' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Mostrar elemento' }));
    await waitFor(() => {
      expect(
        Array.from(
          container.querySelectorAll('.page-sheet .page-svg text'),
        ).filter((node) => node.textContent === 'Hola'),
      ).toHaveLength(10);
    });
  });

  it('keeps the name listed and selected while the eye hides it', async () => {
    const { container } = await renderApp();
    await openStep('Elementos');
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Ocultar elemento' }));
    await waitFor(() => {
      expect(pageNames(container)).toHaveLength(0);
    });

    const list = screen.getByRole('list', { name: 'Elementos de la tarjeta' });
    const nameRow = Array.from(list.querySelectorAll('[role="listitem"]')).find(
      (node) => node.textContent?.includes('Nombre'),
    );
    expect(nameRow).toBeTruthy();
    expect(nameRow).toHaveClass('is-hidden');
    const listEye = nameRow!.parentElement?.querySelector('.element-hide');
    expect(listEye).toHaveClass('is-off');
    expect(listEye?.querySelector('svg')).toHaveClass('lucide-eye-off');
    expect(
      screen.getByRole('toolbar', { name: 'Propiedades del elemento' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Mostrar elemento' }));
    await waitFor(() => {
      expect(pageNames(container).length).toBeGreaterThan(0);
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

  it('sets the background image opacity from the Fondo panel', async () => {
    vi.mocked(readImageFile).mockResolvedValueOnce({
      dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      mimeType: 'image/png',
      widthPx: 100,
      heightPx: 100,
      fileName: 'fondo.png',
      sizeBytes: 10,
    });
    const { container } = await renderApp();
    await openStep('Fondo');
    const input = document.querySelector(
      '.properties-body input[type="file"]',
    ) as HTMLInputElement;
    expect(input).not.toBeNull();
    fireEvent.change(input, {
      target: { files: [new File(['x'], 'fondo.png', { type: 'image/png' })] },
    });

    const slider = await screen.findByRole('slider', {
      name: /Opacidad de la imagen de fondo/i,
    });
    expect(slider).toHaveValue('100');

    fireEvent.change(slider, { target: { value: '40' } });

    expect(slider).toHaveValue('40');
    await waitFor(() => {
      const opacities = Array.from(
        container.querySelectorAll('.card-editor-svg image'),
      ).map((node) => node.getAttribute('opacity'));
      expect(opacities).toContain('0.4');
    });
  });

  it('saves a design, lists it on reload and reopens it for editing', async () => {
    const first = await renderApp();
    const user = userEvent.setup();

    await openStep('Nombres');
    fireEvent.change(
      screen.getByRole('textbox', { name: /Lista de nombres/i }),
      { target: { value: 'Ana\nLuis' } },
    );
    await user.click(screen.getByRole('button', { name: 'Guardar el diseño' }));
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Diseño guardado');
    });
    first.unmount();

    render(<App />);
    const list = await screen.findByRole('list', { name: 'Diseños guardados' });
    expect(list).toBeInTheDocument();
    expect(list.querySelectorAll('.design-thumb svg')).toHaveLength(1);
    expect(
      screen.getByRole('button', { name: 'Editar el diseño Diseño 1' }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Editar el diseño Diseño 1' }),
    );
    await screen.findByRole('button', { name: 'Generar vista previa' });
    await openStep('Nombres');
    expect(
      screen.getByRole('textbox', { name: /Lista de nombres/i }),
    ).toHaveValue('Ana\nLuis');
  });

  it('creates a new design from the list and returns to it', async () => {
    const first = await renderApp();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Guardar el diseño' }));
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Diseño guardado');
    });
    first.unmount();

    render(<App />);
    await screen.findByRole('list', { name: 'Diseños guardados' });
    await user.click(
      screen.getByRole('button', { name: 'Crear un nuevo diseño' }),
    );
    await screen.findByRole('button', { name: 'Generar vista previa' });

    await user.click(
      screen.getByRole('button', { name: 'Volver a la lista de diseños' }),
    );
    const list = await screen.findByRole('list', { name: 'Diseños guardados' });
    expect(list.querySelectorAll('.design-card')).toHaveLength(2);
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

  it('adds and removes the optional Inicial de nombre layer separately from the name', async () => {
    const { container } = await renderApp();
    await openStep('Nombres');
    const textarea = screen.getByRole('textbox', { name: /Lista de nombres/i });
    fireEvent.change(textarea, { target: { value: 'Ana\nLuis' } });

    await waitFor(() => {
      expect(pageNames(container)).toEqual(['Ana', 'Luis']);
    });

    const checkbox = screen.getByRole('checkbox', {
      name: /Mostrar Inicial de nombre/i,
    });
    expect(checkbox).not.toBeChecked();

    const user = userEvent.setup();
    await user.click(checkbox);
    expect(checkbox).toBeChecked();

    await waitFor(() => {
      const texts = pageNames(container);
      expect(texts).toHaveLength(4);
      expect(texts).toEqual(expect.arrayContaining(['Ana', 'Luis', 'A', 'L']));
    });

    await openStep('Elementos');
    expect(screen.getAllByText('Inicial de nombre').length).toBeGreaterThan(0);

    await openStep('Nombres');
    await user.click(
      screen.getByRole('checkbox', { name: /Mostrar Inicial de nombre/i }),
    );
    await waitFor(() => {
      expect(pageNames(container)).toEqual(['Ana', 'Luis']);
    });
  });

  it('keeps the initial layer own style, position and order when toggled off and on', async () => {
    const { container } = await renderApp();
    const user = userEvent.setup();
    await openStep('Nombres');
    fireEvent.change(
      screen.getByRole('textbox', { name: /Lista de nombres/i }),
      { target: { value: 'Ana\nLuis' } },
    );
    await waitFor(() => {
      expect(pageNames(container)).toEqual(['Ana', 'Luis']);
    });

    await user.click(
      screen.getByRole('checkbox', { name: /Mostrar Inicial de nombre/i }),
    );
    await waitFor(() => {
      expect(pageNames(container)).toEqual(
        expect.arrayContaining(['Ana', 'Luis', 'A', 'L']),
      );
    });

    // Give the initial layer its own font, weight, colour, size and position.
    await openStep('Elementos');
    await openProp('Fuente');
    await user.click(screen.getByRole('button', { name: /Familia/ }));
    await user.click(
      screen.getByRole('option', { name: 'Times New Roman' }),
    );
    await user.click(screen.getByRole('button', { name: 'Negrita' }));
    await openProp('Color');
    fireEvent.change(
      screen.getByRole('textbox', { name: /Color hexadecimal/i }),
      { target: { value: '#00ff00' } },
    );
    await openProp('Tamaño');
    fireEvent.change(screen.getByRole('spinbutton', { name: /Tamaño/i }), {
      target: { value: '30' },
    });
    await openPositionFields();
    fireEvent.change(
      screen.getByRole('spinbutton', { name: /Posición X/i }),
      { target: { value: '9' } },
    );
    fireEvent.change(
      screen.getByRole('spinbutton', { name: /Posición Y/i }),
      { target: { value: '13' } },
    );

    const initialNode = () =>
      Array.from(
        container.querySelectorAll('.page-sheet .page-svg text'),
      ).find((node) => node.textContent === 'A');

    await waitFor(() => {
      const initial = initialNode();
      expect(initial?.getAttribute('fill')).toBe('#00ff00');
      expect(initial?.getAttribute('font-family')).toBe(
        'Tarjetas Times New Roman',
      );
      expect(initial?.getAttribute('font-weight')).toBe('700');
      expect(Number(initial?.getAttribute('font-size'))).toBeCloseTo(
        30 * PT_TO_MM,
        4,
      );
      const cardRect = prepareDocument(createDefaultConfig()).pages[0][0].rect;
      expect(Number(initial?.getAttribute('x'))).toBeCloseTo(
        cardRect.x + 9,
        6,
      );
      expect(Number(initial?.getAttribute('y'))).toBeCloseTo(
        cardRect.y + 13,
        6,
      );
    });

    // Put the initial above a text layer, then hide and show it again.
    await user.click(screen.getByRole('button', { name: /Añadir texto/i }));
    await openProp('Contenido');
    fireEvent.change(screen.getByRole('textbox', { name: 'Contenido' }), {
      target: { value: 'Hola' },
    });
    await openStep('Elementos');
    await user.click(
      screen.getByRole('button', { name: 'Subir Inicial de nombre' }),
    );
    const list = screen.getByRole('list', {
      name: 'Elementos de la tarjeta',
    });
    const rowLabels = (target: HTMLElement) =>
      Array.from(target.querySelectorAll('.element-name')).map(
        (node) => node.textContent,
      );
    expect(rowLabels(list)).toEqual(['Inicial de nombre', 'Texto', 'Nombre']);

    const initialRow = Array.from(
      list.querySelectorAll('[role="listitem"]'),
    ).find((node) => node.textContent?.includes('Inicial de nombre'));
    expect(initialRow).toBeTruthy();
    await user.click(initialRow!);
    await waitFor(() => {
      expect(
        screen.queryByLabelText('Propiedades: Elementos'),
      ).not.toBeInTheDocument();
    });

    await openStep('Nombres');
    const checkbox = screen.getByRole('checkbox', {
      name: /Mostrar Inicial de nombre/i,
    });
    await user.click(checkbox);
    expect(checkbox).not.toBeChecked();
    await waitFor(() => {
      expect(pageNames(container)).not.toContain('A');
      expect(pageNames(container)).not.toContain('L');
      const editorTexts = Array.from(
        container.querySelectorAll('.card-editor-svg text'),
      ).map((node) => node.textContent);
      expect(editorTexts).not.toContain('A');
    });

    await openStep('Elementos');
    const hiddenList = screen.getByRole('list', {
      name: 'Elementos de la tarjeta',
    });
    const hiddenInitialRow = Array.from(
      hiddenList.querySelectorAll('[role="listitem"]'),
    ).find((node) => node.textContent?.includes('Inicial de nombre'));
    expect(hiddenInitialRow).toBeTruthy();
    expect(hiddenInitialRow).toHaveClass('is-hidden');

    await openStep('Nombres');
    await user.click(
      screen.getByRole('checkbox', { name: /Mostrar Inicial de nombre/i }),
    );
    expect(
      screen.getByRole('checkbox', { name: /Mostrar Inicial de nombre/i }),
    ).toBeChecked();
    await waitFor(() => {
      const initial = initialNode();
      expect(initial).toBeDefined();
      expect(initial?.getAttribute('fill')).toBe('#00ff00');
      expect(initial?.getAttribute('font-family')).toBe(
        'Tarjetas Times New Roman',
      );
      expect(initial?.getAttribute('font-weight')).toBe('700');
      expect(Number(initial?.getAttribute('font-size'))).toBeCloseTo(
        30 * PT_TO_MM,
        4,
      );
      const editorInitial = Array.from(
        container.querySelectorAll('.card-editor-svg text'),
      ).find((node) => node.textContent === 'A');
      expect(editorInitial?.getAttribute('fill')).toBe('#00ff00');
    });

    // Selection, own position values and stacking order are restored.
    expect(
      screen.getByRole('toolbar', { name: 'Propiedades del elemento' }),
    ).toBeInTheDocument();
    await openStep('Elementos');
    const restoredList = screen.getByRole('list', {
      name: 'Elementos de la tarjeta',
    });
    expect(rowLabels(restoredList)).toEqual([
      'Inicial de nombre',
      'Texto',
      'Nombre',
    ]);
    await openProp('Tamaño');
    expect(screen.getByRole('spinbutton', { name: /Tamaño/i })).toHaveValue(30);
    await openPositionFields();
    expect(
      screen.getByRole('spinbutton', { name: /Posición X/i }),
    ).toHaveValue(9);
    expect(
      screen.getByRole('spinbutton', { name: /Posición Y/i }),
    ).toHaveValue(13);

    await waitFor(
      () => {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        expect(raw).toBeTruthy();
        const saved = JSON.parse(raw!).config;
        expect(saved.showInitial).toBe(true);
        expect(saved.initialLayer).toMatchObject({
          fontFamily: 'times-new-roman',
          fontSizePt: 30,
          color: '#00ff00',
          bold: true,
          xMm: 9,
          yMm: 13,
        });
        expect(saved.elementOrder).toEqual([
          'name',
          expect.any(String),
          'initial',
        ]);
      },
      { timeout: 3000 },
    );
  });

  it('hides the name without losing its properties or stacking position', async () => {
    const { container } = await renderApp();
    const user = userEvent.setup();
    await openStep('Nombres');
    fireEvent.change(
      screen.getByRole('textbox', { name: /Lista de nombres/i }),
      { target: { value: 'Ana\nLuis' } },
    );
    await waitFor(() => {
      expect(pageNames(container)).toEqual(['Ana', 'Luis']);
    });

    await openStep('Elementos');
    await openProp('Color');
    fireEvent.change(
      screen.getByRole('textbox', { name: /Color hexadecimal/i }),
      { target: { value: '#ff0000' } },
    );
    await waitFor(() => {
      const ana = Array.from(
        container.querySelectorAll('.page-sheet .page-svg text'),
      ).find((node) => node.textContent === 'Ana');
      expect(ana?.getAttribute('fill')).toBe('#ff0000');
    });

    await user.click(screen.getByRole('button', { name: /adir texto/i }));
    await openProp('Contenido');
    fireEvent.change(screen.getByRole('textbox', { name: 'Contenido' }), {
      target: { value: 'Hola' },
    });
    await openStep('Elementos');

    const list = screen.getByRole('list', {
      name: 'Elementos de la tarjeta',
    });
    const rowLabels = () =>
      Array.from(list.querySelectorAll('.element-name')).map(
        (node) => node.textContent,
      );
    expect(rowLabels()).toEqual(['Texto', 'Nombre']);

    await user.click(screen.getByRole('button', { name: 'Subir Nombre' }));
    await waitFor(() => {
      expect(rowLabels()).toEqual(['Nombre', 'Texto']);
      expect(pageNames(container).slice(0, 2)).toEqual(['Hola', 'Ana']);
    });

    const nameRow = Array.from(
      list.querySelectorAll('[role="listitem"]'),
    ).find((node) => node.textContent?.includes('Nombre'));
    expect(nameRow).toBeTruthy();
    await user.click(nameRow!);

    await openStep('Nombres');
    const showName = screen.getByRole('checkbox', {
      name: /Mostrar nombre/i,
    });
    expect(showName).toBeChecked();
    await user.click(showName);

    await waitFor(() => {
      expect(pageNames(container)).toEqual(['Hola', 'Hola']);
      const editorTexts = Array.from(
        container.querySelectorAll('.card-editor-svg text'),
      ).map((node) => node.textContent);
      expect(editorTexts).not.toContain('Ana');
    });

    await openStep('Elementos');
    const hiddenList = screen.getByRole('list', {
      name: 'Elementos de la tarjeta',
    });
    const hiddenNameRow = Array.from(
      hiddenList.querySelectorAll('[role="listitem"]'),
    ).find((node) => node.textContent?.includes('Nombre'));
    expect(hiddenNameRow).toBeTruthy();
    expect(hiddenNameRow).toHaveClass('is-hidden');

    await openStep('Nombres');
    await user.click(
      screen.getByRole('checkbox', { name: /Mostrar nombre/i }),
    );

    await waitFor(() => {
      expect(pageNames(container)).toEqual(['Hola', 'Ana', 'Hola', 'Luis']);
      const ana = Array.from(
        container.querySelectorAll('.page-sheet .page-svg text'),
      ).find((node) => node.textContent === 'Ana');
      expect(ana?.getAttribute('fill')).toBe('#ff0000');
    });
    expect(
      screen.getByRole('toolbar', { name: 'Propiedades del elemento' }),
    ).toBeInTheDocument();

    await waitFor(
      () => {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        expect(raw).toBeTruthy();
        const saved = JSON.parse(raw!).config;
        expect(saved.showName).toBe(true);
        expect(saved.template.color).toBe('#ff0000');
        expect(saved.elementOrder[saved.elementOrder.length - 1]).toBe('name');
      },
      { timeout: 3000 },
    );
  });

  it('centers the selected name, text, initial and image layers on the card', async () => {
    const { container } = await renderApp();
    const user = userEvent.setup();
    const cardRect = prepareDocument(createDefaultConfig()).pages[0][0].rect;

    // Nombre: the template aligns middle/center, so centring sets the card
    // centre directly.
    await openStep('Elementos');
    await openPositionFields();
    fireEvent.change(screen.getByRole('spinbutton', { name: /Posición X/i }), {
      target: { value: '10' },
    });
    fireEvent.change(screen.getByRole('spinbutton', { name: /Posición Y/i }), {
      target: { value: '10' },
    });
    await user.click(
      screen.getByRole('button', { name: 'Centrar horizontalmente' }),
    );
    await user.click(
      screen.getByRole('button', { name: 'Centrar verticalmente' }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole('spinbutton', { name: /Posición X/i }),
      ).toHaveValue(25);
      expect(
        screen.getByRole('spinbutton', { name: /Posición Y/i }),
      ).toHaveValue(35);
    });

    // Texto adicional: baseline-anchored, so the helper centres its real box.
    await user.click(screen.getByRole('button', { name: /Añadir texto/i }));
    await openPositionFields();
    fireEvent.change(screen.getByRole('spinbutton', { name: /Posición X/i }), {
      target: { value: '5' },
    });
    fireEvent.change(screen.getByRole('spinbutton', { name: /Posición Y/i }), {
      target: { value: '10' },
    });
    await user.click(
      screen.getByRole('button', { name: 'Centrar horizontalmente' }),
    );
    await user.click(
      screen.getByRole('button', { name: 'Centrar verticalmente' }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole('spinbutton', { name: /Posición X/i }),
      ).toHaveValue(19.18);
      expect(
        screen.getByRole('spinbutton', { name: /Posición Y/i }),
      ).toHaveValue(36.27);
    });

    // Inicial de nombre: own layer baseline anchor and letter metrics.
    await openStep('Nombres');
    await user.click(
      screen.getByRole('checkbox', { name: /Mostrar Inicial de nombre/i }),
    );
    await waitFor(() => {
      expect(pageNames(container)).toEqual(
        expect.arrayContaining(['M', 'C']),
      );
    });
    await openPositionFields();
    fireEvent.change(screen.getByRole('spinbutton', { name: /Posición X/i }), {
      target: { value: '4' },
    });
    fireEvent.change(screen.getByRole('spinbutton', { name: /Posición Y/i }), {
      target: { value: '8' },
    });
    await user.click(
      screen.getByRole('button', { name: 'Centrar horizontalmente' }),
    );
    await user.click(
      screen.getByRole('button', { name: 'Centrar verticalmente' }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole('spinbutton', { name: /Posición X/i }),
      ).toHaveValue(23.25);
      expect(
        screen.getByRole('spinbutton', { name: /Posición Y/i }),
      ).toHaveValue(36.91);
    });

    // Imagen decorativa: 100×100 source becomes a 20×20 mm layer.
    vi.mocked(readImageFile).mockResolvedValueOnce({
      dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      mimeType: 'image/png',
      widthPx: 100,
      heightPx: 100,
      fileName: 'figura.png',
      sizeBytes: 10,
    });
    await openStep('Elementos');
    const fileInputs = container.querySelectorAll('input[type="file"]');
    fireEvent.change(fileInputs[0], {
      target: { files: [new File(['x'], 'figura.png', { type: 'image/png' })] },
    });
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Quitar esta imagen/i }),
      ).toBeInTheDocument();
    });
    await openProp('Posición');
    fireEvent.change(screen.getByRole('spinbutton', { name: /Posición X/i }), {
      target: { value: '3' },
    });
    fireEvent.change(screen.getByRole('spinbutton', { name: /Posición Y/i }), {
      target: { value: '4' },
    });
    await user.click(
      screen.getByRole('button', { name: 'Centrar horizontalmente' }),
    );
    await user.click(
      screen.getByRole('button', { name: 'Centrar verticalmente' }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole('spinbutton', { name: /Posición X/i }),
      ).toHaveValue(15);
      expect(
        screen.getByRole('spinbutton', { name: /Posición Y/i }),
      ).toHaveValue(25);
    });
    const layerImage = container.querySelector(
      '.page-sheet .page-svg image[preserveAspectRatio="none"]',
    );
    expect(Number(layerImage?.getAttribute('x'))).toBeCloseTo(
      cardRect.x + 15,
      5,
    );
    expect(Number(layerImage?.getAttribute('y'))).toBeCloseTo(
      cardRect.y + 25,
      5,
    );
  });

  it('shows persistent centring flags as active and detaches them when moved manually', async () => {
    await renderApp();
    const user = userEvent.setup();
    await openStep('Elementos');
    await openPositionFields();
    const horizontal = () =>
      screen.getByRole('button', { name: 'Centrar horizontalmente' });
    const vertical = () =>
      screen.getByRole('button', { name: 'Centrar verticalmente' });
    const posX = () =>
      screen.getByRole('spinbutton', { name: /Posici.n X/i }) as HTMLInputElement;
    const posY = () =>
      screen.getByRole('spinbutton', { name: /Posici.n Y/i }) as HTMLInputElement;

    expect(horizontal()).toHaveAttribute('aria-pressed', 'false');
    expect(vertical()).toHaveAttribute('aria-pressed', 'false');

    await user.click(horizontal());
    await user.click(vertical());
    await waitFor(() => {
      expect(horizontal()).toHaveAttribute('aria-pressed', 'true');
      expect(vertical()).toHaveAttribute('aria-pressed', 'true');
      expect(horizontal()).toHaveClass('is-active');
      expect(vertical()).toHaveClass('is-active');
      expect(posX()).toHaveValue(25);
      expect(posY()).toHaveValue(35);
    });

    await waitFor(
      () => {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        expect(raw).toBeTruthy();
        const saved = JSON.parse(raw!).config;
        expect(saved.template.centerX).toBe(true);
        expect(saved.template.centerY).toBe(true);
      },
      { timeout: 3000 },
    );

    // Editing only X detaches the horizontal axis and keeps vertical active.
    fireEvent.change(posX(), { target: { value: '12' } });
    await waitFor(() => {
      expect(horizontal()).toHaveAttribute('aria-pressed', 'false');
      expect(vertical()).toHaveAttribute('aria-pressed', 'true');
      expect(posX()).toHaveValue(12);
      expect(posY()).toHaveValue(35);
    });
    await waitFor(
      () => {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        const saved = JSON.parse(raw!).config;
        expect(saved.template.centerX).toBe(false);
        expect(saved.template.centerY).toBe(true);
      },
      { timeout: 3000 },
    );

    fireEvent.change(posY(), { target: { value: '14' } });
    await waitFor(() => {
      expect(vertical()).toHaveAttribute('aria-pressed', 'false');
      expect(posY()).toHaveValue(14);
    });

    // Toggling the button back on centres the element again.
    await user.click(horizontal());
    await waitFor(() => {
      expect(horizontal()).toHaveAttribute('aria-pressed', 'true');
      expect(posX()).toHaveValue(25);
    });
    await user.click(horizontal());
    await waitFor(() => {
      expect(horizontal()).toHaveAttribute('aria-pressed', 'false');
    });
  });

  it('detaches only the moved axis when nudging a centred text layer with the keyboard', async () => {
    const { container } = await renderApp();
    const user = userEvent.setup();
    await openStep('Elementos');
    await user.click(screen.getByRole('button', { name: /A.adir texto/i }));
    await openPositionFields();
    const horizontal = () =>
      screen.getByRole('button', { name: 'Centrar horizontalmente' });
    const vertical = () =>
      screen.getByRole('button', { name: 'Centrar verticalmente' });
    await user.click(horizontal());
    await user.click(vertical());
    await waitFor(() => {
      expect(horizontal()).toHaveAttribute('aria-pressed', 'true');
      expect(vertical()).toHaveAttribute('aria-pressed', 'true');
    });
    const editor = container.querySelector('.card-editor-svg') as SVGSVGElement;
    fireEvent.keyDown(editor, { key: 'ArrowRight' });
    await waitFor(() => {
      expect(horizontal()).toHaveAttribute('aria-pressed', 'false');
      expect(vertical()).toHaveAttribute('aria-pressed', 'true');
    });
    fireEvent.keyDown(editor, { key: 'ArrowDown' });
    await waitFor(() => {
      expect(vertical()).toHaveAttribute('aria-pressed', 'false');
    });
  });

  it('detaches only the dragged axis when dragging a centred name', async () => {
    const { container } = await renderApp();
    const user = userEvent.setup();
    await openStep('Elementos');
    await openPositionFields();
    const horizontal = () =>
      screen.getByRole('button', { name: 'Centrar horizontalmente' });
    const vertical = () =>
      screen.getByRole('button', { name: 'Centrar verticalmente' });
    await user.click(horizontal());
    await user.click(vertical());
    await waitFor(() => {
      expect(horizontal()).toHaveAttribute('aria-pressed', 'true');
      expect(vertical()).toHaveAttribute('aria-pressed', 'true');
    });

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
      pointerId: 71,
      ...editorPoint(25, 35),
    });
    fireEvent.pointerMove(editor, {
      pointerId: 71,
      ...editorPoint(30, 35),
    });
    fireEvent.pointerUp(editor, { pointerId: 71 });

    await waitFor(() => {
      expect(horizontal()).toHaveAttribute('aria-pressed', 'false');
      expect(vertical()).toHaveAttribute('aria-pressed', 'true');
      expect(
        screen.getByRole('spinbutton', { name: /Posici.n X/i }),
      ).toHaveValue(30);
      expect(
        screen.getByRole('spinbutton', { name: /Posici.n Y/i }),
      ).toHaveValue(35);
    });
  });

  it('shows the initial layer horizontal centring active and keeps it across size changes in editor and preview', async () => {
    const { container } = await renderApp();
    const user = userEvent.setup();
    const cardRect = prepareDocument(createDefaultConfig()).pages[0][0].rect;
    await openStep('Nombres');
    await user.click(
      screen.getByRole('checkbox', { name: /Mostrar Inicial de nombre/i }),
    );
    await openStep('Elementos');
    await openPositionFields();
    const horizontal = () =>
      screen.getByRole('button', { name: 'Centrar horizontalmente' });
    await waitFor(() => {
      expect(horizontal()).toHaveAttribute('aria-pressed', 'true');
    });
    const initialX = () =>
      Number(
        (screen.getByRole('spinbutton', { name: /Posici.n X/i }) as HTMLInputElement)
          .value,
      );
    const before = initialX();

    await openProp(/^Tama.o$/i);
    fireEvent.change(screen.getByRole('spinbutton', { name: /Tama.o/i }), {
      target: { value: '30' },
    });
    await openPositionFields();
    await waitFor(() => {
      expect(horizontal()).toHaveAttribute('aria-pressed', 'true');
      expect(initialX()).not.toBeCloseTo(before, 1);
    });

    const previewInitial = Array.from(
      container.querySelectorAll('.page-sheet .page-svg text'),
    ).find((node) => node.textContent === 'M');
    const editorInitial = Array.from(
      container.querySelectorAll('.card-editor-svg text'),
    ).find((node) => node.textContent === 'M');
    expect(previewInitial).toBeDefined();
    expect(editorInitial).toBeDefined();
    const previewX = Number(previewInitial!.getAttribute('x')) - cardRect.x;
    const editorX = Number(editorInitial!.getAttribute('x'));
    expect(editorX).toBeCloseTo(previewX, 5);
    expect(editorX).toBeCloseTo(initialX(), 1);
  });

  it('recomputes persistent centring when a text layer changes content and size', async () => {
    const { container } = await renderApp();
    const user = userEvent.setup();
    const cardRect = prepareDocument(createDefaultConfig()).pages[0][0].rect;
    await openStep('Elementos');
    await user.click(screen.getByRole('button', { name: /A.adir texto/i }));
    await openProp('Contenido');
    fireEvent.change(screen.getByRole('textbox', { name: 'Contenido' }), {
      target: { value: 'Hola' },
    });
    await openPositionFields();
    const horizontal = () =>
      screen.getByRole('button', { name: 'Centrar horizontalmente' });
    const vertical = () =>
      screen.getByRole('button', { name: 'Centrar verticalmente' });
    const posX = () =>
      screen.getByRole('spinbutton', { name: /Posici.n X/i }) as HTMLInputElement;
    const posY = () =>
      screen.getByRole('spinbutton', { name: /Posici.n Y/i }) as HTMLInputElement;
    await user.click(horizontal());
    await user.click(vertical());
    await waitFor(() => {
      expect(horizontal()).toHaveAttribute('aria-pressed', 'true');
      expect(vertical()).toHaveAttribute('aria-pressed', 'true');
    });
    const xBefore = posX().value;
    const yBefore = posY().value;

    await openProp(/^Tama.o$/i);
    fireEvent.change(screen.getByRole('spinbutton', { name: /Tama.o/i }), {
      target: { value: '24' },
    });
    await openPositionFields();
    await waitFor(() => {
      expect(horizontal()).toHaveAttribute('aria-pressed', 'true');
      expect(vertical()).toHaveAttribute('aria-pressed', 'true');
      expect(posX().value).not.toBe(xBefore);
      expect(posY().value).not.toBe(yBefore);
    });

    const previewText = Array.from(
      container.querySelectorAll('.page-sheet .page-svg text'),
    ).find((node) => node.textContent === 'Hola');
    const editorText = Array.from(
      container.querySelectorAll('.card-editor-svg text'),
    ).find((node) => node.textContent === 'Hola');
    expect(previewText).toBeDefined();
    expect(editorText).toBeDefined();
    const previewX = Number(previewText!.getAttribute('x')) - cardRect.x;
    const previewY = Number(previewText!.getAttribute('y')) - cardRect.y;
    expect(Number(editorText!.getAttribute('x'))).toBeCloseTo(previewX, 5);
    expect(Number(editorText!.getAttribute('y'))).toBeCloseTo(previewY, 5);
    expect(previewX).toBeCloseTo(Number(posX().value), 1);
    expect(previewY).toBeCloseTo(Number(posY().value), 1);
  });

  it('fits the initial editor frame to its real baseline glyph box', async () => {
    const { container } = await renderApp();
    const user = userEvent.setup();
    await openStep('Nombres');
    await user.click(
      screen.getByRole('checkbox', { name: /Mostrar Inicial de nombre/i }),
    );
    await waitFor(() => {
      expect(
        container.querySelector('[data-testid="initial-layer-resize-0"]'),
      ).not.toBeNull();
    });
    const topLeft = container.querySelector(
      '[data-testid="initial-layer-resize-0"]',
    )!;
    const bottomRight = container.querySelector(
      '[data-testid="initial-layer-resize-3"]',
    )!;
    const left = Number(topLeft.getAttribute('x')) + 1.3;
    const top = Number(topLeft.getAttribute('y')) + 1.3;
    const width =
      Number(bottomRight.getAttribute('x')) -
      Number(topLeft.getAttribute('x'));
    const height =
      Number(bottomRight.getAttribute('y')) -
      Number(topLeft.getAttribute('y'));
    // The initial starts at 30 % of the card height with the template's 18 pt
    // Inter fallback metrics (0.55 em advance, 800/200 ascent/descent).
    const widthExpected = 0.55 * 18 * PT_TO_MM;
    const ascentExpected = 0.8 * 18 * PT_TO_MM;
    const heightExpected = 1.0 * 18 * PT_TO_MM;
    const xExpected = (50 - widthExpected) / 2;
    expect(left).toBeCloseTo(xExpected, 5);
    expect(top).toBeCloseTo(70 * 0.3 - ascentExpected, 5);
    expect(width).toBeCloseTo(widthExpected, 5);
    expect(height).toBeCloseTo(heightExpected, 5);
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
