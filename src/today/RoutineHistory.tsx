import { useState } from 'react';
import { PencilSimple, Trash } from '../ui/icons';
import { library, useLibrary } from '../store/library';
import { useDesktop } from '../ui/media';
import { Overlay } from '../ui/parts';
import { ErrorLine } from './ErrorLine';
import { useAct } from './rows';

const when = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Earlier versions of the routines (B22): restore one, then use it or undo. */
export function RoutineHistory({ open, onClose }: { open: boolean; onClose: () => void }) {
  const desk = useDesktop();
  const s = useLibrary();
  const [restored, setRestored] = useState<string | null>(null);
  const { error, act } = useAct();
  const back = restored ? s.routines.find((r) => r.id === restored) : undefined;
  return (
    <Overlay open={open} onClose={onClose} title="History" size="md">
      <div className={desk ? 'px-6 pt-1 pb-6' : ''}>
        {s.history.length === 0 ? (
          <p className="px-1 py-6 text-center text-body text-label2">Earlier versions appear here after you edit or delete a routine.</p>
        ) : (
          <ul className="overflow-hidden rounded-card bg-cell card-edge">
            {s.history.map((v, i) => (
              <li key={v.id} className={`flex min-h-16 items-center gap-3 px-4 ${i ? 'hair-t' : ''}`}>
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-cell2 text-label2" role="img" aria-label={v.reason === 'delete' ? 'Deleted' : 'Before an edit'}>
                  {v.reason === 'delete' ? <Trash size={16} aria-hidden /> : <PencilSimple size={16} aria-hidden />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body font-medium">{v.routine.name}</span>
                  <span className="num block text-footnote text-label2">
                    {when.format(v.at)} · {v.routine.tasks.length} tasks
                  </span>
                </span>
                <button
                  type="button"
                  aria-label={`Restore ${v.routine.name} from ${when.format(v.at)}`}
                  onClick={() => void act(library.restoreVersion(v.id).then(setRestored))}
                  className="press h-9 shrink-0 rounded-full bg-cell2 px-4 text-subhead font-semibold text-tint-text"
                >
                  Restore
                </button>
              </li>
            ))}
          </ul>
        )}
        {back && (
          <div role="status" className="mt-4 flex items-center gap-3 rounded-card bg-cell px-4 py-3 card-edge">
            <span className="min-w-0 flex-1 truncate text-body">Restored {back.name}</span>
            <button type="button" onClick={() => void act(library.setActive(back.id)).then(onClose)} className="press h-9 rounded-full bg-tint px-4 text-subhead font-semibold text-on-tint">
              Use now
            </button>
            <button
              type="button"
              onClick={() => void act(library.unrestore(back.id)).then(() => setRestored(null))}
              className="press h-9 rounded-full bg-cell2 px-4 text-subhead font-semibold text-tint-text"
            >
              Undo
            </button>
          </div>
        )}
        {error && (
          <div className="mt-3">
            <ErrorLine>{error}</ErrorLine>
          </div>
        )}
      </div>
    </Overlay>
  );
}
