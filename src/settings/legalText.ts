// The privacy, terms and contact pages. One source for the
// app's pages (Legal.tsx) and the HTML each path serves before the app starts (scripts/seo.ts), so a reader
// without JavaScript gets the same words. `**x**` is a bold lead-in; the support address becomes a mail link.

export type LegalId = 'privacy' | 'terms' | 'contact';

/** A paragraph, or a list: `ol` numbered, `ul` bulleted. */
export type LegalBlock = string | { ol: string[] } | { ul: string[] };

/** The effective date is in legalDate.ts. */
export type LegalDoc = { title: string; blocks: LegalBlock[] };

export const SUPPORT_EMAIL = 'support@arpely.com';
const ADDRESS = 'ACARSON LLC, 271 W. Short St, Lexington, KY 40507';
/** What must appear on the legal pages only: the email and each part of the address. */
export const CONTACT_DETAILS = [SUPPORT_EMAIL, 'ACARSON', 'Short St', '40507', ...ADDRESS.split(', ')];

export const LEGAL: Record<LegalId, LegalDoc> = {
  privacy: {
    title: 'Privacy',
    blocks: [
      'Arpely is a guitar practice app run by ACARSON LLC ("we"). This page explains what it keeps and why.',
      '**You can use Arpely without an account.** Your routines, practice history, notes and settings are then stored only in your browser on your device. We never see them.',
      '**If you sign in**, we keep:',
      {
        ul: [
          'your email address and a securely hashed password, through Google Firebase Authentication;',
          'a copy of your practice data (routines, daily ticks, notes, drill scores, songs, riffs and settings), through Google Firestore, so it syncs between your devices.',
        ],
      },
      'If you used Daily Fret with the same email, your Daily Fret practice is copied into Arpely when you sign in, and so are the days you practise there later. Your Daily Fret data stays as it was.',
      '**Microphone and camera.** The tuner and listening features process sound on your device, as you play. Audio is never recorded, uploaded or stored. Practice videos you film stay on the device that filmed them and are never uploaded or synced.',
      "**What we don't do.** No ads, no selling or renting your data, no advertising trackers.",
      "**Who processes data for us.** Google (Firebase) stores account and sync data, and Cloudflare serves the website. Both process it only to run the service. When you play along to a song's recording or watch a lesson, the video comes from YouTube, and Google's privacy policy applies to it.",
      `**Your choices.** You can export your practice as a file from Settings at any time. To delete your account and all synced data, email ${SUPPORT_EMAIL} from your account's address and we will delete it within 30 days. Data stored only on your device can be removed by clearing the app's site data in your browser.`,
      "**Children.** Arpely is not directed at children under 13, and we don't knowingly collect their data.",
      '**Changes.** If this policy changes in a way that matters, we will say so in the app before the change applies.',
      `Contact: ${SUPPORT_EMAIL}, ${ADDRESS}.`,
    ],
  },
  terms: {
    title: 'Terms',
    blocks: [
      'By using Arpely you agree to these terms with ACARSON LLC.',
      {
        ol: [
          "**The service.** Arpely helps you plan and track guitar practice. It is provided as is, and features may change. We aim for it to work well, but we don't guarantee it will always be available or free of errors.",
          '**Your account.** Keep your password safe. You are responsible for activity on your account. Give a real email so you can recover it.',
          '**Your content.** Your routines, notes and practice data stay yours. You give us permission to store and sync them only to run the service for you.',
          "**Fair use.** Don't misuse the service: don't try to access other people's data, disrupt the service, or use it for anything unlawful.",
          '**Health.** Practice sensibly. Stop if you feel pain or strain. Arpely is not medical or professional advice.',
          '**Liability.** To the extent the law allows, ACARSON LLC is not liable for indirect or consequential losses, or for lost practice data. Keep an export if your data matters to you. Our total liability is limited to US$50.',
          '**Ending.** You can stop using Arpely and ask us to delete your account at any time. We may suspend accounts that break these terms.',
          '**Law.** These terms are governed by the laws of the State of Kentucky, USA.',
          '**Changes.** We will give notice in the app before material changes apply.',
        ],
      },
      "**Sounds.** The guitar you hear is real recordings their makers gave to the public domain (CC0): the acoustic and the nylon are the Meta Steel Guitar and Meta Nylon Guitar from Meta Open Sound (github.com/facebookincubator/Meta-open-sound), the electric is FreePats' Electric Guitar FSBS (github.com/freepats/electric-guitar-FSBS-clean). The headstocks in the tuner and setup are renders of two 3D models, both CC\u00A0BY\u00A04.0 (creativecommons.org/licenses/by/4.0), modified: \"Acoustic Guitar - steel string\" by Glowbox 3D (sketchfab.com/3d-models/acoustic-guitar-steel-string-a8424727a3d54df89d4716966b4ab2ba), logo removed and re-lit, and \"Ibanez RG 270 DX\" by Voldepreuss (sketchfab.com/3d-models/ibanez-rg-270-dx-aa5a6604778a44909e2648fcc9143214), refinished and re-lit. Neither author endorses Arpely. The metronome on an empty Today is a render of Grab3D's \"Metronome\" (grab3d.com/models/music/metronome), CC0. The doodles behind the main screens are Khushmeen Sidhu's Doodle Icons (khushmeen.com/icons.html), CC0.",
      "**Coach voice.** The coach speaks with generated voices, not recordings of real people. They are made with Qwen3-TTS by the Qwen team (github.com/QwenLM/Qwen3-TTS, Apache\u00A02.0), Spero-1 (github.com/0daycloud/spero-1, Apache\u00A02.0) and Ming-TTS by inclusionAI (github.com/inclusionAI/Ming-3.0-tts, MIT). None of their makers endorses Arpely.",
      `Contact: ${SUPPORT_EMAIL}.`,
    ],
  },
  contact: {
    title: 'Contact',
    blocks: [
      `Questions, bugs or ideas: ${SUPPORT_EMAIL}. We usually reply within two working days.`,
      `Account deletion: email us from your account's address and write "Delete my account".`,
      `${ADDRESS}.`,
    ],
  },
};

export type Run = { text: string; bold?: boolean; mail?: boolean; path?: boolean };

/* A source address like creativecommons.org/licenses/by/4.0: a domain, then a path. Its brackets and a following ',' or
   '.' ride along, so they never sit alone at a line's start or end beside the part boxes (PATH_PART). */
const PATH = /(\(?(?:[\w-]+\.)+[a-z]{2,}\/[\w./-]*[\w/]\)?[,.]?)/;

/** A path cut after each slash, so a narrow column breaks it at a path boundary rather than inside "4.0". */
export const pathParts = (path: string) => path.match(/[^/]+\/?/g) ?? [path];

/* Each part is one box: it moves to the next line whole ("Meta-open-sound" never splits at a hyphen), and only a
   part wider than the column (a long hash slug, or any part under large text) wraps inside itself. */
export const PATH_PART = 'inline-block max-w-full';

/** A block's text as runs: bold lead-ins, the support address and source paths split out, for React and for HTML alike. */
export function runsOf(text: string): Run[] {
  const runs: Run[] = [];
  for (const [i, part] of text.split(/\*\*(.+?)\*\*/).entries()) {
    if (i % 2) runs.push({ text: part, bold: true });
    else
      for (const [j, piece] of part.split(SUPPORT_EMAIL).entries()) {
        if (j) runs.push({ text: SUPPORT_EMAIL, mail: true });
        for (const [k, bit] of piece.split(PATH).entries()) if (bit) runs.push(k % 2 ? { text: bit, path: true } : { text: bit });
      }
  }
  return runs;
}
