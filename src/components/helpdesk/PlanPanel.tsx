/**
 * Przewodnik: prowadzi przez zgłoszenie po jednym kroku. Przy każdym kroku mówi, po co go robisz,
 * co wpisać (albo gdzie kliknąć), co znaczą części polecenia i na co patrzeć w wyniku.
 * Nową komendę pokazuje od razu; tę, której użyto już w kilku zgłoszeniach, najpierw prosi przypomnieć.
 * Kroki odhaczają się, gdy naprawdę je zrobisz.
 */
import { ArrowUp, CheckCircle2, Circle, Compass, Eye, Lightbulb, RotateCcw, SkipForward, TerminalSquare } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { cmdKey, coachStep, explainParts, KNOWN_AFTER, linesNow, lookFor } from '../../engine/coach';
import { noteParts } from '../../engine/notes';
import { buildPlan, cardDone, type PlanProgress } from '../../engine/plan';
import { planTxt } from '../../i18n/ui/plan';
import { useT } from '../../i18n/useT';
import { getTicket, getVariant, terminalOf, useHelpdesk } from '../../state/helpdeskStore';
import { useUi } from '../../state/uiStore';
import { useTutorial } from './Tutorial';
import { Pill, Section } from './ui';

type HdState = ReturnType<typeof useHelpdesk.getState>;

/** Co już zrobiono w zgłoszeniu – na tej podstawie kroki odhaczają się same. */
export function planProgress(s: HdState): PlanProgress {
  return {
    commands: s.commands,
    asked: s.asked,
    general: s.genericAsked.length,
    checked: s.checked,
    toolsOpened: s.toolsOpened,
    identityDone: s.identityVerified || s.identityFailed,
    diagnosed: !!s.diagnosis,
    fixed: s.phase !== 'diagnosing' || s.fixedPending,
    verified: s.phase !== 'diagnosing',
    noteDone: noteParts(s.note).every(Boolean),
  };
}

/** Ile sprawdzania już zrobiono (do odblokowania diagnozy w trybie z przewodnikiem). */
export function investigation(s: HdState) {
  const hands = s.commands.length + s.checked.length + s.toolsOpened.filter((t) => t === 'aduc' || t === 'desktop' || t === 'portal').length;
  const total = hands + s.asked.length;
  const need = 2;
  const ok = !!s.diagnosis || (hands >= 1 && total >= need);
  const done = ok ? need : Math.min(need, hands > 0 ? total : Math.min(1, total));
  return { ok, done, need };
}

/** Stan przewodnika: bieżący krok, polecenia do wpisania i czy je pokazać. Null, gdy przewodnik jest wyłączony. */
export function useCoach() {
  const s = useHelpdesk();
  const tutorial = useTutorial((t) => t.step !== null);
  const { ticketId, variantId } = s;
  const base = useMemo(() => {
    const ticket = getTicket(ticketId);
    const variant = getVariant(ticket, variantId);
    return ticket && variant ? { ticket, variant, plan: buildPlan(ticket, variant) } : null;
  }, [ticketId, variantId]);
  if (!base || !s.guided || tutorial) return null;
  const { ticket, variant, plan } = base;
  const cards = plan.expected;
  const p = planProgress(s);
  const done = cards.map((c) => cardDone(c, p) || s.plan.ticks.includes(c.id));
  const at = done.indexOf(false);
  const card = at >= 0 ? cards[at] : null;
  const step = card ? coachStep(card, plan, ticket, variant, terminalOf(ticket).user) : null;
  const lines = step ? linesNow(step, s.session) : [];
  // Znane = użyte w kilku wcześniejszych zgłoszeniach (bieżące się nie liczy, żeby komenda nie znikła w połowie kroku)
  const known = (l: string) => /^(end|exit)$/.test(l) || (s.cmdUses[cmdKey(l)] ?? 0) - (s.commands.some((c) => cmdKey(c) === cmdKey(l)) ? 1 : 0) >= KNOWN_AFTER;
  const visible = !!card && (s.plan.shown.includes(card.id) || !lines.every(known));
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const mine = card?.kind === 'act' ? s.commands.slice(s.plan.fixFrom) : s.commands;
  const typed = (l: string) => mine.some((c) => same(c, l));
  const next = lines.find((l) => /^(end|exit|ssh )/.test(l) || !typed(l));
  const diag = cards.findIndex((c) => c.kind === 'diagnose');
  return { ticket, cards, done, at, card, step, lines, typed, visible, nextLine: visible ? next : undefined, diagnoseReady: done.slice(0, diag).every(Boolean) };
}

const Label = ({ children }: { children: string }) => <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-300/90">{children}</p>;

function Commands({ lines, typed, next }: { lines: string[]; typed: (l: string) => boolean; next?: string }) {
  const { lt, lang } = useT();
  const x = planTxt[lang];
  // Objaśniamy polecenie, które jest teraz do wpisania – po kolei, a nie wszystkie naraz
  const focus = next ?? lines[lines.length - 1];
  const parts = explainParts(focus);
  const look = lookFor(focus);
  const openTerminal = () => {
    useHelpdesk.getState().setConsoleTab('terminal');
    // Telefon: narzędzia są na osobnej karcie
    useUi.getState().setMobilePane('tools');
    setTimeout(() => document.getElementById('term-input')?.focus(), 50);
  };
  return (
    <div className="space-y-2">
      <div className="space-y-1">
        <Label>{lines.length > 1 ? x.typeMany : x.type}</Label>
        <ol className="space-y-1">
          {lines.map((l) => {
            const ok = l !== next && typed(l);
            return (
              <li key={l} className={`flex items-start gap-2 rounded-md bg-ink-950/80 px-2 py-1.5 font-mono text-[12px] ${l === next ? 'text-sky-200 ring-1 ring-sky-400/50' : ok ? 'text-slate-500' : 'text-slate-300'}`}>
                <code className="min-w-0 flex-1 break-words">{l}</code>
                {ok && <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-emerald-300" />}
              </li>
            );
          })}
        </ol>
        <button onClick={openTerminal} className="flex items-center gap-1.5 text-[11px] text-sky-300 hover:text-sky-200">
          <TerminalSquare size={12} /> {x.openTerminal}
        </button>
      </div>
      {!!parts.length && (
        <div className="space-y-1">
          <Label>{x.parts}</Label>
          <dl className="space-y-1 text-[11.5px] leading-relaxed">
            {parts.map((p, i) => (
              <div key={i}>
                <dt className="inline break-words font-mono text-sky-200">{p.text}</dt>
                <dd className="inline text-slate-300"> – {lt(p.what)}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      {look && (
        <div className="space-y-0.5">
          <Label>{x.look}</Label>
          <p className="text-[11.5px] leading-relaxed text-slate-300">{lt(look)}</p>
        </div>
      )}
    </div>
  );
}

/** Podpowiedzi o przyczynie z treści zgłoszenia – pokazywane po jednej, za darmo. */
function CauseHints() {
  const { lt, lang } = useT();
  const x = planTxt[lang];
  const hd = useHelpdesk();
  const hints = getTicket(hd.ticketId)?.hints ?? [];
  const [n, setN] = useState(0);
  return (
    <div className="space-y-1.5 text-[11.5px] leading-relaxed text-slate-300">
      <p>{x.causeHint}</p>
      {hints.slice(0, n).map((h, i) => (
        <p key={i} className="rounded-md border border-amber-300/30 bg-amber-300/5 px-2 py-1.5">
          {lt(h)}
        </p>
      ))}
      {n < hints.length && (
        <button onClick={() => setN(n + 1)} className="flex items-center gap-1.5 text-[11px] text-amber-300 hover:text-amber-200">
          <Lightbulb size={12} /> {x.cause}
        </button>
      )}
    </div>
  );
}

/** Panel przewodnika – pokazywany w trybie z przewodnikiem. */
export function PlanPanel() {
  const { lt, lang } = useT();
  const x = planTxt[lang];
  const c = useCoach();
  const ticks = useHelpdesk((s) => s.plan.ticks);
  const greeted = useHelpdesk((s) => s.greeted);
  const hd = useHelpdesk.getState();
  if (!c) return null;
  const { cards, done, card, step } = c;
  const count = done.filter(Boolean).length;
  const left = cards.length - count - 1;
  return (
    <Section icon={Compass} title={x.title} tone="accent" right={<Pill className={card ? 'border-ink-600 text-slate-400' : 'border-emerald-400/40 text-emerald-300'}>{`${count}/${cards.length}`}</Pill>}>
      <div className="space-y-2.5">
        {count === 0 && <p className="text-[11.5px] leading-relaxed text-slate-300">{x.intro}</p>}
        {count > 0 && (
          <ul className="space-y-0.5">
            {cards.map((k, i) =>
              done[i] ? (
                <li key={k.id} className="flex items-start gap-1.5 text-[11px] text-slate-500">
                  <CheckCircle2 size={12} className="mt-0.5 shrink-0 text-emerald-300/80" />
                  <span className="flex-1">{lt(k.text)}</span>
                  {ticks.includes(k.id) && (
                    <button onClick={() => hd.planTick(k.id)} title={x.undo} aria-label={`${x.undo}: ${lt(k.text)}`} className="shrink-0 hover:text-slate-200">
                      <RotateCcw size={11} />
                    </button>
                  )}
                </li>
              ) : null,
            )}
          </ul>
        )}
        {card && step ? (
          <div id="coach-now" className="scroll-mt-3 space-y-2.5 rounded-lg border border-sky-400/50 bg-sky-400/5 p-2.5">
            <p className="flex items-start gap-2 text-[13px] font-medium leading-snug text-white">
              <Circle size={14} className="mt-0.5 shrink-0 text-sky-300" />
              <span>
                {x.now}: {lt(card.text)}
              </span>
            </p>
            {card.kind !== 'check' || !c.lines.length ? (
              <div className="space-y-0.5">
                <Label>{x.why}</Label>
                <p className="text-[11.5px] leading-relaxed text-slate-300">{lt(card.why)}</p>
              </div>
            ) : null}
            {!!c.lines.length &&
              (c.visible ? (
                <Commands lines={c.lines} typed={c.typed} next={c.nextLine} />
              ) : (
                <div className="space-y-1.5 text-[11.5px] text-slate-300">
                  <p>{x.known}</p>
                  <button onClick={() => hd.planShow(card.id)} className="flex items-center gap-1.5 rounded-lg border border-amber-300/40 px-2.5 py-1 text-[11.5px] text-amber-200 hover:bg-amber-300/10">
                    <Eye size={12} /> {x.remind}
                  </button>
                </div>
              ))}
            {(step.clicks || !c.lines.length) && (
              <div className="space-y-0.5">
                <Label>{c.lines.length ? x.orClicks : step.clicks ? x.clicks : x.where}</Label>
                <p className="whitespace-pre-line text-[11.5px] leading-relaxed text-slate-300">{step.clicks ? lt(step.clicks) : x.tool[card.tool]}</p>
                {!greeted && (card.tool === 'chat' || ['ask', 'identity', 'verify'].includes(card.kind)) && <p className="text-[11.5px] leading-relaxed text-slate-300">{x.greetFirst}</p>}
              </div>
            )}
            {card.kind === 'diagnose' && <CauseHints key={c.ticket.id} />}
            <button onClick={() => hd.planTick(card.id)} className="flex items-center gap-1 text-[10.5px] text-slate-500 hover:text-slate-300">
              <SkipForward size={11} /> {x.skip}
            </button>
          </div>
        ) : (
          <p className="text-[11.5px] text-emerald-200">{x.allDone}</p>
        )}
        {left > 0 && card && <p className="text-[10.5px] text-slate-500">{x.left(left)}</p>}
      </div>
    </Section>
  );
}

/** Pasek na dole panelu z bieżącym krokiem – widoczny, gdy sam krok jest poza ekranem (po przewinięciu). */
export function CurrentStepBar() {
  const { lt, lang } = useT();
  const x = planTxt[lang];
  const card = useCoach()?.card;
  const id = card?.id;
  const [away, setAway] = useState(false);
  useEffect(() => {
    const el = document.getElementById('coach-now');
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setAway(!e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, [id]);
  if (!card || !away) return null;
  return (
    <button
      onClick={() => document.getElementById('coach-now')?.scrollIntoView({ block: 'start' })}
      className="sticky bottom-2 z-10 flex w-full items-center gap-2 rounded-lg border border-sky-400/60 bg-ink-900 px-3 py-2 text-left text-xs text-white shadow-lg hover:border-sky-300"
    >
      <Compass size={14} className="shrink-0 text-sky-300" />
      <span className="min-w-0 flex-1">
        {x.now}: {lt(card.text)}
      </span>
      <ArrowUp size={14} className="shrink-0 text-sky-300" />
    </button>
  );
}
