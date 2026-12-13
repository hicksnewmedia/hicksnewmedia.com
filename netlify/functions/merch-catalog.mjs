// ════════════════════════════════════════════════════════════════════════
// Merch catalog — Netlify Function
// ════════════════════════════════════════════════════════════════════════
// The merch store's shelves, built live from the Fourthwall shop.
//
// Why this exists: the store used to read merch/catalog.json, which a GitHub
// schedule rebuilt "every 6 hours". GitHub runs schedules late (often once a
// day), so new products could take a day to show up. This function builds the
// same index on request instead.
//
// How it stays fast: Netlify's CDN keeps the answer for 60 seconds. For two
// minutes after that it still hands out that copy while it fetches a new one
// in the background. Anything older is thrown away and rebuilt on the spot
// (1 to 4 seconds), so the store is never more than about 3 minutes behind
// the shop. A longer "serve the old copy" window was tried and rejected: on a
// quiet night the first visitor got shelves that were hours old.
//
// If Fourthwall is down this returns an error and the store page falls back to
// merch/catalog.json (the backup the GitHub schedule still writes).
//
// No secrets: it only uses the shop's public storefront token.
// ════════════════════════════════════════════════════════════════════════
import { buildCatalog } from "../../scripts/merch-core.mjs";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};

export const handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: CORS, body: "" };
  if (event.httpMethod !== "GET") return { statusCode: 405, headers: CORS, body: "GET only" };
  try {
    const catalog = await buildCatalog();
    if (!catalog.products.length) throw new Error("no public products");
    return {
      statusCode: 200,
      headers: {
        ...CORS,
        "Content-Type": "application/json; charset=utf-8",
        // Browsers always re-check. The CDN holds it 60s, then for 120s more
        // serves that copy while it refreshes. Older than that: rebuild first.
        "Cache-Control": "public, max-age=0, must-revalidate",
        "Netlify-CDN-Cache-Control": "public, durable, s-maxage=60, stale-while-revalidate=120",
      },
      body: JSON.stringify(catalog),
    };
  } catch (err) {
    console.error("[merch-catalog]", err.message);
    return {
      statusCode: 502,
      headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" },
      body: JSON.stringify({ error: "catalog unavailable" }),
    };
  }
};
