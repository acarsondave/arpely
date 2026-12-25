import { describe, expect, it } from 'vitest';
import { nextDue, reminderIcs, reminderLabel } from './reminder';

const WEEKDAYS = [true, true, true, true, true, false, false];
const r = (over = {}) => ({ on: true, time: '19:30', days: WEEKDAYS, notify: false, ...over });
// Thursday 3 Dec 2026, local time.
const thu = (h: number, m = 0) => new Date(2026, 11, 3, h, m);

describe('reminder', () => {
  it('fires later today, else on the next chosen day', () => {
    expect(nextDue(r(), thu(9))).toEqual(new Date(2026, 11, 3, 19, 30));
    // Past Friday's time goes over the weekend to Monday.
    expect(nextDue(r(), new Date(2026, 11, 4, 20))).toEqual(new Date(2026, 11, 7, 19, 30));
    // Only Thursday chosen and today's time passed: a week on.
    expect(nextDue(r({ days: [false, false, false, true, false, false, false] }), thu(20))).toEqual(new Date(2026, 11, 10, 19, 30));
    expect(nextDue(r({ days: Array(7).fill(false) }), thu(9))).toBeNull();
    expect(nextDue(r({ on: false }), thu(9))).toBeNull();
  });

  it('labels the sidebar value', () => {
    expect(reminderLabel(r())).toBe('19:30 · 5 days');
    expect(reminderLabel(r({ on: false }))).toBe('Off');
    expect(reminderLabel(r({ days: Array(7).fill(false) }))).toBe('–');
  });

  it('writes a weekly calendar event with an alert on the chosen days', () => {
    const ics = reminderIcs(r(), thu(9));
    expect(ics).toContain('DTSTART:20261203T193000\r\n');
    expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR\r\n');
    expect(ics).toContain('TRIGGER:PT0M');
    expect(() => reminderIcs(r({ days: Array(7).fill(false) }), thu(9))).toThrow('Choose at least one day');
  });
});
