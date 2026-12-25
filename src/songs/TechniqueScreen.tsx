import { FilmStrip } from "../ui/icons";
import { Button } from "../ui/Button";
import { DeskDialog } from "../ui/overlays";
import { KeyHint } from "../ui/Kbd";
import { useDesktop } from "../ui/media";
import { navigate, ROUTES } from "../app/router";
import { useShortcuts } from "../app/shortcuts";
import { Pips } from "./parts";
import { Header, Kept, VIEWS } from "./techniqueParts";
import { TechniqueFooter } from "./TechniqueFooter";
import { Column, Posters, Results, Shot } from "./techniqueViews";
import { useTechniqueCheck } from "./useTechniqueCheck";

/* Technique check: three short views filmed in a row, kept on the device for Footage to compare. */

export function TechniqueScreen() {
  const desk = useDesktop();
  const t = useTechniqueCheck();
  const { phase, setPhase, view, kept, trouble, rolling } = t;

  const close = () => navigate(ROUTES.today.path);
  const failed = !!trouble && phase !== "done";

  useShortcuts({
    Enter: () =>
      failed
        ? void t.open(view)
        : phase === "intro"
          ? void t.open(0)
          : phase === "done"
            ? close()
            : undefined,
    Space: () =>
      phase === "framing" && !trouble
        ? t.start()
        : phase === "filming"
          ? setPhase("exit")
          : undefined,
    Escape: () =>
      phase === "filming"
        ? setPhase("exit")
        : phase === "exit"
          ? setPhase("filming")
          : close(),
  });

  const live = phase === "framing" || rolling;
  const v = VIEWS[view];
  // Phone asks "Stop here?" in the body, so its bar is empty meanwhile.
  const footer =
    phase !== "exit" || desk || failed ? (
      <TechniqueFooter
        desk={desk}
        phase={phase}
        failed={failed}
        ready={!!t.stream}
        onRetry={() => void t.open(view)}
        onStart={() => void t.open(0)}
        onFilm={t.start}
        onStop={() => setPhase("exit")}
        onDone={close}
      />
    ) : null;

  const compare = (
    <button
      type="button"
      onClick={() =>
        navigate(`${ROUTES.footage.path}?check=${t.check}`, {
          replace: true,
          state: { inApp: true },
        })
      }
      className={`press flex h-11 items-center gap-2 rounded-full px-3 text-subhead font-semibold text-tint-text ${desk ? "hover-fill" : "self-start"}`}
    >
      <FilmStrip size={18} weight="bold" aria-hidden />
      Compare in Footage
    </button>
  );
  const keptTip =
    "Three short clips: you compare them with older takes in Footage. Nothing is uploaded.";
  const keptNames = VIEWS.filter((_, i) => kept[i]).map((x) => x.name);
  const stopText = `${keptNames.length ? `${keptNames.join(" and ")} ${keptNames.length > 1 ? "are" : "is"} kept. ` : ""}${v.name} is thrown away.`;

  const frame = (
    <Shot
      desk={desk}
      view={view}
      stream={t.stream}
      framing={phase === "framing"}
      rolling={rolling}
      left={t.left}
      trouble={trouble}
    />
  );
  const body =
    phase === "done" ? (
      <Results desk={desk} kept={kept} onFilm={(at) => void t.open(at)} />
    ) : (
      <Posters desk={desk} />
    );

  const onFrame = live || failed;
  const status =
    phase === "intro" && !trouble ? (
      <Kept tip={keptTip} />
    ) : phase === "done" ? (
      compare
    ) : null;

  return (
    <div className="flex h-full flex-col overflow-hidden bg-canvas pt-[env(safe-area-inset-top)] text-label">
      <div role="status" aria-live="polite" className="sr-only">
        {rolling && t.left % 5 === 0
          ? `Filming ${v.name}, ${t.left} seconds left`
          : phase === "framing"
            ? "Fit the guitar in the outline"
            : ""}
      </div>
      <Header
        desk={desk}
        title={onFrame ? v.name : "Technique check"}
        onClose={close}
      >
        {onFrame && !desk && (
          <Pips of={VIEWS.length} done={(i) => !!kept[i]} now={view} />
        )}
      </Header>
      {desk ? (
        onFrame ? (
          <div className="flex min-h-0 flex-1 items-center justify-center gap-6 p-6">
            {/* As wide as the height left after the header, action bar and padding allows at 16:9. */}
            <div className="max-w-[calc((100dvh-var(--spacing)*49)*16/9)] min-w-0 flex-1">
              {frame}
            </div>
            <aside className="flex w-[clamp(--spacing(70),22vw,--spacing(90))] shrink-0 flex-col justify-center gap-4">
              <Column view={view} kept={kept} />
            </aside>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5 overflow-y-auto p-6">
            {body}
          </div>
        )
      ) : (
        <div className="thin-scroll flex min-h-0 flex-1 flex-col overflow-y-auto px-4">
          {onFrame ? (
            <div className="flex w-full flex-1 flex-col justify-center gap-3 py-2">
              {frame}
              {phase === "exit" && (
                <div
                  role="alert"
                  className="b3-in rounded-card bg-cell p-4 shadow-[inset_0_0_0_1.5px_var(--sep)]"
                >
                  <div className="text-body font-semibold">Stop here?</div>
                  <div className="mt-0.5 text-subhead text-label2">
                    {stopText}
                  </div>
                  <div className="mt-3 flex gap-2.5">
                    <Button
                      kind="plain"
                      className="h-13 flex-1"
                      onClick={() => setPhase("filming")}
                    >
                      Keep filming
                    </Button>
                    <Button
                      kind="end"
                      className="h-13 flex-1"
                      onClick={t.stopHere}
                    >
                      Stop
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex w-full flex-col gap-3 py-2">
              {body}
              {status}
            </div>
          )}
        </div>
      )}
      {footer &&
        (desk ? (
          <div className="flex h-21 shrink-0 items-center gap-4 border-t border-sep px-6">
            <div className="min-w-0 flex-1">{status}</div>
            {footer}
          </div>
        ) : (
          <div className="shrink-0 border-t border-sep bg-cell/70 px-4 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        ))}
      {desk && (
        <DeskDialog
          open={phase === "exit"}
          onClose={() => setPhase("filming")}
          size="sm"
          title="Stop here?"
          footer={
            <div className="flex w-full justify-end gap-2.5">
              <KeyHint label="Keep filming" keys={["Esc"]}>
                <Button
                  kind="plain"
                  size="desk"
                  onClick={() => setPhase("filming")}
                >
                  Keep filming
                </Button>
              </KeyHint>
              <Button kind="end" size="desk" onClick={t.stopHere}>
                Stop
              </Button>
            </div>
          }
        >
          <p className="px-6 pb-5 text-body text-label2">{stopText}</p>
        </DeskDialog>
      )}
    </div>
  );
}
