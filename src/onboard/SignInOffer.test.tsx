// @vitest-environment happy-dom
import { act } from 'react';
import { expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { SignInOffer } from './SignInOffer';

// A failure landing after "Start setting up now" must be written into a status already mounted, or nothing announces
// it.
const read = vi.hoisted(() => ({ failed: null as 'sync' | 'move' | null, listeners: new Set<() => void>() }));
vi.mock('../account/session', async () => {
  const { useSyncExternalStore } = await import('react');
  return {
    retryFirstRead: () => {},
    useAccount: () => ({ status: 'signedin' }),
    useFirstRead: () => {
      const failed = useSyncExternalStore(
        (l) => (read.listeners.add(l), () => read.listeners.delete(l)),
        () => read.failed,
      );
      return { held: false, waiting: false, failed, asked: false };
    },
  };
});

it('writes a later failure into the status already mounted, without moving focus', () => {
  const { el, unmount } = mount(<SignInOffer desk={false} />);
  const region = el.querySelector('[role="status"]');
  expect(region?.textContent).toBe('');
  expect(region?.hasAttribute('data-focus-first')).toBe(false);
  act(() => {
    read.failed = 'sync';
    read.listeners.forEach((l) => l());
  });
  expect(el.querySelector('[role="status"]')).toBe(region);
  expect(region?.textContent).toBe('Couldn’t check your account.');
  expect(document.activeElement).toBe(document.body);
  unmount();
});
