/* Practice video's camera tile: dark until asked, then the live front camera so the player can
   check the framing. The camera opens only on a tap, never on visiting Settings, and its light goes off with
   the tile. */
import { useEffect, useRef, useState } from 'react';
import { cameraTrouble, openCamera, stopCamera } from '../app/camera';
import { Camera, Guitar } from '../ui/icons';
import { ErrLine } from '../ui/ErrLine';

/** Why a preview that was running closed by itself; shown under its own headline, not as a failed start. */
const LOST = 'The camera went away: it was unplugged, its permission was taken back, or another app took it.';

export function CameraPreview({ desk }: { desk: boolean }) {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const check = useRef<HTMLButtonElement>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => void (mounted.current = false);
  }, []);
  useEffect(() => () => void (stream && stopCamera(stream)), [stream]);
  useEffect(() => {
    if (video.current) video.current.srcObject = stream;
  }, [stream]);
  // The camera can go away under the preview (unplugged, permission revoked, another app took it), and
  // the light shouldn't stay on behind a hidden tab: either way the preview closes rather than freezing.
  useEffect(() => {
    if (!stream) return;
    const track = stream.getVideoTracks()[0];
    const lost = () => {
      setStream(null);
      setFailed(LOST);
    };
    const hidden = () => document.hidden && setStream(null);
    track?.addEventListener('ended', lost);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      track?.removeEventListener('ended', lost);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [stream]);

  const open = async () => {
    setBusy(true);
    setFailed(null);
    try {
      const s = await openCamera();
      // The section can close while the browser is still asking: a camera that arrives after that is stopped.
      if (mounted.current) setStream(s);
      else stopCamera(s);
    } catch (e) {
      if (mounted.current) setFailed(cameraTrouble(e));
    } finally {
      if (mounted.current) setBusy(false);
    }
  };

  const live = stream !== null;
  return (
    <div>
      <div className={`relative grid aspect-video w-full place-items-center overflow-hidden rounded-card bg-cam ${desk ? 'max-h-105' : ''}`}>
        {live ? (
          <>
            <video ref={video} autoPlay muted playsInline aria-label="Camera preview" className="fx-fade absolute inset-0 size-full -scale-x-100 object-cover" />
            <span className={`absolute flex items-center gap-1.5 rounded-full bg-(--cam-chip) font-semibold text-on-lane ${desk ? 'top-4 left-4 px-3 py-1.5 text-footnote' : 'top-3 left-3 px-2.5 py-1 text-caption'}`}>
              <Camera size={desk ? 15 : 14} weight="fill" aria-hidden />
              Preview
            </span>
            <button
              type="button"
              onClick={() => {
                setStream(null);
                // Stop unmounts itself; focus goes to the button that brings the preview back.
                requestAnimationFrame(() => check.current?.focus());
              }}
              className={`press absolute flex h-11 items-center rounded-full bg-(--cam-chip) px-4 text-subhead font-semibold text-on-lane ${desk ? 'right-4 bottom-4' : 'right-3 bottom-3'}`}>
              Stop
            </button>
          </>
        ) : (
          <>
            <Guitar size={desk ? 96 : 64} className="absolute -rotate-28 text-on-lane/25" aria-hidden />
            <button ref={check} type="button" disabled={busy} onClick={() => void open()} className="press relative flex h-11 items-center gap-2 rounded-full bg-(--cam-chip) px-4 text-subhead font-semibold text-on-lane disabled:opacity-60">
              <Camera size={18} weight="fill" aria-hidden />
              {busy ? 'Opening camera…' : 'Check framing'}
            </button>
          </>
        )}
      </div>
      {failed && (
        <ErrLine className="mt-3"
          tip={failed}
          action={
            <button type="button" onClick={() => void open()} className="press h-11 shrink-0 rounded-full px-3 text-subhead font-semibold text-tint-text">
              Retry
            </button>
          }
        >
          {failed === LOST ? 'Camera stopped' : 'Camera didn’t start'}
        </ErrLine>
      )}
    </div>
  );
}
