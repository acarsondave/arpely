/**
 * Fitted string-level models: logistic over STRING_FEATURE_NAMES (wrong note) / EXTRA_FEATURE_NAMES (extra open string), strings.ts.
 * Fitted on corpus TRAINING seeds 101-102 (synth, learner, confusable, drill, anchor + wrong-finger / extra-string augmentation incl. capo 0-7,
 * plus virtual one-fret-off targets on clean strums); seed 103 held out. Regenerate: docs/FITTING.md.
 */
import type { StringModel } from './strings.js';
export declare const STRING_MODEL: StringModel;
