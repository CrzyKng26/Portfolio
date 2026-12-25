import { booking, type BookingConfig } from '../data/booking';

/* Slot rules for /book/, shared by the browser and api/book.ts so the two can never disagree.
   Pure functions on top of Intl: no DOM, no Node APIs.
   Slots are generated as UTC instants from the owner's rules (src/data/booking.ts); every
   display grouping (which calendar day a slot falls on) happens later, in the viewer's zone. */

export type Slot = { start: Date; end: Date; ownerDay: string };
export type SlotProblem = 'invalid' | 'not_a_slot' | 'past' | 'too_soon' | 'too_far';
export type BookingFields = { name: string; email: string; company: string; topic: string; message: string; slot: string; timezone: string };
export type FieldErrors = Partial<Record<keyof BookingFields, string>>;

export const LIMITS = { name: 100, email: 254, company: 120, message: 2000, timezone: 64 } as const;
const MINUTE = 60_000;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const pad2 = (n: number) => String(n).padStart(2, '0');

/* ------------------------------------------------------------------ */
/* Time-zone arithmetic                                                */
/* ------------------------------------------------------------------ */
const partFormats = new Map<string, Intl.DateTimeFormat>();
/** Wall-clock parts of an instant in a time zone. */
export function partsIn(date: Date, timeZone: string) {
  let format = partFormats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    partFormats.set(timeZone, format);
  }
  const p: Record<string, string> = {};
  for (const part of format.formatToParts(date)) p[part.type] = part.value;
  return { year: +p.year, month: +p.month, day: +p.day, hour: +p.hour % 24, minute: +p.minute, second: +p.second, weekday: WEEKDAYS.indexOf(p.weekday) };
}

/** "YYYY-MM-DD" of an instant, as a calendar day in the given zone. */
export function dayKeyIn(date: Date, timeZone: string) {
  const p = partsIn(date, timeZone);
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
}

/** Minutes the zone is ahead of UTC at that instant (330 for India). */
export function offsetMinutes(date: Date, timeZone: string) {
  const p = partsIn(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / MINUTE);
}

/** The instant at which a wall-clock time occurs in a zone. */
export function zonedTimeToUtc(year: number, month: number, day: number, hour: number, minute: number, timeZone: string) {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const first = offsetMinutes(new Date(guess), timeZone);
  let time = guess - first * MINUTE;
  const second = offsetMinutes(new Date(time), timeZone);
  if (second !== first) time = guess - second * MINUTE;
  return new Date(time);
}

/** True when the string is an IANA zone this runtime understands. */
export function isTimeZone(value: unknown): value is string {
  if (typeof value !== 'string' || !value || value.length > LIMITS.timezone) return false;
  try { new Intl.DateTimeFormat('en-US', { timeZone: value }); return true; } catch { return false; }
}

const hm = (value: string) => { const [h, m] = value.split(':').map(Number); return h * 60 + m; };

/* ------------------------------------------------------------------ */
/* Slots                                                               */
/* ------------------------------------------------------------------ */
/** Every slot a visitor may request right now, earliest first. */
export function availableSlots(now: Date = new Date(), config: BookingConfig = booking): Slot[] {
  const earliest = now.getTime() + config.minNoticeHours * 60 * MINUTE;
  const latest = now.getTime() + config.windowDays * 24 * 60 * MINUTE;
  const today = partsIn(now, config.timezone);
  const open = hm(config.dayStart), close = hm(config.dayEnd);
  const slots: Slot[] = [];
  for (let i = 0; i <= config.windowDays + 1; i++) {
    const calendar = new Date(Date.UTC(today.year, today.month - 1, today.day + i));
    const year = calendar.getUTCFullYear(), month = calendar.getUTCMonth() + 1, day = calendar.getUTCDate();
    const ownerDay = `${year}-${pad2(month)}-${pad2(day)}`;
    if (!config.workingDays.includes(calendar.getUTCDay()) || config.blockedDates.includes(ownerDay)) continue;
    for (let t = open; t + config.callMinutes <= close; t += config.slotMinutes) {
      const start = zonedTimeToUtc(year, month, day, Math.floor(t / 60), t % 60, config.timezone);
      if (start.getTime() < earliest || start.getTime() > latest) continue;
      slots.push({ start, end: new Date(start.getTime() + config.callMinutes * MINUTE), ownerDay });
    }
  }
  return slots;
}

/** Checks a requested start time against the same rules. */
export function checkSlot(value: unknown, now: Date = new Date(), config: BookingConfig = booking): { ok: true; slot: Slot } | { ok: false; problem: SlotProblem } {
  if (typeof value !== 'string' || value.length > 40) return { ok: false, problem: 'invalid' };
  const start = new Date(value);
  if (!Number.isFinite(start.getTime())) return { ok: false, problem: 'invalid' };
  const p = partsIn(start, config.timezone);
  const minutes = p.hour * 60 + p.minute;
  const ownerDay = `${p.year}-${pad2(p.month)}-${pad2(p.day)}`;
  const open = hm(config.dayStart), close = hm(config.dayEnd);
  const onGrid = start.getTime() % MINUTE === 0 && p.second === 0 && minutes >= open && minutes + config.callMinutes <= close && (minutes - open) % config.slotMinutes === 0;
  if (!onGrid || !config.workingDays.includes(p.weekday) || config.blockedDates.includes(ownerDay)) return { ok: false, problem: 'not_a_slot' };
  if (start.getTime() < now.getTime()) return { ok: false, problem: 'past' };
  if (start.getTime() < now.getTime() + config.minNoticeHours * 60 * MINUTE) return { ok: false, problem: 'too_soon' };
  if (start.getTime() > now.getTime() + config.windowDays * 24 * 60 * MINUTE) return { ok: false, problem: 'too_far' };
  return { ok: true, slot: { start, end: new Date(start.getTime() + config.callMinutes * MINUTE), ownerDay } };
}

/* ------------------------------------------------------------------ */
/* Request fields                                                      */
/* ------------------------------------------------------------------ */
const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:".]{2,}$/;
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

export const messages = {
  name: { missing: 'Add your name.', long: `Keep it under ${LIMITS.name} characters.` },
  email: { missing: 'Add your email so I can reply.', bad: 'That email doesn’t look right.' },
  company: { long: `Keep it under ${LIMITS.company} characters.` },
  topic: { missing: 'Pick what the call is about.' },
  message: { long: `Keep it under ${LIMITS.message.toLocaleString('en-GB')} characters.` },
  slot: { missing: 'Pick a day and a time.', gone: 'That time is no longer open. Pick another.' },
};

export function validateEmail(value: string) {
  if (!value) return messages.email.missing;
  if (value.length > LIMITS.email || !EMAIL.test(value)) return messages.email.bad;
  return '';
}

/** Validates a whole request. The browser runs it before sending; the server runs it again. */
export function validateBooking(input: Record<string, unknown>, now: Date = new Date(), config: BookingConfig = booking):
  { ok: true; data: BookingFields; slot: Slot } | { ok: false; errors: FieldErrors; slotProblem?: SlotProblem } {
  const data: BookingFields = {
    name: text(input.name).replace(/\s+/g, ' '), email: text(input.email), company: text(input.company).replace(/\s+/g, ' '),
    topic: text(input.topic), message: text(input.message).replace(/\r\n?/g, '\n'), slot: text(input.slot),
    timezone: isTimeZone(input.timezone) ? input.timezone : 'UTC',
  };
  const errors: FieldErrors = {};
  if (!data.name) errors.name = messages.name.missing;
  else if (data.name.length > LIMITS.name) errors.name = messages.name.long;
  const email = validateEmail(data.email);
  if (email) errors.email = email;
  if (data.company.length > LIMITS.company) errors.company = messages.company.long;
  if (!config.topics.some(topic => topic.id === data.topic)) errors.topic = messages.topic.missing;
  if (data.message.length > LIMITS.message) errors.message = messages.message.long;
  const slot = data.slot ? checkSlot(data.slot, now, config) : null;
  if (!slot) errors.slot = messages.slot.missing;
  else if (!slot.ok) errors.slot = messages.slot.gone;
  if (Object.keys(errors).length || !slot || !slot.ok) return { ok: false, errors, slotProblem: slot && !slot.ok ? slot.problem : undefined };
  return { ok: true, data, slot: slot.slot };
}

/* ------------------------------------------------------------------ */
/* Formatting                                                          */
/* ------------------------------------------------------------------ */
const formats = new Map<string, Intl.DateTimeFormat>();
function fmt(timeZone: string, options: Intl.DateTimeFormatOptions) {
  const key = timeZone + JSON.stringify(options);
  let format = formats.get(key);
  if (!format) { format = new Intl.DateTimeFormat('en-GB', { timeZone, ...options }); formats.set(key, format); }
  return format;
}
/** "15:30" */
export const formatTime = (date: Date, timeZone: string) => fmt(timeZone, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date);
/** "Wed 19 Nov" */
export const formatDay = (date: Date, timeZone: string) => fmt(timeZone, { weekday: 'short', day: 'numeric', month: 'short' }).format(date).replace(',', '');
/** "Wednesday 19 November 2026" */
export const formatLongDay = (date: Date, timeZone: string) => fmt(timeZone, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date).replace(',', '');
/** "GMT+5:30" */
export function formatOffset(date: Date, timeZone: string) {
  const minutes = offsetMinutes(date, timeZone);
  if (!minutes) return 'GMT';
  const sign = minutes > 0 ? '+' : '−';
  const abs = Math.abs(minutes);
  return `GMT${sign}${Math.floor(abs / 60)}${abs % 60 ? `:${pad2(abs % 60)}` : ''}`;
}
/** Browsers still report a few zones by their old names (Chrome says "Asia/Calcutta" for India). */
const CITY_NAMES: Record<string, string> = { Calcutta: 'Kolkata', Saigon: 'Ho Chi Minh City', Katmandu: 'Kathmandu', Kiev: 'Kyiv', Rangoon: 'Yangon' };
/** "Los Angeles" from "America/Los_Angeles" */
export const zoneCity = (timeZone: string) => {
  const city = timeZone.split('/').pop() ?? timeZone;
  return CITY_NAMES[city] ?? city.replace(/_/g, ' ');
};
