// @vitest-environment happy-dom
import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { Reminder } from './Reminder';

const { setPref, download } = vi.hoisted(() => ({ setPref: vi.fn<(key: string, value: unknown) => Promise<void>>(() => Promise.resolve()), download: vi.fn() }));
vi.mock('../store/prefs', () => ({ getPref: () => Promise.resolve(undefined), setPref }));
vi.mock('../app/reminder', async (real) => ({ ...(await real<typeof import('../app/reminder')>()), downloadIcs: download }));
const { saveReminder } = await import('../app/reminder');

const on = { on: true, time: '19:30', days: [true, true, true, true, true, false, false], notify: false };
/** The time last written to storage. */
const savedTime = () => (setPref.mock.lastCall?.[1] as { time: string } | undefined)?.time;
const Probe = () => <Reminder />;

/** Types into the field the way the browser reports it: the value, then an input event React hears. */
function type(input: HTMLInputElement, value: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

describe('Reminder', () => {
  it('keeps Add to calendar tappable after every tap, and never claims the event was added', async () => {
    await act(() => saveReminder(on));
    const { el, unmount } = mount(<Probe />);
    const add = () => [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Add to calendar'));
    const status = () => el.querySelector('[role="status"]');
    let last: Element | null | undefined = null;
    for (let i = 1; i <= 3; i++) {
      const b = add();
      expect(b?.disabled).toBe(false);
      act(() => b?.click());
      expect(download).toHaveBeenCalledTimes(i);
      // The tap says the file came down, as a status rather than an error.
      expect(status()?.textContent).toBe('Calendar file downloaded. Open it to add.');
      // Each tap puts a new node in the status region, so a repeat tap is announced again.
      const node = status()?.firstElementChild;
      expect(node).toBeTruthy();
      expect(node).not.toBe(last);
      last = node;
    }
    expect(el.textContent).not.toContain('Added');
    expect(el.querySelector('[role="alert"]')).toBeNull();
    unmount();
  });

  it('sets an exact time through the real field, and a cleared segment is not snapped back while typing', async () => {
    await act(() => saveReminder(on));
    const { el, unmount } = mount(<Probe />);
    const input = el.querySelector<HTMLInputElement>('input[type="time"]');
    expect(input?.getAttribute('aria-label')).toBe('Reminder time');
    if (!input) throw new Error('no time field');
    act(() => input.focus());
    // Clearing the hours to retype them: the browser reports '' and the field must stay as typed.
    type(input, '');
    expect(input.value).toBe('');
    expect(savedTime()).toBe('19:30');
    type(input, '06:47');
    expect(savedTime()).toBe('06:47');
    // Leaving a half-cleared field shows the saved time again, unchanged.
    type(input, '');
    act(() => input.blur());
    expect([input.value, savedTime()]).toEqual(['06:47', '06:47']);
    unmount();
  });
});
