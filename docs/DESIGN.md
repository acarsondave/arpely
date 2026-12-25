# Arpely design system

Source of truth: `src/app/tokens.css`, imported by `src/app/styles.css`. Every value below is a CSS custom property there. Screens use Tailwind classes that map onto these tokens (`text-label2`, `bg-cell`, `text-title2`, `rounded-panel`…). **No raw hex, px font sizes or ad-hoc durations in components.** To retheme, change the variable and every screen follows.

Stack: Vite + React 19 + Tailwind v4 (`@theme`) + Hugeicons free icons through `src/ui/icons.ts` (see Icons below). Phone chrome is hand-built to the Konsta iOS measurements, without Konsta. Web + PWA (`public/app/manifest.webmanifest`, name **Arpely**).


### Icons

- Every icon comes from `src/ui/icons.ts` or a topic file split from it (`src/ui/mediaIcons.ts`, `settingsIcons.ts`); lint blocks importing an icon package anywhere else. Names say what the icon means in Arpely (`Trophy`, `SkipForward`), so a glyph is swapped in that one file.
- The set is Hugeicons free, stroke rounded (MIT). Guitar glyphs it lacks (chord box, fretboard, pick, capo, tuner dial) and the metronome are drawn in `src/ui/glyphs/` on the same 24px grid with round caps. Sources and licences: `docs/ASSETS.md`.
- Weights: `regular` draws at `--icon-stroke` (1.5), `bold` at `--icon-stroke-bold` (2). `fill` fills the glyph's closed outer shapes and cuts its inner details out, for selected tabs, transport buttons and celebrations. `duotone` washes those shapes at `--icon-wash`. A glyph with no closed shape (a check, an ear) draws `fill` as bold.
- Colour is `currentColor`, so icons take the text token of where they sit. Drawings driven by data (rings, chord charts, the headstock, the tuner gauge, the QR code) stay inline in their screens and are not icons.

---

## 1. Colour tokens

Each token is a `light-dark()` pair on `:root` with `color-scheme: light dark`, so the OS picks the side; `html.light` / `html.dark` pin it when the user overrides the theme in Settings (`src/app/theme.ts`). Tailwind aliases come from `@theme inline { --color-X: var(--X) }`.

| Token | Role | Light | Dark |
|---|---|---|---|
| `--canvas` | App background: a neutral ground | `#f2f2f7` | `#0f0f11` |
| `--side` | Desktop sidebar, a step lighter than the room so the nav reads as its own surface | canvas 30% + white | `#171717` |
| `--cell` | Cards, list rows, panels | `#fff` | `#18181b` |
| `--cell-edge` | Inset 1px card edge (`.card-edge`): dark only; light cards have none | none | `rgb(255 255 255/.09)` |
| `--outline-ring` | 1px ring of desktop outline buttons (Quick, Just this task): the dark card edge replaces `--sep` | `= --sep` | `rgb(255 255 255/.09)` |
| `--cell2` | Inset fills, tracks, chips, segmented track | `#e5e5ea` | `#27272a` |
| `--sep` | Hairlines, outlines of upcoming items | `#c6c6c8` | `#38383a` |
| `--label` | Primary text, glyphs | `#000` | `#fff` |
| `--label2` | Secondary text, values | `#55555a` | `#9b9ba1` |
| `--label3` | Tertiary / "then" / ticks (must stay distinct from label2) | `#6a6a70` | `#8a8a8f` (AA: 4.95:1 on `--cell`) |
| `--label3-graphic` | Non-text graphics in the label3 role: chord strings, chevrons, info glyph (WCAG 1.4.11, 3:1) | `#6a6a70` | `#6e6e73` (3.4:1 on `--cell`) |
| `--tint` | Brand + "you / now / primary action" | `#c93400` | `#ff9f0a` |
| `--tint-text` | Tint used as text on cell/canvas (AA) | `#a82b00` | `= --tint` |
| `--on-tint` | Text/icons on tint fills | `#fff` | `#000` |
| `--on-tint-faded` | Label of a picked chord that can't place you, on `bg-tint/50` (setup). Fading the whole chip to 50% gave only 2.3:1 in light. Quieter than a placed chip's white (5.28:1) yet clear: 5.27:1 light (5.50:1 desktop), 6.85:1 dark (5.58:1 desktop) | `rgb(0 0 0 / .7)` | `#fff` |
| `--on-lane` | Glyphs on lane fills (setup's plan bar; the heard peg's letter uses `--canvas`, like the tuner's in-tune peg). Dark lane hues are light, so white on them is low contrast | `#fff` | `#fff` |
| `--ok` | State: heard, done, in tune, unlocked | `#1b7a31` | `#30d158` |
| `--bad` | State: wrong, destructive, clipping. In the drill it lands on **three things only**: the card edge, the misplaced finger (+ its arrow), and the ✕ glyph. Never on the target glyph, the meter, the End button or text. | `#d70015` | `#ff453a` |
| `--bad-text` | Destructive menu labels (Delete task) on the raised menu surface, where dark `--bad` reads 4.09:1 | `#d70015` | `#ff6961` |
| `--rec` | Recording only | `#d30f45` | `#ff375f` |
| `--ok-bg` / `--bad-bg` | State washes | `rgb(36 138 61/.14)` / `rgb(215 0 21/.12)` | `rgb(48 209 88/.15)` / `rgb(255 69 58/.16)` |
| `--tint-total` | A sparkline's total line once a run on it is graded (Progress), so `--tint` stays the clean line; 3:1 on `--cell` in both modes | `color-mix(in oklab, var(--tint) 74%, var(--cell2))` | `… 50%, …` |
| `--tint-bg` | Tint wash: warn lines (`src/ui/ErrLine.tsx` with `tone='warn'`), the current step in Journey and Progress | `color-mix(in oklab, var(--tint) 12%, transparent)` | same formula |
| `--end-wash` / `--end-label` / `--end-edge` | End buttons: fill, label, ring. A fixed share of `--bad` in both modes. Every End takes the label colour, since plain `--bad` on its own wash is 3.9:1 in light; the ring is only on practice's and the riff drill's desktop End | `color-mix(in oklab, var(--bad) 12%, transparent)` / `… var(--bad) 75%, var(--label)` / `… var(--bad) 55%, transparent` | same formula |
| `--done-wash` | Practice's done marks (routine list, summary rows) behind the `--ok` tick | `color-mix(in oklab, var(--ok) 15%, transparent)` | same formula |
| `--halo-ok` / `--halo-bad` | Glows for feedback (derived) | `color-mix(in oklab, var(--ok) 24%, transparent)` / `… var(--bad) 26% …` (glow ≤ 20px) | same formula |
| `--toggle-off` | Off switch track | `#b4b4bb` | `#39393d` |
| `--seg-thumb` | Neutral segmented thumb | `#fff` | `#636366` |
| `--knob` | Switch knob, glyphs on solid tiles | `#fff` | `#fff` |
| `--lane-picking` | Lane hue | `#0a7e8f` | `#40c8e0` |
| `--lane-chords` | Lane hue | `#c93400` | `#ff9f0a` |
| `--lane-changes` | Lane hue | `#0a62d6` | `#0a84ff` |
| `--lane-rhythm` | Lane hue | `#d30f45` | `#ff375f` |
| `--lane-theory` | Lane hue | `#248a3d` | `#30d158` |
| `--lane-songs` | Lane hue | `#a36a00` | `#ffd60a` |
| `--tile-practice/guitar/audio/rec/offline/ai/new/account` | Settings group tiles (iOS system hues) | `#ff9500 #007aff #ff3b30 #ff2d55 #34c759 #5856d6 #5ac8fa #8e8e93` | same |

**The room (`src/app/ambient.css`).** Today, the practice room, Songs, Progress and Settings sit on a lit ground: `--ambient-lamp` (warm falloff past the lower-right, `rgb(255 214 170)` at .09 light / .07 dark) and `--ambient-air` (cool, upper-left, `rgb(154 176 206)` at .06 / .045). Over it, `--ambient-ink` (black .065 / white .055) fills one CC0 doodle tile used as a mask: about 600 small doodles (106 drawings at 18-27px, music about a third of them, two alike never within 200px) scattered in a 1200x900 tile, larger than a laptop's content area so the repeat is rarely in view, running to the top edge but hushed to `--ambient-hush` (.5) in the title band (`--ambient-quiet`, 9rem) and cleared behind empty states (`.empty-light`, a pool of `--ambient-pool`). Six string hairlines (`--ambient-bronze`, `--ambient-steel`) rake across the lower half. Drills, the tuner, song and legal pages get the plain ground (`hasArt` in `Ambient.tsx`). `prefers-contrast: more` drops the art and strings. label3 never sits bare on the art: it lives in cells and pills.

**Colour rules**
- **State colour = ok/bad only.** Never show success or error with the tint. Tint means "you / now / the primary action".
- Lane hues appear only on lane tiles and lane tags, never on state.
- Text on a tint fill uses `--on-tint`. Tint as text uses `--tint-text`.
- `label3` is decorative or tertiary only. Body copy uses `label` or `label2`.

## 2. Type

Family: system UI (`-apple-system, SF Pro, Roboto, system-ui`). Numbers always use `.num` (tabular). Big note glyphs use `.rounded-face` (SF Pro Rounded). Code uses `--font-mono`.

| Token / class | Size | Typical weight | Use |
|---|---|---|---|
| `text-tab` | 12px / 16px | 500 | Phone tab bar labels only. The one exception to the 14px floor: tab labels are 12px, always paired with a 28px icon. |
| `text-caption` | 13px | 600 | Chart bar numbers only (dense, non-essential). Never for content. |
| `text-footnote` | 14px | 400–600 | Metadata, eyebrows, sub-values. **Floor for readable text.** |
| `text-subhead` | 15px | 400–600 | Row values, chips, secondary buttons |
| `text-callout` | 16px | 400–600 | Inputs (≥16px, so iOS never zooms), coach line on phone |
| `text-body` | 17px | 400–600 | Row titles, nav titles |
| `text-title3` | 20px | 600–700 | Panel titles, desktop buttons |
| `text-title2` | 22px | 700 | Card titles, tuner readout |
| `text-title1` | 26px | 700 | Desktop section heads, ring centre |
| `text-large` | 34px | 700 | Large page titles. The phone large title is Konsta's (`text-[34px] h-13 font-bold`): no tracking-tight, line height set by the 52px row. |
| `text-display-s` | 40px | 700 | Phone timer, NEXT glyph |
| `text-display-m` | 56px | 700 | Desktop timer, NEXT glyph |
| `--count-drill` | 64px phone / 96px ≥1024 | 700 | Drill count (NumberFlow) |
| `--glyph-note` (`.glyph-note`) | 104 / 128px | 700 | Tuner note |
| `--glyph-song` (`.glyph-song`) | 128 / 200px | 700, lh .86 | Song chart NOW chord |
| `--glyph-drill` (`.glyph-drill`) | 188 / 320px | 700, lh .82 | Drill target chord; a lone letter reads `--glyph-drill-letter`, smaller under 360px wide |

Tracking: `tracking-tight` (−0.025em) on ≥ title2. Uppercase eyebrows use `tracking-wide`, footnote/600, `label2`, and only for list group heads ("ROUTINE").

## 3. Spacing, radius, elevation

- **Spacing:** 4px grid (Tailwind steps). Phone screen gutter is `px-4` (16). Card padding is `p-4` (16) phone and `p-5–p-8` (20–32) desktop. Stack gaps are 8/12/16/24. Row min-height is 44.
- **Radius tokens:** `--radius-micro` 3px (meter bars, ticks) · `--radius-swatch` 4px (legend swatches) · `rounded-lg` 8px (chord chips) · `rounded-xl` 12px (sidebar rows) · `rounded-2xl` 16px (tiles, code box) · `--radius-card` 20px (cards, stat tiles) · `--radius-panel` 26px (hero panels, drill card) · `--radius-stage` 28px (desktop setup's live stage and heard note) · `rounded-full` (buttons, chips, pills). Tiles use `size × 0.28`.
- **Elevation:** none in light except sheets (`.sheet` shadow). Cards carry the 1px `--cell-edge` inset in dark only, instead of shadows; in light they are bare white on the canvas. Primary buttons get `shadow-md shadow-tint/25`, except the flat ones, which use `Button flat` (setup and its module picker; some Today primaries still use `shadow-none` and can move to `flat`). The phone nav bar's capsules are Konsta's glass (`.glass`): `--glass` fill, 16px backdrop blur and the `--glass-edge` inset shadows (light and dark lists differ in shape, not only colour). The tab bar has no shadow, only a 0.5px `--sep` hairline on top.

## 4. Breakpoints

| Name | Query | Hook | What changes |
|---|---|---|---|
| Phone | `< 640px` | none | Segmented controls and buttons keep a 44px min height. Single column, tab bar. |
| Tablet | `640–1023px` | none | Phone layout with wider gutters. The tab bar stays. |
| Desktop | `≥ 1024px` | `useDesktop()` | `DeskShell` replaces the tab bar. Status bar with key hints. Glyph/count tokens step up. Two-column drill, three-column Today. |
| Wide | `≥ 1280px` | `useFullNav()` | Roomy drill card, 8-bar chart rows, wider panels. |
| Short phone | height `≤ 600px` | `useShortPhone()` | The rest ring drops from 220 to 200 so it fits a 320 × 568 screen. A timer with a note draws smaller chord charts. Drill chips drop from 44 to 36 (they aren't buttons), so the chart card clears the metronome at 320 × 540. |
| Slim phone | `< 375px` | `BP.slim`, `slim-phone:` | Seven answers take two rows; drill glyphs and counts step down. Again under 360px, and up to 640px high. |
| Low phone | height `≤ 720px` | `useLowPhone()` | A drill's chord shape or note circle shrinks to leave the metronome or actions their room. |

QA widths: 390, 820, 1024, 1180, 1280, 1440, with horizontal overflow 0 at each.

## 5. Component inventory

| Component | File | Variants / props | Notes |
|---|---|---|---|
| `PhoneShell` / `DeskShell` | `src/app/PhoneShell.tsx`, `src/app/DeskShell.tsx` | `active` route, `title`, `sub` | Phone: a hand-built page + an in-flow tab bar that never overlaps content. Desktop: sidebar + page. Undo is inline, never a snackbar. |
| `DeskNav` | `src/app/DeskShell.tsx` | `active` tab | Context blocks are per-screen: songs on Today/Songs, streak card on Today only. |
| `Seg` | `src/ui/Seg.tsx` | `tone: tint \| neutral`, `h` (≥44), `size` | role=radiogroup with arrow keys (docs/DECISIONS.md). The fill change is the press feedback (no scale). |
| Buttons | `src/ui/Button.tsx` | primary (tint fill), tonal (cell2 + tint-text), plain (cell + hairline), end (bad wash); `size` md 50 · sm 48 · desk 44 (subhead); `flat` | `large rounded`, min 44 phone / 56–64 drill. Tonal keeps its fill on hover and press: press scales, desktop hover adds the 1px `hover-lift` ring. |
| `ErrLine` | `src/ui/ErrLine.tsx` | `tone: bad \| warn`, `tip`, `action` | A problem with a way past it. `bad` is an alert, `warn` a status; any explanation goes in the tip. |
| `ChordChips` | `src/ui/parts.tsx` | `size: sm (24) \| md (32)` | Shows chord names as content, never as a sentence. |
| `ScoreBar` | `src/ui/parts.tsx` | `value 0–1`, `w` | Done-task magnitude, ok fill. |
| `Ring` | `src/ui/Ring.tsx` | `size`, `stroke`, `value`, colour, `fit` | Session progress. The centre holds one actionable number. `fit` (the phone timer) shrinks it to the height left, never under 104. |
| `Tile` / `LaneTile` | `src/ui/Tile.tsx` | `solid`, `size` | The lane/group hue lives here only. |
| `InfoTip` | `src/ui/InfoTip.tsx` | `open` | For the "why", never for the "what". |
| `Chord` | `src/ui/Chord.tsx` | `width` or `fit`, `dim` (from-shape), `fingers`, `played` (wrong-state comparison), `showName` | With `played`: correct fingers stay tint; the misplaced finger is drawn **where it is**, solid `--bad` with its number; a dashed tint ghost dot (same number) marks where it goes; a curved `--bad` arrow joins them, bowed round the other dots, clear of every other arrowhead, and drawn on top with a thin rim of `--cell`. A one-fret move on the same string is a short straight pointer instead. A finger goes to its own number, even where another finger already holds that fret. A `--bad` dot with no arrow: let that string go. A ghost with no arrow: put that finger there, wherever it is now. |
| `LiveMeter` | `src/ui/feedback.tsx` | `bars`, `lit`, `h/w/gap`, `live`, `tone` (`level` \| `neutral` \| `ok`) | `neutral` = label3 bars (drill listening); `ok` = settled green after a correct chord; `level` = VU ramp ok → tint → bad, **setup/calibration only**. `live={false}` stops the breathing. |
| `SrLive` | `src/ui/feedback.tsx` | text | `role=status aria-live=polite`. One per screen that has live state. |
| `Count` | `src/practice/drill.tsx` | `big` | NumberFlow count + a track to the best (trophy) + a last-session tick. |
| `Shapes` | `src/songs/DeskChords.tsx` | `compact` (phone hugs content), `roomy` (wide) | from → to diagrams + a fixed 2-line coach slot. |
| `LoopSwitch` | `src/songs/parts.tsx` | `compact`, `on` | Pill + switch track. On = tint wash + 2px tint edge, and rings the looped section. |
| `Verdict` | `src/practice/drill.tsx` | `fx`, `big` | The non-colour cue beside the target glyph: heard = ✓ disc (`fx-pop`); wrong = ✕ + struck-through heard chord in a neutral chip (`fx-shake-once`). |
| Strum slot | `src/drills/strumRow.tsx` | ghost / played (`.is-played`) / now / upcoming | Played = neutral + tint baseline. Now = tint fill. |
| `Gauge` | `src/tuner/Gauge.tsx` | `dial` | ±70° arc, 0 at top, ♭/♯ glyphs inside the arc ends, ok zone ±5¢, needle in tint (ok when in tune). Out of tune: two tint chevrons outside the arc between needle and 0, pointing the way to turn. |
| `Sheet` / `DeskDialog` / `SidePanel` | `src/ui/overlays.tsx` | phone: height hugs content (≤88%), desktop: centred dialog | Pass through `Shell overlay` so it covers the tab bar. No dead band between content and actions. |

## 6. Motion

Tokens: `--dur-press` 140ms · `--dur-fast` 150ms · `--dur-base` 200ms · `--dur-enter` 250ms · `--dur-shake` 320ms · `--dur-pulse` 520ms · `--dur-meter` 900ms · `--dur-menu-desk` 140ms (desktop menus only) · `--dur-stagger` 50ms (Show me's dots, in playing order) · `--ease-out: cubic-bezier(0.23,1,0.32,1)` · `--ease-in-out: cubic-bezier(0.65,0,0.35,1)` · `--blur-scrim` 6px (the phone row-menu scrim).
Rules: functional UI never bounces. Entrances are 150–250ms ease-out. Nothing animates on hover. Only `transform`, `opacity`, `color` and `box-shadow` are animated.

| Event | Animation | Duration | Easing | Reduced-motion fallback |
|---|---|---|---|---|
| Press (any button) | scale 0.97 | `--dur-press` | `--ease-out` | none (colour change only) |
| Segmented select | thumb/fill colour swap | `--dur-fast` | ease | instant |
| Chord **heard** (drill glyph) | colour → ok, halo text-shadow, `fx-pulse` 1 → 1.06 → 1 | colour `--dur-base`, pulse `--dur-pulse` | `--ease-out` | ok colour + halo, no scale |
| Chord heard (NEXT dots) | fill → ok, `fx-dot` 1 → 1.22 → 1 | `--dur-pulse` | `--ease-out` | ok fill |
| Chord heard (card) | inset 2px ok edge + ok glow | `--dur-base` | `--ease-out` | same, instant |
| Count tick | NumberFlow digit roll | 250ms | `--ease-out` | NumberFlow respects reduced motion (instant swap) |
| Best track fill | width | `--dur-base` | `--ease-out` | instant |
| Chord **wrong** (target glyph) | **none**: stays neutral label, never shakes | none | none | none |
| Wrong (verdict chip) | `fx-shake-once` on the ✕ + struck chord chip, after `--dur-fast` delay | `--dur-shake` | `--ease-in-out` | chip shown, still |
| Wrong (misplaced finger) | bad dot + ghost dot `fx-pop` in, curved arrow | `--dur-enter` | `--ease-out` | static dot, ghost, arrow |
| Wrong (card) | inset 2px bad edge + bad glow ≤14px | `--dur-base` | `--ease-out` | same, instant |
| Heard (verdict) | ✓ disc `fx-pop` beside the glyph | `--dur-enter` | `--ease-out` | ✓ shown |
| **Listening** | meter bars `scaleY` breathe, staggered | `--dur-meter` alternate | `--ease-in-out` | static bars at level |
| Task **done** | check `fx-pop` scale .6 → 1 + fade | `--dur-enter` | `--ease-out` | check shown |
| Module **unlocked** | padlock `fx-lift` (−3px, −10°, back) once per app load, after `--dur-enter` delay | `--dur-pulse` | `--ease-out` | open padlock in ok |
| New **best** | trophy `fx-lift`, as the padlock | `--dur-pulse` | `--ease-out` | trophy shown |
| Loop on/off | track colour, knob position, pill wash | `--dur-base` | ease | instant |
| Recording | rec dot opacity 1 → .35 | 1.6s infinite | `--ease-in-out` | solid dot |
| Copy prompt | Copy → **Copied**: icon swap to check (`fx-pop`), pill turns ok wash + ok text, reverts after 2s; polite live region says "Prompt copied" | `--dur-enter` | `--ease-out` | swap |
| Phone row menu (long press) | scrim fades in with `--blur-scrim` (6px) backdrop blur; a copy of the row in menu material pops from its centre (.96 → 1 + fade); the menu pops from its top-left (bottom-left when above the row) | `--dur-fast` | `--ease-out` | shown, still |
| Art **arrives** (headstock, metronome) | nothing for `--dur-hold-wait`; a still that lands inside it (cache, offline) shows at once with its letters and mark. Slower: the `skel` placeholder fades in, then the still and everything drawn on it fade in together. A failed still shows only the key letters, and so does one still loading after `--dur-art-stall` until it lands | `--dur-enter` | `--ease-out` | placeholder static, instant swap |
| Desktop menu | scale .97 → 1 + fade from the trigger corner | `--dur-menu-desk` (140ms) | `--ease-out` | shown, still |
| Overlay **closes** (sheet, dialog, side panel, menu) | leaves the way it came in: its `--exit` offset + fade, scrim fades. Skipped when a drag already took the sheet off screen or the menu's anchor scrolled away | `--dur-fast` (desktop menu `--dur-menu-desk`) | `--ease-out` | fade only |

Global guard: `@media (prefers-reduced-motion: reduce) { * { animation: none !important; transition-duration: 1ms !important } }`. Every state above still reads through colour, edge and halo alone.


## 7. Feedback grammar (same everywhere)

| State | Colour | Shape / motion | Where it lands | Text | Screen reader |
|---|---|---|---|---|---|
| **Listening** | neutral (label) | the live meter breathes; nothing else moves | input meter (drill, status bar, tuner) | none | `role=status`: "Listening for C." |
| **Heard** (correct) | `--ok` + `--halo-ok` | pulse on the target glyph, ✓ disc pops beside it, pulse on the target dots, ok edge on the card, meter settles green, count rolls | the thing that was played: glyph + diagram + count | none (no "Heard C" pill) | "Heard C. 24 changes." |
| **Wrong** | `--bad` on **card edge + misplaced finger/arrow + ✕ glyph only** | target glyph stays neutral and still; a neutral chip beside it shows ✕ + the heard chord struck through (shakes once); in the diagram the misplaced finger is solid bad where it is, a dashed ghost with the same number marks where it goes, a curved arrow joins them; meter goes neutral and still | the fingers that need fixing | one coach line naming **the fix only** (the chip already names what was heard), e.g. "Ring finger to the 5th string." | "Heard A minor, not C." |
| **Done** | `--ok` | check pops in; score as a mini bar | the row's trailing slot | the result value only ("92%", "41 clean") | sr label "Done" on the check |
| **Unlocked** | `--ok` wash tile | padlock lifts once | the module card | the module name + chips (no "is ready") | sr-only "unlocked" |
| **In tune** (tuner) | `--ok` | needle and hub go ok; inside the ±5¢ zone | gauge, which dims 1.5 s after the last reading, + the string's letter and ✓, which stay ok until you leave the tuner or change the tuning or reference (its post too, while in hand) | cents number | "0 cents, in tune" |
| **Flat / sharp** (tuner) | `--tint` (direction, not error: never red) | needle left/right of 0; two chevrons outside the arc point toward 0 | gauge + readout: ♭/♯ disc + "13¢ flat" + verb pill "↑ Tighten" / "↓ Loosen"; only the string in hand is tint, one left out of tune goes back to neutral | glyph + word + verb, never a signed number alone | "13 cents flat, tighten to raise" |
| **Now / next** (not a state colour) | `--tint` | tint fill / tint leading edge / tint glyph | the current item | none | `aria-current` |

Rules: a state is shown **on the object it is about**, never in a separate badge. Words are only added when they carry a fix or a number. Every visual state has a polite live-region equivalent.

## 8. Accessibility

- Touch targets ≥ 44×44 on every interactive element (QA script flags < 44). Visual chips may be smaller only inside a ≥44 hit area.
- Text ≥ 14px for content. Inputs ≥ 16px (no iOS zoom). `text-caption` (13px) is limited to dense chart numbers. In the tab view, a long chord name with a beat or less to itself may set its quality (the "maj7") down to 10px beside a 14px root; on a phone too narrow for even that, the whole name shrinks rather than being cut or covered.
- Contrast: label/label2 ≥ 4.5:1 on cell and canvas in both themes. Tint as text always uses `--tint-text`. On-tint is `#000` in dark (amber) and `#fff` in light.
- State is never colour-only: heard = ✓ glyph + colour + pulse + count change; wrong = ✕ glyph + struck-through heard chord + ghost dot/arrow + coach line; flat/sharp = ♭/♯ glyph + word + verb + chevron direction; done = check disc; loop = switch knob position + visible "Loop" word (even in compact).
- Live regions: one `SrLive` (`role=status`, polite) per live screen. The tuner readout is `aria-live`. The copy button announces.
- Switches use `role=switch aria-checked`. Segmented controls use `role=radiogroup/radio aria-checked`, one Tab stop, arrows to move. The current section uses `aria-current`.
- Decorative visuals (`LiveMeter`, ScoreBar, glyph halos) are `aria-hidden`. Their meaning is in sr-only text.
- Focus: `:focus-visible` 2px tint outline, offset 2px. Desktop shortcuts are shown as `Kbd` keycaps on the buttons they trigger.
- Reduced motion: see §6. No information is carried by motion alone.

## 9. Content rules

- Each fact once per screen. If position, size or colour already says it (now / next / then, done, progress), don't label it.
- Prefer showing the thing (chord chips, diagrams, bars) over describing it ("Chord trainer · G").
- Numbers without words when the context names them (count beside the target chord). Progress shows the fraction where the progress is (ring/bar: "7/15 min") and the actionable remainder once ("8 min left").
- Every trend names its timeframe on its axis ("last 10 … now"), once per card.
- Multi-step flows outside the app are a three-step icon strip (Export → Ask AI → Import), not a paragraph. The in-app ends are buttons; the outside step is a dashed, non-interactive tile.
- No exclamation marks and no em dashes in copy; lint checks JSX text and props for both.
- Name: **Arpely**. Instrument: "Yamaha FG800".


## 10. Desktop

Shell in `src/app/DeskShell.tsx`; desktop primitives in `src/ui/` (`Kbd.tsx`, `panes.tsx`, `overlays.tsx`). Phone layouts are unchanged: each screen picks its phone or desktop layout with `useDesktop()`.

Desktop is the same app on a bigger desk, not a second product. Same tokens, same feedback grammar (amber = you / now, green = heard right, red = heard wrong, ghost = where to go), same copy. Width buys **more panes of real work**, never bigger padding and never labels the phone removed.

### Breakpoints

| range | name | layout |
|---|---|---|
| < 640 | phone | phone design, tab bar, bottom sheets |
| 640-1023 | tablet | phone layout with room: cards pair 2-up, reading widths cap lines. Never the desktop shell. Must not break |
| 1024-1279 | desktop | `DeskShell` with a 72px icon rail; two panes |
| 1280-1439 | desktop | sidebar shows labels (236px) |
| ≥ 1440 | wide | the full multi-pane layouts (three zones where a surface has three) |
| ≥ 1800 | extra wide | big content scales (chord, chart, gauge); text keeps its cap; secondary panels may stack into a side column instead of a full-width band |

Viewport-relative sizes use `clamp()` with **both** a width and a height term (`min(26vw, 50vh)`), so 1440x900 and 1920x1080 both fill without overflowing.

### Shell

- A persistent left sidebar replaces the tab bar. Order and keys: Today 1, Practice 2, Songs 3, Progress 4, Settings 5. With no session, Practice is the practice room (`src/practice/Room.tsx`): a chord pair that starts in one tap and every drill's setup, none of it ticking the routine. Pinned at the foot: Tuner (T), the input device with a live level, and Shortcuts (?).
- 1024-1279 and immersive surfaces (drill, chart, tuner) use the icon rail. Icons get a tooltip with their name and key, no text labels.
- The selected item uses a neutral fill + amber icon. No count badges.
- There is no top bar. Each pane owns its header (`PaneHeader`): title, one quiet sub line, actions at the right.
- Panes are separated by hairlines (`border-sep`), not gaps with shadows. Cards (`bg-cell`) sit inside panes only where grouping needs it.
- No phone chrome on desktop: no tab bar, no home indicator, no bottom sheets, no "swipe" hints.

### Pane rules per surface type

| surface | panes | rules |
|---|---|---|
| **List + detail** (Today, Songs library, Journey) | list | inspector (`--desk-inspector`, 320-400px) | Selecting a row fills the inspector; nothing navigates away. The inspector previews (a picture of what the item plays, the note, the last results, each fact once) and offers the one action for that item. Kebab + right-click give the same menu. Rows are 56-64px, full-width hover. Summary panels (progress, streak, week) sit in a band above the list below 1800 and in a column beside it at ≥1800. |
| **Drill** (chord changes, any timed exercise) | log | stage | meter column, actions docked at the bottom | The stage is centred and the biggest thing on screen (target glyph + diagram scale with the viewport). The side column holds the score, what comes next and the live meter. The log shows the session so far (newest first, misses struck through in red). The verdict slot under the glyph has a fixed height: heard / wrong never shift the layout. Icon rail. |
| **Chart** (song) | section outline | chart grid | now column, transport docked | Every row has the same height in every state. Played bars use `label2`, upcoming `label`; no opacity fades. Amber only for the current bar, play, scrubber progress and an active loop. The transport puts prev section, play, next section and REC together; the scrubber shows section ticks and the loop range. The strum card labels its beats. Icon rail. |
| **Dashboard** (Progress) | one scrolling pane, 12-col grid at ≥1280, 6-col below | One reading of each fact. Stat row first, then the big pictures (heatmap, by lane), then lists. Cards in a row share a height. Cap at `dash` 1560px and centre. |
| **Settings** | section list (260-340px) | detail (`form` 760 cap, left-aligned) | ↑/↓ move through sections (Lists shortcuts). Each section is one form column; anything with a live result gets a preview beside it (editor rule). Destructive actions live at the end of their own section. |
| **Editor** (routine edit, audio calibration, any form with output) | form | live preview, side by side | The preview updates as you type. Never a "Preview" step. The form keeps the `form` cap; the preview takes the rest up to its own cap. |
| **Tuner** | gauge | string column | The gauge scales with the viewport (height-bound). One readout, one direction hint. Strings are a vertical list you can click to lock. |

### Sizes

- Body text ≥ 14px on desktop (`text-subhead` is the floor). Keycaps may be smaller.
- Targets 44px; dense desktop rows and toolbar icons ≥ 32px with a full-row hover.
- Reading widths (`ReadingWidth`): text 680, form 760, wide 1280, dashboard 1560.
- No giant gutters: at 1920, big content (chord stage, chart, gauge) grows; text stays capped. Empty space belongs in margins, not in the middle of a pane.
- No `mt-auto` to push content to the bottom of a tall pane. Stack from the top; dock real controls (transport, drill actions) to the bottom edge.

### Shortcuts

Shortcuts never appear as permanent text. They show in `KeyHint` tooltips (hover after ~380ms, keyboard focus at once), in context menus and in the `?` sheet. Ignored while typing and with ⌘/Ctrl/Alt held. Space/Enter on a focused button press that button.

| scope | key | action |
|---|---|---|
| Anywhere | 1-5 | Today, Practice, Songs, Progress, Settings |
| | T | Tuner |
| | ? | Keyboard shortcuts |
| | Esc | Close the top layer (menu, dialog, panel), else exit |
| Practice / drill | Space | Start or pause |
| | ← / → | Previous / next pair |
| | A | Again |
| | H | Hear the riff, before Start |
| | M | Metronome on or off |
| | Esc | End session |
| Song chart | Space | Play or pause |
| | ← / → | Previous / next section |
| | L | Loop this section |
| | M | Guitar sound on or off |
| | R | Record a take |
| | Esc | Back to songs |
| Lists | ↑ / ↓ | Move selection |
| | ↵ | Open or start |
| Today | Space | Start Coached |
| | Q | Quick session |

The table lives in `src/app/shortcuts.ts`; the sheet renders it. It lists only keys that do something.

### Hover & focus

- Hover is quiet: a 6% label tint fill (`--desk-hover`) on rows and ghost buttons, slight brightness on filled buttons. No movement, no shadows growing, no amber on hover.
- Pressed: 10% fill. Selected: 9% neutral fill + amber marker (left edge or icon). Amber never means "hovered".
- Hover styles only under `@media (hover: hover) and (pointer: fine)`.
- Focus-visible: the global 2px amber ring with 2px offset. Inside clipped lists use the inset ring (`desk-focus-inset`). Containers focused by script (dialog, panel, menu) draw no ring.
- Every icon-only control has an `aria-label` and a `KeyHint` tooltip.
- Right-click on any row that has a kebab opens the same menu. Right-click elsewhere keeps the browser menu.

### Dialog vs side panel vs sheet

The phone bottom sheet becomes one of two things on desktop:

- **Centred dialog** (`DeskDialog`, 440 / 600 / 840): short, decisive flows that need full attention and end in one choice. AI routine edit, confirm delete, calibrate, permissions. Scrim, focus trapped, Esc closes.
- **Right side panel** (`SidePanel`, 380-480px): editing or inspecting something while its context stays visible. Edit task, song info, take details. Modal by default; `modal={false}` when the page should stay live.
- Things the phone puts in a sheet only for lack of space (filters, pickers with few options) become inline controls or a popover on desktop.
- Never stack two overlays. A menu inside a dialog is fine; a dialog over a panel is not.

### Motion

Same easing tokens as phone. Overlays: scrim fades 200ms, dialog scales from .97 + 6px, panel slides 24px from the right, tooltip waits 380ms then fades in 120ms. All reduced to opacity-only under `prefers-reduced-motion`. Ghost strum counts never animate.

### Song tab (all breakpoints)
- One line under a fixed playhead (`TabRoll`), chord names above, count and strumming hand below. The strings spread to fill the height; still lines (`TabLines`) join under it once the moving line is easy to read.
- `--tint` marks only what's being played: the note, its chord, its count, its bar. Repeat strums sit on a quiet `--cell2` pill.
- Technique marks (`marks.tsx`) never cover a fret number: H and P sit between their two notes, a bend's target above the staff.
- Say where the tab comes from in one line, with the way to add or edit it beside it.

### Riff / tab drills (all breakpoints)
- The count sits under the strings wherever a riff is written, previewed or drilled: bold `--label` under a note, faint `--label2` on the beats between, tint at the caret. Never explain a note's place in words when the count can show it.
- One cue line under the staff says what to do now: the count-in's beats as numbers with "Wait for the count", then the mic and its level with "Play each note as the line reaches it". Trouble (mic blocked, not heard, sound stopped) takes the same line, with its one action beside it. The line keeps its height, so nothing below it moves.
- A beat the mic can't check is a flat `--cell2` chip that never takes a mark, with one line before Start saying why.
- Tab staff with a tint playhead drawn behind the digits; fretboard below shows the hand position from the tab (frets 2-11 desktop, 3-10 phone).
- Feedback uses §7 unchanged: heard = digit turns ok-green; wrong = expected digit keeps a `--bad` ring with a ✕ + struck played-fret tag, and on the fretboard a red dot with an arrow to the dashed correct dot + finger; missed = hollow dashed chip; now = tint ring. The big target never turns red.
- Matching is pitch-only (the mic hears pitch, not string). Same-pitch "twins" show as faint dashed circles, only inside the visible fret window.
- Tempo ramp: 2 clean passes → +5%, 60% → 100%. A slip resets the pass dots, never the tempo.
- Loop = one bar (L, ←/→ move it). Editor: Paste tab or Tap notes into one model with an always-live preview (desktop: grid left, preview right from 1280; stacked below 1280), inline parse error with a one-tap Fix.
- Desktop drill: staff across the top, fretboard left, tempo/loop/stats column right, actions docked. Keys: Space, A, L, M, ←/→, −/+, E edit, Esc.
