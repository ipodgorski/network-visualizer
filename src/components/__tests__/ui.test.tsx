// @vitest-environment jsdom
/**
 * Testy interfejsu: renderują całą aplikację w jsdom i klikają jak użytkownik.
 * Mapa i animacje działają na atrapach geometrii SVG (src/test/domSetup.ts).
 */
import '../../test/domSetup';
import { act, cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from '../../App';
import { ErrorBoundary } from '../layout/ErrorBoundary';
import { getTicket, getVariant, useHelpdesk } from '../../state/helpdeskStore';
import { useHistory } from '../../state/historyStore';
import { useLevels } from '../../state/levels';
import { useShift } from '../../state/shiftStore';
import { useUi } from '../../state/uiStore';
import { useTutorial } from '../helpdesk/Tutorial';

// Panele Help Desku ładują się leniwie; na wolniejszej maszynie (CI) pierwszy import trwa ponad sekundę
configure({ asyncUtilTimeout: 5000 });

beforeEach(() => {
  localStorage.clear();
  useUi.setState({ lang: 'pl', welcomeOpen: false });
  useLevels.setState({ unlockAll: false });
  useShift.getState().close();
  useTutorial.getState().stop();
  useHelpdesk.setState({ solved: {}, best: {}, guided: false });
  useHelpdesk.getState().exit();
});
afterEach(() => cleanup());

const openHelpDesk = () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: /Help Desk/ }));
};

/** Narzędzia Help Desku ładują się leniwie – czekamy, aż terminal będzie w drzewie. */
const consoleReady = () => waitFor(() => expect(document.getElementById('term-input')).toBeTruthy());

const type = (line: string) => {
  const input = document.getElementById('term-input') as HTMLInputElement;
  fireEvent.change(input, { target: { value: line } });
  fireEvent.keyDown(input, { key: 'Enter' });
};

describe('UI – katalog i poziomy', () => {
  it('na start odblokowany jest tylko poziom 1, przełącznik „Wszystkie poziomy” zdejmuje kłódki', async () => {
    openHelpDesk();
    expect(await screen.findByText(/Poziom 1 · podstawy/)).toBeTruthy();
    expect(screen.getAllByText('zablokowany').length).toBe(2);
    const locked = screen.getByText('„Relacja zaufania… nie powiodła się”').closest('button')!;
    expect(locked.hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByLabelText(/Wszystkie poziomy/));
    // Na wolniejszej maszynie (CI) przerysowanie po leniwym załadowaniu panelu może przyjść chwilę później
    await waitFor(() => expect(screen.queryAllByText('zablokowany').length).toBe(0));
    expect(screen.getByText('„Relacja zaufania… nie powiodła się”').closest('button')!.hasAttribute('disabled')).toBe(false);
  });

  it('pasek postępu pokazuje liczbę rozwiązanych zgłoszeń z poziomu 1', async () => {
    useHelpdesk.setState({ solved: { 'account-locked': 1, 'mouse-dead': 2 } });
    openHelpDesk();
    expect(await screen.findByText(/żeby odblokować kolejny: 2\/5/)).toBeTruthy();
  });
});

describe('UI – praca nad zgłoszeniem', () => {
  it('naprawa przed diagnozą jest blokowana, po diagnozie terminal naprawia konto', async () => {
    openHelpDesk();
    act(() => useHelpdesk.getState().openTicket('account-locked', 'lockout', 0, 'pnowak'));
    expect(await screen.findByText('Konto zablokowane')).toBeTruthy();
    await consoleReady();

    type('Unlock-ADAccount pnowak');
    expect(screen.getAllByText(/Jeszcze nic nie zmieniono: najpierw zapisz diagnozę/).length).toBeGreaterThan(0);
    expect(useHelpdesk.getState().diagNudge).toBe(1); // panel „Diagnoza” miga
    // Ostrzeżenie stoi przed objaśnieniem polecenia, a nie gdzieś pod nim
    const lines = useHelpdesk.getState().term.at(-1)!.lines.map((l) => l.text);
    const warn = lines.findIndex((l) => l.startsWith('⚠'));
    const info = lines.findIndex((l) => l.startsWith('ℹ'));
    expect(warn).toBeGreaterThanOrEqual(0);
    if (info >= 0) expect(warn).toBeLessThan(info);
    expect(useHelpdesk.getState().phase).toBe('diagnosing');

    fireEvent.click(screen.getByLabelText(/zablokował konto/));
    fireEvent.click(screen.getByRole('button', { name: 'Zapisz diagnozę' }));
    act(() => useHelpdesk.getState().verifyIdentity());
    type('Unlock-ADAccount pnowak');
    // Bez werdyktu na gorąco: zmiana jest zrobiona, a czy pomogła – mówi użytkownik
    expect(useHelpdesk.getState().phase).toBe('diagnosing');
    expect(useHelpdesk.getState().term.at(-1)!.lines.some((l) => /Czy pomogła\?/.test(l.text))).toBe(true);
    act(() => useHelpdesk.getState().greet(0));
    fireEvent.click(screen.getByRole('button', { name: /Poproś, żeby spróbował/ }));
    expect(useHelpdesk.getState().phase).toBe('verifying');
  });

  it('po rozwiązaniu zgłoszenia ze sprawdzeniami „Wróć do kolejki” wraca do listy (bez czarnego ekranu)', async () => {
    openHelpDesk();
    fireEvent.click(await screen.findByRole('button', { name: /^Nauka/ }));
    // Zgłoszenie „przy biurku” ze sprawdzeniami (to one zostawały w stanie po powrocie do kolejki)
    act(() => useShift.setState((s) => ({ queue: s.queue.map((x, i) => (i === 0 ? { ...x, ticketId: 'mouse-dead', variantId: 'battery', castTo: undefined } : x)) })));
    const q = useShift.getState().queue[0];
    act(() => {
      useShift.getState().setCurrent(q.uid);
      useHelpdesk.getState().openTicket(q.ticketId, q.variantId, 0, q.castTo);
    });
    await consoleReady();
    act(() => {
      const hd = useHelpdesk.getState();
      const t = getTicket(hd.ticketId)!;
      const v = getVariant(t, hd.variantId)!;
      for (const c of (t.checks ?? []).slice(0, 2)) useHelpdesk.getState().check(c.id);
      useHelpdesk.getState().verifyIdentity();
      useHelpdesk.getState().applyFix(v.correctFix);
      if (useHelpdesk.getState().phase === 'verifying') useHelpdesk.getState().finishVerification();
    });
    // Przed zakończeniem rozmowy przycisk nie wychodzi, tylko pokazuje, czego brakuje (i jest X)
    expect(await screen.findByText(/wybierz u góry, jak kończysz rozmowę/)).toBeTruthy();
    expect(screen.getAllByLabelText(/wybierz u góry, jak kończysz rozmowę/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: /Wróć do kolejki/ }));
    expect(useHelpdesk.getState().phase).toBe('summary');
    act(() => useHelpdesk.getState().closeCall(0));
    expect(useHelpdesk.getState().checked.length).toBeGreaterThan(0);
    // Po zakończeniu rozmowy wychodzi i przycisk na dole, i X u góry
    const [xBtn, bottomBtn] = await screen.findAllByRole('button', { name: /Wróć do kolejki/ });
    expect(xBtn && bottomBtn).toBeTruthy();
    fireEvent.click(bottomBtn);
    expect(useHelpdesk.getState().phase).toBe('inbox');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(await screen.findByRole('button', { name: /Zakończ dzień|Zakończ naukę/ })).toBeTruthy();
  });

  it('przewodnik: najpierw plan z kart (pułapki są wytykane), potem kroki odhaczają się same, a diagnoza czeka na sprawdzenie', async () => {
    useHelpdesk.setState({ guided: true });
    openHelpDesk();
    act(() => useHelpdesk.getState().openTicket('account-locked', 'lockout', 0, 'pnowak'));
    expect(await screen.findByText('Plan działania')).toBeTruthy();
    await consoleReady();
    // Dopóki plan nie jest ułożony, nie ma diagnozy ani gotowych napraw
    expect(screen.queryByText('Diagnoza')).toBeNull();
    // Zły plan: od razu naprawa (pułapka „Zresetuj hasło”) i nic więcej
    fireEvent.click(screen.getByRole('button', { name: 'Zresetuj hasło' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sprawdź plan' }));
    expect(await screen.findByText('Do poprawy')).toBeTruthy();
    expect(screen.getByText(/„Zresetuj hasło” –/)).toBeTruthy();
    expect(screen.getByText(/Brakuje kroków/)).toBeTruthy();
    // Wzorcowy plan, potem akceptacja
    fireEvent.click(screen.getByRole('button', { name: /Pokaż wzorcowy plan/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Sprawdź plan' }));
    expect(await screen.findByText('Twój plan – wykonuj po kolei')).toBeTruthy();
    expect(useHelpdesk.getState().plan.status).toBe('accepted');
    // Diagnoza zablokowana, dopóki nic nie sprawdzono; gotowej listy napraw nie ma
    expect(screen.getByText(/Najpierw sprawdź, co się dzieje/)).toBeTruthy();
    expect(screen.queryByText(/Pokaż gotowe opcje/)).toBeNull();
    // Podpowiedzi stopniowane: po co → gdzie → jak dokładnie
    const step = screen.getByText(/Wyszukaj zablokowane konta w AD/).closest('li')!;
    fireEvent.click(within(step).getByRole('button', { name: /Po co\?/ }));
    fireEvent.click(within(step).getByRole('button', { name: /Gdzie\?/ }));
    fireEvent.click(within(step).getByRole('button', { name: /Jak dokładnie\?/ }));
    expect(within(step).getByText('Search-ADAccount -LockedOut')).toBeTruthy();
    type('Search-ADAccount -LockedOut');
    type('Get-ADUser pnowak -Properties *');
    expect(await screen.findByText('2/7')).toBeTruthy();
    // Po dwóch sprawdzeniach można wybrać przyczynę
    expect(screen.queryByText(/Najpierw sprawdź, co się dzieje/)).toBeNull();
    expect(screen.getByLabelText(/zablokował konto/)).toBeTruthy();
  });

  it('konsola AD: wejście do OU, właściwości konta → „Odblokuj konto”, a w GPMC zmiana ustawienia GPO zostaje w domenie', async () => {
    openHelpDesk();
    act(() => {
      useHelpdesk.getState().openTicket('account-locked', 'lockout', 0, 'pnowak');
      useHelpdesk.getState().setDiagnosis('v:lockout');
      useHelpdesk.getState().verifyIdentity();
      useHelpdesk.getState().setConsoleTab('aduc');
    });
    const console = await screen.findByRole('region', { name: 'Użytkownicy i komputery Active Directory' });
    // Na start widać domenę – trzeba wejść do jednostki „Biuro”
    expect(within(console).queryByText('Piotr Nowak')).toBeNull();
    fireEvent.click(within(console).getByRole('treeitem', { name: /Biuro/ }));
    const row = within(console).getByText('Piotr Nowak').closest('tr')!;
    expect(within(row).getByText('zablokowane')).toBeTruthy();
    // Prawy przycisk: menu czynności
    fireEvent.contextMenu(row);
    expect(within(console).getByRole('menuitem', { name: /Resetuj hasło/ })).toBeTruthy();
    fireEvent.click(within(console).getByRole('menuitem', { name: /Właściwości/ }));
    const props = within(console).getByRole('dialog', { name: /Właściwości: Piotr Nowak/ });
    fireEvent.click(within(props).getByRole('tab', { name: 'Konto' }));
    fireEvent.click(within(props).getByLabelText(/Odblokuj konto/));
    fireEvent.click(within(props).getByRole('button', { name: 'OK' }));
    expect(useHelpdesk.getState().lastFeedback).toMatchObject({ fixId: 'unlock', ok: true });
    expect(within(console).getByRole('status').textContent).toMatch(/Czy pomogła/);

    // GPMC: wyłączenie blokady USB to zmiana dla całej firmy – zostaje w domenie
    fireEvent.click(within(console).getByRole('tab', { name: /Zasady grupy/ }));
    const gpmc = await screen.findByRole('region', { name: 'Zarządzanie zasadami grupy' });
    fireEvent.click(within(gpmc).getAllByRole('treeitem', { name: 'GPO_Blokada_USB' })[0]);
    fireEvent.click(within(gpmc).getByRole('button', { name: 'Edytuj…' }));
    const editor = within(gpmc).getByRole('dialog', { name: /Edytor zarządzania zasadami grupy – GPO_Blokada_USB/ });
    fireEvent.click(within(editor).getByRole('treeitem', { name: /Dostęp do magazynu wymiennego/ }));
    fireEvent.click(within(editor).getByText(/Wszystkie klasy magazynu wymiennego/));
    const pol = within(gpmc).getAllByRole('dialog').at(-1)!;
    fireEvent.click(within(pol).getByLabelText('Wyłączone'));
    fireEvent.click(within(pol).getByRole('button', { name: 'OK' }));
    expect(useHelpdesk.getState().sessionFaults).toContainEqual({ type: 'gpoSet', gpo: 'GPO_Blokada_USB', key: 'usbDeny', state: 'disabled' });
  });

  it('polecenie z objaśnieniem dopisuje wyjaśnienie po polsku', async () => {
    openHelpDesk();
    act(() => useHelpdesk.getState().openTicket('account-locked', 'lockout', 0, 'pnowak'));
    await screen.findByText('Konto zablokowane');
    await consoleReady();
    type('ipconfig');
    expect(screen.getAllByText(/^ℹ /).length).toBeGreaterThan(0);
  });

  it('terminal koloruje polecenie jak PowerShell, podpowiada na szaro, a strzałka w prawo ją przyjmuje', async () => {
    openHelpDesk();
    act(() => useHelpdesk.getState().openTicket('account-locked', 'lockout', 0, 'pnowak'));
    await screen.findByText('Konto zablokowane');
    await consoleReady();
    const input = document.getElementById('term-input') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'Get-ADUser pnowak -Properties' } });
    const span = (text: string) => screen.getAllByText(text).find((el) => el.tagName === 'SPAN' && el.closest('[aria-hidden]'))!;
    expect(span('Get-ADUser').style.color).toBe('rgb(249, 241, 165)'); // żółty
    expect(span('-Properties').style.color).toBe('rgb(118, 118, 118)'); // szary
    // Szara podpowiedź z listy i przyjęcie strzałką
    fireEvent.change(input, { target: { value: 'Search-ADAcc' } });
    const ghost = screen.getByTestId('term-ghost');
    expect(ghost.textContent!.length).toBeGreaterThan(0);
    input.setSelectionRange(input.value.length, input.value.length);
    fireEvent.keyDown(input, { key: 'ArrowRight' });
    expect(input.value).toBe('Search-ADAcc' + ghost.textContent);
    // Wpisane polecenie zostaje kolorowe w historii
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(screen.getAllByText('Search-ADAccount').some((el) => el.style.color === 'rgb(249, 241, 165)')).toBe(true));
  });

  it('zakładka Podgląd zdarzeń na pulpicie pokazuje błąd RAID na FS01', async () => {
    useLevels.setState({ unlockAll: true });
    openHelpDesk();
    act(() => useHelpdesk.getState().openTicket('fs01-slow', 'raid', 0));
    await screen.findByText(/Dysk K: strasznie wolny/);
    fireEvent.click(await screen.findByRole('tab', { name: /Pulpit/ }));
    fireEvent.click(screen.getByRole('button', { name: /Podgląd zdarzeń/ }));
    fireEvent.change(screen.getByLabelText('Komputer'), { target: { value: 'FS01' } });
    const row = screen.getByText('RAID Controller').closest('tr')!;
    fireEvent.click(row);
    expect(screen.getByText(/is now DEGRADED/)).toBeTruthy();
  });
});

describe('UI – narzędzia administracyjne na pulpicie', () => {
  it('kolejka wydruku: odznaczenie trybu offline naprawia zgłoszenie', async () => {
    useLevels.setState({ unlockAll: true });
    openHelpDesk();
    act(() => useHelpdesk.getState().openTicket('printer-queue', 'offline-mode', 0));
    await screen.findByText(/drukarka stoi/);
    act(() => useHelpdesk.getState().setDiagnosis('v:offline-mode'));
    fireEvent.click(await screen.findByRole('tab', { name: /Pulpit/ }));
    fireEvent.click(screen.getByRole('button', { name: /Drukarki i skanery/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Otwórz kolejkę' }));
    expect(screen.getAllByText('Faktura_FV_1203.pdf').length).toBe(3);
    fireEvent.click(screen.getByRole('button', { name: 'Drukarka' }));
    fireEvent.click(screen.getByRole('button', { name: /Użyj drukarki w trybie offline/ }));
    expect(useHelpdesk.getState().actionsDone).toContain('prn.online:PC-BIURO-01');
    expect(useHelpdesk.getState().fixedPending).toBe(true);
  });

  it('Uruchom → services.msc: zatrzymanie bufora wydruku zostaje w systemie', async () => {
    useLevels.setState({ unlockAll: true });
    openHelpDesk();
    act(() => useHelpdesk.getState().openTicket('printer-queue', 'stuck-job', 0));
    await screen.findByText(/drukarka stoi/);
    fireEvent.click(await screen.findByRole('tab', { name: /Pulpit/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    fireEvent.click(screen.getByRole('button', { name: /Uruchom…/ }));
    fireEvent.change(screen.getByLabelText('Otwórz:'), { target: { value: 'services.msc' } });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    fireEvent.click(screen.getByText('Bufor wydruku'));
    fireEvent.click(screen.getByRole('button', { name: 'Zatrzymaj usługę' }));
    expect(useHelpdesk.getState().sessionFaults).toContainEqual({ type: 'serviceStopped', device: 'PC-BIURO-01', service: 'Spooler' });
  });

  it('Połączenia sieciowe → klasyczne okno IPv4 przywraca adres z DHCP', async () => {
    useLevels.setState({ unlockAll: true });
    openHelpDesk();
    act(() => useHelpdesk.getState().openTicket('static-ip', undefined, 0));
    await screen.findByText(/Po wizycie serwisanta/);
    act(() => useHelpdesk.getState().setDiagnosis(`v:${useHelpdesk.getState().variantId}`));
    fireEvent.click(await screen.findByRole('tab', { name: /Pulpit/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    fireEvent.click(screen.getByRole('button', { name: /Połączenia sieciowe/ }));
    fireEvent.click(screen.getByRole('button', { name: /Ethernet/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Stan' }));
    fireEvent.click(screen.getByRole('button', { name: 'Szczegóły…' }));
    expect(screen.getByText('Protokół DHCP włączony').nextSibling?.textContent).toBe('Nie');
    fireEvent.click(screen.getByRole('button', { name: 'Właściwości' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Właściwości' }).at(-1)!);
    fireEvent.click(screen.getByLabelText(/Uzyskaj adres IP automatycznie/));
    fireEvent.click(screen.getByLabelText(/Uzyskaj adres serwera DNS automatycznie/));
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(useHelpdesk.getState().actionsDone).toContain('net.dhcp:PC-KSIEG-02');
  });
});

describe('UI – samouczek i język', () => {
  it('samouczek startuje i sam przechodzi dalej po powitaniu', async () => {
    openHelpDesk();
    fireEvent.click(await screen.findByRole('button', { name: /Samouczek/ }));
    const coach = await screen.findByRole('status', { name: '' });
    expect(within(coach).getByText(/1\/10/)).toBeTruthy();
    fireEvent.click(within(coach).getByRole('button', { name: 'Dalej' }));
    fireEvent.click(screen.getByText(/Dzień dobry, Help Desk/));
    expect(useTutorial.getState().step).toBe(2);
  });

  it('przełącznik EN tłumaczy interfejs', async () => {
    openHelpDesk();
    fireEvent.click(screen.getByRole('button', { name: /^en$/i }));
    expect(await screen.findByText(/Level 1 · basics/)).toBeTruthy();
  });
});

describe('UI – statystyki', () => {
  it('okno statystyk otwiera się z panelu dnia pracy', async () => {
    openHelpDesk();
    fireEvent.click(await screen.findByRole('button', { name: /Moje postępy/ }));
    expect(useHistory.getState().statsOpen).toBe(true);
  });

  it('wczytanie postępów z pliku JSON łączy je z obecnymi', async () => {
    openHelpDesk();
    fireEvent.click(await screen.findByRole('button', { name: /Moje postępy/ }));
    const file = new File([JSON.stringify({ app: 'network-visualizer', version: 1, solved: { 'mouse-dead': 1 }, best: {}, history: [], shifts: [] })], 'postepy.json', { type: 'application/json' });
    fireEvent.change(await screen.findByLabelText(/Wczytaj z pliku/), { target: { files: [file] } });
    expect(await screen.findByText(/Wczytano. Rozwiązane zgłoszenia: 1/)).toBeTruthy();
    expect(useHelpdesk.getState().solved['mouse-dead']).toBe(1);
  });

  it('obcy plik daje czytelny błąd', async () => {
    openHelpDesk();
    fireEvent.click(await screen.findByRole('button', { name: /Moje postępy/ }));
    const file = new File(['{"a":1}'], 'x.json', { type: 'application/json' });
    fireEvent.change(await screen.findByLabelText(/Wczytaj z pliku/), { target: { files: [file] } });
    expect(await screen.findByText(/To nie jest plik postępów/)).toBeTruthy();
  });
});

describe('UI – ekran powitalny', () => {
  it('pokazuje dwie drogi; „Zacznij dzień” otwiera Help Desk i zapamiętuje, że ekran był widziany', async () => {
    useUi.setState({ welcomeOpen: true });
    render(<App />);
    const dialog = screen.getByRole('dialog', { name: /Sieć małej firmy i dzień pracy na Help Desku/ });
    expect(within(dialog).getByRole('button', { name: /Pokaż mapę/ })).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: /Zacznij dzień/ }));
    expect(useHelpdesk.getState().active).toBe(true);
    expect(useUi.getState().welcomeOpen).toBe(false);
    expect(localStorage.getItem('welcome-seen')).toBe('1');
    expect(await screen.findByText(/Poziom 1 · podstawy/)).toBeTruthy();
  });

  it('logo w górnym pasku otwiera ekran ponownie, „Pokaż mapę” go zamyka', async () => {
    render(<App />);
    expect(screen.queryByRole('dialog', { name: /Sieć małej firmy/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Ekran startowy' }));
    fireEvent.click(await screen.findByRole('button', { name: /Pokaż mapę/ }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /Sieć małej firmy/ })).toBeNull());
  });
});

describe('UI – mapa poza firmą', () => {
  it('klik w chmurę Microsoft 365 otwiera panel z opisem i poleceniem do sprawdzenia', async () => {
    render(<App />);
    fireEvent.click(document.querySelector('[data-outside-id="M365"]')!);
    expect(await screen.findByText('Microsoft 365 – chmura')).toBeTruthy();
    expect(screen.getByText('Test-NetConnection outlook.office365.com -Port 443')).toBeTruthy();
  });
});

describe('UI – siatka bezpieczeństwa', () => {
  it('błąd w widoku pokazuje komunikat z przyciskami zamiast czarnego ekranu, „Wróć do listy” przywraca widok', async () => {
    let broken = true;
    const Boom = () => {
      if (broken) throw new Error('test');
      return <p>działa</p>;
    };
    const orig = console.error;
    console.error = () => {}; // React i tak wypisuje błąd – w teście go wyciszamy
    try {
      render(
        <ErrorBoundary>
          <Boom />
        </ErrorBoundary>,
      );
      expect(screen.getByRole('alert')).toBeTruthy();
      expect(screen.getByText('Ups, coś poszło nie tak')).toBeTruthy();
      broken = false;
      fireEvent.click(screen.getByRole('button', { name: 'Wróć do listy' }));
      expect(await screen.findByText('działa')).toBeTruthy();
    } finally {
      console.error = orig;
    }
  });
});
