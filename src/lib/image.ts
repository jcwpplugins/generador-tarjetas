import type { BackgroundImage } from '../domain/types';
import { SAMPLE_BACKGROUND_PATH } from '../domain/defaults';
import { dataUrlToBytes, detectImageMime } from './binary';

const IMAGE_EXTENSIONS = /\.(png|jpe?g)$/i;

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.readAsDataURL(file);
  });
}

function decodeImage(
  dataUrl: string,
): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () =>
      resolve({
        width: image.naturalWidth || image.width,
        height: image.naturalHeight || image.height,
      });
    image.onerror = () =>
      reject(
        new Error(
          'El archivo no se pudo interpretar como imagen. Usa un PNG o JPG válido.',
        ),
      );
    image.src = dataUrl;
  });
}

export async function readImageFile(file: File): Promise<BackgroundImage> {
  const looksSupported =
    file.type === 'image/png' ||
    file.type === 'image/jpeg' ||
    IMAGE_EXTENSIONS.test(file.name);
  if (!looksSupported) {
    throw new Error('Formato no admitido. Selecciona un archivo PNG, JPG o JPEG.');
  }
  if (file.size === 0) {
    throw new Error('El archivo está vacío.');
  }

  const dataUrl = await readAsDataUrl(file);
  let bytes: Uint8Array;
  try {
    bytes = dataUrlToBytes(dataUrl);
  } catch {
    throw new Error('No se pudo leer la imagen. Vuelve a intentarlo.');
  }
  const mimeType = detectImageMime(bytes);
  if (!mimeType) {
    throw new Error(
      'El contenido del archivo no es un PNG o JPG válido, aunque la extensión lo parezca.',
    );
  }

  const dimensions = await decodeImage(dataUrl);
  if (dimensions.width <= 0 || dimensions.height <= 0) {
    throw new Error('La imagen no tiene dimensiones válidas.');
  }

  return {
    dataUrl,
    mimeType,
    widthPx: dimensions.width,
    heightPx: dimensions.height,
    fileName: file.name || (mimeType === 'image/png' ? 'imagen.png' : 'imagen.jpg'),
    sizeBytes: file.size,
  };
}

export async function loadSampleBackground(
  fetchImpl: typeof fetch = fetch,
): Promise<BackgroundImage> {
  const response = await fetchImpl(SAMPLE_BACKGROUND_PATH);
  if (!response.ok) {
    throw new Error('No se pudo cargar el diseño de ejemplo.');
  }
  const blob = await response.blob();
  const file = new File([blob], 'diseno-ejemplo.png', { type: 'image/png' });
  return readImageFile(file);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
