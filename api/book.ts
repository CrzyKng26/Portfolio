import { booking } from '../src/data/booking';
import { validateBooking, formatLongDay, formatTime, formatOffset, zoneCity, type BookingFields, type Slot } from '../src/scripts/booking-rules';

/* POST /api/book — a Vercel Function (Node.js runtime, Web-standard fetch handler).
   It checks a call request against the same rules as the page, then emails it to the owner
   through Resend's HTTP API. Nothing is sent to the visitor: the owner replies by hand.

   Environment variables (Vercel → Project → Settings → Environment Variables):
     RESEND_API_KEY      Resend API key.
     BOOKING_TO_EMAIL    The owner's inbox. Never put this address in the repository.
     BOOKING_FROM_EMAIL  Optional sender on a domain verified in Resend (default onboarding@resend.dev).
   Without the first two the function answers 503 { error: 'not_configured' } and the page
   shows the visitor a copy-and-send fallback instead. */

export type BookingEnv = { RESEND_API_KEY?: string; BOOKING_TO_EMAIL?: string; BOOKING_FROM_EMAIL?: string };
export type Send = (url: string, init: RequestInit) => Promise<Response>;

const MAX_BODY = 8 * 1024;
const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
const json = (status: number, body: unknown, extra: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { ...headers, ...extra } });

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]!));
const oneLine = (value: string) => value.replace(/[\r\n\t]+/g, ' ').trim();

/** The email the owner receives. Every visitor-supplied string is escaped. */
export function composeEmail(data: BookingFields, slot: Slot) {
  const owner = booking.timezone;
  const topic = booking.topics.find(t => t.id === data.topic)?.label ?? data.topic;
  const ownerWhen = `${formatLongDay(slot.start, owner)}, ${formatTime(slot.start, owner)}–${formatTime(slot.end, owner)} ${booking.timezoneLabel}`;
  const theirWhen = `${formatLongDay(slot.start, data.timezone)}, ${formatTime(slot.start, data.timezone)}–${formatTime(slot.end, data.timezone)} ${zoneCity(data.timezone)} (${formatOffset(slot.start, data.timezone)})`;
  const subject = oneLine(`Call request: ${data.name.slice(0, 60)}, ${formatLongDay(slot.start, owner).split(' ').slice(0, 3).join(' ')} ${formatTime(slot.start, owner)} ${booking.timezoneLabel}`);
  const rows: Array<[string, string]> = [
    ['When (your time)', ownerWhen],
    ['Their time', theirWhen],
    ['Name', data.name],
    ['Email', data.email],
    ['Company', data.company || '—'],
    ['Topic', topic],
  ];
  const text = [
    `New call request from ${data.name}. It is not confirmed until you reply.`, '',
    ...rows.map(([label, value]) => `${label}: ${value}`), '',
    'Message:', data.message || '—', '',
    `Reply to this email to confirm or suggest another time (replies go to ${data.email}).`,
  ].join('\n');
  const cell = 'padding:10px 16px 10px 0;border-bottom:1px solid #e4e2da;vertical-align:top;';
  const html = `<!doctype html><html><body style="margin:0;background:#f4f2eb;font-family:Helvetica,Arial,sans-serif;color:#131318;">
<div style="max-width:560px;margin:0 auto;padding:32px 24px;">
<p style="font:12px/1.6 monospace;letter-spacing:.06em;text-transform:uppercase;color:#5a5b66;margin:0 0 12px;">Call request · not yet confirmed</p>
<h1 style="font-size:28px;line-height:1.1;letter-spacing:-.02em;margin:0 0 24px;">${escapeHtml(data.name)} would like to talk.</h1>
<table style="border-collapse:collapse;width:100%;font-size:15px;line-height:1.5;">
${rows.map(([label, value]) => `<tr><td style="${cell}color:#5a5b66;white-space:nowrap;">${escapeHtml(label)}</td><td style="${cell}">${label === 'Email' ? `<a href="mailto:${escapeHtml(value)}" style="color:#131318;">${escapeHtml(value)}</a>` : escapeHtml(value)}</td></tr>`).join('\n')}
</table>
<p style="font:12px/1.6 monospace;letter-spacing:.06em;text-transform:uppercase;color:#5a5b66;margin:28px 0 8px;">Message</p>
<p style="font-size:15px;line-height:1.6;white-space:pre-wrap;margin:0;">${escapeHtml(data.message || '—')}</p>
<p style="font-size:13px;line-height:1.6;color:#5a5b66;margin:32px 0 0;">Reply to this email to confirm or suggest another time. Nothing has been sent to ${escapeHtml(data.name)} yet.</p>
</div></body></html>`;
  return { subject, text, html };
}

/** The whole request handling, with the environment, clock and sender passed in so it can be tested. */
export async function handleBooking(request: Request, env: BookingEnv, now: Date = new Date(), send: Send = fetch): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { Allow: 'POST, OPTIONS' } });
  if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' }, { Allow: 'POST, OPTIONS' });
  if (!(request.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) return json(415, { error: 'unsupported_media_type' });
  // Same-origin only: a browser on another site cannot post requests through this form.
  const origin = request.headers.get('origin');
  if (origin) {
    try { if (new URL(origin).host !== new URL(request.url).host) return json(403, { error: 'forbidden' }); } catch { return json(403, { error: 'forbidden' }); }
  }
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY) return json(413, { error: 'too_large' });
  let raw: string;
  try { raw = await request.text(); } catch { return json(400, { error: 'invalid_body' }); }
  if (raw.length > MAX_BODY) return json(413, { error: 'too_large' });
  let input: unknown;
  try { input = JSON.parse(raw); } catch { return json(400, { error: 'invalid_json' }); }
  if (!input || typeof input !== 'object' || Array.isArray(input)) return json(400, { error: 'invalid_json' });
  const body = input as Record<string, unknown>;

  // Honeypot: people never see the field, so anything in it is a bot. Answer as if it worked.
  if (typeof body.website === 'string' && body.website.trim()) return json(200, { ok: true });

  const result = validateBooking(body, now);
  if (!result.ok) {
    if (result.slotProblem && Object.keys(result.errors).length === 1) return json(422, { error: 'slot_unavailable', reason: result.slotProblem, fields: result.errors });
    return json(400, { error: 'invalid', fields: result.errors });
  }

  const key = env.RESEND_API_KEY?.trim(), to = env.BOOKING_TO_EMAIL?.trim();
  if (!key || !to) return json(503, { error: 'not_configured' });
  const from = env.BOOKING_FROM_EMAIL?.trim() || 'onboarding@resend.dev';
  const email = composeEmail(result.data, result.slot);
  try {
    const response = await send('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: from.includes('<') ? from : `Kannan bookings <${from}>`, to: [to], reply_to: result.data.email, subject: email.subject, text: email.text, html: email.html }),
    });
    if (!response.ok) {
      console.error('Resend rejected the booking email', response.status, (await response.text().catch(() => '')).slice(0, 300));
      return json(502, { error: 'send_failed' });
    }
  } catch (error) {
    console.error('Resend unreachable', error);
    return json(502, { error: 'send_failed' });
  }
  return json(200, { ok: true });
}

export default {
  fetch(request: Request) {
    return handleBooking(request, {
      RESEND_API_KEY: process.env.RESEND_API_KEY,
      BOOKING_TO_EMAIL: process.env.BOOKING_TO_EMAIL,
      BOOKING_FROM_EMAIL: process.env.BOOKING_FROM_EMAIL,
    });
  },
};
