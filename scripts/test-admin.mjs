// Unit checks of the rules of the site owner's dashboard (src/admin.ts), no server needed:
// node scripts/test-admin.mjs
// Node loads the TypeScript file itself (type stripping, Node 22.18 or newer).
const { ADMIN_KEY_MIN, ADMIN_KEY_MAX, adminKey, sameText, fileKind } = await import("../src/admin.ts");
let failed = 0;
const check = (label, cond) => { console.log(`${cond ? "ok  " : "FAIL"} ${label}`); if (!cond) failed++; };

// ---------- the key: off unless long enough ----------
const long = "k".repeat(ADMIN_KEY_MIN);
check("a key needs 20 characters, at most 200", ADMIN_KEY_MIN === 20 && ADMIN_KEY_MAX === 200);
check("unset, empty, not text: off", [undefined, null, "", "   ", 0, 12345678901234567890, true, {}, [long]].every((v) => adminKey(v) === ""));
check("too short: off", ["admin", "password", "k".repeat(ADMIN_KEY_MIN - 1), ` ${"k".repeat(ADMIN_KEY_MIN - 1)} `].every((v) => adminKey(v) === ""));
check("long enough: on", adminKey(long) === long && adminKey("k".repeat(ADMIN_KEY_MAX)).length === ADMIN_KEY_MAX);
check("spaces around are dropped (a pasted secret)", adminKey(`  ${long}\n`) === long);
check("absurdly long: off", adminKey("k".repeat(ADMIN_KEY_MAX + 1)) === "");

// ---------- comparing ----------
check("same text", sameText("", "") && sameText("abc", "abc") && sameText("é🎉", "é🎉"));
check("different text", !sameText("abc", "abd") && !sameText("abc", "Abc") && !sameText("abc", "xbc"));
check("different lengths", !sameText("abc", "abcd") && !sameText("abcd", "abc") && !sameText("", "a") && !sameText("a", ""));
check("a longer text that starts the same, or ends with NUL", !sameText("abc", "abc\0") && !sameText("abc\0", "abc"));

// ---------- what a file of the bucket is ----------
check("album photo and its miniature", fileKind("event1/photo1") === "photo" && fileKind("event1/photo1.thumb") === "thumb");
check("picture of a comment", fileKind("event1/c/pic1") === "commentPicture");
check("an album photo named c is still a photo", fileKind("event1/c") === "photo");
check("anything else is counted apart", ["", "lonely", "a/b/c/d", "a/x/b", "a//b", "/a", "a/", "a/c/"].every((k) => fileKind(k) === "other"));

console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
