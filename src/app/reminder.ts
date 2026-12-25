/* The practice reminder. Two ways to be reminded, both without a server: a calendar file (a weekly event with
   an alert, so the calendar reminds you even with the browser closed), and a notification shown at the time
   while the app is open or running as an installed app. */
import { useEffect } from 'react';
import type { Reminder } from '../store/db';
import { prefStore } from './prefStore';

const WEEKDAYS = [true, true, true, true, true, false, false];
const DEFAULT: Reminder = { on: false, time: '19:30', days: WEEKDAYS, notify: false };
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const store = prefStore('reminder', DEFAULT, (v) => ({
  on: v?.on === true,
  time: typeof v?.time === 'string' && TIME.test(v.time) ? v.time : DEFAULT.time,
  days: Array.isArray(v?.days) && v.days.length === 7 ? v.days.map(Boolean) : WEEKDAYS,
  notify: v?.notify === true,
}));

export const useReminder = store.use;
export const saveReminder = (r: Reminder) => store.set(r);

const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** "19:30 · 5 days", "19:30 · Every day", "19:30 · Sat"; Off, or a dash with no day chosen. */
export function reminderLabel(r: Reminder): string {
  if (!r.on) return 'Off';
  const n = r.days.filter(Boolean).length;
  if (!n) return '–';
  if (n === 7) return `${r.time} · Every day`;
  if (n === 1) return `${r.time} · ${DAY_SHORT[r.days.indexOf(true)]}`;
  return `${r.time} · ${n} days`;
}

/** Monday-first index of a Date's weekday. */
const mondayFirst = (d: Date) => (d.getDay() + 6) % 7;

/** The next time the reminder fires after `now`, or null when it is off or has no day. */
export function nextDue(r: Reminder, now: Date): Date | null {
  if (!r.on || !r.days.some(Boolean)) return null;
  const [h, m] = r.time.split(':').map(Number) as [number, number];
  for (let i = 0; i < 8; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, h, m);
    if (d > now && r.days[mondayFirst(d)]) return d;
  }
  return null;
}

const BYDAY = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
const pad = (n: number) => String(n).padStart(2, '0');
const floating = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
const utc = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

/**
 * A weekly event with an alert at its start (RFC 5545). The time is floating, so it stays 19:30 wherever
 * the calendar is; the fixed UID means importing again replaces the old event in most calendars.
 */
export function reminderIcs(r: Reminder, now: Date): string {
  const start = nextDue({ ...r, on: true }, now);
  if (!start) throw new Error('Choose at least one day');
  const end = new Date(start.getTime() + 15 * 60_000);
  const days = BYDAY.filter((_, i) => r.days[i]).join(',');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Arpely//Practice reminder//EN',
    'BEGIN:VEVENT',
    'UID:practice-reminder@arpely.app',
    `DTSTAMP:${utc(now)}`,
    `DTSTART:${floating(start)}`,
    `DTEND:${floating(end)}`,
    `RRULE:FREQ=WEEKLY;BYDAY=${days}`,
    'SUMMARY:Arpely practice',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:Time to practise',
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

export function downloadIcs(r: Reminder) {
  const url = URL.createObjectURL(new Blob([reminderIcs(r, new Date())], { type: 'text/calendar' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'arpely-practice.ics';
  a.click();
  // The click has handed the file over; revoking on the next task keeps Safari from losing it.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export type NotifyPermission = NotificationPermission | 'unsupported';
export const notifyPermission = (): NotifyPermission => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);

async function show() {
  const opts = { body: 'Time to practise', tag: 'practice-reminder', icon: '/app/icons/icon-192.png' };
  const reg = await navigator.serviceWorker?.getRegistration();
  if (reg) await reg.showNotification('Arpely', opts);
  else new Notification('Arpely', opts);
}

/** A notification late by more than this (the device slept through it) is dropped, not shown stale. */
const LATE_MS = 5 * 60_000;

/** Mounted once in the app: shows the notification at the reminder's time while the app is running. */
export function useReminderClock() {
  const r = useReminder();
  useEffect(() => {
    if (!r.notify || notifyPermission() !== 'granted') return;
    let timer = 0;
    const arm = () => {
      const due = nextDue(r, new Date());
      if (!due) return;
      timer = window.setTimeout(() => {
        if (Date.now() - due.getTime() < LATE_MS) show().catch((err: unknown) => console.error('Reminder notification failed', err));
        arm();
      }, due.getTime() - Date.now());
    };
    arm();
    return () => clearTimeout(timer);
  }, [r]);
}
