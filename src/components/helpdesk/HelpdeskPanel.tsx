/** Lewy panel trybu Help Desk: skrzynka zgłoszeń albo bieżące zgłoszenie z podpowiedziami i wyborem naprawy. */
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { tickets } from '../../data/tickets';
import { useT } from '../../i18n/useT';
import { getTicket, getVariant, ticketWeight, useHelpdesk } from '../../state/helpdeskStore';
import type { TicketCategory } from '../../types';
import { getDevice } from '../../engine/network';
import { topology } from '../../data/topology';

const PRIORITY = {
  high: { cls: 'border-red-500/50 bg-red-500/10 text-red-300', pl: 'wysoki', en: 'high' },
  medium: { cls: 'border-amber-500/50 bg-amber-500/10 text-amber-300', pl: 'średni', en: 'medium' },
  low: { cls: 'border-slate-500/50 bg-slate-500/10 text-slate-300', pl: 'niski', en: 'low' },
};

export const fmtTime = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

function Timer({ from }: { from: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);
  return <>{fmtTime(now - from)}</>;
}

/** Kategorie zgłoszeń – nazwy i kolory (do filtra i plakietek). */
export const CATEGORY: Record<TicketCategory, { pl: string; en: string; cls: string }> = {
  ad: { pl: 'Konta i AD', en: 'Accounts & AD', cls: 'border-indigo-400/40 text-indigo-200' },
  network: { pl: 'Sieć', en: 'Network', cls: 'border-sky-400/40 text-sky-200' },
  hardware: { pl: 'Sprzęt', en: 'Hardware', cls: 'border-orange-400/40 text-orange-200' },
  printer: { pl: 'Drukarki', en: 'Printers', cls: 'border-teal-400/40 text-teal-200' },
  software: { pl: 'Oprogramowanie', en: 'Software', cls: 'border-violet-400/40 text-violet-200' },
  security: { pl: 'Bezpieczeństwo', en: 'Security', cls: 'border-rose-400/40 text-rose-200' },
};

function Inbox() {
  const { t, lt, lang } = useT();
  const { openTicket, openRandom, best, solved, filter, setFilter } = useHelpdesk();
  const list = tickets.filter((tk) => filter === 'all' || tk.category === filter);
  const total = list.reduce((sum, tk) => sum + ticketWeight(solved[tk.id] ?? 0), 0);
  const solvedCount = tickets.filter((tk) => solved[tk.id]).length;
  return (
    <div className="space-y-4 p-4">
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-white">{t('inbox')}</h2>
          <span className="font-mono text-[11px] text-slate-500">
            {solvedCount}/{tickets.length} {t('solved')}
          </span>
        </div>
        <p className="mt-0.5 text-xs leading-relaxed text-slate-400">{t('inboxHint')}</p>
      </div>
      <button onClick={openRandom} className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent py-2.5 text-sm font-semibold text-ink-950 shadow-lg shadow-sky-500/20 transition-transform hover:scale-[1.01]">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="2" y="2" width="12" height="12" rx="2.5" /><circle cx="5.5" cy="5.5" r="1" fill="currentColor" /><circle cx="10.5" cy="10.5" r="1" fill="currentColor" /><circle cx="8" cy="8" r="1" fill="currentColor" /></svg>
        {t('randomTicket')}
      </button>
      <p className="-mt-2 text-center text-[11px] text-slate-500">{t('randomHint')}</p>
      <div className="flex flex-wrap gap-1.5">
        {(['all', ...Object.keys(CATEGORY)] as (TicketCategory | 'all')[]).map((c) => (
          <button
            key={c}
            onClick={() => setFilter(c)}
            aria-pressed={filter === c}
            className={`rounded-full border px-2.5 py-0.5 text-[11px] transition-colors ${filter === c ? 'border-accent bg-sky-400/15 text-white' : 'border-ink-600 text-slate-400 hover:text-white'}`}
          >
            {c === 'all' ? t('filterAll') : CATEGORY[c][lang]} <span className="text-slate-500">{c === 'all' ? tickets.length : tickets.filter((x) => x.category === c).length}</span>
          </button>
        ))}
      </div>
      <ul className="space-y-2">
        {list.map((tk) => {
          const b = best[tk.id];
          const n = solved[tk.id] ?? 0;
          const chance = Math.round((ticketWeight(n) / total) * 100);
          return (
            <li key={tk.id}>
              <button onClick={() => openTicket(tk.id)} className="group w-full rounded-xl border border-ink-600 bg-ink-850 p-3 text-left transition-colors hover:border-accent/60 hover:bg-ink-800">
                <div className="flex items-center justify-between gap-2">
                  <span className={`rounded-md border px-1.5 py-px text-[10px] ${CATEGORY[tk.category].cls}`}>{CATEGORY[tk.category][lang]}</span>
                  <span className={`rounded-md border px-1.5 py-px text-[10px] ${PRIORITY[tk.priority].cls}`}>{PRIORITY[tk.priority][lang]}</span>
                </div>
                <div className="mt-1.5 text-sm font-medium text-white group-hover:text-sky-200">{lt(tk.subject)}</div>
                <div className="mt-0.5 flex justify-between text-xs text-slate-500">
                  <span>
                    {tk.reporter.user} · {getDevice(topology, tk.reporter.device).hostname}
                  </span>
                  <span className="font-mono text-[10.5px]" title={t('chanceTitle')}>
                    🎲 {chance}%
                  </span>
                </div>
                {b && (
                  <div className="mt-1.5 text-[11px] text-emerald-400">
                    ✓ {t('solved')} {n}× · {t('bestScore')} {b.score} pkt · {fmtTime(b.timeMs)}
                  </div>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const WHERE = {
  desk: { pl: 'Przy biurku', en: 'At the desk', icon: '🖥️' },
  rack: { pl: 'W szafie / serwerowni', en: 'In the rack room', icon: '🗄️' },
  remote: { pl: 'Zdalnie', en: 'Remotely', icon: '🛰️' },
};

/** Rozmowa z użytkownikiem i sprawdzenia „fizyczne” – to też jest praca Help Desku. */
function Investigation() {
  const { t, lt, lang } = useT();
  const hd = useHelpdesk();
  const ticket = getTicket(hd.ticketId)!;
  const vid = hd.variantId ?? '';
  if (!ticket.questions?.length && !ticket.checks?.length) return null;
  return (
    <div className="space-y-3">
      {!!ticket.questions?.length && (
        <section>
          <h3 className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">💬 {t('askUser')}</h3>
          <div className="space-y-1.5">
            {ticket.questions.map((q, i) =>
              hd.asked.includes(i) ? (
                <div key={i} className="space-y-1 text-xs">
                  <p className="ml-6 rounded-lg rounded-tr-sm bg-sky-500/15 px-2.5 py-1.5 text-sky-100">{lt(q.q)}</p>
                  <p className="mr-6 rounded-lg rounded-tl-sm bg-ink-800 px-2.5 py-1.5 text-slate-200">{lt(q.aByVariant?.[vid] ?? q.a)}</p>
                </div>
              ) : (
                <button key={i} onClick={() => hd.ask(i)} className="block w-full rounded-lg border border-dashed border-ink-600 px-2.5 py-1.5 text-left text-xs text-slate-300 hover:border-sky-400/60 hover:text-white">
                  {lt(q.q)}
                </button>
              ),
            )}
          </div>
        </section>
      )}
      {!!ticket.checks?.length && (
        <section>
          <h3 className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">🔎 {t('checkOnSite')}</h3>
          <div className="space-y-1.5">
            {ticket.checks.map((c) => {
              const done = hd.checked.includes(c.id);
              return (
                <div key={c.id} className={`rounded-lg border text-xs ${done ? 'border-amber-400/30 bg-amber-400/5' : 'border-ink-600'}`}>
                  <button onClick={() => hd.check(c.id)} disabled={done} className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-slate-200 enabled:hover:text-white">
                    <span title={WHERE[c.where][lang]}>{WHERE[c.where].icon}</span>
                    <span className="flex-1">{lt(c.label)}</span>
                    {!done && <span className="text-[10px] text-slate-500">{WHERE[c.where][lang]}</span>}
                  </button>
                  {done && <p className="border-t border-amber-400/20 px-2.5 py-1.5 leading-relaxed text-amber-100">{lt(c.resultByVariant?.[vid] ?? c.result)}</p>}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

function ActiveTicket() {
  const { t, lt, lang } = useT();
  const hd = useHelpdesk();
  const ticket = getTicket(hd.ticketId)!;
  const variant = getVariant(ticket, hd.variantId)!;
  const [choice, setChoice] = useState<string | null>(null);
  const fb = hd.lastFeedback;
  const fbFix = fb ? ticket.fixes.find((f) => f.id === fb.fixId) : undefined;

  return (
    <div className="space-y-4 p-4">
      <div className="flex items-center justify-between">
        <button className="text-xs text-slate-400 hover:text-white" onClick={hd.backToInbox}>
          ← {t('inbox')}
        </button>
        <div className="flex items-center gap-3 font-mono text-xs text-slate-400">
          <span title={t('time')}>⏱ <Timer from={hd.startedAt} /></span>
          <span title={t('commandsCount')}>⌨ {hd.commands.length + hd.checked.length}</span>
        </div>
      </div>

      {/* Treść zgłoszenia jak w systemie ticketowym */}
      <article className="rounded-xl border border-ink-600 bg-ink-850 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-white">{lt(ticket.subject)}</h2>
          <span className={`shrink-0 rounded-md border px-1.5 py-px text-[10px] ${PRIORITY[ticket.priority].cls}`}>{PRIORITY[ticket.priority][lang]}</span>
        </div>
        <p className="mt-1 font-mono text-[11px] text-slate-500">
          {ticket.reporter.user}@firma.local · {ticket.reporter.device}
        </p>
        <p className="mt-2.5 text-sm leading-relaxed text-slate-300">{lt(ticket.body)}</p>
      </article>

      <Investigation />

      {/* Podpowiedzi */}
      <div className="space-y-2">
        {ticket.hints.slice(0, hd.hintsShown).map((h, i) => (
          <p key={i} className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs leading-relaxed text-sky-100">
            <span className="font-semibold">{t('hintLabel')} {i + 1}:</span> {lt(h)}
          </p>
        ))}
        {hd.hintsShown < ticket.hints.length && (
          <button className="text-xs text-sky-300 hover:text-sky-200" onClick={hd.showHint}>
            💡 {t('showHint')} (−10 pkt)
          </button>
        )}
      </div>

      {/* Wybór naprawy */}
      <div>
        <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">{t('fixTitle')}</h3>
        <div className="space-y-1.5" role="radiogroup">
          {ticket.fixes.map((f) => {
            const tried = hd.wrongFixes.includes(f.id);
            return (
              <label
                key={f.id}
                className={`flex cursor-pointer gap-2.5 rounded-lg border p-2.5 text-xs transition-colors ${choice === f.id ? 'border-accent bg-sky-400/10' : tried ? 'border-red-500/30 bg-red-500/5 opacity-70' : 'border-ink-600 bg-ink-850 hover:border-ink-600 hover:bg-ink-800'}`}
              >
                <input type="radio" name="fix" className="mt-0.5 accent-sky-400" checked={choice === f.id} onChange={() => setChoice(f.id)} />
                <span>
                  <span className="block text-slate-200">{lt(f.label)}</span>
                  {f.command && f.command !== '—' && <span className="mt-0.5 block font-mono text-[10.5px] text-slate-500">{f.command}</span>}
                </span>
              </label>
            );
          })}
        </div>
        <button
          disabled={!choice}
          onClick={() => choice && hd.applyFix(choice)}
          className="mt-3 w-full rounded-lg bg-accent py-2 text-sm font-semibold text-ink-950 transition-opacity disabled:opacity-40"
        >
          {t('applyFix')}
        </button>
        <AnimatePresence>
          {fb && !fb.ok && fbFix && (
            <motion.p key={fb.fixId + hd.wrongFixes.length} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="mt-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs leading-relaxed text-red-200">
              <span className="font-semibold">{t('wrongFix')}</span> {lt(fbFix.feedbackByVariant?.[variant.id] ?? fbFix.feedback)}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

export function HelpdeskPanel() {
  const hd = useHelpdesk();
  const show = hd.active && (hd.phase === 'inbox' || hd.phase === 'diagnosing');
  return (
    <AnimatePresence>
      {show && (
        <motion.section
          initial={{ y: 40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 40, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 32 }}
          className="scrollbar-thin absolute inset-x-3 top-3 z-20 mx-auto max-h-[45%] max-w-[680px] overflow-y-auto rounded-2xl border border-ink-600 bg-ink-900/95 shadow-2xl shadow-black/40 backdrop-blur-md lg:static lg:m-3 lg:mr-0 lg:max-h-none lg:w-[380px] lg:max-w-none lg:shrink-0 lg:self-stretch"
        >
          {hd.phase === 'inbox' ? <Inbox /> : <ActiveTicket />}
        </motion.section>
      )}
    </AnimatePresence>
  );
}
