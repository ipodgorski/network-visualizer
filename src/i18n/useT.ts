/** Proste i18n: słownik + funkcja `lt` do tekstów z danych (LocalizedText). */
import { useCallback } from 'react';
import type { LocalizedText } from '../types';
import { useUi } from '../state/uiStore';
import { en } from './en';
import { pl, type DictKey } from './pl';

const dicts = { pl, en } as const;

export function useT() {
  const lang = useUi((s) => s.lang);
  const t = useCallback((key: DictKey) => dicts[lang][key], [lang]);
  const lt = useCallback((text: LocalizedText | undefined) => (text ? text[lang] : ''), [lang]);
  return { t, lt, lang };
}
