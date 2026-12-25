import { Check, Record, VideoCamera } from "../ui/icons";
import { Ring } from "../ui/Ring";
import { Still } from "./parts";
import { Frame } from "./clipMedia";
import { Guide, Live, Notice, SECONDS, VIEWS } from "./techniqueParts";
import type { Trouble, View } from "./useTechniqueCheck";

/* The technique check's bodies: the camera frame, desktop's progress column, the three posters before
 * filming and the results after. Shared by phone and desktop; `desk` only changes sizes. */

/** The live picture with its framing guide or the recording chips, or what went wrong instead. */
export function Shot({
  desk,
  view,
  stream,
  framing,
  rolling,
  left,
  trouble,
}: {
  desk: boolean;
  view: View;
  stream: MediaStream | null;
  framing: boolean;
  rolling: boolean;
  left: number;
  trouble: Trouble | null;
}) {
  const v = VIEWS[view];
  if (trouble)
    return (
      <Notice
        desk={desk}
        art={trouble.kind}
        title={trouble.kind === "stopped" ? "Recording stopped" : "Camera didn’t open"}
      >
        {trouble.text}
      </Notice>
    );
  return (
    <Still
      angle={v.a}
      className={`w-full rounded-panel ${desk ? "aspect-video" : "aspect-[3/4]"} ${rolling ? "b3-rec-edge" : ""}`}
    >
      {stream && <Live stream={stream} />}
      {framing && <Guide a={v.a} />}
      {rolling && (
        <>
          <span
            className={`absolute flex items-center gap-1.5 rounded-full bg-video-chip font-bold text-on-video ${desk ? "top-4 left-4 h-9 px-3.5 text-subhead" : "top-3 left-3 h-8 px-3 text-footnote"}`}
          >
            <Record
              size={desk ? 13 : 12}
              weight="fill"
              className="fx-rec text-rec"
              aria-hidden
            />
            REC
          </span>
          <div
            className={`absolute rounded-full bg-video-chip p-1 ${desk ? "top-4 right-4" : "top-3 right-3"}`}
          >
            <Ring
              size={desk ? 76 : 64}
              stroke={desk ? 7 : 6}
              value={(SECONDS - left) / SECONDS}
              color="var(--rec)"
              track="color-mix(in oklab, var(--rec) 25%, black)"
            >
              <span
                className={`num font-bold text-on-video ${desk ? "text-title1" : "text-title2"}`}
                aria-hidden
              >
                {left}
              </span>
            </Ring>
          </div>
        </>
      )}
    </Still>
  );
}

/** Desktop's progress column while filming: each view with its outline, the current one tinted. */
export function Column({ view, kept }: { view: View; kept: (Blob | null)[] }) {
  return (
    <ol className="flex flex-col gap-2" aria-label="Views">
      {VIEWS.map((x, i) => {
        const clip = kept[i];
        const now = i === view;
        return (
          <li
            key={x.name}
            aria-current={now ? "step" : undefined}
            className={`flex items-center gap-3 rounded-card p-2 pr-3 ${now ? "bg-tint/12 shadow-[inset_0_0_0_2px_color-mix(in_oklab,var(--tint)_55%,transparent)]" : "bg-cell"}`}
          >
            <Still angle={x.a} className="aspect-video w-26 shrink-0 rounded-lg">
              {clip ? <Frame video={clip} /> : <Guide a={x.a} />}
            </Still>
            <span
              className={`min-w-0 flex-1 truncate text-body ${now ? "font-bold" : "font-medium"} ${!clip && !now ? "text-label2" : ""}`}
            >
              {x.name}
            </span>
            {clip ? (
              <span className="grid size-7 place-items-center rounded-full bg-ok text-white">
                <Check size={16} weight="bold" aria-label="filmed" />
              </span>
            ) : (
              <span className="num text-subhead text-label2">{SECONDS} s</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** The three views to film, before the camera opens. */
export function Posters({ desk }: { desk: boolean }) {
  return (
    <div
      className={`grid w-full ${desk ? "max-w-320 grid-cols-3 gap-4" : "gap-3"}`}
    >
      {VIEWS.map((x, i) => (
        <div
          key={x.name}
          className={`overflow-hidden bg-cell ${desk ? "rounded-panel" : "flex items-center rounded-card"}`}
        >
          <Still
            angle={x.a}
            className={desk ? "aspect-[4/3]" : "aspect-video w-33 shrink-0"}
          >
            <Guide a={x.a} />
          </Still>
          <div
            className={`flex min-w-0 flex-1 items-center ${desk ? "gap-2.5 px-4 py-3.5" : "gap-2 px-2.5 py-3"}`}
          >
            <span
              className={`num grid shrink-0 place-items-center rounded-full bg-cell2 font-bold ${desk ? "size-8 text-subhead" : "size-7 text-footnote"}`}
            >
              {i + 1}
            </span>
            <span className="min-w-0 flex-1 text-body font-semibold">{x.name}</span>
            <span className="num shrink-0 whitespace-nowrap text-subhead text-label2">{SECONDS} s</span>
          </div>
        </div>
      ))}
    </div>
  );
}

/** What was kept, with a way to film any view that was skipped. */
export function Results({
  desk,
  kept,
  onFilm,
}: {
  desk: boolean;
  kept: (Blob | null)[];
  onFilm: (view: View) => void;
}) {
  return (
    <div
      className={`grid w-full grid-cols-3 ${desk ? "max-w-320 gap-4" : "gap-3"}`}
      role="status"
    >
      {VIEWS.map((x) => {
        const clip = kept[x.a];
        return (
          <div key={x.name} className="flex flex-col gap-1.5">
            {clip ? (
              <Still
                angle={x.a}
                className={
                  desk ? "aspect-[4/3] rounded-panel" : "aspect-[3/4] rounded-card"
                }
              >
                <Frame video={clip} />
                <span
                  className={`absolute grid place-items-center rounded-full bg-ok text-white ${desk ? "right-2.5 bottom-2.5 size-8" : "right-1.5 bottom-1.5 size-7"}`}
                >
                  <Check size={desk ? 18 : 16} weight="bold" aria-label="filmed" />
                </span>
              </Still>
            ) : (
              <button
                type="button"
                aria-label={`Film ${x.name}`}
                onClick={() => onFilm(x.a)}
                className={`press grid place-items-center text-tint-text outline-dashed outline-[1.5px] -outline-offset-[1.5px] outline-label3-graphic ${desk ? "hover-fill aspect-[4/3] rounded-panel" : "aspect-[3/4] rounded-card"}`}
              >
                <span
                  className={`flex flex-col items-center gap-1 font-semibold ${desk ? "text-body" : "text-subhead"}`}
                >
                  <VideoCamera size={desk ? 30 : 26} aria-hidden />
                  Film
                </span>
              </button>
            )}
            <span
              className={`truncate text-center font-medium ${desk ? "text-body" : "text-subhead"} ${clip ? "" : "text-label2"}`}
            >
              {x.name}
            </span>
          </div>
        );
      })}
    </div>
  );
}
