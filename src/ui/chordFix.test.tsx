// @vitest-environment happy-dom
import { expect, it } from 'vitest';
import { mount } from '../app/testDom';
import { DRILL_SHAPES, fretted, KNOWN_CHORDS } from '../store/chords';
import { Chord } from './Chord';
import { arrows, chordFix, type Point } from './chordFix';

type Name = keyof typeof DRILL_SHAPES;
const at = (s: number, fret: string): Point => [20 + 16 * s, fretted(fret) ? 36 + (+fret - 0.5) * 22 : 23]; // Chord.tsx's own spots
const pairs = (Object.keys(DRILL_SHAPES) as Name[]).flatMap((name) => KNOWN_CHORDS.flatMap((played) => (played === name ? [] : [[played, name] as const])));
const drawn = (played: Name, name: Name) => {
  const [asked, heard] = [DRILL_SHAPES[name], DRILL_SHAPES[played]];
  const fix = chordFix(asked, heard);
  const paths = arrows(asked[0], heard[0], fix, at);
  return { ...fix, paths, asked, heard };
};

// Am to G used to run finger 1's arrow behind the 3 and the 2.
it('takes every arrow round the dots it does not join, for every wrong chord a drill can hear', () => {
  expect(pairs.length).toBeGreaterThan(100);
  const least = pairs.map(([played, name]) => [`${played} to ${name}`, Math.min(9, ...drawn(played, name).paths.map((p) => p.gap))] as const);
  // `gap` is bare card beside the arrow's ink, head included. In these four there's no way round: the head grazes a neighbour.
  const grazes = ['C to D', 'D to Am', 'D to C', 'Am to D'];
  expect(least.filter(([, gap]) => gap < -0.1).map(([pair]) => pair).sort()).toEqual([...grazes].sort());
  expect(Math.min(...least.map(([, gap]) => gap))).toBeGreaterThan(-1);
  for (const pair of ['Am to G', 'D to A', 'E to D']) expect(Object.fromEntries(least)[pair]).toBeGreaterThan(0.9);
});

it('points every arrow at the place it goes to, however short the move', () => {
  const back = pairs.flatMap(([played, name]) => {
    const { paths, moves, asked } = drawn(played, name);
    return moves.flatMap(({ to }, i) => {
      const [, , cx = 0, cy = 0, x = 0, y = 0] = (paths[i]?.path.match(/-?[\d.]+(e-?\d+)?/g) ?? []).map(Number);
      const [tx, ty] = at(to, asked[0].charAt(to));
      return (x - cx) * (tx - x) + (y - cy) * (ty - y) > 0 ? [] : [`${played} to ${name}, finger ${asked[1][to]}`];
    });
  });
  expect(back).toEqual([]);
});

it("never covers another arrow's head", () => {
  const covered = pairs.flatMap(([played, name]) => {
    const { paths } = drawn(played, name);
    // Points between the sampled ones too: on a long arc those sit further apart than a head is wide.
    const fine = (on: readonly Point[]) => on.flatMap((p, i) => [0, 0.25, 0.5, 0.75].map((t): Point => { const q = on[i + 1] ?? p; return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; }));
    const hit = paths.some((a) => paths.some((b) => a !== b && [...fine(a.on), ...a.head].some(([x, y]) => b.head.some(([hx, hy]) => Math.hypot(x - hx, y - hy) < 2))));
    return hit ? [`${played} to ${name}`] : [];
  });
  expect(covered).toEqual([]);
});

it('moves a finger only to its own new place, once, and leaves the rest to lift', () => {
  for (const [played, name] of pairs) {
    const { moves, asked, heard } = drawn(played, name);
    const fingers = moves.map((m) => heard[1][m.from]);
    expect(fingers).toEqual(moves.map((m) => asked[1][m.to]));
    expect(new Set(fingers).size).toBe(fingers.length);
  }
  expect(drawn('Am', 'G').moves).toHaveLength(3);
  expect(drawn('F', 'C').moves).toEqual([{ from: 3, to: 2 }]); // the barre's 1 is already home, so it draws no arrow
  expect(drawn('Am', 'D').moves).toContainEqual({ from: 4, to: 3 }); // finger 1 takes over the fret 3 was holding
  for (const [played, name] of pairs) {
    const { moves, strays, asked, heard } = drawn(played, name);
    const lifts = strays.map((s) => heard[1].charAt(s)).filter((f) => f !== '-' && !moves.some((m) => heard[1][m.from] === f));
    const holds = (f: string) => [...asked[1]].some((c, s) => c === f && heard[1][s] === f && heard[0][s] === asked[0][s]);
    expect(lifts.filter((f) => asked[1].includes(f) && !holds(f)), `${played} to ${name}`).toEqual([]);
  }
  expect(drawn('E', 'Em')).toMatchObject({ misses: [], strays: [3], moves: [] }); // finger 1 just lifts, and shows
});

it('says how to fix a wrong chord: a finger to move, else one to add, else one to lift', () => {
  const said = (name: string, played: string) => {
    const { el, unmount } = mount(<Chord name={name} played={played} />);
    const label = el.querySelector('svg')?.getAttribute('aria-label')?.split('. ')[1];
    unmount();
    return label;
  };
  expect(said('G', 'Am')).toMatch(/^Move finger \d to string \d, fret \d$/);
  expect(said('E', 'Em')).toBe('Put finger 1 on string 3, fret 1');
  expect(said('Em', 'E')).toBe('Lift finger 1');
});
