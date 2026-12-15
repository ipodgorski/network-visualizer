/**
 * Akcje naprawcze – wspólny język terminala, konsoli AD, pulpitu, portalu Microsoft 365 i czynności przy biurku.
 * Każda akcja to tekst „rodzaj.czynność:argumenty”, np. 'ad.unlock:pnowak', 'svc.start:DC01:DHCP',
 * 'sw.vlan:SW-BIURO:Gi1/0/2:20'. Zgłoszenie opisuje, które zestawy akcji naprawiają problem (FixOption.actions).
 * Dzięki temu nie ważne, czy odblokujesz konto poleceniem, czy przyciskiem w konsoli – efekt jest ten sam.
 */
import type { FixOption, LocalizedText, Ticket } from '../types';

/** Naprawa uruchomiona przez akcję: wszystkie akcje któregoś zestawu zostały wykonane, a ostatnia do niego należy. */
export function matchFix(ticket: Ticket, done: string[], latest: string): FixOption | undefined {
  const has = (a: string) => done.some((d) => sameAction(d, a));
  return ticket.fixes.find((f) => f.actions?.some((set) => set.some((a) => sameAction(a, latest)) && set.every(has)));
}

/** Czy akcja jest częścią jakiejś naprawy (np. pierwszy z kilku kroków)? */
export function isPartOfFix(ticket: Ticket, action: string): boolean {
  return ticket.fixes.some((f) => f.actions?.some((set) => set.some((a) => sameAction(a, action))));
}

/**
 * Porównanie akcji: bez wielkości liter, a '*' w jednej z nich pasuje do dowolnego fragmentu
 * (np. 'net.static:PC-BIURO-01:*' = dowolny ręczny adres).
 */
export function sameAction(a: string, b: string): boolean {
  const x = a.toLowerCase().split(':');
  const y = b.toLowerCase().split(':');
  if (x.length !== y.length) return false;
  return x.every((seg, i) => seg === y[i] || seg === '*' || y[i] === '*');
}

/** Wszystkie naprawy uruchomione przez akcję (ta sama akcja może pasować do kilku, np. reset hasła z weryfikacją i bez). */
export function matchFixes(ticket: Ticket, done: string[], latest: string): FixOption[] {
  const has = (a: string) => done.some((d) => sameAction(d, a));
  return ticket.fixes.filter((f) => f.actions?.some((set) => set.some((a) => sameAction(a, latest)) && set.every(has)));
}

/** Czytelny opis akcji – do historii działań w podsumowaniu. */
export function describeAction(action: string): LocalizedText {
  const [kind, ...rest] = action.split(':');
  const a = rest.join(':');
  const p = rest;
  const T = (pl: string, en: string): LocalizedText => ({ pl, en });
  switch (kind) {
    case 'ad.unlock': return T(`Odblokowano konto ${a}`, `Unlocked account ${a}`);
    case 'ad.enable': return T(`Włączono konto ${a}`, `Enabled account ${a}`);
    case 'ad.disable': return T(`Wyłączono konto ${a}`, `Disabled account ${a}`);
    case 'ad.delete': return T(`Usunięto konto ${a}`, `Deleted account ${a}`);
    case 'ad.reset': return T(`Zresetowano hasło ${a}`, `Reset password for ${a}`);
    case 'ad.mustchange': return T(`${a}: zmiana hasła przy logowaniu`, `${a}: change password at logon`);
    case 'ad.neverexpires': return T(`${a}: hasło nigdy nie wygasa`, `${a}: password never expires`);
    case 'ad.addgroup': return T(`Dodano ${p[1]} do ${p[0]}`, `Added ${p[1]} to ${p[0]}`);
    case 'ad.removegroup': return T(`Usunięto ${p[1]} z ${p[0]}`, `Removed ${p[1]} from ${p[0]}`);
    case 'ad.move': return T(`Przeniesiono ${p[0]} do ${p[1]}`, `Moved ${p[0]} to ${p[1]}`);
    case 'ad.new': return T(`Utworzono konto ${p[0]} w ${p[1]}`, `Created account ${p[0]} in ${p[1]}`);
    case 'ad.copy': return T(`Skopiowano konto ${p[0]} jako ${p[1]}`, `Copied account ${p[0]} as ${p[1]}`);
    case 'ad.nolockout': return T('Wyłączono blokadę kont w polityce domeny', 'Disabled account lockout in domain policy');
    case 'svc.start': return T(`Uruchomiono usługę ${p[1]} na ${p[0]}`, `Started service ${p[1]} on ${p[0]}`);
    case 'svc.stop': return T(`Zatrzymano usługę ${p[1]} na ${p[0]}`, `Stopped service ${p[1]} on ${p[0]}`);
    case 'prn.cancel': return T(`Usunięto zadanie nr ${p[1]} z kolejki ${p[0]}`, `Deleted job ${p[1]} from queue ${p[0]}`);
    case 'prn.purge': return T(`Usunięto wszystkie zadania z kolejki ${a}`, `Cancelled all jobs in queue ${a}`);
    case 'prn.online': return T(`${a}: drukarka z powrotem w trybie online`, `${a}: printer back online`);
    case 'prn.offline': return T(`${a}: drukarka przełączona w tryb offline`, `${a}: printer set to Use Printer Offline`);
    case 'net.dhcp': return T(`${a}: adres IP z DHCP`, `${a}: IP address from DHCP`);
    case 'net.static': return T(`${p[0]}: ręczny adres ${p[1]}`, `${p[0]}: static address ${p[1]}`);
    case 'net.dnsauto': return T(`${a}: DNS automatycznie`, `${a}: DNS automatic`);
    case 'net.dns': return T(`${p[0]}: DNS ${p[1]}`, `${p[0]}: DNS ${p[1]}`);
    case 'pc.restart': return T(`Restart ${a}`, `Restarted ${a}`);
    case 'pc.repairtrust': return T(`${a}: naprawiono relację zaufania`, `${a}: repaired trust relationship`);
    case 'pc.rejoin': return T(`${a}: ponowne dołączenie do domeny`, `${a}: rejoined the domain`);
    case 'pc.renew': return T(`${a}: ipconfig /renew`, `${a}: ipconfig /renew`);
    case 'pc.flushdns': return T(`${a}: wyczyszczono pamięć DNS`, `${a}: flushed DNS cache`);
    case 'pc.map': return T(`${p[0]}: ręcznie zmapowano ${p[1]}`, `${p[0]}: manually mapped ${p[1]}`);
    case 'pc.movevideos': return T(`${a}: przeniesiono nagrania na serwer`, `${a}: moved recordings to the server`);
    case 'pc.cleanmgr': return T(`${a}: oczyszczanie dysku`, `${a}: disk cleanup`);
    case 'pc.delwinsxs': return T(`${a}: usunięto C:\\Windows\\WinSxS`, `${a}: deleted C:\\Windows\\WinSxS`);
    case 'pc.kill': return T(`${p[0]}: zakończono proces ${p[1]}`, `${p[0]}: ended process ${p[1]}`);
    case 'pc.timesync': return T(`${a}: synchronizacja czasu (w32tm /resync)`, `${a}: time sync (w32tm /resync)`);
    case 'pc.ntpdomain': return T(`${a}: źródło czasu = kontroler domeny`, `${a}: time source = domain controller`);
    case 'pc.localadmin': return T(`${p[0]}: ${p[1]} w lokalnych administratorach`, `${p[0]}: ${p[1]} added to local admins`);
    case 'pc.display': return T(`Tryb ekranu: ${a}`, `Display mode: ${a}`);
    case 'pc.camera': return T('Włączono dostęp do kamery', 'Enabled camera access');
    case 'pc.update': return T(`${a}: instalacja aktualizacji`, `${a}: installed updates`);
    case 'pc.reinstallnic': return T(`${a}: sterownik karty sieciowej`, `${a}: network driver reinstalled`);
    case 'share.everyone': return T(`Udział ${a}: Everyone – pełna kontrola`, `Share ${a}: Everyone full control`);
    case 'gpo.link': return T(`GPO ${p[0]} podpięte do ${p[1]}`, `GPO ${p[0]} linked to ${p[1]}`);
    case 'gpo.unlink': return T(`GPO ${p[0]} odpięte od ${p[1]}`, `GPO ${p[0]} unlinked from ${p[1]}`);
    case 'gpo.set': return T(`GPO ${p[0]}: ${p[1]} = ${p[2]}${p[3] !== undefined ? ` (${p[3]})` : ''}`, `GPO ${p[0]}: ${p[1]} = ${p[2]}${p[3] !== undefined ? ` (${p[3]})` : ''}`);
    case 'sw.vlan': return T(`${p[0]} ${p[1]}: VLAN ${p[2]}`, `${p[0]} ${p[1]}: VLAN ${p[2]}`);
    case 'sw.noshut': return T(`${p[0]} ${p[1]}: no shutdown`, `${p[0]} ${p[1]}: no shutdown`);
    case 'sw.helper': return T(`${p[0]} ${p[1]}: ip helper-address ${p[2]}`, `${p[0]} ${p[1]}: ip helper-address ${p[2]}`);
    case 'sw.trunkadd': return T(`${p[0]} ${p[1]}: trunk + VLAN ${p[2]}`, `${p[0]} ${p[1]}: trunk + VLAN ${p[2]}`);
    case 'sw.reload': return T(`Restart ${a}`, `Reloaded ${a}`);
    case 'm365.mfareset': return T(`${a}: wymuszono ponowną rejestrację MFA`, `${a}: required MFA re-registration`);
    case 'm365.mfadisable': return T(`${a}: wyłączono MFA`, `${a}: disabled MFA`);
    case 'm365.tap': return T(`${a}: tymczasowy kod dostępu (TAP)`, `${a}: temporary access pass`);
    case 'm365.license': return T(`${p[0]}: przypisano licencję`, `${p[0]}: license assigned`);
    case 'm365.revoke': return T(`${a}: wylogowano wszystkie sesje`, `${a}: revoked all sessions`);
    case 'm365.delrule': return T(`${a}: usunięto regułę przekazywania`, `${a}: removed forwarding rule`);
    case 'm365.block': return T(`${a}: zablokowano logowanie`, `${a}: blocked sign-in`);
    case 'm365.unblock': return T(`${a}: odblokowano logowanie`, `${a}: unblocked sign-in`);
    case 'dev.sync': return T(`${a}: synchronizacja z Intune`, `${a}: Intune sync`);
    case 'dev.wipe': return T(`${a}: wyczyszczono urządzenie (wipe)`, `${a}: wiped the device`);
    case 'pc.privacycam': return T(`${a}: dostęp aplikacji do kamery`, `${a}: app camera access`);
    case 'desk.call': return T('Instrukcja przez telefon', 'Guided the user by phone');
    case 'mbx.grant': return T(`Skrzynka ${p[0]}: dostęp dla ${p[1]}`, `Mailbox ${p[0]}: access for ${p[1]}`);
    case 'mbx.convert': return T(`${a}: skrzynka zamieniona na współdzieloną`, `${a}: converted to shared mailbox`);
    case 'mbx.forward': return T(`${p[0]}: przekazywanie poczty do ${p[1]}`, `${p[0]}: mail forwarded to ${p[1]}`);
    case 'dev.givekey': return T(`${a}: podano klucz odzyskiwania BitLocker`, `${a}: gave the BitLocker recovery key`);
    case 'od.signin': return T('OneDrive: ponowne logowanie', 'OneDrive: signed in again');
    case 'od.shortpath': return T('OneDrive: skrócono ścieżkę pliku', 'OneDrive: shortened the file path');
    case 'teams.cam': return T(`Teams: wybrano kamerę ${a}`, `Teams: selected camera ${a}`);
    case 'fix': return T(a, a);
    default: return T(action, action);
  }
}
