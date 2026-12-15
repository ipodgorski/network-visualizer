/**
 * Samouczek: prowadzi krok po kroku przez pierwsze zgłoszenie (zablokowane konto).
 * Kroki przechodzą same, gdy użytkownik wykona daną czynność.
 */
import { AnimatePresence, motion } from 'framer-motion';
import { GraduationCap, X } from 'lucide-react';
import { useEffect } from 'react';
import { create } from 'zustand';
import { useT } from '../../i18n/useT';
import { useHelpdesk } from '../../state/helpdeskStore';
import { useShift } from '../../state/shiftStore';
import type { LocalizedText } from '../../types';

type HD = ReturnType<typeof useHelpdesk.getState>;
const t = (pl: string, en: string): LocalizedText => ({ pl, en });

const STEPS: { text: LocalizedText; done?: (s: HD) => boolean }[] = [
  { text: t('Witaj! Razem rozwiążemy pierwsze zgłoszenie: Piotr Nowak nie może się zalogować. Przeczytaj treść zgłoszenia w panelu po lewej.', 'Welcome! Let\'s solve a first ticket together: Piotr Nowak cannot sign in. Read the ticket in the left panel.') },
  { text: t('Odbierz telefon: w panelu „Rozmowa” wybierz powitanie. Uprzejme powitanie podnosi cierpliwość rozmówcy.', 'Pick up the phone: choose a greeting in the "Call" panel. A polite greeting raises the caller\'s patience.'), done: (s) => s.greeted },
  { text: t('Zadaj pytanie o problem (pierwsza grupa pytań). Odpowiedzi to wskazówki.', 'Ask a question about the problem (the first group). The answers are clues.'), done: (s) => s.asked.length > 0 },
  { text: t('Sprawdź konto: na dole otwórz zakładkę „Konsola AD”, po lewej kliknij jednostkę „Biuro” i spójrz na kolumnę „Stan” przy Piotrze Nowaku. (Albo w terminalu: Get-ADUser pnowak -Properties *)', 'Check the account: open the "AD console" tab below, click the "Biuro" OU on the left and look at the "Status" column for Piotr Nowak. (Or in the terminal: Get-ADUser pnowak -Properties *)'), done: (s) => s.consoleTab === 'aduc' || s.commands.some((c) => /get-aduser|search-adaccount/i.test(c)) },
  { text: t('Zapisz diagnozę w panelu „Diagnoza”: co jest przyczyną? Bez diagnozy symulator nie pozwoli niczego zmienić.', 'Save your diagnosis in the "Diagnosis" panel: what is the cause? Without it the simulator will not let you change anything.'), done: (s) => !!s.diagnosis },
  { text: t('Odblokowanie konta to wrażliwa operacja. Kliknij „Zweryfikuj tożsamość” w panelu rozmowy.', 'Unlocking an account is sensitive. Click "Verify identity" in the call panel.'), done: (s) => s.identityVerified },
  { text: t('Napraw: w Konsoli AD kliknij dwukrotnie Piotra Nowaka, w zakładce „Konto” zaznacz „Odblokuj konto” i kliknij OK (albo w terminalu: Unlock-ADAccount pnowak).', 'Fix it: in the AD console double-click Piotr Nowak, on the "Account" tab tick "Unlock account" and click OK (or in the terminal: Unlock-ADAccount pnowak).'), done: (s) => s.tried.length > 0 || s.phase !== 'diagnosing' },
  { text: t('Symulator nie mówi od razu, czy zmiana była dobra – tak jak w prawdziwej pracy. Poproś Piotra, żeby spróbował się zalogować: w panelu „Rozmowa” kliknij „Poproś, żeby spróbował(a) teraz”.', 'The simulator does not say right away whether a change was right – just like real work. Ask Piotr to try signing in: in the "Call" panel click "Ask them to try now".'), done: (s) => s.phase !== 'diagnosing' },
  { text: t('Naprawione! Animacja na mapie pokazuje, jak teraz przebiega logowanie: tak sprawdzasz, czy naprawa działa. Kliknij „Pokaż podsumowanie” w panelu animacji.', 'Fixed! The animation on the map shows how sign-in works now: this is how you confirm the fix works. Click "Show summary" in the animation panel.'), done: (s) => s.phase === 'summary' },
  { text: t('Świetnie! Uzupełnij notatkę (Objaw / Co sprawdziłem / Przyczyna / Rozwiązanie) i zakończ rozmowę. Potem wybierz „Nauka” albo „Dzień pracy”.', 'Great! Complete the note (Symptom / What I checked / Cause / Solution) and end the call. Then choose "Learning" or "Work day".'), done: (s) => s.closing !== null },
];

interface TutorialState {
  step: number | null;
  start: () => void;
  next: () => void;
  stop: () => void;
}

export const useTutorial = create<TutorialState>((set, get) => ({
  step: null,
  start: () => {
    useShift.getState().close();
    useHelpdesk.getState().openTicket('account-locked', 'lockout', 0, 'pnowak');
    set({ step: 0 });
  },
  next: () => {
    const s = get().step;
    if (s === null) return;
    set({ step: s + 1 >= STEPS.length ? null : s + 1 });
  },
  stop: () => set({ step: null }),
}));

export function TutorialCoach() {
  const { lt, lang } = useT();
  const step = useTutorial((s) => s.step);
  const next = useTutorial((s) => s.next);
  const stop = useTutorial((s) => s.stop);
  const hd = useHelpdesk();
  const cur = step === null ? null : STEPS[step];

  // Krok wykonany → następny; wyjście z trybu Help Desk albo inne zgłoszenie kończy samouczek
  useEffect(() => {
    if (step === null) return;
    if (!hd.active || (hd.ticketId !== 'account-locked' && hd.phase !== 'inbox')) return stop();
    if (hd.phase === 'inbox' && step > 0) return stop();
    if (cur?.done?.(hd)) next();
  }, [hd, step, cur, next, stop]);

  const visible = !!cur;
  return (
    <AnimatePresence>
      {visible && (
        <motion.aside
          key={step}
          role="status"
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          className="fixed left-1/2 top-[4.5rem] z-[72] w-[min(30rem,calc(100vw-1.5rem))] -translate-x-1/2 rounded-2xl border border-emerald-400/50 bg-ink-900/97 p-3.5 shadow-2xl backdrop-blur"
        >
          <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-emerald-300">
            <GraduationCap size={14} /> {lang === 'en' ? 'Tutorial' : 'Samouczek'} · {step! + 1}/{STEPS.length}
            <button onClick={stop} aria-label={lang === 'en' ? 'Close tutorial' : 'Zamknij samouczek'} className="ml-auto text-slate-500 hover:text-white">
              <X size={14} />
            </button>
          </div>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-100">{lt(cur!.text)}</p>
          <div className="mt-2 flex items-center gap-2">
            <div className="h-1 flex-1 overflow-hidden rounded-full bg-ink-700">
              <div className="h-full bg-emerald-400 transition-all" style={{ width: `${((step! + 1) / STEPS.length) * 100}%` }} />
            </div>
            {!cur!.done && (
              <button onClick={next} className="rounded-lg bg-emerald-400 px-3 py-1 text-xs font-semibold text-ink-950">
                {lang === 'en' ? 'Next' : 'Dalej'}
              </button>
            )}
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
