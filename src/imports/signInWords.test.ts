import { describe, expect, it } from 'vitest';
import type { HelperView } from './helper';
import type { HelperState, YouTube, YouTubeBrowser } from './helperTypes';
import { signInWords } from './signInWords';

const browser = (name: string, more: Partial<YouTubeBrowser> = {}): YouTubeBrowser => ({ id: name.toLowerCase(), name, can: true, asks: false, signedIn: true, ...more });
const view = (youtube: Partial<YouTube> | null | undefined, more: Partial<HelperState> = {}): HelperView => ({
  reach: 'ready',
  pairing: 'no',
  said: {
    me: 'me',
    damaged: new Set(),
    unsaved: null,
    state: { rev: 1, hold: { why: 'youtube', tryAt: null }, parts: null, ai: { choice: 'gemini', state: 'ready', until: null }, last: null, settings: { startWithComputer: false, tellWhenReady: false }, busyForOther: false, jobs: [], youtube: youtube && { need: true, state: 'ask', browser: null, browsers: [], ...youtube }, ...more },
  } as unknown as HelperView['said'],
});
const say = (youtube: Partial<YouTube>, here = 'Chrome') => signInWords(view(youtube), here);
const labels = (youtube: Partial<YouTube>, here?: string) => say(youtube, here)?.buttons.map((b) => b.label);
const FIREFOX = { id: 'firefox', name: 'Firefox' };
const CHROME = { id: 'chrome', name: 'Chrome' };

describe('when YouTube wants a sign-in', () => {
  it('says nothing while it wants none, before the helper has looked, or while something else comes first', () => {
    expect(signInWords(view(undefined), 'Chrome')).toBeNull();
    expect(signInWords(view(null), 'Chrome')).toBeNull();
    expect(say({ need: false, state: 'ready', browser: FIREFOX })).toBeNull();
    expect(say({ state: 'looking' })).toBeNull();
    expect(signInWords(view({}, { hold: { why: 'offline', tryAt: null } }), 'Chrome')).toBeNull();
  });

  it('offers the browser that is signed in, and only asks which one when there are more', () => {
    expect(labels({ browsers: [browser('Firefox', { signedIn: false }), browser('Chrome')] })).toEqual(['Use Chrome sign-in']);
    expect(labels({ browsers: [browser('Firefox'), browser('Chrome'), browser('Brave')] })).toEqual(['Use Chrome sign-in', 'Use Firefox sign-in']);
  });

  it('opens YouTube in this browser when nobody is signed in', () => {
    const nobody = { signedIn: false };
    expect(labels({ browsers: [browser('Firefox', nobody), browser('Chrome', nobody)] })).toEqual(['Sign in with Chrome', 'Sign in with Firefox']);
  });

  it('says beforehand that the computer will ask for a password, and prefers a browser that needs none', () => {
    const chrome = browser('Chrome', { asks: true });
    expect(say({ browsers: [chrome] })?.text).toMatch(/^Chrome needs your computer’s password first/);
    expect(say({ browsers: [chrome, browser('Firefox')] })?.text).toMatch(/^Chrome needs/);
    expect(labels({ browsers: [chrome, browser('Firefox')] })).toEqual(['Use Firefox sign-in', 'Use Chrome sign-in']);
  });

  it('names a browser that keeps its sign-in to itself, and the one that does not', () => {
    const words = say({ browsers: [browser('Chrome', { can: false, signedIn: false })] });
    expect(words?.text).toMatch(/^Chrome can’t share its sign-in, but Firefox can/);
    expect(words?.buttons).toEqual([{ label: 'Get Firefox', do: 'get-firefox' }]);
    expect(labels({ browsers: [] })).toEqual(['Get Firefox']);
  });

  it('offers another way when a browser did not share', () => {
    expect(labels({ state: 'locked', browser: CHROME, browsers: [browser('Chrome', { asks: true }), browser('Firefox')] })).toEqual(['Use Firefox sign-in', 'Ask again', 'Cancel']);
    expect(labels({ state: 'locked', browser: FIREFOX, browsers: [browser('Firefox')] })).toEqual(['Try again', 'Cancel']);
    expect(labels({ state: 'locked', browser: CHROME, browsers: [browser('Chrome')] })).toEqual(['Get Firefox', 'Cancel']);
  });

  it('says beforehand that signing in brings up the computer’s password question', () => {
    const waiting = { state: 'waiting' as const, browser: CHROME };
    expect(say({ ...waiting, browsers: [browser('Chrome', { asks: true, signedIn: false })] })?.text).toMatch(/asks for its password/);
    expect(say({ ...waiting, browsers: [browser('Chrome', { signedIn: false })] })?.text).not.toMatch(/password/);
  });

  it('says when it is tried again, today or on another day', () => {
    const refused = (tryAt: number) => signInWords(view({ state: 'refused', browser: FIREFOX }, { hold: { why: 'youtube', tryAt } }), 'Chrome')?.text;
    expect(refused(new Date().setHours(23, 58, 0, 0))).toMatch(/ again at\s\d/);
    expect(refused(Date.now() + 2 * 86_400_000)).toMatch(/ again on\s\w+day\sat\s\d/);
  });

  it('is short, ends in something to press, warns before the first use, and uses no words a learner has to look up', () => {
    const kinds = [[], [browser('Chrome', { can: false })], [browser('Chrome', { asks: true }), browser('Firefox', { asks: true })], [browser('Firefox', { signedIn: false }), browser('Chrome', { signedIn: false })]];
    for (const browsers of kinds) expect(say({ browsers })?.text).toContain('YouTube can restrict an account used for downloads.');
    for (const state of ['ask', 'waiting', 'reading', 'locked', 'refused'] as const)
      for (const browsers of kinds) {
        const words = say({ state, browser: state === 'ask' ? null : CHROME, browsers });
        expect(words?.buttons.length).toBeGreaterThan(0);
        const seen = [words?.title, words?.text, ...(words?.buttons.map((b) => b.label) ?? [])].join(' ');
        expect(seen.split(/\s+/).length, seen).toBeLessThanOrEqual(25);
        expect(`${seen} ${words?.tip}`).not.toMatch(/\b(bot|cookies?|ip|tokens?)\b/i);
      }
  });
});
