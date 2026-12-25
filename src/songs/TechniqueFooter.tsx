import type { ReactNode } from "react";
import { ArrowClockwise, Camera, Record, Stop } from "../ui/icons";
import { Button } from "../ui/Button";
import { KeyHint } from "../ui/Kbd";
import { SECONDS } from "./techniqueParts";
import type { Phase } from "./useTechniqueCheck";

/** The technique check's one main action for where it stands, with its key on desktop. */
export function TechniqueFooter({
  desk,
  phase,
  failed,
  ready,
  onRetry,
  onStart,
  onFilm,
  onStop,
  onDone,
}: {
  desk: boolean;
  phase: Phase;
  /** The camera or a take failed: the action is to try again. */
  failed: boolean;
  /** The camera is open, so filming can start. */
  ready: boolean;
  onRetry: () => void;
  onStart: () => void;
  onFilm: () => void;
  onStop: () => void;
  onDone: () => void;
}) {
  const action = (label: string, keys: string[], button: ReactNode) =>
    desk ? (
      <KeyHint label={label} keys={keys} side="top-end">
        {button}
      </KeyHint>
    ) : (
      button
    );
  const btn = desk ? "h-13 min-w-45" : "h-15 w-full";
  const icon = desk ? 20 : 22;
  return failed
    ? action(
        "Try again",
        ["Enter"],
        <Button className={btn} onClick={onRetry}>
          <ArrowClockwise size={icon} weight="bold" aria-hidden />
          Try again
        </Button>,
      )
    : phase === "intro"
      ? action(
          "Start",
          ["Enter"],
          <Button className={btn} onClick={onStart}>
            <Camera size={icon} weight="fill" aria-hidden />
            Start
          </Button>,
        )
      : phase === "framing"
        ? action(
            "Film",
            ["Space"],
            <Button className={btn} disabled={!ready} onClick={onFilm}>
              <Record size={icon} weight="fill" aria-hidden />
              Film {SECONDS} s
            </Button>,
          )
        : phase === "filming" || (desk && phase === "exit")
          ? action(
              "Stop",
              ["Space"],
              <Button
                kind={desk ? "plain" : "neutral"}
                className={btn}
                onClick={onStop}
              >
                <Stop size={icon} weight="fill" className="text-rec" aria-hidden />
                Stop
              </Button>,
            )
          : phase === "done"
            ? action(
                "Done",
                ["Enter"],
                <Button className={btn} onClick={onDone}>
                  Done
                </Button>,
              )
            : null;
}
