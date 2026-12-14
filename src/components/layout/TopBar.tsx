import { useT } from '../../i18n/useT';
import { useUi } from '../../state/uiStore';
import { ScenarioPicker } from '../scenarios/ScenarioPicker';

/** Górny pasek: nazwa, scenariusze, ruch w tle, przełącznik języka. */
export function TopBar() {
  const { t, lang } = useT();
  const setLang = useUi((s) => s.setLang);
  const idle = useUi((s) => s.idleTraffic);
  const toggleIdle = useUi((s) => s.toggleIdle);

  return (
    <header className="relative z-30 flex items-center justify-between gap-3 border-b border-ink-700/80 bg-ink-950/70 px-3 py-2.5 backdrop-blur md:px-5">
      <div className="flex min-w-0 items-center gap-3">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-sky-400/30 bg-sky-400/10 text-sky-300">
          <svg width="20" height="20" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2.2"><circle cx="16" cy="8" r="3" /><circle cx="7" cy="24" r="3" /><circle cx="25" cy="24" r="3" /><path d="M14.5 10.5 8.5 21.5M17.5 10.5l6 11M10 24h12" /></svg>
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-sm font-semibold text-white md:text-base">{t('appTitle')}</h1>
          <p className="hidden truncate text-xs text-slate-500 sm:block">{t('appSubtitle')}</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={toggleIdle}
          aria-pressed={idle}
          title={t('idleTraffic')}
          className="hidden items-center gap-2 rounded-lg border border-ink-600 px-2.5 py-1.5 text-xs text-slate-300 transition-colors hover:border-ink-600 hover:bg-ink-800 sm:flex"
        >
          <span className={`h-2 w-2 rounded-full ${idle ? 'bg-emerald-400 shadow-[0_0_8px] shadow-emerald-400' : 'bg-slate-600'}`} />
          {t('idleTraffic')}
        </button>
        <div className="flex overflow-hidden rounded-lg border border-ink-600 text-xs font-semibold">
          {(['pl', 'en'] as const).map((l) => (
            <button key={l} onClick={() => setLang(l)} aria-pressed={lang === l} className={`px-2 py-1.5 uppercase transition-colors ${lang === l ? 'bg-ink-600 text-white' : 'text-slate-400 hover:text-white'}`}>
              {l}
            </button>
          ))}
        </div>
        <ScenarioPicker />
      </div>
    </header>
  );
}
