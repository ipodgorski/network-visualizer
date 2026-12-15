/**
 * Notatka w zgłoszeniu – szablon i prosta ocena (czy opisano objaw, sprawdzenia, przyczynę i rozwiązanie).
 * UPROSZCZENIE: ocena sprawdza tylko, czy każda część ma treść (min. 3 słowa); nie rozumie tekstu.
 */
import type { Lang, LocalizedText, Ticket, TicketVariant } from '../types';

export const NOTE_PARTS: { key: string; label: LocalizedText }[] = [
  { key: 'symptom', label: { pl: 'Objaw', en: 'Symptom' } },
  { key: 'checked', label: { pl: 'Co sprawdziłem', en: 'What I checked' } },
  { key: 'cause', label: { pl: 'Przyczyna', en: 'Cause' } },
  { key: 'fix', label: { pl: 'Rozwiązanie', en: 'Solution' } },
];

export const noteTemplate = (lang: Lang) => NOTE_PARTS.map((p) => `${p.label[lang]}: `).join('\n');

const words = (s: string) => s.split(/\s+/).filter((w) => w.length > 1).length;

/** Które części notatki są uzupełnione. Bez szablonu: długa notatka liczy się jako dwie części. */
export function noteParts(note: string): boolean[] {
  const lines = note.split('\n');
  const found = NOTE_PARTS.map((p) => {
    const re = new RegExp(`^\\s*(${p.label.pl}|${p.label.en})\\s*:(.*)$`, 'i');
    const i = lines.findIndex((l) => re.test(l));
    if (i < 0) return null;
    // Treść: reszta linii + kolejne linie do następnego nagłówka
    let text = re.exec(lines[i])![2];
    for (let j = i + 1; j < lines.length && !NOTE_PARTS.some((q) => new RegExp(`^\\s*(${q.label.pl}|${q.label.en})\\s*:`, 'i').test(lines[j])); j++) text += ' ' + lines[j];
    return words(text) >= 3;
  });
  if (found.every((f) => f === null)) {
    const n = words(note);
    return [n >= 8, n >= 20, false, false];
  }
  return found.map((f) => !!f);
}

export const noteScore = (note: string) => noteParts(note).filter(Boolean).length;

/** Punkty za notatkę: 0–1 części −10, 2–3 części −5, komplet 0. */
export const notePenalty = (note: string) => {
  const n = noteScore(note);
  return n >= 4 ? 0 : n >= 2 ? -5 : -10;
};

/** Przykładowa dobra notatka – pokazywana w podsumowaniu. */
export function exampleNote(t: Ticket, v: TicketVariant, fixLabel: LocalizedText | undefined, lang: Lang): string {
  const steps = v.idealPath.map((s) => s.replace(/^[^\p{L}\p{N}]+/u, '')).join(', ');
  return [
    `${NOTE_PARTS[0].label[lang]}: ${t.subject[lang]}.`,
    `${NOTE_PARTS[1].label[lang]}: ${steps}.`,
    `${NOTE_PARTS[2].label[lang]}: ${v.inShort[lang]}`,
    `${NOTE_PARTS[3].label[lang]}: ${fixLabel ? fixLabel[lang] : '—'}.`,
  ].join('\n');
}
