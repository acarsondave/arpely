import { useMemo } from 'react';
import { useKeepAwake } from '../app/keepAwake';
import { useDesktop } from '../ui/media';
import type { Song } from '../plan/songs';
import { DeskSong } from './DeskSong';
import { PhoneSong } from './PhoneSong';
import { useSongKeys, useSongState, type SongState } from './songState';
import { timedSong, timingFor, useTimings } from './timings';

/*
 * One song's chart, on phone (PhoneSong) and desktop (DeskSong). Chords only, never lyrics. Once its sections are tapped against the
 * record (TimingScreen), Play along follows the video; until then the chart keeps its own clock.
 */

function PhoneKeys({ s, id }: { s: SongState; id: string }) {
  useSongKeys(s, id);
  return null;
}

export function SongScreen({ song: charted }: { song: Song }) {
  const desktop = useDesktop();
  const saved = timingFor(useTimings().byId, charted);
  const song = useMemo(() => timedSong(charted, saved), [charted, saved]);
  const s = useSongState(song);
  // Paused too: people strum from the chart without pressing Play.
  useKeepAwake(true, s.clock.playing);
  return desktop ? (
    <DeskSong song={song} s={s} />
  ) : (
    <>
      <PhoneKeys s={s} id={song.id} />
      <PhoneSong song={song} s={s} />
    </>
  );
}
