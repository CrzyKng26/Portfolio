// Availability for /book/ — the owner edits this file.
//
// There is no calendar database: these rules decide which half-hour slots a visitor may
// REQUEST. A request is emailed to the owner, who confirms it by email. Nothing is booked
// automatically, so a slot offered here can still be declined.
//
// The same rules run in the browser (to draw the calendar) and in api/book.ts (to check a
// request before it is emailed), so a change here applies to both after the next deploy.

export type BookingTopic = { id: string; label: string };

export type BookingConfig = {
  timezone: string; timezoneLabel: string; workingDays: number[]; dayStart: string; dayEnd: string;
  slotMinutes: number; callMinutes: number; minNoticeHours: number; windowDays: number;
  blockedDates: string[]; topics: BookingTopic[];
};

export const booking: BookingConfig = {
  /** IANA time zone the hours below are written in. Chennai is UTC+5:30 with no daylight saving. */
  timezone: 'Asia/Kolkata',
  /** Short name shown next to times in that zone. */
  timezoneLabel: 'IST',

  /** Days of the week open for calls, in the zone above. 0 = Sunday, 1 = Monday … 6 = Saturday. */
  workingDays: [1, 2, 3, 4, 5],

  /** Opening hours in the zone above, 24-hour "HH:MM". The last call ends by `dayEnd`. */
  dayStart: '10:00',
  dayEnd: '18:00',

  /** A slot starts every `slotMinutes`; each call lasts `callMinutes`. */
  slotMinutes: 30,
  callMinutes: 30,

  /** Slots that start sooner than this many hours from now are not offered. */
  minNoticeHours: 24,

  /** How far ahead a visitor can pick, in days from now. */
  windowDays: 45,

  /** Whole days off, in the zone above, as "YYYY-MM-DD" (holidays, travel, busy weeks).
   *  Example: ['2026-12-25', '2027-01-01'] */
  blockedDates: [],

  /** What the call is about. `id` is used in links such as /book/?topic=website. */
  topics: [
    { id: 'website', label: 'Website' },
    { id: 'ai-automation', label: 'AI & automation' },
    { id: 'collaboration', label: 'Collaboration' },
    { id: 'something-else', label: 'Something else' },
  ],
};

/** Which booking topic each capability row on the home page opens (keyed by capability title). */
export const capabilityTopics: Record<string, string> = {
  Build: 'website',
  Automate: 'ai-automation',
  Analyze: 'something-else',
  Design: 'website',
};
