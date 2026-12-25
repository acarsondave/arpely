/* Reminder: the switch, then a big time and the seven day dots, then how to be told:
   a notification while the app runs, and a calendar event that reminds you with the browser closed. */
import { useRef, useState } from 'react';
import { downloadIcs, notifyPermission, saveReminder, useReminder, type NotifyPermission } from '../app/reminder';
import { storageSentence, type Reminder as R } from '../store/db';
import { Bell, CalendarPlus } from '../ui/icons';
import { ErrLine } from '../ui/ErrLine';
import { InfoTip } from '../ui/InfoTip';
import { useDesktop } from '../ui/media';
import { Switch } from '../ui/Switch';
import { Tile } from '../ui/Tile';
import { Group, Note, Row } from './rows';

const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const BELL = (
  <Tile hue="practice">
    <Bell size={19} weight="fill" />
  </Tile>
);

export function Reminder() {
  const r = useReminder();
  const desk = useDesktop();
  const [note, setNote] = useState('');
  const [hint, setHint] = useState(''); // neutral: the app can't see what the calendar did with the file
  const [perm, setPerm] = useState<NotifyPermission>(notifyPermission);
  // Each download keys a fresh node into the status region: the same text set again is no change a screen reader hears.
  const [downloads, setDownloads] = useState(0);
  const save = (next: R) => {
    setNote('');
    setHint('');
    saveReminder(next).catch((err: unknown) => setNote(storageSentence(err, 'The reminder')));
  };
  const noDays = !r.days.some(Boolean);

  const toggleNotify = async (on: boolean) => {
    if (!on) return save({ ...r, notify: false });
    let p = notifyPermission();
    if (p === 'default') {
      try {
        // Older Safari takes a callback and returns nothing; read the answer from the permission then.
        p = (await Notification.requestPermission()) ?? notifyPermission();
      } catch {
        setNote('Notifications didn’t turn on. Try again, or use the calendar.');
        return;
      }
    }
    setPerm(p);
    if (p === 'granted') save({ ...r, notify: true });
  };

  // The app can't see whether the calendar kept the event, so the row never claims it did and never
  // locks: adding again replaces the event (fixed UID), which is also how a changed schedule gets there.
  const addToCalendar = () => {
    setNote('');
    setHint('');
    try {
      downloadIcs(r);
      setHint('Calendar file downloaded. Open it to add.');
      setDownloads((n) => n + 1);
    } catch (err) {
      setNote(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <>
      <Group>
        <Row icon={BELL} title="Remind me" after={<Switch on={r.on} label="Remind me" onChange={(on) => save({ ...r, on })} />} />
      </Group>
      {r.on && (
        <>
          <div className={`mt-4 flex flex-col gap-4 rounded-card bg-cell card-edge ${desk ? 'px-6 py-5' : 'p-4'}`}>
            <TimeField time={r.time} desk={desk} onTime={(time) => save({ ...r, time })} />
            <div role="group" aria-label="Days" className="flex justify-between">
              {DAYS.map((d, i) => (
                <button
                  key={DAY_NAMES[i]}
                  type="button"
                  aria-pressed={r.days[i]}
                  aria-label={DAY_NAMES[i]}
                  onClick={() => save({ ...r, days: r.days.map((on, j) => (j === i ? !on : on)) })}
                  // At 320 seven 44px dots don't fit the card: the dots shrink, but each tap cell keeps the
                  // full height and its seventh of the width, so the target stays 44px tall with no gaps.
                  className="day-cell press grid min-h-11 min-w-0 flex-1 place-items-center px-0.5"
                >
                  <span className={`grid aspect-square w-full max-w-11 place-items-center rounded-full text-callout font-semibold ${r.days[i] ? 'bg-tint text-on-tint' : 'bg-cell2 text-label2'}`}>{d}</span>
                </button>
              ))}
            </div>
          </div>
          {noDays && <ErrLine className="mt-3">Choose at least one day</ErrLine>}
          <Group className="mt-4">
            {perm !== 'unsupported' && (
              <Row icon={BELL} title="Notifications" after={<Switch on={r.notify && perm === 'granted'} disabled={perm === 'denied'} label="Notifications" onChange={(on) => void toggleNotify(on)} />} />
            )}
            <div className="flex items-center">
              <div className="min-w-0 flex-1">
                <Row icon={<Tile hue="practice"><CalendarPlus size={19} weight="fill" /></Tile>} title="Add to calendar" onClick={noDays ? undefined : addToCalendar} />
              </div>
              <span className="pe-2">
                <InfoTip text="Downloads a repeating calendar event that reminds you even when the browser is closed. Changed the time? Add it again." />
              </span>
            </div>
          </Group>
          {perm === 'denied' && <ErrLine className="mt-3" tip="Allow notifications for this site in your browser settings, then come back. Calendar works without them.">Notifications blocked</ErrLine>}
        </>
      )}
      <Note>{note}</Note>
      <Note quiet>{hint && <span key={downloads}>{hint}</span>}</Note>
    </>
  );
}

/**
 * The big time is the real time field, not a button over a hidden one: each browser offers its own way in
 * (the wheel on iPhone, the clock on Android, typed hours and minutes or Chrome's list on a computer), where
 * the hidden field was reachable only through showPicker, which opens nothing in desktop Safari. While
 * focused it shows what is being typed, so clearing a segment to retype it isn't snapped back to the saved
 * time; each complete new time saves as it lands, and leaving the field shows the saved one again.
 */
function TimeField({ time, desk, onTime }: { time: string; desk: boolean; onTime: (time: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const wasFocused = useRef(false);
  return (
    <input
      type="time"
      step={60}
      aria-label="Reminder time"
      value={draft ?? time}
      onFocus={() => setDraft(time)}
      onBlur={() => setDraft(null)}
      // A mouse click also opens the browser's list where there is one (desktop Chrome hides it behind an
      // icon we don't draw), but only when the field wasn't already focused, so clicking a segment to retype
      // it doesn't pop the list. Touch is left to the browser, which opens its own wheel or clock.
      onPointerDown={(e) => (wasFocused.current = document.activeElement === e.currentTarget)}
      onClick={(e) => {
        if ((e.nativeEvent as PointerEvent).pointerType !== 'mouse' || wasFocused.current) return;
        try {
          e.currentTarget.showPicker();
        } catch {
          /* no picker here: the focused field takes typing */
        }
      }}
      onChange={(e) => {
        const v = e.target.value;
        setDraft(v);
        if (v && v !== time) onTime(v);
      }}
      className={`time-field hover-fill num block h-16 max-w-full cursor-pointer rounded-2xl leading-none font-bold tracking-tight ${desk ? 'time-start -mx-3 self-start px-3 text-5xl' : 'mx-auto px-5 text-[length:--spacing(11)]'}`}
    />
  );
}
