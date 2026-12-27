import type { RefObject } from "react";
import {
  Check,
  Columns,
  DownloadSimple,
  Pause,
  Play,
  PushPin,
  Trash,
  FileMissing,
  WarningCircle,
} from "../ui/icons";
import { Button } from "../ui/Button";
import { KeyHint } from "../ui/Kbd";
import { Seg } from "../ui/Seg";
import type { Clip } from "../store/db";
import { ANGLE, sittingDate } from "./footage";
import { Scrub } from "./footageParts";
import { Film } from "./clipMedia";

/* Footage's stage: the picked clip, or two takes of one view side by side, with its controls. */

export type Speed = "0.5" | "1";
const SPEEDS = [
  { value: "0.5" as const, label: "½×" },
  { value: "1" as const, label: "1×" },
];

type StageProps = {
  desk: boolean;
  sel: Clip;
  other?: Clip;
  earlier: Clip[];
  speed: Speed;
  setSpeed: (s: Speed) => void;
  onPick: (id: string) => void;
  playing: boolean;
  pos: number;
  total: number;
  onToggle: () => void;
  onSeek: (t: number) => void;
  onCompare: () => void;
  onPin: () => void;
  onSave: () => void;
  /** This clip's copy just went to the downloads. */
  saved: boolean;
  onDelete: () => void;
  confirming: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  mainRef: RefObject<HTMLVideoElement | null>;
  vsRef: RefObject<HTMLVideoElement | null>;
  onTime: (t: number) => void;
  onPlaying: (on: boolean) => void;
  onEnded: () => void;
  onMissing: (id: string) => void;
  /** The picked clip's file is gone: the stage offers Remove instead of a dead player. */
  lost: boolean;
};

/** Ticks once the copy is in the downloads. A phone puts it in the header: the row under the clip has no room left. */
export function SaveButton({
  desk,
  saved,
  onSave,
}: {
  desk: boolean;
  saved: boolean;
  onSave: () => void;
}) {
  const Icon = saved ? Check : DownloadSimple;
  return (
    <button
      type="button"
      onClick={onSave}
      aria-label="Save a copy"
      className={`press grid shrink-0 place-items-center ${desk ? "size-13" : "size-11"}`}
    >
      <span
        className={`grid place-items-center rounded-full bg-cell2 ${saved ? "text-ok" : "text-label"} ${desk ? "hover-fill size-13" : "size-9"}`}
      >
        <Icon size={desk ? 22 : 20} aria-hidden />
      </span>
    </button>
  );
}

export function Stage(p: StageProps) {
  const { desk, sel, other } = p;
  const compare = !!other;
  // A single desktop frame stops where its controls would fall off a short window.
  const frameMax =
    desk && !compare ? "calc((100dvh - var(--footage-chrome)) * 16 / 9)" : undefined;
  const big = desk ? "aspect-video" : compare ? "aspect-video" : "aspect-[4/3]";
  const play = (
    <button
      type="button"
      onClick={p.onToggle}
      aria-label={p.playing ? "Pause" : "Play"}
      className="press grid size-14 shrink-0 place-items-center rounded-full bg-tint text-on-tint shadow-lg shadow-tint/30"
    >
      {p.playing ? (
        <Pause size={26} weight="fill" aria-hidden />
      ) : (
        <Play size={26} weight="fill" aria-hidden />
      )}
    </button>
  );
  const holdable = p.earlier.length > 0;
  const hold = (
    <Button
      kind="tonal"
      className={desk ? "h-13" : "h-13 min-w-0 flex-1 max-narrow:px-3 max-narrow:[&>svg]:hidden"}
      disabled={!holdable}
      onClick={p.onCompare}
    >
      {/* The design's phrase needs ~180px and a phone row leaves ~130, so phones say the mode's name; at 320 even
          the icon has to go. */}
      <Columns size={20} aria-hidden />
      {desk ? "Hold against earlier" : "Compare"}
    </Button>
  );
  const keep = (
    <button
      type="button"
      onClick={p.onPin}
      aria-label="Keep"
      aria-pressed={!!sel.kept}
      className={`press grid size-13 shrink-0 place-items-center rounded-full ${sel.kept ? "bg-tint text-on-tint" : `bg-cell2 text-label ${desk ? "hover-fill" : ""}`}`}
    >
      <PushPin size={22} weight={sel.kept ? "fill" : undefined} aria-hidden />
    </button>
  );
  const del = (
    <button
      type="button"
      onClick={p.onDelete}
      aria-label="Delete clip"
      className={`press grid size-13 shrink-0 place-items-center rounded-full ${p.confirming ? "bg-bad/15 text-bad ring-2 ring-bad" : `bg-cell2 text-bad ${desk ? "hover-fill" : ""}`}`}
    >
      <Trash size={22} aria-hidden />
    </button>
  );
  const save = (
    <SaveButton desk saved={p.saved} onSave={p.onSave} />
  );
  const speed = (
    <Seg
      className={desk ? "w-40" : "min-w-0 flex-1"}
      label="Speed"
      options={SPEEDS}
      value={p.speed}
      onChange={p.setSpeed}
      tone="neutral"
      big={!desk}
    />
  );
  const picks = (
    <div className="flex gap-1.5">
      {p.earlier.slice(0, 3).map((c) => (
        <button
          key={c.id}
          type="button"
          aria-pressed={c.id === other?.id}
          onClick={() => p.onPick(c.id)}
          className={`press num h-11 rounded-full px-3.5 text-subhead font-semibold ${c.id === other?.id ? "bg-tint text-on-tint" : `bg-cell2 text-label ${desk ? "hover-fill" : ""}`}`}
        >
          {sittingDate(c.at)}
        </button>
      ))}
    </div>
  );

  return (
    <section
      className={
        desk
          ? "flex min-h-0 flex-col justify-center gap-4 px-[clamp(--spacing(6),2.6vw,--spacing(12))] py-6"
          : "flex w-full flex-col gap-3 pb-4"
      }
      aria-label={`${ANGLE[sel.view]}, ${sittingDate(sel.at)}, Technique check`}
    >
      {desk && (
        <div className="flex items-baseline gap-3">
          <h2 className="text-title2 font-bold tracking-tight">
            {ANGLE[sel.view]}
          </h2>
          <span className="num text-callout text-label2">
            {sittingDate(sel.at)} · Technique check
          </span>
        </div>
      )}
      {p.lost ? (
        <div
          className={`${big} flex w-full flex-col items-center justify-center gap-1 rounded-panel text-label2 outline-[1.5px] -outline-offset-[1.5px] outline-label3-graphic outline-dashed`}
          style={{ maxWidth: frameMax }}
        >
          <FileMissing size={desk ? 32 : 28} aria-hidden />
          <span className="text-callout font-semibold">File missing</span>
          {/* No confirm here: the file is already gone, so Remove only clears its entry. */}
          <button
            type="button"
            onClick={p.onConfirm}
            className="press h-11 rounded-full px-4 text-subhead font-semibold text-tint-text"
          >
            Remove
          </button>
        </div>
      ) : (
        <>
          <div
            className={`grid ${desk ? "gap-3" : "gap-2"} ${compare && desk ? "grid-cols-2" : ""}`}
            style={{ maxWidth: frameMax }}
          >
            <Film
              key={sel.id}
              clip={sel}
              videoRef={p.mainRef}
              caption={compare ? sittingDate(sel.at) : undefined}
              className={`${big} w-full rounded-panel`}
              onTime={p.onTime}
              onPlaying={p.onPlaying}
              onEnded={p.onEnded}
              onMissing={() => p.onMissing(sel.id)}
            />
            {other && (
              <Film
                key={other.id}
                clip={other}
                videoRef={p.vsRef}
                caption={sittingDate(other.at)}
                className="aspect-video w-full rounded-panel"
                onEnded={p.onEnded}
                onMissing={() => p.onMissing(other.id)}
              />
            )}
          </div>
          <div className="flex flex-col gap-3" style={{ maxWidth: frameMax }}>
            <Scrub pos={p.pos} total={p.total} onSeek={p.onSeek} desk={desk} />
            <div className="flex items-center gap-2.5">
              {desk ? (
                <KeyHint label={p.playing ? "Pause" : "Play"} keys={["Space"]}>
                  {play}
                </KeyHint>
              ) : (
                play
              )}
              {compare ? (
                desk ? (
                  <>
                    {speed}
                    <span className="flex-1" />
                    <span className="text-subhead text-label2">Earlier</span>
                    {picks}
                  </>
                ) : (
                  speed
                )
              ) : desk ? (
                <>
                  <KeyHint label="Hold against earlier" keys={["C"]}>
                    {hold}
                  </KeyHint>
                  <span className="flex-1" />
                  <KeyHint label="Keep" keys={["K"]}>
                    {keep}
                  </KeyHint>
                  <KeyHint label="Save a copy" keys={["S"]}>
                    {save}
                  </KeyHint>
                  <KeyHint label="Delete clip" keys={["⌫"]} side="top-end">
                    {del}
                  </KeyHint>
                </>
              ) : (
                <>
                  {hold}
                  {keep}
                  {del}
                </>
              )}
            </div>
            {compare && !desk && (
              <div className="flex items-center gap-2 text-subhead text-label2">
                Earlier
                {picks}
              </div>
            )}
            {p.confirming && !desk && (
              <div
                role="alert"
                className="b3-in rounded-card bg-bad/10 p-4 shadow-[inset_0_0_0_1.5px_color-mix(in_oklab,var(--bad)_45%,transparent)]"
              >
                <div className="flex items-center gap-2 text-body font-semibold">
                  <WarningCircle
                    size={20}
                    weight="bold"
                    className="text-bad"
                    aria-hidden
                  />
                  Delete this clip for good?
                </div>
                <div className="mt-1 text-subhead text-label2">
                  It is only on this device.
                </div>
                <div className="mt-3 flex gap-2.5">
                  <Button kind="plain" size="desk" onClick={p.onCancel}>
                    Cancel
                  </Button>
                  <Button kind="end" size="desk" onClick={p.onConfirm}>
                    <Trash size={18} aria-hidden />
                    Delete
                  </Button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
