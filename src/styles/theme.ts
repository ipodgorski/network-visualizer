/** Kolory protokołów (pakiety + legenda) i urządzeń – jedno miejsce na całą paletę. */
import type { DeviceKind, Protocol } from '../types';

export const PROTOCOL_COLORS: Record<Protocol, string> = {
  DHCP: '#fbbf24',
  DNS: '#22d3ee',
  KERBEROS: '#c084fc',
  LDAP: '#60a5fa',
  SMB: '#34d399',
  HTTPS: '#f472b6',
  ICMP: '#e2e8f0',
  ARP: '#fb923c',
  RADIUS: '#a3e635',
  EAPOL: '#2dd4bf',
  PRINT: '#d9a066',
  OTHER: '#94a3b8',
};

export const PROTOCOL_LABELS: Record<Protocol, string> = {
  DHCP: 'DHCP',
  DNS: 'DNS',
  KERBEROS: 'Kerberos',
  LDAP: 'LDAP',
  SMB: 'SMB',
  HTTPS: 'HTTPS',
  ICMP: 'ICMP',
  ARP: 'ARP',
  RADIUS: 'RADIUS',
  EAPOL: '802.1X',
  PRINT: 'Druk',
  OTHER: '—',
};

/** Kolor obramowania kafelka urządzenia. */
export const DEVICE_ACCENT: Record<DeviceKind, string> = {
  internet: '#94a3b8',
  router: '#38bdf8',
  l3switch: '#38bdf8',
  switch: '#7dd3fc',
  server: '#a5b4fc',
  pc: '#cbd5e1',
  laptop: '#cbd5e1',
  printer: '#cbd5e1',
  ap: '#5eead4',
};
