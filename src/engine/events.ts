/**
 * Dziennik zdarzeń Windows (Podgląd zdarzeń / Get-EventLog / Get-WinEvent) wyliczany z bieżącego stanu sieci i AD.
 * Identyfikatory i treści zdarzeń odpowiadają prawdziwym (NETLOGON 5719, Security 4740 itd.),
 * żeby uczyły tego, czego szuka się w pracy.
 * UPROSZCZENIE: każdy dziennik ma tylko kilka wpisów, a godziny są stałe (dzisiejszy poranek).
 */
import { findUser } from './ad';
import { canLocateDc, hostL2, resolve } from './diagnostics';
import { getDevice, primaryIface } from './network';
import type { ActiveDirectory, DeviceId, Fault, Topology } from '../types';

export type EventLogName = 'System' | 'Application' | 'Security';
export type EventLevel = 'Error' | 'Warning' | 'Information' | 'Audit Success' | 'Audit Failure';

export interface WinEvent {
  log: EventLogName;
  /** „HH:MM:SS” – dzień jest zawsze dzisiejszy (15.12.2026). */
  time: string;
  level: EventLevel;
  source: string;
  id: number;
  message: string;
}

export const EVENT_DAY = '15.12.2026';

interface EvCtx {
  topo: Topology;
  ad: ActiveDirectory;
  faults: Fault[];
}

const flagOn = (faults: Fault[], key: string, target: string) => faults.some((f) => f.type === 'flag' && f.key === key && f.target === target);
const flagVal = (faults: Fault[], key: string, target: string) => faults.find((f): f is Fault & { type: 'flag' } => f.type === 'flag' && f.key === key && f.target === target)?.value;
const pcOf = (topo: Topology, sam: string) => topo.devices.find((d) => d.loggedOnUser === sam)?.hostname ?? 'PC-NIEZNANY';

/** Zdarzenia z jednego komputera, od najnowszego. */
export function eventsFor(c: EvCtx, deviceId: DeviceId, log?: EventLogName): WinEvent[] {
  const dev = getDevice(c.topo, deviceId);
  const ev: WinEvent[] = [];
  const add = (e: WinEvent) => ev.push(e);

  // Wpisy „tła” – są w każdym dzienniku
  add({ log: 'System', time: '07:02:11', level: 'Information', source: 'EventLog', id: 6005, message: 'The Event log service was started.' });
  add({ log: 'System', time: '07:02:14', level: 'Information', source: 'Microsoft-Windows-Kernel-General', id: 12, message: 'The operating system started at system time 2026-12-15T06:02:03.500000000Z.' });
  add({ log: 'Application', time: '07:03:40', level: 'Information', source: 'Microsoft-Windows-Security-SPP', id: 16384, message: 'Successfully scheduled Software Protection service for re-start.' });

  if (dev.kind === 'pc' || dev.kind === 'laptop') {
    const nic = primaryIface(dev);
    const l2 = hostL2(c.topo, deviceId);
    const mac = nic.mac.replace(/:/g, '').toUpperCase();
    if (!l2.media) {
      add({ log: 'System', time: '07:58:32', level: 'Warning', source: dev.kind === 'laptop' ? 'Microsoft-Windows-WLAN-AutoConfig' : 'e1dexpress', id: dev.kind === 'laptop' ? 8003 : 27, message: dev.kind === 'laptop' ? 'WLAN AutoConfig service has successfully disconnected from a wireless network.' : 'Intel(R) Ethernet Connection I219-LM: Network link is disconnected.' });
    } else if (nic.ip?.source === 'apipa') {
      add({ log: 'System', time: '07:59:05', level: 'Error', source: 'Microsoft-Windows-Dhcp-Client', id: 1001, message: `Your computer was not assigned an address from the network (by the DHCP Server) for the Network Card with network address 0x${mac}. The following error occurred: The semaphore timeout period has expired. Your computer will continue to try and obtain an address on its own from the network address (DHCP) server.` });
    }
    if (nic.ip && l2.media) {
      if (dev.trustBroken) {
        add({ log: 'System', time: '08:02:47', level: 'Error', source: 'NETLOGON', id: 3210, message: 'This computer could not authenticate with \\\\DC01.firma.local, a Windows domain controller for domain FIRMA, and therefore this computer might deny logon requests. This inability to authenticate might be caused by another computer on the same network using the same name or the password for this computer account is not recognized. If this message appears again, contact your system administrator.' });
      } else if (!canLocateDc(c.topo, deviceId)) {
        const srv = resolve(c.topo, deviceId, '_ldap._tcp.dc._msdcs.firma.local', { type: 'SRV' });
        if (!srv.ok && srv.error === 'timeout') add({ log: 'System', time: '08:01:12', level: 'Warning', source: 'Microsoft-Windows-DNS-Client', id: 1014, message: 'Name resolution for the name _ldap._tcp.dc._msdcs.firma.local timed out after none of the configured DNS servers responded.' });
        add({ log: 'System', time: '08:01:15', level: 'Error', source: 'NETLOGON', id: 5719, message: 'This computer was not able to set up a secure session with a domain controller in domain FIRMA due to the following: There are currently no logon servers available to service the logon request. This may lead to authentication problems. Make sure that this computer is connected to the network.' });
        if (!srv.ok && srv.error === 'nxdomain') add({ log: 'System', time: '08:01:20', level: 'Error', source: 'Microsoft-Windows-GroupPolicy', id: 1055, message: 'The processing of Group Policy failed. Windows could not resolve the computer name. This could be caused by one of more of the following: a) Name Resolution failure on the current domain controller. b) Active Directory Replication Latency.' });
        else add({ log: 'System', time: '08:01:20', level: 'Error', source: 'Microsoft-Windows-GroupPolicy', id: 1129, message: 'The processing of Group Policy failed because of lack of network connectivity to a domain controller. This may be a transient condition.' });
      } else {
        add({ log: 'System', time: '08:00:31', level: 'Information', source: 'Microsoft-Windows-GroupPolicy', id: 1500, message: 'The Group Policy settings for the computer were processed successfully. There were no changes detected since the last successful processing of Group Policy.' });
      }
    }
    if ((dev.diskFreeGb ?? 100) < 2) add({ log: 'System', time: '08:20:44', level: 'Warning', source: 'srv', id: 2013, message: 'The C: disk is at or near capacity. You may need to delete some files.' });
    const stopped = (n: string) => dev.services?.some((s) => s.name === n && !s.running);
    if (stopped('Spooler')) add({ log: 'System', time: '08:17:09', level: 'Error', source: 'Service Control Manager', id: 7034, message: 'The Print Spooler service terminated unexpectedly. It has done this 1 time(s).' });
    if (stopped('wuauserv')) {
      add({ log: 'System', time: '07:40:02', level: 'Information', source: 'Service Control Manager', id: 7040, message: 'The start type of the Windows Update service was changed from automatic start to disabled.' });
      add({ log: 'System', time: '07:40:03', level: 'Information', source: 'Service Control Manager', id: 7036, message: 'The Windows Update service entered the stopped state.' });
    }
    if (stopped('W32Time')) {
      add({ log: 'System', time: '07:40:05', level: 'Information', source: 'Service Control Manager', id: 7040, message: 'The start type of the Windows Time service was changed from auto start to disabled.' });
      add({ log: 'System', time: '07:40:06', level: 'Information', source: 'Service Control Manager', id: 7036, message: 'The Windows Time service entered the stopped state.' });
    }
    if (stopped('WSearch')) add({ log: 'System', time: '07:40:08', level: 'Information', source: 'Service Control Manager', id: 7040, message: 'The start type of the Windows Search service was changed from auto start to disabled.' });
    const peer = flagVal(c.faults, 'ntpSource', deviceId);
    if (peer) {
      add({ log: 'System', time: '07:05:12', level: 'Warning', source: 'Microsoft-Windows-Time-Service', id: 47, message: `Time Provider NtpClient: No valid response has been received from manually configured peer ${peer},0x8 after 8 attempts to contact it. This peer will be discarded as a time source and NtpClient will attempt to discover a new peer with this DNS name. The error was: The peer is unreachable.` });
      add({ log: 'System', time: '07:20:12', level: 'Warning', source: 'Microsoft-Windows-Time-Service', id: 36, message: "The time service has not synchronized the system time for 86400 seconds because none of the time service providers provided a usable time stamp. Run 'w32tm /resync' to force an instant time synchronization." });
    }
    if (flagVal(c.faults, 'tempProfile', deviceId)) add({ log: 'Application', time: '07:57:02', level: 'Error', source: 'Microsoft-Windows-User Profiles Service', id: 1511, message: 'Windows cannot find the local profile and is logging you on with a temporary profile. Changes you make to this profile will be lost when you log off.' });
    if (flagOn(c.faults, 'updatePendingReboot', deviceId)) {
      add({ log: 'System', time: '07:15:51', level: 'Information', source: 'Microsoft-Windows-WindowsUpdateClient', id: 19, message: 'Installation Successful: Windows successfully installed the following update: 2026-12 Cumulative Update for Windows 11 for x64-based Systems' });
      add({ log: 'System', time: '07:16:02', level: 'Information', source: 'Microsoft-Windows-Kernel-Power', id: 42, message: 'The system is entering sleep. Sleep Reason: Application API' });
    }
    if (dev.loggedOnUser && !dev.trustBroken) add({ log: 'Application', time: '07:56:18', level: 'Information', source: 'Microsoft-Windows-Winlogon', id: 6000, message: 'The winlogon notification subscriber <SessionEnv> was unavailable to handle a notification event.' });
  }

  if (deviceId === 'DC01') {
    const svc = (n: string, display: string) => {
      if (dev.services?.some((s) => s.name === n && !s.running)) add({ log: 'System', time: '07:31:26', level: 'Information', source: 'Service Control Manager', id: 7036, message: `The ${display} service entered the stopped state.` });
    };
    svc('DHCP', 'DHCP Server');
    svc('DNS', 'DNS Server');
    svc('Kerberos', 'Kerberos Key Distribution Center');
    add({ log: 'Security', time: '07:45:03', level: 'Audit Success', source: 'Microsoft-Windows-Security-Auditing', id: 4624, message: 'An account was successfully logged on. Account Name: jkowalska  Account Domain: FIRMA  Logon Type: 3' });
    add({ log: 'Security', time: '07:52:40', level: 'Audit Success', source: 'Microsoft-Windows-Security-Auditing', id: 4768, message: 'A Kerberos authentication ticket (TGT) was requested. Account Name: kwisniewska  Result Code: 0x0' });
    for (const f of c.faults) {
      if (f.type === 'lockout') {
        const pc = pcOf(c.topo, f.user);
        ['08:40:41', '08:40:52', '08:41:01', '08:41:05', '08:41:07'].forEach((tm) => add({ log: 'Security', time: tm, level: 'Audit Failure', source: 'Microsoft-Windows-Security-Auditing', id: 4771, message: `Kerberos pre-authentication failed. Account Name: ${f.user}  Client Address: ::ffff:${pcIp(c.topo, pc)}  Failure Code: 0x18 (bad password)` }));
        add({ log: 'Security', time: '08:41:07', level: 'Audit Success', source: 'Microsoft-Windows-Security-Auditing', id: 4740, message: `A user account was locked out. Account That Was Locked Out: Account Name: ${f.user}  Additional Information: Caller Computer Name: ${pc}` });
      }
      if (f.type === 'accountDisabled') {
        add({ log: 'Security', time: '07:30:12', level: 'Audit Success', source: 'Microsoft-Windows-Security-Auditing', id: 4725, message: `A user account was disabled. Subject: Account Name: hr-sync  Target Account: Account Name: ${f.user}` });
        add({ log: 'Security', time: '08:05:33', level: 'Audit Failure', source: 'Microsoft-Windows-Security-Auditing', id: 4768, message: `A Kerberos authentication ticket (TGT) was requested. Account Name: ${f.user}  Result Code: 0x12 (account disabled, expired or locked out)` });
      }
      if (f.type === 'passwordExpired') {
        add({ log: 'Security', time: '08:06:10', level: 'Audit Failure', source: 'Microsoft-Windows-Security-Auditing', id: 4768, message: `A Kerberos authentication ticket (TGT) was requested. Account Name: ${f.user}  Result Code: 0x17 (password has expired)` });
      }
      if (f.type === 'moveUser') {
        const u = findUser(c.ad, f.user);
        add({ log: 'Security', time: '07:48:55', level: 'Audit Success', source: 'Microsoft-Windows-Security-Auditing', id: 5139, message: `A directory service object was moved. Object: Old DN: CN=${u?.displayName ?? f.user},OU=...  New DN: CN=${u?.displayName ?? f.user},${f.ou},DC=firma,DC=local` });
      }
      if (f.type === 'removeFromGroup') {
        add({ log: 'Security', time: '07:47:21', level: 'Audit Success', source: 'Microsoft-Windows-Security-Auditing', id: 4729, message: `A member was removed from a security-enabled global group. Member: ${f.user}  Group: Group Name: ${f.group}` });
      }
      if (f.type === 'flag' && f.key === 'clockSkew') {
        const d = c.topo.devices.find((x) => x.id === f.target);
        if (d) ['09:58:14', '10:02:40', '10:03:05'].forEach((tm) => add({ log: 'Security', time: tm, level: 'Audit Failure', source: 'Microsoft-Windows-Security-Auditing', id: 4771, message: `Kerberos pre-authentication failed. Account Name: ${d.loggedOnUser ?? '?'}  Client Address: ::ffff:${primaryIface(d).ip?.address ?? '?'}  Failure Code: 0x25 (clock skew too great)` }));
      }
      if (f.type === 'flag' && f.key === 'dhcpScopeFull') {
        const scope = `10.10.${f.target}.0`;
        add({ log: 'System', time: '09:12:40', level: 'Warning', source: 'Microsoft-Windows-DHCP-Server', id: 1020, message: `Scope, ${scope}, for IPv4 is 100 percent full with only 0 IP addresses remaining.` });
        ['09:40:02', '09:52:31', '10:04:18'].forEach((tm) => add({ log: 'System', time: tm, level: 'Warning', source: 'Microsoft-Windows-DHCP-Server', id: 1063, message: `There are no IP addresses available for lease in the scope or superscope "${scope}".` }));
      }
      if (f.type === 'flag' && f.key === 'npsReject') {
        ['10:21:10', '10:22:02', '10:23:31', '10:24:05'].forEach((tm) => add({ log: 'Security', time: tm, level: 'Audit Failure', source: 'Microsoft-Windows-Security-Auditing', id: 6273, message: `Network Policy Server denied access to a user. Account Name: FIRMA\\${f.target}  NAS Identifier: AP-01  Authentication Type: PEAP  Reason Code: 16  Reason: Authentication failed due to a user credentials mismatch. Either the user name provided does not map to an existing user account or the password was incorrect.` }));
      }
      if (f.type === 'flag' && f.key === 'npsCertExpired') {
        add({ log: 'System', time: '00:00:12', level: 'Warning', source: 'Microsoft-Windows-CertificateServicesClient-AutoEnrollment', id: 64, message: 'Certificate for local system with Thumbprint 3f 9a 1c 7e 52 d0 88 4b a1 6c 2e 90 77 13 f5 c4 08 de 21 9b is about to expire or already expired.' });
      }
      if (f.type === 'trustBroken') {
        const h = getDevice(c.topo, f.device).hostname;
        add({ log: 'System', time: '08:02:47', level: 'Error', source: 'NETLOGON', id: 5722, message: `The session setup from the computer ${h} failed to authenticate. The name(s) of the account(s) referenced in the security database is ${h}$. The following error occurred: Access is denied.` });
      }
    }
  }

  if (deviceId === 'FS01') {
    if (flagOn(c.faults, 'raidDegraded', 'FS01')) {
      ['08:12:05', '08:26:40', '08:39:18'].forEach((tm, i) => add({ log: 'System', time: tm, level: 'Warning', source: 'disk', id: 153, message: `The IO operation at logical block address 0x2f6a1c${i} for Disk 1 (PDO name: \\Device\\00000035) was retried.` }));
      // UPROSZCZENIE: nazwa źródła i treść wpisu kontrolera RAID zależą od producenta serwera
      add({ log: 'System', time: '07:58:02', level: 'Error', source: 'RAID Controller', id: 4097, message: 'Virtual drive 0 (RAID 5) is now DEGRADED. Physical disk in slot 2 has failed. Replace the disk to rebuild the array.' });
    }
    if (dev.services?.some((s) => s.name === 'SMB' && !s.running)) add({ log: 'System', time: '07:31:26', level: 'Information', source: 'Service Control Manager', id: 7036, message: 'The Server service entered the stopped state.' });
  }

  return ev.filter((e) => !log || e.log === log).sort((a, b) => b.time.localeCompare(a.time));
}

const pcIp = (topo: Topology, hostname: string) => {
  const d = topo.devices.find((x) => x.hostname === hostname);
  return (d && primaryIface(d).ip?.address) ?? '10.10.20.102';
};

/** Czy z dziennika da się coś przeczytać (komputer włączony i w sieci)? */
export const eventLogReachable = (topo: Topology, deviceId: DeviceId) => getDevice(topo, deviceId).interfaces.some((i) => i.status === 'up');

export const isProblem = (e: WinEvent) => e.level === 'Error' || e.level === 'Warning' || e.level === 'Audit Failure';
