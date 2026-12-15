import { beforeEach, describe, expect, it } from 'vitest';
import { useHelpdesk } from '../helpdeskStore';
import { useHistory, type HistoryEntry } from '../historyStore';
import { exportProgress, importProgress, mergeProgress, parseProgress, PROGRESS_APP } from '../progress';

const entry = (at: number, ticketId = 'account-locked', score = 80): HistoryEntry => ({ at, ticketId, variantId: 'lockout', category: 'ad', score, timeMs: 60000, hints: 0, wrongFixes: 0, satisfaction: 4, mode: 'learn' });

beforeEach(() => {
  useHelpdesk.setState({ solved: {}, best: {} });
  useHistory.setState({ entries: [], shifts: [] });
});

describe('eksport / import postępów', () => {
  it('eksport → import daje te same dane', () => {
    useHelpdesk.setState({ solved: { 'account-locked': 2 }, best: { 'account-locked': { score: 90, timeMs: 50000, commands: 3 } } });
    useHistory.setState({ entries: [entry(2), entry(1)] });
    const text = JSON.stringify(exportProgress(new Date('2026-12-15T10:00:00Z')));
    const r = parseProgress(text);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.skipped).toBe(0);
    expect(r.data.solved).toEqual({ 'account-locked': 2 });
    expect(r.data.history).toHaveLength(2);
  });

  it('odrzuca obcy plik, zły JSON i nowszą wersję', () => {
    expect(parseProgress('nie json')).toEqual({ ok: false, error: 'json' });
    expect(parseProgress(JSON.stringify({ app: 'inna-aplikacja' }))).toEqual({ ok: false, error: 'format' });
    expect(parseProgress(JSON.stringify({ app: PROGRESS_APP, version: 99 }))).toEqual({ ok: false, error: 'version' });
  });

  it('pomija nieznane zgłoszenia i błędne wpisy, resztę wczytuje', () => {
    const r = parseProgress(JSON.stringify({ app: PROGRESS_APP, version: 1, solved: { 'account-locked': 1, 'nie-ma-takiego': 3 }, best: { 'account-locked': { score: 500, timeMs: 1 } }, history: [entry(5), { at: 'x' }], shifts: [] }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.solved).toEqual({ 'account-locked': 1 });
    expect(r.data.best).toEqual({});
    expect(r.data.history).toHaveLength(1);
    expect(r.skipped).toBe(3);
  });

  it('łączenie: większa liczba rozwiązań, lepszy wynik, historia bez duplikatów', () => {
    const m = mergeProgress(
      { solved: { a: 1, b: 3 }, best: { a: { score: 70, timeMs: 1000, commands: 1 } }, history: [entry(3), entry(1)], shifts: [] },
      { solved: { a: 2, b: 1 }, best: { a: { score: 90, timeMs: 2000, commands: 2 } }, history: [entry(3), entry(2)], shifts: [] },
    );
    expect(m.solved).toEqual({ a: 2, b: 3 });
    expect(m.best.a.score).toBe(90);
    expect(m.history.map((e) => e.at)).toEqual([3, 2, 1]);
  });

  it('import zapisuje dane w sklepach aplikacji', () => {
    const r = parseProgress(JSON.stringify({ app: PROGRESS_APP, version: 1, solved: { 'mouse-dead': 1 }, best: {}, history: [entry(7, 'mouse-dead')], shifts: [] }));
    if (!r.ok) throw new Error('parse');
    const res = importProgress(r.data);
    expect(res).toEqual({ tickets: 1, entries: 1 });
    expect(useHelpdesk.getState().solved['mouse-dead']).toBe(1);
    expect(useHistory.getState().entries[0].ticketId).toBe('mouse-dead');
  });
});
