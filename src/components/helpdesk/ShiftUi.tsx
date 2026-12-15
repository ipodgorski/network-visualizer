/**
 * Dzień pracy na Help Desku: wybór trybu, kolejka zgłoszeń z terminami (SLA), zegar,
 * powiadomienia o nowych zgłoszeniach, podsumowanie dnia oraz ekran „Moje postępy”.
 */
import { AnimatePresence, motion } from 'framer-motion';
import { AlarmClock, AlertTriangle, BarChart3, CheckCircle2, Circle, Clock, GraduationCap, Hourglass, Mail, Pause, PhoneCall, PhoneIncoming, PhoneOff, Play, Star, Ticket as TicketIcon, XCircle, Headset, Download, Upload, HardDriveDownload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { activeDirectory } from '../../data/activeDirectory';
import { QUICK_CALLS } from '../../data/quickCalls';
import { castTicket } from '../../engine/cast';
import { useTutorial } from './Tutorial';
import { exportProgress, importProgress, parseProgress, progressFileName } from '../../state/progress';
import { tickets } from '../../data/tickets';
import { useT } from '../../i18n/useT';
import { useHelpdesk } from '../../state/helpdeskStore';
import { summarize, useHistory } from '../../state/historyStore';
import { DAY_LENGTH, fmtClock, minutesLeft, useShift, type ShiftTicket } from '../../state/shiftStore';
import { PATIENCE } from '../../data/callers';
import { CATEGORY } from './categories';
import { shiftTxt as TXT } from '../../i18n/ui/shift';

const PRIO_CLS = { high: 'text-red-300', medium: 'text-amber-300', low: 'text-slate-400' };
const stars = (n: number) => '★'.repeat(Math.round(n)) + '☆'.repeat(5 - Math.round(n));
const Stars = ({ n, size = 11 }: { n: number; size?: number }) => (
  <span className="inline-flex items-center gap-px align-[-1px]">
    {[1, 2, 3, 4, 5].map((i) => (
      <Star key={i} size={size} className={i <= Math.round(n) ? 'fill-amber-300 text-amber-300' : 'text-ink-600'} />
    ))}
  </span>
);

/** Karta startu dnia (w skrzynce, gdy nie trwa dzień pracy). */
export function StartDay() {
  const { lang } = useT();
  const x = TXT[lang];
  const start = useShift((s) => s.start);
  const solved = useHelpdesk((s) => s.solved);
  const openStats = useHistory((s) => s.setStatsOpen);
  const startTutorial = useTutorial((s) => s.start);
  return (
    <div className="rounded-xl border border-accent/40 bg-sky-400/5 p-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold text-white">
          <Headset size={15} className="text-sky-300" /> {x.dayTitle}
        </h2>
        <button onClick={() => openStats(true)} className="flex items-center gap-1 text-[11px] text-sky-300 hover:text-sky-200">
          <BarChart3 size={12} /> {x.stats}
        </button>
      </div>
      <p className="mt-0.5 text-xs leading-relaxed text-slate-400">{x.dayHint}</p>
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <button onClick={() => start('learn', solved)} className="rounded-lg border border-emerald-400/50 bg-emerald-400/10 p-2 text-left hover:bg-emerald-400/20">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-emerald-200">
            <GraduationCap size={14} /> {x.learn}
          </div>
          <div className="mt-0.5 text-[11px] leading-snug text-slate-300">{x.learnHint}</div>
        </button>
        <button onClick={() => start('timed', solved)} className="rounded-lg border border-amber-400/50 bg-amber-400/10 p-2 text-left hover:bg-amber-400/20">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-amber-200">
            <AlarmClock size={14} /> {x.timed}
          </div>
          <div className="mt-0.5 text-[11px] leading-snug text-slate-300">{x.timedHint}</div>
        </button>
      </div>
      <button onClick={startTutorial} className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-ink-600 py-1.5 text-xs text-slate-300 hover:border-emerald-400/50 hover:text-white">
        <GraduationCap size={13} /> {x.tutorial}
      </button>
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
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap font-mono text-[10.5px] ${cls}`}>
      {left < 0 ? <AlertTriangle size={11} /> : <Hourglass size={11} />}
      {left < 0 ? `${x.late} ${Math.round(-left)} ${x.min}` : `${x.left} ${Math.round(left)} ${x.min}`}
    </span>
  );
}

/** Zegar dnia + SLA bieżącego zgłoszenia (nagłówek aktywnego zgłoszenia). */
export function ShiftClock() {
  const { lang } = useT();
  const s = useShift();
  if (s.mode !== 'timed') return s.mode === 'learn' ? <GraduationCap size={13} aria-label={TXT[lang].learnMode} className="text-emerald-300" /> : null;
  const cur = s.queue.find((q) => q.uid === s.currentUid);
  return (
    <span className="flex items-center gap-2 whitespace-nowrap">
      <span className={`inline-flex items-center gap-1 ${s.minutes >= DAY_LENGTH ? 'text-red-400' : 'text-slate-200'}`}>
        <Clock size={12} /> {fmtClock(s.minutes)}
      </span>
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
    hd.openTicket(q.ticketId, q.variantId, Math.round(waited / 6) * PATIENCE.perTenSeconds, q.castTo);
  };
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 rounded-xl border border-ink-600 bg-ink-850 px-3 py-2">
        <div>
          <div className="flex items-center gap-1.5 text-sm font-semibold text-white">
            {s.mode === 'timed' ? <Clock size={14} /> : <GraduationCap size={14} />} {s.mode === 'timed' ? fmtClock(s.minutes) : x.learn}
          </div>
          <div className="text-[11px] text-slate-500">{s.mode === 'timed' ? `${x.timed} · 8:00–16:00` : x.learnMode}</div>
        </div>
        <div className="flex gap-1.5">
          {s.mode === 'timed' && (
            <button onClick={s.togglePause} className="rounded-lg border border-ink-600 px-2 py-1 text-xs text-slate-300 hover:text-white">
              <span className="flex items-center gap-1">
                {s.paused ? <Play size={11} /> : <Pause size={11} />} {s.paused ? x.resume : x.pause}
              </span>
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
            const tk = castTicket(tickets.find((t) => t.id === q.ticketId)!, q.castTo);
            return (
              <li key={q.uid}>
                <button onClick={() => openQ(q)} className="group w-full rounded-xl border border-ink-600 bg-ink-850 p-3 text-left transition-colors hover:border-accent/60 hover:bg-ink-800">
                  <div className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span className={`rounded-md border px-1.5 py-px ${CATEGORY[tk.category].cls}`}>{CATEGORY[tk.category][lang]}</span>
                    <span className={`flex items-center gap-1 ${PRIO_CLS[tk.priority]}`}><Circle size={7} className="fill-current" /> {tk.priority === 'high' ? (lang === 'pl' ? 'wysoki' : 'high') : tk.priority === 'medium' ? (lang === 'pl' ? 'średni' : 'medium') : lang === 'pl' ? 'niski' : 'low'}</span>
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
                  <span className="flex min-w-0 items-center gap-1 truncate text-slate-300">
                    <CheckCircle2 size={12} className="shrink-0 text-emerald-400" /> {lt(tk.subject)}
                  </span>
                  <span className="shrink-0 font-mono text-slate-400">
                    {q.score} pkt · <Stars n={q.satisfaction ?? 0} size={10} />
                    {q.slaMet === false && <AlertTriangle size={11} className="ml-1 inline text-red-400" />}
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
          <span className="flex items-center gap-2">
            <Mail size={14} /> {lt(toast.text)} <span className="text-[11px] text-slate-500">({TXT[lang].newTicket})</span>
          </span>
        </motion.button>
      )}
    </AnimatePresence>
  );
}

/** Krótki telefon, który przerywa pracę nad zgłoszeniem (tylko tryb „Dzień pracy”). */
export function InterruptCall() {
  const { lt, lang } = useT();
  const x = TXT[lang];
  const id = useShift((s) => s.interrupt);
  const resolve = useShift((s) => s.resolveInterrupt);
  const [stage, setStage] = useState<'ring' | 'talk' | 'done'>('ring');
  const [res, setRes] = useState<{ ok: boolean; text: string } | null>(null);
  const [shownId, setShownId] = useState<string | null>(null);
  if (id && id !== shownId) {
    setShownId(id);
    setStage('ring');
    setRes(null);
  }
  const call = QUICK_CALLS.find((c) => c.id === (id ?? shownId));
  const visible = !!call && (!!id || stage === 'done');
  if (!call) return null;
  const who = activeDirectory.users.find((u) => u.sam === call.from)?.displayName ?? call.from;
  const finish = (ok: boolean, text: string) => {
    setRes({ ok, text });
    setStage('done');
  };
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key={call.id}
          role="alertdialog"
          aria-label={x.ringing}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 20 }}
          className="fixed bottom-4 right-4 z-[75] w-[min(24rem,calc(100vw-2rem))] rounded-2xl border border-amber-400/50 bg-ink-900/97 p-4 text-sm text-slate-200 shadow-2xl backdrop-blur"
        >
          <p className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-amber-300">
            <PhoneIncoming size={14} className={stage === 'ring' ? 'animate-pulse' : ''} /> {x.ringing}
          </p>
          <p className="mt-1 font-semibold text-white">{who}</p>
          {stage !== 'ring' && <p className="mt-1.5 leading-relaxed">„{lt(call.q)}”</p>}
          {stage === 'ring' && (
            <div className="mt-3 space-y-1.5">
              <button onClick={() => setStage('talk')} className="flex w-full items-center gap-2 rounded-lg border border-emerald-400/40 px-3 py-1.5 text-left text-xs hover:bg-emerald-400/10">
                <PhoneCall size={13} /> {x.answer}
              </button>
              <button onClick={() => finish(resolve('defer'), call.urgent ? x.deferBad : x.deferOk)} className="flex w-full items-center gap-2 rounded-lg border border-ink-600 px-3 py-1.5 text-left text-xs hover:bg-white/5">
                <TicketIcon size={13} /> {x.defer}
              </button>
              <button onClick={() => finish(resolve('reject'), x.rejectBad)} className="flex w-full items-center gap-2 rounded-lg border border-ink-600 px-3 py-1.5 text-left text-xs text-slate-400 hover:bg-white/5">
                <PhoneOff size={13} /> {x.reject}
              </button>
            </div>
          )}
          {stage === 'talk' && (
            <div className="mt-3 space-y-1.5">
              {call.answers.map((a, i) => (
                <button key={i} onClick={() => finish(resolve(a.ok ? 'answer-ok' : 'answer-wrong'), lt(a.why))} className="block w-full rounded-lg border border-dashed border-ink-600 px-3 py-1.5 text-left text-xs hover:border-sky-400/60">
                  {lt(a.text)}
                </button>
              ))}
            </div>
          )}
          {stage === 'done' && res && (
            <>
              <p className={`mt-2 flex gap-1.5 text-xs leading-relaxed ${res.ok ? 'text-emerald-300' : 'text-red-300'}`}>
                {res.ok ? <CheckCircle2 size={14} className="shrink-0" /> : <XCircle size={14} className="shrink-0" />} {res.text}
              </p>
              <button onClick={() => setShownId(null)} className="mt-3 w-full rounded-lg bg-accent py-1.5 text-xs font-semibold text-ink-950">
                {x.back}
              </button>
            </>
          )}
        </motion.div>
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
                {q.status === 'done' ? <CheckCircle2 size={12} className="mr-1 inline text-emerald-400" /> : <Circle size={12} className="mr-1 inline" />} {lt(tk.subject)}
              </span>
              <span className="shrink-0 font-mono text-slate-400">
                {q.status === 'done' ? (
                  <>
                    {q.score} pkt <Stars n={q.satisfaction ?? 0} size={10} />
                    {q.slaMet === false && <AlertTriangle size={11} className="ml-1 inline text-red-400" />}
                  </>
                ) : (
                  '—'
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {s.calls.total > 0 && (
        <p className="mt-3 text-xs text-slate-300">
          {x.calls}: <span className="font-mono">{s.calls.ok}/{s.calls.total}</span>
        </p>
      )}
      {done.length < s.queue.length && <p className="mt-3 text-[11px] text-slate-500">{x.unsolved}</p>}
      <button onClick={close} className="mt-5 w-full rounded-lg bg-accent py-2 text-sm font-semibold text-ink-950">
        {x.close}
      </button>
    </Modal>
  );
}

/** Zapis postępów do pliku JSON i wczytanie ich z pliku (np. na innym komputerze). */
function ProgressBackup({ x }: { x: (typeof TXT)['pl'] }) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const save = () => {
    const blob = new Blob([JSON.stringify(exportProgress(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = progressFileName();
    a.click();
    URL.revokeObjectURL(url);
  };
  const load = async (file: File | undefined) => {
    if (!file) return;
    const r = parseProgress(await file.text());
    if (!r.ok) {
      setMsg({ ok: false, text: { json: x.errJson, format: x.errFormat, version: x.errVersion }[r.error] });
      return;
    }
    const res = importProgress(r.data);
    const skipped = r.skipped ? ` ${x.importSkipped.replace('{n}', String(r.skipped))}` : '';
    setMsg({ ok: true, text: x.importOk.replace('{t}', String(res.tickets)).replace('{e}', String(res.entries)) + skipped });
    if (fileRef.current) fileRef.current.value = '';
  };
  return (
    <section className="mt-5 rounded-xl border border-ink-600 bg-ink-850 p-3">
      <h3 className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
        <HardDriveDownload size={12} /> {x.backup}
      </h3>
      <p className="mt-1 text-xs text-slate-400">{x.backupHint}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button onClick={save} className="flex items-center gap-1.5 rounded-lg border border-ink-600 px-3 py-1.5 text-xs text-slate-200 hover:border-accent/60 hover:text-white">
          <Download size={13} /> {x.exportBtn}
        </button>
        <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-ink-600 px-3 py-1.5 text-xs text-slate-200 hover:border-accent/60 hover:text-white">
          <Upload size={13} /> {x.importBtn}
          <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" onChange={(e) => load(e.target.files?.[0])} />
        </label>
      </div>
      {msg && (
        <p role="status" className={`mt-2 text-xs ${msg.ok ? 'text-emerald-300' : 'text-red-300'}`}>
          {msg.text}
        </p>
      )}
    </section>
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
      <h2 className="flex items-center gap-2 text-xl font-semibold text-white">
        <BarChart3 size={20} className="text-sky-300" /> {x.statsTitle}
      </h2>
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
      <ProgressBackup x={x} />
    </Modal>
  );
}
