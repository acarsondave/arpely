# Contributing to Arpely

## Report a problem

Open an issue and say what you played, what the app showed, and which browser, device and microphone you used. If it heard the wrong thing, name the drill and the chords or notes. Issues are public, so only attach recordings you made yourself.

If a chord or note is misheard everywhere in the app, the fix probably belongs in [ear-engine](https://github.com/acarsondave/ear-engine), the library that does the listening.

## Send a change

For anything bigger than a bug fix, open an issue first so we can agree on it before you spend time.

1. Fork the repo and make a branch.
2. Install, and check that everything works before you change it. The second line downloads the browsers the checks run in:

   ```sh
   npm ci
   npx playwright-core install chromium webkit
   npm run verify:smoke
   ```

3. Make one change per pull request. A fix and an unrelated tidy-up are two pull requests.
4. While you work, `npm run lint:changed` and `npm run test:changed` check only what your branch touched.
5. Before you open the pull request, run `npm run check`. It runs the types, docs, lint, unused code, tests and build. There is no hosted CI, so this run is the one that counts.
6. Say what problem the change solves and how you tried it. If the screen changed, add screenshots of phone (390 px) and desktop (1440 px), light and dark. `npm run verify -- today` takes them for you.

## Where things are written down

- [docs/DESIGN.md](docs/DESIGN.md): colours, type, spacing, motion and how the app shows right and wrong. Read it before changing anything you can see.
- [docs/DECISIONS.md](docs/DECISIONS.md): choices that look odd until you know the reason.
- [docs/ASSETS.md](docs/ASSETS.md): every sound, picture and voice we didn't make, with its licence.

## Code

- **Use what exists.** Look for a component, hook or token before you add one.
- **Design tokens only.** Lint rejects raw colours, sizes, durations and easing.
- **No detection in this repo.** Only `src/audio` may open the microphone or import ear-engine, and only `src/app/camera.ts` may open the camera. Lint enforces both.
- **Handle failure.** A microphone that is denied, quiet or unplugged is a normal state.
- **Comments say why.** The code already says what.
- **Files only get shorter.** `npm run ratchet` fails when a file grows past its limit in `scripts/ratchet.json`. Split the file instead of raising the limit. After you shorten one, run `npm run ratchet -- --update`.
- **Dependencies need a reason.** Say in the pull request why the existing tools can't do the job.

## Tests

Test what could break for someone practising: what the app hears, how it scores, timing, and saved progress. Avoid tests that only repeat the code through mocks.

## Words on screen

If the screen can show something, don't also say it. Keep text short and plain, with no exclamation marks or em dashes.

## Sounds, art and songs

Only add something if its licence allows commercial use and sharing. Record it in `docs/ASSETS.md`, and in `THIRD_PARTY_NOTICES.md` if the licence asks for a notice. Songs hold chords and strumming only, never lyrics.

## AI tools

You can use them. You are responsible for every line you send, so read it, run it and trim it first.

## Licence

By sending a change you agree that it is licensed under [Apache-2.0](LICENSE), like the rest of the project.
