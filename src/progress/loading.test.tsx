import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AwardsSkeleton } from './AwardsPane';
import { HistoryEmpty, HistorySkeleton, JourneySkeleton, LoadStatus, OverviewSkeleton } from './loading';

let desktop = false;
vi.mock('../ui/media', () => ({ useDesktop: () => desktop }));

describe('Progress loading states', () => {
  it('hides every skeleton from assistive tech, with no busy region that never clears', () => {
    for (const Skeleton of [HistorySkeleton, OverviewSkeleton, JourneySkeleton]) {
      for (const desk of [false, true]) {
        const html = renderToStaticMarkup(<Skeleton desk={desk} />);
        expect(html, `${Skeleton.name} desk=${desk}`).toMatch(/^<div aria-hidden="true"/);
        expect(html).not.toMatch(/role="status"|aria-busy/);
      }
    }
  });

  it('hides the Awards shells too, leaving only the empty status line to be heard', () => {
    for (const desk of [false, true]) {
      desktop = desk;
      const html = renderToStaticMarkup(<AwardsSkeleton />);
      expect(html, `desk=${desk}`).toMatch(/^<div><div aria-hidden="true"/);
      expect(html.match(/role="status"/g)).toHaveLength(1);
      expect(html).not.toMatch(/aria-busy/);
    }
  });

  it('mounts the status line empty, since screen readers skip text a live region is born with', () => {
    expect(renderToStaticMarkup(<LoadStatus on />)).toBe('<p role="status" class="sr-only"></p>');
  });

  it('offers the one next step when nothing is recorded yet', () => {
    for (const desk of [false, true]) expect(renderToStaticMarkup(<HistoryEmpty desk={desk} />)).toContain('Start today’s session</button>');
  });
});
