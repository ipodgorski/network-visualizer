/**
 * ============================================================================
 *  ROZMOWA Z UŻYTKOWNIKIEM – osobowości dzwoniących, pytania ogólne, ponaglenia
 * ============================================================================
 *  Każdy pracownik ma swoją „cierpliwość” na start i styl odpowiedzi.
 *  Pytania ogólne (restart, od kiedy, co Pana zdaniem…) zadaje się przy każdym zgłoszeniu –
 *  odpowiedzi bywają nieprecyzyjne albo mylące, tak jak w prawdziwej pracy.
 *  UPROSZCZENIE: rozmowa to wybór gotowych kwestii, nie wolny tekst.
 */
import type { LocalizedText, TicketCategory } from '../types';

const t = (pl: string, en: string): LocalizedText => ({ pl, en });

export type Temper = 'calm' | 'normal' | 'impatient';

export interface Persona {
  /** Pan / Pani – do zwrotów grzecznościowych. */
  female: boolean;
  temper: Temper;
  /** Jak dobrze zna się na komputerach (wpływa na odpowiedzi). */
  techSavvy: boolean;
}

export const PERSONAS: Record<string, Persona> = {
  jkowalska: { female: true, temper: 'normal', techSavvy: false },
  pnowak: { female: false, temper: 'calm', techSavvy: true },
  awisniewska: { female: true, temper: 'calm', techSavvy: false },
  mzielinski: { female: false, temper: 'impatient', techSavvy: false },
  kwojcik: { female: true, temper: 'impatient', techSavvy: false },
  tkaminska: { female: true, temper: 'calm', techSavvy: false },
  tlewandowski: { female: false, temper: 'calm', techSavvy: true },
  kdabrowski: { female: false, temper: 'calm', techSavvy: true },
  mszymanski: { female: false, temper: 'normal', techSavvy: true },
  awozniak: { female: true, temper: 'impatient', techSavvy: false },
  jkozlowski: { female: false, temper: 'normal', techSavvy: false },
  ejankowska: { female: true, temper: 'normal', techSavvy: false },
  gosc: { female: false, temper: 'impatient', techSavvy: false },
};

export const personaOf = (user: string): Persona => PERSONAS[user] ?? { female: false, temper: 'normal', techSavvy: false };

/** Cierpliwość na starcie rozmowy (0–100). Pilne sprawy = mniej cierpliwości. */
export function startPatience(user: string, priority: 'low' | 'medium' | 'high'): number {
  const base = { calm: 90, normal: 80, impatient: 65 }[personaOf(user).temper];
  return base - (priority === 'high' ? 10 : priority === 'medium' ? 5 : 0);
}

/** Ile cierpliwości kosztuje… */
export const PATIENCE = {
  ticketQuestion: 2,
  genericQuestion: 5,
  wrongFix: 15,
  /** …co 10 sekund pracy w trybie „Dzień pracy” (w trybie nauki czas nie działa). */
  perTenSeconds: 1,
};

export interface Choice {
  label: LocalizedText;
  /** Co odpowiada rozmówca. */
  reply: LocalizedText;
  /** Zmiana cierpliwości. */
  delta: number;
}

/** Powitanie – pierwsze wrażenie się liczy. */
export const GREETINGS: Choice[] = [
  {
    label: t('„Dzień dobry, Help Desk, tu Tomek. W czym mogę pomóc?”', '"Good morning, Help Desk, Tom speaking. How can I help?"'),
    reply: t('Dzień dobry, dobrze, że ktoś odebrał. Mam taki problem…', 'Good morning, glad someone picked up. I have this problem…'),
    delta: 5,
  },
  {
    label: t('„Help Desk, słucham.”', '"Help Desk."'),
    reply: t('Eee… dzień dobry. No więc mam problem.', 'Erm… hello. So, I have a problem.'),
    delta: 0,
  },
  {
    label: t('„Znowu coś nie działa?”', '"Something broken again?"'),
    reply: t('Słucham?! Dzwonię, bo naprawdę potrzebuję pomocy.', 'Excuse me?! I am calling because I really need help.'),
    delta: -15,
  },
];

/** Ponaglenia, gdy cierpliwość spada. */
export const NUDGES: LocalizedText[] = [
  t('Długo to jeszcze potrwa? Za chwilę mam spotkanie.', 'Will this take much longer? I have a meeting soon.'),
  t('Halo? Jest Pan tam jeszcze? Nic się nie dzieje…', 'Hello? Are you still there? Nothing is happening…'),
];

export const NUDGE_REPLIES: Choice[] = [
  {
    label: t('„Rozumiem, że to pilne. Właśnie sprawdzam ustawienia komputera, odezwę się za 2 minuty.”', '"I understand it is urgent. I am checking the computer settings right now, I will update you in 2 minutes."'),
    reply: t('Dobrze, dziękuję, że Pan mówi, co się dzieje.', 'OK, thank you for telling me what is going on.'),
    delta: 15,
  },
  {
    label: t('„Proszę czekać.”', '"Please hold."'),
    reply: t('…No dobrze.', '…Fine.'),
    delta: 2,
  },
  {
    label: t('„Szybciej się nie da, takie są procedury.”', '"It cannot go faster, those are the rules."'),
    reply: t('Super. Napiszę do kierownika.', 'Great. I will write to the manager.'),
    delta: -15,
  },
];

/** Reakcja na błędną naprawę. */
/** Prośba technika o sprawdzenie po zmianie. */
export const ASK_TEST: LocalizedText = t('Zrobiłem zmianę. Czy może Pan/Pani teraz spróbować jeszcze raz?', 'I made a change. Could you please try again now?');
/** Odpowiedź, gdy naprawa zadziałała. */
export const IT_WORKS: LocalizedText = t('O, teraz działa! Dziękuję.', 'Oh, it works now! Thank you.');

export const STILL_BROKEN: LocalizedText[] = [
  t('Nadal nie działa…', 'It still does not work…'),
  t('Hmm, nic się nie zmieniło.', 'Hmm, nothing changed.'),
  t('Dalej to samo! Na pewno Pan wie, co robi?', 'Still the same! Are you sure you know what you are doing?'),
];

/** Pytania ogólne, dostępne przy każdym zgłoszeniu. */
export interface GenericQuestion {
  id: string;
  q: LocalizedText;
  answer: (p: Persona, category: TicketCategory) => LocalizedText;
}

/** „Teoria” użytkownika o przyczynie – zwykle chybiona. Uczy, żeby sprawdzać samemu. */
const GUESS: Record<TicketCategory, LocalizedText> = {
  ad: t('Pewnie ktoś mi zmienił hasło. Albo to przez aktualizację?', 'Someone probably changed my password. Or was it an update?'),
  network: t('Chyba internet padł w całej firmie. Albo to przez burzę wczoraj.', 'I think the internet is down for the whole company. Or it is the storm yesterday.'),
  hardware: t('Ten komputer jest już stary, chyba się zepsuł. Dostanę nowy?', 'This PC is old, I think it broke. Can I get a new one?'),
  printer: t('To na pewno te sterowniki, zawsze z nimi problem.', 'It must be the drivers, they are always a problem.'),
  software: t('Może mam wirusa?', 'Maybe I have a virus?'),
  security: t('Mam nadzieję, że to nic takiego… mail wyglądał normalnie.', 'I hope it is nothing… the email looked normal.'),
  m365: t('Pewnie Microsoft znowu ma awarię.', 'Microsoft is probably down again.'),
  remote: t('Chyba firmowy serwer nie działa, bo w domu internet mam.', 'The company server must be down, my home internet works.'),
};

export const GENERIC_QUESTIONS: GenericQuestion[] = [
  {
    id: 'since',
    q: t('Od kiedy występuje problem?', 'Since when has this been happening?'),
    answer: (p) => (p.techSavvy ? t('Od dziś rano, około 8:15. Wczoraj wieczorem wszystko działało.', 'Since this morning, around 8:15. Everything worked last night.') : t('No… od jakiegoś czasu. Dziś na pewno.', 'Well… for a while. Today for sure.')),
  },
  {
    id: 'restart',
    q: t('Czy próbowano ponownie uruchomić komputer?', 'Have you tried restarting the computer?'),
    answer: (p, c) =>
      c === 'hardware'
        ? t('Restart? Ale ja nawet nie mam obrazu / to w ogóle nie reaguje.', 'Restart? I cannot even see anything / it does not react at all.')
        : p.temper === 'impatient'
          ? t('Tak, tak, oczywiście. (W tle słychać, że raczej nie…)', 'Yes, yes, of course. (It sounds like probably not…)')
          : t('Tak, raz. Nic to nie dało.', 'Yes, once. It did not help.'),
  },
  {
    id: 'guess',
    q: t('Co według Pana/Pani może być przyczyną?', 'What do you think might be the cause?'),
    answer: (p, c) => (p.techSavvy && c !== 'security' ? t('Nie wiem, nic nie ruszałem. Dlatego dzwonię.', 'No idea, I did not touch anything. That is why I am calling.') : GUESS[c]),
  },
  {
    id: 'error',
    q: t('Czy pojawia się jakiś komunikat o błędzie? Może Pan/Pani zrobić zrzut ekranu?', 'Is there an error message? Can you take a screenshot?'),
    answer: (p) => (p.techSavvy ? t('Wszystko jest w zgłoszeniu, przepisałem dokładnie.', 'It is all in the ticket, I copied it exactly.') : t('Coś tam było… zamknęłam/zamknąłem to okienko. Jak się robi zrzut ekranu?', 'There was something… I closed that window. How do I take a screenshot?')),
  },
];

/** Zakończenie rozmowy po naprawie. */
export const CLOSINGS: Choice[] = [
  {
    label: t('„Proszę sprawdzić, czy wszystko działa. Zamykam zgłoszenie – w razie czego proszę dzwonić.”', '"Please check that everything works. I am closing the ticket – call again if needed."'),
    reply: t('Działa! Dziękuję bardzo, miłego dnia!', 'It works! Thank you very much, have a nice day!'),
    delta: 10,
  },
  {
    label: t('Zamknij zgłoszenie bez informowania użytkownika', 'Close the ticket without telling the user'),
    reply: t('(Godzinę później) Halo, czy ktoś się tym zajmuje?', '(An hour later) Hello, is anyone working on this?'),
    delta: -20,
  },
];

/** Zadowolenie 1–5 gwiazdek z cierpliwości. */
export const satisfactionStars = (patience: number) => (patience >= 90 ? 5 : patience >= 75 ? 4 : patience >= 55 ? 3 : patience >= 35 ? 2 : 1);

/** Pan/Pani w treści (pytania ogólne mają „Pana/Pani” – zamieniamy na właściwą formę). */
export function politeForm(text: string, p: Persona): string {
  return text
    .replace(/Pana\/Pani/g, p.female ? 'Pani' : 'Pana')
    .replace(/Pan\/Pani/g, p.female ? 'Pani' : 'Pan')
    .replace(/zamknęłam\/zamknąłem/g, p.female ? 'zamknęłam' : 'zamknąłem');
}
