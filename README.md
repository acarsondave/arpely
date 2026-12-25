<h1 align="center">Arpely</h1>

<p align="center">
  A guitar practice app that hears what you play and tells you whether it was right.
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/today-dark.webp">
    <img src="docs/images/today-light.webp" alt="Today's practice in Arpely: a routine of seven tasks, the week's minutes and the next chord shape">
  </picture>
</p>

Arpely gives you a short routine for the day and listens through your microphone while you play it. It counts chord changes, checks strums against the beat and keeps your history, so you can see what is getting better.

It runs in the browser on phone and desktop, installs like an app and works offline. You don't need an account. Sound is analysed on your device and never uploaded. Playing along to a song's recording loads YouTube's player.

**Use it now at [arpely.com](https://arpely.com).**

## What you can do with it

- **Follow a daily routine**, alone or with a spoken coach that takes you from task to task.
- **Drill chord changes** and see every change counted as you play it.
- **Practise strumming** against a click and see which strums were early or late.
- **Play songs** from a chord chart that moves with the beat, at a slower speed or in a loop.
- **Train your ear and learn the neck** with note, interval, chord and scale drills.
- **Tune up**, in standard and other tunings.

<table>
  <tr>
    <td width="68%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/images/song-dark.webp">
        <img src="docs/images/song-light.webp" alt="A song's chord chart with its strumming pattern, sections and speed control">
      </picture>
    </td>
    <td width="32%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/images/progress-dark.webp">
        <img src="docs/images/progress-light.webp" alt="Progress on a phone: streak, practice time and a calendar of practice days">
      </picture>
    </td>
  </tr>
</table>

The screenshots show the app's built-in sample data.

## Run it

You need [Node](https://nodejs.org) 22.18 or newer.

```sh
git clone https://github.com/acarsondave/arpely.git
cd arpely
npm ci
npm run dev
```

Open http://localhost:5173, allow the microphone and play something. Practice is saved in your browser.

To see the app with some history in it, open http://localhost:5173/?case=b2-today. This replaces the practice saved at that address with sample data.

### Accounts and sync (optional)

Without any setup, the app runs with accounts turned off. To work on them, create a Firebase project with email and password sign-in and Firestore, copy `.env.example` to `.env.local` and fill in your web app's values. Then deploy the database rules:

```sh
npx firebase-tools deploy --only firestore:rules --project your-project-id
```

These values reach every browser that opens the app, so they are not secret. The rules are what protect people's data.

## How it listens

The listening is done by [ear-engine](https://github.com/acarsondave/ear-engine), a separate library that names pitches, chords and strums in real time. A copy is in `vendor/`. Arpely decides what to ask for, what counts and what to show you.

One rule shapes most of it: it is better to miss a right chord than to praise a wrong one.

## Find your way around

| Path | What is there |
|---|---|
| `src/audio` | Microphone, scoring, click and coach. The only code that touches ear-engine |
| `src/drills`, `src/practice` | The drills and the session that runs them |
| `src/today`, `src/songs`, `src/progress`, `src/tuner`, `src/settings` | The screens |
| `src/riffs` | Practising riffs from guitar tab |
| `src/plan` | The course, songs and today's plan |
| `src/store`, `src/account` | Saved practice, sign-in and sync |
| `src/ui` | Shared components, icons and tokens |
| `src/worker`, `src/sw` | Serving and offline use |
| `scripts` | Checks, build steps and the coach's voice tools |

Built with React, TypeScript, Vite and Tailwind.

## Contributing

Start with [CONTRIBUTING.md](CONTRIBUTING.md). Reports from real guitars, rooms and phones help most, because simulated sound only goes so far.

## Licence

[Apache-2.0](LICENSE). Sounds, art, fonts and voices made by others are credited in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and [docs/ASSETS.md](docs/ASSETS.md).

The course follows the order of [JustinGuitar](https://www.justinguitar.com)'s beginner lessons and links to them. Arpely is not affiliated with JustinGuitar and contains none of its lesson text.

Arpely grew out of [Daily Fret](https://github.com/acarsondave/daily-fret), an earlier app by the same author.
