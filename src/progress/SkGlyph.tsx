import { ArrowDown, CheckCircle, Circle, HandPalm } from '../ui/icons';
import type { Skill, SkillState } from './journey';

const fillOf = (k: Skill) => (k.have !== undefined && k.need ? Math.min(k.have / k.need, 1) : 0);

export function SkGlyph({ k }: { k: Skill }) {
  const s: SkillState = k.state;
  if (s === 'solid') return <CheckCircle size={24} weight="fill" className="shrink-0 text-ok" role="img" aria-label="Solid" />;
  if (s === 'lapsed')
    return (
      <span role="img" aria-label="Lapsed, not played in 3 weeks" className="grid size-6 shrink-0 place-items-center rounded-full bg-[color-mix(in_oklab,var(--tint)_20%,transparent)] text-tint-text">
        <ArrowDown size={14} weight="bold" aria-hidden />
      </span>
    );
  if (s === 'claimed')
    return (
      <span role="img" aria-label="Claimed on your word" className="grid size-6 shrink-0 place-items-center rounded-full bg-cell2 text-label">
        <HandPalm size={15} weight="fill" aria-hidden />
      </span>
    );
  if (s === 'near')
    return (
      <span role="img" aria-label="On the way" className="grid size-6 shrink-0 place-items-center">
        <span className="size-4.75 rounded-full shadow-[inset_0_0_0_2px_var(--label3-graphic)]" style={{ background: `conic-gradient(var(--ok) 0 ${Math.round(fillOf(k) * 100)}%, transparent 0)` }} />
      </span>
    );
  return <Circle size={24} weight="bold" className="shrink-0 text-label3" role="img" aria-label="Not yet" />;
}
