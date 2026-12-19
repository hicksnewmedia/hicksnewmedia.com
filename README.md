# hicksnewmedia.com

The production website for HicksNewMedia. A static site hosted on Netlify,
with a handful of server functions and a Supabase database behind it.

Last rewritten December 2026. The original README was the May 2026 playbook
for moving the site from Manus to Netlify; that move is long finished, so it
was replaced with this description of how the site works today.

## How it is hosted

- **Netlify** serves the repository root as-is. There is no build step.
- **Every push to `main` deploys.** Pull requests get a deploy preview at
  `https://deploy-preview-<number>--hicksnewmedia.netlify.app`.
- **DNS lives at Pagely**, not Netlify. Nothing in this repo changes DNS.

## What each address serves

| Address | What it serves |
|---|---|
| `hicksnewmedia.com` | `index.html`, the network home page |
| `hicksnewmedia.com/book` | `book.html`, the Cal.com booking page |
| `hicksnewmedia.com/ask` | `ask.html`, the Ask James chatbot |
| `hicksnewmedia.com/shoptalk/` | SHOP TALK and THE RECEIPTS |
| `hicksnewmedia.com/tekcut/` | tek.CUT, with its privacy and terms pages |
| `hicksnewmedia.com/ethics`, `/disclosures`, `/privacy` | Transparency pages |
| `mediakit.hicksnewmedia.com` | `mediakit/`, the browser media kit |
| `merch.hicksnewmedia.com` | `merch/`, the merch store |
| `links.hicksnewmedia.com` and `/links` | Forward to `shelf.hicksnewmedia.com` |
| `/partners`, `/sponsor`, `/sponsors` | Forward to `hnm.live/partners` |

Retired, and not served from here: `booking.hicksnewmedia.com` (use `/book`)
and the old link hub, The Stack (replaced by The Shelf, which is its own repo).

## Routing: read this before touching redirects

The repo has both `_redirects` and `netlify.toml`. **`_redirects` wins.**
Subdomain routing lives there, so check it first when a redirect misbehaves.
Host rules sit at the top of `_redirects` and must stay above the path rules.

## Server functions (`netlify/functions/`)

| Function | What it does |
|---|---|
| `ask-james.js` | The Ask James chatbot. Also holds the description of the network the chatbot works from, so update it when the network changes. |
| `newsletter-subscribe.mjs` | Forwards a newsletter sign-up to Digital Collective. See below. |
| `merch-catalog.mjs` | Builds the merch store's shelves live from Fourthwall. |

## Newsletter sign-ups

The newsletter is Digital Collective, written and sent from
`digitalcollective.media`. The two forms on the home page do this:

1. Save a row to the Supabase table `newsletter_subscribers`. Command Center
   counts these rows.
2. Call `newsletter-subscribe.mjs`, which posts
   `{"email": "...", "page": "hicksnewmedia.com"}` to
   `https://digitalcollective.media/api/subscribe`. Digital Collective emails
   the confirm link.

Rules that must hold:

- The forward runs on the server. That endpoint sends no CORS headers, so a
  browser cannot call it.
- Never send a `company` field. It is the endpoint's bot trap.
- Never put an email address in a URL.
- If the forward fails, the row is still saved and the reader is sent to
  `https://digitalcollective.media/newsletter`.

## Merch store (`merch/`)

A single-page store on top of Fourthwall. Shelves come live from
`merch-catalog.mjs`; `merch/catalog.json` is the backup, refreshed by the
`Sync Merch` GitHub Action. Checkout happens on Fourthwall.

## YouTube numbers

The subscriber, view and video totals on the home page, the media kit and in
the chatbot prompt are refreshed by the `Sync Channel Stats` GitHub Action on
the 1st and 15th of each month. `scripts/sync-channel-stats.mjs` reads the
channel's public About page and rewrites each spot; `scripts/channel-stats.json`
remembers what the site currently shows. If you reword one of those lines by
hand, update its template in the script.

## Supabase (`supabase/`)

Project `hicksnewmedia`. Tables used by this site:

- `latest_videos`: the "From the Channel" cards, refreshed daily by the
  `update-videos` edge function.
- `live_status`: whether the channel is live right now, read by the live banner.
  Refreshed every 5 minutes by the `check-youtube-status` job and edge function
  (the function's source is deployed in Supabase, not kept in this repo).
- `partnership_inquiries`: the contact form.
- `newsletter_subscribers`: newsletter sign-ups (see above).
- The Ask James chatbot tables.

Migrations in `supabase/migrations/` are applied once and never re-run. A
change to the database is a new migration file.

## Brand

- Written **HicksNewMedia**, one word.
- Colors: paper `#F5F1EB`, ink `#0A0A0A`, signal orange `#F48022`.
- Voice: "No Hype. Just the Facts."

## Working on this repo

- Pull `main` before any edit. Other sessions and automations push to it.
- Stage files one at a time, never everything at once.
- Changes go through a pull request, checked on the deploy preview first.
