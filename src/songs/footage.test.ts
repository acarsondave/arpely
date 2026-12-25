import { describe, expect, it } from "vitest";
import type { Clip } from "../store/db";
import { clipOfCheck, earlierTakes, shelve } from "./footage";

const video = new Blob(["v"], { type: "video/webm" });
const clip = (
  id: string,
  check: string,
  at: Date,
  view: Clip["view"],
): Clip => ({ id, check, at: at.getTime(), view, seconds: 25, video });

const dec7 = new Date(2026, 11, 7, 18);
const dec3 = new Date(2026, 11, 3, 9);
const nov14 = new Date(2026, 10, 14, 20);
const clips = [
  clip("n1", "nov", nov14, 1),
  clip("d2", "d7", dec7, 2),
  clip("d0", "d7", dec7, 0),
  clip("d1", "d7", dec7, 1),
  clip("e1", "d3", dec3, 1),
];

describe("footage shelves", () => {
  it("groups by month then sitting, newest first, with filmed days over days so far", () => {
    const months = shelve(clips, new Date(2026, 11, 11));
    expect(
      months.map((m) => [m.days, m.filmed, m.sittings.map((s) => s.check)]),
    ).toEqual([
      [11, 2, ["d7", "d3"]],
      [30, 1, ["nov"]],
    ]);
    expect(months[0]?.sittings[0]?.clips.map((c) => c.id)).toEqual([
      "d0",
      "d1",
      "d2",
    ]);
  });

  it("holds a clip against earlier takes of the same view only", () => {
    const d1 = clips.find((c) => c.id === "d1") as Clip;
    expect(earlierTakes(clips, d1).map((c) => c.id)).toEqual(["e1", "n1"]);
    expect(clipOfCheck(clips, "d7")?.id).toBe("d1");
  });
});
