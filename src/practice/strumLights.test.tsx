// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { useStrumTiming } from '../audio/strumTiming';

/** 1.1 s into a take whose delay came out at 200 ms, where the browser says 20. */
vi.mock('../audio/strumGrid', async (real) => ({
  ...(await real<object>()),
  runGrid: (_graph: unknown, _mic: unknown, _grid: unknown, _metre: unknown, on: { tick: (...now: unknown[]) => void }) => {
    on.tick(1.1, 0.2, 'heard', 0);
    return () => undefined;
  },
}));
vi.mock('../audio/browser', () => ({ inputScript: null, audioInput: { clock: { now: () => 1.1, latency: () => 0.02 }, getState: () => ({ status: 'live', device: 'Built-in microphone' }), subscribe: () => () => undefined, micInfo: () => null } }));

const Lights = () => <p>light {useStrumTiming(60, { running: true, clickOn: true, epoch: 1 }).at}</p>;

it('keeps the lights with the click as it is heard, not as the browser times it', () => {
  mount(<Lights />);
  expect(document.body.textContent).toContain('light 0');
});
