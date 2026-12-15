/** Okna i paski nakładane na mapę w trybie Help Desk (podsumowania, statystyki, zegar dnia, telefony, samouczek). */
import { DaySummary, InterruptCall, ShiftTicker, StatsModal } from './ShiftUi';
import { SummaryModal } from './SummaryModal';
import { TutorialCoach } from './Tutorial';

export default function HelpdeskOverlays() {
  return (
    <>
      <SummaryModal />
      <DaySummary />
      <StatsModal />
      <ShiftTicker />
      <InterruptCall />
      <TutorialCoach />
    </>
  );
}
