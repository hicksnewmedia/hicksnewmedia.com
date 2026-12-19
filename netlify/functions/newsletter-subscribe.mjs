// ════════════════════════════════════════════════════════════════════════
// Newsletter sign-up forward — Netlify Function
// ════════════════════════════════════════════════════════════════════════
// The newsletter forms on hicksnewmedia.com post here. This function hands
// the address to Digital Collective, which owns the list and sends the
// confirmation email itself.
//
// Why it runs on the server: digitalcollective.media/api/subscribe sends no
// CORS headers, so a browser on hicksnewmedia.com cannot call it.
//
// What it sends:  {"email": "<address>", "page": "hicksnewmedia.com"}
// What it never sends: a "company" field. That is the endpoint's bot trap,
// and a sign-up that fills it is silently dropped.
//
// The row in the Supabase table newsletter_subscribers is still written by
// the page itself, before this is called, so Command Center's count does not
// depend on this function or on Digital Collective being up.
//
// No secrets and no stored data. The address arrives in the request body,
// goes out in a request body, and is never logged or put in a URL.
// ════════════════════════════════════════════════════════════════════════

const SUBSCRIBE_URL = "https://digitalcollective.media/api/subscribe";
const PAGE = "hicksnewmedia.com";
const TIMEOUT_MS = 8000;

// Only this site's own pages may use the forward.
const ALLOWED_ORIGIN = /^https:\/\/((www\.)?hicksnewmedia\.com|[a-z0-9-]+\.hicksnewmedia\.com|([a-z0-9-]+--)?hicksnewmedia\.netlify\.app)$/;
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

const json = (statusCode, body, origin) => ({
  statusCode,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...(origin ? { "Access-Control-Allow-Origin": origin, Vary: "Origin" } : {}),
  },
  body: JSON.stringify(body),
});

export const handler = async (event) => {
  const origin = event.headers?.origin || event.headers?.Origin || "";
  const allowed = ALLOWED_ORIGIN.test(origin) || LOCAL_ORIGIN.test(origin);

  if (event.httpMethod === "OPTIONS") {
    return {
      statusCode: allowed ? 204 : 403,
      headers: allowed
        ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", Vary: "Origin" }
        : {},
      body: "",
    };
  }
  if (event.httpMethod !== "POST") return json(405, { ok: false, error: "POST only" });
  if (!allowed) return json(403, { ok: false, error: "not allowed from this origin" });

  let email = "";
  try {
    const raw = event.isBase64Encoded ? Buffer.from(event.body || "", "base64").toString("utf8") : event.body || "";
    if (raw.length > 2000) return json(413, { ok: false, error: "too large" }, origin);
    email = String(JSON.parse(raw).email || "").trim();
  } catch {
    return json(400, { ok: false, error: "send JSON with an email" }, origin);
  }
  if (email.length > 254 || !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email)) {
    return json(400, { ok: false, error: "that email address does not look right" }, origin);
  }

  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(SUBSCRIBE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", "User-Agent": "hicksnewmedia.com newsletter forward" },
      body: JSON.stringify({ email, page: PAGE }),
      signal: ctl.signal,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data || data.ok !== true) {
      console.error("[newsletter-subscribe] Digital Collective answered", res.status);
      return json(502, { ok: false, error: "sign-up service unavailable" }, origin);
    }
    return json(200, { ok: true, confirm: data.confirm === true }, origin);
  } catch (err) {
    console.error("[newsletter-subscribe] forward failed:", err.name);
    return json(502, { ok: false, error: "sign-up service unavailable" }, origin);
  } finally {
    clearTimeout(timer);
  }
};
