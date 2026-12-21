/**
 * Symulowany terminal (PowerShell / Cisco IOS po ssh).
 * Historia poleceń (↑↓), uzupełnianie Tab, szybkie podpowiedzi do kliknięcia (wygodne na telefonie).
 */
import { Info } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { activeDirectory } from '../../data/activeDirectory';
import { topology } from '../../data/topology';
import { deriveAd } from '../../engine/ad';
import { deriveTopology } from '../../engine/network';
import { completions, prompt, type Line } from '../../engine/terminal';
import { highlightPs, PS_COLORS } from '../../engine/terminal/highlight';
import { useT } from '../../i18n/useT';
import { useCoach } from './PlanPanel';
import { activeFaults, getTicket, terminalOf, useHelpdesk } from '../../state/helpdeskStore';

/** Polecenie pokolorowane jak w PowerShellu (PSReadLine). */
function PsLine({ text }: { text: string }) {
  return (
    <>
      {highlightPs(text).map((p, i) => (
        <span key={i} style={{ color: PS_COLORS[p.kind] }}>
          {p.text}
        </span>
      ))}
    </>
  );
}

const TONE: Record<NonNullable<Line['tone']>, string> = {
  out: 'text-slate-300',
  err: 'text-red-400',
  ok: 'text-emerald-300',
  muted: 'text-slate-500',
  warn: 'text-amber-300',
};

export function Terminal() {
  const { t, lang } = useT();
  const hd = useHelpdesk();
  const ticket = getTicket(hd.ticketId)!;
  const [input, setInput] = useState('');
  const [histIdx, setHistIdx] = useState<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const hlRef = useRef<HTMLDivElement>(null);
  /** Kolorowa warstwa pod polem tekstowym przesuwa się razem z tekstem, gdy polecenie jest dłuższe niż pole. */
  const syncScroll = () => {
    if (hlRef.current && inputRef.current) hlRef.current.scrollLeft = inputRef.current.scrollLeft;
  };
  useLayoutEffect(syncScroll, [input]);

  const ctx = useMemo(() => {
    const f = activeFaults(hd);
    return { topo: deriveTopology(topology, f), ad: deriveAd(activeDirectory, f), host: terminalOf(ticket).device, user: terminalOf(ticket).user, session: hd.session };
  }, [hd, ticket]);
  const ps = prompt(ctx);
  // Kolory PowerShella tylko w PowerShellu – po ssh na switchu (Cisco IOS) tekst jest jednolity
  const psMode = !hd.session.ssh;
  // Polecenie z przewodnika jest pierwsze: szara podpowiedź i Tab prowadzą do niego w trakcie pisania
  const coach = useCoach();
  const all = completions(ctx);
  const suggestions = coach?.nextLine ? [coach.nextLine, ...all.filter((s) => s !== coach.nextLine)] : all;
  const match = input.trim() ? suggestions.find((s) => s.toLowerCase().startsWith(input.toLowerCase()) && s.length > input.length) : undefined;
  /** Szara podpowiedź za kursorem, jak „InlinePrediction” w PowerShellu 7. */
  const ghost = psMode && match ? match.slice(input.length) : '';

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [hd.term]);

  const submit = () => {
    hd.run(input);
    setInput('');
    setHistIdx(null);
  };

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') submit();
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      if (!hd.commands.length) return;
      const n = hd.commands.length;
      const next = e.key === 'ArrowUp' ? (histIdx === null ? n - 1 : Math.max(0, histIdx - 1)) : histIdx === null ? null : histIdx + 1 >= n ? null : histIdx + 1;
      setHistIdx(next);
      setInput(next === null ? '' : hd.commands[next]);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      if (match) setInput(match);
    } else if (e.key === 'ArrowRight' && ghost && e.currentTarget.selectionStart === input.length) {
      // Jak w PowerShellu 7: strzałka w prawo przyjmuje szarą podpowiedź
      e.preventDefault();
      setInput(match!);
    }
  };

  return (
    <section className="flex h-full flex-col overflow-hidden rounded-2xl border border-ink-600 bg-[#05080f]/95 shadow-2xl shadow-black/40" aria-label="Terminal">
      <header className="flex items-center gap-3 border-b border-ink-700 bg-ink-900 px-3 py-2">
        <span className="flex gap-1.5" aria-hidden>
          <span className="h-2.5 w-2.5 rounded-full bg-red-400/70" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400/70" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/70" />
        </span>
        <span className="truncate font-mono text-[11px] text-slate-400">
          {hd.session.ssh ? `ssh admin@${hd.session.ssh}` : `${terminalOf(ticket).device} — FIRMA\\${terminalOf(ticket).user}`}
        </span>
        <button
          onClick={() => hd.setExplain(!hd.explain)}
          aria-pressed={hd.explain}
          title={lang === 'en' ? 'Plain-language explanation under each new command' : 'Objaśnienie prostymi słowami pod każdym nowym poleceniem'}
          className={`ml-auto flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10.5px] ${hd.explain ? 'border-sky-400/50 text-sky-200' : 'border-ink-600 text-slate-500'}`}
        >
          <Info size={11} /> {lang === 'en' ? 'Explanations' : 'Objaśnienia'}
        </button>
        <span className="font-mono text-[11px] text-slate-500">
          {t('commandsCount')}: {hd.commands.length}
        </span>
      </header>
      <div ref={scrollRef} className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-3 py-2 font-mono text-[12px] leading-[1.45]" onClick={() => inputRef.current?.focus()}>
        {hd.term.map((entry, i) => (
          <div key={i}>
            {entry.input !== undefined && (
              <div>
                {entry.prompt?.startsWith('PS ') ? (
                  <>
                    <span style={{ color: PS_COLORS.default }}>{entry.prompt}</span> <PsLine text={entry.input} />
                  </>
                ) : (
                  <>
                    <span className="text-sky-400">{entry.prompt}</span> <span className="text-white">{entry.input}</span>
                  </>
                )}
              </div>
            )}
            {entry.lines.map((l, j) => (
              <div key={j} className={`whitespace-pre-wrap break-words ${TONE[l.tone ?? 'out']}`}>
                {l.text || ' '}
              </div>
            ))}
          </div>
        ))}
        <div className="flex items-center gap-1.5">
          <label htmlFor="term-input" className={`shrink-0 ${psMode ? '' : 'text-sky-400'}`} style={psMode ? { color: PS_COLORS.default } : undefined}>
            {ps}
          </label>
          <div className="relative min-w-0 flex-1">
            {psMode && (
              <div ref={hlRef} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden whitespace-pre">
                <PsLine text={input} />
                {ghost && (
                  <span data-testid="term-ghost" className="italic" style={{ color: PS_COLORS.parameter }}>
                    {ghost}
                  </span>
                )}
              </div>
            )}
            <input
              id="term-input"
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKey}
              onKeyUp={syncScroll}
              onSelect={syncScroll}
              onScroll={syncScroll}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              className={`relative w-full bg-transparent outline-none focus-visible:outline-none ${psMode ? 'text-transparent caret-[#CCCCCC] selection:bg-sky-500/40' : 'text-white caret-sky-400'}`}
              aria-label={t('terminalInput')}
              // Konsola nie ma ramki fokusu – kursor wystarcza (globalny :focus-visible jest silniejszy niż klasy Tailwinda)
              style={{ outline: 'none' }}
            />
          </div>
        </div>
      </div>
      <div className="scrollbar-thin flex gap-1.5 overflow-x-auto border-t border-ink-700 bg-ink-900/80 px-3 py-2">
        {suggestions.slice(0, 12).map((s) => (
          <button
            key={s}
            onClick={() => {
              setInput(s);
              inputRef.current?.focus();
            }}
            className="shrink-0 rounded-md border border-ink-600 px-2 py-1 font-mono text-[11px] text-slate-400 transition-colors hover:border-accent hover:text-white"
          >
            {s.trim()}
          </button>
        ))}
      </div>
    </section>
  );
}
