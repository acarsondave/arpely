import { useCallback, type RefObject } from "react";
import type { Clip } from "../store/db";
import { ANGLE, sittingDate } from "./footage";

/* A kept clip on screen: its first frame as a poster, or the whole take playing. Footage and the technique
 * check both draw clips, so these live here rather than in either screen's parts. */

/**
 * A kept clip's first frame. The ref owns the object URL so it is freed with the element; it is stable
 * per blob, or every parent render (Footage's playhead ticks) would revoke and reload the frame.
 */
export function Frame({
  video,
  onError,
}: {
  video: Blob;
  onError?: () => void;
}) {
  const attach = useCallback(
    (el: HTMLVideoElement | null) => {
      if (!el) return;
      const url = URL.createObjectURL(video);
      el.src = `${url}#t=0.1`;
      return () => URL.revokeObjectURL(url);
    },
    [video],
  );
  return (
    <video
      ref={attach}
      muted
      playsInline
      preload="metadata"
      onError={onError}
      className="absolute inset-0 h-full w-full object-cover"
      aria-hidden
    />
  );
}

/** A clip playing in the stage. The ref owns the object URL, so it is freed with the element (as in Frame). */
export function Film({
  clip,
  videoRef,
  caption,
  className,
  onTime,
  onPlaying,
  onEnded,
  onMissing,
}: {
  clip: Clip;
  videoRef: RefObject<HTMLVideoElement | null>;
  caption?: string;
  className: string;
  onTime?: (t: number) => void;
  onPlaying?: (on: boolean) => void;
  onEnded?: () => void;
  onMissing: () => void;
}) {
  const attach = useCallback(
    (el: HTMLVideoElement | null) => {
      videoRef.current = el;
      if (!el) return;
      const url = URL.createObjectURL(clip.video);
      el.src = `${url}#t=0.01`;
      return () => {
        videoRef.current = null;
        URL.revokeObjectURL(url);
      };
    },
    [clip.video, videoRef],
  );
  return (
    <figure
      className={`relative overflow-hidden bg-[color-mix(in_oklab,var(--cell2)_40%,black)] ${className}`}
    >
      <video
        ref={attach}
        onLoadedMetadata={() => {
          onTime?.(0);
          onPlaying?.(false);
        }}
        playsInline
        preload="auto"
        // Chromium's MediaRecorder WebM reports its duration as Infinity until read through, so the clip's own
        // length bounds the playhead, never the file's. Seeking and ½× on such a file were checked on a real
        // recording.
        onTimeUpdate={(e) =>
          onTime?.(Math.min(e.currentTarget.currentTime, clip.seconds))
        }
        onPlay={() => onPlaying?.(true)}
        onPause={() => onPlaying?.(false)}
        onEnded={onEnded}
        onError={onMissing}
        className="absolute inset-0 h-full w-full object-cover"
        aria-label={`${ANGLE[clip.view]}, ${sittingDate(clip.at)}`}
      />
      {caption && (
        <figcaption className="num absolute top-2.5 left-2.5 rounded-full bg-video-chip px-2.5 py-1 text-footnote font-semibold text-on-video">
          {caption}
        </figcaption>
      )}
    </figure>
  );
}
