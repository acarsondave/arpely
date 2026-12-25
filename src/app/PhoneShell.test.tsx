// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { PhoneShell } from './PhoneShell';
import { mount } from './testDom';

afterEach(() => void vi.restoreAllMocks());

it('measures the large title on the first scroll, not while the page is first drawn', () => {
  const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(52);
  const { el, unmount } = mount(<PhoneShell active={null} title="Today">page</PhoneShell>);
  expect(height).not.toHaveBeenCalled();
  const main = el.querySelector('main');
  const large = el.querySelector('h1')?.parentElement;
  const scroll = (top: number) =>
    act(() => {
      if (main) main.scrollTop = top;
      main?.dispatchEvent(new Event('scroll'));
    });
  scroll(26);
  expect([large?.style.transform, large?.style.opacity]).toEqual(['translateY(-26px)', '0']);
  scroll(0);
  expect(large?.style.opacity).toBe('1');
  expect(height).toHaveBeenCalledTimes(1);
  unmount();
});
