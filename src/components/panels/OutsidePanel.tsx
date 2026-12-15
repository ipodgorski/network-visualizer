/** Panel elementu „poza firmą”: chmura Microsoft 365 albo laptop w domu z VPN. Prosty język, bez tabel interfejsów. */
import { Cloud, Headset, House, Laptop } from 'lucide-react';
import { getOutside, type OutsideId } from '../../data/outside';
import { getTicket, useHelpdesk } from '../../state/helpdeskStore';
import { isUnlocked, useLevels } from '../../state/levels';
import { useUi } from '../../state/uiStore';
import { useT } from '../../i18n/useT';
import { outsideTxt } from '../../i18n/ui/outside';
import { Badge, Section } from './ui';

/** Zgłoszenie do przećwiczenia dla danego elementu. */
const PRACTICE: Record<OutsideId, string> = { M365: 'mfa-new-phone', REMOTE: 'vpn-home' };

export function OutsidePanel({ id }: { id: OutsideId }) {
  const { lt, lang } = useT();
  const x = outsideTxt[lang];
  const n = getOutside(id);
  const cloud = n.kind === 'cloud';
  const accent = cloud ? '#60a5fa' : '#fdba74';
  const Icon = cloud ? Cloud : Laptop;

  const practice = () => {
    const hd = useHelpdesk.getState();
    const ticket = getTicket(PRACTICE[id]);
    useUi.getState().select(null);
    useUi.getState().setLegendOpen(false);
    hd.enter();
    if (ticket && isUnlocked(ticket, hd.solved, useLevels.getState().unlockAll)) hd.openTicket(ticket.id);
  };

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-start gap-3 border-b border-ink-700 p-4 pr-12">
        <div className="relative grid h-12 w-12 shrink-0 place-items-center rounded-xl border bg-ink-800" style={{ borderColor: `${accent}88`, color: accent }}>
          <Icon size={26} strokeWidth={1.7} />
          {!cloud && <House size={14} strokeWidth={2.2} className="absolute -right-1.5 -top-1.5 rounded-full bg-ink-900 p-0.5" />}
        </div>
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold text-white">{lt(n.info.title)}</h2>
          <p className="text-sm text-slate-400">{n.hostname} · {lt(n.sub)}</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <Badge color={n.zone.color}>{cloud ? x.badgeCloud : x.badgeRemote}</Badge>
          </div>
        </div>
      </header>

      <div className="scrollbar-thin flex-1 space-y-6 overflow-y-auto p-4">
        <p className="text-sm leading-relaxed text-slate-300">{lt(n.info.lead)}</p>

        <Section title={lt(n.info.itemsTitle)}>
          <ul className="space-y-2">
            {n.info.items.map((it) => (
              <li key={it.name} className="flex gap-3 rounded-lg border border-ink-700 bg-ink-850 p-2.5 text-sm">
                <span className={`shrink-0 font-semibold ${cloud ? 'w-36 text-sky-300' : 'grid h-5 w-5 place-items-center rounded-full bg-orange-400/15 text-xs text-orange-300'}`}>{it.name}</span>
                <span className="text-slate-300">{lt(it.text)}</span>
              </li>
            ))}
          </ul>
        </Section>

        <Section title={x.helpdesk}>
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-300 marker:text-slate-600">
            {n.info.helpdesk.map((h) => (
              <li key={h.pl}>{lt(h)}</li>
            ))}
          </ul>
          <button onClick={practice} className="mt-2 inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 px-3 py-1.5 text-sm font-semibold text-emerald-300 transition-colors hover:bg-emerald-500/10">
            <Headset size={15} />
            {x.tryTicket}
          </button>
        </Section>

        <Section title={x.check}>
          <ul className="space-y-2">
            {n.info.check.map((c) => (
              <li key={c.cmd} className="rounded-lg border border-ink-700 bg-ink-850 p-2.5">
                <code className="block break-words font-mono text-[12.5px] text-emerald-300">{c.cmd}</code>
                <span className="text-xs text-slate-400">{lt(c.text)}</span>
              </li>
            ))}
          </ul>
        </Section>

        <p className="text-xs text-slate-500">{x.note}</p>
      </div>
    </div>
  );
}
