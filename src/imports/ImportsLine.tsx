import { Link, navigate } from '../app/router';
import { importsPath } from '../songs/search';
import { Button } from '../ui/Button';
import { CaretRight, Plus } from '../ui/icons';
import { onPhone } from './device';
import { useHelper } from './helper';
import { OVER_SONGS, useRows } from './Imports';
import { heldBy, troubleOf } from './words';
import { summary } from './rows';
import { connected } from './link';

/* What the Songs page shows of importing: the way in, and how it is going. */

export const ImportButton = ({ desk }: { desk: boolean }) => (
  <Button kind="tonal" size={desk ? 'desk' : 'md'} onClick={() => navigate(importsPath('add'), { state: { [OVER_SONGS]: true } })} className={desk ? 'shrink-0' : 'w-full'}>
    <Plus size={18} weight="bold" aria-hidden />
    Import a lesson
  </Button>
);

/** One line, there only while a lesson is on its way. */
export function ImportsLine() {
  const helper = useHelper();
  const rows = useRows();
  const phone = onPhone();
  const text = rows && summary(rows, { held: heldBy(helper) === 'all', asking: helper.said?.state.ai.state === 'ask', phone });
  if (!text) return null;
  const trouble = !phone && connected() ? troubleOf(helper, false) : null;
  return (
    <Link to={importsPath()} className="press flex min-h-14 items-center gap-3 rounded-panel bg-cell px-4 py-2 card-edge">
      <span className="min-w-0 flex-1 leading-snug">
        <span className="block text-callout font-semibold">Imports</span>
        <span className="num block text-footnote text-label2">{text}</span>
        {trouble && trouble.tone !== 'calm' && <span className="num block text-footnote font-medium">{trouble.text}</span>}
      </span>
      <CaretRight size={18} weight="bold" className="shrink-0 text-label2" aria-hidden />
    </Link>
  );
}
