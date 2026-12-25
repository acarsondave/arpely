import type { Song } from '../plan/songs';
import { sectionSpan, type Timeline } from './timeline';

/*
 * Tying the chart to its recording. The timing editor taps where each section's first downbeat lands
 * in the video (`atSeconds`) and where the last bar ends (`endSeconds`). Between two taps the chart is
 * stretched to fit, so a record that drifts off the metronome only ever drifts inside one section.
 */

type Anchored = Song & { youtubeId: string; sections: (Song['sections'][number] & { atSeconds: number })[] };

/** Every section tapped against the linked recording: only then can the chart follow it. */
export const follows = (song: Song): song is Anchored => !!song.youtubeId && song.sections.length > 0 && song.sections.every((s) => s.atSeconds !== undefined);

/** Video span of section `i`: its tap to the next one, or to the end; an untapped end runs at the chart's tempo. */
function videoSpan(t: Timeline, song: Anchored, i: number) {
  const chart = sectionSpan(t, i);
  const from = song.sections[i]?.atSeconds ?? 0;
  const last = i === song.sections.length - 1;
  const to = last ? (song.endSeconds ?? from + (chart.to - chart.from)) : (song.sections[i + 1]?.atSeconds ?? from);
  return { from, to: Math.max(to, from + 0.01), chart };
}

/** Chart position (song seconds) under a video time. Before the first downbeat it waits at 0. */
export function chartAt(t: Timeline, song: Anchored, video: number) {
  let i = 0;
  while (i + 1 < song.sections.length && video >= (song.sections[i + 1]?.atSeconds ?? Infinity)) i++;
  const { from, to, chart } = videoSpan(t, song, i);
  const f = Math.max(0, Math.min(1, (video - from) / (to - from)));
  return chart.from + f * (chart.to - chart.from);
}

/** Video time of a chart position; the inverse of chartAt, for seeking the video from the chart. */
export function videoAt(t: Timeline, song: Anchored, pos: number) {
  let i = 0;
  while (i + 1 < song.sections.length && pos >= sectionSpan(t, i + 1).from) i++;
  const { from, to, chart } = videoSpan(t, song, i);
  const f = Math.max(0, Math.min(1, (pos - chart.from) / (chart.to - chart.from)));
  return from + f * (to - from);
}
