/**
 * Podsumowanie rozwiązanego zgłoszenia: notatka, zakończenie rozmowy, wynik z rozbiciem,
 * przyczyna, lekcja, idealna ścieżka, Twoje kroki i przykładowa notatka.
 */
import { AnimatePresence, motion } from 'framer-motion';
import type { ReactNode } from 'react';
import { ArrowRight, Dices, Inbox, MessageSquareQuote, NotebookPen, PhoneOff, Star } from 'lucide-react';
import { CLOSINGS, satisfactionStars } from '../../data/callers';
import { describeAction } from '../../engine/actions';
import { exampleNote } from '../../engine/notes';
import { useT } from '../../i18n/useT';
import { getTicket, getVariant, scoreBreakdown, useHelpdesk } from '../../state/helpdeskStore';
import { useShift } from '../../state/shiftStore';
import { NoteEditor } from './TicketWork';
import { fmtTime } from './ui';

const TXT = {
  pl: {
    step1: '1. Uzupełnij notatkę w zgłoszeniu',
    step2: '2. Zakończ rozmowę z użytkownikiem',
    sat: 'Zadowolenie użytkownika',
    queue: 'Wróć do kolejki',
    late: 'Po terminie – użytkownik czekał za długo.',
    ontime: 'W terminie.',
    breakdown: 'Skąd ten wynik',
    perfect: 'Bez potknięć – pełne 100 punktów.',
    start: 'Start',
    example: 'Przykładowa dobra notatka',
    yours: 'Twoje kroki',
    pts: 'pkt',
  },
  en: {
    step1: '1. Complete the ticket note',
    step2: '2. End the call with the user',
    sat: 'User satisfaction',
    queue: 'Back to the queue',
    late: 'Overdue – the user waited too long.',
    ontime: 'On time.',
    breakdown: 'Where the score comes from',
    perfect: 'No slips – a full 100 points.',
    start: 'Start',
    example: 'Example of a good note',
    yours: 'Your steps',
    pts: 'pts',
  },
};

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
  const steps = [...hd.commands, ...hd.checked.map((c) => '🔎 ' + lt(ticket!.checks?.find((k) => k.id === c)?.label)), ...hd.actionsDone.map((a) => '⚙ ' + lt(describeAction(a)))];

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
                <section className="mt-3 rounded-xl border border-accent/50 bg-sky-400/5 p-3">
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
                    <span className="text-slate-500">{i + 1}.</span> {c}
                  </li>
                ))}
              </ol>
            </section>
            {steps.length > 0 && (
              <section className="mt-4">
                <H>{x.yours}</H>
                <p className="mt-1.5 font-mono text-[11px] leading-relaxed text-slate-400">{steps.slice(0, 20).join('  ·  ')}</p>
              </section>
            )}
            {closed && (
              <section className="mt-4">
                <H>{x.example}</H>
                <pre className="mt-1.5 whitespace-pre-wrap rounded-lg border border-ink-700 bg-ink-950/60 p-2.5 font-mono text-[11px] leading-relaxed text-slate-300">{exampleNote(ticket!, variant!, fix?.label, lang)}</pre>
              </section>
            )}

            <div className="mt-5 flex gap-2">
              {shiftMode ? (
                <button disabled={!closed} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-accent py-2 text-sm font-semibold text-ink-950 disabled:opacity-40" onClick={hd.backToInbox}>
                  {x.queue} <ArrowRight size={15} />
                </button>
              ) : (
                <>
                  <button disabled={!closed} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-ink-600 py-2 text-sm text-slate-300 hover:bg-ink-800 disabled:opacity-40" onClick={hd.backToInbox}>
                    <Inbox size={15} /> {t('inbox')}
                  </button>
                  <button disabled={!closed} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-accent py-2 text-sm font-semibold text-ink-950 disabled:opacity-40" onClick={hd.openRandom}>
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
