/*
 * The ear training log in the store: one app record a month, `earLog:2026-12`. One record for all of it would
 * outgrow what the account takes for a record, and a store of its own would need a schema step.
 */
import type { EarLog } from '../ear/path';

type EarKey = `earLog:${string}`;
export type EarMeta = Record<EarKey, EarLog>;

/** The record a part done at `at` belongs in. By UTC, so two devices in different zones agree. */
export const earKey = (at: number): EarKey => `earLog:${new Date(at).toISOString().slice(0, 7)}`;
export const isEarKey = (key: string): key is EarKey => /^earLog:\d{4}-\d\d$/.test(key);
