// @vitest-environment happy-dom
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { audioInput, useMicLease } from '../audio/browser';
import type { InputState } from '../audio/inputState';
import { library, useLibrary } from '../store/library';
import Onboarding from './Onboarding';
import { needsOnboarding } from './trigger';

// happy-dom loads no CSS, so the waits art.ts reads come from tokens.css on disk, as in art.test.
for (const [, name = '', value = ''] of readFileSync('src/app/tokens.css', 'utf8').matchAll(/(--dur-(?:hold-wait|art-stall)):\s*([^;]+);/g))
  document.documentElement.style.setProperty(name, value);

const PRACTICE = 'First session';
function Practice() {
  useMicLease();
  return <p>{PRACTICE}</p>;
}
/** As App has it: setup covers the app until the library says it is finished. */
const Host = () => (needsOnboarding(useLibrary()) ? <Onboarding /> : <Practice />);

const press = (name: string) =>
  act(async () => {
    const button = [...document.querySelectorAll('button')].find((b) => b.textContent?.startsWith(name));
    if (!button) throw new Error(`No ${name} button`);
    button.click();
  });

it('hands the mic from setup to the first session, which turns it off when it closes', async () => {
  let state: InputState = { status: 'prompt' };
  vi.spyOn(audioInput, 'getState').mockImplementation(() => state);
  vi.spyOn(audioInput, 'start').mockImplementation(async () => void (state = { status: 'live', device: 'Built-in' }));
  const stop = vi.spyOn(audioInput, 'stop').mockResolvedValue();

  await library.load();
  const view = mount(<Host />);
  await press('Listen');
  expect(state.status).toBe('live');
  await act(() => library.setOnboarding({ status: 'open', step: 3, chords: ['A', 'D'], heard: [], module: 1, mic: true }));
  await press('Start');
  await vi.waitFor(async () => {
    await act(async () => {});
    expect(document.body.textContent).toContain(PRACTICE);
  });
  expect(stop).not.toHaveBeenCalled();
  view.unmount();
  expect(stop).toHaveBeenCalledTimes(1);
});
