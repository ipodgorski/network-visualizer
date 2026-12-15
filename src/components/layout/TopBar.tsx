import { useT } from '../../i18n/useT';
import { welcomeTxt } from '../../i18n/ui/welcome';
import { useUi } from '../../state/uiStore';
import { ScenarioPicker } from '../scenarios/ScenarioPicker';
import { useSim } from '../../state/simStore';
import { useScenario } from '../../state/scenarioStore';
import { useHelpdesk } from '../../state/helpdeskStore';

/** Górny pasek: nazwa, scenariusze, ruch w tle, przełącznik języka. */
export function TopBar() {
  const { t, lang } = useT();
  const setLang = useUi((s) => s.setLang);
  const idle = useUi((s) => s.idleTraffic);
  const toggleIdle = useUi((s) => s.toggleIdle);
  const loadOpen = useSim((s) => s.loadPanelOpen);
  const setLoadOpen = useSim((s) => s.setLoadPanelOpen);
  const closeScenario = useScenario((s) => s.close);
  const hdActive = useHelpdesk((s) => s.active);
  const hdEnter = useHelpdesk((s) => s.enter);
  const hdExit = useHelpdesk((s) => s.exit);

  return (
    <header className="relative z-30 flex items-center justify-between gap-3 border-b border-ink-700/80 bg-ink-950/70 px-3 py-2.5 backdrop-blur md:px-5">
      <div className="flex min-w-0 items-center gap-3 max-[440px]:hidden">
        <button
          onClick={() => useUi.getState().setWelcomeOpen(true)}
          aria-label={welcomeTxt[lang].logo}
          title={welcomeTxt[lang].logo}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-sky-400/30 bg-sky-400/10 text-sky-300 transition-colors hover:bg-sky-400/20"
        >
          <svg width="20" height="20" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2.2"><circle cx="16" cy="8" r="3" /><circle cx="7" cy="24" r="3" /><circle cx="25" cy="24" r="3" /><path d="M14.5 10.5 8.5 21.5M17.5 10.5l6 11M10 24h12" /></svg>
        </button>
        <div className="hidden min-w-0 sm:block">
          <h1 className="truncate text-sm font-semibold text-white md:text-base">{t('appTitle')}</h1>
          <p className="hidden truncate text-xs text-slate-500 sm:block">{t('appSubtitle')}</p>
        </div>
      </div>
      <div className="flex items-center gap-1.5 sm:gap-2">
        <button
          onClick={toggleIdle}
          aria-pressed={idle}
          title={t('idleTraffic')}
          className="hidden shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-ink-600 px-2.5 py-1.5 text-xs text-slate-300 transition-colors hover:border-ink-600 hover:bg-ink-800 sm:flex"
        >
          <span className={`h-2 w-2 rounded-full ${idle ? 'bg-emerald-400 shadow-[0_0_8px] shadow-emerald-400' : 'bg-slate-600'}`} />
          <span className="hidden xl:inline">{t('idleTraffic')}</span>
        </button>
        <button
          onClick={() => {
            if (!loadOpen) {
              closeScenario();
              hdExit();
              useUi.getState().setLegendOpen(false); // legenda nie zasłania łączy
            }
            setLoadOpen(!loadOpen);
          }}
          aria-pressed={loadOpen}
          title={t('loadButton')}
          className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${loadOpen ? 'border-orange-400/60 bg-orange-400/10 text-orange-200' : 'border-ink-600 text-slate-300 hover:bg-ink-800'}`}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="M2 13.5h12M4 11V8M8 11V4M12 11V6.5" /></svg>
          <span className="hidden lg:inline">{t('loadButton')}</span>
        </button>
        <button
          onClick={() => {
            if (hdActive) hdExit();
            else {
              setLoadOpen(false);
              useUi.getState().select(null);
              useUi.getState().setLegendOpen(false);
              hdEnter();
            }
          }}
          aria-pressed={hdActive}
          title={t('helpdesk')}
          className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${hdActive ? 'border-emerald-400/60 bg-emerald-400/10 text-emerald-200' : 'border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/10'}`}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9V8a5 5 0 0 1 10 0v1M3 9h2v4H3.5a.5.5 0 0 1-.5-.5zM13 9h-2v4h1.5a.5.5 0 0 0 .5-.5zM11 13c0 1-1 1.5-3 1.5" /></svg>
          <span className="hidden md:inline">Help Desk</span>
        </button>
        <button
          onClick={() => useUi.getState().setAdOpen(true)}
          title="Active Directory"
          className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-indigo-400/40 px-2.5 py-1.5 text-xs font-semibold text-indigo-200 transition-colors hover:bg-indigo-400/10"
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><rect x="5.5" y="1.5" width="5" height="3.5" rx="1" /><rect x="1.5" y="11" width="5" height="3.5" rx="1" /><rect x="9.5" y="11" width="5" height="3.5" rx="1" /><path d="M8 5v3M4 11V8h8v3" /></svg>
          <span className="hidden md:inline">Active Directory</span>
        </button>
        <button
          onClick={() => useUi.getState().setAboutOpen(true)}
          title={t('about')}
          className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-ink-600 px-2.5 py-1.5 text-xs text-slate-300 transition-colors hover:bg-ink-800"
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><circle cx="8" cy="8" r="6.2" /><path d="M8 7.2V11M8 4.9v.1" /></svg>
          <span className="hidden 2xl:inline">{t('about')}</span>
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
