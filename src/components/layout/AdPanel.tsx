/**
 * Okno „Active Directory”: prostym językiem wyjaśnia, czym jest domena firma.local
 * i jak łączy się z siecią na mapie. Pokazuje działy (OU), ludzi, ich komputery,
 * grupy, udziały na FS01 i zasady GPO. Wszystko liczone z danych w src/data.
 */
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, type ReactNode } from 'react';
import { activeDirectory } from '../../data/activeDirectory';
import { topology } from '../../data/topology';
import { useT } from '../../i18n/useT';
import { useHelpdesk } from '../../state/helpdeskStore';
import { useScenario } from '../../state/scenarioStore';
import { useSim } from '../../state/simStore';
import { useUi } from '../../state/uiStore';
import type { Lang } from '../../types';

/** Który dział (OU) siedzi w którym VLAN-ie – żeby kolory zgadzały się z mapą. */
const OU_VLAN: Record<string, number> = { 'OU=Biuro': 20, 'OU=Ksiegowosc': 30, 'OU=IT': 50, 'OU=Sprzedaz': 60 };

const TEXT: Record<Lang, Record<string, string>> = {
  pl: {
    kicker: 'Domena firma.local',
    title: 'Active Directory – jak to działa w tej firmie',
    whatTitle: 'Co to jest?',
    what: 'Active Directory (AD) to centralna „książka” firmy. Jest w niej każdy pracownik (login i hasło), każdy komputer, grupy, do których należą, i zasady, które mają dostać. Mieszka na serwerze DC01. Dzięki temu pracownik loguje się tym samym kontem na każdym firmowym komputerze, a dział IT zarządza wszystkim z jednego miejsca.',
    mapTitle: 'Gdzie AD jest na mapie?',
    m1: 'DC01 to kontroler domeny, czyli serwer z AD. Daje też adresy IP (DHCP) i tłumaczy nazwy (DNS).',
    m2: 'Logowanie: komputer pyta DC01, czy login i hasło są dobre, i dostaje „bilet” Kerberos.',
    m3: 'Po zalogowaniu komputer pobiera z DC01 zasady GPO, np. tapetę, blokadę USB i dyski sieciowe.',
    m4: 'FS01 trzyma foldery działów. Wpuszcza tylko osoby z właściwej grupy w AD.',
    m5: 'Goście z Wi-Fi nie są w domenie i nie widzą żadnego z tych serwerów.',
    showLogon: 'Zobacz logowanie krok po kroku',
    peopleTitle: 'Działy i pracownicy',
    peopleHint: 'Kliknij osobę, żeby zobaczyć jej komputer na mapie.',
    computer: 'Komputer',
    accessTitle: 'Kto ma dostęp do jakich folderów',
    folder: 'Folder na FS01',
    group: 'Grupa w AD',
    drive: 'Dysk',
    gpoTitle: 'Zasady GPO (ustawienia wysyłane na komputery)',
    whole: 'cała domena',
    helpdeskTitle: 'Co z tego ma Help Desk?',
    helpdesk: 'Większość zgłoszeń to sprawy AD: zablokowane konto, brak dostępu do folderu (zła grupa), komputer, który nie widzi domeny (zły DNS). Spróbuj ich w trybie Help Desk.',
    openHelpdesk: 'Otwórz Help Desk',
  },
  en: {
    kicker: 'Domain firma.local',
    title: 'Active Directory – how it works in this company',
    whatTitle: 'What is it?',
    what: 'Active Directory (AD) is the company\'s central "phone book". It holds every employee (login and password), every computer, the groups they belong to and the rules they should get. It lives on the DC01 server. Thanks to it, employees log on with the same account on any company PC, and IT manages everything from one place.',
    mapTitle: 'Where is AD on the map?',
    m1: 'DC01 is the domain controller, the server running AD. It also hands out IP addresses (DHCP) and resolves names (DNS).',
    m2: 'Logon: the PC asks DC01 whether the login and password are correct and gets a Kerberos "ticket".',
    m3: 'After logon the PC downloads GPO rules from DC01, e.g. wallpaper, USB block and network drives.',
    m4: 'FS01 stores department folders. It only lets in people from the right AD group.',
    m5: 'Wi-Fi guests are not in the domain and cannot see any of these servers.',
    showLogon: 'Watch the logon step by step',
    peopleTitle: 'Departments and people',
    peopleHint: 'Click a person to see their computer on the map.',
    computer: 'Computer',
    accessTitle: 'Who can open which folders',
    folder: 'Folder on FS01',
    group: 'AD group',
    drive: 'Drive',
    gpoTitle: 'GPO rules (settings pushed to computers)',
    whole: 'whole domain',
    helpdeskTitle: 'Why does Help Desk care?',
    helpdesk: 'Most tickets are AD issues: a locked account, no access to a folder (wrong group), a PC that cannot find the domain (wrong DNS). Try them in Help Desk mode.',
    openHelpdesk: 'Open Help Desk',
  },
};

export function AdPanel() {
  const { t, lt, lang } = useT();
  const open = useUi((s) => s.adOpen);
  const setOpen = useUi((s) => s.setAdOpen);
  const x = TEXT[lang];
  const ad = activeDirectory;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  /** Zamyka okno i przygotowuje mapę pod nową akcję. */
  const leave = () => {
    setOpen(false);
    useSim.getState().setLoadPanelOpen(false);
    useHelpdesk.getState().exit();
  };
  const showComputer = (id: string) => {
    leave();
    useScenario.getState().close();
    useUi.getState().select({ type: 'device', id });
  };
  const playLogon = () => {
    leave();
    useUi.getState().select(null);
    useScenario.getState().open('domain-logon');
  };
  const openHelpdesk = () => {
    leave();
    useScenario.getState().close();
    useUi.getState().select(null);
    useHelpdesk.getState().enter();
  };

  const pcOf = (sam: string) => topology.devices.find((d) => d.loggedOnUser === sam);
  const deptOus = ad.ous.filter((o) => OU_VLAN[o]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-3 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)}>
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ad-title"
            initial={{ scale: 0.96, y: 10 }}
            animate={{ scale: 1, y: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="scrollbar-thin relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-ink-600 bg-ink-900 p-5 shadow-2xl md:p-7"
          >
            <button onClick={() => setOpen(false)} aria-label={t('close')} className="absolute right-3 top-3 rounded-lg p-1.5 text-slate-400 hover:bg-ink-800 hover:text-white">
              <svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 4l8 8M12 4l-8 8" /></svg>
            </button>
            <p className="text-xs uppercase tracking-wider text-indigo-300">{x.kicker}</p>
            <h2 id="ad-title" className="mt-1 pr-8 text-xl font-semibold text-white">{x.title}</h2>

            <Block title={x.whatTitle}>
              <p className="text-sm leading-relaxed text-slate-300">{x.what}</p>
            </Block>

            <Block title={x.mapTitle}>
              <ul className="space-y-1.5 text-sm text-slate-300">
                {[x.m1, x.m2, x.m3, x.m4, x.m5].map((m) => (
                  <li key={m} className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />{m}</li>
                ))}
              </ul>
              <button onClick={playLogon} className="mt-3 inline-flex items-center gap-2 rounded-lg bg-accent px-3 py-1.5 text-sm font-semibold text-ink-950">
                <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor"><path d="M4.5 2.5v11L13 8z" /></svg>
                {x.showLogon}
              </button>
            </Block>

            <Block title={x.peopleTitle}>
              <p className="mb-2 text-xs text-slate-500">{x.peopleHint}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                {deptOus.map((ou) => {
                  const vlan = topology.vlans.find((v) => v.id === OU_VLAN[ou]);
                  const users = ad.users.filter((u) => u.ou === ou);
                  return (
                    <div key={ou} className="rounded-xl border p-3" style={{ borderColor: `${vlan?.color}55`, background: `${vlan?.color}0d` }}>
                      <p className="text-sm font-semibold" style={{ color: vlan?.color }}>
                        {vlan ? lt(vlan.name) : ou} <span className="font-mono text-[11px] font-normal text-slate-500">{ou} · VLAN {vlan?.id}</span>
                      </p>
                      <ul className="mt-2 space-y-1">
                        {users.map((u) => {
                          const pc = pcOf(u.sam);
                          return (
                            <li key={u.sam}>
                              <button
                                onClick={() => pc && showComputer(pc.id)}
                                disabled={!pc}
                                className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-sm transition-colors hover:bg-white/5"
                              >
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-slate-200">{u.displayName}</span>
                                  <span className="block truncate font-mono text-[11px] text-slate-500">{u.sam} · {u.groups.filter((g) => g !== 'Domain Users').join(', ')}</span>
                                </span>
                                {pc && <span className="shrink-0 font-mono text-[11px] text-slate-400">{pc.hostname} →</span>}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </Block>

            <Block title={x.accessTitle}>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-[11px] uppercase tracking-wider text-slate-500">
                    <tr><th className="py-1 pr-3 font-medium">{x.folder}</th><th className="py-1 pr-3 font-medium">{x.drive}</th><th className="py-1 font-medium">{x.group}</th></tr>
                  </thead>
                  <tbody>
                    {ad.shares.map((s) => (
                      <tr key={s.unc} className="border-t border-ink-700">
                        <td className="py-1.5 pr-3 font-mono text-slate-200">{s.unc}</td>
                        <td className="py-1.5 pr-3 font-mono text-slate-400">{s.driveLetter ?? '—'}</td>
                        <td className="py-1.5 font-mono text-emerald-300">{s.ntfs.map((n) => n.principal).join(', ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Block>

            <Block title={x.gpoTitle}>
              <ul className="space-y-2 text-sm">
                {ad.gpos.map((g) => (
                  <li key={g.name}>
                    <span className="font-mono text-sky-300">{g.name}</span>
                    <span className="ml-2 rounded bg-ink-800 px-1.5 py-0.5 font-mono text-[11px] text-slate-400">
                      {g.linkedTo.map((l) => (l.startsWith('DC=') ? x.whole : l)).join(', ')}
                    </span>
                    <p className="text-slate-400">{g.settings.map(lt).join('; ')}</p>
                  </li>
                ))}
              </ul>
            </Block>

            <Block title={x.helpdeskTitle}>
              <p className="text-sm leading-relaxed text-slate-300">{x.helpdesk}</p>
              <button onClick={openHelpdesk} className="mt-3 rounded-lg border border-emerald-500/40 px-3 py-1.5 text-sm font-semibold text-emerald-300 hover:bg-emerald-500/10">
                {x.openHelpdesk}
              </button>
            </Block>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5">
      <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">{title}</h3>
      {children}
    </section>
  );
}
