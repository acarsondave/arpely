import { useEffect, useState } from 'react';
import { getPref, setPref } from '../store/prefs';
import { asScaleConfig, SCALE_START, type ScaleConfig } from './scales';
import { asSpiderConfig, SPIDER_START, type SpiderConfig } from './spider';

type Key = 'scalesConfig' | 'spiderConfig';
/** What each setup last read as, so a picture opened again draws at once instead of flashing blank. */
const seen = new Map<Key, unknown>();

/** The last setup picked for a drill, null until read, and read again when `at` changes. A routine's task has no setup of its own, so it runs this. */
function useLastSetup<T>(key: Key, clean: (v: unknown) => T, start: T, at?: string): T | null {
  const [cfg, setCfg] = useState<T | null>(null);
  useEffect(() => {
    getPref(key).then(
      (v) => {
        const read = clean(v);
        seen.set(key, read);
        setCfg(read);
      },
      (err: unknown) => {
        console.warn(`The last ${key} could not be read; using the start.`, err);
        setCfg(start);
      },
    );
  }, [key, clean, start, at]);
  return cfg;
}

export const useSpiderPref = (at?: string) => useLastSetup<SpiderConfig>('spiderConfig', asSpiderConfig, SPIDER_START, at);
export const useScalesPref = (at?: string) => useLastSetup<ScaleConfig>('scalesConfig', asScaleConfig, SCALE_START, at);

/** The click switched on or off in the drill itself, kept in its setup, so the next run starts the way it was left. */
export function keepClick(key: Key, click: boolean) {
  const kept = key === 'scalesConfig' ? getPref(key).then((v) => setPref(key, { ...asScaleConfig(v), click })) : getPref(key).then((v) => setPref(key, { ...asSpiderConfig(v), click }));
  kept.catch((err: unknown) => console.warn(`The click could not be kept in ${key}.`, err));
}

/** For a picture only: the setup as last read until the fresh read lands. A drill waits for the read itself. */
export const useSpiderShown = () => useSpiderPref() ?? (seen.get('spiderConfig') as SpiderConfig | undefined);
export const useScalesShown = () => useScalesPref() ?? (seen.get('scalesConfig') as ScaleConfig | undefined);
