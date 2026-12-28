# Assets

Everything shipped that we didn't write: where it comes from, its licence, and what it costs on first load. Commercial use must be allowed. No paid assets.

| Asset | Source | Licence | Used for | First-load cost (gzip) |
|---|---|---|---|---|
| Hugeicons free, stroke rounded (`@hugeicons/core-free-icons` 4.4) | https://github.com/hugeicons/hugeicons-react, https://hugeicons.com | MIT | Every UI icon, through `src/ui/icons.ts` | About 17.5 KB for the 92 icons imported (esbuild, React external). The package tree-shakes, so only imported icons ship. |
| Roboto (`@fontsource/roboto`) | https://fontsource.org/fonts/roboto | OFL-1.1 | Body and display type, self-hosted for offline | Three latin woff2 weights, about 66 KB, declared in `src/app/tokens.css` and precached for offline |
| `uqr` | https://github.com/unjs/uqr | MIT | The desktop install QR code | A few KB in the app bundle |
| Nunito ExtraBold (`@fontsource/nunito` 800, outlined) | https://fontsource.org/fonts/nunito | OFL-1.1 | The lowercase `arpely` wordmark beside the logo, converted to one SVG path in `src/ui/Wordmark.tsx` | About 1.5 KB of path data; no font file ships |
| Yellowtail (Astigmatic, outlined) | https://fonts.google.com/specimen/Yellowtail | Apache-2.0 | The 'Arpely' maker's mark on the headstocks: pearl inlay on the acoustic, foil decal on the electric, converted to one SVG path in `src/ui/MakersMark.tsx` | About 2 KB of path data; no font file ships |
| NumberFlow (`@number-flow/react` 0.6.2) | https://github.com/barvian/number-flow | MIT | The drill count rolling digit by digit | About 6.2 KB (esbuild, React external) |

Hugeicons is pinned to an exact version: `src/ui/Icon.tsx` reads its path data and throws on commands it doesn't parse, so an upgrade is a deliberate change checked against every registry icon.

### Adapted from Hugeicons (MIT, Copyright (c) Hugeicons)

| Asset | Where | Change |
|---|---|---|
| Calendar with a check (Today tab) | `src/ui/glyphs/` | Hugeicons CalendarCheck01 with the body closed so it fills for the selected tab. |

### From other MIT icon sets

Same 24px grid and round caps as Hugeicons, so they take the app stroke from `src/ui/Icon.tsx` unchanged.

| Asset | Source | Licence | Where | Change |
|---|---|---|---|---|
| Guitar pick | Tabler Icons `guitar-pick`, https://github.com/tabler/tabler-icons | MIT, Copyright (c) 2020-2026 Paweł Kuna | `src/ui/glyphs/` | Rewritten in absolute commands (Icon reads only those) and closed so it fills. The string behind it is ours. |
| Capo | IconOven free Stroke `capo`, https://iconoven.com/icons (`@iconoven/icons` 1.0.1) | MIT, Copyright (c) 2026 Appic Marketing LLC (IconOven), https://iconoven.com/licence/icons | `src/ui/glyphs/` | The off state is ours: the same strings with the clamp dashed. |
| Metronome | IconOven free Stroke `metronome`, https://iconoven.com/icons | MIT, Copyright (c) 2026 Appic Marketing LLC (IconOven), https://iconoven.com/licence/icons | `src/ui/glyphs/` | Rewritten in absolute commands, its weight dot as a circle. |

## Guitar sounds

Every note the app plays (riffs, songs, ear questions, strum patterns) is a recorded guitar. The acoustic and the nylon are recorded string by string, at every third fret and two strengths of pick stroke, so a note comes from the string the tab names and is bent by one fret at most up to the 13th. The electric has one strength and two takes of each note, played in turn.

`scripts/build-samples.mjs` fetches the sources at the pinned commits below, starts each note where the string is let go (the scrape of the pick before it, up to 45 ms, would make the note late), levels it, measures its tuning with ear-engine's YIN and encodes Opus (WebM) with an MP3 fallback into `src/audio/samples/`. It fails unless every recorded note and the frets either side land within 3 cents of equal temperament in both codecs (worst 2.1 cents, Dec 2026), no file starts or ends mid-wave, and every source file and levelled note matches the SHA-256 in `scripts/sample-pins.json` (`--update` rewrites it after a deliberate change). Encoded Opus bytes are not pinned because they differ between ffmpeg builds.

A riff or song fetches only the notes it plays, on first play. The background save (src/app/offline.ts) then keeps the guitar in hand for offline, in the one codec the browser plays; another guitar is saved when it's picked.

| Asset | Source | Licence | Used for | Size |
|---|---|---|---|---|
| Steel-string acoustic: Meta Steel Guitar, 66 recordings E2 to B5 | Meta-open-sound, https://github.com/facebookincubator/Meta-open-sound at `a35af6cc`, `systems/instruments/meta-steel-guitar` | CC0 1.0 (the instrument's LICENSE) | The default guitar | 1.39 MB Opus, 1.81 MB MP3 |
| Nylon-string classical: Meta Nylon Guitar, played with a pick, 66 recordings E2 to B5 | Meta-open-sound, as above, `systems/instruments/meta-nylon-guitar` | CC0 1.0 (the instrument's LICENSE) | Quick Setup's Nylon guitar | 1.16 MB Opus, 1.38 MB MP3 |
| Clean electric: FSBS bridge pickup, 34 recordings C2 to C#6 | FreePats Electric Guitar FSBS clean, https://github.com/freepats/electric-guitar-FSBS-clean at `192cf0d9` | CC0 (the repo's LICENSE.txt) | Quick Setup's Electric guitar | 0.87 MB Opus, 0.76 MB MP3 |

Checked and not used:

- Emily Guitar (`sfzinstruments/karoryfer.emilyguitar`, CC0): four strengths and string noises, but dull beside FSBS (above 2.5 kHz, A2 is 42 dB down against 20).
- The single-strength sets used before (Discord GM bank's Martin HD28, FreePats Spanish classical guitar, both CC0): 15 notes each, so notes were bent further and every stroke was as loud as the last.
- The Discord GM bank's electric programs (027, 028) are placeholder sine tones with no recordings, and VCSL has no guitar. FreePats FSS Steel String is GPL v3, so it is out.
- alphaTab (MPL-2.0) and SpessaSynth (Apache-2.0) play SoundFonts, which put a whole instrument, often tens of MB, in one file. `src/audio/player.ts` fetches only the notes a piece needs.

## Drawn in house

These are ours, so there is no licence to record. They live in the repo and follow the Hugeicons grid (24px, 1.5 stroke, round caps).

| Asset | Where | Why it isn't sourced |
|---|---|---|
| Chord box, fretboard, tuner dial | `src/ui/glyphs/` | Compared with IconOven's chord chart and chord diagram: at the 19px drill tiles a four-string chart and a three-string neck read better than any of them. No free set has a tuner dial on this grid. |
| Play | `src/ui/glyphs/` | Hugeicons' Play is small and soft beside the labels it starts; this one fills more of the grid and sits optically centred in a round button. |
| Arpely logo | `src/ui/Logo.tsx` | The brand mark. |
| Award medals (guitar picks in bronze, silver and gold, with 11 emblems) | `src/progress/medals.tsx`, `src/progress/awards.css` | Layered SVG, no stock icons. It is loaded only with the Awards view: medals JS 2.6 KB and CSS 1.1 KB gzip, and the whole Awards chunk 6.9 KB JS + 1.1 KB CSS. |
| State plaques (the medal's pick in tint, ok, bad or unlit, with 5 emblems: new best, in tune, empty routine, camera didn't open, recording stopped) | `src/ui/Plaque.tsx`, `src/ui/art.css` | Used on the drill result, coach empty state, tuner and technique check. Colours come from the state tokens, so they follow the theme. 1.4 KB JS + 0.5 KB CSS gzip (esbuild, React external). The medals share its pick path and unlit surface. |
| Rings, chord diagrams, headstock, tuner gauge, progress rings, fretboard diagram | `src/ui/Ring.tsx`, `src/ui/Chord.tsx`, `src/onboard/Onboarding.tsx`, `src/tuner/Gauge.tsx`, `src/practice/*` | Drawn from data (progress, fingering, the note heard), so no static asset can stand in. |

## Headstocks

Two 3D models rendered to still images with three.js, using the same camera, lights and environment for both, light and dark. The renderer is not in this repo. Six WebP files in `src/ui/art/`, `headstock-*` (bundled, so each name carries a content hash; precached), about 200 KB together; the tuner and setup's "play a string" step load only the pair for the chosen layout, with the string letters drawn over each tuner key in the app. Both are CC BY 4.0, so commercial use is allowed with credit.

| Asset | Source | Licence | Change | Used for |
|---|---|---|---|---|
| "Acoustic Guitar - steel string" by Glowbox 3D | https://sketchfab.com/3d-models/acoustic-guitar-steel-string-a8424727a3d54df89d4716966b4ab2ba | CC BY 4.0, http://creativecommons.org/licenses/by/4.0/ | Headstock logo painted out of the texture, re-lit, cropped, rendered to a still. Not affiliated with or endorsed by Glowbox 3D. | The 3+3 headstock |
| "Ibanez RG 270 DX" by Voldepreuss | https://sketchfab.com/3d-models/ibanez-rg-270-dx-aa5a6604778a44909e2648fcc9143214 | CC BY 4.0, http://creativecommons.org/licenses/by/4.0/ | Face refinished in a warm reddish-brown, re-lit, cropped, rendered to a still (and turned sideways for phones). The model carries no logo. Not affiliated with or endorsed by Voldepreuss or Ibanez. | The 6-in-line headstock |

The Sketchfab page for the acoustic carries a NoAI tag, so it's used only as a rendered still, never as training data or an input to a generator.

## Today first-run metronome

The Today screen with no routine yet shows a rendered metronome in place of the list icon. Rendered the same way, warm-lit for light and re-lit with a rim light for dark. Two WebP files in `src/ui/art/`, `metronome-{light,dark}.webp`, 384px tall (3x the phone size), about 26 KB together.

| Asset | Source | Licence | Change | Used for |
|---|---|---|---|---|
| "Metronome" by Grab3D | https://grab3d.com/models/music/metronome | CC0 1.0, https://grab3d.com/license/ | Body tinted a warmer wood, re-lit, rendered to a still. | Today, first run |

## Importing introduction

The still of a guitar lesson in the introduction to importing, and beside the link box. Nobody's real lesson: it was generated for this, so no teacher or channel is shown. `src/imports/lesson.webp`, 1120 by 625, loaded only with the importing screens.

| Asset | Source | Licence | Change | Used for |
|---|---|---|---|---|
| Lesson still | Generated with an image model on fal.ai from our own description | Ours to use under fal.ai's terms | Scaled and saved as WebP | `Laptop`, `Still` |

## Overview background

| Asset | Source | Licence | Used for | First-load cost (gzip) |
|---|---|---|---|---|
| Doodle Icons by Khushmeen Sidhu: 92 drawings of music, the desk, the room, food, weather, travel, faces and hands (listed in `scripts/doodle-tile.mjs`) | https://khushmeen.com/icons.html (SVGs as published in https://github.com/svatsa159/react-doodle-icons at b51da03 (its src/icons folder), MIT code, art credited there to the same set) | CC0, no attribution required; credited anyway here and in Terms | The quiet wallpaper behind the overview screens, never in drills or the tuner. `scripts/doodle-tile.mjs` scatters them with the 14 below, small and close as in a chat wallpaper, into one 1200x900 tile, `src/app/art/doodles.svg`, used as a CSS mask | One request, about 50 KB gzipped, precached by the service worker |
| Guitar doodles: pick, amp, metronome, cassette, vinyl, chord box, headstock, tuning fork, drum, keys, jack, ukulele, sheet music, stool | Our own, drawn as strokes in `scripts/doodle-tile.mjs` | Ours | The same wallpaper: the CC0 set has one guitar and no gear | In the tile above |

## Coach voices

Generated offline with open speech models; the app ships only the finished clips (AAC 32k mono, one folder per voice under `public/coach/`). The default voice downloads with the app's background download; the others save on pick. The count-in, three words in each voice, ships with the app for all of them (`public/coach/count.*`, made by `scripts/coach/count.py`). Credits are in Terms (`src/settings/legalText.ts`).

| Voice | Model | Model licence | Speaker | Delivery |
|---|---|---|---|---|
| Voice 2 "June" (default, ships with the app) | Qwen3-TTS 12Hz 1.7B Base, https://github.com/QwenLM/Qwen3-TTS | Apache 2.0 | Our own reference take, designed with Qwen3-TTS VoiceDesign (Apache 2.0), cloned for every line | Background download |
| Voice 8 "Ivy" | Spero-1 (Qwen3-TTS 1.7B Base fine-tune), https://github.com/0daycloud/spero-1 | Apache 2.0 | Built-in `spero-f1` | On pick |
| Voice 10 "Owen" | Spero-1, as above | Apache 2.0 | Built-in `spero-m1` | On pick |
| Voice 12 "Nora" | Ming-3.0-tts 0.5B, https://github.com/inclusionAI/Ming-3.0-tts | MIT | Built-in `UK_Charlotte` | On pick |
| Voice 13 "Theo" | Ming-3.0-tts 0.5B, as above | MIT | Built-in `UK_George` | On pick |

A new voice needs a model whose licence allows commercial use and redistribution of what it generates. Check the model and any reference recording before you add one.

## Songs

`src/plan/songs.ts` holds chord charts for ten songs: chord names, bar counts, tempo, capo and a strumming pattern. We wrote the charts and checked them against the recordings, published chord sheets and lessons; the comment above a chart names what was used. No lyrics, recordings or scans of sheet music are in this repo, and recordings play from YouTube. The songs belong to their writers and publishers.

## Riffs

`src/riffs/starters.ts` holds short tabs of well-known riffs. Each was written out from the tab on the JustinGuitar lesson page named beside it. `src/app/fixtures.ts` has eight bars of Stand By Me tab as sample data for development. The music belongs to its writers and publishers, and this repo's licence does not cover it.

## Test recordings

These are used by tests only and are not part of the app.

| Asset | Source | Licence | Change | Where |
|---|---|---|---|---|
| Two 6 s excerpts of `00_SS1-68-E_comp_mic.wav` from GuitarSet, by Q. Xi, R. Bittner, J. Pauwels, X. Ye and J. P. Bello (ISMIR 2018) | https://zenodo.org/records/3371780 | CC BY 4.0, https://creativecommons.org/licenses/by/4.0/ | Cut, mixed to mono and resampled to 22,050 Hz | `src/audio/fixtures/` |
