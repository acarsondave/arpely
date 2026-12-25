// How the progress screens write a day. Pair them with `dayOfKey` (store/model.ts) to format a date key.

export const dayName = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
export const dayMonth = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
