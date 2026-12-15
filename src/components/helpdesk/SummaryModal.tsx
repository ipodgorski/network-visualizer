/** Podsumowanie rozwiązanego zgłoszenia: czas, polecenia, wynik, przyczyna i idealna ścieżka diagnozy. */
import { AnimatePresence, motion } from 'framer-motion';
import { useT } from '../../i18n/useT';
import { computeScore, getTicket, getVariant, useHelpdesk } from '../../state/helpdeskStore';
import { fmtTime } from './HelpdeskPanel';
import { CLOSINGS, satisfactionStars } from '../../data/callers';
import { useShift } from '../../state/shiftStore';

const TXT = {
  pl: { closeCall: 'Zakończ rozmowę z użytkownikiem', sat: 'Zadowolenie użytkownika', queue: 'Wróć do kolejki', late: 'Po terminie – użytkownik czekał za długo.', ontime: 'W terminie.' },
  en: { closeCall: 'End the call with the user', sat: 'User satisfaction', queue: 'Back to the queue', late: 'Overdue – the user waited too long.', ontime: 'On time.' },
};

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
  const score = variant ? computeScore(hd, variant.idealPath.length) : 0;
  const stars = score >= 85 ? 3 : score >= 60 ? 2 : 1;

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
            className="scrollbar-thin max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-ink-600 bg-ink-900 p-5 shadow-2xl"
          >
            <p className="text-xs uppercase tracking-wider text-emerald-400">{t('ticketSolved')}</p>
            <h2 id="summary-title" className="mt-1 text-xl font-semibold text-white">
              {lt(ticket!.subject)}
            </h2>
            <div className="mt-3 text-2xl tracking-widest" aria-label={`${stars}/3`}>
              {[1, 2, 3].map((i) => (
                <span key={i} className={i <= stars ? 'text-amber-300' : 'text-ink-600'}>
                  ★
                </span>
              ))}
              <span className="ml-3 align-middle font-mono text-base text-slate-300">{score} pkt</span>
            </div>
            {!closed ? (
              <section className="mt-4 rounded-xl border border-accent/50 bg-sky-400/5 p-3">
                <h3 className="text-xs font-semibold text-white">📞 {x.closeCall}</h3>
                <div className="mt-2 space-y-1.5">
                  {CLOSINGS.map((c, i) => (
                    <button key={i} onClick={() => hd.closeCall(i)} className="block w-full rounded-lg border border-dashed border-ink-600 px-2.5 py-1.5 text-left text-xs text-slate-200 hover:border-sky-400/60 hover:text-white">
                      {lt(c.label)}
                    </button>
                  ))}
                </div>
              </section>
            ) : (
              <section className="mt-4 rounded-xl border border-ink-600 bg-ink-850 p-3 text-xs">
                <p className="text-slate-300">💬 „{lt(CLOSINGS[hd.closing!].reply)}”</p>
                <p className="mt-1.5 text-slate-400">
                  {x.sat}: <span className="text-base text-amber-300">{'★'.repeat(sat)}<span className="text-ink-600">{'★'.repeat(5 - sat)}</span></span>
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
              <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">{t('rootCause')}</h3>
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
              <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">{t('idealPath')}</h3>
              <ol className="mt-1.5 space-y-1 font-mono text-xs text-sky-200">
                {variant!.idealPath.map((c, i) => (
                  <li key={i}>
                    <span className="text-slate-500">{i + 1}.</span> {c}
                  </li>
                ))}
              </ol>
            </section>
            {hd.commands.length + hd.checked.length > 0 && (
              <section className="mt-4">
                <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">{t('yourPath')}</h3>
                <p className="mt-1.5 font-mono text-[11px] leading-relaxed text-slate-400">{[...hd.commands, ...hd.checked.map((c) => '🔎 ' + lt(ticket!.checks?.find((x) => x.id === c)?.label))].slice(0, 16).join('  ·  ')}</p>
              </section>
            )}
            <div className="mt-5 flex gap-2">
              {shiftMode ? (
                <button disabled={!closed} className="flex-1 rounded-lg bg-accent py-2 text-sm font-semibold text-ink-950 disabled:opacity-40" onClick={hd.backToInbox}>
                  {x.queue} →
                </button>
              ) : (
                <>
                  <button disabled={!closed} className="flex-1 rounded-lg border border-ink-600 py-2 text-sm text-slate-300 hover:bg-ink-800 disabled:opacity-40" onClick={hd.backToInbox}>
                    {t('inbox')}
                  </button>
                  <button disabled={!closed} className="flex-1 rounded-lg bg-accent py-2 text-sm font-semibold text-ink-950 disabled:opacity-40" onClick={hd.openRandom}>
                    🎲 {t('nextRandom')} →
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
