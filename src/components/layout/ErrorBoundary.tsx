/**
 * Siatka bezpieczeństwa: błąd w jednym komponencie nie może zostawić czarnego ekranu.
 * Zamiast tego pokazujemy krótki komunikat i przyciski, którymi da się wrócić do pracy.
 */
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { useHelpdesk } from '../../state/helpdeskStore';
import { useScenario } from '../../state/scenarioStore';
import { useUi } from '../../state/uiStore';
import { isStaleChunkError, reloadForNewVersion } from '../../lib/staleBuild';

const TXT = {
  pl: {
    title: 'Ups, coś poszło nie tak',
    body: 'Ten widok napotkał błąd. Twoje postępy są zapisane. Spróbuj wrócić do listy zgłoszeń albo odśwież stronę.',
    back: 'Wróć do listy',
    reload: 'Odśwież stronę',
    details: 'Szczegóły błędu (przydadzą się przy zgłaszaniu)',
    newVersion: 'Jest nowa wersja strony – wczytuję ją…',
  },
  en: {
    title: 'Oops, something went wrong',
    body: 'This view hit an error. Your progress is saved. Try going back to the ticket list or reload the page.',
    back: 'Back to the list',
    reload: 'Reload the page',
    details: 'Error details (useful when reporting it)',
    newVersion: 'A new version of the site is available – loading it…',
  },
};

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Strona sprzed wdrożenia szuka starego pliku – przeładuj raz zamiast pokazywać błąd
    if (isStaleChunkError(error) && reloadForNewVersion()) return;
    console.error('[ErrorBoundary]', error, info.componentStack);
  }

  private recover = () => {
    // Wracamy do bezpiecznego stanu: bez otwartego zgłoszenia i scenariusza (kolejka dnia pracy zostaje)
    const hd = useHelpdesk.getState();
    if (hd.active) hd.backToInbox();
    useScenario.getState().close();
    useUi.getState().select(null);
    this.setState({ error: null });
  };

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const x = TXT[useUi.getState().lang === 'en' ? 'en' : 'pl'];
    const stale = isStaleChunkError(error);
    return (
      <div role="alert" className="grid h-full place-items-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-ink-600 bg-ink-900 p-5 shadow-2xl">
          <h1 className="text-lg font-semibold text-white">{x.title}</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">{stale ? x.newVersion : x.body}</p>
          <div className="mt-4 flex gap-2">
            <button onClick={this.recover} className="flex-1 rounded-lg bg-accent py-2 text-sm font-semibold text-ink-950">
              {x.back}
            </button>
            <button onClick={() => location.reload()} className="flex-1 rounded-lg border border-ink-600 py-2 text-sm text-slate-300 hover:bg-ink-800">
              {x.reload}
            </button>
          </div>
          <details className="mt-4 text-xs text-slate-500">
            <summary className="cursor-pointer">{x.details}</summary>
            <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-[11px] text-slate-400">{error.message}</pre>
          </details>
        </div>
      </div>
    );
  }
}
