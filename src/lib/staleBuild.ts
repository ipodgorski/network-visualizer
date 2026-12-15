/**
 * Nowa wersja na GitHub Pages podmienia pliki z hashem w nazwie (np. HelpdeskConsole-D_MA1Eye.js).
 * Karta otwarta przed wdrożeniem szuka wtedy starego pliku i leniwe ładowanie kończy się błędem.
 * Wtedy wystarczy przeładować stronę – raz, żeby nie wpaść w pętlę, gdyby plik naprawdę zniknął.
 */
const KEY = 'stale-build-reload-at';
const COOLDOWN_MS = 30_000;

/** Czy błąd to nieudane pobranie modułu (komunikaty różnią się między przeglądarkami). */
export function isStaleChunkError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS/i.test(msg);
}

/** Przeładowuje stronę, jeśli nie robiliśmy tego przed chwilą. Zwraca true, gdy przeładowanie ruszyło. */
export function reloadForNewVersion(): boolean {
  try {
    const last = Number(sessionStorage.getItem(KEY) ?? 0);
    if (Date.now() - last < COOLDOWN_MS) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    // sessionStorage niedostępny (tryb prywatny) – przeładuj mimo to
  }
  location.reload();
  return true;
}
