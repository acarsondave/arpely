/**
 * Fitted decision models for chord verification (logistic regression over `FEATURE_NAMES`).
 * `pc`: `node packages/bench/dist/src/verify-bench.js fit` (synthetic dev guitars + all six GuitarSet players).
 * `voicing`: the corpus refit in docs/FITTING.md. The command above overwrites it with a synthetic-only fit, so put the corpus one back after.
 */
export interface LogisticPair {
    accept: number[];
    identity: number[];
}
export interface VerifyModels {
    voicing: LogisticPair;
    pc: LogisticPair;
}
export declare const VERIFY_MODELS: VerifyModels;
