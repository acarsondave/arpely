import { useEffect, useEffectEvent, useRef, useState } from "react";
import { film, openCamera, stopCamera, cameraTrouble, type Take } from "../app/camera";
import { library } from "../store/library";
import { clipTrouble } from "../store/clipTrouble";
import { SECONDS } from "./techniqueParts";

/* The technique check's camera and takes: opening the camera, filming each view against the clock, keeping
 * the clip, and making sure the camera light goes off with the screen. The screen only draws the result. */

export type Phase = "intro" | "framing" | "filming" | "exit" | "done";
export type Trouble = { kind: "camera" | "stopped"; text: string }; // the camera never opened, or a take didn't save
export type View = 0 | 1 | 2;

export function useTechniqueCheck() {
  const [phase, setPhase] = useState<Phase>("intro");
  const [view, setView] = useState<View>(0);
  const [kept, setKept] = useState<(Blob | null)[]>([null, null, null]);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const [left, setLeft] = useState(SECONDS);
  const take = useRef<Take | null>(null);
  const [check] = useState(() => crypto.randomUUID());

  // The camera light goes off whenever the screen does.
  useEffect(() => () => void (stream && stopCamera(stream)), [stream]);
  // A camera that opens after the screen has gone is stopped at once, or its light stays on.
  const gone = useRef(false);
  // Set on every mount, not just at creation: Strict Mode unmounts and remounts once, keeping the ref.
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      take.current?.discard();
    };
  }, []);

  const open = async (at: View) => {
    setTrouble(null);
    setView(at);
    try {
      if (!stream || !stream.active) {
        const opened = await openCamera();
        if (gone.current) return stopCamera(opened);
        setStream(opened);
      }
      setPhase("framing");
    } catch (e) {
      setTrouble({ kind: "camera", text: cameraTrouble(e) });
    }
  };

  const start = () => {
    if (!stream) return;
    try {
      take.current = film(stream);
    } catch (e) {
      // The camera is live by now; it's the recording that failed to start.
      setTrouble({
        kind: "stopped",
        text: e instanceof Error ? e.message : String(e),
      });
      return;
    }
    setLeft(SECONDS);
    setPhase("filming");
  };

  /** The next view still to film after this one, if any. */
  const next = (kept: (Blob | null)[]): View | null =>
    ([1, 2] as const).find((i) => i > view && !kept[i]) ?? null;

  const finish = async () => {
    const t = take.current;
    take.current = null;
    if (!t) return;
    try {
      const video = await t.finish();
      await library.keepClip({
        id: crypto.randomUUID(),
        check,
        at: Date.now(),
        view,
        seconds: SECONDS,
        video,
      });
      const now = kept.map((k, i) => (i === view ? video : k));
      setKept(now);
      const after = next(now);
      if (after !== null) {
        setView(after);
        setPhase("framing");
      } else setPhase("done");
    } catch (e) {
      // Practice is untouched: only this clip is lost, and the views kept so far stay kept.
      setTrouble({ kind: "stopped", text: clipTrouble(e) });
      setPhase("framing");
    }
  };

  const rolling = phase === "filming" || phase === "exit";
  const done = useEffectEvent(() => void finish());

  // The countdown runs off the clock, so a slow tab still films the full length. Asking "Stop here?" keeps it running.
  useEffect(() => {
    if (!rolling) return;
    const end = Date.now() + SECONDS * 1000;
    const id = window.setInterval(() => {
      const s = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) {
        window.clearInterval(id);
        done();
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [rolling]);

  const stopHere = () => {
    take.current?.discard();
    take.current = null;
    setPhase("done");
  };

  return {
    phase,
    setPhase,
    view,
    kept,
    stream,
    trouble,
    left,
    rolling,
    check,
    open,
    start,
    stopHere,
  };
}
