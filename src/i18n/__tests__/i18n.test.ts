import { describe, expect, it } from 'vitest';
import { en } from '../en';
import { pl } from '../pl';

/** Wszystkie słowniki interfejsu z src/i18n/ui – każdy eksport ma postać { pl: {...}, en: {...} }. */
const modules = import.meta.glob<Record<string, { pl: unknown; en: unknown }>>('../ui/*.ts', { eager: true });

/** Spłaszczona lista kluczy z typem wartości, np. „apps.explorer:string”. */
function shape(v: unknown, prefix = ''): string[] {
  if (v && typeof v === 'object' && !Array.isArray(v)) return Object.entries(v).flatMap(([k, x]) => shape(x, prefix ? `${prefix}.${k}` : k));
  return [`${prefix}:${Array.isArray(v) ? 'array' : typeof v}`];
}

describe('tłumaczenia', () => {
  it('główny słownik: te same klucze PL i EN', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(pl).sort());
  });

  const dicts = Object.entries(modules).flatMap(([file, mod]) => Object.entries(mod).map(([name, d]) => [`${file.replace('../ui/', '')} → ${name}`, d] as const));

  it('są słowniki do sprawdzenia', () => {
    expect(dicts.length).toBeGreaterThanOrEqual(10);
  });

  it.each(dicts)('%s: PL i EN mają te same klucze i typy', (_name, d) => {
    expect(shape(d.en).sort()).toEqual(shape(d.pl).sort());
  });

  it.each(dicts)('%s: żaden tekst nie jest pusty', (_name, d) => {
    for (const lang of [d.pl, d.en]) {
      const empty = shape(lang).filter((k) => k.endsWith(':string')).map((k) => k.split(':')[0]).filter((path) => path.split('.').reduce<unknown>((o, key) => (o as Record<string, unknown>)[key], lang) === '');
      expect(empty).toEqual([]);
    }
  });
});
