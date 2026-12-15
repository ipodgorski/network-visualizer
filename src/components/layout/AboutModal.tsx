/**
 * Sekcja „O projekcie”: co to jest, na czym się opiera i jak się skontaktować.
 * Linki do CV i kontaktu to placeholdery – podmień je w stałej LINKS.
 */
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, type ReactNode } from 'react';
import { useT } from '../../i18n/useT';
import { useUi } from '../../state/uiStore';

/** Podmień na własne adresy przed publikacją. */
const LINKS = {
  repo: 'https://github.com/ipodgorski/network-visualizer',
  cv: '#', // TODO: link do CV (PDF)
  linkedin: '#', // TODO: profil LinkedIn
  email: '', // TODO: adres e-mail
};

const CONTENT = {
  pl: {
    kicker: 'O projekcie',
    title: 'Interaktywna mapa sieci firmowej z Active Directory',
    intro:
      'Projekt portfolio na stanowisko Help Desk / IT Support. To mapa sieci małej firmy z czterema działami, serwerem Active Directory, Wi-Fi, chmurą Microsoft 365 i pracą zdalną przez VPN. Na animacjach widać, co dzieje się w sieci, gdy pracownik włącza komputer, loguje się, otwiera folder działu albo wchodzi na stronę. Można też samemu rozwiązywać typowe zgłoszenia.',
    builtTitle: 'Co zbudowałem',
    built: [
      'Mapę sieci: każdy dział w osobnym VLAN-ie, serwery DC01 i FS01, router z firewallem i VPN, Wi-Fi dla pracowników i gości, chmurę Microsoft 365 i laptop w domu.',
      'Okno Active Directory: działy, pracownicy, ich komputery, grupy, foldery i zasady GPO.',
      'Animacje krok po kroku: przydział adresu (DHCP), logowanie do domeny, otwarcie folderu działu, internet przez NAT, blokada gościa, wydruk, blokada konta, logowanie do Wi-Fi (802.1X) i ARP.',
      'Podgląd pakietu („mini Wireshark”) dla ciekawych szczegółów technicznych.',
      'Symulację obciążenia i awarii: co się stanie, gdy padnie kabel albo serwer.',
      'Symulator Help Desku: 53 zgłoszenia (AD, sieć, sprzęt, drukarki, bezpieczeństwo, Microsoft 365, VPN, BitLocker), rozmowa z użytkownikiem, diagnoza i naprawa w terminalu, na pulpicie Windows, w konsoli AD i w portalu Microsoft 365.',
      'Pracę jak na prawdziwym stanowisku: weryfikacja tożsamości, eskalacja, notatka w zgłoszeniu, baza wiedzy, dzień pracy z terminami SLA.',
      'Naukę: samouczek, poziomy trudności i objaśnienia poleceń po polsku.',
    ],
    basisTitle: 'Na czym się opiera',
    basis:
      'Topologia i konfiguracje odwzorowują moje laboratorium: sieć zbudowaną w Cisco Packet Tracer oraz Windows Server 2022 z AD DS, DNS, DHCP, GPO i udziałami plików.',
    stackTitle: 'Technologie',
    linksTitle: 'Linki',
    repo: 'Kod źródłowy (GitHub)',
    cv: 'CV (PDF)',
    contact: 'Kontakt',
    note: 'Uproszczenia są oznaczone w kodzie komentarzem // UPROSZCZENIE.',
  },
  en: {
    kicker: 'About',
    title: 'Interactive corporate network map with Active Directory',
    intro:
      'A portfolio project for a Help Desk / IT Support role. It is a map of a small company network with four departments, an Active Directory server, Wi-Fi, the Microsoft 365 cloud and remote work over VPN. Animations show what happens on the network when an employee starts a PC, logs on, opens a department folder or visits a website. You can also solve typical tickets yourself.',
    builtTitle: 'What I built',
    built: [
      'A network map: each department in its own VLAN, DC01 and FS01 servers, a router with a firewall and VPN, staff and guest Wi-Fi, the Microsoft 365 cloud and a laptop at home.',
      'An Active Directory window: departments, people, their PCs, groups, folders and GPO rules.',
      'Step-by-step animations: getting an address (DHCP), domain logon, opening a department folder, internet via NAT, blocking a guest, printing, account lockout, 802.1X Wi-Fi sign-in and ARP.',
      'A packet viewer ("mini Wireshark") for the technical details.',
      'Load and failure simulation: what happens when a cable or a server goes down.',
      'A Help Desk simulator: 53 tickets (AD, network, hardware, printers, security, Microsoft 365, VPN, BitLocker), a phone call with the user, diagnosis and fixes in a terminal, a Windows desktop, an AD console and a Microsoft 365 portal.',
      'A real first-line workflow: identity checks, escalation, ticket notes, a knowledge base, a work day with SLA deadlines.',
      'Learning aids: a tutorial, difficulty levels and plain-language explanations of commands.',
    ],
    basisTitle: 'Based on',
    basis:
      'The topology and configs mirror my lab: a network built in Cisco Packet Tracer and Windows Server 2022 with AD DS, DNS, DHCP, GPO and file shares.',
    stackTitle: 'Tech stack',
    linksTitle: 'Links',
    repo: 'Source code (GitHub)',
    cv: 'CV (PDF)',
    contact: 'Contact',
    note: 'Simplifications are marked in the code with // UPROSZCZENIE (Polish for "simplification").',
  },
};

const STACK = ['React 18', 'TypeScript', 'Vite', 'Tailwind CSS', 'Framer Motion', 'SVG + requestAnimationFrame', 'Zustand', 'Vitest', 'Testing Library', 'oxlint'];

export function AboutModal() {
  const { t, lang } = useT();
  const open = useUi((s) => s.aboutOpen);
  const setOpen = useUi((s) => s.setAboutOpen);
  const c = CONTENT[lang];

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  const links: [string, string][] = [
    [c.repo, LINKS.repo],
    [c.cv, LINKS.cv],
    ['LinkedIn', LINKS.linkedin],
    [c.contact, LINKS.email ? `mailto:${LINKS.email}` : '#'],
  ];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-3 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setOpen(false)}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="about-title"
            initial={{ scale: 0.96, y: 10 }}
            animate={{ scale: 1, y: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="scrollbar-thin relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-ink-600 bg-ink-900 p-5 shadow-2xl md:p-7"
          >
            <button onClick={() => setOpen(false)} aria-label={t('close')} className="absolute right-3 top-3 rounded-lg p-1.5 text-slate-400 hover:bg-ink-800 hover:text-white">
              <svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 4l8 8M12 4l-8 8" /></svg>
            </button>
            <p className="text-xs uppercase tracking-wider text-sky-400">{c.kicker}</p>
            <h2 id="about-title" className="mt-1 pr-8 text-xl font-semibold text-white">{c.title}</h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">{c.intro}</p>

            <Section title={c.builtTitle}>
              <ul className="space-y-1.5 text-sm text-slate-300">
                {c.built.map((b) => (
                  <li key={b} className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-400" />{b}</li>
                ))}
              </ul>
            </Section>

            <Section title={c.basisTitle}>
              <p className="text-sm leading-relaxed text-slate-300">{c.basis}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {['Cisco Packet Tracer', 'Windows Server 2022', 'Active Directory', 'DNS', 'DHCP', 'GPO', 'SMB'].map((s) => (
                  <span key={s} className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-xs text-emerald-200">{s}</span>
                ))}
              </div>
            </Section>

            <Section title={c.stackTitle}>
              <div className="flex flex-wrap gap-1.5">
                {STACK.map((s) => (
                  <span key={s} className="rounded-md border border-ink-600 bg-ink-850 px-2 py-0.5 text-xs text-slate-300">{s}</span>
                ))}
              </div>
            </Section>

            <Section title={c.linksTitle}>
              <div className="grid gap-2 sm:grid-cols-2">
                {links.map(([label, href]) => (
                  <a
                    key={label}
                    href={href}
                    target={href.startsWith('http') ? '_blank' : undefined}
                    rel="noreferrer"
                    className="rounded-lg border border-ink-600 px-3 py-2 text-sm text-sky-300 transition-colors hover:border-sky-400/50 hover:bg-sky-400/5"
                  >
                    {label} ↗
                  </a>
                ))}
              </div>
            </Section>
            <p className="mt-5 text-xs text-slate-500">{c.note}</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5">
      <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">{title}</h3>
      {children}
    </section>
  );
}
