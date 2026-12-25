import { useEffect, useRef, type ReactNode } from "react";
import { Lock, X } from "../ui/icons";
import { InfoTip } from "../ui/InfoTip";
import { Plaque, type PlaqueArt } from "../ui/Plaque";
import { KeyHint } from "../ui/Kbd";

/* The technique check's pieces: the framing outlines, the live picture and the screen chrome. */

export const VIEWS = [
  { name: "Front", a: 0 },
  { name: "Fretting hand", a: 1 },
  { name: "Picking hand", a: 2 },
] as const;

/** Each view films for this long, then moves on by itself. */
export const SECONDS = 25;

/** Where the guitar should sit. Dashed so it never reads as a recorded edge. */
export function Guide({ a }: { a: 0 | 1 | 2 }) {
  return (
    <svg
      viewBox="0 0 160 90"
      className="absolute inset-0 h-full w-full"
      aria-hidden
      preserveAspectRatio="xMidYMid meet"
    >
      <g
        fill="none"
        stroke="var(--on-video)"
        strokeOpacity="0.9"
        strokeWidth="1.2"
        strokeDasharray="4 3"
        strokeLinecap="round"
      >
        {a === 0 && (
          <>
            <circle cx="80" cy="22" r="10" />
            <path d="M52 82c0-24 12-40 28-40s28 16 28 40" />
            <path d="M50 62 124 38" />
          </>
        )}
        {a === 1 && (
          <>
            <path d="M8 72 152 28" strokeWidth="1.6" />
            <rect x="58" y="26" width="46" height="34" rx="6" />
          </>
        )}
        {a === 2 && (
          <>
            <ellipse cx="72" cy="56" rx="36" ry="25" />
            <rect x="66" y="34" width="38" height="30" rx="6" />
          </>
        )}
      </g>
    </svg>
  );
}

/** The camera's live picture. The stream belongs to the screen; this only shows it. */
export function Live({ stream }: { stream: MediaStream }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.srcObject = stream;
    // Autoplay of a muted inline stream is allowed everywhere; a refusal leaves the still frame behind it.
    void v.play().catch(() => undefined);
  }, [stream]);
  return (
    <video
      ref={ref}
      muted
      playsInline
      className="absolute inset-0 h-full w-full object-cover"
    />
  );
}

export function Header({
  desk,
  title,
  onClose,
  children,
}: {
  desk: boolean;
  title: string;
  onClose: () => void;
  children?: ReactNode;
}) {
  const x = (
    <button
      type="button"
      onClick={onClose}
      aria-label="Close"
      className="press grid size-11 shrink-0 place-items-center"
    >
      <span
        className={`grid size-9 place-items-center rounded-full bg-cell2 text-label2 ${desk ? "hover-fill" : ""}`}
      >
        <X size={18} weight="bold" aria-hidden />
      </span>
    </button>
  );
  return (
    <header
      className={`flex shrink-0 items-center gap-2 ${desk ? "h-16 px-6" : "h-14 px-2"}`}
    >
      {desk ? (
        <KeyHint label="Close" keys={["Esc"]} side="bottom">
          {x}
        </KeyHint>
      ) : (
        x
      )}
      <div className="min-w-0 flex-1 leading-tight">
        <h1
          className={`truncate font-bold tracking-tight ${desk ? "text-title2" : "text-title3"}`}
        >
          {title}
        </h1>
        {children && <div className="flex h-4 items-center">{children}</div>}
      </div>
    </header>
  );
}

export function Kept({ tip }: { tip: string }) {
  return (
    <div className="flex items-center gap-2 px-1 text-subhead text-label2">
      <Lock size={16} aria-hidden />
      Kept on this device
      <InfoTip text={tip} />
    </div>
  );
}

export function Notice({
  desk,
  art,
  title,
  children,
}: {
  desk: boolean;
  art: Extract<PlaqueArt, "camera" | "stopped">;
  title: string;
  children: ReactNode;
}) {
  if (desk)
    return (
      <div
        role="alert"
        className="b3-in flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-panel bg-cell px-8 text-center"
      >
        <Plaque art={art} size={72} />
        <div className="text-title2 font-bold">{title}</div>
        <div className="max-w-120 text-body text-label2">{children}</div>
      </div>
    );
  return (
    <div
      role="alert"
      className="b3-in rounded-card bg-cell p-4 shadow-[inset_0_0_0_1.5px_color-mix(in_oklab,var(--bad)_45%,transparent)]"
    >
      <div className="flex items-start gap-3">
        <Plaque art={art} size={40} className="-mt-0.5" />
        <div className="min-w-0 flex-1 pt-1.5">
          <div className="text-body leading-snug font-semibold">{title}</div>
          <div className="mt-1 text-subhead leading-snug text-label2">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
