# Independent Bookstores of Detroit

The source for [indiebooksofdetroit.com](https://indiebooksofdetroit.com): a
photo blog about independent bookstores in and around Detroit.

It is a static [Astro](https://astro.build) site. There is no CMS and no
database: each post is a folder of Markdown and photos, Astro turns them into
plain HTML, and nginx serves the result from a container on donut.

Needs Node 22 (`node:22-alpine` in the Dockerfile and `node-version: '22'` in
both workflows; keep all three in step).

```bash
npm install
npm run dev          # http://localhost:4321, with drafts and live reload
npm test             # unit tests
npm run build        # build/redirects.map, then dist/
npm run test:dist    # checks the built dist/ (run after npm run build)
npm run lint
```

## Writing a post

The quick way: fill in [`docs/new-entry-template.md`](docs/new-entry-template.md)
and hand it over with the photos to have it turned into a post.

Or by hand: make a folder under `src/content/posts/` named `<YYYY-MM-DD>-<slug>`, holding
`index.md` and the photos:

```
src/content/posts/2027-02-14-some-bookshop/
  index.md
  storefront.jpg
  shelves.jpg
  owner.jpg
```

`index.md` starts with frontmatter:

```markdown
---
title: "Some Bookshop"
date: 2027-02-14T15:00:00Z
slug: "some-bookshop"
category: bookstores
tags: ["bookstores", "detroit", "michigan"]
cover: "./storefront.jpg"
description: "One sentence for the home page card, RSS and link previews."
draft: true
---

A paragraph or two about the shop. Ordinary Markdown: **bold**, *italic*,
[links](https://example.com).

![](./owner.jpg)
*A caption goes on the line straight after the photo.*

<div class="gallery">

![](./shelves.jpg)

![](./storefront.jpg)
*Captions work in galleries too.*

</div>
```

| Field | |
|---|---|
| `title` | The post title. |
| `date` | Publish time, in UTC. The URL's date comes from it: `/YYYY/MM/DD/<slug>/`. |
| `slug` | The last part of the URL. Never change it once published; links break. |
| `category` | `bookstores` or `bookfest`. |
| `tags` | Optional. Each tag gets a page at `/tag/<tag>/`; the 12 most used show in the sidebar. Reuse existing tags where you can (`bookstores`, `michigan`, `detroit`, …). |
| `cover` | Optional. The big header photo on the post, and the photo on its home page card. Without one, the post has no header and link previews use its first photo. |
| `description` | Optional. Without one, the first paragraph is used. |
| `draft` | Optional. `true` shows the post in `npm run dev` only; production builds skip it. Delete the line (or set `false`) to publish. |

A gallery is a `<div class="gallery">` with one photo per paragraph; the blank
lines inside it matter. Every photo in a post opens in the lightbox (arrows and
Esc work), unless it is a link to somewhere else.

Photos: JPEGs straight off the camera are fine, but shrink them first (2000 px
on the long edge is plenty) and strip location data. Astro makes the smaller
sizes and WebP copies at build time.

Then `npm run dev` to look at it, and commit. Publishing it is a release.

## Releasing

Releases are cut by hand from the Actions tab: **Release**
(`.github/workflows/release.yml`). Enter the version (blank bumps the patch of
the latest tag, or seeds `1.0.0`). It lints, tests and builds the site, builds
and smoke-tests the image, then pushes it to
`ghcr.io/oumike/indiebooksofdetroit.com` for `linux/amd64` and `linux/arm64`,
tags the commit, creates the GitHub Release, and moves `:latest` last. Tick
**dry_run** to stop after the smoke test.

**Build** (`.github/workflows/build.yml`) runs on every push and PR to `main`:
lint, unit tests, site build, built-site tests, shellcheck, compose validation,
and an image smoke test. It never publishes anything.

The smoke test is `scripts/smoke-test.sh`. Both workflows run it, and you can
run it against any running copy:

```bash
scripts/smoke-test.sh http://127.0.0.1:10083 indiebooks-web:local
```

## Deploying

After a release:

```bash
ssh mike@donut '~/Projects/indiebooksofdetroit.com/update-container.sh'
```

The container (`indiebooks-web`) serves on donut's host port `10083`;
override with `HOST_PORT=9090`. Nginx Proxy Manager on donut proxies
`indiebooksofdetroit.com` and `www` to it.

On donut, with the repo checked out:

```bash
./update-container.sh                 # pull :latest and recreate
./update-container.sh --tag 1.0.1     # roll back to an exact version
./update-container.sh --git-pull      # git pull first (compose/script changes)
./update-container.sh --build         # build locally instead of pulling
```

First time on donut:

```bash
ssh mike@donut
cd ~/Projects
git clone https://github.com/oumike/indiebooksofdetroit.com.git
cd indiebooksofdetroit.com
./update-container.sh
```

`nginx.conf` and the redirect map are baked into the image: changing them means
a commit and a release, not an edit on donut.

### Building the image yourself

`docker-compose.yml` is pull-only. Local builds use an overlay that tags the
result `indiebooks-web:local`, so a local build can never overwrite the
published image:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build -d
scripts/smoke-test.sh http://127.0.0.1:10083 indiebooks-web:local
docker compose -f docker-compose.yml -f docker-compose.dev.yml down
```

The Dockerfile uses `--platform=$BUILDPLATFORM`, so local builds need BuildKit
(the `docker-buildx-plugin` package).

## Old WordPress URLs

Post URLs are the same as WordPress's. Everything else the old site served (the
photo files under `/wp-content/uploads/`, including WordPress's resized
`-1024x768` and `-scaled` copies, attachment pages, `/feed/`, per-post feeds,
renamed tags) is in `src/data/wp-redirects.json`. `npm run build` turns that
into `build/redirects.map`, which nginx uses to answer each with a 301 to the
post that shows that photo (or the page that replaced it). `/category/...` and
the old date archives (`/2025/`, `/2025/04/`, `/2025/04/30/`) go to the home
page.

## The WordPress importer (initial migration only)

`scripts/import-wp.mjs` pulled the posts, tags and photos from the old site's
REST API. **Re-running it wipes and rewrites `src/content/posts/` and
`src/data/wp-redirects.json`**, losing every post written or edited since. It
needs the old WordPress site to still be up. It is kept as a record of how the
content got here, not as a tool to run again.

```bash
node scripts/import-wp.mjs     # downloads are cached in build/wp-cache/
```

## Switchover checklist

The owner does these. Before starting, set the real email address in the
`Email` nav link in `src/site.config.ts` (it is a `mailto:` TODO right now).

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

## Copyright

Copyright © 2017–2026 Michael A. Cojocari. All rights reserved. The repo is
public to read, not to reuse: see [`LICENSE`](LICENSE). The site footer carries
the same notice (holder and start year are in `src/site.config.ts`).
