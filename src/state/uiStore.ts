/** Stan interfejsu: język, zaznaczony element mapy, widoczność paneli. */
import { create } from 'zustand';
import type { DeviceId, Lang, LinkId } from '../types';

export type Selection = { type: 'device'; id: DeviceId } | { type: 'link'; id: LinkId } | null;

interface UiState {
  lang: Lang;
  selection: Selection;
  idleTraffic: boolean;
  legendOpen: boolean;
  setLang: (l: Lang) => void;
  select: (s: Selection) => void;
  toggleIdle: () => void;
  setLegendOpen: (open: boolean) => void;
}

const savedLang = (typeof localStorage !== 'undefined' && localStorage.getItem('lang')) as Lang | null;

export const useUi = create<UiState>((set) => ({
  lang: savedLang === 'en' ? 'en' : 'pl',
  selection: null,
  idleTraffic: true,
  legendOpen: typeof window !== 'undefined' ? window.innerWidth >= 1280 : true,
  setLang: (lang) => {
    localStorage.setItem('lang', lang);
    document.documentElement.lang = lang;
    set({ lang });
  },
  select: (selection) => set({ selection }),
  toggleIdle: () => set((s) => ({ idleTraffic: !s.idleTraffic })),
  setLegendOpen: (legendOpen) => set({ legendOpen }),
}));
