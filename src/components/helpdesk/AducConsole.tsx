/**
 * Konsole administratora domeny w trybie Help Desk:
 * „Użytkownicy i komputery Active Directory” (drzewo OU, właściwości, menu pod prawym przyciskiem)
 * oraz „Zarządzanie zasadami grupy” (gdzie podpięte są GPO, edytor ustawień).
 * Każda czynność to „akcja”, którą tryb Help Desk sprawdza tak samo jak polecenie w terminalu.
 */
import { BookOpen, Cloud, Maximize2, Minimize2, Monitor, ScrollText, SquareTerminal, Users, type LucideIcon } from 'lucide-react';
import { useUi } from '../../state/uiStore';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { activeDirectory } from '../../data/activeDirectory';
import { deriveAd } from '../../engine/ad';
import type { Line } from '../../engine/terminal';
import { useT } from '../../i18n/useT';
import { activeFaults, useHelpdesk, type ConsoleTab } from '../../state/helpdeskStore';
import { KnowledgeBase } from './KnowledgeBase';
import { M365Portal } from './M365Portal';
import { WindowsDesktop } from './WindowsDesktop';
import { aducTxt as TXT } from '../../i18n/ui/aduc';
import { AducView } from './aduc/AducView';
import { GpmcView } from './aduc/GpmcView';

export function AducConsole() {
  const { lang } = useT();
  const x = TXT[lang];
  const hd = useHelpdesk();
  const ad = useMemo(() => deriveAd(activeDirectory, activeFaults(hd)), [hd]);
  const [mode, setMode] = useState<'aduc' | 'gpmc'>('aduc');
  const [result, setResult] = useState<Line[] | null>(null);
  const box = useRef<HTMLElement>(null);
  const act = (...actions: string[]) => {
    let out: Line[] = [];
    for (const a of actions) out = [...out, ...hd.doAction(a)];
    setResult(out.length ? out : [{ text: x.saved, tone: 'ok' }]);
  };
  return (
    <section ref={box} className="relative flex h-full flex-col overflow-hidden rounded-xl border border-ink-600 bg-ink-900/95 shadow-2xl shadow-black/40" aria-label={mode === 'aduc' ? x.aducTitle : x.gpmcTitle}>
      <header className="flex flex-wrap items-center gap-2 border-b border-ink-700 bg-ink-850 px-2 py-1.5 text-xs">
        <div className="flex overflow-hidden rounded-md border border-ink-600" role="tablist">
          {(['aduc', 'gpmc'] as const).map((m) => (
            <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)} className={`flex items-center gap-1 px-2 py-1 ${mode === m ? 'bg-ink-600 text-white' : 'text-slate-400 hover:text-white'}`}>
              {m === 'aduc' ? <Users size={12} /> : <ScrollText size={12} />} {m === 'aduc' ? x.aducShort : x.gpmcShort}
            </button>
          ))}
        </div>
        <span className="hidden truncate text-[11px] text-slate-500 md:inline">{mode === 'aduc' ? x.aducTitle : x.gpmcTitle} · DC01.firma.local</span>
      </header>
      {mode === 'aduc' ? <AducView ad={ad} act={act} x={x} lang={lang} box={box} /> : <GpmcView ad={ad} act={act} x={x} lang={lang} box={box} />}
      {result && (
        <footer className="flex items-start gap-2 border-t border-ink-700 bg-ink-850 px-3 py-1.5 text-[11px]" role="status">
          <div className="min-w-0 flex-1 space-y-0.5">
            {result.map((l, i) => (
              <p key={i} className={l.tone === 'err' ? 'text-red-300' : l.tone === 'warn' ? 'text-amber-300' : l.tone === 'ok' ? 'text-emerald-300' : 'text-slate-400'}>
                {l.text}
              </p>
            ))}
          </div>
          <button onClick={() => setResult(null)} className="text-slate-500 hover:text-white" aria-label={x.close}>
            ×
          </button>
        </footer>
      )}
    </section>
  );
}

/** Dolny dok trybu Help Desk: terminal, pulpit użytkownika, konsola AD, portal Microsoft 365, baza wiedzy. */
export function ConsoleTabs({ children }: { children: ReactNode }) {
  const { lang } = useT();
  const tab = useHelpdesk((s) => s.consoleTab);
  const setTab = useHelpdesk((s) => s.setConsoleTab);
  const en = lang === 'en';
  const tabs: [ConsoleTab, string, LucideIcon][] = [
    ['terminal', 'Terminal', SquareTerminal],
    ['desktop', en ? "User's desktop" : 'Pulpit użytkownika', Monitor],
    ['aduc', en ? 'AD Users and Computers' : 'Konsola AD', Users],
    ['portal', en ? 'Microsoft 365 portal' : 'Portal Microsoft 365', Cloud],
    ['kb', en ? 'Knowledge base' : 'Baza wiedzy', BookOpen],
  ];
  const deskKey = useHelpdesk((s) => `${s.ticketId}-${s.variantId}-${s.startedAt}`);
  const toolsMax = useUi((s) => s.toolsMax);
  const setToolsMax = useUi((s) => s.setToolsMax);
  return (
    <div className="flex h-full flex-col gap-1.5">
      <div className="flex items-center gap-1">
      <div className="scrollbar-thin flex min-w-0 flex-1 gap-1 overflow-x-auto" role="tablist">
        {tabs.map(([k, label, Icon]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition-colors ${tab === k ? 'border-accent/60 bg-sky-400/10 text-white' : 'border-ink-600 text-slate-400 hover:text-white'}`}
          >
            <Icon size={13} /> {label}
          </button>
        ))}
      </div>
        <button
          onClick={() => setToolsMax(!toolsMax)}
          aria-pressed={toolsMax}
          title={toolsMax ? (en ? 'Show the map' : 'Pokaż mapę') : en ? 'Tools full height' : 'Narzędzia na całą wysokość'}
          className="hidden shrink-0 items-center gap-1 rounded-lg border border-ink-600 px-2 py-1 text-xs text-slate-400 hover:text-white lg:flex"
        >
          {toolsMax ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
          <span className="hidden xl:inline">{toolsMax ? (en ? 'Map' : 'Mapa') : en ? 'Enlarge' : 'Powiększ'}</span>
        </button>
      </div>
      <div className="min-h-0 flex-1">
        {tab === 'terminal' ? children : tab === 'desktop' ? <WindowsDesktop key={deskKey} /> : tab === 'aduc' ? <AducConsole /> : tab === 'portal' ? <M365Portal /> : <KnowledgeBase />}
      </div>
    </div>
  );
}
