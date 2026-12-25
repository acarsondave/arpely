import { describe, expect, it } from 'vitest';
import type { Onboarding } from '../store/model';
import { entryScreen } from './entry';

const setup = (step: Onboarding['step'], chords: string[] = []): Onboarding => ({ status: 'open', step, chords, heard: [], module: null, mic: false });
const loading = { status: 'loading', routines: [], onboarding: null };
const fresh = { status: 'ready', routines: [], onboarding: null };
const returning = { status: 'ready', routines: [{}], onboarding: null };

describe('entryScreen: what the first frame shows', () => {
  it('shows nothing but the canvas until storage answers, for new and returning users alike', () => {
    expect(entryScreen(true, loading, {}, false)).toBe('boot');
    expect(entryScreen(true, loading, { skipped: 1, welcomed: true }, true)).toBe('boot');
  });

  it('opens a new tab user on the install step, then setup once it is skipped, never on Today', () => {
    expect(entryScreen(true, fresh, {}, false)).toBe('install');
    expect(entryScreen(true, fresh, { skipped: 1 }, false)).toBe('setup');
    // Setup part way through goes straight back to it.
    expect(entryScreen(true, { ...fresh, onboarding: setup(2) }, {}, false)).toBe('setup');
    expect(entryScreen(true, { ...fresh, onboarding: setup(1, ['A']) }, {}, false)).toBe('setup');
  });

  it('greets the installed app first, and never asks it to install', () => {
    expect(entryScreen(true, fresh, {}, true)).toBe('welcome');
    expect(entryScreen(true, fresh, { welcomed: true }, true)).toBe('setup');
    expect(entryScreen(true, returning, { welcomed: true }, true)).toBeNull();
  });

  it('lands a returning user on Today, and leaves deep links and failed storage alone', () => {
    expect(entryScreen(true, returning, { skipped: 1 }, false)).toBeNull();
    expect(entryScreen(false, loading, {}, false)).toBeNull();
    expect(entryScreen(false, fresh, {}, false)).toBeNull();
    expect(entryScreen(true, { ...fresh, status: 'failed' }, {}, false)).toBeNull();
  });
});
