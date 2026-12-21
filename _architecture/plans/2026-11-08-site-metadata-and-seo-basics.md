# Site metadata and SEO basics

Session: 08-11-2026 18:35. Status: ready.

## Context

Google lists `www.jookoi.com` as "Home · JooKoi" with a snippet pulled from launcher table rows. Cause: no page ships a `<meta name="description">`, so Google builds the snippet from body text.

State found on 08-11-2026:

- `src/index.html` has only charset, viewport, icons and a placeholder `<title>JookoiFrontpage</title>`.
- `PageTitleStrategy` sets `<page> · JooKoi` per route. Nothing in `src/` injects `Meta`.
- Every library folder and document route has `title: 'Library'`, so all ~20 library pages share one title.
- No `robots.txt`, no `sitemap.xml`, no canonical link, no Open Graph tags.
- One bundle is served from two origins: `https://jookoi.com` (nginx, `deploy:jookoi`) and the GitHub Pages copy under `/JooKoi-frontpage-to-the-open-web/`. Search engines see duplicate content with no signal which one is the original.

Pages are prerendered (`outputMode: static`), so tags set during prerender land in the static HTML that crawlers and link previews read. That makes the router-driven approach below enough: no server-side work.

## Deliverables

1. **Canonical origin constant.** One `SITE_ORIGIN = 'https://jookoi.com'` in `app-shell/`. Used by the canonical link, `og:url` and the sitemap.
2. **Page metadata strategy.** Extend `PageTitleStrategy` into `PageMetadataStrategy` (still provided as `TitleStrategy`, since the router already calls it on every navigation and during prerender). Per navigation it sets:
   - `<title>`: route title, home becomes `JooKoi · Front page to the open web` instead of `Home · JooKoi`.
   - `<meta name="description">`: route `data.description`, falling back to the site description.
   - `<link rel="canonical">`: `SITE_ORIGIN` + router path, no query string.
   - Open Graph: `og:title`, `og:description`, `og:url`, `og:type` (`website`), `og:site_name`, `og:image`.
   - `twitter:card` = `summary_large_image`.
   - `<meta name="robots" content="noindex">` on the not-found route and `/search` (query result pages are thin and unbounded).
3. **Descriptions on routes.** `data.description` on home, search, about, tools and each tool, library root, calendar-sync pages. Copy drafted by the agent, reviewed by the owner.
4. **Library titles and descriptions from content.** `library.routes.ts` takes each document's title and `summary` from `library-index.generated.ts` into route `title` and `data.description`. Empty summaries fall back to the folder's summary, then the site description.
5. **`index.html` defaults.** Real fallback `<title>JooKoi</title>`, site description, `theme-color`. Covers the client-only routes (`learn/:topic`).
6. **`public/robots.txt`.** Allow all, `Sitemap: https://jookoi.com/sitemap.xml`.
7. **Sitemap generator.** `scripts/build-sitemap.mjs`, chained after the Angular build in `pnpm run build`. Walks `dist/jookoi-frontpage/browser/**/index.html`, skips the 404 page and redirect stubs, writes `sitemap.xml` with `SITE_ORIGIN` URLs. Built from output, so it can never list a page that was not prerendered.
8. **Social preview image.** `public/og-image.png`, 1200×630, site name and tagline on the retro theme. One image for every page.
9. **WebSite structured data on home.** JSON-LD `{ "@type": "WebSite", "name": "JooKoi", "url": SITE_ORIGIN }`. Google uses it for the site name shown above the result.

10. **nginx host redirect (agent, over SSH).** Checked 08-11-2026: `http://` already 301s to `https://` on both hosts, but `https://www.jookoi.com` and `https://jookoi.com` both answer 200 with the same content. Add a 301 from `www` to the apex, keeping path and query. Touch only the jookoi.com server block, `nginx -t` before reload.

Owner step after deploy: **Google Search Console.** Verify `jookoi.com` as a domain property (DNS TXT record), submit the sitemap, request reindex of `/`.

Verification: view source of prerendered pages is a CI concern, so in the agent loop check the live dev server DOM for the tags on home, one library doc, one tool page and a bad URL. After deploy, check one URL with Search Console's URL inspection and a link preview in a chat app.

Out of scope: per-page OG images, web app manifest, hreflang, analytics changes.

## Calls made

- **Canonical host: `https://jookoi.com` (apex), `www` redirects to it.** Owner left it to common practice. Apex matches `deploy:jookoi` and the Plausible hostname check, and the shorter URL is what people type.
- **Site framing.** A personal front page: one person's directory of sites, tools, notes and small utilities, public because it may help others. Not a general launcher. Copy should say whose it is and that it is a mix.
- **OG image:** agent builds a plain card from the existing logo and theme tokens.
- **Site description** (fallback and home): "My front page to the open web: a personal mix of hand-picked sites, small tools and notes. Built for one person, shared in case it helps someone else." First person, no owner name in search results. Per-page descriptions follow the same voice.

## Fold-out

- `ARCHITECTURE.md` hosting section: canonical origin is `jookoi.com`, GitHub Pages copy points its canonical there, sitemap built from prerender output.
- `src/app/app-shell/CONTEXT.md`: route `data.description` convention and the metadata strategy.

## Implementation deviations
