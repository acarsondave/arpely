import { describe, expect, it } from 'vitest';
import { asksToKeep } from './offline';

const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const FIREFOX = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0';
const FIREFOX_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/133.0 Mobile/15E148 Safari/605.1.15';

describe('keeping the saved files', () => {
  it('asks in Safari and Chrome tabs, which never prompt', () => {
    expect(asksToKeep(SAFARI, false)).toBe(true);
    expect(asksToKeep(CHROME, false)).toBe(true);
    // Firefox on iOS is WebKit underneath: no prompt either.
    expect(asksToKeep(FIREFOX_IOS, false)).toBe(true);
  });

  it('asks in Firefox only from the installed app, where a tab would show a prompt', () => {
    expect(asksToKeep(FIREFOX, false)).toBe(false);
    expect(asksToKeep(FIREFOX, true)).toBe(true);
  });
});
