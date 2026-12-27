import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FilmStrip, Trash, VideoCamera, WarningCircle } from "../ui/icons";
import { Button } from "../ui/Button";
import { InfoTip } from "../ui/InfoTip";
import { SrLive } from "../ui/feedback";
import { KeyHint } from "../ui/Kbd";
import { DeskDialog } from "../ui/overlays";
import { useDesktop } from "../ui/media";
import { navigate, ROUTES, useSearch } from "../app/router";
import { useShortcuts } from "../app/shortcuts";
import { library } from "../store/library";
import type { Clip } from "../store/db";
import {
  ANGLE,
  clipOfCheck,
  earlierTakes,
  shelve,
  sittingDate,
} from "./footage";
import { DeskHead, PhoneHead, Poster, Shelf } from "./footageParts";
import { SaveButton, Stage, type Speed } from "./footageStage";
import { saveClip } from "./saveClip";

/* D23 Footage: every kept clip on a month spine, one on the stage, held against an earlier take of the same view. */

const TIP = "Clips stay on this device. Pinned clips are marked on the shelf.";

export function FootageScreen() {
  const desk = useDesktop();
  const search = new URLSearchParams(useSearch());
  const [clips, setClips] = useState<Clip[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  // A pin or delete that didn't save: said inline, with the shelf kept as it was.
  const [trouble, setTrouble] = useState<string | null>(null);
  const [missing, setMissing] = useState<ReadonlySet<string>>(new Set());
  // Arriving from a check opens compare; `comparing` below holds it to clips that have an earlier take.
  const [compare, setCompare] = useState(search.has("check"));
  const [vsId, setVsId] = useState<string | null>(null);
  const [speed, setSpeed] = useState<Speed>("0.5");
  const [confirm, setConfirm] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const main = useRef<HTMLVideoElement | null>(null);
  const vs = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    library
      .clips()
      .then(setClips, (e: unknown) =>
        setFailed(e instanceof Error ? e.message : String(e)),
      );
  }, []);

  // A link from a finished check names the check; land on its clip, as a replace so Back skips the hop. The hop
  // keeps whether it came from inside the app, so a pasted ?check= link still goes Back to the shelf.
  const fromCheck = search.get("check");
  useEffect(() => {
    if (!clips || !fromCheck) return;
    const to = clipOfCheck(clips, fromCheck);
    navigate(
      to ? `${ROUTES.footage.path}?clip=${to.id}` : ROUTES.footage.path,
      { replace: true, state: history.state },
    );
  }, [clips, fromCheck]);

  const months = useMemo(() => (clips ? shelve(clips) : []), [clips]);
  const clipId = search.get("clip");
  // Desktop always has a clip on the stage: the newest sitting's first view until one is picked.
  const sel =
    clips?.find((c) => c.id === clipId) ??
    (desk ? months[0]?.sittings[0]?.clips[0] : undefined);
  const earlier = useMemo(
    () =>
      clips && sel
        ? earlierTakes(clips, sel).filter((c) => !missing.has(c.id))
        : [],
    [clips, sel, missing],
  );
  const other = compare
    ? (earlier.find((c) => c.id === vsId) ?? earlier[0])
    : undefined;
  // Compare is on only while there is an earlier take to hold against.
  const comparing = !!other;
  const total = sel?.seconds ?? 0;

  // Compare plays both at the chosen speed; a single clip plays at 1×.
  useEffect(() => {
    const rate = comparing ? Number(speed) : 1;
    for (const v of [main.current, vs.current]) if (v) v.playbackRate = rate;
  }, [comparing, speed, sel?.id, other?.id]);

  const open = (clip: Clip) => {
    setConfirm(false);
    navigate(`${ROUTES.footage.path}?clip=${clip.id}`, {
      replace: desk,
      state: { inApp: true },
    });
  };
  // A clip reached inside the app goes back the way it came; one opened from a link has nothing in the app
  // behind it, so Back lands on the shelf instead of leaving the app.
  const cameInApp = !!(history.state as { inApp?: boolean } | null)?.inApp;
  const leave = () =>
    desk
      ? navigate(ROUTES.progress.path)
      : sel
        ? cameInApp
          ? history.back()
          : navigate(ROUTES.footage.path, { replace: true })
        : navigate(ROUTES.today.path);
  const lost = (id: string) => setMissing((m) => new Set(m).add(id));

  const videos = () =>
    [main.current, other ? vs.current : null].filter(
      (v): v is HTMLVideoElement => !!v,
    );
  // Compare: one take ending stops both and rewinds them together, so the next Play starts them in step.
  const ended = () => {
    for (const v of videos()) v.pause();
    seek(0);
  };
  const toggle = () => {
    const vids = videos();
    if (!vids.length) return;
    if (playing) for (const v of vids) v.pause();
    else for (const v of vids) void v.play().catch(() => setPlaying(false));
  };
  const seek = (t: number) => {
    for (const v of videos()) v.currentTime = t;
    setPos(t);
  };

  const act = (p: Promise<unknown>) => {
    setTrouble(null);
    p.then(() => library.clips())
      .then(setClips)
      .catch((e: unknown) =>
        setTrouble(e instanceof Error ? e.message : String(e)),
      );
  };
  const pin = () => {
    if (sel) act(library.pinClip(sel.id, !sel.kept));
  };
  const save = () => {
    if (!sel) return;
    setTrouble(null);
    setSavedId(null);
    saveClip(sel).then(
      (how) => setSavedId(how === "downloaded" ? sel.id : null),
      (e: unknown) => setTrouble(e instanceof Error ? e.message : String(e)),
    );
  };
  const savable = !!sel && !comparing && !missing.has(sel.id);
  const saved = !!sel && savedId === sel.id;
  const remove = (clip: Clip) => {
    setConfirm(false);
    if (clip.id === sel?.id) navigate(ROUTES.footage.path, { replace: true });
    act(library.removeClip(clip.id));
  };

  const onStage = !!sel && !confirm;
  useShortcuts(
    {
      Space: onStage ? toggle : undefined,
      c: onStage && earlier.length ? () => setCompare(!comparing) : undefined,
      k: onStage && !comparing ? pin : undefined,
      s: onStage && savable ? save : undefined,
      Backspace: onStage && !comparing ? () => setConfirm(true) : undefined,
      ArrowLeft: onStage ? () => seek(Math.max(0, pos - 1)) : undefined,
      ArrowRight: onStage ? () => seek(Math.min(total, pos + 1)) : undefined,
      // The desk dialog closes itself on Esc; the phone's inline confirm needs it here.
      Escape: confirm
        ? desk
          ? undefined
          : () => setConfirm(false)
        : comparing
          ? () => setCompare(false)
          : leave,
    },
    { enabled: clips !== null },
  );

  if (failed)
    return (
      <Frame desk={desk} title="Footage" onLeave={leave}>
        <div
          role="alert"
          className="flex flex-1 flex-col items-center justify-center gap-2 px-6 pb-16 text-center"
        >
          <WarningCircle size={32} className="text-bad" aria-hidden />
          <div className="text-title3 font-bold">Footage couldn't be read</div>
          <div className="max-w-80 text-subhead text-label2">{failed}</div>
        </div>
      </Frame>
    );
  if (!clips) return <Frame desk={desk} title="Footage" onLeave={leave} />;
  if (!clips.length)
    return (
      <Frame desk={desk} title="Footage" onLeave={leave}>
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center pb-16 text-center">
          <span
            className={`grid ${desk ? "size-20" : "size-16"} place-items-center rounded-full bg-cell2 text-label2`}
          >
            <FilmStrip size={desk ? 38 : 32} aria-hidden />
          </span>
          <div
            className={`${desk ? "mt-4 text-title2" : "mt-3 text-title3"} font-bold`}
          >
            Nothing filmed yet
          </div>
          <div className={desk ? "mt-6" : "mt-5"}>
            <Button
              size={desk ? "desk" : "md"}
              onClick={() => navigate(ROUTES.technique.path)}
            >
              <VideoCamera size={20} weight="fill" aria-hidden />
              Technique check
            </Button>
          </div>
        </div>
      </Frame>
    );

  const shelf = (
    <Shelf
      months={months}
      desk={desk}
      poster={(c) => (
        <Poster
          clip={c}
          on={c.id === sel?.id}
          missing={missing.has(c.id)}
          desk={desk}
          onOpen={() => open(c)}
          onMissing={() => lost(c.id)}
          onRemove={() => remove(c)}
        />
      )}
    />
  );

  const sub = sel ? `${sittingDate(sel.at)} · Technique check` : undefined;
  const stage = sel && (
    <Stage
      desk={desk}
      sel={sel}
      other={other}
      earlier={earlier}
      speed={speed}
      setSpeed={setSpeed}
      onPick={setVsId}
      playing={playing}
      pos={pos}
      total={total}
      onToggle={toggle}
      onSeek={seek}
      onCompare={() => setCompare(true)}
      onPin={pin}
      onSave={save}
      saved={saved}
      onDelete={() => setConfirm(true)}
      confirming={confirm}
      onConfirm={() => remove(sel)}
      onCancel={() => setConfirm(false)}
      mainRef={main}
      vsRef={vs}
      onTime={setPos}
      onPlaying={setPlaying}
      onEnded={ended}
      onMissing={lost}
      lost={missing.has(sel.id)}
    />
  );

  const said = <SrLive>{saved ? "Saved to your downloads" : ""}</SrLive>;
  const alert = trouble && (
    <p
      role="alert"
      className="mx-4 mt-2 flex items-center gap-2 rounded-card bg-bad-bg px-4 py-3 text-subhead text-bad"
    >
      <WarningCircle size={18} aria-hidden />
      That didn't save: {trouble}
    </p>
  );

  if (desk)
    return (
      <div className="flex h-full min-h-0 flex-col">
        <DeskHead onBack={leave} actions={<InfoTip text={TIP} />} />
        {said}
        {alert}
        <div
          className="grid min-h-0 flex-1"
          style={{
            gridTemplateColumns: "var(--footage-list) minmax(0,1fr)",
          }}
        >
          <nav
            className="thin-scroll min-h-0 overflow-y-auto overscroll-contain border-r border-sep px-5 pt-5"
            aria-label="Clips"
          >
            {shelf}
          </nav>
          {stage}
        </div>
        <DeskDialog
          open={confirm}
          onClose={() => setConfirm(false)}
          size="sm"
          title="Delete this clip for good?"
          footer={
            <div className="flex w-full justify-end gap-2.5">
              <KeyHint label="Cancel" keys={["Esc"]}>
                <Button
                  kind="plain"
                  size="desk"
                  onClick={() => setConfirm(false)}
                >
                  Cancel
                </Button>
              </KeyHint>
              <Button kind="end" size="desk" onClick={() => sel && remove(sel)}>
                <Trash size={18} aria-hidden />
                Delete
              </Button>
            </div>
          }
        >
          <p className="px-6 pb-5 text-body text-label2">
            It is only on this device.
          </p>
        </DeskDialog>
      </div>
    );

  return (
    <div className="flex h-full flex-col">
      <PhoneHead
        back={!!sel}
        title={sel ? ANGLE[sel.view] : "Footage"}
        sub={sub}
        onLeave={leave}
        right={
          !sel ? (
            <InfoTip text={TIP} />
          ) : (
            savable && <SaveButton desk={false} saved={saved} onSave={save} />
          )
        }
      />
      {said}
      {alert}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-1 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {sel ? stage : shelf}
      </div>
    </div>
  );
}

function Frame({
  desk,
  title,
  onLeave,
  children,
}: {
  desk: boolean;
  title: string;
  onLeave: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      {desk ? (
        <DeskHead onBack={onLeave} />
      ) : (
        <PhoneHead back={false} title={title} onLeave={onLeave} />
      )}
      {children}
    </div>
  );
}
