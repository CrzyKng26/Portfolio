import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { stage } from './stage';
import { booking } from '../data/booking';
import {
  availableSlots, dayKeyIn, formatDay, formatLongDay, formatOffset, formatTime, offsetMinutes, pad2,
  validateBooking, zoneCity, type BookingFields, type FieldErrors, type Slot,
} from './booking-rules';

/* The booking layer: the /book/ scene (calendar, times, details, sending and its two outcomes),
   the contact section's strip of next open times, and the mobile "Book a call" bar.
   Nothing is stored in the browser and nothing personal goes into a URL. */

type Dispose = () => void;
type Mode = 'local' | 'owner';
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// Chrome still reports India as "Asia/Calcutta"; treat it as the owner's own zone so it reads "IST".
const ALIASES: Record<string, string> = { 'Asia/Calcutta': 'Asia/Kolkata' };
const localZone = () => { try { const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; return ALIASES[zone] ?? zone; } catch { return 'UTC'; } };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAY_MS = 86_400_000;

/* Calendar-day arithmetic on "YYYY-MM-DD" keys (pure dates, no zone involved). */
const keyToUtc = (key: string) => { const [y, m, d] = key.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const utcToKey = (time: number) => { const d = new Date(time); return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`; };
const addDays = (key: string, days: number) => utcToKey(keyToUtc(key) + days * DAY_MS);
const monthOf = (key: string) => key.slice(0, 7);
const addMonths = (key: string, months: number) => {
  const [y, m, d] = key.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return utcToKey(Date.UTC(y, m - 1 + months, Math.min(d, last)));
};
const longLabel = (key: string) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(keyToUtc(key))).replace(',', '');
const shortLabel = (key: string) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(keyToUtc(key))).replace(',', '');

function groupByDay(slots: Slot[], zone: string) {
  const days = new Map<string, Slot[]>();
  for (const slot of slots) {
    const key = dayKeyIn(slot.start, zone);
    const list = days.get(key);
    if (list) list.push(slot); else days.set(key, [slot]);
  }
  return days;
}

/* ------------------------------------------------------------------ */
/* Entry point, called per page view by site.ts                        */
/* ------------------------------------------------------------------ */
export function initBooking(): Dispose {
  const disposers: Dispose[] = [];
  const page = document.querySelector<HTMLElement>('[data-booking]');
  if (page) disposers.push(initBookingPage(page));
  document.querySelectorAll<HTMLElement>('[data-slot-strip]').forEach(strip => disposers.push(initSlotStrip(strip)));
  return () => disposers.forEach(fn => fn());
}

/* ------------------------------------------------------------------ */
/* Contact section: the next few open days, in the visitor's zone      */
/* ------------------------------------------------------------------ */
function initSlotStrip(strip: HTMLElement): Dispose {
  const list = strip.querySelector<HTMLElement>('[data-strip-list]');
  const note = strip.querySelector<HTMLElement>('[data-strip-zone]');
  if (!list) return () => {};
  const zone = localZone();
  const days = [...groupByDay(availableSlots(new Date()), zone)].slice(0, Number(strip.dataset.count ?? 4));
  const chips = days.map(([key, slots]) => {
    const link = document.createElement('a');
    link.className = 'slot-chip';
    link.href = `/book/?day=${key}`;
    link.dataset.cursor = 'Pick';
    link.setAttribute('aria-label', `${longLabel(key)}, first opening at ${formatTime(slots[0].start, zone)}. Book this day`);
    const [weekday, ...date] = shortLabel(key).split(' ');
    link.innerHTML = `<span class="micro-label"></span><b></b><span class="slot-chip-time"></span><i aria-hidden="true">↗</i>`;
    link.children[0].textContent = weekday;
    link.children[1].textContent = date.join(' ');
    link.children[2].textContent = `from ${formatTime(slots[0].start, zone)}`;
    return link;
  });
  if (!chips.length) return () => {};
  list.replaceChildren(...chips);
  if (note) note.textContent = `Your time · ${zoneCity(zone)} (${formatOffset(new Date(), zone)})`;
  strip.classList.add('is-ready');
  if (reduced()) return () => {};
  // Opacity only (not visibility): the links stay reachable by keyboard and scrolling before they animate in.
  const tween = gsap.from(chips, { y: 18, opacity: 0, duration: .9, ease: 'expo.out', stagger: .07, scrollTrigger: { trigger: strip, start: 'top 92%', once: true } });
  return () => { tween.scrollTrigger?.kill(); tween.progress(1).kill(); };
}

/* ------------------------------------------------------------------ */
/* /book/                                                              */
/* ------------------------------------------------------------------ */
function initBookingPage(root: HTMLElement): Dispose {
  const events = new AbortController();
  const on = <K extends keyof HTMLElementEventMap>(el: EventTarget, type: K, fn: (e: HTMLElementEventMap[K]) => void) =>
    el.addEventListener(type, fn as EventListener, { signal: events.signal });
  const ctx = gsap.context(() => {}, root);
  const $ = <T extends Element = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;

  const els = {
    stage: $('[data-stage]'), monthLabel: $('[data-cal-month]'), prev: $<HTMLButtonElement>('[data-cal-prev]'), next: $<HTMLButtonElement>('[data-cal-next]'),
    body: $('[data-cal-body]'), dayLabel: $('[data-day-label]'), slots: $('[data-slots]'), tzNote: $('[data-tz-note]'), tzToggle: $('[data-tz-toggle]'),
    form: $<HTMLFormElement>('[data-form]'), send: $<HTMLButtonElement>('[data-send]'), sendLabel: $('[data-send-label]'),
    sumDay: $('[data-sum-day]'), sumTime: $('[data-sum-time]'), sumTopic: $('[data-sum-topic]'), sumNote: $('[data-sum-note]'),
    result: $('[data-result]'), sent: $('[data-outcome="sent"]'), fallback: $('[data-outcome="fallback"]'), announce: $('[data-announce]'),
    count: $('[data-count-chars]'),
  };
  const linkedin = root.dataset.linkedin ?? '';
  const visitorZone = localZone();
  const now = new Date();
  // When the visitor is already on Chennai time the toggle has nothing to switch.
  const sameZone = offsetMinutes(now, visitorZone) === offsetMinutes(now, booking.timezone);
  if (sameZone) els.tzToggle.hidden = true;

  const state = {
    slots: availableSlots(now),
    mode: 'local' as Mode,
    days: new Map<string, Slot[]>(),
    first: '', last: '', today: '',
    month: '', focus: '', day: '' as string, slot: '' as string,
    touched: new Set<string>(), attempted: false, sending: false, lastSent: null as null | { data: BookingFields; slot: Slot },
  };
  const zone = () => (state.mode === 'local' ? visitorZone : booking.timezone);
  const zoneName = (z = zone()) => (z === booking.timezone ? booking.timezoneLabel : zoneCity(z));

  function announce(message: string) {
    els.announce.textContent = '';
    requestAnimationFrame(() => { els.announce.textContent = message; });
  }

  /* ---------- Derived calendar range ---------- */
  function regroup() {
    state.days = groupByDay(state.slots, zone());
    state.today = dayKeyIn(now, zone());
    const keys = [...state.days.keys()];
    const lastKey = keys[keys.length - 1] ?? state.today;
    state.first = `${monthOf(state.today)}-01`;
    state.last = addDays(`${monthOf(addMonths(`${monthOf(lastKey)}-01`, 1))}-01`, -1);
  }
  const clampKey = (key: string) => (key < state.first ? state.first : key > state.last ? state.last : key);
  const firstOpenIn = (month: string) => [...state.days.keys()].find(key => monthOf(key) === month);

  /* ---------- Calendar ---------- */
  let dayTween: gsap.core.Tween | null = null;
  function renderMonth(animate = true) {
    const [y, m] = state.month.split('-').map(Number);
    els.monthLabel.textContent = `${MONTHS[m - 1]} ${y}`;
    els.prev.disabled = state.month <= monthOf(state.first);
    els.next.disabled = state.month >= monthOf(state.last);
    const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; // Monday first
    const length = new Date(Date.UTC(y, m, 0)).getUTCDate();
    if (!state.focus || monthOf(state.focus) !== state.month) {
      state.focus = (state.day && monthOf(state.day) === state.month && state.day) || (monthOf(state.today) === state.month && state.days.has(state.today) ? state.today : '') || firstOpenIn(state.month) || `${state.month}-01`;
    }
    const rows = [...els.body.querySelectorAll('tr')];
    const buttons: HTMLButtonElement[] = [];
    rows.forEach((row, r) => [...row.children].forEach((cell, c) => {
      const date = r * 7 + c - lead + 1;
      const td = cell as HTMLTableCellElement;
      td.replaceChildren();
      td.removeAttribute('aria-selected');
      if (date < 1 || date > length) return;
      const key = `${state.month}-${pad2(date)}`;
      const open = state.days.get(key);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'cal-day';
      button.dataset.day = key;
      button.textContent = String(date);
      button.tabIndex = key === state.focus ? 0 : -1;
      const parts = [longLabel(key)];
      if (key === state.today) { button.classList.add('is-today'); button.setAttribute('aria-current', 'date'); parts.push('today'); }
      if (open) { button.classList.add('is-open'); parts.push(`${open.length} ${open.length === 1 ? 'time' : 'times'} open`); }
      else { button.setAttribute('aria-disabled', 'true'); parts.push(key < state.today ? 'past' : 'unavailable'); }
      button.setAttribute('aria-label', parts.join(', '));
      td.setAttribute('aria-selected', String(key === state.day));
      if (key === state.day) button.classList.add('is-selected');
      td.append(button);
      buttons.push(button);
    }));
    // Opacity only: autoAlpha would set visibility:hidden, which drops keyboard focus while the days fade in.
    dayTween?.progress(1).kill();
    if (animate && !reduced()) ctx.add(() => { dayTween = gsap.from(buttons, { opacity: 0, y: 10, duration: .6, ease: 'expo.out', stagger: .008 }); });
  }
  const dayButton = (key: string) => els.body.querySelector<HTMLButtonElement>(`[data-day="${key}"]`);
  function moveFocus(key: string) {
    const target = clampKey(key);
    if (monthOf(target) !== state.month) { state.month = monthOf(target); state.focus = target; renderMonth(); }
    els.body.querySelectorAll<HTMLButtonElement>('.cal-day').forEach(b => { b.tabIndex = -1; });
    state.focus = target;
    const button = dayButton(target);
    if (button) { button.tabIndex = 0; button.focus(); }
  }

  /* ---------- Times ---------- */
  let slotTween: gsap.core.Tween | null = null;
  function renderSlots(animate = true) {
    const list = state.day ? state.days.get(state.day) ?? [] : [];
    const z = zone();
    els.tzNote.textContent = `Times in ${zoneName(z)} · ${formatOffset(now, z)}${state.mode === 'local' && !sameZone ? ' · your time' : ''}`;
    if (!state.day) {
      els.dayLabel.textContent = 'Choose a day to see the times.';
      els.slots.replaceChildren();
      els.slots.classList.remove('has-slots');
      return;
    }
    els.dayLabel.textContent = `${longLabel(state.day)} · ${list.length} ${list.length === 1 ? 'time' : 'times'}`;
    const buttons = list.map(slot => {
      const iso = slot.start.toISOString();
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'slot';
      button.dataset.slot = iso;
      button.textContent = formatTime(slot.start, z);
      button.setAttribute('aria-pressed', String(iso === state.slot));
      button.setAttribute('aria-label', `${formatTime(slot.start, z)} to ${formatTime(slot.end, z)} ${zoneName(z)}`);
      if (iso === state.slot) button.classList.add('is-selected');
      return button;
    });
    els.slots.replaceChildren(...buttons);
    els.slots.classList.toggle('has-slots', buttons.length > 0);
    slotTween?.progress(1).kill();
    if (animate && !reduced()) ctx.add(() => { slotTween = gsap.from(buttons, { opacity: 0, y: 14, duration: .7, ease: 'expo.out', stagger: .022 }); });
  }

  const pop = (el: Element | null) => { if (el && !reduced()) ctx.add(() => gsap.fromTo(el, { scale: .82 }, { scale: 1, duration: .7, ease: 'elastic.out(1, .55)', clearProps: 'scale' })); };

  function selectDay(key: string, { focus = false, quiet = false } = {}) {
    const list = state.days.get(key);
    if (!list) return;
    state.day = key;
    state.focus = key;
    if (state.slot && !list.some(s => s.start.toISOString() === state.slot)) state.slot = '';
    if (monthOf(key) !== state.month) state.month = monthOf(key);
    renderMonth(false);
    renderSlots();
    pop(dayButton(key));
    if (focus) dayButton(key)?.focus();
    updateSummary();
    if (!quiet) announce(`${longLabel(key)} selected. ${list.length} ${list.length === 1 ? 'time' : 'times'} available, shown in ${zoneName()}.`);
  }
  function selectSlot(iso: string) {
    state.slot = iso;
    els.slots.querySelectorAll<HTMLButtonElement>('.slot').forEach(b => {
      const on = b.dataset.slot === iso;
      b.setAttribute('aria-pressed', String(on));
      b.classList.toggle('is-selected', on);
    });
    pop(els.slots.querySelector(`[data-slot="${iso}"]`));
    const slot = selectedSlot();
    updateSummary();
    validate();
    if (slot) announce(`${formatTime(slot.start, zone())} on ${longLabel(state.day)} selected.`);
  }
  const selectedSlot = () => state.slots.find(s => s.start.toISOString() === state.slot) ?? null;

  function setMode(mode: Mode) {
    if (mode === state.mode) return;
    state.mode = mode;
    els.tzToggle.querySelectorAll<HTMLButtonElement>('[data-tz]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tz === mode)));
    regroup();
    const slot = selectedSlot();
    if (slot) state.day = dayKeyIn(slot.start, zone());
    else if (state.day && !state.days.has(state.day)) state.day = '';
    state.month = state.day ? monthOf(state.day) : (monthOf(clampKey(`${state.month}-01`)));
    state.focus = '';
    renderMonth();
    renderSlots();
    updateSummary();
    announce(`Showing times in ${mode === 'owner' ? `${booking.timezoneLabel}, Chennai time` : `your time, ${zoneCity(visitorZone)}`}.`);
  }

  /* ---------- Details ---------- */
  const field = (name: string) => els.form.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement | RadioNodeList | null;
  const value = (name: string) => { const el = field(name); return el ? String((el as HTMLInputElement).value ?? '') : ''; };
  const collect = (): Record<string, string> => ({
    name: value('name'), email: value('email'), company: value('company'), topic: value('topic'), message: value('message'),
    slot: state.slot, timezone: visitorZone, website: value('website'),
  });
  function showErrors(errors: FieldErrors, all = false) {
    root.querySelectorAll<HTMLElement>('[data-error]').forEach(slotEl => {
      const name = slotEl.dataset.error as keyof FieldErrors;
      const visible = all || state.attempted || state.touched.has(name);
      const message = visible ? errors[name] ?? '' : '';
      slotEl.textContent = message;
      const host = root.querySelector<HTMLElement>(`[data-field="${name}"]`);
      host?.classList.toggle('has-error', Boolean(message));
      host?.querySelectorAll('input, textarea').forEach(input => { if ((input as HTMLInputElement).type !== 'radio') input.setAttribute('aria-invalid', String(Boolean(message))); });
      if (name === 'topic') host?.setAttribute('aria-invalid', String(Boolean(message)));
      if (name === 'slot') els.sumNote.hidden = Boolean(message);
    });
  }
  function validate() {
    const result = validateBooking(collect(), new Date());
    const errors = result.ok ? {} : result.errors;
    showErrors(errors);
    const ready = result.ok && !state.sending;
    els.send.setAttribute('aria-disabled', String(!ready));
    els.send.classList.toggle('is-ready', ready);
    return result;
  }
  function updateSummary() {
    const slot = selectedSlot();
    const z = zone();
    els.sumDay.textContent = state.day ? shortLabel(state.day) : '—';
    if (slot) {
      const other = z === booking.timezone ? visitorZone : booking.timezone;
      const otherText = sameZone ? '' : ` · ${formatTime(slot.start, other)} ${zoneName(other)}`;
      els.sumTime.textContent = `${formatTime(slot.start, z)}–${formatTime(slot.end, z)} ${zoneName(z)}${otherText}`;
    } else els.sumTime.textContent = '—';
    const topic = booking.topics.find(t => t.id === value('topic'));
    els.sumTopic.textContent = topic?.label ?? '—';
    root.classList.toggle('has-day', Boolean(state.day));
    root.classList.toggle('has-slot', Boolean(slot));
  }

  /* ---------- Sending ---------- */
  function requestText(data: BookingFields, slot: Slot) {
    const topic = booking.topics.find(t => t.id === data.topic)?.label ?? data.topic;
    return [
      'Call request',
      `When: ${formatLongDay(slot.start, booking.timezone)}, ${formatTime(slot.start, booking.timezone)}–${formatTime(slot.end, booking.timezone)} ${booking.timezoneLabel}`,
      ...(sameZone ? [] : [`My time: ${formatLongDay(slot.start, visitorZone)}, ${formatTime(slot.start, visitorZone)}–${formatTime(slot.end, visitorZone)} (${zoneCity(visitorZone)})`]),
      `Name: ${data.name}`,
      `Email: ${data.email}`,
      ...(data.company ? [`Company: ${data.company}`] : []),
      `Topic: ${topic}`,
      ...(data.message ? ['', data.message] : []),
    ].join('\n');
  }
  function showOutcome(kind: 'sent' | 'fallback', data: BookingFields, slot: Slot, reason = '') {
    state.lastSent = { data, slot };
    els.stage.hidden = true;
    els.result.hidden = false;
    els.sent.hidden = kind !== 'sent';
    els.fallback.hidden = kind !== 'fallback';
    const panel = kind === 'sent' ? els.sent : els.fallback;
    if (kind === 'sent') {
      const z = visitorZone;
      root.querySelector('[data-out-slot]')!.textContent = `${formatLongDay(slot.start, z)} · ${formatTime(slot.start, z)}–${formatTime(slot.end, z)} ${zoneName(z)}${sameZone ? '' : ` · ${formatTime(slot.start, booking.timezone)} ${booking.timezoneLabel}`}`;
      root.querySelector('[data-out-email]')!.textContent = data.email;
    } else {
      root.querySelector('[data-fallback-reason]')!.textContent = reason;
      root.querySelector('[data-fallback-text]')!.textContent = requestText(data, slot);
    }
    panel.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
    els.result.scrollIntoView({ block: 'start', behavior: 'auto' });
    announce(kind === 'sent' ? 'Request sent. You will get an email once it is accepted.' : `Not sent. ${reason}`);
    if (!reduced()) ctx.add(() => gsap.from(panel.children, { y: 34, opacity: 0, duration: 1, ease: 'expo.out', stagger: .07 }));
  }
  function backToForm() {
    els.result.hidden = true;
    els.stage.hidden = false;
    validate(); // the send button was disabled while sending; the restored form is complete again
    els.send.focus({ preventScroll: true });
    els.stage.scrollIntoView({ block: 'start', behavior: 'auto' });
    announce('Back to your request. Nothing was lost.');
  }

  async function submit() {
    if (state.sending) return;
    state.attempted = true;
    const result = validate();
    if (!result.ok) {
      showErrors(result.errors, true);
      const order: Array<keyof FieldErrors> = ['slot', 'name', 'email', 'company', 'topic', 'message'];
      const first = order.find(name => result.errors[name]);
      const count = Object.keys(result.errors).length;
      announce(`${count} ${count === 1 ? 'thing needs' : 'things need'} attention before sending.`);
      if (first === 'slot') (state.day ? els.slots.querySelector<HTMLElement>('.slot') : els.body.querySelector<HTMLElement>('.cal-day[tabindex="0"]'))?.focus();
      else if (first === 'topic') root.querySelector<HTMLInputElement>('input[name="topic"]')?.focus();
      else if (first) (field(first) as HTMLElement | null)?.focus();
      return;
    }
    const { data, slot } = result;
    state.sending = true;
    els.send.setAttribute('aria-busy', 'true');
    els.send.setAttribute('aria-disabled', 'true');
    els.sendLabel.textContent = 'Sending…';
    announce('Sending your request.');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    let outcome: { kind: 'sent' } | { kind: 'fallback'; reason: string } | { kind: 'fields'; errors: FieldErrors } | { kind: 'slot' };
    try {
      const response = await fetch('/api/book', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ ...data, website: value('website') }), signal: controller.signal,
      });
      const body = await response.json().catch(() => ({})) as { error?: string; fields?: FieldErrors };
      if (response.ok) outcome = { kind: 'sent' };
      else if (response.status === 422) outcome = { kind: 'slot' };
      else if (response.status === 400 && body.fields) outcome = { kind: 'fields', errors: body.fields };
      else if (body.error === 'not_configured' || response.status === 404 || response.status === 405)
        outcome = { kind: 'fallback', reason: 'Online requests aren’t switched on here yet, so nothing was sent. Your request is below: copy it and send it to me on LinkedIn, and I’ll reply there.' };
      else outcome = { kind: 'fallback', reason: 'It didn’t go through, so nothing was sent. Your request is below: copy it and send it to me on LinkedIn, and I’ll reply there.' };
    } catch {
      outcome = { kind: 'fallback', reason: 'The connection dropped, so nothing was sent. Your request is below: copy it and send it to me on LinkedIn, or try again in a moment.' };
    } finally {
      clearTimeout(timer);
      state.sending = false;
      els.send.removeAttribute('aria-busy');
      els.sendLabel.textContent = 'Send request';
    }
    if (outcome.kind === 'sent') showOutcome('sent', data, slot);
    else if (outcome.kind === 'fallback') showOutcome('fallback', data, slot, outcome.reason);
    else if (outcome.kind === 'fields') { showErrors(outcome.errors, true); announce('Some details need another look.'); validate(); }
    else {
      // The time slipped inside the notice window while the form was open: refresh the times.
      state.slots = availableSlots(new Date());
      state.slot = '';
      regroup();
      if (state.day && !state.days.has(state.day)) state.day = '';
      renderMonth(false); renderSlots(); updateSummary();
      showErrors({ slot: 'That time is no longer open. Pick another.' }, true);
      announce('That time is no longer open. Pick another.');
      validate();
    }
  }

  /* ---------- Calendar file ---------- */
  function downloadIcs() {
    if (!state.lastSent) return;
    const { slot } = state.lastSent;
    const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const uid = `${stamp(new Date())}-${Math.random().toString(36).slice(2, 10)}@kannabuilds.vercel.app`;
    const ics = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kannan//Call request//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'BEGIN:VEVENT', `UID:${uid}`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(slot.start)}`, `DTEND:${stamp(slot.end)}`,
      'SUMMARY:Call with Kannan (requested)',
      'DESCRIPTION:Requested\\, not yet confirmed. Kannan will email you once the call is accepted.',
      'STATUS:TENTATIVE', 'TRANSP:OPAQUE', 'END:VEVENT', 'END:VCALENDAR', '',
    ].join('\r\n');
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'call-with-kannan-requested.ics';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  async function copyDetails(button: HTMLElement) {
    const text = root.querySelector('[data-fallback-text]')?.textContent ?? '';
    const label = button.querySelector('[data-copy-label]')!;
    let copied = false;
    try { await navigator.clipboard.writeText(text); copied = true; } catch {
      const area = document.createElement('textarea');
      area.value = text; area.setAttribute('readonly', ''); area.style.position = 'fixed'; area.style.opacity = '0';
      document.body.append(area); area.select();
      try { copied = document.execCommand('copy'); } catch { copied = false; }
      area.remove();
    }
    label.textContent = copied ? 'Copied' : 'Select the text above to copy';
    announce(copied ? 'Request copied to the clipboard.' : 'Copy did not work. Select the text to copy it.');
    setTimeout(() => { if (label.isConnected) label.textContent = 'Copy details'; }, 2600);
  }

  /* ---------- Wiring ---------- */
  on(els.prev, 'click', () => { state.month = monthOf(addMonths(`${state.month}-01`, -1)); state.focus = ''; renderMonth(); });
  on(els.next, 'click', () => { state.month = monthOf(addMonths(`${state.month}-01`, 1)); state.focus = ''; renderMonth(); });
  on(els.body, 'click', event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('.cal-day');
    if (!button || button.getAttribute('aria-disabled') === 'true') return;
    selectDay(button.dataset.day!);
  });
  on(els.body, 'keydown', event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('.cal-day');
    if (!button) return;
    const key = button.dataset.day!;
    const weekday = (new Date(keyToUtc(key)).getUTCDay() + 6) % 7;
    const moves: Record<string, () => string> = {
      ArrowLeft: () => addDays(key, -1), ArrowRight: () => addDays(key, 1), ArrowUp: () => addDays(key, -7), ArrowDown: () => addDays(key, 7),
      Home: () => addDays(key, -weekday), End: () => addDays(key, 6 - weekday),
      PageUp: () => addMonths(key, event.shiftKey ? -12 : -1), PageDown: () => addMonths(key, event.shiftKey ? 12 : 1),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    moveFocus(move());
  });
  on(els.slots, 'click', event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('.slot');
    if (button) selectSlot(button.dataset.slot!);
  });
  on(els.tzToggle, 'click', event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-tz]');
    if (button) setMode(button.dataset.tz as Mode);
  });
  on(els.form, 'input', event => {
    const target = event.target as HTMLInputElement;
    if (target.name === 'topic') state.touched.add('topic');
    if (target.name === 'message') els.count.textContent = `${target.value.length} / ${target.maxLength}`;
    updateSummary();
    validate();
  });
  on(els.form, 'focusout', event => {
    const target = event.target as HTMLInputElement;
    if (target.name && target.name !== 'website' && (target.value || state.attempted || target.name === 'email' || target.name === 'name')) {
      if (target.type !== 'radio') state.touched.add(target.name);
      validate();
    }
  });
  on(els.form, 'submit', event => { event.preventDefault(); void submit(); });
  on(root, 'click', event => {
    const target = event.target as HTMLElement;
    if (target.closest('[data-ics]')) downloadIcs();
    const copy = target.closest<HTMLElement>('[data-copy]');
    if (copy) void copyDetails(copy);
    if (target.closest('[data-edit]')) backToForm();
  });

  /* ---------- First paint, deep links ---------- */
  regroup();
  const params = new URLSearchParams(location.search);
  const topicParam = (params.get('topic') ?? '').toLowerCase();
  if (topicParam) {
    const topic = booking.topics.find(t => t.id === topicParam || t.label.toLowerCase() === topicParam);
    const input = topic && root.querySelector<HTMLInputElement>(`input[name="topic"][value="${topic.id}"]`);
    if (input) input.checked = true;
  }
  const dayParam = params.get('day') ?? '';
  state.month = monthOf(state.today);
  if (!state.days.size) {
    els.dayLabel.textContent = 'No open times in the next few weeks. Message me on LinkedIn instead.';
  }
  renderMonth(false);
  renderSlots(false);
  if (/^\d{4}-\d{2}-\d{2}$/.test(dayParam) && state.days.has(dayParam)) selectDay(dayParam, { quiet: true });
  updateSummary();
  validate();
  // The linked route is a convenience: the page works the same without it.
  void linkedin;

  return () => { events.abort(); ctx.revert(); dayTween?.kill(); slotTween?.kill(); };
}

/* ------------------------------------------------------------------ */
/* Mobile "Book a call" bar: after the opening scene, out of the way    */
/* of the contact scene, closing calls to action and the footer.       */
/* ------------------------------------------------------------------ */
export function initBookBar() {
  const bar = document.querySelector<HTMLElement>('[data-book-bar]');
  const header = document.querySelector<HTMLElement>('.site-header');
  if (!bar) return () => {};
  const narrow = matchMedia('(max-width: 760px)');
  let frame = 0;
  const set = (show: boolean) => {
    if (bar.classList.contains('is-shown') === show) return;
    bar.classList.toggle('is-shown', show);
    bar.toggleAttribute('inert', !show);
    bar.setAttribute('aria-hidden', String(!show));
  };
  // Page positions are measured on resize, refresh and page change, never while scrolling, so a scroll frame
  // only compares numbers with the shared scroll value and cannot force a layout.
  let spots = { heroEnd: 0, stops: [] as Array<[number, number]>, mainEnd: Infinity, ready: false };
  const measure = () => {
    const y = stage.scroll;
    const doc = (el: Element) => { const r = el.getBoundingClientRect(); return [r.top + y, r.bottom + y] as [number, number]; };
    const hero = document.querySelector('.hero');
    const main = document.getElementById('swup');
    spots = { heroEnd: hero ? doc(hero)[1] : innerHeight * .7, stops: [...document.querySelectorAll('[data-bookbar-stop]')].map(doc), mainEnd: main ? doc(main)[1] : Infinity, ready: true };
  };
  const update = () => {
    frame = 0;
    if (!narrow.matches || location.pathname.startsWith('/book') || document.documentElement.classList.contains('menu-open')) return set(false);
    if (!spots.ready) measure();
    const vh = innerHeight, top = stage.scroll, bottom = top + vh;
    const past = spots.heroEnd <= bottom;
    const stops = spots.stops.some(([a, b]) => a < bottom && b > top);
    const nearEnd = spots.mainEnd < bottom + 60;
    // While the header is showing its own "Book a call" pill, the bar steps aside.
    const headerShowing = !reduced() && header ? !header.classList.contains('is-tucked') : false;
    set(past && !stops && !nearEnd && !headerShowing);
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
  const remeasure = () => { spots.ready = false; schedule(); };
  addEventListener('scroll', schedule, { passive: true });
  addEventListener('resize', remeasure);
  ScrollTrigger.addEventListener('refresh', remeasure);
  narrow.addEventListener('change', schedule);
  if (header) new MutationObserver(schedule).observe(header, { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(schedule).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  set(false);
  return remeasure;
}
