# --- Build stage ---
#
# --platform=$BUILDPLATFORM pins this stage to the machine doing the building,
# not the machine being built for. That is what makes a multi-arch image cheap
# here: `npm ci` and `astro build` (including all the photo resizing) run once,
# natively on the runner, instead of once per target under QEMU — and their
# output is static HTML, CSS and images, identical whatever the target
# architecture.
#
# Only the serve stage below is materialised per architecture, and it has no RUN
# at all (three COPYs and a HEALTHCHECK), so nothing is ever emulated.
FROM --platform=$BUILDPLATFORM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

# Named paths rather than `COPY . .`, so a host node_modules, dist or build can
# never leak into the build and shadow what `npm ci` just installed.
COPY astro.config.mjs tsconfig.json ./
COPY public ./public
COPY scripts ./scripts
COPY src ./src

# `npm run build` writes build/redirects.map (gen-nginx-map) and then dist/.
# The cache mount keeps Astro's resized photos between local builds, which is
# most of the build time. It is empty on a fresh CI runner, and that is fine.
RUN --mount=type=cache,target=/app/node_modules/.astro npm run build

# --- Serve stage ---
FROM nginx:1.27-alpine

# Plain http; TLS is terminated at the reverse proxy in front of this.
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/build/redirects.map /etc/nginx/redirects.map
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
