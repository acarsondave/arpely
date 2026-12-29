/* Microphone, with headphones on: the pair in use and the way to measure it again. */
import { useState } from 'react';
import { HeadphoneSheet } from '../app/HeadphoneSheet';
import { useMeasuredDelay, usePairInUse } from '../audio/headphonePair';
import { Button } from '../ui/Button';
import { Headphones as Icon } from '../ui/icons';

export function Headphones() {
  const pair = usePairInUse();
  const delay = useMeasuredDelay();
  const [open, setOpen] = useState(false);
  if (pair === null) return null;
  return (
    <div className="mt-4 flex min-h-13 items-center gap-3 rounded-card bg-cell p-4 card-edge">
      <Icon size={22} className="shrink-0" aria-hidden />
      <p className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-body">{pair.split('|')[0] || 'Headphones'}</span>
        <span className="num text-footnote text-label2">{delay === null ? 'Not checked' : `${Math.round(delay * 1000)} ms late`}</span>
      </p>
      <Button kind="tonal" onClick={() => setOpen(true)}>{delay === null ? 'Check' : 'Check again'}</Button>
      {open && <HeadphoneSheet onClose={() => setOpen(false)} />}
    </div>
  );
}
