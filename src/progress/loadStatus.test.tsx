// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { LoadStatus } from './loading';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const text = (el: HTMLElement) => el.querySelector('[role="status"]')?.textContent;

describe('LoadStatus', () => {
  it('mounts empty and says it a frame later, so screen readers announce it', () => {
    const { el, unmount } = mount(<LoadStatus on />);
    expect(text(el)).toBe('');
    act(() => void vi.advanceTimersToNextFrame());
    expect(text(el)).toBe('Loading your practice');
    unmount();
  });

  it('clears when the load lands and speaks again on a retry, in the same region', () => {
    const { el, render, unmount } = mount(<LoadStatus on label="Loading awards" />);
    act(() => void vi.advanceTimersToNextFrame());
    const region = el.querySelector('[role="status"]');
    render(<LoadStatus on={false} label="Loading awards" />);
    expect(text(el)).toBe('');
    render(<LoadStatus on label="Loading awards" />);
    expect(text(el)).toBe('Loading awards');
    expect(el.querySelector('[role="status"]')).toBe(region);
    unmount();
  });
});
