/**
 * Guitar glyphs the free Hugeicons set doesn't have, sourced from MIT sets on the same 24px grid where one
 * reads well (docs/ASSETS.md) and drawn in house otherwise: content inside 2-22, round caps and joins,
 * stroke from --icon-stroke via ../Icon. This folder is the only place custom icons live; drawings driven by data (rings, chord charts, the headstock) stay with their screens.
 * Paths use absolute commands only, which ../Icon reads to tell an outline from its details.
 * weight="fill" reads well on CalendarCheck, Pick, Play and TunerNeedle. ChordBox and Fretboard are
 * outline glyphs: their fill turns the grid inside out, so use regular or bold.
 */
import { icon, type IconData } from '../Icon';

/**
 * A chord chart read top down, cut to what survives 19px: the heavy nut, four strings, one fret and two
 * big fingers on the inner strings. No outer box, so it reads as a chart, not a keypad; with four strings
 * the outer two and the nut no longer read as a goalpost.
 */
const chordBox: IconData = [
  ['rect', { x: 3.5, y: 2.75, width: 17, height: 2.5, rx: 1.25, fill: 'currentColor' }],
  ['path', { d: 'M4.5 5.25L4.5 21.25M9.5 5.25L9.5 21.25M14.5 5.25L14.5 21.25M19.5 5.25L19.5 21.25M4.5 13.25L19.5 13.25' }],
  ['circle', { cx: 14.5, cy: 9, r: 2.5, fill: 'currentColor' }],
  ['circle', { cx: 9.5, cy: 17.5, r: 2.5, fill: 'currentColor' }],
];

/**
 * A stretch of neck seen side on: the nut at the left, three strings, one fret and the note found past
 * it. Open at the right so it reads as a neck running on, not a table.
 */
const fretboard: IconData = [
  ['rect', { x: 2.5, y: 4, width: 2.5, height: 16, rx: 1.25, fill: 'currentColor' }],
  ['path', { d: 'M5 6.5L21.5 6.5M5 12L21.5 12M5 17.5L21.5 17.5M11.5 4L11.5 20' }],
  ['circle', { cx: 16.5, cy: 12, r: 2.6, fill: 'currentColor' }],
];

/**
 * Tabler's guitar pick (MIT), written in the absolute commands ../Icon reads and closed so it can fill.
 * The string behind it is ours: alone, the outline reads as a shield at 19px.
 */
const pick: IconData = [
  ['path', { d: 'M1 16.5L5.25 16.5M18.75 16.5L23 16.5' }],
  ['path', { d: 'M16 18.5C18 16 20 12 20 8C20 5.05 17.92 3.84 15.8 3.35C14.93 3.12 13.67 3 12 3C10.33 3 9.07 3.12 8.2 3.35C6.08 3.84 4 5.05 4 8C4 11.31 6 16 8 18.5C8.3 18.87 8.62 19.23 8.96 19.58L9.32 19.93C10.82 21.35 13.18 21.35 14.68 19.93C15.15 19.48 15.59 19.01 16 18.5Z' }],
];

/** IconOven's capo (MIT): a clamp across two strings, with the frets either side of it. */
const capo: IconData = [
  ['path', { d: 'M8.5 2.75L8.5 9.25M8.5 14.75L8.5 21.25M15.5 2.75L15.5 9.25M15.5 14.75L15.5 21.25M8.5 5.5L15.5 5.5M8.5 18.5L15.5 18.5' }],
  ['rect', { x: 4.25, y: 9.25, width: 15.5, height: 5.5, rx: 2 }],
];

/** The same strings and frets with no capo: the strings run through and the clamp's place is dashed. */
const capoOff: IconData = [
  ['path', { d: 'M8.5 2.75L8.5 21.25M15.5 2.75L15.5 21.25M8.5 5.5L15.5 5.5M8.5 18.5L15.5 18.5' }],
  ['rect', { x: 4.25, y: 9.25, width: 15.5, height: 5.5, rx: 2, strokeDasharray: '2 2.5', opacity: 0.7 }],
];

/** A tuner's dial: the arc of cents with flat, in-tune and sharp marks, and the needle leaning sharp. */
const tunerNeedle: IconData = [
  // A gauge taller than a half disc so it carries the same weight as the other tabs' glyphs.
  ['path', { d: 'M2.5 15C2.5 9.2 6.75 4.5 12 4.5C17.25 4.5 21.5 9.2 21.5 15L21.5 17.5C21.5 18.6 20.6 19.5 19.5 19.5L4.5 19.5C3.4 19.5 2.5 18.6 2.5 17.5Z' }],
  ['path', { d: 'M12 7L12 8.5M6.3 9.6L7.4 10.6M17.7 9.6L16.6 10.6M12 16L15.75 9.75' }],
  ['circle', { cx: 12, cy: 16, r: 1.25, fill: 'currentColor' }],
];

/**
 * IconOven's metronome (MIT), upright with its weight on the arm. Hugeicons' leans and reads as a blob at
 * the 18-22px drill tiles use.
 */
const metronome: IconData = [
  ['path', { d: 'M10.75 2.75L13.25 2.75C14.25 2.75 14.87 3.24 15.1 4.21L18.9 19.79C19.13 20.76 18.75 21.25 17.75 21.25L6.25 21.25C5.25 21.25 4.87 20.76 5.1 19.79L8.9 4.21C9.13 3.24 9.75 2.75 10.75 2.75Z' }],
  ['path', { d: 'M7.25 17.25L16.75 17.25M12 17.25L13.5 8.5' }],
  ['circle', { cx: 13.15, cy: 10.5, r: 1.1, fill: 'currentColor' }],
];

/**
 * Hugeicons' Play is small and soft next to the bold labels it starts. This triangle fills more of the
 * grid with tighter corners and sits a little right of centre, so it looks centred in a round button.
 */
const play: IconData = [
  ['path', { d: 'M6.25 5.5C6.25 3.77 7 3.33 8.5 4.19L19.85 10.71C21.35 11.57 21.35 12.43 19.85 13.29L8.5 19.81C7 20.67 6.25 20.23 6.25 18.5Z' }],
];

/**
 * Hugeicons' calendar with a check (CalendarCheck01, MIT) leaves its body open for the check, so it
 * can't fill for the selected Today tab. This closes the body on the same 24px grid and lets the check
 * and the top bar cut out of the fill.
 */
const calendarCheck: IconData = [
  ['path', { d: 'M16 2V6M8 2V6' }],
  ['path', { d: 'M13 4H11C7.23 4 5.34 4 4.17 5.17C3 6.34 3 8.23 3 12V14C3 17.77 3 19.66 4.17 20.83C5.34 22 7.23 22 11 22H13C16.77 22 18.66 22 19.83 20.83C21 19.66 21 17.77 21 14V12C21 8.23 21 6.34 19.83 5.17C18.66 4 16.77 4 13 4Z' }],
  ['path', { d: 'M3 10H21' }],
  ['path', { d: 'M8.5 15.75L10.75 18L15.5 13.25' }],
];

export const CalendarCheck = /*#__PURE__*/ icon(calendarCheck, 'CalendarCheck');
export const ChordBox = /*#__PURE__*/ icon(chordBox, 'ChordBox');
export const Fretboard = /*#__PURE__*/ icon(fretboard, 'Fretboard');
export const Pick = /*#__PURE__*/ icon(pick, 'Pick');
export const Capo = /*#__PURE__*/ icon(capo, 'Capo');
export const CapoOff = /*#__PURE__*/ icon(capoOff, 'CapoOff');
export const TunerNeedle = /*#__PURE__*/ icon(tunerNeedle, 'TunerNeedle');
export const Metronome = /*#__PURE__*/ icon(metronome, 'Metronome');
export const Play = /*#__PURE__*/ icon(play, 'Play');
