import { useDesktop, useMedia, useShortPhone, useLowPhone } from '../ui/media';
import { useFlatPhone, useSidewaysPhone } from '../ui/orientation';

/** How wide the note circle draws. It holds the question, so it takes the height the count and the keys leave. */
export function useCircleSize(): number {
  const desk = useDesktop();
  const [tall, roomy] = [useMedia('(min-height: 860px)'), useMedia('(min-height: 720px)')];
  const short = useShortPhone();
  const low = useLowPhone();
  const sideways = useSidewaysPhone();
  const flat = useFlatPhone();
  if (desk) return tall ? 460 : roomy ? 380 : 312;
  if (sideways) return flat ? 180 : 220;
  return short ? 212 : low ? 244 : 288;
}
