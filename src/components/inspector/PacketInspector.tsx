/**
 * Inspektor pakietu („mini Wireshark”): warstwy L2–L7 na wybranym skoku.
 * Pola, które zmieniły się względem poprzedniego skoku, są podświetlone –
 * dzięki temu widać, że MAC zmienia się na każdym routerze, a IP zostaje (poza NAT).
 */
import { useT } from '../../i18n/useT';
import { useSimTopology } from '../../state/useSimTopology';
import { useUi } from '../../state/uiStore';
import { PROTOCOL_COLORS, PROTOCOL_LABELS } from '../../styles/theme';
import { getDevice } from '../../engine/network';
import type { Packet, PacketLayers } from '../../types';

const ETHERTYPE = { IPv4: '0x0800 (IPv4)', ARP: '0x0806 (ARP)', EAPOL: '0x888E (EAPOL, 802.1X)' } as const;
const IP_PROTO = { TCP: '6 (TCP)', UDP: '17 (UDP)', ICMP: '1 (ICMP)' } as const;

type Row = { label: string; value: string; changed?: boolean };

function Layer({ title, color, rows, note }: { title: string; color: string; rows: Row[]; note?: string }) {
  const { t } = useT();
  return (
    <section className="overflow-hidden rounded-lg border border-ink-700 bg-ink-850">
      <h4 className="flex items-center gap-2 border-b border-ink-700 px-3 py-1.5 text-xs font-semibold text-slate-200">
        <span className="h-2 w-2 rounded-sm" style={{ background: color }} />
        {title}
      </h4>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 px-3 py-2 text-[12px]">
        {rows.map((r) => (
          <div key={r.label} className="contents">
            <dt className="text-slate-500">{r.label}</dt>
            <dd className={`min-w-0 break-all font-mono ${r.changed ? 'text-amber-300' : 'text-slate-200'}`}>
              {r.value}
              {r.changed && <span className="ml-2 rounded bg-amber-400/15 px-1 py-px font-sans text-[10px] text-amber-300">{t('changed')}</span>}
            </dd>
          </div>
        ))}
      </dl>
      {note && <p className="border-t border-ink-700 px-3 py-1.5 text-[11px] text-slate-500">{note}</p>}
    </section>
  );
}

/** `inspected` przychodzi z propsów (nie ze store), bo panel podczas animacji zamykania renderuje się jeszcze po wyczyszczeniu store. */
export function PacketInspector({ inspected }: { inspected: { packet: Packet; hop: number } }) {
  const { t, lt } = useT();
  const topo = useSimTopology();
  const setHop = useUi((s) => s.setInspectedHop);
  const { packet, hop } = inspected;
  const cur = packet.hops[hop];
  const prev = hop > 0 ? packet.hops[hop - 1].layers : undefined;
  const L: PacketLayers = cur.layers;
  const ch = (a: unknown, b: unknown) => prev !== undefined && a !== b;
  const name = (id: string) => getDevice(topo, id).hostname;
  const color = PROTOCOL_COLORS[packet.protocol];

  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-ink-700 p-4 pr-12">
        <p className="text-xs uppercase tracking-wider text-slate-500">{t('inspector')}</p>
        <h2 className="mt-0.5 flex items-center gap-2 text-lg font-semibold text-white">
          <span className="rounded-md px-1.5 py-0.5 font-mono text-xs" style={{ color, background: `${color}1f`, border: `1px solid ${color}55` }}>
            {PROTOCOL_LABELS[packet.protocol]}
          </span>
          <span className="truncate text-base">{L.app ? lt(L.app.summary) : packet.protocol}</span>
        </h2>
        <p className="mt-1 text-xs text-slate-400">{t('inspectorHint')}</p>
      </header>

      {/* Lista skoków */}
      <div className="scrollbar-thin flex gap-1.5 overflow-x-auto border-b border-ink-700 px-3 py-2.5">
        {packet.hops.map((h, i) => (
          <button
            key={i}
            onClick={() => setHop(i)}
            className={`shrink-0 rounded-lg border px-2 py-1 text-left text-[11px] transition-colors ${i === hop ? 'border-accent bg-sky-400/10 text-white' : 'border-ink-600 text-slate-400 hover:text-white'}`}
          >
            <span className="font-mono text-slate-500">{i + 1}.</span> {name(h.from)} → {name(h.to)}
          </button>
        ))}
        {packet.blockedAt && (
          <span className="shrink-0 rounded-lg border border-red-500/50 bg-red-500/10 px-2 py-1 text-[11px] text-red-300">✕ {name(packet.blockedAt.device)}</span>
        )}
      </div>

      <div className="scrollbar-thin flex-1 space-y-3 overflow-y-auto p-4">
        <p className="text-xs text-slate-400">
          {t('hop')} {hop + 1}/{packet.hops.length}: <span className="font-mono text-slate-200">{cur.link}</span>
          {L.dot1q ? ` · trunk 802.1Q` : ''}
        </p>

        {packet.blockedAt && hop === packet.hops.length - 1 && (
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
            <div className="font-semibold">{t('blockedBy')} {packet.blockedAt.acl} ({name(packet.blockedAt.device)})</div>
            <div className="mt-1 font-mono text-red-300">{packet.blockedAt.rule}</div>
          </div>
        )}

        {L.natNote && <div className="rounded-lg border border-pink-500/40 bg-pink-500/10 p-3 font-mono text-xs text-pink-200">{lt(L.natNote)}</div>}

        <Layer
          title="Ethernet II"
          color="#94a3b8"
          rows={[
            { label: 'Src MAC', value: L.ethernet.srcMac, changed: ch(L.ethernet.srcMac, prev?.ethernet.srcMac) },
            { label: 'Dst MAC', value: L.ethernet.dstMac, changed: ch(L.ethernet.dstMac, prev?.ethernet.dstMac) },
            { label: 'Type', value: L.dot1q ? '0x8100 (802.1Q)' : ETHERTYPE[L.ethernet.etherType] },
          ]}
        />
        {L.dot1q ? (
          <Layer
            title="802.1Q VLAN tag"
            color="#38bdf8"
            rows={[
              { label: 'VLAN ID', value: String(L.dot1q.vlan), changed: prev !== undefined && !prev.dot1q },
              { label: 'PCP / DEI', value: '0 / 0' },
              { label: 'Type', value: ETHERTYPE[L.ethernet.etherType] },
            ]}
            note={t('dot1qNote')}
          />
        ) : (
          prev?.dot1q && <p className="rounded-lg border border-dashed border-ink-600 px-3 py-2 text-xs text-amber-300">{t('dot1qRemoved')}</p>
        )}
        {L.ip && (
          <Layer
            title="IPv4"
            color="#fbbf24"
            rows={[
              { label: 'Src', value: L.ip.src, changed: ch(L.ip.src, prev?.ip?.src) },
              { label: 'Dst', value: L.ip.dst, changed: ch(L.ip.dst, prev?.ip?.dst) },
              { label: 'TTL', value: String(L.ip.ttl), changed: ch(L.ip.ttl, prev?.ip?.ttl) },
              { label: 'Protocol', value: IP_PROTO[L.ip.protocol] },
            ]}
          />
        )}
        {L.transport && (
          <Layer
            title={L.transport.kind}
            color="#34d399"
            rows={[
              { label: 'Src port', value: String(L.transport.srcPort) },
              { label: 'Dst port', value: String(L.transport.dstPort) },
              ...(L.transport.flags ? [{ label: 'Flags', value: L.transport.flags }] : []),
            ]}
          />
        )}
        {L.app && (
          <Layer
            title={L.app.protocol === 'ARP' ? 'ARP' : L.app.protocol === 'EAPOL' ? 'EAPOL / EAP (802.1X)' : `${PROTOCOL_LABELS[L.app.protocol]} (L7)`}
            color={color}
            rows={[{ label: 'Info', value: lt(L.app.summary) }, ...Object.entries(L.app.fields ?? {}).map(([k, v]) => ({ label: k, value: v }))]}
          />
        )}
      </div>
    </div>
  );
}
