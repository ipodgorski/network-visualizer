/**
 * Podsumowanie rozwiązanego zgłoszenia: notatka, zakończenie rozmowy, wynik z rozbiciem,
 * przyczyna, lekcja, idealna ścieżka, Twoje kroki i przykładowa notatka.
 */
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, ArrowUp, Dices, Inbox, MessageSquareQuote, NotebookPen, PhoneOff, Star, X } from 'lucide-react';
import { CLOSINGS, satisfactionStars } from '../../data/callers';
import { helpFor } from '../../data/cmdHelp';
import { describeAction } from '../../engine/actions';
import { cmdKey } from '../../engine/coach';
import { describeChange } from '../../engine/sideEffects';
import { exampleNote } from '../../engine/notes';
import { planTxt } from '../../i18n/ui/plan';
import { useT } from '../../i18n/useT';
import { getTicket, getVariant, scoreBreakdown, useHelpdesk } from '../../state/helpdeskStore';
import { useShift } from '../../state/shiftStore';
import { NoteEditor } from './TicketWork';
import { fmtTime } from './ui';
import { summaryTxt as TXT } from '../../i18n/ui/summary';
import { StepLabel } from './StepLabel';

const H = ({ children }: { children: ReactNode }) => <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">{children}</h3>;

export function SummaryModal() {
  const { t, lt, lang } = useT();
  const x = TXT[lang];
  const hd = useHelpdesk();
  const shiftMode = useShift((s) => s.mode);
  const lastDone = useShift((s) => s.queue.filter((q) => q.status === 'done').at(-1));
  const closed = hd.closing !== null;
  const sat = satisfactionStars(hd.patience);
  const ticket = getTicket(hd.ticketId);
  const variant = getVariant(ticket, hd.variantId);
  const open = hd.active && hd.phase === 'summary' && !!ticket && !!variant;
  const sb = variant ? scoreBreakdown(hd, variant.idealPath.length) : { total: 0, items: [] };
  const score = sb.total;
  const stars = score >= 85 ? 3 : score >= 60 ? 2 : 1;
  const fix = ticket?.fixes.find((f) => f.id === variant?.correctFix);
  // Złe naprawy z wyjaśnieniem – pokazywane dopiero tutaj, nie w trakcie pracy
  const wrongTried = ticket && variant ? [...new Set(hd.wrongFixes)].filter((id) => id !== variant.correctFix).map((id) => ticket.fixes.find((f) => f.id === id)).filter((f) => !!f).map((f) => ({ f, why: f.feedbackByVariant?.[variant.id] ?? (f.feedback.pl.trim() ? f.feedback : null) })) : [];
  // Okno jest zawsze w drzewie – po powrocie do kolejki zgłoszenia już nie ma, a lista sprawdzeń jeszcze tak
  const steps = ticket ? [...hd.commands, ...hd.checked.map((c) => '🔎 ' + lt(ticket.checks?.find((k) => k.id === c)?.label)), ...hd.actionsDone.map((a) => '⚙ ' + lt(describeAction(a)))] : [];

  // Komendy użyte w zgłoszeniu, każda raz, z objaśnieniem – do zapamiętania
  const learned = ticket ? hd.commands.filter((c, i, all) => helpFor(c) && !/^(end|exit)$/i.test(c) && all.findIndex((o) => cmdKey(o) === cmdKey(c)) === i) : [];

  // Dalej można przejść dopiero po zakończeniu rozmowy. Klik w przycisk albo X przed tym przewija do wyboru zakończenia i go podświetla.
  const closingRef = useRef<HTMLElement>(null);
  const [nudge, setNudge] = useState(false);
  useEffect(() => {
    if (!nudge) return;
    const id = setTimeout(() => setNudge(false), 1600);
    return () => clearTimeout(id);
  }, [nudge]);
  const guard = (go: () => void) => () => {
    if (closed) return go();
    closingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setNudge(true);
  };
  const leave = guard(hd.backToInbox);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && leave();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-3 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="summary-title"
            initial={{ scale: 0.95, y: 10 }}
            animate={{ scale: 1, y: 0 }}
            className="scrollbar-thin max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-ink-600 bg-ink-900 p-5 shadow-2xl"
          >
            <button
              onClick={leave}
              aria-label={closed ? (shiftMode ? x.queue : t('inbox')) : x.closeFirst}
              title={closed ? (shiftMode ? x.queue : t('inbox')) : x.closeFirst}
              className="sticky top-0 z-10 float-right -mr-2 -mt-2 rounded-lg border border-ink-600 bg-ink-900/90 p-1.5 text-slate-400 backdrop-blur hover:text-white"
            >
              <X size={16} />
            </button>
            <p className="text-xs uppercase tracking-wider text-emerald-400">{t('ticketSolved')}</p>
            <h2 id="summary-title" className="mt-1 text-xl font-semibold text-white">
              {lt(ticket!.subject)}
            </h2>
            <div className="mt-3 flex items-center gap-1" aria-label={`${stars}/3`}>
              {[1, 2, 3].map((i) => (
                <Star key={i} size={22} className={i <= stars ? 'fill-amber-300 text-amber-300' : 'text-ink-600'} />
              ))}
              <span className="ml-3 font-mono text-base text-slate-300">
                {score} {x.pts}
              </span>
            </div>

            {!closed ? (
              <>
                <section className="mt-4 rounded-xl border border-ink-600 bg-ink-850 p-3">
                  <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-white">
                    <NotebookPen size={13} /> {x.step1}
                  </h3>
                  <NoteEditor compact />
                </section>
                <section ref={closingRef} className={`mt-3 rounded-xl border p-3 transition-shadow ${nudge ? 'border-amber-300 bg-amber-300/10 ring-2 ring-amber-300/70' : 'border-accent/50 bg-sky-400/5'}`}>
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold text-white">
                    <PhoneOff size={13} /> {x.step2}
                  </h3>
                  <div className="mt-2 space-y-1.5">
                    {CLOSINGS.map((c, i) => (
                      <button key={i} onClick={() => hd.closeCall(i)} className="block w-full rounded-lg border border-dashed border-ink-600 px-2.5 py-1.5 text-left text-xs text-slate-200 hover:border-sky-400/60 hover:text-white">
                        {lt(c.label)}
                      </button>
                    ))}
                  </div>
                </section>
              </>
            ) : (
              <section className="mt-4 rounded-xl border border-ink-600 bg-ink-850 p-3 text-xs">
                <p className="flex gap-1.5 text-slate-300">
                  <MessageSquareQuote size={14} className="shrink-0 text-slate-500" /> „{lt(CLOSINGS[hd.closing!].reply)}”
                </p>
                <p className="mt-1.5 flex flex-wrap items-center gap-1 text-slate-400">
                  {x.sat}:
                  {[1, 2, 3, 4, 5].map((i) => (
                    <Star key={i} size={14} className={i <= sat ? 'fill-amber-300 text-amber-300' : 'text-ink-600'} />
                  ))}
                  {shiftMode === 'timed' && lastDone?.slaMet !== undefined && <span className={lastDone.slaMet ? 'ml-2 text-emerald-300' : 'ml-2 text-red-300'}>{lastDone.slaMet ? x.ontime : x.late}</span>}
                </p>
              </section>
            )}

            <dl className="mt-4 grid grid-cols-4 gap-2 text-center">
              {[
                [t('time'), fmtTime(hd.endedAt - hd.startedAt)],
                [t('commandsCount'), String(hd.commands.length)],
                [t('hintsUsed'), String(hd.hintsShown)],
                [t('wrongFixesCount'), String(hd.wrongFixes.length)],
              ].map(([k, v]) => (
                <div key={k} className="rounded-lg border border-ink-700 bg-ink-850 px-2 py-2">
                  <dt className="text-[10px] text-slate-500">{k}</dt>
                  <dd className="font-mono text-sm text-white">{v}</dd>
                </div>
              ))}
            </dl>

            <section className="mt-4">
              <H>{x.breakdown}</H>
              <ul className="mt-1.5 space-y-0.5 font-mono text-[11.5px]">
                <li className="flex justify-between text-slate-400">
                  <span>{x.start}</span>
                  <span>100</span>
                </li>
                {sb.items.map((i) => (
                  <li key={i.key} className="flex justify-between text-red-300">
                    <span className="font-sans">{lt(i.label)}</span>
                    <span>{i.delta}</span>
                  </li>
                ))}
                {!sb.items.length && <li className="font-sans text-emerald-300">{x.perfect}</li>}
              </ul>
            </section>

            <section className="mt-4">
              <H>{t('rootCause')}</H>
              <p className="mt-1.5 text-[15px] leading-relaxed text-slate-200">{lt(variant!.inShort)}</p>
              <p className="mt-2 text-[13px] leading-relaxed text-slate-400">{lt(variant!.rootCause)}</p>
            </section>
            {(wrongTried.length > 0 || hd.leftovers.length > 0 || hd.extraActions.length > 0 || hd.failedTests > 0) && (
              <section className="mt-4 rounded-lg border border-amber-400/30 bg-amber-400/5 px-3 py-2.5">
                <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-300">{x.learn}</h3>
                {hd.failedTests > 0 && <p className="mt-1 text-[12px] text-amber-100/80">{x.learnTests(hd.failedTests)}</p>}
                {wrongTried.length > 0 && (
                  <>
                    <p className="mt-2 text-[11px] font-medium text-slate-300">{x.learnWrong}</p>
                    <ul className="mt-1 space-y-1.5 text-[12.5px] leading-relaxed">
                      {wrongTried.map(({ f, why }) => (
                        <li key={f.id}>
                          <span className="text-amber-100">✗ {lt(f.label)}</span>
                          {why && <span className="text-slate-300"> – {lt(why)}</span>}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                {hd.leftovers.length > 0 && (
                  <>
                    <p className="mt-2 text-[11px] font-medium text-slate-300">{x.learnLeft}</p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[12.5px] text-red-200">
                      {hd.leftovers.map((f, i) => (
                        <li key={i}>{lt(describeChange(f))}</li>
                      ))}
                    </ul>
                  </>
                )}
                {hd.extraActions.length > 0 && (
                  <>
                    <p className="mt-2 text-[11px] font-medium text-slate-300">{x.learnExtra}</p>
                    <p className="mt-0.5 text-[12px] text-slate-400">{hd.extraActions.map((a) => lt(describeAction(a))).join(' · ')}</p>
                  </>
                )}
              </section>
            )}
            {ticket!.lesson && (
              <section className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-3 py-2">
                <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-emerald-400">{t('lesson')}</h3>
                <p className="mt-1 text-[13px] leading-relaxed text-emerald-50">{lt(ticket!.lesson)}</p>
              </section>
            )}
            <section className="mt-4">
              <H>{t('idealPath')}</H>
              <ol className="mt-1.5 space-y-1 font-mono text-xs text-sky-200">
                {variant!.idealPath.map((c, i) => (
                  <li key={i}>
                    <span className="text-slate-500">{i + 1}.</span> <StepLabel step={c} />
                  </li>
                ))}
              </ol>
            </section>
            {learned.length > 0 && (
              <section className="mt-4">
                <H>{planTxt[lang].remember}</H>
                <ul className="mt-1.5 space-y-1 text-[12px] text-slate-300">
                  {learned.map((c) => (
                    <li key={c}>
                      <code className="font-mono text-sky-200">{c}</code> – {lt(helpFor(c))}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {steps.length > 0 && (
              <section className="mt-4">
                <H>{x.yours}</H>
                <ul className="mt-1.5 flex flex-wrap gap-1.5 font-mono text-[11px] text-slate-300">
                  {steps.slice(0, 20).map((st, i) => (
                    <li key={i} className="rounded-md border border-ink-700 bg-ink-950/50 px-1.5 py-0.5">
                      <StepLabel step={st} />
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {closed && (
              <section className="mt-4">
                <H>{x.example}</H>
                <pre className="mt-1.5 whitespace-pre-wrap rounded-lg border border-ink-700 bg-ink-950/60 p-2.5 font-mono text-[11px] leading-relaxed text-slate-300">{exampleNote(ticket!, variant!, fix?.label, lang)}</pre>
              </section>
            )}

            {!closed && (
              <button onClick={guard(() => {})} className="mt-5 flex w-full items-center gap-2 rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-left text-xs text-amber-100 hover:bg-amber-400/15">
                <ArrowUp size={14} className="shrink-0" /> {x.closeFirst}
              </button>
            )}
            <div className={`${closed ? 'mt-5' : 'mt-2'} flex gap-2`}>
              {shiftMode ? (
                <button aria-disabled={!closed} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-accent py-2 text-sm font-semibold text-ink-950 aria-disabled:opacity-40" onClick={guard(hd.backToInbox)}>
                  {x.queue} <ArrowRight size={15} />
                </button>
              ) : (
                <>
                  <button aria-disabled={!closed} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-ink-600 py-2 text-sm text-slate-300 hover:bg-ink-800 aria-disabled:opacity-40" onClick={guard(hd.backToInbox)}>
                    <Inbox size={15} /> {t('inbox')}
                  </button>
                  <button aria-disabled={!closed} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-accent py-2 text-sm font-semibold text-ink-950 aria-disabled:opacity-40" onClick={guard(hd.openRandom)}>
                    <Dices size={15} /> {t('nextRandom')} <ArrowRight size={15} />
                  </button>
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
