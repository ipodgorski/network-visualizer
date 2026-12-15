/**
 * Dzień pracy na Help Desku: wybór trybu, kolejka zgłoszeń z terminami (SLA), zegar,
 * powiadomienia o nowych zgłoszeniach, podsumowanie dnia oraz ekran „Moje postępy”.
 */
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef } from 'react';
import { tickets } from '../../data/tickets';
import { useT } from '../../i18n/useT';
import { useHelpdesk } from '../../state/helpdeskStore';
import { summarize, useHistory } from '../../state/historyStore';
import { DAY_LENGTH, fmtClock, minutesLeft, useShift, type ShiftTicket } from '../../state/shiftStore';
import { PATIENCE } from '../../data/callers';
import { CATEGORY } from './categories';

const TXT = {
  pl: {
    dayTitle: 'Dzień pracy na Help Desku',
    dayHint: 'Zgłoszenia przychodzą same. Rozmawiasz z ludźmi, sprawdzasz komputer i sieć, zamykasz sprawy.',
    learn: 'Nauka',
    learnHint: 'Bez zegara i bez presji czasu. Dobre na początek.',
    timed: 'Dzień pracy',
    timedHint: 'Zegar 8:00–16:00 (1 min = 6 s), terminy zależne od priorytetu, użytkownicy się niecierpliwią.',
    catalog: 'Katalog zgłoszeń (trening pojedynczych spraw)',
    stats: 'Moje postępy',
    queue: 'Kolejka zgłoszeń',
    learnMode: 'Tryb nauki – bez limitu czasu',
    pause: 'Pauza',
    resume: 'Wznów',
    endDay: 'Zakończ dzień',
    waiting: 'czeka',
    inProgress: 'w toku',
    left: 'zostało',
    late: 'po terminie',
    min: 'min',
    done: 'Rozwiązane',
    empty: 'Kolejka pusta – czekaj na kolejne zgłoszenia…',
    overtime: 'Koniec dnia pracy – dokończ albo zakończ dzień.',
    newTicket: 'Nowe zgłoszenie',
    daySummary: 'Podsumowanie dnia',
    solved: 'Rozwiązane',
    received: 'Przyszło',
    slaOk: 'W terminie',
    avgScore: 'Śr. wynik',
    avgSat: 'Zadowolenie',
    close: 'Zamknij',
    unsolved: 'Nierozwiązane zgłoszenia przechodzą na jutro.',
    statsTitle: 'Moje postępy',
    total: 'Rozwiązane zgłoszenia',
    unique: 'Różne zgłoszenia',
    clean: 'Bez podpowiedzi i błędów',
    trend: 'Trend (ostatnie 10)',
    byCat: 'Według kategorii',
    history: 'Ostatnie zgłoszenia',
    shifts: 'Dni pracy',
    none: 'Jeszcze nic tu nie ma – rozwiąż pierwsze zgłoszenie.',
    reset: 'Wyczyść historię',
    modes: { practice: 'trening', learn: 'nauka', timed: 'dzień pracy' },
    tip: 'Wskazówka: w trybie „Dzień pracy” cierpliwość użytkownika spada z czasem (−1 co 10 s), a spóźnienie obniża zadowolenie.',
  },
  en: {
    dayTitle: 'A day on the Help Desk',
    dayHint: 'Tickets arrive on their own. You talk to people, check the PC and network, and close cases.',
    learn: 'Learning',
    learnHint: 'No clock, no time pressure. Good to start with.',
    timed: 'Work day',
    timedHint: 'Clock 8:00–16:00 (1 min = 6 s), deadlines by priority, users get impatient.',
    catalog: 'Ticket catalogue (practise single cases)',
    stats: 'My progress',
    queue: 'Ticket queue',
    learnMode: 'Learning mode – no time limit',
    pause: 'Pause',
    resume: 'Resume',
    endDay: 'End the day',
    waiting: 'waiting',
    inProgress: 'in progress',
    left: 'left',
    late: 'overdue',
    min: 'min',
    done: 'Solved',
    empty: 'Queue empty – waiting for new tickets…',
    overtime: 'The work day is over – finish up or end the day.',
    newTicket: 'New ticket',
    daySummary: 'Day summary',
    solved: 'Solved',
    received: 'Received',
    slaOk: 'On time',
    avgScore: 'Avg score',
    avgSat: 'Satisfaction',
    close: 'Close',
    unsolved: 'Unsolved tickets roll over to tomorrow.',
    statsTitle: 'My progress',
    total: 'Tickets solved',
    unique: 'Different tickets',
    clean: 'No hints or mistakes',
    trend: 'Trend (last 10)',
    byCat: 'By category',
    history: 'Recent tickets',
    shifts: 'Work days',
    none: 'Nothing here yet – solve your first ticket.',
    reset: 'Clear history',
    modes: { practice: 'practice', learn: 'learning', timed: 'work day' },
    tip: 'Tip: in "Work day" the caller\'s patience drops over time (−1 every 10 s), and being late lowers satisfaction.',
  },
};

const PRIO_CLS = { high: 'text-red-300', medium: 'text-amber-300', low: 'text-slate-400' };
const stars = (n: number) => '★'.repeat(Math.round(n)) + '☆'.repeat(5 - Math.round(n));

/** Karta startu dnia (w skrzynce, gdy nie trwa dzień pracy). */
export function StartDay() {
  const { lang } = useT();
  const x = TXT[lang];
  const start = useShift((s) => s.start);
  const solved = useHelpdesk((s) => s.solved);
  const openStats = useHistory((s) => s.setStatsOpen);
  return (
    <div className="rounded-xl border border-accent/40 bg-sky-400/5 p-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-white">☎️ {x.dayTitle}</h2>
        <button onClick={() => openStats(true)} className="text-[11px] text-sky-300 hover:text-sky-200">
          📊 {x.stats}
        </button>
      </div>
      <p className="mt-0.5 text-xs leading-relaxed text-slate-400">{x.dayHint}</p>
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <button onClick={() => start('learn', solved)} className="rounded-lg border border-emerald-400/50 bg-emerald-400/10 p-2 text-left hover:bg-emerald-400/20">
          <div className="text-sm font-semibold text-emerald-200">🎓 {x.learn}</div>
          <div className="mt-0.5 text-[11px] leading-snug text-slate-300">{x.learnHint}</div>
        </button>
        <button onClick={() => start('timed', solved)} className="rounded-lg border border-amber-400/50 bg-amber-400/10 p-2 text-left hover:bg-amber-400/20">
          <div className="text-sm font-semibold text-amber-200">⏰ {x.timed}</div>
          <div className="mt-0.5 text-[11px] leading-snug text-slate-300">{x.timedHint}</div>
        </button>
      </div>
    </div>
  );
}

export const catalogLabel = (lang: 'pl' | 'en') => TXT[lang].catalog;

function Deadline({ q, now }: { q: ShiftTicket; now: number }) {
  const { lang } = useT();
  const x = TXT[lang];
  const left = minutesLeft(q, now);
  if (left === null) return null;
  const cls = left < 0 ? 'text-red-400' : left < 20 ? 'text-amber-300' : 'text-slate-400';
  return <span className={`whitespace-nowrap font-mono text-[10.5px] ${cls}`}>{left < 0 ? `⚠ ${x.late} ${Math.round(-left)} ${x.min}` : `⏳ ${x.left} ${Math.round(left)} ${x.min}`}</span>;
}

/** Zegar dnia + SLA bieżącego zgłoszenia (nagłówek aktywnego zgłoszenia). */
export function ShiftClock() {
  const { lang } = useT();
  const s = useShift();
  if (s.mode !== 'timed') return s.mode === 'learn' ? <span title={TXT[lang].learnMode}>🎓</span> : null;
  const cur = s.queue.find((q) => q.uid === s.currentUid);
  return (
    <span className="flex items-center gap-2 whitespace-nowrap">
      <span className={s.minutes >= DAY_LENGTH ? 'text-red-400' : 'text-slate-200'}>🕗 {fmtClock(s.minutes)}</span>
      {cur && <Deadline q={cur} now={s.minutes} />}
    </span>
  );
}

/** Kolejka zgłoszeń dnia pracy. */
export function ShiftQueue() {
  const { lt, lang } = useT();
  const x = TXT[lang];
  const s = useShift();
  const hd = useHelpdesk();
  const pending = s.queue.filter((q) => q.status !== 'done').sort((a, b) => (a.deadline ?? a.arrived) - (b.deadline ?? b.arrived));
  const done = s.queue.filter((q) => q.status === 'done');
  const openQ = (q: ShiftTicket) => {
    s.setCurrent(q.uid);
    // Czekał długo w kolejce? Rozmówca jest już trochę zniecierpliwiony.
    const waited = s.mode === 'timed' ? Math.max(0, s.minutes - q.arrived) : 0;
    hd.openTicket(q.ticketId, q.variantId, Math.round(waited / 6) * PATIENCE.perTenSeconds);
  };
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 rounded-xl border border-ink-600 bg-ink-850 px-3 py-2">
        <div>
          <div className="text-sm font-semibold text-white">{s.mode === 'timed' ? `🕗 ${fmtClock(s.minutes)}` : `🎓 ${x.learn}`}</div>
          <div className="text-[11px] text-slate-500">{s.mode === 'timed' ? `${x.timed} · 8:00–16:00` : x.learnMode}</div>
        </div>
        <div className="flex gap-1.5">
          {s.mode === 'timed' && (
            <button onClick={s.togglePause} className="rounded-lg border border-ink-600 px-2 py-1 text-xs text-slate-300 hover:text-white">
              {s.paused ? `▶ ${x.resume}` : `⏸ ${x.pause}`}
            </button>
          )}
          <button onClick={s.endDay} className="rounded-lg border border-ink-600 px-2 py-1 text-xs text-slate-300 hover:text-white">
            {x.endDay}
          </button>
        </div>
      </div>
      {s.mode === 'timed' && s.minutes >= DAY_LENGTH && <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">{x.overtime}</p>}
      {s.mode === 'timed' && <p className="text-[11px] leading-relaxed text-slate-500">{x.tip}</p>}
      <div>
        <h3 className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
          {x.queue} ({pending.length})
        </h3>
        {pending.length === 0 && <p className="text-xs text-slate-500">{x.empty}</p>}
        <ul className="space-y-2">
          {pending.map((q) => {
            const tk = tickets.find((t) => t.id === q.ticketId)!;
            return (
              <li key={q.uid}>
                <button onClick={() => openQ(q)} className="group w-full rounded-xl border border-ink-600 bg-ink-850 p-3 text-left transition-colors hover:border-accent/60 hover:bg-ink-800">
                  <div className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span className={`rounded-md border px-1.5 py-px ${CATEGORY[tk.category].cls}`}>{CATEGORY[tk.category][lang]}</span>
                    <span className={PRIO_CLS[tk.priority]}>● {tk.priority === 'high' ? (lang === 'pl' ? 'wysoki' : 'high') : tk.priority === 'medium' ? (lang === 'pl' ? 'średni' : 'medium') : lang === 'pl' ? 'niski' : 'low'}</span>
                  </div>
                  <div className="mt-1.5 text-sm font-medium text-white group-hover:text-sky-200">{lt(tk.subject)}</div>
                  <div className="mt-0.5 flex justify-between text-[11px] text-slate-500">
                    <span>
                      {tk.reporter.user} · {s.mode === 'timed' ? fmtClock(q.arrived) : ''} {q.status === 'open' ? `· ${x.inProgress}` : `· ${x.waiting}`}
                    </span>
                    <Deadline q={q} now={s.minutes} />
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      {done.length > 0 && (
        <div>
          <h3 className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
            {x.done} ({done.length})
          </h3>
          <ul className="space-y-1">
            {done.map((q) => {
              const tk = tickets.find((t) => t.id === q.ticketId)!;
              return (
                <li key={q.uid} className="flex items-center justify-between gap-2 rounded-lg border border-ink-700 px-2.5 py-1.5 text-[11px]">
                  <span className="truncate text-slate-300">✓ {lt(tk.subject)}</span>
                  <span className="shrink-0 font-mono text-slate-400">
                    {q.score} pkt · <span className="text-amber-300">{'★'.repeat(q.satisfaction ?? 0)}</span>
                    {q.slaMet === false && <span className="text-red-400"> ⚠</span>}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Zegar dnia: tyka co sekundę, liczy przyjścia zgłoszeń i spadek cierpliwości. */
export function ShiftTicker() {
  const { lt, lang } = useT();
  const mode = useShift((s) => s.mode);
  const toast = useShift((s) => s.toast);
  const dismiss = useShift((s) => s.dismissToast);
  const acc = useRef(0);
  useEffect(() => {
    if (!mode) return;
    const id = setInterval(() => {
      const hd = useHelpdesk.getState();
      const sh = useShift.getState();
      sh.tick(Date.now(), hd.solved);
      if (sh.mode === 'timed' && !sh.paused && !sh.summaryOpen && hd.phase === 'diagnosing' && sh.currentUid !== null) {
        acc.current += 1;
        if (acc.current >= 10) {
          acc.current = 0;
          hd.decay(PATIENCE.perTenSeconds);
        }
      }
    }, 1000);
    return () => clearInterval(id);
  }, [mode]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(dismiss, 6000);
    return () => clearTimeout(id);
  }, [toast, dismiss]);
  return (
    <AnimatePresence>
      {toast && (
        <motion.button
          key={toast.id}
          onClick={dismiss}
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
          className="fixed left-1/2 top-16 z-[70] -translate-x-1/2 rounded-xl border border-amber-400/50 bg-ink-900/95 px-4 py-2 text-sm text-amber-100 shadow-2xl backdrop-blur"
        >
          📨 {lt(toast.text)} <span className="text-[11px] text-slate-500">({TXT[lang].newTicket})</span>
        </motion.button>
      )}
    </AnimatePresence>
  );
}

function Modal({ open, onClose, children, label }: { open: boolean; onClose: () => void; children: React.ReactNode; label: string }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-3 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div role="dialog" aria-modal="true" aria-label={label} initial={{ scale: 0.95, y: 10 }} animate={{ scale: 1, y: 0 }} onClick={(e) => e.stopPropagation()} className="scrollbar-thin max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-ink-600 bg-ink-900 p-5 shadow-2xl">
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const Tile = ({ k, v }: { k: string; v: string }) => (
  <div className="rounded-lg border border-ink-700 bg-ink-850 px-2 py-2 text-center">
    <dt className="text-[10px] text-slate-500">{k}</dt>
    <dd className="font-mono text-sm text-white">{v}</dd>
  </div>
);

export function DaySummary() {
  const { lt, lang } = useT();
  const x = TXT[lang];
  const s = useShift();
  const hd = useHelpdesk();
  const done = s.queue.filter((q) => q.status === 'done');
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  const close = () => {
    s.close();
    hd.backToInbox();
  };
  return (
    <Modal open={s.summaryOpen} onClose={close} label={x.daySummary}>
      <p className="text-xs uppercase tracking-wider text-sky-300">{s.mode === 'timed' ? x.timed : x.learn}</p>
      <h2 className="mt-1 text-xl font-semibold text-white">{x.daySummary}</h2>
      <dl className="mt-4 grid grid-cols-4 gap-2">
        <Tile k={x.solved} v={`${done.length}/${s.queue.length}`} />
        <Tile k={x.slaOk} v={s.mode === 'timed' ? `${done.filter((q) => q.slaMet).length}/${done.length}` : '—'} />
        <Tile k={x.avgScore} v={String(Math.round(avg(done.map((q) => q.score ?? 0))))} />
        <Tile k={x.avgSat} v={`${(Math.round(avg(done.map((q) => q.satisfaction ?? 0)) * 10) / 10).toFixed(1)}★`} />
      </dl>
      <ul className="mt-4 space-y-1">
        {s.queue.map((q) => {
          const tk = tickets.find((t) => t.id === q.ticketId)!;
          return (
            <li key={q.uid} className="flex justify-between gap-2 text-xs">
              <span className={q.status === 'done' ? 'text-slate-200' : 'text-slate-500'}>
                {q.status === 'done' ? '✓' : '○'} {lt(tk.subject)}
              </span>
              <span className="shrink-0 font-mono text-slate-400">
                {q.status === 'done' ? `${q.score} pkt ${'★'.repeat(q.satisfaction ?? 0)}${q.slaMet === false ? ' ⚠' : ''}` : '—'}
              </span>
            </li>
          );
        })}
      </ul>
      {done.length < s.queue.length && <p className="mt-3 text-[11px] text-slate-500">{x.unsolved}</p>}
      <button onClick={close} className="mt-5 w-full rounded-lg bg-accent py-2 text-sm font-semibold text-ink-950">
        {x.close}
      </button>
    </Modal>
  );
}

export function StatsModal() {
  const { lt, lang } = useT();
  const x = TXT[lang];
  const h = useHistory();
  const st = summarize(h.entries);
  const maxCount = Math.max(1, ...st.categories.map((c) => c.count));
  return (
    <Modal open={h.statsOpen} onClose={() => h.setStatsOpen(false)} label={x.statsTitle}>
      <h2 className="text-xl font-semibold text-white">📊 {x.statsTitle}</h2>
      {st.total === 0 ? (
        <p className="mt-3 text-sm text-slate-400">{x.none}</p>
      ) : (
        <>
          <dl className="mt-4 grid grid-cols-3 gap-2">
            <Tile k={x.total} v={String(st.total)} />
            <Tile k={x.unique} v={`${st.unique}/${tickets.length}`} />
            <Tile k={x.avgScore} v={String(st.avgScore)} />
            <Tile k={x.avgSat} v={`${st.avgSatisfaction.toFixed(1)}★`} />
            <Tile k={x.clean} v={String(st.noHint)} />
            <Tile k={x.trend} v={st.trend === null ? '—' : `${st.trend > 0 ? '+' : ''}${st.trend}`} />
          </dl>
          <section className="mt-4">
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">{x.byCat}</h3>
            <div className="mt-1.5 space-y-1">
              {st.categories.map((c) => (
                <div key={c.category} className="flex items-center gap-2 text-xs">
                  <span className="w-28 shrink-0 text-slate-300">{CATEGORY[c.category][lang]}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-ink-700">
                    <div className="h-full bg-sky-400" style={{ width: `${(c.count / maxCount) * 100}%` }} />
                  </div>
                  <span className="w-20 shrink-0 text-right font-mono text-slate-400">
                    {c.count}× · {c.avgScore}
                  </span>
                </div>
              ))}
            </div>
          </section>
          <section className="mt-4">
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">{x.history}</h3>
            <ul className="mt-1.5 space-y-1">
              {h.entries.slice(0, 12).map((e, i) => {
                const tk = tickets.find((t) => t.id === e.ticketId);
                return (
                  <li key={i} className="flex justify-between gap-2 text-xs">
                    <span className="truncate text-slate-300">
                      <span className="text-slate-500">{new Date(e.at).toLocaleDateString(lang === 'pl' ? 'pl-PL' : 'en-GB')}</span> {tk ? lt(tk.subject) : e.ticketId}
                    </span>
                    <span className="shrink-0 font-mono text-slate-400">
                      {e.score} pkt <span className="text-amber-300">{stars(e.satisfaction)}</span> <span className="text-slate-600">{x.modes[e.mode]}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
          {h.shifts.length > 0 && (
            <section className="mt-4">
              <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">{x.shifts}</h3>
              <ul className="mt-1.5 space-y-1">
                {h.shifts.slice(0, 6).map((r, i) => (
                  <li key={i} className="flex justify-between gap-2 text-xs text-slate-300">
                    <span>
                      {new Date(r.at).toLocaleDateString(lang === 'pl' ? 'pl-PL' : 'en-GB')} · {x.modes[r.mode]}
                    </span>
                    <span className="font-mono text-slate-400">
                      {r.solved}/{r.received} · {r.mode === 'timed' ? `${x.slaOk} ${r.slaMet}/${r.solved} · ` : ''}
                      {r.avgScore} pkt · {r.avgSatisfaction}★
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <button onClick={h.clear} className="mt-4 text-[11px] text-slate-500 hover:text-red-300">
            {x.reset}
          </button>
        </>
      )}
    </Modal>
  );
}
