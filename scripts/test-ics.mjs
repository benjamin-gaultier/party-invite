// Unit checks of the pure .ics builder (src/ics.ts), no server needed: node scripts/test-ics.mjs
// Node loads the TypeScript file itself (type stripping, Node 22.18 or newer).
const { buildIcs, calendarTimes, foldLine, icsText, icsFileName } = await import("../src/ics.ts");
let failed = 0;
const check = (label, cond) => { console.log(`${cond ? "ok  " : "FAIL"} ${label}`); if (!cond) failed++; };
const ev = (o) => ({ id: "AbC-_123", title: "T", date: "2030-06-01", time: "20:00", address: "", description: "", ...o });
const now = new Date("2026-12-03T10:11:12.345Z");
const unfold = (ics) => ics.replace(/\r\n /g, "").split("\r\n");

check("summer", JSON.stringify(calendarTimes("2030-07-13", "21:30")) === JSON.stringify({ allDay: false, start: "20300713T213000", end: "20300714T013000" }));
check("winter", calendarTimes("2030-01-15", "19:00").end === "20300115T230000");
check("night of the March change (wall clock kept)", calendarTimes("2030-03-30", "23:30").end === "20300331T033000");
check("night of the October change", calendarTimes("2030-10-26", "23:00").end === "20301027T030000");
check("no time: all day, next day", JSON.stringify(calendarTimes("2028-02-29", "")) === JSON.stringify({ allDay: true, start: "20280229", end: "20280301" }));
check("year end", calendarTimes("2030-12-31", "").end === "20310101" && calendarTimes("2030-12-31", "23:59").end === "20310101T035900");
check("broken dates refused", [["2030-02-31", ""], ["2030-13-01", ""], ["2030-06-01", "25:00"], ["2030-06-01", "12:61"], ["", ""], ["2030-6-1", ""], ["0000-00-00", ""]].every(([d, t]) => calendarTimes(d, t) === null) && buildIcs(ev({ date: "2030-02-31" }), "https://x/e/1") === null);

check("escaping", icsText("a,b;c\\d\ne\r\nf\rg\th") === "a\\,b\\;c\\\\d\\ne\\nf\\ng h");
const long = "é🎉👨‍👩‍👧‍👦,;\\\n".repeat(60);
const folded = foldLine("DESCRIPTION:" + icsText(long));
const parts = folded.split("\r\n");
check("folded lines ≤ 75 octets, continuation starts with a space", parts.length > 5 && parts.every((l) => Buffer.byteLength(l) <= 75) && parts.slice(1).every((l) => l[0] === " "));
check("folding is lossless and UTF-8 safe", parts.every((l) => !Buffer.from(l, "utf8").toString().includes("\ufffd") && !/[\ud800-\udbff]$/.test(l) && !/^ ?[\udc00-\udfff]/.test(l)) && folded.replace(/\r\n /g, "") === "DESCRIPTION:" + icsText(long));
check("exactly 75 octets is not folded, 76 is", foldLine("x".repeat(75)) === "x".repeat(75) && foldLine("x".repeat(76)) === "x".repeat(75) + "\r\n x");

const ics = buildIcs(ev({ title: " Fête, d'été; \\o/ 🎉\nligne 2 ", address: "1, rue X; Paris", description: "Ligne 1\nLigne 2" }), "https://partyinvite.app/e/AbC-_123", now);
const L = unfold(ics);
check("CRLF everywhere", ics.endsWith("\r\n") && !/[^\r]\n/.test(ics) && !/\r(?!\n)/.test(ics));
check("every physical line ≤ 75 octets", ics.split("\r\n").every((l) => Buffer.byteLength(l) <= 75));
check("properties", L.includes("UID:AbC-_123@partyinvite.app") && L.includes("DTSTAMP:20261203T101112Z") && L.includes("DTSTART;TZID=Europe/Paris:20300601T200000") && L.includes("DTEND;TZID=Europe/Paris:20300602T000000") && L.includes("SUMMARY:Fête\\, d'été\\; \\\\o/ 🎉\\nligne 2") && L.includes("LOCATION:1\\, rue X\\; Paris") && L.includes("DESCRIPTION:Ligne 1\\nLigne 2\\n\\nhttps://partyinvite.app/e/AbC-_123") && L.includes("URL:https://partyinvite.app/e/AbC-_123"));
check("time zone block", L.includes("TZID:Europe/Paris") && L.includes("RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU") && L.includes("RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU") && L.indexOf("END:VTIMEZONE") < L.indexOf("BEGIN:VEVENT"));
check("stable UID across builds", unfold(buildIcs(ev({ title: "Autre" }), "https://x/e/AbC-_123")).includes("UID:AbC-_123@partyinvite.app"));
const day = unfold(buildIcs(ev({ time: "" }), "https://x/e/1", now));
check("all-day", day.includes("DTSTART;VALUE=DATE:20300601") && day.includes("DTEND;VALUE=DATE:20300602") && !day.includes("BEGIN:VTIMEZONE") && !day.some((l) => l.startsWith("LOCATION")) && day.includes("DESCRIPTION:https://x/e/1"));
check("file names", icsFileName("Soirée d'été !") === "soiree-d-ete.ics" && icsFileName("🎉") === "invitation.ics" && icsFileName("Doğum günü ışık") === "dogum-gunu-isik.ics" && icsFileName('a"b\r\nc') === "a-b-c.ics");

// The VTIMEZONE rule against the real zone data: the last Sundays of March and October, for 15 years.
const offset = (d) => Number(new Intl.DateTimeFormat("en", { timeZone: "Europe/Paris", timeZoneName: "longOffset" }).formatToParts(d).find((p) => p.type === "timeZoneName").value.slice(4, 6));
let tzOk = true;
for (let y = 2026; y <= 2040; y++) for (const [month, before, after] of [[2, 1, 2], [9, 2, 1]]) {
  const last = new Date(Date.UTC(y, month + 1, 0)); last.setUTCDate(last.getUTCDate() - last.getUTCDay()); // last Sunday
  const at = Date.UTC(y, month, last.getUTCDate(), 1); // both changes happen at 01:00 UTC
  if (offset(new Date(at - 1000)) !== before || offset(new Date(at)) !== after) tzOk = false;
}
check("VTIMEZONE rule matches Europe/Paris in 2026-2040", tzOk);
console.log(failed ? `${failed} FAILED` : "all unit checks passed");
process.exit(failed ? 1 : 0);
