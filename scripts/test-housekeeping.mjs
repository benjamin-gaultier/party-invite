// Unit checks of the nightly housekeeping's rules (src/housekeeping.ts), no server needed:
// node scripts/test-housekeeping.mjs
// Node loads the TypeScript file itself (type stripping, Node 22.18 or newer).
const { RETENTION_MIN_DAYS, RETENTION_GRACE_DAYS, retentionSetting, dayNumber, daysBefore, eventIsDue, commentImageIds, orphanCommentImages } = await import("../src/housekeeping.ts");
let failed = 0;
const check = (label, cond) => { console.log(`${cond ? "ok  " : "FAIL"} ${label}`); if (!cond) failed++; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---------- the setting ----------
check("floor is 30 days, grace is 30 days", RETENTION_MIN_DAYS === 30 && RETENTION_GRACE_DAYS === 30);
check("unset, empty, 0: off, nothing refused", [undefined, null, "", "  ", "0", "000", 0].every((v) => same(retentionSetting(v), { days: 0, refused: "" })));
check("365 as text or number", retentionSetting("365").days === 365 && retentionSetting(365).days === 365 && retentionSetting(" 365 ").days === 365);
check("30 accepted, 29 and 1 refused", retentionSetting("30").days === 30 && same(retentionSetting("29"), { days: 0, refused: "too small" }) && retentionSetting(1).refused === "too small");
check("not a whole number: refused, off", ["abc", "365 days", "36.5", "-365", "1e3", "0x20", "365,0", "３６５", true, {}, [365], NaN, 36.5, -40].every((v) => retentionSetting(v).days === 0));
check("…and reported as invalid when it is text", ["abc", "36.5", "-365", "1e3"].every((v) => retentionSetting(v).refused === "invalid"));
check("absurdly big refused", retentionSetting("99999999").days === 0 && retentionSetting("99999999").refused === "too big" && retentionSetting("36500").days === 36500);

// ---------- dates ----------
check("real dates", dayNumber("1970-01-01") === 0 && dayNumber("2028-02-29") === 21243 && dayNumber("2026-12-03") - dayNumber("2026-12-02") === 1);
check("broken dates give null", ["2030-02-31", "2027-02-29", "2030-13-01", "2030-00-10", "0000-00-00", "2030-6-1", "", "2030-06-01 ", "20300601", "hier", null, undefined, 20300601, "1969-12-31"].every((d) => dayNumber(d) === null));
check("daysBefore", daysBefore("2026-12-03", 365) === "2025-12-03" && daysBefore("2024-03-01", 1) === "2024-02-29" && daysBefore("2026-01-01", 30) === "2025-12-02" && daysBefore("nope", 3) === null);

// ---------- which events are due ----------
const today = "2026-12-03";
const now = Date.parse("2026-12-03T03:17:00Z");
const longAgo = "2020-01-01 10:00:00";
const due = (date, days = 365, updated_at = longAgo, t = today, n = now) => eventIsDue({ date, updated_at }, days, t, n);
const raw = (date, days, updated_at) => eventIsDue({ date, updated_at }, days, today, now); // no defaults
check("a party 366 days ago is due at 365", due("2025-12-02") === true);
check("exactly 365 days ago is not due yet (more than N days)", due("2025-12-03") === false);
check("364 days ago, yesterday, today, tomorrow, next year: kept", ["2025-12-04", "2026-12-02", "2026-12-03", "2026-12-04", "2027-06-01"].every((d) => due(d) === false));
check("years ago: due", due("2021-06-01") === true);
check("30 days: 31 days ago due, 30 days ago kept", due("2026-11-02", 30) === true && due("2026-11-03", 30) === false);
check("leap day counted", due("2024-02-29", 365) === true && due("2024-02-29", 1100) === false);
check("no date or a broken date: never", ["", null, undefined, "2020-02-30", "2020-13-45", "0000-00-00", "2020-1-1", "9999-99-99", "2020", 20200101].every((d) => due(d) === false));
check("retention off or refused: never", [0, 29, 1, -365, 36.5, NaN, "365", undefined, null, 99999999].every((days) => raw("2015-01-01", days, longAgo) === false) && raw("2015-01-01", 365, longAgo) === true);
check("edited 29 days ago: kept, whatever the date", due("2015-01-01", 365, "2026-11-04 03:17:01") === false);
check("edited just over 30 days ago: due", due("2015-01-01", 365, "2026-11-03 03:16:59") === true);
check("created today with a date typo (wrong year): kept", due("2024-12-20", 365, "2026-12-03 01:00:00") === false);
check("unreadable or future change time: kept", ["", null, undefined, "hier", "2026-11-01", "2026-11-01T00:00:00Z", "2030-01-01 00:00:00"].every((u) => raw("2015-01-01", 365, u) === false));
check("unreadable today: kept", due("2015-01-01", 365, longAgo, "") === false && due("2015-01-01", 365, longAgo, "2026-02-30") === false);

// ---------- orphan comment pictures ----------
const HOUR = 3_600_000;
const id = (n) => `picture${String(n).padStart(4, "0")}`;
const obj = (n, ageH) => ({ key: `EVENT/c/${id(n)}`, uploaded: now - ageH * HOUR });
check("ids named by a comment", same(commentImageIds(`hello\n[img:${id(1)}:800x600]\n[img:${id(2)}:1x1]\n[img:short:1x1]\n x [img:${id(3)}:1x1]`), [id(1), id(2)]));
const bodies = [`look\n[img:${id(1)}:800x600]`, "no picture", `[img:${id(2)}:10x10]\n[img:${id(3)}:10x10]`];
const objects = [obj(1, 50), obj(2, 0.5), obj(3, 2), obj(4, 2), obj(5, 0.5), obj(6, 1.01), obj(7, 0.99)];
check("only old pictures that no comment names", same(orphanCommentImages(objects, bodies, now, HOUR), [`EVENT/c/${id(4)}`, `EVENT/c/${id(6)}`]));
check("a longer wait keeps more", same(orphanCommentImages(objects, bodies, now, 24 * HOUR), []) && same(orphanCommentImages([obj(4, 25)], bodies, now, 24 * HOUR), [`EVENT/c/${id(4)}`]));
check("no comment at all: every old picture", orphanCommentImages(objects, [], now, HOUR).length === 4);
check("nothing to do", same(orphanCommentImages([], bodies, now, HOUR), []));

console.log(failed ? `\n${failed} check(s) FAILED` : "\nAll housekeeping rule checks passed");
process.exit(failed ? 1 : 0);
