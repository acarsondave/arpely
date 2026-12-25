import { useState } from 'react';
import { ArrowDown, ArrowUp, Copy, DotsThree, Plus, Trash, X } from '../ui/icons';
import { Chord } from '../ui/Chord';
import { InfoTip } from '../ui/InfoTip';
import { MenuList, Popover } from '../ui/Popover';
import { chordsOf, sayBar } from '../plan/barChords';
import { KNOWN_CHORDS } from '../store/chords';
import * as ed from './mine';
import { BarChords, ChordName, widestOf } from './BarChords';
import { Strum } from './parts';
import { slottedStrum } from './strum';

/* The chart half of the song editor: section cards of bars and the live preview. The selected bar's panel is EditorBar.tsx. */

export type Sel = { si: number; bi: number };

export function SectionCard({ d, si, sel, setSel, set, desk }: { d: ed.Draft; si: number; sel: Sel | null; setSel: (s: Sel | null) => void; set: (f: (d: ed.Draft) => ed.Draft) => void; desk: boolean }) {
  const s = d.sections[si];
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  if (!s) return null;
  const name = ed.sectionName(s, si);
  const nameField = (
    <input
      aria-label={`Section ${si + 1} name`}
      value={s.label}
      placeholder={`Section ${si + 1}`}
      onChange={(e) => set((x) => ed.renameSection(x, si, e.target.value))}
      className={`h-11 min-w-0 flex-1 rounded-lg bg-transparent px-1 text-body font-semibold text-label outline-none placeholder:text-label3 ${desk ? 'focus:ring-2 focus:ring-tint focus-visible:outline-hidden!' : ''}`}
    />
  );
  if (!s.bars.length) {
    // An empty section offers the detector's chords as one-tap starters, so the first bar is one press away.
    return (
      <section className="rounded-card bg-cell p-3" aria-label={name}>
        <div className="flex items-center gap-2">
          {nameField}
          {d.sections.length > 1 && (
            <button type="button" aria-label={`Delete ${name}`} onClick={() => set((x) => ed.removeSection(x, si))} className="press hover-fill grid size-11 shrink-0 place-items-center rounded-full text-label2">
              <X size={18} weight="bold" aria-hidden />
            </button>
          )}
        </div>
        <div className={`mt-1 px-1 font-semibold text-label2 ${desk ? 'text-subhead' : 'text-footnote'}`}>Common starters</div>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {KNOWN_CHORDS.map((c) => (
            <button key={c} type="button" aria-label={`Add bar, ${c} chord`} onClick={() => set((x) => ed.addBar(x, si, c))} className={`press hover-fill rounded-xl bg-cell2 px-3 font-bold ${desk ? 'h-12 min-w-12 text-title3' : 'h-11 min-w-11 text-body'}`}>
              <ChordName c={c} />
            </button>
          ))}
        </div>
      </section>
    );
  }
  const end = s.bars.at(-1);
  const last = (end && chordsOf(end).at(-1)?.chord) ?? 'G';
  return (
    <section className={`relative rounded-card bg-cell p-3 ${menu ? 'ring-2 ring-tint' : ''}`} aria-label={name}>
      <div className="flex items-center gap-2 pl-1">
        {nameField}
        <span className={`num text-label2 ${desk ? 'text-subhead' : 'text-footnote'}`}>
          {s.bars.length} {s.bars.length === 1 ? 'bar' : 'bars'}
        </span>
        <button type="button" aria-label={`${name} options`} aria-haspopup="menu" aria-expanded={!!menu} onClick={(e) => setMenu(menu ? null : e.currentTarget)} className="press hover-fill grid size-11 place-items-center rounded-full text-label2">
          <DotsThree size={24} weight="bold" aria-hidden />
        </button>
      </div>
      <div className={`mt-1 grid gap-1.5 ${desk ? '' : 'grid-cols-4'}`} style={desk ? { gridTemplateColumns: 'repeat(8, minmax(0, 72px))' } : undefined}>
        {s.bars.map((b, bi) => {
          const on = sel?.si === si && sel.bi === bi;
          return (
            <button
              key={bi}
              type="button"
              aria-label={`Bar ${bi + 1}, ${sayBar(b)}${b.strum && b.strum !== d.strum ? ', own strum' : ''}`}
              aria-pressed={on}
              data-editing={on || undefined}
              onClick={() => setSel(on ? null : { si, bi })}
              className={`press relative flex h-14 min-w-0 scroll-my-3 items-center justify-center rounded-xl px-1.5 text-title3 font-bold ${on ? 'bg-tint text-on-tint shadow-md shadow-tint/25' : 'hover-fill bg-cell2 text-label'}`}
            >
              <BarChords bar={b} size="1em" center />
              {/* A bar with its own strum carries a dot, so a changed bar can be found again. */}
              {b.strum && b.strum !== d.strum && <span aria-hidden className={`absolute top-1.5 right-1.5 size-1.5 rounded-full ${on ? 'bg-on-tint' : 'bg-tint'}`} />}
            </button>
          );
        })}
          <button
            type="button"
            aria-label={`Add a bar to ${name}`}
            onClick={() => {
              // A new bar repeats the last chord, the likeliest next one, and opens so it can be changed.
              set((x) => ed.addBar(x, si, last));
              setSel({ si, bi: s.bars.length });
            }}
            className="press hover-fill grid h-14 w-full place-items-center rounded-xl text-label2 shadow-[inset_0_0_0_1.5px_var(--sep)]"
          >
            <Plus size={20} weight="bold" aria-hidden />
          </button>
      </div>
      {menu && (
        <Popover anchor={menu} onClose={() => setMenu(null)} label={`${name} options`} role="menu" align="end" width={240} raised={desk ? 'desk' : 'phone'}>
          <MenuList
            onClose={() => setMenu(null)}
            groups={[
              [
                { label: 'Move earlier', icon: <ArrowUp size={20} />, run: () => set((x) => ed.moveSection(x, si, -1)), ...(si === 0 ? { unavailable: '' } : {}) },
                { label: 'Move later', icon: <ArrowDown size={20} />, run: () => set((x) => ed.moveSection(x, si, 1)), ...(si === d.sections.length - 1 ? { unavailable: '' } : {}) },
                { label: 'Duplicate', icon: <Copy size={20} />, run: () => set((x) => ed.duplicateSection(x, si)) },
              ],
              [
                {
                  label: `Delete ${name}`,
                  icon: <Trash size={20} />,
                  danger: true,
                  run: () => {
                    setSel(null);
                    set((x) => ed.removeSection(x, si));
                  },
                },
              ],
            ]}
          />
        </Popover>
      )}
    </section>
  );
}

/** A strum strip whose counts are tapped to change it: the song's own in the form, one bar's in its panel. */
export function StrumEditor({ d, strum, onTap, desk }: { d: ed.Draft; strum: string; onTap: (slot: number) => void; desk: boolean }) {
  return (
    <>
      <div className={`flex items-center gap-1 font-semibold text-label2 ${desk ? 'text-subhead' : 'text-footnote'}`}>
        Strum
        <InfoTip text={`${desk ? 'Click' : 'Tap'} a count to cycle down, up, slap or rest. Rests stay grey.`} label="About the strum" />
      </div>
      <div className="mt-1.5">
        <Strum bar={slottedStrum(strum, d.beatsPerBar)} now={-1} frozen onTap={onTap} />
      </div>
    </>
  );
}

/** Bars in a preview row: eight would leave a split bar too little room to read. */
const per = 4;

/** The chart as the play-along grid draws it (label column, then the bars), and the shapes it needs. */
export function Preview({ d, sel }: { d: ed.Draft; sel: Sel | null }) {
  const used = [...new Set(d.sections.flatMap((s) => s.bars.flatMap((b) => chordsOf(b).map((c) => c.chord))))];
  const widest = widestOf(used);
  return (
    <section className="flex shrink-0 flex-col gap-3" aria-label="Preview">
      <div className="overflow-hidden rounded-panel bg-cell" role="table" aria-label="Chart preview">
        {d.sections.map((s, si) =>
          s.bars.length ? (
            Array.from({ length: Math.ceil(s.bars.length / per) }, (_, row) => (
              <div key={`${si}-${row}`} role="row" className={`grid h-12 items-stretch ${row ? 'border-t border-sep/50' : si ? 'border-t border-sep' : ''}`} style={{ gridTemplateColumns: `76px repeat(${per}, minmax(0, 1fr))` }}>
                <div role="rowheader" className="flex min-w-0 items-center pr-1 pl-3 text-subhead font-semibold">
                  <span className="truncate">{row ? '' : ed.sectionName(s, si)}</span>
                </div>
                {Array.from({ length: per }, (_, k) => {
                  const bi = row * per + k;
                  const b = s.bars[bi];
                  const on = sel?.si === si && sel.bi === bi;
                  return (
                    <div role="cell" key={k} className={`flex min-w-0 items-center px-1.5 ${b ? 'border-l border-sep/50' : ''}`}>
                      {b && (
                        <span className={`num flex min-w-0 flex-1 rounded-lg px-1 py-1 text-body font-bold ${on ? 'bg-tint text-on-tint' : ''}`}>
                          <BarChords bar={b} widest={widest} size="1em" />
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            ))
          ) : (
            <div key={si} className={`grid h-12 place-items-center text-subhead text-label3 ${si ? 'border-t border-sep' : ''}`}>
              Empty section
            </div>
          ),
        )}
      </div>
      {used.length > 0 && (
        <div className="grid grid-cols-3 gap-px overflow-hidden rounded-panel bg-sep" role="img" aria-label={`Shapes in this song: ${used.join(', ')}`}>
          {used.map((c) => (
            <div key={c} aria-hidden className="flex items-center justify-center gap-2 bg-cell px-2 py-2">
              <span className="text-title3 font-bold">
                <ChordName c={c} />
              </span>
              <Chord name={c} width={60} fingers={false} />
            </div>
          ))}
          {/* Fill the last row so the hairline grid never shows a bare gap. */}
          {Array.from({ length: (3 - (used.length % 3)) % 3 }, (_, i) => (
            <div key={`fill-${i}`} aria-hidden className="bg-cell" />
          ))}
        </div>
      )}
    </section>
  );
}
