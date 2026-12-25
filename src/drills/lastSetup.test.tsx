// @vitest-environment happy-dom
import { act } from 'react';
import { expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { useScalesPref, useScalesShown, useSpiderPref, useSpiderShown } from './lastSetup';

const saved = vi.hoisted(() => ({ at: 3 }));
vi.mock('../store/prefs', () => ({ getPref: async () => ({ scale: 'minpent', key: 'A', position: saved.at, fret: saved.at, up: true, down: true, click: false }) }));

it.each([
  ['Scales', () => [useScalesShown()?.position, useScalesPref()?.position]],
  ['Spider', () => [useSpiderShown()?.fret, useSpiderPref()?.fret]],
])('shows a %s picture opened again its last setup at once, then the fresh one; a drill still waits for the read', async (_, useBoth) => {
  saved.at = 3;
  const seen: unknown[][] = [];
  function Probe() {
    seen.push(useBoth());
    return null;
  }
  const first = mount(<Probe />);
  await act(async () => undefined);
  first.unmount();
  expect([seen[0], seen.at(-1)]).toEqual([[undefined, undefined], [3, 3]]);
  seen.length = 0;
  saved.at = 1;
  const again = mount(<Probe />);
  await act(async () => undefined);
  again.unmount();
  expect([seen[0], seen.at(-1)]).toEqual([[3, undefined], [1, 1]]);
});
