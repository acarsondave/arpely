import { current } from './coachRetired';
export type Take = [take: number, ms: number];
export type Manifest = { lines: Record<string, Take[]> };
const isManifest = (m: unknown): m is Manifest => typeof m === 'object' && m !== null && typeof (m as Manifest).lines === 'object' && (m as Manifest).lines !== null;

/** A voice folder's line list: the takes recorded for each line, and how long each runs. */
export async function readManifest(dir: string): Promise<Manifest> {
  const r = await fetch(`/coach/${dir}/manifest.json`);
  if (!r.ok) throw new Error(`manifest ${r.status}`);
  const m: unknown = await r.json();
  if (!isManifest(m)) throw new Error('manifest has no lines');
  return current(dir, m);
}

/** One recorded take, still encoded. */
export async function readClip(dir: string, name: string): Promise<ArrayBuffer> {
  const r = await fetch(`/coach/${dir}/${name}.m4a`);
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  return r.arrayBuffer();
}
