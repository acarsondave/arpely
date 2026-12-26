import { useEffect, useState } from 'react';
import { OPEN_HELPER } from './device';
import { useHelper } from './helper';

const OPENS_MS = 20_000;
/** The helper is opened by its own address, and a browser never says whether anything came of that. */
export function useOpening() {
  const { reach } = useHelper();
  const [state, setState] = useState<'no' | 'opening' | 'missing'>('no');
  if (reach === 'ready' && state !== 'no') setState('no');
  useEffect(() => {
    if (state !== 'opening') return;
    const t = setTimeout(() => setState('missing'), OPENS_MS);
    return () => clearTimeout(t);
  }, [state]);
  const open = () => {
    setState('opening');
    location.href = OPEN_HELPER;
  };
  return { state, open };
}
