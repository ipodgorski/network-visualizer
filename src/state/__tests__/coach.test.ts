/**
 * Przewodnik w każdym zgłoszeniu: robimy dokładnie to, co każe, i sprawdzamy, że nie utyka,
 * że podane polecenia istnieją, są objaśnione i naprawdę naprawiają problem.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { tickets } from '../../data/tickets';
import { planProgress } from '../../components/helpdesk/PlanPanel';
import { coachStep, explainParts, linesNow, lookFor } from '../../engine/coach';
import { sameAction } from '../../engine/actions';
import { buildPlan, cardDone } from '../../engine/plan';
import { getTicket, getVariant, scoreBreakdown, terminalOf, useHelpdesk } from '../helpdeskStore';

const hd = () => useHelpdesk.getState();
const all = tickets.flatMap((t) => t.variants.map((v) => [`${t.id}/${v.id}`, t.id, v.id] as const));
const BAD = /not recognized|Invalid input|unrecognized|Usage:|Użycie:|Cannot validate|Cannot find any service|Could not resolve|Supported:|not valid/i;

beforeEach(() => hd().exit());

describe('przewodnik – wykonanie krok po kroku', () => {
  it.each(all)('%s', (_, id, vid) => {
    hd().openTicket(id, vid);
    const t = getTicket(id)!;
    const v = getVariant(t, vid)!;
    const plan = buildPlan(t, v);
    const fix = t.fixes.find((f) => f.id === v.correctFix)!;
    for (const card of plan.expected) {
      if (cardDone(card, planProgress(hd()))) continue;
      const step = coachStep(card, plan, t, v, terminalOf(t).user);
      // Każdy krok mówi, co zrobić
      expect(step.lines.length + (step.clicks ? 1 : 0), `${card.kind}: ${card.text.pl}`).toBeGreaterThan(0);
      for (const line of linesNow(step, hd().session)) {
        const n = hd().term.length;
        hd().run(line);
        const out = hd().term.slice(n).flatMap((e) => e.lines).map((l) => l.text).join('\n');
        expect(out, line).not.toMatch(BAD);
        expect(explainParts(line).length, `objaśnienie: ${line}`).toBeGreaterThan(0);
        if (card.kind === 'check') expect(lookFor(line), `na co patrzeć: ${line}`).toBeTruthy();
      }
      if (!step.lines.length || card.kind === 'act') {
        if (card.kind === 'ask' || (card.kind === 'check' && card.tool === 'chat')) {
          if (card.ref?.q !== undefined) hd().ask(card.ref.q);
          else if (t.questions?.length) hd().ask(0);
          else hd().askGeneric('others');
        } else if (card.kind === 'check') {
          if (card.ref?.c) hd().check(card.ref.c);
          else if (card.tool === 'portal' || card.tool === 'desktop') hd().setConsoleTab(card.tool);
          else hd().ask(0);
        } else if (card.kind === 'identity') hd().verifyIdentity();
        else if (card.kind === 'diagnose') hd().setDiagnosis(`v:${v.id}`);
        else if (card.kind === 'act') {
          if (fix.id === 'escalate') hd().tryFix(`escalate:${fix.escalateTo}`);
          else if (!fix.actions?.length || fix.via === 'desk' || fix.via === 'rack') hd().tryFix(fix.id);
          // Resztę naprawy robi się w okienkach (portal, GPMC); to, co mają polecenia, musiało już zadziałać
          else for (const a of fix.actions[0]) if (!hd().actionsDone.some((d) => sameAction(a, d))) {
            expect(step.clicks, `brak drogi dla ${a}`).toBeTruthy();
            expect(step.lines.length && /^(svc|net|sw|ad|gpo\.link|pc\.(kill|movevideos|repairtrust|ntp|time)|prn\.cancel)/.test(a), `polecenia nie zrobiły ${a}`).toBeFalsy();
            hd().doAction(a.replace(':*', ':Microsoft 365 Business Standard'));
          }
        } else if (card.kind === 'verify') hd().askToTest();
        else if (card.kind === 'note') hd().setNote('Objaw: nie działa logowanie do komputera\nCo sprawdziłem: stan konta oraz sieć\nPrzyczyna: konto było zablokowane\nRozwiązanie: odblokowano konto użytkownika');
      }
      expect(cardDone(card, planProgress(hd())), `nieodhaczony krok ${card.kind}: ${card.text.pl}`).toBe(true);
    }
    expect(hd().phase).not.toBe('diagnosing');
    // Kto idzie za przewodnikiem, nie traci punktów
    expect(scoreBreakdown(hd(), v.idealPath.length).items.filter((i) => i.key !== 'note')).toEqual([]);
  });
});

describe('przewodnik – objaśnienia', () => {
  it('rozkłada polecenie na części, a wartość pokazuje razem z parametrem', () => {
    const parts = explainParts('Get-Service DHCPServer -ComputerName DC01 | Start-Service').map((p) => p.text);
    expect(parts).toEqual(['Get-Service', 'DHCPServer', '-ComputerName DC01', '|', 'Start-Service']);
  });
  it('każe wejść na przełącznik albo z niego wyjść, gdy trzeba', () => {
    const ps = { lines: ['ipconfig'] };
    const ios = { ssh: 'SW-CORE', lines: ['show vlan brief'] };
    expect(linesNow(ps, { mapped: {} })).toEqual(['ipconfig']);
    expect(linesNow(ps, { mapped: {}, ssh: 'SW-CORE' })).toEqual(['exit', 'ipconfig']);
    expect(linesNow(ios, { mapped: {} })).toEqual(['ssh SW-CORE', 'show vlan brief']);
    expect(linesNow(ios, { mapped: {}, ssh: 'SW-CORE' })).toEqual(['show vlan brief']);
    expect(linesNow(ps, { mapped: {}, ssh: 'SW-CORE', cfg: 'if' })).toEqual(['end', 'exit', 'ipconfig']);
  });
});
