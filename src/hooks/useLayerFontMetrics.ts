import { useEffect, useState } from 'react';
import type { AppConfig, FontFamily, FontMetrics } from '../domain/types';
import { fontKey } from '../domain/layers';
import { getCachedMetrics, loadFontMetrics } from '../fonts/metrics';

interface FontSpec {
  key: string;
  family: FontFamily;
  bold: boolean;
  italic: boolean;
}

/**
 * Collects the font variants used by the name template, the optional initial
 * and every extra text layer. Each layer has its own typography, so editor
 * selection boxes and centring need the metrics of all of them, not only the
 * name's font.
 */
function collectFontSpecs(config: AppConfig): FontSpec[] {
  const specs: FontSpec[] = [];
  const seen = new Set<string>();
  const add = (family: FontFamily, bold: boolean, italic: boolean) => {
    const key = fontKey(family, bold, italic);
    if (seen.has(key)) return;
    seen.add(key);
    specs.push({ key, family, bold, italic });
  };
  add(config.template.family, config.template.bold, config.template.italic);
  if (config.initialLayer) {
    add(
      config.initialLayer.fontFamily,
      config.initialLayer.bold,
      config.initialLayer.italic,
    );
  }
  for (const layer of config.extraTexts) {
    add(layer.fontFamily, layer.bold, layer.italic);
  }
  return specs;
}

/**
 * Loads and caches the metrics of every text layer font variant in the
 * document. Layers whose font cannot be measured fall back to the catalog
 * approximation through `textLayerBoxMm` / `resolveFontMetrics`.
 */
export function useLayerFontMetrics(
  config: AppConfig,
): Record<string, FontMetrics> {
  const specs = collectFontSpecs(config);
  const signature = specs
    .map((spec) => spec.key)
    .sort()
    .join(';');
  const [metricsByFont, setMetricsByFont] = useState<
    Record<string, FontMetrics>
  >(() => {
    const initial: Record<string, FontMetrics> = {};
    for (const spec of collectFontSpecs(config)) {
      const cached = getCachedMetrics(spec.family, spec.bold, spec.italic);
      if (cached) initial[spec.key] = cached;
    }
    return initial;
  });

  useEffect(() => {
    let active = true;
    for (const spec of specs) {
      const cached = getCachedMetrics(spec.family, spec.bold, spec.italic);
      if (cached) {
        setMetricsByFont((current) =>
          current[spec.key] === cached
            ? current
            : { ...current, [spec.key]: cached },
        );
        continue;
      }
      loadFontMetrics(spec.family, spec.bold, spec.italic)
        .then((metrics) => {
          if (!active) return;
          setMetricsByFont((current) =>
            current[spec.key] === metrics
              ? current
              : { ...current, [spec.key]: metrics },
          );
        })
        .catch(() => {
          // Keep the UI usable with the catalog fallback metrics.
        });
    }
    return () => {
      active = false;
    };
    // `signature` changes whenever the set of font variants changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  return metricsByFont;
}
