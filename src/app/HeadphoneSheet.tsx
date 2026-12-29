import { Button } from '../ui/Button';
import { Overlay } from '../ui/parts';
import { HeadphonePicture, useHeadphoneCheck } from './HeadphoneCheck';

/** The headphone check over the screen in use. `once`: it came up by itself, so closing it is a skip and it stays away. A hand holding headphones to a phone must not do that by accident. */
export function HeadphoneSheet({ once = false, onClose }: { once?: boolean; onClose: () => void }) {
  const check = useHeadphoneCheck(onClose);
  const close = once && check.state !== 'heard' ? check.skip : onClose;
  const leave = once ? 'Skip' : 'Cancel';
  const footer =
    check.state === 'unheard' ? (
      <>
        <Button kind="tonal" onClick={close}>{leave}</Button>
        <Button onClick={check.again}>Try again</Button>
      </>
    )
    : check.state === 'heard' ? <Button onClick={onClose}>Done</Button>
    : <Button kind="tonal" onClick={close}>{leave}</Button>;
  return (
    <Overlay open bare steady={once} title="Headphones" onClose={close} footer={footer}>
      <div className="px-8 pt-10 pb-8">
        <HeadphonePicture check={check} />
      </div>
    </Overlay>
  );
}
