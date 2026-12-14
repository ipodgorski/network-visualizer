/**
 * Stan symulacji poza scenariuszami: poziomy ruchu z suwaków i awarie wywołane ręcznie
 * (przecięty kabel, wyłączone urządzenie). Tryb Help Desk dokłada tu swoje awarie.
 */
import { create } from 'zustand';
import { defaultLoadLevels } from '../data/loadProfiles';
import type { DeviceId, Fault, LinkId, LoadProfile } from '../types';

interface SimState {
  loadPanelOpen: boolean;
  failureMode: boolean;
  levels: Record<LoadProfile['id'], number>;
  faults: Fault[];
  setLoadPanelOpen: (open: boolean) => void;
  setFailureMode: (on: boolean) => void;
  setLevel: (id: LoadProfile['id'], value: number) => void;
  resetLevels: () => void;
  toggleLinkDown: (id: LinkId) => void;
  toggleDeviceDown: (id: DeviceId) => void;
  clearFaults: () => void;
}

export const useSim = create<SimState>((set) => ({
  loadPanelOpen: false,
  failureMode: false,
  levels: { ...defaultLoadLevels },
  faults: [],
  setLoadPanelOpen: (loadPanelOpen) => set({ loadPanelOpen }),
  setFailureMode: (failureMode) => set({ failureMode }),
  setLevel: (id, value) => set((s) => ({ levels: { ...s.levels, [id]: value } })),
  resetLevels: () => set({ levels: { ...defaultLoadLevels } }),
  toggleLinkDown: (id) =>
    set((s) => {
      const has = s.faults.some((f) => f.type === 'linkDown' && f.link === id);
      return { faults: has ? s.faults.filter((f) => !(f.type === 'linkDown' && f.link === id)) : [...s.faults, { type: 'linkDown', link: id }] };
    }),
  toggleDeviceDown: (id) =>
    set((s) => {
      const has = s.faults.some((f) => f.type === 'deviceDown' && f.device === id);
      return { faults: has ? s.faults.filter((f) => !(f.type === 'deviceDown' && f.device === id)) : [...s.faults, { type: 'deviceDown', device: id }] };
    }),
  clearFaults: () => set({ faults: [] }),
}));
