import { useEffect, useEffectEvent, useRef } from 'react';
import type { NoteCall } from '../audio/diagnostics';
import { useDrillRecord } from '../audio/drillRecord';
import type { UserRiff } from '../store/db';
import type { Follow } from './follow';
import type { Pulse } from './keptPulse';
import { hearAt, type Laps } from './playhead';

/* What the riff drill heard and why it did or didn't count, for the diagnostics. */

const hundredth = (x: number) => Math.round(x * 100) / 100;

/** How the drill takes a note played at `slots` (NaN: no clock to place it by), as a row of the file. */
export function judged(f: Follow, midi: number, slots: number, laps: Laps): NoteCall {
  if (Number.isNaN(slots)) return { kind: 'note', midi, call: 'unplaced' };
  const [from, to] = laps.span;
  const lap = to - from;
  const inLap = (x: number) => from + (((x % lap) + lap) % lap);
  const pos = hundredth(inLap(slots));
  if (slots < -0.5 * laps.grain) return { kind: 'note', midi, pos: hundredth(from + slots), call: 'count-in' };
  const { follow, late } = hearAt(f, midi, slots, laps);
  const row = (call: NoteCall['call'], slot: number, off: number): NoteCall => ({ kind: 'note', midi, pos, call, slot, offMs: Math.round(off * laps.slotSec * 1000) });
  if (late !== undefined) return row('right', Math.round(inLap(slots - late)), late);
  const asked = follow.steps[follow.at]?.notes[0]?.idx ?? -1;
  const call = follow.marks[asked] === 'wrong' && follow.was[asked] === midi ? 'wrong' : 'ignored';
  // The nearest step that wants this pitch, round the loop's end too: how late or early the player was for it.
  const near = f.steps
    .filter((s) => s.notes.some((n) => n.midi === midi))
    .map((s) => ({ slot: s.t, off: ((((pos - s.t + lap / 2) % lap) + lap) % lap) - lap / 2 }))
    .sort((a, b) => Math.abs(a.off) - Math.abs(b.off))[0];
  return near ? row(call, near.slot, near.off) : { kind: 'note', midi, pos, call };
}

const LETTER = { heard: 'h', wrong: 'w', missed: 'm' } as const;
const marksOf = (f: Follow, marks: Follow['marks']) =>
  f.steps
    .map((s) => marks[s.notes[0]?.idx ?? -1])
    .map((m) => (m ? LETTER[m] : '-'))
    .join('');

type Drill = { running: boolean; over: boolean; run: number; follow: Follow; laps: Laps; pulse: Pulse; countIn: number };

/** Records the drill from Start to its result. Call the function it returns with every note heard, before the drill judges it. */
export function useRiffRecord(riff: UserRiff, { running, over, run, follow, laps, pulse, countIn }: Drill): (midi: number, slots: number) => void {
  const key = `${riff.id}|riff`;
  const record = useDrillRecord(key, run, over);
  const last = useRef(follow);

  // The values are those the run starts with; a change made by hand, the metronome's switch too, starts another one.
  const open = useEffectEvent(() => {
    const log = record.start(
      () => ({ kind: 'riff', targets: [], pool: [], capo: null, settings: { riff: riff.id, bpm: riff.bpm, slots: riff.slots, bar: riff.bar, grain: laps.grain } }),
      { key, epoch: run },
    );
    log.mark('run', `${follow.speed}%, slots ${laps.span.join('-')}, count ${countIn}, ${pulse === 'drums' ? 'drums' : `click ${pulse === 'off' ? 'off' : 'on'}`}`);
    log.mark('steps', follow.steps.map((s) => `${s.t}:${s.notes[0]?.midi}`).join(' '));
    return log;
  });
  // Every run of the line, and the pass it broke off. Declared before `last` moves on, so that pass is still in it.
  useEffect(() => {
    if (!running) return;
    const log = open();
    return () => {
      const f = last.current;
      if (Object.keys(f.marks).length) log.event({ kind: 'pass', n: f.passes + 1, speed: f.speed, marks: marksOf(f, f.marks), whole: false });
      log.mark('stop');
    };
  }, [running, run, pulse]);

  useEffect(() => {
    if (follow.passes > last.current.passes) record.log?.event({ kind: 'pass', n: follow.passes, speed: last.current.speed, marks: marksOf(follow, follow.prev), whole: true });
    last.current = follow;
  }, [follow, record]);

  return (midi, slots) => record.log?.event(judged(follow, midi, slots, laps));
}
