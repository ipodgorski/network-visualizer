/** Stan interfejsu: język, zaznaczony element mapy, widoczność paneli. */
import { create } from 'zustand';
import type { DeviceId, Lang, LinkId, Packet } from '../types';
import type { OutsideId } from '../data/outside';

export type Selection = { type: 'device'; id: DeviceId } | { type: 'link'; id: LinkId } | { type: 'outside'; id: OutsideId } | null;

interface UiState {
  lang: Lang;
  selection: Selection;
  idleTraffic: boolean;
  legendOpen: boolean;
  aboutOpen: boolean;
  /** Czy pokazywać szczegóły techniczne kroków scenariusza (zapamiętane). */
  techDetails: boolean;
  toggleTechDetails: () => void;
  adOpen: boolean;
  setAdOpen: (open: boolean) => void;
  setAboutOpen: (open: boolean) => void;
  /** Pakiet otwarty w inspektorze („mini Wireshark”) i wybrany skok. */
  inspected: { packet: Packet; hop: number } | null;
  inspect: (packet: Packet, hop: number) => void;
  setInspectedHop: (hop: number) => void;
  closeInspector: () => void;
  setLang: (l: Lang) => void;
  select: (s: Selection) => void;
  toggleIdle: () => void;
  setLegendOpen: (open: boolean) => void;
  /** Help Desk na dużym ekranie: narzędzia na całą wysokość (mapa schowana). */
  toolsMax: boolean;
  setToolsMax: (v: boolean) => void;
  /** Help Desk na telefonie: co widać – zgłoszenie, narzędzia czy mapa. */
  mobilePane: MobilePane;
  setMobilePane: (p: MobilePane) => void;
  /** Ekran powitalny: pokazywany przy pierwszej wizycie, potem z logo w górnym pasku. */
  welcomeOpen: boolean;
  setWelcomeOpen: (open: boolean) => void;
}

export type MobilePane = 'ticket' | 'tools' | 'map';

const savedLang = (typeof localStorage !== 'undefined' && localStorage.getItem('lang')) as Lang | null;
const WELCOME_KEY = 'welcome-seen';
const welcomeSeen = typeof localStorage !== 'undefined' && localStorage.getItem(WELCOME_KEY) === '1';

export const useUi = create<UiState>((set) => ({
  lang: savedLang === 'en' ? 'en' : 'pl',
  selection: null,
  toolsMax: false,
  setToolsMax: (toolsMax) => set({ toolsMax }),
  mobilePane: 'ticket',
  setMobilePane: (mobilePane) => set({ mobilePane }),
  idleTraffic: true,
  legendOpen: typeof window !== 'undefined' ? window.innerWidth >= 1700 : true,
  setLang: (lang) => {
    localStorage.setItem('lang', lang);
    document.documentElement.lang = lang;
    set({ lang });
  },
  select: (selection) => set({ selection, inspected: null }),
  inspected: null,
  inspect: (packet, hop) => set({ inspected: { packet, hop } }),
  setInspectedHop: (hop) => set((s) => (s.inspected ? { inspected: { ...s.inspected, hop } } : {})),
  closeInspector: () => set({ inspected: null }),
  toggleIdle: () => set((s) => ({ idleTraffic: !s.idleTraffic })),
  setLegendOpen: (legendOpen) => set({ legendOpen }),
  aboutOpen: false,
  techDetails: typeof localStorage !== 'undefined' && localStorage.getItem('techDetails') === '1',
  toggleTechDetails: () =>
    set((s) => {
      localStorage.setItem('techDetails', s.techDetails ? '0' : '1');
      return { techDetails: !s.techDetails };
    }),
  adOpen: false,
  setAdOpen: (adOpen) => set({ adOpen }),
  setAboutOpen: (aboutOpen) => set({ aboutOpen }),
  welcomeOpen: !welcomeSeen,
  setWelcomeOpen: (welcomeOpen) => {
    if (!welcomeOpen) localStorage.setItem(WELCOME_KEY, '1');
    set({ welcomeOpen });
  },
}));
