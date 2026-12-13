# eda-consulting

Push to Prod Studio is Eda Akturk’s standalone consulting website, based on the approved consulting preview. This is separate from the personal site at [edatweets.com](https://www.edatweets.com); deploying this project must not replace or change that site.

## Local development

Use Node.js 26 and Python 3. No npm dependencies are required.

```sh
npm run dev -- --port 3001
```

The development server builds the static pages, serves the contact API and disables caching. After editing content, run `npm run build`. Restart the development server after changing the contact API or service names so the server reloads its validation rules.

```sh
npm run build
npm test
```

## Editing

- `content/home.html`: homepage introduction, featured testimonials, About and contact prompt. Old Experience links point to About.
- `content/services.mjs`: homepage service summaries, service cards, enquiry options and FAQ.
- `content/work-with-me.html`: services page, recommendations and contact form.
- `content/gallery.mjs`: selected projects and proof links.
- `content/release-brief.html`, `release-brief.css` and `release-brief.js`: the Release Brief tool under Projects → Tools.
- `content/writing-posts.json` and `content/writing.mjs`: Writing archive and selected posts.
- `content/site.mjs`: route metadata and canonical origin.
- `content/seo.mjs`: linked identity/service/FAQ data and the generated `llms.txt` reading guide.
- `content/layout.html`: shared header, footer and page template.
- `styles.css`, `header.css`, `about.css`, `work.css` and `enquiry.css`: shared and scoped styles.

Commit the generated HTML after rebuilding. Keep the existing artwork and supplied copy unless a change is requested. Asset credits and licenses are retained in `ASSET-SOURCES.md`, `LICENSE` and the font license files.

## Search and AI reading

The build generates route-specific metadata, canonical URLs, linked Schema.org data, `robots.txt`, `sitemap.xml` and `llms.txt`. Service and FAQ markup reuse the visible service cards and answers; the studio is the service provider and Eda is its founder. Push to Prod Studio is an `Organization`, separately linked to Eda’s `Person` identity; no physical location is claimed. The shared layout links to the small `llms.txt` guide, which reuses existing page descriptions, services and profile links. This is an optional reading aid, not a Google requirement or a guarantee of indexing, rankings, rich results or AI citations. Public pages are static HTML and the general robots rule allows search crawlers; no JavaScript is required to read the page content or FAQ answers.

## Separate deployment

This repository is connected to the separate [Vercel project `eda-consulting`](https://vercel.com/edakturk14s-projects/eda-consulting), using the `main` branch of `edakturk14/eda-consulting`. Its intended domain is `www.edaakturk.com`, with `edaakturk.com` redirecting there. Keep `edatweets.com`, `www.edatweets.com`, `eda-akturk.com` and the personal website’s existing Vercel project unchanged.

Use `npm run build` as the build command and the repository root as the static output. The Node function in `api/contact.mjs` handles `/api/contact` on Vercel. The `origin` in `content/site.mjs` is `https://www.edaakturk.com`; canonical tags, sitemap, robots.txt and sharing metadata follow that single origin. Production-only analytics also loads on `https://pushtoprod.studio`. Configure and verify the new deployment before moving the two consulting-domain hostnames; no other domain or DNS record needs to move.

## Contact form

The form requires name, email, company and message. Service and timeline are optional. The fixed temporary recipient is `edakturk96@gmail.com`. Public email links use `eda@pushtoprod.studio`.

Configure server-only environment variables on this website’s **new** hosting project:

| Variable | Purpose |
| --- | --- |
| `RESEND_API_KEY` | Resend sending key; never commit it or expose it in browser code. |
| `RESEND_FROM_EMAIL` | Explicit sender required in Production; currently `Eda Akturk website <onboarding@resend.dev>` for the approved temporary recipient. |

The `onboarding@resend.dev` test sender can send only to the Resend account owner, the approved temporary recipient above. Production must configure it explicitly; the automatic fallback is local/preview only. Replacing it with a sender on an independently verified Resend domain remains a later action. No mail-related DNS change is part of this setup, and no real email is sent by the automated test suite.

The UI shows success only after provider acceptance. Honeypot validation, bounded requests, idempotency and a best-effort limit of five valid attempts per client IP per 15 minutes protect the endpoint. The rate limit is per warm function instance, not a distributed quota. No Cloudflare or Turnstile setup is required.
