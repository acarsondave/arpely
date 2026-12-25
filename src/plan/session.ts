import type { Task } from '../store/model';

/**
 * What Today hands to Practice: which tasks, in order, and how the session was started. Kept for
 * the tab's lifetime so a reload on /app/practice still has it.
 */
export type SessionPlan = {
  mode: 'coached' | 'quick' | 'task';
  routineId: string;
  routineName: string;
  tasks: Task[];
  /** Quick only: the whole routine as it was at the start. The rail draws all of it (see `railView`). */
  routine?: Task[];
  /** Any drill: a task outside the routine. It counts the day as practised (store/freeDrills.ts) but ticks nothing and keeps no score. */
  free?: boolean;
  /** Any drill's interval ear setup (read back through asEarConfig). */
  ear?: { answer: string; intervals: string[]; ways: string[] };
  /** A Scales task's setup (read back through asScaleConfig). */
  scales?: { scale: string; key: string; position: number; up: boolean; down: boolean; click: boolean };
  /** A Spider task's setup (read back through asSpiderConfig). */
  spider?: { fret: number; bpm: number; click: boolean; ramp: boolean };
  createdAt: number;
};

const KEY = 'arpely.session';

/**
 * Reads a value this tab kept in session storage. Reading can throw (site data blocked) or find an
 * older shape; either is logged and reads as nothing kept, so Practice opens with no session
 * instead of crashing to a blank page. With site data blocked, the library can't open either,
 * and the screen says so.
 */
export function readStored<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch (err) {
    console.error(`Session storage ${key} could not be read.`, err);
    return null;
  }
}

export function removeStored(key: string) {
  try {
    sessionStorage.removeItem(key);
  } catch (err) {
    console.error(`Session storage ${key} could not be cleared.`, err);
  }
}

/** The plan as it was handed over. Practice reads it first, so starting a session never depends on storage. */
let handed: SessionPlan | null = null;

export function setSessionPlan(plan: SessionPlan) {
  handed = plan;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(plan));
  } catch (err) {
    // Session storage can be refused (blocked site data, quota). The session still starts from
    // `handed`; only a reload on Practice loses it, and opens it with no session.
    console.warn('The session plan could not be kept for a reload.', err);
  }
}

/** The plan Today handed over, or null when there is none (a reload in a new tab, a direct visit). */
export function getSessionPlan(): SessionPlan | null {
  if (handed) return handed;
  const plan = readStored<SessionPlan>(KEY);
  return plan && Array.isArray(plan.tasks) ? plan : null;
}

export function clearSessionPlan() {
  handed = null;
  removeStored(KEY);
}
