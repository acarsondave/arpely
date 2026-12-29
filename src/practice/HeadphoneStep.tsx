import { HeadphonePicture, useHeadphoneCheck } from '../app/HeadphoneCheck';
import { useShortcuts } from '../app/shortcuts';
import { ArrowCounterClockwise } from '../ui/icons';
import { Act, Actions, Page, ResultTop } from './frame';

/** Before the first drill scored on the click in new headphones: a few seconds to measure them, once. */
export function HeadphoneStep({ onDone, onClose }: { onDone: () => void; onClose: () => void }) {
  const check = useHeadphoneCheck(onDone);
  const { state, again, skip } = check;
  useShortcuts({ Escape: onClose, s: state === 'heard' ? undefined : skip, Enter: state === 'unheard' ? again : state === 'heard' ? onDone : undefined });
  return (
    <Page>
      <ResultTop title="Headphones" onClose={onClose} />
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center">
        <HeadphonePicture check={check} />
      </div>
      <Actions bounded>
        {state === 'listening' && <Act kind="quiet" label="Skip" keys="S" onClick={skip} />}
        {state === 'unheard' && (
          <>
            <Act label="Skip" keys="S" onClick={skip} />
            <Act kind="primary" icon={<ArrowCounterClockwise size={22} weight="bold" aria-hidden />} label="Try again" keys="Enter" onClick={again} />
          </>
        )}
        {state === 'heard' && <Act kind="primary" label="Continue" keys="Enter" onClick={onDone} />}
      </Actions>
    </Page>
  );
}
