import { describe, expect, it } from 'vitest';
import type { Onboarding } from '../store/model';
import { moduleForChords } from '../plan/curriculum';
import { needsOnboarding, placedChords } from './trigger';

const at = (status: Onboarding['status']): Onboarding => ({ status, step: 2, chords: [], heard: [], module: null, mic: false });

describe('needsOnboarding', () => {
  it('opens on a fresh install once storage has loaded', () => {
    expect(needsOnboarding({ status: 'loading', routines: [], onboarding: null })).toBe(false);
    expect(needsOnboarding({ status: 'ready', routines: [], onboarding: null })).toBe(true);
  });

  it('resumes setup that was left part way', () => {
    expect(needsOnboarding({ status: 'ready', routines: [], onboarding: at('open') })).toBe(true);
  });

  it('stays closed once dismissed, completed, or a routine exists', () => {
    expect(needsOnboarding({ status: 'ready', routines: [], onboarding: at('dismissed') })).toBe(false);
    expect(needsOnboarding({ status: 'ready', routines: [], onboarding: at('completed') })).toBe(false);
    expect(needsOnboarding({ status: 'ready', routines: [{}], onboarding: null })).toBe(false);
  });

  it('does not open over storage that failed to load', () => {
    expect(needsOnboarding({ status: 'failed', routines: [], onboarding: null })).toBe(false);
  });
});

describe('placedChords', () => {
  const check = (heard: string[], module: number | null = null) => ({ chords: [], heard, module });

  it('places you at the latest module you play a chord of, knowing the ones before it but not the rest of it', () => {
    const known = placedChords(['Cadd9'], check(['Em', 'F']));
    expect(moduleForChords(known)).toBe(3);
    expect(known).toEqual(expect.arrayContaining(['Cadd9', 'D', 'A', 'E', 'Em', 'F']));
    expect(known).not.toContain('Am');
  });

  it('places you where you picked, leaving out chords heard past it', () => {
    const known = placedChords([], check(['G', 'Em'], 3));
    expect(moduleForChords(known)).toBe(3);
    expect(known).not.toContain('G');
  });

  it('claims the picked module when you hold none of its chords', () => {
    expect(placedChords([], check([], 2))).toEqual(['D', 'A', 'E']);
  });
});
