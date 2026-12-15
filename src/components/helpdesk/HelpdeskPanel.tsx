/** Lewy panel trybu Help Desk: skrzynka zgłoszeń albo bieżące zgłoszenie z podpowiedziami i wyborem naprawy. */
import { AnimatePresence, motion } from 'framer-motion';
import { tickets } from '../../data/tickets';
import { useT } from '../../i18n/useT';
import { ticketWeight, useHelpdesk } from '../../state/helpdeskStore';
import type { TicketCategory } from '../../types';
import { CATEGORY } from './categories';
import { TicketWork } from './TicketWork';
import { ShiftQueue, StartDay, catalogLabel } from './ShiftUi';
import { useShift } from '../../state/shiftStore';
import { getDevice } from '../../engine/network';
import { topology } from '../../data/topology';

export { fmtTime } from './ui';
import { PRIORITY, fmtTime } from './ui';
export { CATEGORY } from './categories';

function Inbox() {
  const mode = useShift((s) => s.mode);
  const { lang } = useT();
  if (mode) {
    return (
      <div className="p-4">
        <ShiftQueue />
      </div>
    );
  }
  return (
    <div className="space-y-1 pt-4">
      <div className="px-4">
        <StartDay />
      </div>
      <details className="group" open>
        <summary className="cursor-pointer px-4 pt-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500 hover:text-slate-300">{catalogLabel(lang)}</summary>
        <Catalog />
      </details>
    </div>
  );
}

function Catalog() {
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
          {hd.phase === 'inbox' ? <Inbox /> : <TicketWork />}
        </motion.section>
      )}
    </AnimatePresence>
  );
}
