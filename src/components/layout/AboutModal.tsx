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
      'Projekt portfolio na stanowisko Help Desk / IT Support. Pokazuje, jak w małej firmie płyną pakiety: od DHCP i logowania do domeny, przez udziały SMB, po NAT i ACL dla gości – oraz jak diagnozować typowe zgłoszenia użytkowników.',
    builtTitle: 'Co zbudowałem',
    built: [
      'Warstwowa mapa sieci (VLAN-y, trunki 802.1Q, routing między VLAN-ami na switchu L3) z animacją pakietów.',
      'Scenariusze krok po kroku: DHCP DORA, logowanie Kerberos, \\\\FS01\\Ksiegowosc, Internet przez NAT/PAT, blokada ACL.',
      'Inspektor pakietów („mini Wireshark”) z MAC/IP/portami zmieniającymi się na każdym skoku.',
      'Symulacja obciążenia łączy, wykrywanie wąskich gardeł i tryb awarii.',
      'Tryb Help Desk: 5 zgłoszeń, symulowany terminal (ipconfig, nslookup, Get-ADUser, show interfaces…), wybór naprawy i ocena.',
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
      'A portfolio project for a Help Desk / IT Support role. It shows how packets flow in a small company network, from DHCP and domain logon through SMB shares to NAT and guest ACLs, and how to troubleshoot typical user tickets.',
    builtTitle: 'What I built',
    built: [
      'Layered network map (VLANs, 802.1Q trunks, inter-VLAN routing on an L3 switch) with animated packets.',
      'Step-by-step scenarios: DHCP DORA, Kerberos logon, \\\\FS01\\Ksiegowosc, Internet via NAT/PAT, ACL block.',
      'Packet inspector ("mini Wireshark") with MAC/IP/ports changing on every hop.',
      'Link load simulation, bottleneck detection and failure mode.',
      'Help Desk mode: 5 tickets, simulated terminal (ipconfig, nslookup, Get-ADUser, show interfaces…), fix selection and scoring.',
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

const STACK = ['React 18', 'TypeScript', 'Vite', 'Tailwind CSS', 'Framer Motion', 'SVG + requestAnimationFrame', 'Zustand', 'Vitest'];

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
