#!/usr/bin/env node
/**
 * sync-merch.mjs — builds the merch store's product index.
 *
 * Reads the Fourthwall shop (public Storefront API) and writes:
 *   merch/catalog.json  — one small file the store page loads (about 100 KB
 *                         instead of the 25 MB the raw API returns)
 *   merch/sitemap.xml   — every product URL, for search engines
 *
 * Run by .github/workflows/sync-merch.yml on a schedule. Zero dependencies,
 * Node 20+.
 *
 * These two files are the BACKUP. The store page normally gets its shelves
 * live from netlify/functions/merch-catalog.mjs (about a minute behind the
 * Fourthwall shop) and only falls back to merch/catalog.json if that is down.
 * Both use scripts/merch-core.mjs, so they always build the same index.
 */
import { writeFile, readFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { buildCatalog, SITE, xml } from "./merch-core.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = path.join(ROOT, "merch");

async function main() {
  const catalog = await buildCatalog(console.log);
  const { types, lines, products: out } = catalog;

  await mkdir(OUT_DIR, { recursive: true });
  const file = path.join(OUT_DIR, "catalog.json");

  // Leave the file alone when only the timestamp would change (no noise commits)
  let same = false;
  try {
    const prev = JSON.parse(await readFile(file, "utf8"));
    same = JSON.stringify({ ...prev, updated: 0 }) === JSON.stringify({ ...catalog, updated: 0 });
  } catch { /* first run */ }
  if (same) {
    console.log("No change in the shop since the last sync — files left as they are.");
  } else {
    await writeFile(file, JSON.stringify(catalog) + "\n");
    const today = catalog.updated.slice(0, 10);
    const urls = [`  <url><loc>${SITE}/</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq><priority>1.0</priority></url>`]
      .concat(out.map((p) => `  <url><loc>${SITE}/products/${xml(p.s)}</loc><lastmod>${p.d || today}</lastmod><priority>0.7</priority></url>`));
    await writeFile(path.join(OUT_DIR, "sitemap.xml"),
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`);
    console.log(`Wrote merch/catalog.json (${out.length} products) and merch/sitemap.xml`);
  }

  console.log("\nShelves:");
  for (const t of types) console.log(`  ${String(t.n).padStart(3)}  ${t.label}`);
  console.log("Lines:");
  for (const l of lines) console.log(`  ${String(l.n).padStart(3)}  ${l.label}`);
  if (process.env.SHOW_SHELVES) {
    for (const t of types) console.log(`\n[${t.label}]\n  ` + out.filter((p) => p.t === t.id).map((p) => p.n).join("\n  "));
  }
}

main().catch((e) => {
  // Never publish a broken or empty index: fail loudly, keep the last good file.
  console.error("Merch sync failed:", e.message);
  process.exit(1);
});
