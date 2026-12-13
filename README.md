# eda-consulting

The website for [Push to Prod Studio](https://pushtoprod.studio/). Eda’s personal site has its own deployment.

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

The build generates route-specific metadata, canonical URLs, linked Schema.org data, `robots.txt`, `sitemap.xml` and `llms.txt`. Service and FAQ markup reuse the visible service cards and answers; the studio is the service provider and Eda is its founder. The shared layout links to the small `llms.txt` guide, which reuses existing page descriptions, services and profile links. This is an optional reading aid, not a Google requirement or a guarantee of indexing, rankings, rich results or AI citations. Public pages are static HTML and the general robots rule allows search crawlers; no JavaScript is required to read the page content or FAQ answers.

## Separate deployment

The [Vercel project `eda-consulting`](https://vercel.com/edakturk14s-projects/eda-consulting) deploys `main` from `edakturk14/eda-consulting` to `pushtoprod.studio`. Keep `edaakturk.com` and `www.edaakturk.com` on the personal site’s Vercel project.

Use `npm run build` as the build command and the repository root as the static output. The Node function in `api/contact.mjs` handles `/api/contact` on Vercel. The `origin` in `content/site.mjs` sets the studio’s canonical URLs, sharing metadata, sitemap, crawler guides and docs checker URL. Analytics loads only when the browser’s origin matches the canonical URL’s origin.

## Contact form

The form sends enquiries to `hello@pushtoprod.studio` and sets Reply-To to the visitor’s email address. The recipient, footer, FAQ and direct email link all use `studio.email` in `content/site.mjs`. Name, email, company and message are required. Service and timeline are optional.

Configure both server-only variables in each environment that sends mail.

| Variable | Purpose |
| --- | --- |
| `RESEND_API_KEY` | Use a sending key with access to the verified domain. Keep it out of the repository and browser code. |
| `RESEND_FROM_EMAIL` | Use `Push to Prod Studio <forms@notify.pushtoprod.studio>` in production. |

Deploy again after changing Vercel environment variables. Without both settings, the form directs visitors to the email link. The automated tests use a mock Resend client and send no email.

After Resend accepts the studio notification, the form sends a separate plain-text confirmation to the visitor. Replies to the confirmation go to the studio. Visitor confirmations contain no submitted text or links. Each email has its own idempotency key. If confirmation fails, the page still acknowledges the enquiry so the visitor knows they don’t need to submit it again.

Each warm function instance allows five attempts per IP and three distinct confirmations per recipient in 15 minutes. The recipient limit and the checks for the studio and sender addresses skip only the confirmation. Provider acceptance does not guarantee inbox placement. For delivery issues, check the individual message events in Resend and the contact endpoint in Vercel. Failure logs omit form data and credentials.
