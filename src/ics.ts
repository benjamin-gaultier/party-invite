// "Add to calendar": builds the .ics file (iCalendar, RFC 5545) for one event.
// Pure functions, no Worker API: `node` can import this file to test it.
//
// An event's date and time are Paris wall-clock values, so they are written as they are with
// TZID=Europe/Paris plus the matching VTIMEZONE block (no UTC conversion, hence nothing to get
// wrong around the clock changes). No end time is stored: an event with a time lasts
// CALENDAR_HOURS, one without is an all-day event.

export const CALENDAR_TZ = "Europe/Paris";
export const CALENDAR_HOURS = 4;

export type CalendarEvent = { id: string; title: string; date: string; time: string; address: string; description: string };

const pad = (n: number, len = 2) => String(n).padStart(len, "0");

// "2030-06-01" (+ "20:00") moved by days/hours on the wall clock -> "20300601" or "20300601T200000".
function stamp(date: string, time: string, addDays = 0, addHours = 0): string {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time ? time.split(":").map(Number) : [0, 0];
  const at = new Date(Date.UTC(y, m - 1, d + addDays, hh + addHours, mm));
  const day = `${pad(at.getUTCFullYear(), 4)}${pad(at.getUTCMonth() + 1)}${pad(at.getUTCDate())}`;
  return time ? `${day}T${pad(at.getUTCHours())}${pad(at.getUTCMinutes())}00` : day;
}

// Start and end as calendars want them, or null when the stored date or time isn't a real one.
export function calendarTimes(date: string, time: string): { allDay: boolean; start: string; end: string } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || (time && !/^\d{2}:\d{2}$/.test(time))) return null;
  const start = stamp(date, time);
  // "2030-02-31" or "25:00" would roll over to another day: refuse rather than move the party.
  if (start !== date.replace(/-/g, "") + (time ? `T${time.replace(":", "")}00` : "")) return null;
  return time ? { allDay: false, start, end: stamp(date, time, 0, CALENDAR_HOURS) } : { allDay: true, start, end: stamp(date, "", 1) };
}

// TEXT values: backslash, semicolon, comma and line breaks are escaped; other control characters go.
export function icsText(value: string): string {
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}

// Lines hold 75 octets at most (the CRLF not counted); longer ones continue on the next line
// after a space. Cut between characters, never inside one (UTF-8 bytes, surrogate pairs).
export function foldLine(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out: string[] = [];
  let cur = "";
  let size = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (size + n > 75) {
      out.push(cur);
      cur = " ";
      size = 1;
    }
    cur += ch;
    size += n;
  }
  out.push(cur);
  return out.join("\r\n");
}

// Central European time as it has been since 1996: summer time from the last Sunday of March
// (02:00 -> 03:00) to the last Sunday of October (03:00 -> 02:00).
const VTIMEZONE = [
  "BEGIN:VTIMEZONE",
  `TZID:${CALENDAR_TZ}`,
  "BEGIN:DAYLIGHT",
  "TZOFFSETFROM:+0100",
  "TZOFFSETTO:+0200",
  "TZNAME:CEST",
  "DTSTART:19700329T020000",
  "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU",
  "END:DAYLIGHT",
  "BEGIN:STANDARD",
  "TZOFFSETFROM:+0200",
  "TZOFFSETTO:+0100",
  "TZNAME:CET",
  "DTSTART:19701025T030000",
  "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU",
  "END:STANDARD",
  "END:VTIMEZONE",
];

// `link` is the event's public link (/e/<id>): never a personal link, never a token.
// The UID depends on the event id alone, so adding the file again updates the entry.
export function buildIcs(event: CalendarEvent, link: string, now = new Date()): string | null {
  const times = calendarTimes(event.date, event.time);
  if (!times) return null;
  const dtstamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const details = [event.description.trim(), link].filter(Boolean).join("\n\n");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Party Invite//partyinvite.app//FR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ...(times.allDay ? [] : VTIMEZONE),
    "BEGIN:VEVENT",
    `UID:${event.id}@partyinvite.app`,
    `DTSTAMP:${dtstamp}`,
    times.allDay ? `DTSTART;VALUE=DATE:${times.start}` : `DTSTART;TZID=${CALENDAR_TZ}:${times.start}`,
    times.allDay ? `DTEND;VALUE=DATE:${times.end}` : `DTEND;TZID=${CALENDAR_TZ}:${times.end}`,
    `SUMMARY:${icsText(event.title.trim())}`,
    ...(event.address.trim() ? [`LOCATION:${icsText(event.address.trim())}`] : []),
    `DESCRIPTION:${icsText(details)}`,
    `URL:${link}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

// A plain-ASCII file name from the title ("Soirée d'été !" -> "soiree-d-ete.ics").
export function icsFileName(title: string): string {
  const slug = title
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ı/g, "i")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  return `${slug || "invitation"}.ics`;
}
