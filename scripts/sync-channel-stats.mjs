#!/usr/bin/env node
/**
 * sync-channel-stats.mjs — keeps the YouTube numbers on the site honest.
 *
 * Reads the public About page of the @JamesHicks channel, and if the
 * subscriber, view or video totals have moved, rewrites every place the site
 * states them: the home page, the media kit and the Ask James chatbot.
 *
 * Run by .github/workflows/sync-channel-stats.yml on the 1st and 15th of each
 * month. Zero dependencies, Node 20+, no API key.
 *
 * How it finds the numbers to replace: scripts/channel-stats.json remembers
 * the totals the site currently shows. Each spot below is written as a
 * template, so the script renders it with the remembered totals, finds that
 * exact text, and swaps in the same template rendered with the new totals.
 * If you reword one of these lines by hand, update its template here too;
 * the script reports any spot it could not find instead of guessing.
 *
 * Safety: it writes nothing if YouTube's page cannot be read, or if the new
 * subscriber total is less than half or more than three times the old one.
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const STATS_FILE = path.join(ROOT, "scripts", "channel-stats.json");
const DRY_RUN = process.env.DRY_RUN === "1";

/* ───────────── how each number is written ───────────── */
const comma = (n) => n.toLocaleString("en-US");
const trim0 = (s) => s.replace(/\.0$/, "");
// 68200 → "68.2K", 104300 → "104K", 1070448 → "1.07M"
const short = (n) =>
  n >= 1e6 ? (Math.floor(n / 1e4) / 100).toFixed(2).replace(/0$/, "").replace(/\.0$/, "") + "M"
  : n >= 1e5 ? Math.floor(n / 1e3) + "K"
  : n >= 1e3 ? trim0((Math.floor(n / 100) / 10).toFixed(1)) + "K"
  : String(n);
const fmt = (s) => ({
  subsShort: short(s.subscribers),                              // 68.2K
  subsFull: comma(Math.floor(s.subscribers / 100) * 100),       // 68,200
  subsK: String(Math.floor(s.subscribers / 1000)),              // 68
  viewsShort: short(s.views),                                   // 1.07M
  videosFull: comma(s.videos),                                  // 1,761
  videosK: trim0((Math.floor(s.videos / 100) / 10).toFixed(1)), // 1.7
  monthYear: new Date(s.checked + "T12:00:00Z").toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }),
});

/* ───────────── every place the site states a number ───────────── */
const SPOTS = [
  ["index.html", (f) => `<div class="stat-num">${f.subsK}<span class="accent">K</span></div>`],
  ["index.html", (f) => `<div class="stat-num">${f.videosK}<span class="accent">K+</span></div>`],
  ["index.html", (f) => `YouTube · ${f.subsFull} subscribers · ${f.videosFull} videos`],
  ["index.html", (f) => `A ${f.subsK}K subscriber consumer channel and a ${f.subsK}K technical-decision-maker channel`],
  ["mediakit/index.html", (f) => `${f.subsShort} YouTube subscribers, ${f.viewsShort} total channel views.`],
  ["mediakit/index.html", (f) => `<div class="num">${f.subsShort}</div>`],
  ["mediakit/index.html", (f) => `<div class="num">${f.viewsShort}</div>`],
  ["mediakit/index.html", (f) => `${f.subsShort} subscribers · ${f.viewsShort} total views ·`],
  ["netlify/functions/ask-james.js", (f) => `(${f.subsFull} subscribers, ${f.viewsShort} lifetime views, as of ${f.monthYear})`],
];

/* ───────────── read YouTube ───────────── */
const toNumber = (text) => {
  const m = String(text).replace(/,/g, "").match(/([\d.]+)\s*([KMB])?/i);
  if (!m) return NaN;
  const mult = { K: 1e3, M: 1e6, B: 1e9 }[(m[2] || "").toUpperCase()] || 1;
  return Math.round(parseFloat(m[1]) * mult);
};
async function readChannel(url) {
  const res = await fetch(url.replace(/\/$/, "") + "/about", {
    headers: {
      "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
      "Accept-Language": "en-US,en;q=0.9",
      Cookie: "CONSENT=YES+; SOCS=CAI",
    },
  });
  if (!res.ok) throw new Error(`YouTube answered ${res.status}`);
  const html = await res.text();
  const pick = (key) => (html.match(new RegExp(`"${key}":"([^"]+)"`)) || [])[1];
  const out = {
    subscribers: toNumber(pick("subscriberCountText")),
    views: toNumber(pick("viewCountText")),
    videos: toNumber(pick("videoCountText")),
  };
  for (const [k, v] of Object.entries(out)) {
    if (!Number.isFinite(v) || v <= 0) throw new Error(`could not read "${k}" from the channel page`);
  }
  return out;
}

/* ───────────── main ───────────── */
const old = JSON.parse(await readFile(STATS_FILE, "utf8"));
const live = await readChannel(old.channel);
console.log(`Site shows:   ${comma(old.subscribers)} subscribers · ${comma(old.views)} views · ${comma(old.videos)} videos (checked ${old.checked})`);
console.log(`YouTube says: ${comma(live.subscribers)} subscribers · ${comma(live.views)} views · ${comma(live.videos)} videos`);

if (live.subscribers < old.subscribers / 2 || live.subscribers > old.subscribers * 3) {
  console.error("That subscriber total is too far from the last one to trust. Nothing was changed.");
  process.exit(1);
}

const next = { ...old, ...live, checked: new Date().toISOString().slice(0, 10) };
const a = fmt(old), b = fmt(next);
const files = new Map();
let changed = 0;
const missing = [];
for (const [file, tpl] of SPOTS) {
  const before = tpl(a), after = tpl(b);
  if (before === after) continue; // this spot would read the same
  if (!files.has(file)) files.set(file, await readFile(path.join(ROOT, file), "utf8"));
  const text = files.get(file);
  if (!text.includes(before)) { missing.push(`${file}: ${before}`); continue; }
  files.set(file, text.split(before).join(after));
  console.log(`  ${file}: ${before}  →  ${after}`);
  changed++;
}

if (missing.length) {
  console.error("\nThese spots were not found, so they were left alone. Their wording changed; update SPOTS in this script:");
  for (const m of missing) console.error("  " + m);
}
if (!changed) {
  console.log("\nNothing on the site needs to change.");
  process.exit(missing.length ? 1 : 0);
}
if (DRY_RUN) { console.log(`\nDry run: ${changed} spot(s) would change. Nothing written.`); process.exit(0); }

for (const [file, text] of files) await writeFile(path.join(ROOT, file), text);
await writeFile(STATS_FILE, JSON.stringify(next, null, 2) + "\n");
console.log(`\nUpdated ${changed} spot(s) and scripts/channel-stats.json.`);
process.exit(missing.length ? 1 : 0);
