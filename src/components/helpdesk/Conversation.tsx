/**
 * Rozmowa telefoniczna ze zgłaszającym: powitanie, pytania (o zgłoszenie i ogólne), ponaglenia
 * i pasek cierpliwości. Ton rozmowy wpływa na zadowolenie użytkownika w podsumowaniu.
 */
import { Angry, CheckCircle2, Frown, Meh, Phone, RefreshCw, ShieldCheck, Smile, XCircle } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { GENERIC_QUESTIONS, GREETINGS, NUDGE_REPLIES, personaOf, politeForm } from '../../data/callers';
import { activeDirectory } from '../../data/activeDirectory';
import { useT } from '../../i18n/useT';
import { getTicket, useHelpdesk } from '../../state/helpdeskStore';
import { conversationTxt as TXT } from '../../i18n/ui/conversation';

/** Nastrój rozmówcy z cierpliwości – ikona i kolor. */
const MOODS = [
  { min: 70, Icon: Smile, cls: 'text-emerald-300 bg-emerald-400/10' },
  { min: 45, Icon: Meh, cls: 'text-amber-200 bg-amber-400/10' },
  { min: 25, Icon: Frown, cls: 'text-orange-300 bg-orange-400/10' },
  { min: -1, Icon: Angry, cls: 'text-red-300 bg-red-500/10' },
];
const moodOf = (p: number) => MOODS.find((m) => p >= m.min)!;

export function Conversation() {
  const { lt, lang } = useT();
  const x = TXT[lang];
  const hd = useHelpdesk();
  const ticket = getTicket(hd.ticketId)!;
  const persona = personaOf(ticket.reporter.user);
  const name = activeDirectory.users.find((u) => u.sam === ticket.reporter.user)?.displayName ?? (lang === 'pl' ? 'Gość (recepcja)' : 'Guest (reception)');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [hd.chat.length]);
  const pl = (s: string) => (lang === 'pl' ? politeForm(s, persona) : s);
  const p = hd.patience;
  const barCls = p >= 60 ? 'bg-emerald-400' : p >= 35 ? 'bg-amber-400' : 'bg-red-500';

  return (
    <section className="rounded-xl border border-ink-600 bg-ink-850">
      <header className="flex items-center gap-2 border-b border-ink-700 px-3 py-2">
        <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${moodOf(p).cls}`} aria-hidden>
          {(() => {
            const { Icon } = moodOf(p);
            return <Icon size={18} />;
          })()}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 truncate text-xs font-semibold text-white">
            <Phone size={12} className="shrink-0 text-sky-300" /> <span className="truncate">{x.call}: {name}</span>
          </div>
          <div className="text-[10.5px] text-slate-500">
            {x.temper[persona.temper][persona.female ? 1 : 0]}
            {hd.identityVerified && (
              <span className="ml-1.5 inline-flex items-center gap-0.5 text-emerald-300">
                <CheckCircle2 size={11} /> {x.verified}
              </span>
            )}
            {hd.identityFailed && (
              <span className="ml-1.5 inline-flex items-center gap-0.5 text-red-300">
                <XCircle size={11} /> {x.failed}
              </span>
            )}
          </div>
        </div>
        <div className="w-24" title={`${x.patience}: ${Math.round(p)}%`}>
          <div className="text-right text-[10px] text-slate-500">{x.patience}</div>
          <div className="h-1.5 overflow-hidden rounded-full bg-ink-700">
            <div className={`h-full transition-all ${barCls}`} style={{ width: `${p}%` }} />
          </div>
        </div>
      </header>

      {hd.chat.length > 0 && (
        <div className="scrollbar-thin max-h-56 space-y-1 overflow-y-auto px-3 py-2 text-xs">
          {hd.chat.map((m, i) => (
            <p key={i} className={m.from === 'tech' ? 'ml-6 rounded-lg rounded-tr-sm bg-sky-500/15 px-2.5 py-1.5 text-sky-100' : m.from === 'system' ? 'text-center text-[10.5px] text-slate-500' : 'mr-6 rounded-lg rounded-tl-sm bg-ink-800 px-2.5 py-1.5 text-slate-200'}>
              {pl(lt(m.text))}
            </p>
          ))}
          <div ref={end} />
        </div>
      )}

      <div className="space-y-2 border-t border-ink-700 px-3 py-2">
        {!hd.greeted ? (
          <>
            <p className="text-[11px] text-slate-400">{x.greetFirst}</p>
            {GREETINGS.map((g, i) => (
              <button key={i} onClick={() => hd.greet(i)} className="block w-full rounded-lg border border-dashed border-ink-600 px-2.5 py-1.5 text-left text-xs text-slate-300 hover:border-sky-400/60 hover:text-white">
                {lt(g.label)}
              </button>
            ))}
          </>
        ) : hd.nudgePending ? (
          <>
            <p className="text-[11px] text-amber-300">{x.reply}</p>
            {NUDGE_REPLIES.map((r, i) => (
              <button key={i} onClick={() => hd.answerNudge(i)} className="block w-full rounded-lg border border-dashed border-amber-400/40 px-2.5 py-1.5 text-left text-xs text-slate-200 hover:border-amber-300 hover:text-white">
                {lt(r.label)}
              </button>
            ))}
          </>
        ) : (
          <>
            {hd.awaitingTest && (
              <button onClick={hd.askToTest} className="flex w-full items-center gap-2 rounded-lg border border-sky-400/50 bg-sky-400/10 px-2.5 py-1.5 text-left text-xs font-medium text-sky-100 hover:bg-sky-400/20">
                <RefreshCw size={13} className="shrink-0" /> {x.test}
              </button>
            )}
            {!hd.identityVerified && !hd.identityFailed && ticket.reporter.user !== 'gosc' && (
              <button onClick={hd.verifyIdentity} className="flex w-full items-center gap-2 rounded-lg border border-emerald-400/40 px-2.5 py-1.5 text-left text-xs text-emerald-100 hover:bg-emerald-400/10">
                <ShieldCheck size={13} className="shrink-0" /> {x.verify}
              </button>
            )}
            {!!ticket.questions?.some((_, i) => !hd.asked.includes(i)) && (
              <div className="space-y-1">
                <p className="text-[10px] uppercase tracking-wider text-slate-500">{x.ticketQ}</p>
                {ticket.questions!.map((q, i) =>
                  hd.asked.includes(i) ? null : (
                    <button key={i} onClick={() => hd.ask(i)} className="block w-full rounded-lg border border-dashed border-ink-600 px-2.5 py-1.5 text-left text-xs text-slate-300 hover:border-sky-400/60 hover:text-white">
                      {lt(q.q)}
                    </button>
                  ),
                )}
              </div>
            )}
            {GENERIC_QUESTIONS.some((g) => !hd.genericAsked.includes(g.id)) && (
              <details className="text-xs">
                <summary className="cursor-pointer text-[10px] uppercase tracking-wider text-slate-500 hover:text-slate-300">{x.genericQ}</summary>
                <div className="mt-1 space-y-1">
                  {GENERIC_QUESTIONS.filter((g) => !hd.genericAsked.includes(g.id)).map((g) => (
                    <button key={g.id} onClick={() => hd.askGeneric(g.id)} className="block w-full rounded-lg border border-dashed border-ink-700 px-2.5 py-1.5 text-left text-slate-400 hover:border-sky-400/60 hover:text-white">
                      {pl(lt(g.q))}
                    </button>
                  ))}
                </div>
              </details>
            )}
          </>
        )}
      </div>
    </section>
  );
}
