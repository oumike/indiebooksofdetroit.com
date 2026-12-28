#!/usr/bin/env bash
#
# smoke-test.sh — probe a running site container.
#
#   scripts/smoke-test.sh http://127.0.0.1:8080              probe only
#   scripts/smoke-test.sh http://127.0.0.1:8080 IMAGE        also run `nginx -t` in IMAGE
#
# build.yml and release.yml both run this against the image they just built,
# and it is the local check after `docker compose ... up --build`. One script so
# the three can never drift apart.
set -euo pipefail

BASE="${1:?usage: smoke-test.sh BASE_URL [IMAGE]}"
IMAGE="${2:-}"
cd "$(dirname "$0")/.."

fail=0
check() { # check DESCRIPTION ACTUAL EXPECTED
  if [[ "$2" == "$3" ]]; then
    echo "ok   $1"
  else
    echo "FAIL $1: got '$2', expected '$3'"
    fail=1
  fi
}
status() { curl -sS -o /dev/null -w '%{http_code}' "$BASE$1"; }
location() { curl -sS -o /dev/null -w '%{redirect_url}' "$BASE$1" | sed "s#^$BASE##"; }

for _ in $(seq 1 30); do
  if curl -fsS "$BASE/" >/dev/null 2>&1; then break; fi
  sleep 1
done

if [[ -n "$IMAGE" ]]; then
  if docker run --rm --entrypoint nginx "$IMAGE" -t >/dev/null 2>&1; then
    echo "ok   nginx -t"
  else
    echo "FAIL nginx -t"
    docker run --rm --entrypoint nginx "$IMAGE" -t || true
    fail=1
  fi
fi

post='/2025/04/30/vons-book-shop/'
check "home page" "$(status /)" 200
check "a post" "$(status "$post")" 200
check "post without slash redirects" "$(status "${post%/}") $(location "${post%/}")" "301 $post"
check "/feed/ redirects to the RSS feed" "$(status /feed/) $(location /feed/)" "301 /rss.xml"
check "a category redirects home" "$(status /category/bookstores/) $(location /category/bookstores/)" "301 /"

# A real WordPress resized-photo URL, of the kind old Facebook posts link to.
read -r upload upload_post < <(jq -r '[.[] | select((.from | test("^/wp-content/uploads/.*-1024x[0-9]+\\.jpe?g$")) and (.to | test("^/[0-9]{4}/")))][0] | "\(.from) \(.to)"' src/data/wp-redirects.json)
check "an old upload ($upload) redirects to its post" "$(status "$upload") $(location "$upload")" "301 $upload_post"

check "a missing page is a 404" "$(status /nope/)" 404
if grep -q 'Independent Bookstores of Detroit' <<<"$(curl -sS "$BASE/nope/")"; then
  echo "ok   the 404 page is the site's own"
else
  echo "FAIL the 404 body is not the site's 404 page"
  fail=1
fi

asset=$(curl -fsS "$BASE/" | grep -oE '/_astro/[^"]+\.(css|webp|jpg)' | head -1 || true)
if [[ -z "$asset" ]]; then
  echo "FAIL the home page references no /_astro/ asset"
  fail=1
else
  check "an /_astro/ asset" "$(status "$asset")" 200
  cache=$(curl -sS -o /dev/null -D - "$BASE$asset" | tr -d '\r' | grep -i '^cache-control:' || true)
  check "/_astro/ assets are immutable" "$([[ "$cache" == *immutable* ]] && echo yes || echo "no ($cache)")" yes
fi

exit "$fail"
