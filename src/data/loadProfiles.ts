/**
 * Profile ruchu dla suwaków „Obciążenie”.
 * Liczby to typowe, uśrednione wartości (Mb/s na jednostkę suwaka) – wystarczające,
 * żeby pokazać, które łącze pęknie pierwsze. Kierunek „up” = od klienta do celu.
 */
import type { ClientGroup, DeviceId, LoadProfile } from '../types';

/**
 * Jak użytkownicy rozkładają się na komputery z mapy.
 * UPROSZCZENIE: każdy PC na mapie reprezentuje grupę stanowisk w swoim VLAN-ie.
 */
/** Wszystkie komputery firmowe z mapy (stacje w domenie). */
const domainPcs: DeviceId[] = [
  'PC-BIURO-01', 'PC-BIURO-02', 'PC-BIURO-03',
  'PC-KSIEG-01', 'PC-KSIEG-02', 'PC-KSIEG-03',
  'PC-IT-01', 'PC-IT-02', 'PC-IT-03',
  'PC-SPRZED-01', 'PC-SPRZED-02', 'PC-SPRZED-03',
];

export const clientGroups: Record<ClientGroup, { device: DeviceId; share: number }[]> = {
  // Goście generują ~16% ruchu do internetu, reszta rozkłada się równo na PC firmowe
  all: [...domainPcs.map((device) => ({ device, share: 0.84 / domainPcs.length })), { device: 'GOSC-LAPTOP', share: 0.16 }],
  domain: domainPcs.map((device) => ({ device, share: 1 / domainPcs.length })),
};

export const loadProfiles: LoadProfile[] = [
  {
    id: 'users',
    label: { pl: 'Aktywni użytkownicy', en: 'Active users' },
    unit: { pl: 'os.', en: 'users' },
    min: 0,
    max: 60,
    step: 1,
    default: 12,
    flows: [
      { from: 'all', to: 'INTERNET', upMbps: 0.3, downMbps: 1.5 },
      { from: 'domain', to: 'FS01', upMbps: 1, downMbps: 4 },
      { from: 'domain', to: 'DC01', upMbps: 0.05, downMbps: 0.1 },
    ],
    recommendation: {
      pl: 'Przy takim ruchu użytkowników pomoże większe łącze albo QoS, które ograniczy ruch mniej ważny (np. streaming) na rzecz aplikacji biznesowych.',
      en: 'With this much user traffic a bigger link helps, or QoS that limits less important traffic (e.g. streaming) in favour of business apps.',
    },
  },
  {
    id: 'backup',
    label: { pl: 'Backup FS01 do chmury', en: 'FS01 backup to the cloud' },
    unit: { pl: '%', en: '%' },
    min: 0,
    max: 100,
    step: 5,
    default: 0,
    flows: [{ from: 'FS01', to: 'INTERNET', upMbps: 0.8, downMbps: 0.02 }],
    recommendation: {
      pl: 'Backup poza godzinami pracy (harmonogram nocny), limit przepustowości w agencie backupu, kopia przyrostowa zamiast pełnej, a najlepiej lokalny NAS i replikacja do chmury w nocy.',
      en: 'Run the backup outside working hours, cap bandwidth in the backup agent, use incremental instead of full copies – ideally a local NAS replicating to the cloud overnight.',
    },
  },
  {
    id: 'updates',
    label: { pl: 'Aktualizacje Windows (PC naraz)', en: 'Windows updates (PCs at once)' },
    unit: { pl: 'PC', en: 'PCs' },
    min: 0,
    max: 40,
    step: 1,
    default: 0,
    flows: [{ from: 'domain', to: 'INTERNET', upMbps: 0.2, downMbps: 12 }],
    recommendation: {
      pl: 'WSUS (lub Windows Update for Business z Delivery Optimization): aktualizacja pobierana z internetu raz, a komputery biorą ją z LAN-u. Do tego okna serwisowe przez GPO.',
      en: 'WSUS (or Windows Update for Business with Delivery Optimization): the update is downloaded once and PCs get it over the LAN. Plus maintenance windows via GPO.',
    },
  },
  {
    id: 'video',
    label: { pl: 'Wideokonferencje (Teams)', en: 'Video calls (Teams)' },
    unit: { pl: 'poł.', en: 'calls' },
    min: 0,
    max: 30,
    step: 1,
    default: 2,
    flows: [{ from: 'all', to: 'INTERNET', upMbps: 2.5, downMbps: 2.5 }],
    recommendation: {
      pl: 'QoS na R1: oznaczanie DSCP (EF dla audio, AF41 dla wideo) i kolejka priorytetowa na wyjściu WAN. Docelowo łącze z większym uploadem (np. symetryczny światłowód).',
      en: 'QoS on R1: DSCP marking (EF for audio, AF41 for video) and a priority queue on the WAN egress. Long term, a link with more upload (e.g. symmetric fibre).',
    },
  },
];

export const defaultLoadLevels = Object.fromEntries(loadProfiles.map((p) => [p.id, p.default])) as Record<LoadProfile['id'], number>;
