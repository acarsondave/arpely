// @vitest-environment happy-dom
import { StrictMode, useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount } from '../app/testDom';
import { useDrillRecord } from './drillRecord';

/** What each begun take recorded, in order: marks and how it ended. */
const takes: string[][] = [];
const mic = { info: { sampleRate: 48000, device: 'Built-in', settings: {} }, listeners: new Set<() => void>() };

vi.mock('./browser', () => ({
  audioInput: {
    micInfo: () => mic.info,
    subscribe: (l: () => void) => {
      mic.listeners.add(l);
      return () => mic.listeners.delete(l);
    },
  },
}));
vi.mock('./diagnostics', () => ({
  beginDrill: () => {
    const rows: string[] = [];
    takes.push(rows);
    let last = '';
    let ended = false;
    return {
      mark: (kind: string) => void (ended || rows.push(kind)),
      mic: (info: { device: string }) => {
        if (ended || info.device === last) return;
        last = info.device;
        rows.push(`mic ${info.device}`);
      },
      end: (why: string) => {
        if (!ended) rows.push(`end ${why}`);
        ended = true;
      },
    };
  },
}));

afterEach(() => {
  takes.length = 0;
  mic.listeners.clear();
  mic.info = { ...mic.info, device: 'Built-in' };
});

/** A drill hook's shape: the recorder first, then the effect that runs the take and marks stop when it ends. */
function Drill({ take = 'G|0', over = false }: { take?: string; over?: boolean }) {
  const rec = useDrillRecord(take, 0, over);
  useEffect(() => {
    if (over) return;
    const log = rec.start(() => ({ kind: 'chords', targets: ['G'], pool: ['G'], capo: null, settings: {} }), { key: take, epoch: 0 });
    return () => log.mark('stop');
  }, [rec, take, over]);
  return null;
}

describe('useDrillRecord under StrictMode', () => {
  it('keeps one take through the double run and records stop before leave', async () => {
    const { unmount } = mount(
      <StrictMode>
        <Drill />
      </StrictMode>,
    );
    await Promise.resolve();
    expect(takes).toHaveLength(1);
    unmount();
    await Promise.resolve();
    expect(takes).toHaveLength(1);
    expect(takes[0]?.slice(-2)).toEqual(['stop', 'end leave']);
    expect(takes[0]).not.toContain('end new');
  });

  it('marks a mic switched mid-take, with no pause', async () => {
    const { unmount } = mount(<Drill />);
    mic.info = { ...mic.info, device: 'Headset' };
    mic.listeners.forEach((l) => l());
    unmount();
    await Promise.resolve();
    expect(takes[0]).toContain('mic Headset');
  });

  it('ends a finished take once, not again on leaving', async () => {
    const { render, unmount } = mount(<Drill />);
    render(<Drill over />);
    unmount();
    await Promise.resolve();
    expect(takes[0]?.filter((r) => r.startsWith('end'))).toEqual(['end finish']);
  });

  it('marks stop before ending a take for a new key', async () => {
    const { render, unmount } = mount(<Drill />);
    render(<Drill take="D|0" />);
    unmount();
    await Promise.resolve();
    expect(takes[0]?.slice(-2)).toEqual(['stop', 'end new']);
    expect(takes).toHaveLength(2);
  });
});
