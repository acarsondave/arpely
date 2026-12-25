/** A Daily Fret account document in the shape the old app wrote (synthetic; no real practice). */
export const doc = {
  updatedAt: 1_790_000_000_000,
  activeRoutineId: 'r1',
  quickPaths: { r1: ['p:G>C', 'six'], gone: ['x'] },
  drillKeyAliases: { perfect: 'pool:G' },
  routines: [
    {
      id: 'r1',
      name: 'Module 6',
      chords: ['G', 'C', 'Bb'],
      tasks: [
        { id: 'spider', title: 'Spider', duration: '3' },
        { id: 'perfect', title: 'G Chord Perfect', drill: { kind: 'chord-trainer', chords: ['G'], durationSec: 120 } },
        { id: 'p:G>C', title: 'Changes · G ↔ C', group: { id: 'p', title: 'Changes' }, drill: { kind: 'one-minute-changes', chords: ['G', 'C'], pairs: [{ from: 'G', to: 'C' }], durationSec: 60 } },
        { id: 'six', title: '6/8 Strumming', drill: { kind: 'strum-pattern', bpm: 110, durationSec: 120, patterns: ['68.D-D-D-D-D-D-', '68.D--UD-D--UD-'] } },
        { id: 'song', title: 'Song: Fade Into You', drill: { kind: 'song', songId: 'fade-into-you' } },
      ],
    },
  ],
  dailyLogs: {
    '2026-07-01': { date: '2026-07-01', completedTaskIds: ['spider', 'p:G>C', 'retired'], drillResults: { 'pair:C|G': 30 }, feedback: 'Buzzing on C' },
    '2026-07-02': {
      date: '2026-07-02',
      completedTaskIds: ['p:G>C', 'perfect', 'spider', 'six'],
      drillResults: { 'pair:C|G': 45, 'pool:G': 9 },
      taskRecords: { spider: { at: 1_782_000_000_000, seconds: 251, evidence: 'timed' }, six: { at: 1_782_000_000_000, seconds: 100 } },
    },
    '2026-07-03': { date: '2026-07-03', completedTaskIds: [] },
  },
};
export const archive = [{ id: 'v1', data: { routineId: 'r1', archivedAt: 1_780_000_000_000, reason: 'deleted', snapshot: { id: 'r1', name: 'Old', chords: ['A'], tasks: [{ id: 'retired', title: 'Retired drill', duration: '5 mins' }] } } }];
