# Decisions

Choices that someone could undo by accident, with the reason for each. If you want to change one, open an issue first. When a decision changes, edit its entry here in the same pull request.

## Product

- **Web and PWA only.** There are no app-store builds. One codebase serves phone and desktop, and desktop gets its own layouts instead of a stretched phone screen.
- **The app is served at the root.** `/` is Today and every screen has its own path. There are no marketing pages. Old `/app` addresses still work, and the manifest keeps `id: /app` so existing installs stay the same app.
- **A drill's setup never stands in front of a routine task.** It opens from Any drill and from Edit chords only.
- **A free drill counts as practice.** It keeps the streak and adds its minutes, but ticks no task and keeps no score.
- **Today says nothing about missed days.** The coach's spoken welcome back is enough.
- **Songs never claim to be the record.** Without a saved tab, Tab mode writes out the chart's own chords and labels them as chords. A transcription needs a source we can check and the right to publish it. A song with a chord nobody has drawn offers no Tab until it has a tab of its own: the hole would read as a rest.

## Listening

- **Detection lives in [ear-engine](https://github.com/acarsondave/ear-engine).** Arpely adds no pitch or chord rules of its own.
- **Never credit the wrong chord.** An extra open string ringing under the right shape, or one string slightly out of tune, can count with a tip. The wrong chord never does, and that includes major for minor. The full policy is in ear-engine's [strictness policy](https://github.com/acarsondave/ear-engine/blob/main/docs/STRICTNESS-POLICY.md).
- **Two matching levels, Strict and Standard.** A looser third level was tried. It added wrong chords and no right ones.
- **A ringing chord counts once.** In a clean chord drill, a strike counts only if its level rose at least 1.1 times and 0.6 s have passed since the last count. Some soft strums over a loud ring are missed.
- **A chord drill ignores what can't have been played.** This only filters what ear-engine names: people talking get named as chords, and so does a string's last ring as it sinks into the room's noise. A named strum counts if its level jumped at least 5 times, or if at least 0.3 of the sound is in notes other than the loudest one. A ring needs that 0.3 too, and has to stand 6 dB above the room (`src/audio/played.ts`). Without the jump, three in ten single-chord strums in a phone recording were lost. Talk still adds a change now and then, and with people talking close to the microphone some real strums are missed.
- **Two strings don't answer the ear quiz.** A chord named from two strings and their overtones is ignored there (`src/audio/twoStrings.ts`). On other players' real notes, laid together two at a time and never used to tune it, wrong answers fell from 117 to 56 of 3,060. The price is about 3 in 1,000 right answers, all with strings muted. Setup's chord step doesn't ask: it also listens for D7 and Fmaj7, which with one string muted often pass for two strings.
- **Strum drills use ear-engine's `StrumDetector`.** In recordings of real players it hears about nine strums in ten; the old method heard fewer than half. Talking near the microphone can still read as strums, so a take whose strums ignore the click scores nothing (`beyondLuck` in `src/audio/groove.ts`).
- **A strum turned down for one string stays turned down, even when its ring then sounds right.** Trusting the ring would count more real changes from C to Am, where the old chord still sounds under the new one. But a finger one fret off can fade to a ring that sounds right too: in simulated drills with one wrong finger, the wrong shapes credited rose from 268 to 313 of 1,800. Six narrower rules either gained nothing or still raised it.
- **Alternate picking is scored on time alone.** The microphone hears when a pick lands, not its direction or angle, so the drill asks for flat then angled and gives each half its own percent. A pick counts within 50 ms of its click, wider than a strum's 30, because single notes are heard less exactly.
- **A strum belongs to the take by its click, not by its time.** A strum is matched to the nearest slot, and counts once that slot's click has been booked (`src/audio/strumGrid.ts`). Cutting by time dropped up strums a few milliseconds late, because the next click isn't booked yet when they are heard, and the drill then called them too quiet.
- **Note drills hear plucks, except Play it back.** That drill keeps the older listener (`src/audio/heldNotes.ts`) because it handles a first note played slightly early. Measure that again before switching it.
- **The app's own sound is told from the player's without trusting the browser's speaker delay.** Not every browser reports it, and a Bluetooth speaker can be 0.3 to 0.4 s late. In Play it back and sung intervals, a note at the pitch the app played last counts only once 0.35 s of the turn have passed, or when the phrase starts on that note and its next note follows (`src/audio/ownNote.ts`). A longer wait loses first notes played early. When a drill cuts the coach off mid-line, the mic ignores the next 0.5 s, or longer if the browser reports a slower speaker (`src/audio/tail.ts`).
- **Riffs place a note by when it was played, not when it was named.** Naming takes about 0.1 s, so using the later time marked right notes as wrong. The rules are in `src/riffs/playhead.ts`.
- **The riff drill calls a note missed only after listening past it.** On a busy device sound arrives up to a second late, and right playing once scored 9%.
- **A riff beat with two or more pitches isn't scored.** The app names one note at a time, so those beats could never be finished. They are shown in grey, and the drill says so before it starts.
- **An earned tempo step speeds up the riff's running line.** It used to start the line over as soon as the last note was heard. That dropped the rest of the bar, so a player who stayed on the beat was marked wrong from then on.
- **The app's guitar and the microphone never run together.** The player stops when the mic turns on, so the app can't score its own sound (`src/audio/ownSound.test.ts`).
- **Safari on a Mac plays files, not an AudioContext.** While a page holds an AudioContext that has run and isn't closed, Safari asks the Mac for 128-frame buffers, whatever `latencyHint` says. Some Macs miss that deadline over and over, the likely reason they play silence. So there the coach, the guitar and the count-in are drawn offline and played by audio elements (`src/audio/files.ts`). Other browsers keep the AudioContext: from files, Chromium starts later, and its joins and tempo changes slip. Drills that listen still need an AudioContext, so their click keeps the small buffers. Each file is a data: address, never blob:. The player asks the page for a blob's pieces, and now and then each waited for the other for 10 s.
- **The chart follows the sound's clock.** Play shows as playing only once sound is really coming out, and a start that fails says why.
- **The guitar never plays beside a video.** The two aren't in time with each other.
- **The tuner and the tuning check follow one string.** They listen through `audioInput.onString`, ear-engine's `StringTracker`. The older tracker's answer moved as a string died away: green came and went, and a low E well out of tune could read as a B. Singing and Play it back keep `onPitch`, because they need every note.
- **Drills follow the tuner when the whole guitar moved, and need standard when its strings moved apart.** Shapes, scales and riffs are drawn for standard's intervals. Half a step down keeps those intervals, so everything the app plays and listens for moves with it, as it does with a capo. In Drop D or an open tuning the same frets are other notes, so the drill and its tuning check ask for standard. The drill names the tuning it listens in whenever the tuner isn't on standard, because a tuning tried once and forgotten would mark every right note wrong. The tuner's A4 counts too, both in what drills hear and in what the app's guitar plays (`src/app/guitarPitch.ts`).
- **The tuner settles before it speaks.** Green needs 200 ms inside 5 cents. Another string takes over as soon as two readings agree, but only once the pitch is 10 cents past the middle between the two. Without that, the name flipped up to 47 times in one ring.
- **Green is what the tuner hears, not what it remembers.** It dims 1.5 s after the last reading. A string can sink under the room's noise while it still rings, and a peg turned then used to leave the green on for good.
- **Headphones that are connected always carry the sound.** On a computer the microphone is the computer's own: opening the headphones' puts them in call mode, which thins the sound and hears a guitar badly. An iPhone plays sound where its microphone is, so listening on the phone would silence the headphones, and there they listen as well. A microphone picked in Settings stays, except a phone's own while headphones or an interface are connected. There are only names and sample rates to go on (`src/audio/headset.ts`, `src/audio/micChoice.ts`). If a computer's mic gives nothing but exact zeros for two seconds (a closed laptop's, say), Arpely goes back to the browser's choice, and doesn't move to that mic again until the page reloads. Firefox is left alone: its prompt already asks which microphone to use.
- **A timer's metronome doesn't need the microphone.** Nothing listens during a timer, so the click plays through the speaker alone (`src/audio/clickTrack.ts`). Drills that listen click on the microphone's clock, which is what they measure against.
- **The microphone belongs to the surface that turned it on.** `src/audio/lease.ts` turns it off on close only if that surface started it.
- **A tune is found one line at a time: hear it, sing it, find it.** Then the whole of it without the tab. The microphone is closed while the player sings, so a voice can't be marked as a string.
- **A found note is drawn where the tune's tab has it.** The microphone knows the pitch and not the string. The exercise stays in one position, which its first note names, so one place per pitch is right for a hand that stays there.
- **Starting a tune over costs nothing, and a lost note may cost one more try.** Going on with one note unheard and starting over can sound alike. Only notes that were played are written, so a note the microphone lost isn't filled in.
- **Only found notes are drawn or read out.** The tab marks when the next note comes, never where it is. A replay lights up found notes only.
- **The last tune comes back on a later day, from memory, until it was played whole.** Bringing it back is what makes it stay.

## Coach voice

- **Every line is recorded ahead of time.** Nothing is synthesised on the device, and lines never contain chord names, numbers from your session or task names.
- **The count-in is part of the beat.** "Three, two, one" runs at the tempo the drill is about to click at (`src/practice/countTempo.ts`), and the first click lands where a fourth word would (`src/audio/countedIn.ts`). A microphone prompt or a tuning check comes before the count, never between it and the drill. A busy device's sound falls behind the screen, so the lights wait for the voice; with the voice off or its clips missing they go on alone. The mic is deaf to the last word until the drill's first beat (`src/audio/tail.ts`).
- **Headphones are measured once, with one side held to the mic.** The mic can't hear a click that plays in someone's ears, and browsers can leave a wireless link's fifth of a second out of `outputLatency`. Strums alone can't settle it: a player 70 ms late on a wire looks just like one on time in headphones 70 ms late. So before the first drill or riff scored on the click in a new pair, the mic listens to the click itself for about eight seconds (`src/audio/hearDelay.ts`). The delay is kept on the device for those headphones with that mic (`src/audio/headphonePair.ts`), and Settings measures it again. Notes are placed by the whole way round, out to the ear and back in; the playhead and the metronome go by the way out.
- **For headphones nobody measured, the strums tell what they can.** A drill doesn't wait to hear its click there: Chrome names the output in use, and a phone plays sound where its microphone is (`src/audio/soundOut.ts`). Where neither tells, the mic gives up on the click after 20. Then strums that gather more than 120 ms past the browser's figure are taken as the delay (`src/audio/headphoneDelay.ts`); anything less, or steadily ahead, is the player's own and is scored. A click the mic does hear outranks them. When the browser gives no figure at all, the same steady strums set it, so only steadiness is judged. The lights follow the delay that was found.
- **The coach only claims what the app measured.** It says a tie, a record or a run well below the best, and stays quiet in between.
- **Clips are checked before they ship.** The scripts in `scripts/coach` check the words, the loudness and that the speaker is the right one. `publish.mjs` refuses a clip that skipped a step.
- **Sound plays with an iPhone on silent.** `src/audio/speaker.ts` asks for a playback session just before a sound, and gives it back when the microphone turns on. Safari would otherwise end the recording.
- **The rest and the result run on the clock.** Counted as one-second timers, a busy Mac made a minute's rest eight seconds longer. They still wait for a line being said.
- **A line with no sound is reported.** Otherwise the count sits out the length of a line nobody heard.
- **Each wait before a drill is kept in the diagnostics** (`count-in`), so a count that comes late can be explained from the file.
- **Every drill that listens, and the tuner, writes to the diagnostics, as facts and never as sound.** A riff keeps a row for each note: which step it counted for, or how far it was from the step that wanted it. Ear training keeps the voice score of each note held. Playing a song doesn't open the microphone, and the first-run setup and the headphone check keep nothing.
- **An export starts the next file where the last one ended.** The exported sittings stay on the device until a later file is saved, because a saved file can still get lost. With nothing new, the export gives the last file again. A sitting that goes on after the export is given again in full, and so is one that was cut short to fit. The device keeps 30 sittings or about 8 MB: one evening can be three sittings.

## Data and accounts

- **Practice lives in IndexedDB, and the app works without an account.** An account adds sync through Firebase Auth and Firestore. The Firebase SDK loads only when it is needed.
- **Each change is one read-and-write transaction.** Two open tabs can then never overwrite each other's work.
- **A past day finds its task in the kept routine versions.** So a version is dropped past the newest 50 only when no day needs it for a name. A new length keeps the task, and its best with it; other chords or another tempo make a new one.
- **A ready-made riff keeps only your progress until you edit it.** A note corrected in a later version then still reaches you. When two devices disagree, the newer notes are kept along with the later practice and the higher speed.
- **A riff stores its tempo twice.** `bpm` counts slots a minute, so older versions still play it right, and `tempo` is the beats a minute you see.
- **Practice from Daily Fret keeps arriving.** Both apps share a Firebase project. Arpely reads the old record after sign-in and later on return, and never writes to it. A day already brought across is not taken again, so something you cleared stays cleared.
- **A strum task from Daily Fret carries its own pattern.** Picking a pattern by the task's name alone played another one whenever the name wasn't known. A pattern Arpely can't count makes the task a timer, and its note says which pattern it was.
- **An old score nobody can place is left out.** Daily Fret filed strum and picking scores by tempo, not by task. A score goes to the task whose record it was written with, or the only one that could have played it (`src/account/legacyTakes.ts`). A missing score is incomplete; one on the wrong task is wrong.
- **The theme choice is in localStorage.** It has to be read before the first paint, or the wrong theme flashes.

## Interface

- **Design tokens only.** `arpely/tokens-only` in `eslint.config.js` rejects raw colours, sizes and durations. See [DESIGN.md](DESIGN.md).
- **Safari 17.5, Chrome 123 and Firefox 120 are the oldest supported browsers.** Every colour uses CSS `light-dark()`, which older browsers can't read.
- **Tablets use the phone layout.** The desktop shell starts at 1024 px.
- **Segmented controls are radio groups, not tabs.** They change a setting and have no panel to announce.
- **An open dialog makes the rest of the app inert.** That keeps screen readers inside it, which a keyboard trap alone does not.
- **Icons are Hugeicons free, through `src/ui/icons.ts`.** Missing guitar icons are drawn in `src/ui/glyphs`.
- **The tuner's needle moves itself.** It glides to the latest reading once a frame, outside React (`src/tuner/Gauge.tsx`). A CSS transition restarted by every reading never arrived, and redrawing the tuner for every cent dropped frames on slow phones.

## Build and offline

- **No router library.** The routes are few and simple, and `src/app/router.tsx` is short.
- **ear-engine is copied into `vendor/`.** It lives inside a workspace and its build output isn't in git, so npm can't install it from there. Update it with `scripts/sync-ear-engine.sh <sha>` and never edit the copy.
- **Pages come from the network first.** A new version waits until you accept it, so code never changes under a running session.
- **Offline files arrive in two parts.** Installing takes only what starts the app. Guitar notes and art follow when the app is idle.
- **File length and lint suppressions can only go down.** `npm run ratchet` enforces it.
- **knip fails the build on unused code.** Exports used only by tests are fine.
