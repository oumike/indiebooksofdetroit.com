# indiebooksofdetroit.com on Astro, self-hosted on donut — design

Date: 2026-12-28
Status: draft, awaiting approval

## Intent

indiebooksofdetroit.com is a personal photo blog about independent bookstores
in and around Detroit (23 posts, 2017–2025). It runs on WordPress at A2 Hosting
(LiteSpeed, PHP 7.2). The owner hates WordPress and wants to host it himself on
**donut**, his home server, as a container, the same way he already runs
sumat.org, platy-aprs-web and camillia-mt-web. He's the only author, and he's
happy to write posts as Markdown in git with no CMS.

The Ghost theme in `theme/` (a dark port of Twenty Seventeen, Aug 2026) was an
earlier attempt at the same move. It isn't being used as Ghost. It's the visual
reference for the new site.

## Goals

- A static Astro site that looks like `theme/`: dark Twenty Seventeen look,
  big header image, post cards, an "About This Site" sidebar plus a tag cloud,
  and the photo lightbox.
- All 23 posts and their photos imported from WordPress, once.
- **Every existing post URL keeps working unchanged**: `/YYYY/MM/DD/slug/`.
- Old WordPress-only URLs redirect to something sensible:
  - `/category/<x>/` → home page
  - `/tag/<x>/` → `/tag/<x>/`
  - `/wp-content/uploads/...` → the matching imported image, or the post page
  - `/feed/` → `/rss.xml`
  - `/home/` (the only WP Page, which is empty) → `/`
- Each post is a real HTML page, so search engines and link previews
  (Open Graph title, description and first photo) work.
- RSS feed and sitemap.
- Writing a new post = add a folder with `index.md` + photos, commit, cut a
  release, then run `update-container.sh` on donut.
- Deployed exactly like sumat.org: a GitHub repo, `build.yml` (CI, no push),
  `release.yml` (multi-arch image to GHCR, `:latest` moved last), and
  `docker-compose.yml` + `update-container.sh` on donut.

## Non-goals

- No CMS, admin UI or database.
- No comments. WordPress has 0 comments, so the feature is dropped.
- No search, newsletter or analytics (can be added later).
- No redesign. Match the existing theme; small fixes are fine.

## Anti-goals (failure even if it "works")

- Breaking any post URL that's out in the wild.
- Rendering posts in the browser with client-side JS (it hurts SEO and link
  previews).
- Building or publishing images from anything other than a release (same rule
  as sumat.org: only `release.yml` writes to GHCR).
- The assistant touching DNS, email, the domain registration or the A2 account.
  The owner does all of the switchover.

## Facts found (2026-12-28)

| Thing | Value |
|---|---|
| Posts | 23 (22 in "Bookstores", 1 in "Bookfest"), 1 empty Page ("Home") |
| Permalinks | `/YYYY/MM/DD/slug/` |
| Tags | ~58 messy tags (`books`, `bookstores`, `bookstore`, store names…) |
| Comments | 0 |
| Media | 661 items, ≈400 MB, mostly 2560 px wide originals |
| Post body | Gutenberg HTML: paragraphs, links, `wp-block-gallery` image galleries |
| Featured image | set on 20 of 23 posts |
| Content API | `https://indiebooksofdetroit.com/wp-json/wp/v2/` works, no auth needed |
| donut | aarch64; Nginx Proxy Manager on 80/443; site containers on 10081/10082/10180; **10083 is free** |
| DNS | A2 Hosting nameservers, for this domain **and sumat.org** |
| Email | MX points at the A2 server; there is a real mailbox |
| Domain | registered through eNom (likely via A2 as reseller); **expires 2027-01-21** |

## Approaches considered

1. **Astro (chosen).** Built on Vite, so it uses the same npm and Docker
   pipeline as the owner's other three sites. Its templates are HTML-like, which
   makes the `.hbs` theme easy to port. It has built-in image optimization
   (`astro:assets`), and content collections for Markdown posts.
2. Hugo. A single binary, no Node, and very fast builds. Rejected: its template
   language is awkward, it shares nothing with the existing sites, and the speed
   doesn't matter at 23 posts.
3. Plain Vite plus a homemade Markdown script. Rejected: it would mean
   rebuilding pagination, RSS, sitemap and responsive images by hand.

(Ghost and WordPress were both ruled out: the owner doesn't want a CMS.)

## Design

### Repo

- Turn this directory (`/Volumes/T7Shield/Projects/indiebooksofdetroit.com`)
  into a git repo, with GitHub remote `oumike/indiebooksofdetroit.com` and image
  `ghcr.io/oumike/indiebooksofdetroit.com`.
- Keep `theme/` in the repo as a reference until the port is done, then delete
  it. `indiebooks.zip` and `.DS_Store` are gitignored.

### Content model

```
src/content/posts/<YYYY-MM-DD>-<slug>/
  index.md        # frontmatter + Markdown body
  *.jpg           # this post's photos
```

Frontmatter: `title`, `date`, `slug` (the original WP slug),
`category` (`bookstores` | `bookfest`), `tags[]`, `cover` (relative image path,
optional), `description` (optional; otherwise taken from the first paragraph),
`draft` (optional; drafts are skipped in production builds).

The URL is built from `date` + `slug`, giving `/YYYY/MM/DD/slug/`, so it
matches WordPress exactly.

Galleries are written as a plain Markdown image list wrapped in a `<div
class="gallery">` block, or with a small `<Gallery>` MDX component. The
builder picks whichever makes the lightbox simplest. A new post has to be
writable by hand without learning anything unusual.

### Import (one-time script, kept in `scripts/import-wp.mjs`)

- Pull posts, tags, categories and media from the WP REST API.
- Convert the Gutenberg HTML to Markdown (e.g. `turndown`). Rewrite galleries
  into the format above.
- Download each photo once, at its original size. **Shrink it to a maximum of
  2000 px on the long edge** (JPEG q≈85) before committing, which brings the
  repo to roughly 150 MB instead of 400 MB. Strip GPS EXIF data from the
  photos; keep orientation.
- Decode HTML entities in titles (`Bettie&#8217;s` → `Bettie’s`).
- Write a `redirects` map from every old `/wp-content/uploads/...` URL
  (including WP's `-1024x766` sized variants) to the new image URL or the post.
- After the import, review the output by hand; tag cleanup happens here
  (see below).

### Tags

Merge the obvious duplicates while importing (`books`, `bookstore`,
`bookstores` → `bookstores`; `books&mortar`/`booksandmortar` → one). Tag pages
go at `/tag/<tag>/`. The sidebar tag cloud shows the top 12, like the theme.
The builder proposes the merge table, and the owner can change it before it's
final.

### Pages

- `/` lists post cards, newest first, 10 per page, with `/page/2/`.
- `/YYYY/MM/DD/slug/` shows the post: header image = cover, body, gallery with
  lightbox, prev/next links, tags.
- `/tag/<tag>/` lists posts with that tag.
- `/404.html` (from `error.hbs`).
- `/rss.xml` and `/sitemap-index.xml`.
- Sidebar text comes from a single `src/site.config.ts` (title, description,
  sidebar title/text, nav links).

### Look

Port `theme/` to Astro components: `default.hbs` becomes the base layout, and
the partials become components. Reuse `screen.css`, the Libre Franklin fonts,
`header.jpg`, `lightbox.js` and `nav.js` almost as they are. Post images use
Astro `<Image>`/`<Picture>` for responsive `srcset` + WebP/AVIF.

### Container and deploy (copy of sumat.org)

- `Dockerfile`: a `node:22-alpine` build stage pinned to `$BUILDPLATFORM`
  (`npm ci && astro build`), then an `nginx:alpine` stage serving `dist/`, with
  a HEALTHCHECK.
- `nginx.conf`: **no SPA fallback**. Use `try_files $uri $uri/ =404`, the real
  `404.html`, the redirects from the import (generated into an included
  `redirects.conf` at build time), and long cache headers on hashed
  `/_astro/*` assets.
- `docker-compose.yml`: image
  `ghcr.io/oumike/indiebooksofdetroit.com:${INDIEBOOKS_WEB_TAG:-latest}`,
  container `indiebooks-web`, host port **10083** → 80. Plus
  `docker-compose.dev.yml` for local builds.
- `update-container.sh`: copied from sumat.org with names, env var and port
  changed.
- `.github/workflows/build.yml` and `release.yml`: copied from sumat.org and
  adjusted. Platforms `linux/amd64,linux/arm64`. The smoke test checks `/`,
  one known post URL, one redirect, and the 404.
- `npm run lint` (oxlint, as sumat.org uses).
- README with: how to write a post, how to release, and how to deploy
  (`ssh mike@donut '~/Projects/indiebooksofdetroit.com/update-container.sh'`).

Image builds will be slower than sumat.org's because of image optimization.
Keep the Astro image cache in the build stage and use the GHA cache. If builds
ever get slow, the fallback is to pre-generate image variants at import time.

### Switchover checklist (the owner does these; goes in the README)

Order matters. Nothing here gets done by the assistant.

1. **Renew or transfer the domain now.** It expires 2027-01-21. Make sure it
   isn't tied to the A2 account you're cancelling. Same check for sumat.org.
2. Set up the iCloud+ custom email domain. Add iCloud's verification TXT
   record at the *current* DNS host (A2), and copy the old mailbox over IMAP.
3. Release the site, run `update-container.sh` on donut, and test it at
   `http://donut:10083`.
4. Recreate every DNS record in No-IP for **both** domains:
   - indiebooksofdetroit.com: A/CNAME to home (same as sumat.org →
     `sumat.ddns.net`), iCloud MX + SPF + DKIM + TXT.
   - sumat.org: copy every existing record. It's already *registered* at
     No-IP and `www` points at `sumat.ddns.net`, but its nameservers are
     still A2's, so the zone has to move too.
5. In Nginx Proxy Manager, add a proxy host `indiebooksofdetroit.com` +
   `www` → `donut:10083`. Get the Let's Encrypt certificate once DNS points
   home.
6. Switch the nameservers at the registrar to No-IP. Wait, then check
   that the site, `www`, the redirects, email in and out, and sumat.org all
   work.
7. Keep a WordPress export plus the A2 backup somewhere safe, **then** cancel
   A2.

## Left to the builder

- Gallery syntax (Markdown + wrapper vs MDX component).
- The exact Astro integrations (`@astrojs/rss`, `@astrojs/sitemap`, MDX if
  used) and pinned versions.
- Matching CSS details while porting.
- How the redirects map is turned into nginx config.

## Calls made after the builder review (the owner may override)

- WP `date` equals `date_gmt` on all posts, so dates are UTC and URLs can't
  shift to a different day.
- The GitHub repo is **public**, like sumat.org, so donut can pull from GHCR
  without logging in.
- Other content the import has to handle:
  - one YouTube embed (kept as a plain iframe)
  - a few column and group blocks (flattened)
  - about 250 standalone images outside galleries (they go to the lightbox too)
  - the single nav item, an "Email" `mailto:` link, which stays and gets the
    new iCloud address
- `/wp-content/uploads/...` redirects must point to stable paths, not
  Astro-hashed ones. Either redirect to the post page, or also copy the
  original files to a stable path under `public/`.

## Open (owner's decision, not blocking the build)

- The final tag merge table (the builder proposes it; the owner confirms).
- Whether the "Bookfest" post gets its own section or is just a tag.
