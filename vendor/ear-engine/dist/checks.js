import { wrapCentsToPitchClass } from './music.js';
import { median } from './pitch/segmenter.js';
export function checkPitch(frame, target, opts = {}) {
    if (target.midi === undefined && target.pitchClass === undefined)
        throw new Error('target needs midi or pitchClass');
    const tol = opts.toleranceCents ?? 50;
    const mode = opts.octave ?? (target.midi !== undefined ? 'exact' : 'any');
    if (frame.abstain !== null || frame.midiFloat === null) {
        return { verdict: 'abstain', centsOff: null, octaveShift: null, reason: frame.abstain ?? 'no-pitch' };
    }
    if (frame.confidence < (opts.minConfidence ?? 0)) {
        return { verdict: 'abstain', centsOff: null, octaveShift: null, reason: 'low-confidence' };
    }
    const targetMidi = target.midi ?? target.pitchClass + 60; // pitchClass: reference octave is irrelevant under 'any'
    const raw = (frame.midiFloat - targetMidi) * 100;
    if (mode === 'exact') {
        const ok = Math.abs(raw) <= tol;
        return { verdict: ok ? 'match' : 'miss', centsOff: raw, octaveShift: null, reason: ok ? null : 'off-pitch' };
    }
    const centsOff = wrapCentsToPitchClass(raw);
    const ok = Math.abs(centsOff) <= tol;
    return {
        verdict: ok ? 'match' : 'miss',
        centsOff,
        octaveShift: Math.round((raw - centsOff) / 1200),
        reason: ok ? null : 'off-pitch',
    };
}
/** Is the interval from `fromMidi` to `toMidi` the expected number of semitones, within tolerance? Inputs may be fractional. */
export function checkInterval(fromMidi, toMidi, expectedSemitones, toleranceCents = 50) {
    const centsOff = (toMidi - fromMidi - expectedSemitones) * 100;
    return { match: Math.abs(centsOff) <= toleranceCents, centsOff };
}
/** Pure form: judge a list of frames already restricted to the window of interest. */
export function stableNoteStatus(frames, opts = {}) {
    const windowSec = opts.windowSec ?? 0.3;
    const minFrames = opts.minFrames ?? 3;
    const minConf = opts.minConfidence ?? 0.7;
    const none = (reason, voicedFraction = 0) => ({
        stable: false, reason, midi: null, medianMidiFloat: null, centsFromNearest: null, spreadCents: null, voicedFraction,
    });
    if (frames.length < minFrames)
        return none('too-few-frames');
    const span = frames[frames.length - 1].time - frames[0].time;
    if (span < windowSec * 0.8)
        return none('window-short');
    const voiced = frames.filter((f) => f.abstain === null && f.midiFloat !== null && f.confidence >= minConf);
    const voicedFraction = voiced.length / frames.length;
    if (voicedFraction < (opts.minVoicedFraction ?? 0.8))
        return none('too-much-abstention', voicedFraction);
    const med = median(voiced.map((f) => f.midiFloat));
    const devs = voiced.map((f) => Math.abs(f.midiFloat - med) * 100).sort((a, b) => a - b);
    const spread = devs[Math.min(devs.length - 1, Math.floor(devs.length * 0.9))];
    if (spread > (opts.maxSpreadCents ?? 35)) {
        return { ...none('unsteady', voicedFraction), medianMidiFloat: med, spreadCents: spread };
    }
    const midi = Math.round(med);
    return { stable: true, reason: null, midi, medianMidiFloat: med, centsFromNearest: (med - midi) * 100, spreadCents: spread, voicedFraction };
}
/** Streaming form: keeps the trailing window itself. */
export class StableNoteDetector {
    frames = [];
    windowSec;
    opts;
    constructor(opts = {}) {
        this.opts = opts;
        this.windowSec = opts.windowSec ?? 0.3;
    }
    push(frame) {
        this.frames.push({ ...frame });
        const t0 = frame.time - this.windowSec;
        while (this.frames.length > 1 && this.frames[0].time < t0 - 1e-9)
            this.frames.shift();
        return stableNoteStatus(this.frames, this.opts);
    }
    reset() {
        this.frames = [];
    }
}
/**
 * "Sing/play this note and hold it": achieved once the pitch has been stable and within
 * tolerance of the target continuously for holdSec. A single non-matching or abstaining frame
 * resets the hold (no hidden grace period; wrap the input yourself if you want one).
 */
export class TargetHoldTracker {
    stableDet;
    holdStart = null;
    lastMatch = -Infinity;
    done = false;
    target;
    opts;
    constructor(target, opts = {}) {
        this.target = target;
        this.opts = opts;
        this.stableDet = new StableNoteDetector({ windowSec: opts.windowSec ?? 0.2, ...opts });
    }
    push(frame) {
        const stable = this.stableDet.push(frame);
        const check = stable.stable
            ? checkPitch({ midiFloat: stable.medianMidiFloat, confidence: 1, abstain: null }, this.target, this.opts)
            : null;
        if (check?.verdict === 'match') {
            if (this.holdStart === null)
                this.holdStart = frame.time;
            this.lastMatch = frame.time;
        }
        else if (this.holdStart !== null && frame.time - this.lastMatch <= (this.opts.graceSec ?? 0) + 1e-9 && check?.verdict !== 'miss') {
            // within grace: an abstain/unstable window does not break the hold (a confident wrong note always does)
        }
        else {
            this.holdStart = null;
            this.done = false;
        }
        const heldSec = this.holdStart === null ? 0 : frame.time - this.holdStart;
        if (heldSec >= (this.opts.holdSec ?? 0.5))
            this.done = true;
        return { state: this.done ? 'achieved' : this.holdStart === null ? 'idle' : 'holding', heldSec, check, stable };
    }
    reset() {
        this.stableDet.reset();
        this.holdStart = null;
        this.lastMatch = -Infinity;
        this.done = false;
    }
}
/**
 * Starting points, not laws. Singing: wider tolerance, a spread limit that lets +-70 c vibrato pass
 * (the window median is the sung note), shorter-lived dropouts forgiven. Guitar: tighter, no grace.
 * Voice values are checked against synthetic vibrato only; on the 6 real sung notes >= 0.5 s we have (Vocadito) the voice profile accepted 3 (the others glide >100 c inside the note), see packages/realtime-bench. Not tuned on real singers yet: override freely.
 */
export const CHECK_PROFILES = {
    voice: { toleranceCents: 60, maxSpreadCents: 80, windowSec: 0.25, minVoicedFraction: 0.7, minConfidence: 0.6, holdSec: 0.5, graceSec: 0.08 },
    guitar: { toleranceCents: 40, maxSpreadCents: 30, windowSec: 0.15, minVoicedFraction: 0.8, minConfidence: 0.7, holdSec: 0.3, graceSec: 0 },
};
/** Did the singer produce `root + semitones`, in the right direction and octave? Miss reasons are ordered: right note in the wrong octave, then wrong direction, then plain intonation. */
export function checkSungInterval(input, opts = {}) {
    const tol = opts.toleranceCents ?? 50;
    const target = input.rootMidi + input.semitones;
    if (input.sungMidiFloat === null)
        return { verdict: 'abstain', centsOff: null, sungSemitones: null, octaveShift: null, directionOk: null, reason: 'no-pitch' };
    const sungSemitones = input.sungMidiFloat - input.rootMidi;
    const raw = (input.sungMidiFloat - target) * 100;
    const wrapped = wrapCentsToPitchClass(raw);
    const octaveShift = Math.round((raw - wrapped) / 1200);
    if (opts.octave === 'register-free') {
        const ok = Math.abs(wrapped) <= tol;
        return { verdict: ok ? 'match' : 'miss', centsOff: wrapped, sungSemitones, octaveShift, directionOk: null, reason: ok ? null : 'off-pitch' };
    }
    const dir = Math.sign(input.semitones);
    const moved = Math.abs(sungSemitones) * 100 > tol; // a sung note within tolerance of the root has no direction
    const directionOk = dir === 0 ? null : moved ? Math.sign(sungSemitones) === dir : false;
    if (opts.octave === 'direction') {
        const classOk = Math.abs(wrapped) <= tol;
        if (classOk && directionOk !== false)
            return { verdict: 'match', centsOff: wrapped, sungSemitones, octaveShift, directionOk, reason: null };
        return { verdict: 'miss', centsOff: wrapped, sungSemitones, octaveShift, directionOk, reason: classOk ? 'wrong-direction' : 'off-pitch' };
    }
    if (Math.abs(raw) <= tol)
        return { verdict: 'match', centsOff: raw, sungSemitones, octaveShift: 0, directionOk, reason: null };
    let reason = 'off-pitch';
    if (octaveShift !== 0 && Math.abs(wrapped) <= tol)
        reason = 'wrong-octave'; // right note, wrong octave: the most useful thing to tell a singer
    else if (dir !== 0 && directionOk === false)
        reason = 'wrong-direction';
    return { verdict: 'miss', centsOff: raw, sungSemitones, octaveShift, directionOk, reason };
}
