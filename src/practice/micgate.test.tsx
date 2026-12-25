import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Task } from '../store/model';
import { MicGate } from './MicGate';

const mic = vi.hoisted(() => ({ status: 'denied' }));
vi.mock('../audio/browser', () => ({ useInputState: () => ({ status: mic.status }) }));
vi.mock('../app/mic', () => ({ micSentence: () => 'Microphone blocked.' }));
vi.mock('../ui/media', () => ({ BP: {}, useMedia: () => false, useDesktop: () => false }));
vi.mock('../app/shortcuts', () => ({ useShortcuts: () => undefined }));
vi.mock('../ui/InfoTip', () => ({ InfoTip: () => null }));

const task: Task = { id: 'c', title: 'Chord changes', drill: 'changes', seconds: 60, note: '', chords: ['G', 'C'] };
const html = () => renderToStaticMarkup(<MicGate task={task} lease={{ start: async () => undefined }} onContinue={() => undefined} onClose={() => undefined} />);

describe('mic gate', () => {
  it('draws the blocked mark inside its disc, so the ring never grows it', () => {
    mic.status = 'denied';
    const out = html();
    expect(out).toContain('shadow-[inset_0_0_0_2px_var(--bad)]');
    expect(out).not.toMatch(/\bring-2\b/);
  });

  it('closes a phone page with its buttons, no gap of their own above them', () => {
    for (const status of ['denied', 'prompt']) {
      mic.status = status;
      const row = /<div class="flex w-full shrink-0[^"]*">/.exec(html())?.[0] ?? '';
      expect(row, status).not.toBe('');
      expect(row, status).not.toMatch(/\bpt-\d/);
    }
  });
});
