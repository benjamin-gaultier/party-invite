// Runs every check, from a clean checkout: npm test
//   1. static checks, no server: types, syntax of the browser files, translations, calendar builder,
//      the rules of the nightly housekeeping and of the site owner's dashboard
//   2. the smoke scripts, each against its own local server (wrangler dev + the fake Spotify and
//      GIPHY of this folder). Rate limits are counted per IP and every local request has the same
//      one, so a script would eat the next one's quota (10 new events a minute). Each script
//      therefore gets a server with an empty database, and the limits script runs last.
// Nothing leaves the machine: no Cloudflare account, no secret. Ports are picked among the free
// ones and the local data goes to a temporary folder, so a `npm run dev` left open is not disturbed.
// Exit code 0 when everything passed, 1 otherwise, with the failed steps listed at the end.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const wrangler = join(root, "node_modules/wrangler/bin/wrangler.js");
const tsc = join(root, "node_modules/typescript/bin/tsc");
const SMOKES = ["smoke.mjs", "smoke-spotify.mjs", "smoke-photos.mjs", "smoke-live.mjs", "smoke-limits.mjs"]; // limits last
// Tables dropped before a script's server starts: production gets no migration applied by
// itself, so these scripts run on a database without the tables the Worker must create itself.
const WITHOUT_TABLES = { "smoke-live.mjs": ["event_revs"] };
// The nightly housekeeping (Cron Trigger), once per setting of RETENTION_DAYS: each its own server.
const SCHEDULED = [
  { mode: "on", vars: { RETENTION_DAYS: "365" }, what: "RETENTION_DAYS=365" },
  { mode: "off", vars: {}, what: "no RETENTION_DAYS" },
  { mode: "floor", vars: { RETENTION_DAYS: "29" }, what: "RETENTION_DAYS=29, under the floor" },
];
// The site owner's dashboard is off without a key: its script gets a server started with this one.
const ADMIN_TEST_KEY = "test-all-admin-key-0123456789";
const READY_TIMEOUT = 90_000; // wrangler dev's first start on a cold CI machine
const STEP_TIMEOUT = 180_000;

const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 18)) {
  console.error(`Node 22.18 or newer is needed (this is ${process.versions.node}): the calendar test imports src/ics.ts directly.`);
  process.exit(1);
}
if (!existsSync(wrangler) || !existsSync(tsc)) {
  console.error("Dependencies are missing: run `npm ci` (or `npm install`) first.");
  process.exit(1);
}

const results = []; // {name, ok, seconds}
const background = new Set(); // servers still running
const tempDirs = new Set();
const hadWranglerDir = existsSync(join(root, ".wrangler")); // a developer's own local data: keep it
const WINDOWS = process.platform === "win32";

// wrangler must not ask anything, phone home or look for an account.
const env = { ...process.env, CI: "true", WRANGLER_SEND_METRICS: "false", NO_COLOR: "1", FORCE_COLOR: "0" };

// ---------- processes ----------
// Every child is the leader of its own process group, so that stopping it also stops what it
// started (wrangler starts workerd and esbuild). Windows has no process group to signal: there
// `taskkill /T /F` ends the child and everything under it, whatever the signal asked for.
function start(command, args, { quiet = false, extraEnv = {} } = {}) {
  const child = spawn(command, args, { cwd: root, env: { ...env, ...extraEnv }, detached: true, windowsHide: true, stdio: ["ignore", quiet ? "pipe" : "inherit", quiet ? "pipe" : "inherit"] });
  child.log = "";
  for (const stream of [child.stdout, child.stderr]) stream?.on("data", (chunk) => (child.log += chunk));
  child.exited = new Promise((resolve) => {
    child.on("error", (err) => resolve(`could not start: ${err.message}`));
    child.on("exit", (code, signal) => resolve(code ?? signal));
  });
  return child;
}
function signalGroup(child, signal) {
  try {
    if (!WINDOWS) process.kill(-child.pid, signal);
    else if (child.exitCode === null && child.signalCode === null) execFileSync("taskkill", ["/T", "/F", "/PID", String(child.pid)], { stdio: "ignore", windowsHide: true });
  } catch {
    // already gone
  }
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// Removing a temporary folder never decides a step: true when it is gone.
function removeNow(dir) {
  try {
    rmSync(dir, { recursive: true, force: true });
    return true;
  } catch {
    return false; // still in use
  }
}
// Windows keeps a stopped server's files locked for a moment after the process is gone: a few
// tries. A folder that still resists stays in `tempDirs` and goes at the very end (cleanUpNow).
async function remove(dir) {
  for (let tries = 0; tries < 25; tries++) {
    if (removeNow(dir)) return void tempDirs.delete(dir);
    await sleep(200);
  }
  console.error(`Could not remove ${dir} yet: it goes at the end.`);
}
async function stop(child) {
  background.delete(child);
  signalGroup(child, "SIGTERM");
  await Promise.race([child.exited, sleep(5000)]);
  signalGroup(child, "SIGKILL"); // whatever is left of the group
  await child.exited;
}
// Runs a command to its end. True when it exited with 0. `quiet` keeps its output for failures only.
async function run(command, args, { quiet = false } = {}) {
  const child = start(command, args, { quiet });
  const timer = setTimeout(() => {
    console.error(`\nStopped after ${STEP_TIMEOUT / 1000} s: ${args.join(" ")}`);
    signalGroup(child, "SIGKILL");
  }, STEP_TIMEOUT);
  const code = await child.exited;
  clearTimeout(timer);
  if (quiet && code !== 0) console.error(child.log.trim());
  return code === 0;
}
const node = (...args) => run(process.execPath, args);

function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}
// Waits until `url` answers (any HTTP answer below 500). An error text when `child` stops or the time runs out.
async function waitFor(url, child, what) {
  let stopped = null;
  child.exited.then((code) => (stopped = code));
  const deadline = Date.now() + READY_TIMEOUT;
  while (Date.now() < deadline) {
    if (stopped !== null) return `${what} stopped (exit ${stopped}) before answering`;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(2000) });
      await res.arrayBuffer();
      if (res.status < 500) return null;
    } catch {
      // not up yet
    }
    await sleep(200);
  }
  return `${what} did not answer on ${url} within ${READY_TIMEOUT / 1000} s`;
}

// ---------- steps ----------
async function step(name, fn) {
  console.log(`\n=== ${name} ===`);
  const began = Date.now();
  let ok = false;
  try {
    ok = (await fn()) === true;
  } catch (err) {
    console.error(err);
  }
  const seconds = (Date.now() - began) / 1000;
  results.push({ name, ok, seconds });
  console.log(`--- ${ok ? "passed" : "FAILED"}: ${name} (${seconds.toFixed(1)} s)`);
  return ok;
}

// One smoke script against a brand new local server: empty database and bucket, own ports.
// `extraVars`: more --var for wrangler dev; `args`: more arguments for the script.
// When a tool stops by itself before the script could start, everything is set up once more, on
// a new folder: seen on Windows, where wrangler's local database now and then drops its
// connection during the migrations ("read ECONNRESET") and esbuild stops while wrangler dev
// starts ("The service was stopped"). The script itself never runs twice.
const RETRY = Symbol("the servers did not come up");
const hasStopped = (child) => child.exitCode !== null || child.signalCode !== null;
async function smoke(script, extraVars = {}, args = []) {
  const first = await smokeOnce(script, extraVars, args);
  if (first !== RETRY) return first;
  console.error("\nThe local servers did not come up: one more try, on a new folder.\n");
  return (await smokeOnce(script, extraVars, args)) === true;
}

// true or false: what the script said. RETRY: it could not start because a tool stopped.
async function smokeOnce(script, extraVars, args) {
  const state = mkdtempSync(join(tmpdir(), "party-invite-test-"));
  tempDirs.add(state);
  const [port, inspectorPort, spotifyPort, giphyPort] = [await freePort(), await freePort(), await freePort(), await freePort()];
  const base = `http://127.0.0.1:${port}`;
  const spotifyUrl = `http://127.0.0.1:${spotifyPort}`;
  const giphyUrl = `http://127.0.0.1:${giphyPort}`;
  const servers = [];
  const launch = (...args) => {
    const child = start(...args);
    background.add(child);
    servers.push(child);
    return child;
  };
  try {
    if (!(await run(process.execPath, [wrangler, "d1", "migrations", "apply", "party-invite", "--local", "--persist-to", state], { quiet: true }))) {
      console.error("Applying the migrations to the local database failed.");
      return RETRY;
    }
    for (const table of WITHOUT_TABLES[script] || []) {
      if (!(await run(process.execPath, [wrangler, "d1", "execute", "party-invite", "--local", "--persist-to", state, "--command", `DROP TABLE ${table}`], { quiet: true }))) {
        console.error(`Dropping the table ${table} from the local database failed.`);
        return RETRY;
      }
    }
    const spotify = launch(process.execPath, ["scripts/fake-spotify.mjs"], { quiet: true, extraEnv: { PORT: String(spotifyPort) } });
    const giphy = launch(process.execPath, ["scripts/fake-giphy.mjs"], { quiet: true, extraEnv: { PORT: String(giphyPort) } });
    const vars = {
      SPOTIFY_CLIENT_ID: "test",
      SPOTIFY_CLIENT_SECRET: "test",
      SPOTIFY_API_URL: `${spotifyUrl}/v1`,
      SPOTIFY_ACCOUNTS_URL: spotifyUrl,
      GIPHY_API_KEY: "test",
      GIPHY_API_URL: `${giphyUrl}/v1`,
      ...extraVars,
    };
    const worker = launch(
      process.execPath,
      [wrangler, "dev", "--ip", "127.0.0.1", "--port", String(port), "--inspector-port", String(inspectorPort), "--persist-to", state, "--show-interactive-dev-session=false", ...Object.entries(vars).flatMap(([k, v]) => ["--var", `${k}:${v}`])],
      { quiet: true },
    );
    const workerOutput = () => console.error(`\n----- wrangler dev output -----\n${worker.log.trim()}\n----- end of wrangler dev output -----`);
    const notReady =
      (await waitFor(`${spotifyUrl}/__added`, spotify, "The fake Spotify")) ||
      (await waitFor(`${giphyUrl}/v1/gifs/trending?api_key=test`, giphy, "The fake GIPHY")) ||
      (await waitFor(`${base}/api/parties/none`, worker, "wrangler dev"));
    if (notReady) {
      console.error(notReady);
      workerOutput();
      // A server that runs but never answers is not tried again: that wait is READY_TIMEOUT long.
      return servers.some(hasStopped) ? RETRY : false;
    }
    const ok = await node(`scripts/${script}`, base, spotifyUrl, ...args);
    if (!ok) workerOutput();
    return ok;
  } finally {
    await Promise.all(servers.map(stop));
    await remove(state);
  }
}

// ---------- leaving ----------
// The last word, also on Ctrl+C or when CI cancels the run: no server and no temporary file stays.
function cleanUpNow() {
  for (const child of background) signalGroup(child, "SIGKILL");
  for (const dir of tempDirs) removeNow(dir);
  if (!hadWranglerDir) removeNow(join(root, ".wrangler")); // wrangler's build folder
}
process.on("exit", cleanUpNow);
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => {
    console.error(`\nInterrupted (${signal}).`);
    process.exit(130);
  });
}

// ---------- the run ----------
const began = Date.now();
await step("Type check (tsc)", () => node(tsc, "--noEmit"));
await step("Syntax of public/app.js and public/i18n.js", async () => (await node("--check", "public/app.js")) && (await node("--check", "public/i18n.js")));
await step("Translations (scripts/check-i18n.mjs)", () => node("scripts/check-i18n.mjs"));
await step("Calendar file builder (scripts/test-ics.mjs)", () => node("scripts/test-ics.mjs"));
await step("Housekeeping rules (scripts/test-housekeeping.mjs)", () => node("scripts/test-housekeeping.mjs"));
await step("Dashboard rules (scripts/test-admin.mjs)", () => node("scripts/test-admin.mjs"));
for (const script of SMOKES.slice(0, -1)) await step(`Smoke: scripts/${script} on a fresh local server`, () => smoke(script));
for (const { mode, vars, what } of SCHEDULED) await step(`Smoke: scripts/smoke-scheduled.mjs on a fresh local server (${what})`, () => smoke("smoke-scheduled.mjs", vars, [mode]));
await step("Smoke: scripts/smoke-admin.mjs on a fresh local server (with an ADMIN_TOKEN)", () => smoke("smoke-admin.mjs", { ADMIN_TOKEN: ADMIN_TEST_KEY }, [ADMIN_TEST_KEY]));
await step(`Smoke: scripts/${SMOKES.at(-1)} on a fresh local server`, () => smoke(SMOKES.at(-1))); // the limits script, last

const failed = results.filter((r) => !r.ok);
console.log("\n=== Summary ===");
for (const r of results) console.log(`${r.ok ? "ok  " : "FAIL"} ${r.name} (${r.seconds.toFixed(1)} s)`);
console.log(`\n${failed.length ? `${failed.length} step(s) FAILED: ${failed.map((r) => r.name).join("; ")}` : "All steps passed"} in ${((Date.now() - began) / 1000).toFixed(0)} s`);
process.exit(failed.length ? 1 : 0);
