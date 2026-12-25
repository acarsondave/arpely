import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ImportRecord, LessonSong } from '../store/lessonSong';
import { browserName, deviceOf, downloads } from './device';
import type { HelperView } from './helper';
import type { HelperState, Job } from './helperTypes';
import { isPlaylist, linksIn, nameOf, videoIn } from './links';
import { haveOf, rowsOf, summary, titleOf } from './rows';
import type { Ready } from './runner';
import { aiName, failureOf, heldBy, questionOf, refusalOf, stepHeld, stepName, troubleOf } from './words';

const V = '_BMTs2ybeUE';
const record = (id: string, place: number, more: Partial<ImportRecord> = {}): ImportRecord => ({ id, link: `https://youtu.be/${V}`, place, updatedAt: 1, ...more });
const records = (...all: ImportRecord[]) => new Map(all.map((r) => [r.id, r]));
const job = (id: string, state: Job['state']): Job => ({ id, link: '', video: null, state, refusal: null, question: null, failed: null, tries: 0, again: false, workedSeconds: 0, steps: [], found: {} });
const helperState = (more: Partial<HelperState> = {}): HelperState => ({
  rev: 1, hold: null, parts: null, ai: { choice: 'gemini', state: 'ready', until: null }, last: null, settings: { startWithComputer: false, tellWhenReady: true }, busyForOther: false, jobs: [], ...more,
});
const ready = (more: Partial<HelperState> = {}, damaged: string[] = []) => ({ state: helperState(more), damaged: new Set(damaged) }) as unknown as Ready;
const view = (more: Partial<HelperView>): HelperView => ({ reach: 'ready', said: ready(), pairing: 'no', ...more });
const chart = (id: string, more: Partial<LessonSong> = {}) => ({ id, title: 'Jolene', draft: true, lesson: { id: V }, ...more }) as LessonSong;
const HERE = { can: true, mine: ['pc'] };

describe('links', () => {
  it.each([
    `https://www.youtube.com/watch?v=${V}&t=30s`,
    `https://m.youtube.com/watch?list=PL1&v=${V}`,
    `youtu.be/${V}?si=abc`,
    `https://youtube.com/shorts/${V}`,
    `https://www.youtube.com/live/${V}`,
    `https://www.youtube-nocookie.com/embed/${V}`,
  ])('finds the video in %s', (link) => expect(videoIn(link)).toBe(V));

  it.each(['https://vimeo.com/123', `https://notyoutube.com/watch?v=${V}`, 'https://youtu.be/short', 'https://youtube.com/@someone', 'nonsense', 'https://'])('finds none in %s', (link) => expect(videoIn(link)).toBeNull());

  it('tells a playlist from a video copied out of one', () => {
    expect(isPlaylist('https://www.youtube.com/playlist?list=PL1')).toBe(true);
    expect(isPlaylist(`https://www.youtube.com/watch?v=${V}&list=PL1`)).toBe(false);
  });

  it('picks the links out of a pasted message, each lesson once', () => {
    expect(linksIn(`try this: https://youtu.be/${V}, or\nhttps://www.youtube.com/watch?v=${V} and www.youtube.com/watch?v=CZlIfnhqk-w`)).toEqual([`https://www.youtube.com/watch?v=${V}`, 'www.youtube.com/watch?v=CZlIfnhqk-w']);
    expect(linksIn('no links here')).toEqual([]);
  });

  it.each([
    [`(https://youtu.be/${V})`, `https://youtu.be/${V}`],
    [`“https://youtu.be/${V}”`, `https://youtu.be/${V}`],
    [`[this one](https://youtu.be/${V})`, `https://youtu.be/${V}`],
    [`Watch https://youtu.be/${V}.`, `https://youtu.be/${V}`],
    [`1.youtu.be/${V}; and more`, `1.youtu.be/${V}`],
    [`music.youtube.com/watch?v=${V}|`, `music.youtube.com/watch?v=${V}`],
    ['https://youtu.be/aaaaaaaaaa_', 'https://youtu.be/aaaaaaaaaa_'],
    ['https://youtu.be/aaaaaaaaaa-.', 'https://youtu.be/aaaaaaaaaa-'],
    [`看这个：https://youtu.be/${V}。`, `https://youtu.be/${V}`],
    [`https://youtu.be/${V}\u200b`, `https://youtu.be/${V}`],
    [`（https://youtu.be/${V}）🎸`, `https://youtu.be/${V}`],
    [`«https://youtu.be/${V}»`, `https://youtu.be/${V}`],
    [`https://youtu.be/${V}Â great lesson`, `https://youtu.be/${V}`],
    [`https://youtu.be/${V}×2`, `https://youtu.be/${V}`],
    [`https://www.youtube.com/watch?ab_channel=Música&v=${V}`, `https://www.youtube.com/watch?ab_channel=Música&v=${V}`],
    [`https://www.youtube.com/embed/${V}?origin=https://example.com`, `https://www.youtube.com/embed/${V}?origin=https://example.com`],
  ])('finds the link in %s', (text, link) => expect(linksIn(text)).toEqual([link]));

  it('takes two links apart that were pasted without a space', () => {
    expect(linksIn(`https://youtu.be/${V}https://youtu.be/aaaaaaaaaaa`)).toEqual([`https://youtu.be/${V}`, 'https://youtu.be/aaaaaaaaaaa']);
  });
});

describe('the name of a lesson', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('is what YouTube says, and nothing when it says nothing', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ title: 'Jolene lesson', author_name: 'Someone' }));
    expect(await nameOf(`https://youtu.be/${V}`)).toEqual({ id: V, title: 'Jolene lesson', by: 'Someone', seconds: null });
    vi.stubGlobal('fetch', async () => new Response('Unauthorized', { status: 401 }));
    expect(await nameOf(`https://youtu.be/${V}`)).toBeNull();
    vi.stubGlobal('fetch', async () => Promise.reject(new TypeError('offline')));
    expect(await nameOf(`https://youtu.be/${V}`)).toBeNull();
  });
});

describe('the list', () => {
  const at = (rows: ReturnType<typeof rowsOf>) => rows.map((r) => [r.id, r.at]);

  it('shows every open lesson once, charts first, in the order of the list', () => {
    const list = records(record('b', 2), record('a', 1), record('done', 0, { ended: 'stored' }), record('off', 3, { ended: 'removed' }));
    const said = ready({ jobs: [job('a', 'running'), job('b', 'queued'), job('off', 'running')] });
    expect(at(rowsOf(list, [chart('done')], said, HERE))).toEqual([['done', 'ready'], ['a', 'now'], ['b', 'next']]);
    // Also in the moment before the record of a new chart says it is one.
    expect(at(rowsOf(list, [chart('a')], said, HERE))).toEqual([['a', 'ready'], ['b', 'next']]);
  });

  it('keeps links for later until this computer can import', () => {
    expect(at(rowsOf(records(record('a', 1)), [], null, { can: false, mine: [] }))).toEqual([['a', 'saved']]);
  });

  it('leaves what another computer is doing to that computer', () => {
    const there = { state: 'running', computer: { id: 'mac', name: 'Studio' }, at: 1 };
    const here = { ...there, computer: { id: 'pc', name: 'Desk' } };
    expect(at(rowsOf(records(record('a', 1, { last: there }), record('b', 2, { last: here })), [], null, HERE))).toEqual([['a', 'elsewhere'], ['b', 'next']]);
  });

  it('asks for a person when a lesson can’t be brought in, whatever the helper says of it', () => {
    expect(at(rowsOf(records(record('a', 1)), [], ready({ jobs: [job('a', 'ready')] }, ['a']), HERE))).toEqual([['a', 'needs']]);
  });

  it('still shows a lesson in a state only a newer helper knows', () => {
    expect(at(rowsOf(records(record('a', 1)), [], ready({ jobs: [job('a', 'resting' as Job['state'])] }), HERE))).toEqual([['a', 'next']]);
  });

  it('calls a lesson by its link until it has a name', () => {
    const [bare, named] = rowsOf(records(record('a', 1), record('b', 2, { video: { id: V, title: 'Jolene lesson', by: '', seconds: null } })), [], null, HERE);
    expect([bare && titleOf(bare), named && titleOf(named)]).toEqual([`youtu.be/${V}`, 'Jolene lesson']);
  });

  it('knows a lesson that is here already, as a song, a chart or a place in the list', () => {
    const link = `https://www.youtube.com/watch?v=${V}`;
    expect(haveOf(link, records(), [chart('s', { draft: undefined })])?.is).toBe('song');
    expect(haveOf(link, records(), [chart('s')])?.is).toBe('chart');
    expect(haveOf(link, records(record('a', 1)), [])?.is).toBe('listed');
    expect(haveOf(link, records(record('a', 1, { ended: 'removed' })), [])).toBeNull();
  });

  it('sums up in one line, what needs a person first', () => {
    const list = records(record('a', 1), record('b', 2), record('c', 3));
    const rows = rowsOf(list, [chart('x')], ready({ jobs: [job('a', 'running'), job('b', 'failed'), job('c', 'waiting')] }), HERE);
    expect(summary(rows, { held: false, asking: false, phone: false })).toBe('1 ready to check · 1 needs you · 2 importing');
    expect(summary(rows, { held: true, asking: true, phone: false })).toBe('1 ready to check · 1 needs you · 1 waiting for you to ask Claude · 1 on hold');
    expect(summary([], { held: false, asking: false, phone: false })).toBeNull();
  });
});

describe('what is wrong', () => {
  const hold = (why: NonNullable<HelperState['hold']>['why']) => view({ said: ready({ hold: { why, tryAt: null } }) });
  const ai = (state: HelperState['ai']['state']) => view({ said: ready({ ai: { choice: 'chatgpt', state, until: null } }) });
  const fix = (v: HelperView, missing = false) => troubleOf(v, missing)?.action?.fix;

  it('is nothing while all is well, or before the helper was looked for', () => {
    expect(troubleOf(view({}), false)).toBeNull();
    expect(troubleOf(view({ reach: 'unknown', said: null }), false)).toBeNull();
  });

  it('offers the one thing that puts it right', () => {
    expect(fix(view({ reach: 'absent', said: null }))).toBe('open');
    expect(fix(view({ reach: 'absent', said: null }), true)).toBe('get');
    expect(fix(view({ reach: 'old', said: null }))).toBe('get');
    expect(fix(view({ reach: 'ahead', said: null }))).toBe('reload');
    expect(fix(view({ reach: 'unpaired', said: null }))).toBe('connect');
    expect(fix(hold('paused'))).toBe('resume');
    expect(fix(hold('battery'))).toBe('go-anyway');
    expect(fix(hold('disk'))).toBe('check');
    expect(fix(hold('youtube'))).toBe('try-now');
    expect(fix(ai('none'))).toBe('ai-change');
    expect(fix(ai('signin'))).toBe('ai-signin');
    expect(fix(ai('down'))).toBe('ai-try');
  });

  it('says when this browser has no room for what the helper finished', () => {
    const full = view({ said: { ...ready(), unsaved: 'quota' } });
    expect(troubleOf(full, false)?.text).toMatch(/no room/);
  });

  it('has words for what only a newer helper says, and nothing to say yes to', () => {
    for (const code of ['brand-new', 'constructor', null]) {
      expect([refusalOf(code).title, failureOf(code).title, stepName(code), aiName(code)]).toEqual([expect.any(String), expect.any(String), 'Another step', 'The AI']);
      expect(questionOf(code)).toBeNull();
    }
  });

  it('holds only the steps that can’t go on', () => {
    const stopped = (v: HelperView) => (['fetch', 'look', 'listen', 'read', 'build'] as const).filter((s) => stepHeld(heldBy(v), s));
    expect(stopped(view({}))).toEqual([]);
    expect(stopped(hold('paused'))).toEqual(['fetch', 'look', 'listen', 'read', 'build']);
    expect(stopped(hold('offline'))).toEqual(['fetch', 'read', 'build']);
    expect(stopped(hold('youtube'))).toEqual(['fetch']);
    expect(stopped(ai('limit'))).toEqual(['read', 'build']);
  });
});

describe('this device', () => {
  const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
  const EDGE = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0';

  it('tells computers that can import from devices that can’t', () => {
    expect(deviceOf({ userAgent: EDGE, maxTouchPoints: 10 })).toBe('windows');
    expect(deviceOf({ userAgent: MAC, maxTouchPoints: 0 })).toBe('mac');
    expect(deviceOf({ userAgent: MAC, maxTouchPoints: 5 })).toBe('phone');
    expect(deviceOf({ userAgent: 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) Chrome/130.0.0.0', maxTouchPoints: 0 })).toBe('other');
    expect(deviceOf({ userAgent: 'Mozilla/5.0 (Linux; Android 15) Chrome/130.0.0.0 Mobile', maxTouchPoints: 5 })).toBe('phone');
    expect([browserName({ userAgent: EDGE }), browserName({ userAgent: MAC })]).toEqual(['Edge', 'Safari']);
  });

  it('offers both Mac downloads only when the browser won’t say which chip it has', async () => {
    const nav = (architecture?: string) => ({ userAgentData: { getHighEntropyValues: async () => ({ architecture }) } }) as unknown as Navigator;
    expect(await downloads('mac', nav('arm'))).toHaveLength(1);
    expect(await downloads('mac', nav('x86'))).toHaveLength(1);
    expect(await downloads('mac', {} as Navigator)).toHaveLength(2);
    expect(await downloads('phone', {} as Navigator)).toEqual([]);
  });
});
