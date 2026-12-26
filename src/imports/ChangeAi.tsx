import { useState } from 'react';
import { Overlay } from '../ui/parts';
import { ChooseAi } from './ChooseAi';

/** Another AI than the one chosen at setup, or the same one connected again. */
export function ChangeAi({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [foot, setFoot] = useState<HTMLElement | null>(null);
  return (
    <Overlay open={open} onClose={onClose} title="Choose your AI" size="sm" footer={<div ref={setFoot} className="w-full" />}>
      <div className="px-2 pt-1 pb-6 lg:px-6">{open && <ChooseAi onDone={onClose} foot={foot} />}</div>
    </Overlay>
  );
}
