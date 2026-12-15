/**
 * Baza wiedzy Help Desku (artykuły jak w firmowej wiki) i słowniczek pojęć.
 * Artykuły powiązane z otwartym zgłoszeniem są na górze listy.
 */
import { BookMarked, BookOpen, Search, Terminal as TerminalIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { GLOSSARY, KB, kbById } from '../../data/kb';
import { useT } from '../../i18n/useT';
import { getTicket, useHelpdesk } from '../../state/helpdeskStore';

const TXT = {
  pl: { articles: 'Artykuły', glossary: 'Słowniczek', search: 'Szukaj w bazie wiedzy…', related: 'Powiązane ze zgłoszeniem', all: 'Wszystkie artykuły', cmds: 'Przydatne polecenia', none: 'Nic nie znaleziono.' },
  en: { articles: 'Articles', glossary: 'Glossary', search: 'Search the knowledge base…', related: 'Related to the ticket', all: 'All articles', cmds: 'Useful commands', none: 'Nothing found.' },
};

export function KnowledgeBase() {
  const { lt, lang } = useT();
  const x = TXT[lang];
  const ticketId = useHelpdesk((s) => s.ticketId);
  const related = getTicket(ticketId)?.kb ?? [];
  const [view, setView] = useState<'kb' | 'glossary'>('kb');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string>(related[0] ?? KB[0].id);
  const needle = q.trim().toLowerCase();
  const list = useMemo(
    () => KB.filter((a) => !needle || [a.title, a.intro, ...a.steps].some((s) => lt(s).toLowerCase().includes(needle)) || a.cmds?.some(([c]) => c.toLowerCase().includes(needle))),
    [needle, lt],
  );
  const terms = GLOSSARY.filter(([k, v]) => !needle || k.toLowerCase().includes(needle) || lt(v).toLowerCase().includes(needle));
  const art = kbById(sel) ?? KB[0];
  const rel = list.filter((a) => related.includes(a.id));
  const rest = list.filter((a) => !related.includes(a.id));

  const item = (id: string, title: string, isRel: boolean) => (
    <button key={id} onClick={() => setSel(id)} className={`block w-full rounded-md px-2 py-1 text-left text-[11.5px] leading-snug ${sel === id ? 'bg-sky-400/15 text-white' : isRel ? 'text-sky-200 hover:bg-white/5' : 'text-slate-300 hover:bg-white/5'}`}>
      {title}
    </button>
  );

  return (
    <section className="flex h-full flex-col overflow-hidden rounded-xl border border-ink-600 bg-ink-900/95 shadow-2xl shadow-black/40" aria-label={x.articles}>
      <header className="flex flex-wrap items-center gap-2 border-b border-ink-700 bg-ink-850 px-3 py-2 text-xs">
        <div className="flex overflow-hidden rounded-md border border-ink-600">
          {(['kb', 'glossary'] as const).map((v) => (
            <button key={v} onClick={() => setView(v)} className={`flex items-center gap-1 px-2 py-1 ${view === v ? 'bg-ink-600 text-white' : 'text-slate-400 hover:text-white'}`}>
              {v === 'kb' ? <BookOpen size={12} /> : <BookMarked size={12} />} {v === 'kb' ? x.articles : x.glossary}
            </button>
          ))}
        </div>
        <label className="ml-auto flex items-center gap-1.5 rounded-md border border-ink-600 bg-ink-900 px-2 py-1 focus-within:border-accent">
          <Search size={12} className="text-slate-500" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={x.search} className="w-40 bg-transparent text-[11px] text-slate-200 outline-none" />
        </label>
      </header>
      {view === 'kb' ? (
        <div className="flex min-h-0 flex-1">
          <nav className="scrollbar-thin w-44 shrink-0 space-y-2 overflow-auto border-r border-ink-700 p-2 sm:w-56">
            {!!rel.length && (
              <div>
                <p className="px-2 pb-1 text-[10px] uppercase tracking-wider text-sky-400/80">{x.related}</p>
                {rel.map((a) => item(a.id, lt(a.title), true))}
              </div>
            )}
            <div>
              <p className="px-2 pb-1 text-[10px] uppercase tracking-wider text-slate-500">{x.all}</p>
              {rest.map((a) => item(a.id, lt(a.title), false))}
              {!list.length && <p className="px-2 text-[11px] text-slate-500">{x.none}</p>}
            </div>
          </nav>
          <article className="scrollbar-thin min-w-0 flex-1 overflow-auto p-3 text-[12.5px] leading-relaxed text-slate-300">
            <h3 className="text-sm font-semibold text-white">{lt(art.title)}</h3>
            <p className="mt-1 text-slate-400">{lt(art.intro)}</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5 marker:text-slate-500">
              {art.steps.map((s, i) => (
                <li key={i}>{lt(s)}</li>
              ))}
            </ol>
            {!!art.cmds?.length && (
              <>
                <p className="mt-3 flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-500">
                  <TerminalIcon size={11} /> {x.cmds}
                </p>
                <dl className="mt-1 space-y-1">
                  {art.cmds.map(([c, what]) => (
                    <div key={c} className="flex flex-wrap items-baseline gap-x-2">
                      <dt className="rounded bg-ink-800 px-1.5 py-px font-mono text-[11.5px] text-emerald-300">{c}</dt>
                      <dd className="text-[11.5px] text-slate-400">{lt(what)}</dd>
                    </div>
                  ))}
                </dl>
              </>
            )}
          </article>
        </div>
      ) : (
        <dl className="scrollbar-thin min-h-0 flex-1 space-y-1.5 overflow-auto p-3 text-[12px]">
          {terms.map(([k, v]) => (
            <div key={k} className="rounded-lg border border-ink-700 px-2.5 py-1.5">
              <dt className="font-semibold text-slate-100">{k}</dt>
              <dd className="text-slate-400">{lt(v)}</dd>
            </div>
          ))}
          {!terms.length && <p className="text-slate-500">{x.none}</p>}
        </dl>
      )}
    </section>
  );
}
