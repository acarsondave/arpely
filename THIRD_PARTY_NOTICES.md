# Third-party notices

Arpely is licensed under Apache-2.0 (see [LICENSE](LICENSE)). This repo also contains work by other people, listed here with the notices their licences ask for. [docs/ASSETS.md](docs/ASSETS.md) has the full list of sounds, art, fonts and voices, with sources and changes.

Packages installed from npm carry their own licences in `node_modules`. `vendor/ear-engine` has its own `LICENSE` and `NOTICE`.

## Basic Pitch (Apache-2.0)

`vendor/ear-engine/dist/transcribe/` includes a TypeScript port of the note decoding in [Basic Pitch](https://github.com/spotify/basic-pitch), Copyright 2022 Spotify AB. Arpely does not use that part, and the model itself is not in this repo. Details are in `vendor/ear-engine/NOTICE`.

## Icons (MIT)

These drawings in `src/ui/glyphs/` are adapted from three icon sets:

- Calendar with a check: Hugeicons, Copyright (c) 2025 Hugeicons
- Guitar pick: Tabler Icons, Copyright (c) 2020-2026 Paweł Kuna
- Capo and metronome: IconOven, Copyright (c) 2026 Appic Marketing LLC (IconOven)

Each is used under the MIT licence:

> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Lettering

- The `arpely` wordmark (`src/ui/Wordmark.tsx`) is drawn from Nunito, Copyright 2014 The Nunito Project Authors (https://github.com/googlefonts/nunito), SIL Open Font License 1.1.
- The name on the headstocks (`src/ui/MakersMark.tsx`) is drawn from Yellowtail, Copyright (c) 2011 by Brian J. Bonislawsky DBA Astigmatic (AOETI), Apache-2.0.

Both are outlines of a few letters. No font file is in this repo.

## Creative Commons Attribution 4.0

Used under https://creativecommons.org/licenses/by/4.0/. The authors do not endorse Arpely.

- "Acoustic Guitar - steel string" by Glowbox 3D, https://sketchfab.com/3d-models/acoustic-guitar-steel-string-a8424727a3d54df89d4716966b4ab2ba. Logo removed, re-lit and rendered to the still images `src/ui/art/headstock-acoustic-*.webp`.
- "Ibanez RG 270 DX" by Voldepreuss, https://sketchfab.com/3d-models/ibanez-rg-270-dx-aa5a6604778a44909e2648fcc9143214. Refinished, re-lit and rendered to the still images `src/ui/art/headstock-electric-*.webp`.
- GuitarSet by Q. Xi, R. Bittner, J. Pauwels, X. Ye and J. P. Bello, https://zenodo.org/records/3371780. Short excerpts, mixed to mono and resampled, in `src/audio/fixtures/`. Used by tests only.
