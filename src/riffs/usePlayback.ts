import { useEffect, useRef, useState } from 'react';
import { playScore, type Playing } from '../audio/player';
import { soundProblem } from '../audio/speaker';
import { playedUp, useGuitarPitch } from '../app/guitarPitch';
import { perform } from './perform';

/**
 * Plays a riff on the guitar: once through, or `bar` round and round until stopped. `at` is the playhead in slots, read off the sound itself, and null when
 * nothing is playing; `starting` is a press still waiting for its sound, and `problem` why the last one made none.
 */
export function usePlayback() {
  const [at, setAt] = useState<number | null>(null);
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState<string>();
  const up = playedUp(useGuitarPitch());
  const run = useRef<Playing | null>(null);
  const frame = useRef(0);
  // Bumped by every start and stop: a start whose sound arrives after a newer press is dropped, so a quick
  // Play, Stop, Play never leaves two runs going.
  const gen = useRef(0);
  const rest = (why?: Error) => {
    gen.current++;
    cancelAnimationFrame(frame.current);
    run.current = null;
    setAt(null);
    setStarting(false);
    setProblem(why && soundProblem(why));
  };
  const stop = () => {
    run.current?.stop();
    rest();
  };
  const start = async (tab: Parameters<typeof perform>[0], slotSec: number, bar?: readonly [number, number]) => {
    stop();
    const mine = gen.current;
    setStarting(true);
    try {
      const score = perform(tab);
      const p = await playScore({ ...score, hits: score.hits.map((h) => ({ ...h, midi: h.midi + up })) }, { speed: 1 / slotSec, from: bar?.[0], loop: bar && { from: bar[0], to: bar[1] }, onEnd: (why) => mine === gen.current && rest(why) });
      if (mine !== gen.current) return p?.stop();
      if (!p) return rest();
      run.current = p;
      setStarting(false);
      const tick = () => {
        setAt(Math.max(bar?.[0] ?? 0, p.pos()));
        frame.current = requestAnimationFrame(tick);
      };
      tick();
    } catch (err) {
      if (mine === gen.current) rest(err as Error);
    }
  };
  useEffect(() => () => {
    gen.current++;
    cancelAnimationFrame(frame.current);
    run.current?.stop();
  }, []);
  return { at, starting, problem, start, stop };
}
