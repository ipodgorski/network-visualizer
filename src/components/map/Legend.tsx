import { AnimatePresence, motion } from 'framer-motion';
import { topology } from '../../data/topology';
import { useT } from '../../i18n/useT';
import { useUi } from '../../state/uiStore';
import { PROTOCOL_COLORS, PROTOCOL_LABELS } from '../../styles/theme';
import type { Protocol } from '../../types';

const SHOWN: Protocol[] = ['DHCP', 'DNS', 'KERBEROS', 'LDAP', 'SMB', 'HTTPS', 'ICMP', 'ARP', 'RADIUS', 'EAPOL', 'PRINT'];

/** Legenda: kolory protokołów, VLAN-ów i rodzaje łączy. */
export function Legend() {
  const { t, lt } = useT();
  const open = useUi((s) => s.legendOpen);
  const setOpen = useUi((s) => s.setLegendOpen);

  return (
    <div className="absolute left-3 top-3 z-10 max-w-[calc(100%-1.5rem)] rounded-xl border border-ink-600 bg-ink-900/85 text-xs backdrop-blur">
      <button className="flex w-full items-center justify-between gap-6 px-3 py-2 font-semibold text-slate-300" onClick={() => setOpen(!open)} aria-expanded={open}>
        {t('legend')}
        <svg width="12" height="12" viewBox="0 0 12 12" className={`transition-transform ${open ? '' : 'rotate-180'}`} fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M3 4.5 6 7.5 9 4.5" /></svg>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="grid grid-cols-2 gap-x-6 gap-y-3 px-3 pb-3 sm:grid-cols-[auto_auto_auto]">
              <div>
                <div className="mb-1.5 text-[10px] uppercase tracking-wider text-slate-500">{t('protocols')}</div>
                <ul className="grid grid-cols-2 gap-x-3 gap-y-1">
                  {SHOWN.map((p) => (
                    <li key={p} className="flex items-center gap-1.5 text-slate-300">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ background: PROTOCOL_COLORS[p], boxShadow: `0 0 8px ${PROTOCOL_COLORS[p]}` }} />
                      {PROTOCOL_LABELS[p]}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="mb-1.5 text-[10px] uppercase tracking-wider text-slate-500">{t('vlans')}</div>
                <ul className="space-y-1">
                  {topology.vlans.map((v) => (
                    <li key={v.id} className="flex items-center gap-1.5 text-slate-300">
                      <span className="h-2.5 w-2.5 rounded-sm" style={{ background: v.color }} />
                      {v.id} · {lt(v.name)}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <div className="mb-1.5 text-[10px] uppercase tracking-wider text-slate-500">{t('link')}</div>
                <ul className="space-y-1.5 text-slate-300">
                  <li className="flex items-center gap-2"><span className="h-[4px] w-6 rounded bg-[#8b9cf7]" />10 Gb/s</li>
                  <li className="flex items-center gap-2"><span className="h-[3px] w-6 rounded bg-slate-500" />1 Gb/s</li>
                  <li className="flex items-center gap-2"><span className="h-[7px] w-6 rounded bg-slate-500/30 ring-1 ring-slate-500/60" />trunk 802.1Q</li>
                  <li className="flex items-center gap-2"><span className="w-6 border-t-2 border-dashed border-slate-500" />Wi-Fi</li>
                  <li className="flex items-center gap-2"><span className="w-6 border-t-2 border-dashed border-green-400" />{t('legendVpn')}</li>
                </ul>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
