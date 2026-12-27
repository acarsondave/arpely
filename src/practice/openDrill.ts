import { navigate, ROUTES } from '../app/router';
import { clearRun } from '../plan/run';
import { setSessionPlan } from '../plan/session';
import { freeTaskId } from '../store/freeDrills';
import { drillOf, type DrillKind } from '../store/model';
import { hasSetup } from './setups';

/** Opens a drill picked from a list, outside the routine: its setup, or the drill itself when there is nothing to set up. */
export function openDrill(kind: DrillKind) {
  // `fromPicker` is Any drill's own mark: the setup's close button steps back to the list it was picked from.
  if (hasSetup(kind)) return navigate(`${ROUTES.drills.path}?d=${kind}`, { state: { fromPicker: true } });
  clearRun();
  setSessionPlan({ mode: 'task', routineId: '', routineName: 'Any drill', tasks: [{ id: freeTaskId(kind), title: drillOf(kind).label, drill: kind, seconds: 60, note: '' }], free: true, createdAt: Date.now() });
  navigate(ROUTES.practice.path);
}
