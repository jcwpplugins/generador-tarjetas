/**
 * Name-list parsing. A name is a single non-empty line; surrounding whitespace
 * is removed, but the original order, internal spaces, accents and Unicode
 * characters are preserved. Duplicated lines are kept: the user may legitimately
 * need two identical cards.
 */
export interface ParsedNames {
  names: string[];
  totalLines: number;
  ignoredLines: number;
}

export function parseNames(text: string): ParsedNames {
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
  // A single trailing newline is a writing artefact, not an empty name line.
  if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
  const names: string[] = [];

  for (const line of lines) {
    // Trim regular whitespace plus common invisible spaces around the name.
    const trimmed = line.replace(/^[\s\u200B\uFEFF]+|[\s\u200B\uFEFF]+$/g, '');
    if (trimmed.length > 0) names.push(trimmed);
  }

  return {
    names,
    totalLines: lines.length,
    ignoredLines: lines.length - names.length,
  };
}

export function countNames(text: string): number {
  return parseNames(text).names.length;
}

/** First Unicode character of a name, used by the optional initial layer. */
export function firstLetter(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length === 0) return '';
  return Array.from(trimmed)[0] ?? '';
}
