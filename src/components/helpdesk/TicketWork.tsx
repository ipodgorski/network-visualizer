/**
 * Praca nad zgłoszeniem: treść, rozmowa, sprawdzenia i czynności na miejscu, diagnoza, naprawa i eskalacja.
 * Naprawy wykonuje się w narzędziach (terminal, konsola AD, pulpit, portal Microsoft 365) albo tutaj
 * (czynności przy biurku i decyzje). Lista gotowych napraw jest dostępna jako łatwiejszy tryb (za punkty).
 */
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowUpRight, BookOpen, CheckCircle2, Circle, ClipboardList, Compass, Hand, Keyboard, Lightbulb, ListChecks, Lock, MapPin, NotebookPen, Search, Stethoscope, Timer as TimerIcon, Wrench } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useUi } from '../../state/uiStore';
import { ESCALATION_TARGETS } from '../../data/workflow';
import { NOTE_PARTS, noteParts, noteTemplate } from '../../engine/notes';
import { useT } from '../../i18n/useT';
import { diagText, getTicket, getVariant, useHelpdesk } from '../../state/helpdeskStore';
import { useShift } from '../../state/shiftStore';
import type { EscalationTarget, FixOption } from '../../types';
import { CATEGORY } from './categories';
import { Conversation } from './Conversation';
import { ShiftClock } from './ShiftUi';
import { LEVEL, OptionButton, PRIORITY, Pill, Section, Timer } from './ui';
import { ticketTxt as TXT } from '../../i18n/ui/ticket';
import { planTxt } from '../../i18n/ui/plan';
import { CurrentStepBar, investigation, PlanPanel, useCoach } from './PlanPanel';
import { useTutorial } from './Tutorial';

/** Tryb z przewodnikiem (wyłączony na czas samouczka, który prowadzi po swojemu). */
const useGuided = () => {
  const guided = useHelpdesk((s) => s.guided);
  const tutorial = useTutorial((s) => s.step !== null);
  return guided && !tutorial;
};

const isPhysical = (f: FixOption) => f.via === 'desk' || f.via === 'rack';
const isDecision = (f: FixOption) => !f.actions?.length && !isPhysical(f) && f.id !== 'escalate';

function OnSite() {
  const { lt, lang } = useT();
  const x = TXT[lang];
  const hd = useHelpdesk();
  const ticket = getTicket(hd.ticketId)!;
  const vid = hd.variantId ?? '';
  const physical = ticket.fixes.filter(isPhysical);
  if (!ticket.checks?.length && !physical.length) return null;
  const where = { desk: x.desk, rack: x.rack, remote: x.remote };
  return (
    <Section icon={MapPin} title={x.onSite}>
      <div className="space-y-3">
        {!!ticket.checks?.length && (
          <div className="space-y-1.5">
            <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-500">
              <Search size={11} /> {x.look}
            </p>
            {ticket.checks.map((c) => {
              const done = hd.checked.includes(c.id);
              return (
                <div key={c.id} className={`overflow-hidden rounded-lg border text-xs ${done ? 'border-amber-400/30 bg-amber-400/5' : 'border-ink-600'}`}>
                  <button onClick={() => hd.check(c.id)} disabled={done} className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-slate-200 enabled:hover:bg-white/5">
                    <span className="flex-1">{lt(c.label)}</span>
                    <span className="shrink-0 text-[10px] text-slate-500">{where[c.where]}</span>
                  </button>
                  {done && <p className="border-t border-amber-400/20 px-2.5 py-1.5 leading-relaxed text-amber-100">{lt(c.resultByVariant?.[vid] ?? c.result)}</p>}
                </div>
              );
            })}
          </div>
        )}
        {!!physical.length && (
          <div className="space-y-1.5">
            <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-500">
              <Hand size={11} /> {x.doIt}
            </p>
            {physical.map((f) => (
              <OptionButton key={f.id} icon={Wrench} onClick={() => hd.tryFix(f.id)} disabled={hd.tried.includes(f.id)} hint={x.via[f.via!]}>
                {lt(f.label)}
              </OptionButton>
            ))}
          </div>
        )}
      </div>
    </Section>
  );
}

function Diagnosis() {
  const { lt, lang } = useT();
  const x = TXT[lang];
  const hd = useHelpdesk();
  const ticket = getTicket(hd.ticketId)!;
  const guided = useGuided();
  const inv = investigation(hd);
  // Przewodnik nie może utknąć: gdy jego kroki sprawdzające są zrobione, diagnoza jest otwarta
  const coach = useCoach();
  const locked = guided && !inv.ok && !coach?.diagnoseReady;
  const [choice, setChoice] = useState<string | null>(hd.diagnosis);
  const [editing, setEditing] = useState(!hd.diagnosis);
  // Próba zmiany bez diagnozy: przewiń do panelu i mignij nim, żeby było jasne, czego brakuje
  const ref = useRef<HTMLDivElement>(null);
  const nudge = hd.diagNudge;
  const [seen, setSeen] = useState(nudge);
  const flash = nudge !== seen;
  useEffect(() => {
    if (!flash) return;
    // Telefon: panel zgłoszenia i narzędzia są na osobnych kartach – przełącz na zgłoszenie
    if (window.matchMedia?.('(max-width: 1023px)').matches) useUi.getState().setMobilePane('ticket');
    ref.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    const id = setTimeout(() => setSeen(nudge), 1800);
    return () => clearTimeout(id);
  }, [flash, nudge]);
  return (
    <div ref={ref} className={`rounded-xl transition-shadow ${flash ? 'ring-2 ring-amber-300' : ''}`}>
    <Section icon={Stethoscope} title={x.diagnosis} tone={flash ? 'warn' : hd.diagnosis ? 'default' : 'accent'} right={hd.diagnosis && !editing ? <Pill className="border-emerald-400/40 text-emerald-300"><CheckCircle2 size={11} /> {x.saved}</Pill> : null}>
      {locked ? (
        <p className="flex items-start gap-2 text-[11px] leading-relaxed text-slate-400">
          <Lock size={13} className="mt-px shrink-0 text-slate-500" /> {planTxt[lang].gate(inv.done, inv.need)}
        </p>
      ) : editing ? (
        <div className="space-y-1.5">
          <p className="text-[11px] text-slate-400">{x.diagHint}</p>
          {hd.diagOptions.map((id) => (
            <label key={id} className={`flex cursor-pointer gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${choice === id ? 'border-accent bg-sky-400/10 text-white' : 'border-ink-600 text-slate-300 hover:bg-white/5'}`}>
              <input type="radio" name="diag" className="mt-0.5 accent-sky-400" checked={choice === id} onChange={() => setChoice(id)} />
              <span>{lt(diagText(ticket, id))}</span>
            </label>
          ))}
          <button
            disabled={!choice}
            onClick={() => {
              if (!choice) return;
              hd.setDiagnosis(choice);
              setEditing(false);
            }}
            className="mt-1 w-full rounded-lg bg-accent py-1.5 text-xs font-semibold text-ink-950 disabled:opacity-40"
          >
            {x.save}
          </button>
        </div>
      ) : (
        <div className="flex items-start justify-between gap-2 text-xs">
          <p className="text-slate-200">{lt(diagText(ticket, hd.diagnosis!))}</p>
          <button onClick={() => setEditing(true)} className="shrink-0 text-[11px] text-slate-500 hover:text-slate-200">
            {x.change}
          </button>
        </div>
      )}
    </Section>
    </div>
  );
}

function FixPanel() {
  const { lt, lang } = useT();
  const x = TXT[lang];
  const hd = useHelpdesk();
  const ticket = getTicket(hd.ticketId)!;
  const decisions = ticket.fixes.filter(isDecision);
  const [choice, setChoice] = useState<string | null>(null);
  const [escOpen, setEscOpen] = useState(false);
  const guided = useGuided();
  return (
    <Section icon={Wrench} title={x.fix}>
      <div className="space-y-3">
        <p className="text-[11px] leading-relaxed text-slate-400">{x.fixHint}</p>
        {!!decisions.length && (
          <div className="space-y-1.5">
            <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-500">
              <ClipboardList size={11} /> {x.decisions}
            </p>
            {decisions.map((f) => (
              <OptionButton key={f.id} onClick={() => hd.tryFix(f.id)} disabled={hd.tried.includes(f.id)}>
                {lt(f.label)}
              </OptionButton>
            ))}
          </div>
        )}
        <div>
          <OptionButton icon={ArrowUpRight} tone="warn" onClick={() => setEscOpen(!escOpen)}>
            {x.escalate} <span className="text-[10.5px] text-slate-400">– {x.escalateHint}</span>
          </OptionButton>
          {escOpen && (
            <div className="mt-1.5 space-y-1 pl-3">
              {(Object.keys(ESCALATION_TARGETS) as EscalationTarget[]).map((k) => (
                <OptionButton key={k} onClick={() => hd.tryFix(`escalate:${k}`)}>
                  <span className="font-medium">{lt(ESCALATION_TARGETS[k].label)}</span> <span className="text-slate-400">– {lt(ESCALATION_TARGETS[k].when)}</span>
                </OptionButton>
              ))}
            </div>
          )}
        </div>
        {guided && !hd.easyMode ? null : !hd.easyMode ? (
          <button onClick={() => hd.setEasyMode(true)} className="flex items-center gap-1.5 text-[11px] text-slate-500 hover:text-slate-200">
            <ListChecks size={12} /> {x.easy}
          </button>
        ) : (
          <div className="space-y-1.5">
            <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-500">
              <ListChecks size={11} /> {x.easyOn}
            </p>
            {ticket.fixes
              .filter((f) => f.id !== 'escalate')
              .map((f) => (
                <label key={f.id} className={`flex cursor-pointer gap-2 rounded-lg border p-2 text-xs ${choice === f.id ? 'border-accent bg-sky-400/10' : hd.tried.includes(f.id) ? 'border-ink-600 opacity-60' : 'border-ink-600 hover:bg-white/5'}`}>
                  <input type="radio" name="fix" className="mt-0.5 accent-sky-400" checked={choice === f.id} onChange={() => setChoice(f.id)} />
                  <span>
                    <span className="block text-slate-200">{lt(f.label)}</span>
                    <span className="mt-0.5 block text-[10px] text-slate-500">
                      {x.via[f.via ?? 'decision']}
                      {f.command && f.command !== '—' && <span className="font-mono"> · {f.command}</span>}
                    </span>
                  </span>
                </label>
              ))}
            <button disabled={!choice} onClick={() => choice && hd.tryFix(choice)} className="w-full rounded-lg bg-accent py-1.5 text-xs font-semibold text-ink-950 disabled:opacity-40">
              {x.apply}
            </button>
          </div>
        )}
      </div>
    </Section>
  );
}

/** Notatka w zgłoszeniu – edytowana w trakcie pracy i w podsumowaniu. */
export function NoteEditor({ compact }: { compact?: boolean }) {
  const { lt, lang } = useT();
  const x = TXT[lang];
  const note = useHelpdesk((s) => s.note);
  const setNote = useHelpdesk((s) => s.setNote);
  const parts = noteParts(note);
  return (
    <div className="space-y-1.5">
      {!compact && <p className="text-[11px] text-slate-400">{x.noteHint}</p>}
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        rows={compact ? 4 : 5}
        aria-label={x.note}
        placeholder={noteTemplate(lang)}
        className="scrollbar-thin w-full resize-y rounded-lg border border-ink-600 bg-ink-950/60 px-2.5 py-1.5 font-mono text-[11.5px] leading-relaxed text-slate-200 outline-none placeholder:text-slate-600 focus:border-accent"
      />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px]">
        {NOTE_PARTS.map((p, i) => (
          <span key={p.key} className={`flex items-center gap-1 ${parts[i] ? 'text-emerald-300' : 'text-slate-500'}`}>
            {parts[i] ? <CheckCircle2 size={11} /> : <Circle size={11} />} {lt(p.label)}
          </span>
        ))}
        {!note.trim() && (
          <button onClick={() => setNote(noteTemplate(lang))} className="ml-auto text-sky-300 hover:text-sky-200">
            {x.template}
          </button>
        )}
      </div>
    </div>
  );
}

export function TicketWork() {
  const { lt, lang } = useT();
  const x = TXT[lang];
  const hd = useHelpdesk();
  const ticket = getTicket(hd.ticketId)!;
  const variant = getVariant(ticket, hd.variantId);
  const guided = useGuided();
  const tutorial = useTutorial((s) => s.step !== null);
  if (!variant) return null;
  const lvl = LEVEL[ticket.level ?? 1];
  const last = hd.lastMessage;
  const p = planTxt[lang];

  return (
    <div className="space-y-3 p-3 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <button
          className="flex shrink-0 items-center gap-1 whitespace-nowrap text-xs text-slate-400 hover:text-white"
          onClick={() => {
            useShift.getState().setCurrent(null);
            hd.backToInbox();
          }}
        >
          <ArrowLeft size={13} /> {x.back}
        </button>
        <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-0.5 whitespace-nowrap font-mono text-[11px] text-slate-400">
          {!tutorial && (
            <button
              onClick={() => hd.setGuided(!hd.guided)}
              aria-pressed={hd.guided}
              title={hd.guided ? p.guidedOn : p.guidedOff}
              className={`flex items-center gap-1 rounded-md border px-1.5 py-px font-sans ${hd.guided ? 'border-sky-400/50 bg-sky-400/10 text-sky-200' : 'border-ink-600 text-slate-500 hover:text-slate-300'}`}
            >
              <Compass size={12} /> {p.guided}
            </button>
          )}
          <ShiftClock />
          <span className="flex items-center gap-1">
            <TimerIcon size={12} /> <Timer from={hd.startedAt} />
          </span>
          <span className="flex items-center gap-1">
            <Keyboard size={12} /> {hd.commands.length + hd.checked.length + hd.actionsDone.length}
          </span>
        </div>
      </div>

      <article className="rounded-xl border border-ink-600 bg-ink-850 p-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Pill className={CATEGORY[ticket.category].cls}>{CATEGORY[ticket.category][lang]}</Pill>
          <Pill className={PRIORITY[ticket.priority].cls}>{PRIORITY[ticket.priority][lang]}</Pill>
          <Pill className={lvl.cls}>{lvl[lang]}</Pill>
        </div>
        <h2 className="mt-2 text-base font-semibold leading-snug text-white">{lt(ticket.subject)}</h2>
        <p className="mt-0.5 font-mono text-[11px] text-slate-500">
          {ticket.reporter.user === 'gosc' ? 'recepcja@firma.local' : `${ticket.reporter.user}@firma.local`} · {ticket.reporter.device}
        </p>
        <p className="mt-2.5 text-sm leading-relaxed text-slate-300">{lt(ticket.body)}</p>
        {!!ticket.kb?.length && (
          <button onClick={() => hd.setConsoleTab('kb')} className="mt-2.5 flex items-center gap-1.5 text-[11px] text-slate-500 hover:text-sky-300">
            <BookOpen size={12} /> {x.kb}
          </button>
        )}
      </article>

      {guided && <PlanPanel />}
      {!guided && !tutorial && (
        <div className="rounded-xl border border-sky-400/40 bg-sky-400/5 p-3">
          <p className="text-[13px] font-medium text-white">{p.offTitle}</p>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-slate-300">{p.offText}</p>
          <button onClick={() => hd.setGuided(true)} className="mt-2 flex items-center gap-1.5 rounded-lg border border-sky-400/50 bg-sky-400/10 px-2.5 py-1 text-xs text-sky-200 hover:bg-sky-400/20">
            <Compass size={13} /> {p.turnOn}
          </button>
        </div>
      )}
      <Conversation />
      <OnSite />
      <Diagnosis />
      <FixPanel />
      <Section icon={NotebookPen} title={x.note}>
        <NoteEditor />
      </Section>

      <AnimatePresence>
        {last && (
          <motion.div key={JSON.stringify(last)} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className={`rounded-lg border px-3 py-2 text-xs leading-relaxed ${last.some((l) => l.tone === 'err') ? 'border-red-500/40 bg-red-500/10 text-red-100' : last.some((l) => l.tone === 'warn') ? 'border-amber-400/40 bg-amber-400/10 text-amber-100' : last.some((l) => l.tone === 'ok') ? 'border-emerald-400/40 bg-emerald-400/10 text-emerald-100' : 'border-ink-600 bg-ink-850 text-slate-300'}`}>
            <p className="mb-0.5 text-[10px] uppercase tracking-wider opacity-70">{x.last}</p>
            {last.map((l, i) => (
              <p key={i}>{l.text}</p>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="space-y-2">
        {/* W przewodniku te same podpowiedzi są przy kroku „diagnoza” */}
        {!guided && ticket.hints.slice(0, hd.hintsShown).map((h, i) => (
          <p key={i} className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs leading-relaxed text-sky-100">
            <span className="font-semibold">
              {x.hint} {i + 1}:
            </span>{' '}
            {lt(h)}
          </p>
        ))}
        {!guided && hd.hintsShown < ticket.hints.length && (
          <button className="flex items-center gap-1.5 text-xs text-sky-300 hover:text-sky-200" onClick={hd.showHint}>
            <Lightbulb size={13} /> {x.showHint}
          </button>
        )}
      </div>
      {guided && <CurrentStepBar />}
    </div>
  );
}
