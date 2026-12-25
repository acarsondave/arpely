import {
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { CaretLeft, FileMissing, PushPin, X } from "../ui/icons";
import { KeyHint } from "../ui/Kbd";
import type { Clip } from "../store/db";
import { ANGLE, clipLength, sittingDate, type Month } from "./footage";
import { Frame } from "./clipMedia";

/* Footage's parts, for phone and desktop. */

const chip =
  "num absolute rounded-md bg-video-chip px-1.5 py-0.5 font-semibold text-on-video";

/** A clip's poster in the shelf; a file the browser can no longer read shows as missing, with Remove. */
export function Poster({
  clip,
  on,
  missing,
  desk,
  onOpen,
  onMissing,
  onRemove,
}: {
  clip: Clip;
  on?: boolean;
  missing: boolean;
  desk: boolean;
  onOpen: () => void;
  onMissing: () => void;
  onRemove: () => void;
}) {
  const text = desk ? "text-subhead" : "text-footnote";
  if (missing)
    return (
      <div
        role="group"
        aria-label={`${ANGLE[clip.view]}, file missing`}
        className="flex aspect-[4/3] flex-col items-center justify-center gap-0.5 rounded-xl text-label2 outline-[1.5px] -outline-offset-[1.5px] outline-label3-graphic outline-dashed"
      >
        {desk && <FileMissing size={22} aria-hidden /> /* a phone tile is too short for it */}
        <span className={`${text} font-semibold`}>{desk ? "File missing" : "Missing"}</span>
        <button
          type="button"
          onClick={onRemove}
          className={`press ${desk ? "hover-fill -mt-1 -mb-3 h-8 rounded-full" : "-mt-2 -mb-3 h-11"} px-3 ${text} font-semibold text-tint-text`}
        >
          Remove
        </button>
      </div>
    );
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${ANGLE[clip.view]}, ${clipLength(clip.seconds)}${clip.kept ? ", kept" : ""}`}
      aria-pressed={desk ? !!on : undefined}
      className={`press block w-full rounded-xl text-left ${desk ? "hover-fill" : ""}`}
    >
      <span
        className={`relative block aspect-[4/3] overflow-hidden rounded-xl bg-[color-mix(in_oklab,var(--cell2)_40%,black)] ${on ? "ring-3 ring-tint ring-offset-2 ring-offset-canvas" : ""}`}
      >
        <Frame video={clip.video} onError={onMissing} />
        <span className={`${chip} right-1.5 bottom-1.5 ${text}`}>
          {clipLength(clip.seconds)}
        </span>
        {clip.kept && (
          <span className="absolute top-1.5 left-1.5 grid size-7 place-items-center rounded-full bg-video-chip text-on-video">
            <PushPin size={14} weight="fill" aria-hidden />
          </span>
        )}
      </span>
      <span
        className={`mt-1 block truncate ${text} ${on ? "font-semibold text-label" : "text-label2"}`}
      >
        {ANGLE[clip.view]}
      </span>
    </button>
  );
}

/**
 * The spine: one rule, each month hanging off it with a bar of filmed days over its days. The two newest
 * months open; older ones fold to a "Show n days" until asked.
 */
export function Shelf({
  months,
  desk,
  poster,
}: {
  months: Month[];
  desk: boolean;
  poster: (clip: Clip) => ReactNode;
}) {
  const [shown, setShown] = useState<ReadonlySet<string>>(new Set());
  return (
    <ol
      className="relative ml-2 border-l-2 border-sep pl-5"
      aria-label="Footage by month"
    >
      {months.map((mo, mi) => (
        <li key={mo.key} className="relative pb-6">
          <span
            className={`absolute top-1.5 -left-7.25 size-4 rounded-full border-3 border-canvas ${mi === 0 ? "bg-tint" : "bg-label3"}`}
            aria-hidden
          />
          <header className="flex items-center gap-3">
            <h2 className="text-title3 font-bold">{mo.name}</h2>
            <span
              className={`h-2 ${desk ? "w-20" : "w-24"} overflow-hidden rounded-full bg-cell2`}
              role="img"
              aria-label={`${mo.filmed} of ${mo.days} days filmed`}
            >
              <span
                className="block h-full rounded-full bg-label2"
                style={{ width: `${Math.min(1, mo.filmed / mo.days) * 100}%` }}
              />
            </span>
            <span className="num shrink-0 text-subhead text-label2">
              {mo.filmed} {mo.filmed === 1 ? "day" : "days"}
            </span>
          </header>
          {mi < 2 || shown.has(mo.key) ? (
            <div className="mt-3 flex flex-col gap-4">
              {mo.sittings.map((st) => (
                <section
                  key={st.check}
                  aria-label={`${sittingDate(st.at)}, Technique check`}
                >
                  <div className="flex items-baseline gap-2 text-subhead">
                    <span className="num font-semibold">
                      {sittingDate(st.at)}
                    </span>
                    <span className="truncate text-label2">
                      Technique check
                    </span>
                  </div>
                  <div
                    className={`mt-1.5 grid ${desk ? "grid-cols-[repeat(auto-fill,minmax(--spacing(26),1fr))] gap-2.5" : "grid-cols-3 gap-2"}`}
                  >
                    {st.clips.map((c) => (
                      <div key={c.id}>{poster(c)}</div>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShown(new Set(shown).add(mo.key))}
              className={`press mt-1 h-11 text-subhead font-semibold text-tint-text ${desk ? "hover-fill rounded-full px-2" : ""}`}
            >
              Show {mo.filmed} {mo.filmed === 1 ? "day" : "days"}
            </button>
          )}
        </li>
      ))}
    </ol>
  );
}

/** The clip position. A drag or click seeks; the arrows step a second, Home and End jump to the ends. */
export function Scrub({
  pos,
  total,
  onSeek,
  desk,
}: {
  pos: number;
  total: number;
  onSeek: (t: number) => void;
  desk: boolean;
}) {
  const track = useRef<HTMLDivElement>(null);
  const pct = `${total > 0 ? Math.min(1, pos / total) * 100 : 0}%`;
  const seekAt = (e: PointerEvent<HTMLDivElement>) => {
    const box = track.current?.getBoundingClientRect();
    if (box?.width)
      onSeek(
        Math.max(
          0,
          Math.min(total, ((e.clientX - box.left) / box.width) * total),
        ),
      );
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const to =
      e.key === "ArrowLeft" || e.key === "ArrowDown"
        ? pos - 1
        : e.key === "ArrowRight" || e.key === "ArrowUp"
          ? pos + 1
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? total
              : null;
    if (to === null) return;
    e.preventDefault();
    e.stopPropagation();
    onSeek(Math.max(0, Math.min(total, to)));
  };
  const slider = (
    <div
      ref={track}
      role="slider"
      tabIndex={0}
      aria-label="Clip position"
      aria-valuemin={0}
      aria-valuemax={Math.round(total)}
      aria-valuenow={Math.round(pos)}
      aria-valuetext={`${clipLength(pos)} of ${clipLength(total)}`}
      onKeyDown={onKeyDown}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        seekAt(e);
      }}
      onPointerMove={(e) =>
        e.currentTarget.hasPointerCapture(e.pointerId) && seekAt(e)
      }
      className="relative h-11 w-full cursor-pointer touch-none rounded-full focus-visible:outline-hidden! focus-visible:ring-2 focus-visible:ring-tint"
    >
      <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-cell2" />
      <div
        className="absolute top-1/2 left-0 h-1.5 -translate-y-1/2 rounded-full bg-tint"
        style={{ width: pct }}
      />
      <div
        className="absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-3 border-tint bg-cell"
        style={{ left: pct }}
      />
    </div>
  );
  return (
    <div
      className={`num flex items-center gap-3 ${desk ? "text-subhead" : "text-footnote"} text-label2`}
    >
      <span className="font-semibold text-label">{clipLength(pos)}</span>
      {desk ? (
        <KeyHint label="Seek" keys={["←", "→"]} side="top" className="flex-1">
          {slider}
        </KeyHint>
      ) : (
        <div className="flex-1">{slider}</div>
      )}
      <span>{clipLength(total)}</span>
    </div>
  );
}

/** Phone header: close on the shelf, back on the stage. */
export function PhoneHead({
  back,
  title,
  sub,
  onLeave,
  right,
}: {
  back: boolean;
  title: string;
  sub?: string;
  onLeave: () => void;
  right?: ReactNode;
}) {
  return (
    <header className="flex h-14 shrink-0 items-center gap-2 px-2">
      {back ? (
        <button
          type="button"
          onClick={onLeave}
          aria-label="Back"
          className="press flex h-11 min-w-11 shrink-0 items-center gap-0.5 pr-2 text-body font-semibold text-tint-text"
        >
          <CaretLeft size={22} weight="bold" aria-hidden />
        </button>
      ) : (
        <button
          type="button"
          onClick={onLeave}
          aria-label="Close"
          className="press grid size-11 shrink-0 place-items-center"
        >
          <span className="grid size-9 place-items-center rounded-full bg-cell2 text-label2">
            <X size={18} weight="bold" aria-hidden />
          </span>
        </button>
      )}
      <div className="min-w-0 flex-1 leading-tight">
        <h1 className="truncate text-title3 font-bold tracking-tight">
          {title}
        </h1>
        {sub && (
          <div className="num truncate text-footnote text-label2">{sub}</div>
        )}
      </div>
      {right && (
        <div className="flex shrink-0 items-center gap-1.5 pr-1">{right}</div>
      )}
    </header>
  );
}

/** Desktop header: back to Progress with its Esc hint. */
export function DeskHead({
  onBack,
  actions,
}: {
  onBack: () => void;
  actions?: ReactNode;
}) {
  return (
    <header className="flex h-18 shrink-0 items-center gap-4 border-b border-sep pr-6 pl-3">
      <KeyHint label="Progress" keys={["Esc"]} side="bottom">
        <button
          type="button"
          onClick={onBack}
          aria-label="Progress"
          className="hover-fill grid size-11 place-items-center rounded-full text-tint-text"
        >
          <CaretLeft size={22} weight="bold" aria-hidden />
        </button>
      </KeyHint>
      <h1 className="min-w-0 flex-1 truncate text-title2 font-bold tracking-tight">
        Footage
      </h1>
      {actions && (
        <div className="flex shrink-0 items-center gap-3">{actions}</div>
      )}
    </header>
  );
}
