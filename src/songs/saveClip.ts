import type { Clip } from "../store/db";
import { ANGLE } from "./footage";

/* Getting a clip out of the app. Clips live on this device only, so this is how one survives a new phone or reaches
 * a teacher. */

export type Saved = "shared" | "cancelled" | "downloaded";

const two = (n: number) => String(n).padStart(2, "0");

/** "Arpely 2026-12-24 18.05 Fretting hand.mp4": sorts by day, and holds nothing a file name can't. */
export function clipFileName(clip: Clip): string {
  const at = new Date(clip.at);
  const day = [at.getFullYear(), two(at.getMonth() + 1), two(at.getDate())].join("-");
  const type = clip.video.type.startsWith("video/mp4") ? "mp4" : "webm";
  return `Arpely ${day} ${two(at.getHours())}.${two(at.getMinutes())} ${ANGLE[clip.view]}.${type}`;
}

/**
 * iPhone and iPad only: their share sheet holds "Save Video" and "Save to Files", and an app on the home screen has
 * no downloads list. Android's sheet offers other apps and no sure way to save, so it downloads as a computer does.
 * An iPad calls itself a Mac; the touch points give it away.
 */
const savesByShareSheet = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** Call straight from the tap: the share sheet opens only inside one, so nothing may be awaited before it. */
export async function saveClip(clip: Clip): Promise<Saved> {
  // The codec list a recorder adds to the type means nothing to whatever opens the file.
  const file = new File([clip.video], clipFileName(clip), {
    type: clip.video.type.split(";")[0],
  });
  if (savesByShareSheet() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return "shared";
    } catch (e) {
      const why = e instanceof DOMException ? e.name : "";
      // Closed again, or a second tap while the sheet is already open.
      if (why === "AbortError" || why === "InvalidStateError") return "cancelled";
      if (why === "NotAllowedError") throw new Error("The share sheet didn't open. Try again.", { cause: e });
      throw e;
    }
  }
  // A download that can't be read fails where the page never hears of it, so the bytes are tried here first.
  if (!file.size) throw new Error("The video is empty");
  await file.slice(0, 1).arrayBuffer();
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.click();
  // Safari reads the file after the click returns, and a long clip takes it a while.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return "downloaded";
}
