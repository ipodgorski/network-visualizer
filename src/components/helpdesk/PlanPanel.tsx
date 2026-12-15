/**
 * Tryb z przewodnikiem: najpierw układasz plan działania z kart (część kart to pułapki),
 * potem wykonujesz go sam. Kroki odhaczają się, gdy naprawdę je zrobisz (polecenie, sprawdzenie, narzędzie).
 * Podpowiedzi dla każdego kroku są stopniowane: po co → gdzie → jak dokładnie.
 */
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Circle, Eye, Lightbulb, ListOrdered, RotateCcw, SkipForward, X } from 'lucide-react';
import { useMemo } from 'react';
import { buildPlan, cardDone, type Plan, type PlanCard, type PlanProgress } from '../../engine/plan';
import { noteParts } from '../../engine/notes';
import { planTxt } from '../../i18n/ui/plan';
import { useT } from '../../i18n/useT';
import { getTicket, getVariant, useHelpdesk } from '../../state/helpdeskStore';
import { Pill, Section } from './ui';

type HdState = ReturnType<typeof useHelpdesk.getState>;

/** Co już zrobiono w zgłoszeniu – na tej podstawie kroki planu odhaczają się same. */
export function planProgress(s: HdState): PlanProgress {
  return {
    commands: s.commands,
    asked: s.asked,
    checked: s.checked,
    toolsOpened: s.toolsOpened,
    identityDone: s.identityVerified || s.identityFailed,
    diagnosed: !!s.diagnosis,
    fixed: s.phase !== 'diagnosing' || s.tried.length > 0 || s.actionsDone.length > 0,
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

function usePlan(): Plan | null {
  const ticketId = useHelpdesk((s) => s.ticketId);
  const variantId = useHelpdesk((s) => s.variantId);
  return useMemo(() => {
    const t = getTicket(ticketId);
    const v = getVariant(t, variantId);
    return t && v ? buildPlan(t, v) : null;
  }, [ticketId, variantId]);
}

function Builder({ plan }: { plan: Plan }) {
  const { lt, lang } = useT();
  const x = planTxt[lang];
  const st = useHelpdesk((s) => s.plan);
  const hd = useHelpdesk.getState();
  const byId = new Map(plan.pool.map((c) => [c.id, c]));
  const chosen = st.order.map((id) => byId.get(id)).filter((c): c is PlanCard => !!c);
  const left = plan.pool.filter((c) => !st.order.includes(c.id));
  const failed = !!st.issues?.length;
  return (
    <Section icon={ListOrdered} title={x.title} tone="accent">
      <div className="space-y-3">
        <p className="text-xs leading-relaxed text-slate-300">{x.intro}</p>

        <div>
          <p className="mb-1.5 text-[10px] uppercase tracking-wider text-slate-500">{x.yours}</p>
          {chosen.length ? (
            <ol className="space-y-1">
              {chosen.map((c, i) => (
                <li key={c.id}>
                  <button
                    onClick={() => useHelpdesk.getState().planRemove(c.id)}
                    className="group flex w-full items-start gap-2 rounded-lg border border-sky-400/40 bg-sky-400/5 px-2.5 py-1.5 text-left text-xs text-slate-100 hover:border-red-400/50"
                    aria-label={`${i + 1}. ${lt(c.text)}`}
                  >
                    <span className="w-4 shrink-0 font-mono text-sky-300">{i + 1}.</span>
                    <span className="flex-1">{lt(c.text)}</span>
                    <X size={13} className="mt-px shrink-0 text-slate-500 group-hover:text-red-300" />
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <p className="rounded-lg border border-dashed border-ink-600 px-2.5 py-2 text-[11px] text-slate-500">{x.empty}</p>
          )}
        </div>

        {!!left.length && (
          <div>
            <p className="mb-1.5 text-[10px] uppercase tracking-wider text-slate-500">{x.pool}</p>
            <div className="flex flex-wrap gap-1.5">
              {left.map((c) => (
                <button key={c.id} onClick={() => useHelpdesk.getState().planAdd(c.id)} className="rounded-lg border border-ink-600 px-2.5 py-1.5 text-left text-xs text-slate-200 hover:border-sky-400/60 hover:bg-sky-400/5 hover:text-white">
                  {lt(c.text)}
                </button>
              ))}
            </div>
          </div>
        )}

        <AnimatePresence>
          {failed && (
            <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-xs leading-relaxed text-amber-100" role="status">
              <p className="mb-1 flex items-center gap-1.5 font-semibold">
                <AlertTriangle size={13} /> {x.issues}
              </p>
              <ul className="list-disc space-y-1 pl-4">
                {st.issues!.map((is, i) => (
                  <li key={i} className={is.kind === 'trap' ? 'text-red-200' : ''}>
                    {lt(is.text)}
                  </li>
                ))}
              </ul>
            </motion.div>
          )}
        </AnimatePresence>
        {st.revealed && !failed && <p className="rounded-lg border border-sky-400/30 bg-sky-400/10 px-3 py-2 text-xs text-sky-100">{x.revealed}</p>}

        <div className="flex flex-wrap items-center gap-2">
          <button disabled={!st.order.length} onClick={hd.planSubmit} className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-ink-950 disabled:opacity-40">
            {x.check}
          </button>
          {!!st.order.length && (
            <button onClick={hd.planClear} className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-white">
              <RotateCcw size={12} /> {x.clear}
            </button>
          )}
          {st.attempts > 0 && !st.revealed && (
            <button onClick={hd.planReveal} className="flex items-center gap-1 text-[11px] text-sky-300 hover:text-sky-200">
              <Eye size={12} /> {x.reveal}
            </button>
          )}
          <button onClick={hd.planSkip} className="ml-auto flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-200">
            <SkipForward size={12} /> {x.skip}
          </button>
        </div>
      </div>
    </Section>
  );
}

function Step({ card, n, done, current }: { card: PlanCard; n: number; done: boolean; current: boolean }) {
  const { lt, lang } = useT();
  const x = planTxt[lang];
  const level = useHelpdesk((s) => s.plan.hints[card.id] ?? 0);
  const hd = useHelpdesk.getState();
  return (
    <li className={`rounded-lg border px-2.5 py-1.5 text-xs ${done ? 'border-emerald-400/25 bg-emerald-400/5' : current ? 'border-sky-400/50 bg-sky-400/5' : 'border-ink-600'}`}>
      <div className="flex items-start gap-2">
        <button onClick={() => hd.planTick(card.id)} title={x.manual} aria-label={`${x.manual}: ${lt(card.text)}`} className="mt-px shrink-0">
          {done ? <CheckCircle2 size={14} className="text-emerald-300" /> : <Circle size={14} className="text-slate-500 hover:text-slate-300" />}
        </button>
        <span className={`flex-1 ${done ? 'text-slate-400 line-through decoration-slate-600' : 'text-slate-100'}`}>
          <span className="font-mono text-slate-500">{n}.</span> {lt(card.text)}
          {current && <Pill className="ml-1.5 border-sky-400/40 text-sky-300">{x.next}</Pill>}
        </span>
        {!done && level < 3 && (
          <button onClick={() => hd.planHint(card.id)} className="flex shrink-0 items-center gap-1 text-[10.5px] text-amber-300/80 hover:text-amber-200">
            <Lightbulb size={11} /> {x.tiers[level]}
          </button>
        )}
      </div>
      {level > 0 && (
        <div className="mt-1.5 space-y-1 border-t border-ink-700 pt-1.5 pl-6 text-[11px] leading-relaxed">
          <p className="text-slate-300">
            <span className="text-amber-300/90">{x.tiers[0]}</span> {lt(card.why)}
          </p>
          {level > 1 && (
            <p className="text-slate-300">
              <span className="text-amber-300/90">{x.tiers[1]}</span> {x.tool[card.tool]}
            </p>
          )}
          {level > 2 && (
            <p className="text-slate-300">
              <span className="text-amber-300/90">{x.tiers[2]}</span> {card.exact ? <code className="rounded bg-ink-950/70 px-1 py-px font-mono text-[11px] text-sky-200">{card.exact}</code> : x.noExact}
            </p>
          )}
        </div>
      )}
    </li>
  );
}

function Runner({ plan }: { plan: Plan }) {
  const { lang } = useT();
  const x = planTxt[lang];
  const s = useHelpdesk();
  const byId = new Map(plan.pool.map((c) => [c.id, c]));
  const cards = s.plan.order.map((id) => byId.get(id)).filter((c): c is PlanCard => !!c && c.kind !== 'trap');
  const p = planProgress(s);
  const done = cards.map((c) => cardDone(c, p) || s.plan.ticks.includes(c.id));
  const current = done.indexOf(false);
  const count = done.filter(Boolean).length;
  return (
    <Section icon={ListOrdered} title={x.run} tone="accent" right={<Pill className={count === cards.length ? 'border-emerald-400/40 text-emerald-300' : 'border-ink-600 text-slate-400'}>{count}/{cards.length}</Pill>}>
      {count === 0 && <p className="mb-2 text-[11px] leading-relaxed text-emerald-200">✓ {x.good}</p>}
      <ol className="space-y-1">
        {cards.map((c, i) => (
          <Step key={c.id} card={c} n={i + 1} done={done[i]} current={i === current} />
        ))}
      </ol>
    </Section>
  );
}

/** Panel planu – pokazywany w trybie z przewodnikiem. */
export function PlanPanel() {
  const { lang } = useT();
  const plan = usePlan();
  const status = useHelpdesk((s) => s.plan.status);
  if (!plan) return null;
  if (status === 'building') return <Builder plan={plan} />;
  if (status === 'skipped')
    return (
      <button onClick={useHelpdesk.getState().planBuild} className="flex items-center gap-1.5 text-[11px] text-slate-500 hover:text-sky-300">
        <ListOrdered size={12} /> {planTxt[lang].title}
      </button>
    );
  return <Runner plan={plan} />;
}
