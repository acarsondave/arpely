# Audio fixtures

Real guitar recordings for tests. Not shipped: nothing under `src/` imports them outside a test.

- `guitarset-ss1-e.wav`, `guitarset-ss1-a.wav`: 6 s excerpts of `00_SS1-68-E_comp_mic.wav` from GuitarSet
  (Q. Xi, R. Bittner, J. Pauwels, X. Ye, J. P. Bello, "GuitarSet: A Dataset for Guitar Transcription",
  ISMIR 2018; https://zenodo.org/records/3371780), licensed CC BY 4.0
  (https://creativecommons.org/licenses/by/4.0/). The E excerpt is 0.0-6.0 s (E major),
  the A excerpt 14.2-20.2 s (A major), per the take's chord annotation. Downmixed to mono and resampled to
  22 050 Hz, 16-bit PCM, with ffmpeg; otherwise unchanged. Used by `metronome.leakReal.test.ts`.
