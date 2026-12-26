import { afterEach, describe, expect, it, vi } from "vitest";
import type { Clip } from "../store/db";
import { clipFileName, saveClip } from "./saveClip";

const clip = (video = new Blob(["film"], { type: "video/mp4;codecs=avc1" })): Clip => ({
  id: "c",
  check: "k",
  at: new Date(2026, 11, 4, 8, 5).getTime(),
  view: 1,
  seconds: 25,
  video,
});

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)";
const ANDROID = "Mozilla/5.0 (Linux; Android 15) Chrome/130.0.0.0 Mobile";

function on(userAgent: string, maxTouchPoints: number, share = vi.fn<(data: ShareData) => Promise<void>>(async () => {})) {
  vi.stubGlobal("navigator", { userAgent, maxTouchPoints, canShare: () => true, share });
  const names: string[] = [];
  vi.stubGlobal("URL", { createObjectURL: () => "blob:x", revokeObjectURL: () => {} });
  vi.stubGlobal("document", {
    createElement: () => ({
      download: "",
      click() {
        names.push(this.download);
      },
    }),
  });
  vi.stubGlobal("setTimeout", () => 0);
  return { share, names };
}
afterEach(() => vi.unstubAllGlobals());

const NAME = "Arpely 2026-12-04 08.05 Fretting hand.mp4";

describe("saving a clip", () => {
  it("names the file by day, time and view", () => {
    expect(clipFileName(clip())).toBe(NAME);
    expect(clipFileName(clip(new Blob(["f"], { type: "video/webm;codecs=vp9" })))).toMatch(/\.webm$/);
  });

  it("opens the share sheet on an iPhone, and on an iPad that calls itself a Mac", async () => {
    for (const [agent, touch] of [[IPHONE, 5], [MAC, 5]] as const) {
      const { share, names } = on(agent, touch);
      const saving = saveClip(clip());
      // Inside the tap: nothing was awaited first.
      expect(share).toHaveBeenCalledOnce();
      const [file] = share.mock.calls[0]?.[0].files ?? [];
      expect([file?.name, file?.type]).toEqual([NAME, "video/mp4"]);
      expect(await saving).toBe("shared");
      expect(names).toEqual([]);
    }
  });

  it("downloads on a computer and on Android, even where a share sheet exists", async () => {
    for (const [agent, touch] of [[MAC, 0], [ANDROID, 5]] as const) {
      const { share, names } = on(agent, touch);
      expect(await saveClip(clip())).toBe("downloaded");
      expect(share).not.toHaveBeenCalled();
      expect(names).toEqual([NAME]);
    }
  });

  it("takes a closed share sheet as an answer, and anything else as a failure", async () => {
    on(IPHONE, 5, vi.fn(async () => { throw new DOMException("closed", "AbortError"); }));
    expect(await saveClip(clip())).toBe("cancelled");
    on(IPHONE, 5, vi.fn(async () => { throw new DOMException("already open", "InvalidStateError"); }));
    expect(await saveClip(clip())).toBe("cancelled");
    on(IPHONE, 5, vi.fn(async () => { throw new DOMException("no", "NotAllowedError"); }));
    await expect(saveClip(clip())).rejects.toThrow("The share sheet didn't open. Try again.");
    on(IPHONE, 5, vi.fn(async () => { throw new DOMException("disk", "DataError"); }));
    await expect(saveClip(clip())).rejects.toThrow("disk");
  });

  it("fails when the video can’t be read, instead of handing over a dead download", async () => {
    const { names } = on(MAC, 0);
    await expect(saveClip(clip(new Blob([], { type: "video/mp4" })))).rejects.toThrow("empty");
    expect(names).toEqual([]);
  });
});
