import { describe, expect, it } from 'vitest';
import { countNames, firstLetter, parseNames } from '../src/domain/names';

describe('name list parsing', () => {
  it('trims names and ignores empty lines', () => {
    const parsed = parseNames('  María  \n\n   \nCarlos\n\t\nValentina   \n');
    expect(parsed.names).toEqual(['María', 'Carlos', 'Valentina']);
    expect(parsed.ignoredLines).toBe(3);
  });

  it('preserves accents and Unicode characters', () => {
    const names = ['Sofía', 'Benjamín', 'Ñandú', 'José Ángel', 'Zoë', 'Müller'];
    expect(parseNames(names.join('\n')).names).toEqual(names);
  });

  it('preserves compound names and internal spaces', () => {
    const parsed = parseNames('María José Pérez\n  Ana   de la Cruz  ');
    expect(parsed.names).toEqual(['María José Pérez', 'Ana   de la Cruz']);
  });

  it('supports CRLF, CR and a UTF-8 BOM', () => {
    expect(parseNames('\uFEFFMaría\r\nCarlos\rValentina\n').names).toEqual([
      'María',
      'Carlos',
      'Valentina',
    ]);
  });

  it('keeps deliberate duplicate names as separate cards', () => {
    expect(parseNames('María\nMaría\nCarlos').names).toEqual([
      'María',
      'María',
      'Carlos',
    ]);
  });

  it('treats an empty or whitespace-only list as zero names', () => {
    expect(parseNames('').names).toEqual([]);
    expect(parseNames('  \n\t\n \u00a0 ').names).toEqual([]);
    expect(countNames('María\r\n\r\nCarlos')).toBe(2);
  });

  it('does not interpret HTML or JavaScript as markup', () => {
    const parsed = parseNames('<script>alert(1)</script>\n<img src=x onerror=alert(1)>');
    expect(parsed.names).toEqual([
      '<script>alert(1)</script>',
      '<img src=x onerror=alert(1)>',
    ]);
  });

  it('keeps emoji and other astral Unicode characters intact', () => {
    expect(parseNames('María 🎉\n李小龙\nДаниил').names).toEqual([
      'María 🎉',
      '李小龙',
      'Даниил',
    ]);
  });

  it('extracts the first letter preserving accents and astral characters', () => {
    expect(firstLetter('María')).toBe('M');
    expect(firstLetter('  Ángel  ')).toBe('Á');
    expect(firstLetter('李小龙')).toBe('李');
    expect(firstLetter('🎉 Fiesta')).toBe('🎉');
    expect(firstLetter('   ')).toBe('');
  });
});
