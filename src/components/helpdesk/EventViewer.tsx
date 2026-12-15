/**
 * Podgląd zdarzeń (Event Viewer) na pulpicie użytkownika: dzienniki System / Aplikacja,
 * a po „połączeniu z innym komputerem” także DC01 i FS01 (z dziennikiem zabezpieczeń).
 * Wpisy liczone z bieżących awarii (engine/events.ts) – te same, które pokazuje Get-EventLog.
 */
import { CircleX, Info, KeyRound, Lock, TriangleAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { activeDirectory } from '../../data/activeDirectory';
import { topology } from '../../data/topology';
import { deriveAd } from '../../engine/ad';
import { EVENT_DAY, eventLogReachable, eventsFor, isProblem, type EventLevel, type EventLogName, type WinEvent } from '../../engine/events';
import { deriveTopology, getDevice } from '../../engine/network';
import type { DeviceId, Fault, Lang } from '../../types';

const TXT = {
  pl: {
    logs: 'Dzienniki systemu Windows',
    names: { System: 'System', Application: 'Aplikacja', Security: 'Zabezpieczenia' } as Record<EventLogName, string>,
    computer: 'Komputer',
    local: 'lokalny',
    onlyProblems: 'Tylko błędy i ostrzeżenia',
    level: 'Poziom',
    date: 'Data i godzina',
    source: 'Źródło',
    id: 'Identyfikator zdarzenia',
    levels: { Error: 'Błąd', Warning: 'Ostrzeżenie', Information: 'Informacje', 'Audit Success': 'Inspekcja sukcesów', 'Audit Failure': 'Inspekcja niepowodzeń' } as Record<EventLevel, string>,
    none: 'Brak zdarzeń do wyświetlenia.',
    pick: 'Kliknij zdarzenie, żeby zobaczyć jego treść.',
    unreachable: 'Nie można połączyć się z komputerem: serwer RPC jest niedostępny.',
    tip: 'Wskazówka: szukaj czerwonych i żółtych wpisów z godziny, o której zaczął się problem.',
  },
  en: {
    logs: 'Windows Logs',
    names: { System: 'System', Application: 'Application', Security: 'Security' } as Record<EventLogName, string>,
    computer: 'Computer',
    local: 'local',
    onlyProblems: 'Errors and warnings only',
    level: 'Level',
    date: 'Date and Time',
    source: 'Source',
    id: 'Event ID',
    levels: { Error: 'Error', Warning: 'Warning', Information: 'Information', 'Audit Success': 'Audit Success', 'Audit Failure': 'Audit Failure' } as Record<EventLevel, string>,
    none: 'No events to display.',
    pick: 'Click an event to see its details.',
    unreachable: 'Cannot connect to the computer: the RPC server is unavailable.',
    tip: 'Tip: look for red and yellow entries from the time the problem started.',
  },
};

const LevelIcon = ({ level }: { level: EventLevel }) => {
  if (level === 'Error') return <CircleX size={13} className="text-red-600" />;
  if (level === 'Warning') return <TriangleAlert size={13} className="text-amber-500" />;
  if (level === 'Audit Success') return <KeyRound size={13} className="text-amber-600" />;
  if (level === 'Audit Failure') return <Lock size={13} className="text-slate-600" />;
  return <Info size={13} className="text-sky-600" />;
};

export function EventViewer({ host, faults, lang }: { host: DeviceId; faults: Fault[]; lang: Lang }) {
  const x = TXT[lang];
  const [computer, setComputer] = useState<DeviceId>(host);
  const [log, setLog] = useState<EventLogName>('System');
  const [onlyProblems, setOnlyProblems] = useState(false);
  const [sel, setSel] = useState<number | null>(null);
  const env = useMemo(() => ({ topo: deriveTopology(topology, faults), ad: deriveAd(activeDirectory, faults), faults }), [faults]);
  const isServer = computer === 'DC01' || computer === 'FS01';
  const logs: EventLogName[] = isServer ? ['System', 'Application', 'Security'] : ['System', 'Application'];
  const reachable = eventLogReachable(env.topo, computer);
  const all: WinEvent[] = reachable ? eventsFor(env, computer, log) : [];
  const events = onlyProblems ? all.filter(isProblem) : all;
  const cur = sel !== null ? events[sel] : undefined;
  const choose = (patch: () => void) => {
    patch();
    setSel(null);
  };

  return (
    <div className="flex min-h-[300px] bg-white text-[11.5px]">
      <aside className="w-36 shrink-0 space-y-2 border-r border-slate-200 bg-slate-50 p-2">
        <label className="block text-[10.5px] text-slate-500">
          {x.computer}
          <select value={computer} onChange={(e) =>
              choose(() => {
                setComputer(e.target.value);
                setLog('System');
              })
            } className="mt-0.5 w-full rounded border border-slate-300 bg-white px-1 py-0.5 text-[11px] text-slate-800">
            <option value={host}>
              {getDevice(topology, host).hostname} ({x.local})
            </option>
            <option value="DC01">DC01</option>
            <option value="FS01">FS01</option>
          </select>
        </label>
        <div>
          <div className="font-semibold text-slate-600">{x.logs}</div>
          <ul className="mt-0.5">
            {logs.map((l) => (
              <li key={l}>
                <button onClick={() => choose(() => setLog(l))} className={`w-full rounded px-1.5 py-0.5 text-left ${log === l ? 'bg-sky-100 text-sky-900' : 'hover:bg-slate-200'}`}>
                  {x.names[l]}
                </button>
              </li>
            ))}
          </ul>
        </div>
        <label className="flex items-start gap-1 text-[10.5px] text-slate-600">
          <input type="checkbox" checked={onlyProblems} onChange={(e) => choose(() => setOnlyProblems(e.target.checked))} className="mt-0.5" />
          {x.onlyProblems}
        </label>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="border-b border-slate-200 px-2 py-1 font-semibold text-slate-700">
          {x.names[log]} · {getDevice(topology, computer).hostname} <span className="font-normal text-slate-400">({events.length})</span>
        </div>
        {!reachable ? (
          <p className="p-3 text-red-700">{x.unreachable}</p>
        ) : (
          <div className="scrollbar-thin max-h-44 overflow-auto">
            <table className="w-full border-collapse">
              <thead className="sticky top-0 bg-slate-100 text-left text-[10.5px] text-slate-500">
                <tr>
                  <th className="px-2 py-0.5 font-normal">{x.level}</th>
                  <th className="px-2 py-0.5 font-normal">{x.date}</th>
                  <th className="px-2 py-0.5 font-normal">{x.source}</th>
                  <th className="px-2 py-0.5 text-right font-normal">ID</th>
                </tr>
              </thead>
              <tbody>
                {events.map((e, i) => (
                  <tr key={`${e.time}-${e.id}-${i}`} onClick={() => setSel(i)} className={`cursor-default border-b border-slate-100 ${sel === i ? 'bg-sky-100' : 'hover:bg-slate-50'}`}>
                    <td className="whitespace-nowrap px-2 py-0.5">
                      <span className="inline-flex items-center gap-1">
                        <LevelIcon level={e.level} /> {x.levels[e.level]}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-2 py-0.5 font-mono text-[10.5px]">
                      {EVENT_DAY} {e.time}
                    </td>
                    <td className="max-w-[9rem] truncate px-2 py-0.5">{e.source.replace('Microsoft-Windows-', '')}</td>
                    <td className="px-2 py-0.5 text-right font-mono">{e.id}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!events.length && <p className="p-3 text-slate-500">{x.none}</p>}
          </div>
        )}
        <div className="min-h-[5.5rem] border-t border-slate-200 bg-slate-50 p-2">
          {cur ? (
            <>
              <div className="mb-1 flex flex-wrap gap-x-3 text-[10.5px] text-slate-500">
                <span>
                  {x.source}: <b className="text-slate-700">{cur.source}</b>
                </span>
                <span>
                  {x.id}: <b className="text-slate-700">{cur.id}</b>
                </span>
                <span>
                  {x.level}: <b className="text-slate-700">{x.levels[cur.level]}</b>
                </span>
              </div>
              <p className="select-text leading-snug text-slate-800">{cur.message}</p>
            </>
          ) : (
            <p className="text-slate-500">
              {x.pick} {x.tip}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
