import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/App';
import { createDefaultConfig } from '../../src/domain/defaults';
import { prepareDocument } from '../../src/domain/document';
import { STORAGE_KEY } from '../../src/domain/persistence';
import { PT_TO_MM } from '../../src/domain/types';

vi.mock('../../src/lib/image', () => ({
  loadSampleBackground: vi.fn().mockRejectedValue(new Error('sin ejemplo')),
  readImageFile: vi.fn().mockRejectedValue(new Error('archivo inválido')),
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

function openPositionFields() {
  const details = screen.getByText('Posición y rotación').closest('details');
  if (!details) throw new Error('No se encontró el desplegable de posición.');
  details.open = true;
  return details;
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
    const user = userEvent.setup();
    const colour = screen.getByRole('textbox', { name: /Color hexadecimal/i });
    fireEvent.change(colour, { target: { value: '#ff0000' } });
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
    const user = userEvent.setup();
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
    openPositionFields();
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
    openPositionFields();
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
      clientX: 150,
      clientY: 210,
    });
    fireEvent.pointerMove(editor, {
      pointerId: 7,
      clientX: 165,
      clientY: 225,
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

    expect(screen.getByLabelText('Resumen del documento')).toHaveTextContent(
      '2 nombres',
    );
    expect(screen.getByRole('textbox', { name: /Lista de nombres/i })).toHaveValue(
      'Ana\nLuis',
    );
  });

  it('resets the stored configuration to the defaults', async () => {
    await renderApp();
    const user = userEvent.setup();
    const textarea = screen.getByRole('textbox', { name: /Lista de nombres/i });
    fireEvent.change(textarea, { target: { value: 'Ana\nLuis' } });

    await waitFor(() => {
      expect(screen.getByLabelText('Resumen del documento')).toHaveTextContent(
        '2 nombres',
      );
    });

    await user.click(
      screen.getByRole('button', { name: /Restablecer configuración guardada/i }),
    );

    await waitFor(() => {
      expect(screen.getByLabelText('Resumen del documento')).toHaveTextContent(
        '10 nombres',
      );
    });
    expect(screen.getByRole('textbox', { name: /Lista de nombres/i })).toHaveValue(
      createDefaultConfig().namesText,
    );
  });

  it('shows the simplified typography section with position collapsed', async () => {
    await renderApp();
    expect(screen.queryByText('Ajuste automático')).not.toBeInTheDocument();
    expect(screen.queryByText('Permitir desbordamiento')).not.toBeInTheDocument();
    expect(screen.queryByText('Alineación horizontal')).not.toBeInTheDocument();
    expect(screen.queryByText('Alineación vertical')).not.toBeInTheDocument();
    expect(screen.queryByText('Ancho máximo')).not.toBeInTheDocument();
    expect(screen.queryByText('Tamaño mínimo')).not.toBeInTheDocument();
    expect(screen.queryByText('Posición del nombre')).not.toBeInTheDocument();

    const details = screen.getByText('Posición y rotación').closest('details');
    expect(details).not.toBeNull();
    expect(details?.open).toBe(false);

    openPositionFields();
    expect(
      screen.getByRole('spinbutton', { name: /Posición X/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('spinbutton', { name: /Posición Y/i }),
    ).toBeInTheDocument();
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
