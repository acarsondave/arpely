// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest';
import { useNewPageAtTop } from './pageTop';
import { mountHook } from './testDom';

it('takes each new page to its top, and leaves the launch page alone', () => {
  const main = document.body.appendChild(document.createElement('main'));
  const scrollTo = vi.spyOn(main, 'scrollTo').mockImplementation(() => undefined);
  let path = '/';
  const { rerender, unmount } = mountHook(() => useNewPageAtTop(path));
  expect(scrollTo).not.toHaveBeenCalled();
  path = '/songs';
  rerender();
  expect(scrollTo).toHaveBeenCalledExactlyOnceWith(0, 0);
  path = '/';
  rerender();
  expect(scrollTo).toHaveBeenCalledTimes(2);
  unmount();
});
