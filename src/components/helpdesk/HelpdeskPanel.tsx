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
import { CheckCircle2, Dices, Lock, Unlock } from 'lucide-react';
import { UNLOCK_AT, isUnlocked, levelOf, solvedAt, unlockedLevel, useLevels } from '../../state/levels';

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

const LEVEL_TXT = {
  pl: {
    level: 'Poziom',
    names: { 1: 'podstawy', 2: 'średni', 3: 'trudny' } as Record<number, string>,
    locked: 'zablokowany',
    progress: (n: number, lvl: number) => `Rozwiąż ${UNLOCK_AT} różnych zgłoszeń z poziomu ${lvl}, żeby odblokować kolejny: ${n}/${UNLOCK_AT}`,
    all: 'Wszystkie poziomy',
    allHint: 'Pokaż i losuj także zablokowane zgłoszenia',
  },
  en: {
    level: 'Level',
    names: { 1: 'basics', 2: 'medium', 3: 'hard' } as Record<number, string>,
    locked: 'locked',
    progress: (n: number, lvl: number) => `Solve ${UNLOCK_AT} different level ${lvl} tickets to unlock the next one: ${n}/${UNLOCK_AT}`,
    all: 'All levels',
    allHint: 'Show and draw locked tickets too',
  },
};

function Catalog() {
  const { t, lt, lang } = useT();
  const x = LEVEL_TXT[lang];
  const { openTicket, openRandom, best, solved, filter, setFilter } = useHelpdesk();
  const { unlockAll, setUnlockAll } = useLevels();
  const unlocked = unlockedLevel(solved);
  const list = tickets.filter((tk) => filter === 'all' || tk.category === filter);
  const drawable = list.filter((tk) => isUnlocked(tk, solved, unlockAll));
  const total = drawable.reduce((sum, tk) => sum + ticketWeight(solved[tk.id] ?? 0), 0);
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
        <Dices size={16} />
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
      <label className="flex cursor-pointer items-center gap-2 text-[11px] text-slate-400" title={x.allHint}>
        <input type="checkbox" checked={unlockAll} onChange={(e) => setUnlockAll(e.target.checked)} className="accent-sky-400" />
        <Unlock size={12} /> {x.all}
      </label>
      {[1, 2, 3].map((lvl) => {
        const items = list.filter((tk) => levelOf(tk) === lvl);
        if (!items.length) return null;
        const open = unlockAll || lvl <= unlocked;
        const done = solvedAt(solved, lvl);
        return (
          <section key={lvl} className="space-y-2">
            <div className="flex items-center gap-2 border-b border-ink-700 pb-1">
              <span className={`flex h-5 w-5 items-center justify-center rounded-md text-[11px] font-bold ${open ? 'bg-sky-400/15 text-sky-200' : 'bg-ink-800 text-slate-500'}`}>{lvl}</span>
              <h3 className={`text-xs font-semibold ${open ? 'text-slate-200' : 'text-slate-500'}`}>
                {x.level} {lvl} · {x.names[lvl]}
              </h3>
              {!open && (
                <span className="ml-auto flex items-center gap-1 text-[10.5px] text-slate-500">
                  <Lock size={11} /> {x.locked}
                </span>
              )}
            </div>
            {lvl < 3 && !unlockAll && lvl === unlocked && (
              <div className="rounded-lg bg-ink-850 px-2.5 py-1.5">
                <div className="text-[10.5px] text-slate-400">{x.progress(done, lvl)}</div>
                <div className="mt-1 h-1 overflow-hidden rounded-full bg-ink-700">
                  <div className="h-full rounded-full bg-emerald-400 transition-all" style={{ width: `${Math.min(100, (done / UNLOCK_AT) * 100)}%` }} />
                </div>
              </div>
            )}
            <ul className="space-y-2">
              {items.map((tk) => {
                const b = best[tk.id];
                const n = solved[tk.id] ?? 0;
                const chance = open && total ? Math.round((ticketWeight(n) / total) * 100) : 0;
                return (
                  <li key={tk.id}>
                    <button
                      onClick={() => open && openTicket(tk.id)}
                      disabled={!open}
                      className="group w-full rounded-xl border border-ink-600 bg-ink-850 p-3 text-left transition-colors enabled:hover:border-accent/60 enabled:hover:bg-ink-800 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`rounded-md border px-1.5 py-px text-[10px] ${CATEGORY[tk.category].cls}`}>{CATEGORY[tk.category][lang]}</span>
                        <span className={`rounded-md border px-1.5 py-px text-[10px] ${PRIORITY[tk.priority].cls}`}>{PRIORITY[tk.priority][lang]}</span>
                      </div>
                      <div className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-white group-enabled:group-hover:text-sky-200">
                        {!open && <Lock size={12} className="shrink-0 text-slate-500" />}
                        {lt(tk.subject)}
                      </div>
                      <div className="mt-0.5 flex justify-between text-xs text-slate-500">
                        <span>
                          {tk.reporter.user} · {getDevice(topology, tk.reporter.device).hostname}
                        </span>
                        {open && (
                          <span className="flex items-center gap-1 font-mono text-[10.5px]" title={t('chanceTitle')}>
                            <Dices size={11} /> {chance}%
                          </span>
                        )}
                      </div>
                      {b && (
                        <div className="mt-1.5 flex items-center gap-1 text-[11px] text-emerald-400">
                          <CheckCircle2 size={12} /> {t('solved')} {n}× · {t('bestScore')} {b.score} pkt · {fmtTime(b.timeMs)}
                        </div>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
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
