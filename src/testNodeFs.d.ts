// The few Node APIs the app's tests use. Declared narrowly instead of pulling in @types/node,
// which would put process, Buffer and Node timers in scope for browser code too.
declare module 'node:fs' {
  export function readFileSync(path: string, encoding: 'utf8'): string;
  export function readFileSync(path: string | URL): Uint8Array;
}

declare module 'node:process' {
  type Listener = (reason: unknown) => void;
  const process: { on(event: 'unhandledRejection', listener: Listener): void; off(event: 'unhandledRejection', listener: Listener): void };
  export default process;
}
