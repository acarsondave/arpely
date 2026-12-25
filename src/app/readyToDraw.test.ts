// @vitest-environment happy-dom
// @vitest-environment-options { "url": "http://localhost/" }
import { beforeEach, expect, it, vi } from 'vitest';

const never = () => new Promise<never>(() => {});
const { loadFirst, load, get, loadInstall } = vi.hoisted(() => ({ loadFirst: vi.fn(), load: vi.fn(), get: vi.fn(), loadInstall: vi.fn() }));
vi.mock('./screens', () => ({ loadFirst }));
vi.mock('../store/library', () => ({ library: { load, get } }));
vi.mock('./installEntry', () => ({ loadInstall }));
const { readyToDraw } = await import('./readyToDraw');

const settles = async () => {
  let done = false;
  void readyToDraw().then(() => (done = true));
  await new Promise((next) => setTimeout(next, 0));
  return done;
};

beforeEach(() => {
  history.replaceState(null, '', '/');
  loadFirst.mockResolvedValue(undefined);
  load.mockResolvedValue(undefined);
  loadInstall.mockImplementation(never);
  get.mockReturnValue({ status: 'ready', routines: [{}], onboarding: null });
});

it('waits for storage on Today', async () => {
  load.mockImplementation(never);
  expect(await settles()).toBe(false);
});

it('waits for install code only when the install step opens', async () => {
  expect(await settles()).toBe(true);
  get.mockReturnValue({ status: 'ready', routines: [], onboarding: null });
  expect(await settles()).toBe(false);
});

it("draws at once when the screen's code fails, though storage never answers", async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  loadFirst.mockRejectedValue(new Error('offline'));
  load.mockImplementation(never);
  expect(await settles()).toBe(true);
});

it('draws the not-found page without waiting for any code', async () => {
  history.replaceState(null, '', '/nowhere');
  loadFirst.mockImplementation(never);
  expect(await settles()).toBe(true);
});
