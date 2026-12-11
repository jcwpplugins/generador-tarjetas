import { useEffect, useState } from 'react';
import type { FontFamily, FontMetrics } from '../domain/types';
import { getCachedMetrics, loadFontMetrics } from '../fonts/metrics';

export interface FontMetricsState {
  metrics: FontMetrics | null;
  loading: boolean;
  error: string | null;
}

/**
 * Loads the real metrics of the selected font variant. Everything that needs
 * precise text measurements (preview, auto-fit, PDF) uses the same metrics.
 */
export function useFontMetrics(
  family: FontFamily,
  bold: boolean,
  italic: boolean,
): FontMetricsState {
  const [state, setState] = useState<FontMetricsState>(() => ({
    metrics: getCachedMetrics(family, bold, italic),
    loading: !getCachedMetrics(family, bold, italic),
    error: null,
  }));

  useEffect(() => {
    const cached = getCachedMetrics(family, bold, italic);
    if (cached) {
      setState({ metrics: cached, loading: false, error: null });
      return;
    }

    let active = true;
    setState({ metrics: null, loading: true, error: null });
    loadFontMetrics(family, bold, italic)
      .then((metrics) => {
        if (active) setState({ metrics, loading: false, error: null });
      })
      .catch((error: unknown) => {
        if (active) {
          setState({
            metrics: null,
            loading: false,
            error:
              error instanceof Error
                ? error.message
                : 'No se pudieron cargar las fuentes.',
          });
        }
      });

    return () => {
      active = false;
    };
  }, [family, bold, italic]);

  return state;
}
