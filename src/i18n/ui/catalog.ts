/** Teksty katalogu zgłoszeń (poziomy trudności). */
export const catalogTxt = {
  pl: {
    level: 'Poziom',
    names: { 1: 'podstawy', 2: 'średni', 3: 'trudny' } as Record<number, string>,
    locked: 'zablokowany',
    progress: (n: number, lvl: number, max: number) => `Rozwiąż ${max} różnych zgłoszeń z poziomu ${lvl}, żeby odblokować kolejny: ${n}/${max}`,
    all: 'Wszystkie poziomy',
    allHint: 'Pokaż i losuj także zablokowane zgłoszenia',
  },
  en: {
    level: 'Level',
    names: { 1: 'basics', 2: 'medium', 3: 'hard' } as Record<number, string>,
    locked: 'locked',
    progress: (n: number, lvl: number, max: number) => `Solve ${max} different level ${lvl} tickets to unlock the next one: ${n}/${max}`,
    all: 'All levels',
    allHint: 'Show and draw locked tickets too',
  },
};
