/* For tests that need effects to run (renderToStaticMarkup never runs them). Use with `// @vitest-environment happy-dom`. */
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Mounts `ui` in a fresh container. `render` replaces it in the same root; `unmount` runs the effects' cleanups. */
export function mount(ui: ReactNode): { el: HTMLElement; render: (next: ReactNode) => void; unmount: () => void } {
  const el = document.createElement('div');
  document.body.append(el);
  let root: Root | undefined;
  act(() => {
    root = createRoot(el);
    root.render(ui);
  });
  return {
    el,
    render: (next) => act(() => root?.render(next)),
    unmount: () => {
      act(() => root?.unmount());
      el.remove();
    },
  };
}

/** A hook's latest value, re-read after each render. `rerender` renders it again, e.g. after the test changes what the hook reads. */
export function mountHook<T>(hook: () => T): { current: () => T; rerender: () => void; unmount: () => void } {
  let value: T;
  const Probe = () => {
    value = hook();
    return null;
  };
  const { render, unmount } = mount(<Probe />);
  return { current: () => value, rerender: () => render(<Probe />), unmount };
}
