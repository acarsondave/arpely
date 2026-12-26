import { describe, expect, it } from 'vitest';
import { patternOf } from '../audio/pattern';
import type { Routine, Task } from '../store/model';
import { validRecord, type SyncedStore } from './practiceFile';
import { fromLegacy, strumOf } from './legacy';
import { archive, doc } from './legacy.fixture';

describe('fromLegacy', () => {
  const { file, report } = fromLegacy(doc, archive, new Date(1_790_000_000_000));

  it('writes only records the import and sync accept', () => {
    for (const [store, records] of Object.entries(file.stores)) {
      for (const [key, v] of Object.entries(records ?? {})) expect(validRecord(store as SyncedStore, key, v), `${store}:${key}`).toBe(true);
    }
  });

  it('keeps every ticked task of every day, with its time and measured score', () => {
    expect(report).toMatchObject({ days: 2, marks: 8, routines: 1, versions: 1 });
    expect(file.stores.history?.v1).toMatchObject({ reason: 'delete', routineId: 'r1' });
    const d1 = file.stores.days?.['2026-07-01'] as { marks: Record<string, { seconds?: number; score?: { text: string; fill: number } }>; note?: string };
    expect(Object.keys(d1.marks).sort()).toEqual(['p:G>C', 'retired', 'spider']);
    expect(d1.marks.retired?.seconds).toBe(300);
    expect(d1.marks['p:G>C']?.score).toMatchObject({ text: '30/min', fill: 1 });
    expect(d1.note).toBe('Buzzing on C');
    const d2 = file.stores.days?.['2026-07-02'] as { marks: Record<string, { at: number; seconds?: number; score?: { text: string; fill: number } }> };
    expect(d2.marks.spider).toMatchObject({ at: 1_782_000_000_000, seconds: 251 });
    expect(d2.marks.perfect?.score?.text).toBe('9 clean');
    expect(d2.marks['p:G>C']?.score).toMatchObject({ text: '45/min', fill: 1 });
    // A ticked task now split into one task per pattern counts as all its parts done.
    expect(d2.marks['six:1']?.seconds).toBe(50);
    expect(d2.marks['six:2']).toBeDefined();
    expect(d2.marks.six).toBeUndefined();
  });

  it('maps tasks to one exercise each, and drops chords the detector lacks', () => {
    const r = file.stores.routines?.r1 as { chords: string[]; tasks: { id: string; drill: string; seconds: number; title: string; chords?: string[]; group?: string }[] };
    expect(r.chords).toEqual(['G', 'C']);
    expect(r.tasks.map((t) => [t.id, t.drill, t.seconds])).toEqual([
      ['spider', 'none', 180],
      ['perfect', 'trainer', 120],
      ['p:G>C', 'changes', 60],
      ['six:1', 'pattern', 60],
      ['six:2', 'pattern', 60],
      ['song', 'song', 120],
    ]);
    expect(r.tasks[2]).toMatchObject({ chords: ['G', 'C'], group: 'Changes' });
    expect(r.tasks[5]?.title).toBe('Fade Into You');
    expect(file.stores.prefs?.strumPatterns).toEqual([
      { name: '6/8 Strumming 1', strum: '68.DDDDDD' },
      { name: '6/8 Strumming 2', strum: '68.D--UD-D--UD-' },
    ]);
    expect(report.skipped).toEqual([]);
  });

  it('gives each strum task its own pattern, and makes one it can’t count a timer that says so', () => {
    const strums = (patterns: string[]) => {
      const task = { id: 's', title: 'Old faithful', description: 'Slow.', drill: { kind: 'strum-pattern', durationSec: 60, patterns } };
      const { file: f } = fromLegacy({ routines: [{ id: 'r', tasks: [task] }] }, []);
      return (f.stores.routines?.r as Routine).tasks;
    };
    // Named like a built-in, but not its strokes.
    expect(patternOf(strums(['D-DU-UD-'])[0] as Task).strokes.at(-1)).toBe('rest');
    const [one, two] = strums(['68.D--UD-D--UDU', 'D-DU-UD-D-DU-UDU']) as [Task, Task];
    expect(patternOf(one)).toMatchObject({ perClick: 2, group: 6, counts: ['1', '&', '2', '&', '3', '&', '4', '&', '5', '&', '6', '&'] });
    expect(two).toMatchObject({ drill: 'none', note: 'Timer only. Arpely can’t count this strum: D-DU-UD-D-DU-UDU\nSlow.' });
  });

  it('carries the active routine and Quick picks, and skips first-run setup', () => {
    expect(file.stores.meta).toMatchObject({ active: 'r1', quick: { r1: ['p:G>C', 'six:1', 'six:2'] }, knownChords: ['C', 'G'], onboarding: { status: 'completed' } });
  });
});

describe('strumOf', () => {
  it('reads 4/4 as written, and 6/8 by the click unless something sounds between clicks', () => {
    expect(strumOf('D-DU-UDU')).toBe('D-DU-UDU');
    expect(strumOf('68.D-DUDU')).toBe('68.D-DUDU');
    expect(strumOf('68.D-D-D---D-D-')).toBe('68.DDD-DD');
    expect(strumOf('68.D--UD-D--UD-')).toBe('68.D--UD-D--UD-');
    expect(strumOf('68.D--XX-D--UDU')).toBe('68.D--UD-D--UDU');
    expect(strumOf('DUDU')).toBeNull();
    expect(strumOf('16.D--UX--UD--UX--U')).toBeNull();
  });
});
