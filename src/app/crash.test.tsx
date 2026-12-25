import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CrashBoundary, CrashScreen, crashReport } from './Crash';

vi.mock('../ui/media', () => ({ useDesktop: () => false }));
vi.mock('../ui/InfoTip', () => ({ InfoTip: () => null }));

describe('crash screen', () => {
  it('reports the error, its first frames and the page, not the whole stack', () => {
    const err = new TypeError('boom');
    err.stack = ['TypeError: boom', ...Array.from({ length: 9 }, (_, i) => `    at f${i} (app.js:${i}:1)`)].join('\n');
    const out = crashReport(err, '\n    at Today\n    at App', '/app/today');
    expect(out.split('\n')).toEqual(['TypeError: boom', 'at f0 (app.js:0:1)', 'at f1 (app.js:1:1)', 'at f2 (app.js:2:1)', 'at f3 (app.js:3:1)', 'in Today', 'page /app/today']);
  });

  it('names a non-Error throw instead of losing it', () => {
    expect(crashReport('nope', '', '/app').split('\n')[0]).toBe('Thrown: nope');
  });

  it('turns a render error into the crash screen, not a blank page', () => {
    // Server rendering has no error boundaries, so drive the boundary's two halves directly.
    vi.stubGlobal('location', { pathname: '/app', search: '' });
    const { report } = CrashBoundary.getDerivedStateFromError(new Error('x'));
    vi.unstubAllGlobals();
    expect(report).toContain('Error: x');
    const out = renderToStaticMarkup(<CrashScreen report={report} />);
    expect(out).toContain('role="alert"');
    expect(out).toContain('Try to continue');
  });
});
