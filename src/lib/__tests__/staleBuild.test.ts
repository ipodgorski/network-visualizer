// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isStaleChunkError, reloadForNewVersion } from '../staleBuild';

describe('stara wersja strony po wdrożeniu', () => {
  afterEach(() => {
    sessionStorage.clear();
    vi.unstubAllGlobals();
  });

  it('rozpoznaje błąd pobrania modułu w Chrome, Safari i Firefoksie', () => {
    expect(isStaleChunkError(new TypeError('Failed to fetch dynamically imported module: https://x/assets/HelpdeskConsole-D_MA1Eye.js'))).toBe(true);
    expect(isStaleChunkError(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(isStaleChunkError(new TypeError('error loading dynamically imported module'))).toBe(true);
    expect(isStaleChunkError(new TypeError("Cannot read properties of undefined (reading 'checks')"))).toBe(false);
  });

  it('przeładowuje stronę raz, a drugi raz w ciągu 30 s już nie (bez pętli)', () => {
    const reload = vi.fn<() => void>();
    vi.stubGlobal('location', { ...location, reload });
    expect(reloadForNewVersion()).toBe(true);
    expect(reloadForNewVersion()).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
