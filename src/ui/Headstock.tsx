import { HeadstockArt, KeyLabel } from './HeadstockArt';
import type { HeadstockLayout } from './headstockArt';

export type { HeadstockLayout };

/* Onboarding's "play a string" headstock, drawn on the tuner's rendered guitar so
   setup and the tuner show the same instrument. Each key has its string's letter beside it, set like the
   tuner's; the string just heard lights in ok, string and letter. */

/** `names` are the open strings, low to high; `lit` is the one just heard. */
export function Headstock({ names, layout, lit, dim, desk, className = '' }: { names: readonly string[]; layout: HeadstockLayout; lit: number | null; dim: boolean; desk: boolean; className?: string }) {
  return (
    <HeadstockArt
      layout={layout}
      desk={desk}
      lit={lit ?? -1}
      tone="ok"
      dim={dim}
      label="Open strings, low to high"
      className={className}
      peg={(i, side) => (
        <span className={`relative ${desk ? 'size-10' : 'size-8'}`}>
          <KeyLabel side={side} className={`font-bold transition-colors duration-(--dur-fast) ${desk ? 'text-title3' : 'text-subhead'} ${dim ? 'text-label2' : lit === i ? 'text-ok' : 'text-label'}`}>
            {names[i]}
          </KeyLabel>
        </span>
      )}
    />
  );
}
