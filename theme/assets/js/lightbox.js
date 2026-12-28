/*
 * Content image lightbox.
 *
 * The WordPress galleries linked every photo to its full-size upload, so a
 * click gave you the high-resolution version. This keeps that promise but
 * enlarges in place instead of leaving the page.
 *
 * Ghost serves resized copies from /content/images/size/wNNN/..., so the
 * original is always reachable by dropping that one path segment. Posts that
 * came across as raw WordPress markup still carry their <a href="...-scaled.jpg">
 * wrappers; those hrefs are used directly and the navigation is suppressed.
 */
(function () {
    var IMAGE_URL = /\.(jpe?g|png|gif|webp|avif)(\?.*)?$/i;
    var GHOST_SIZE = /\/size\/w\d+(?:h\d+)?\//;

    var images = [].slice.call(
        document.querySelectorAll('article.post .entry-content img')
    );

    var items = [];

    images.forEach(function (img) {
        // Bookmark cards are links to other sites, not photographs.
        if (img.closest('.kg-bookmark-card')) { return; }

        var anchor = img.closest('a');
        if (anchor && !IMAGE_URL.test(anchor.getAttribute('href') || '')) {
            return; // A genuine link -- leave it doing its job.
        }

        items.push({
            img: img,
            anchor: anchor,
            full: anchor ? anchor.href : fullSizeFor(img),
            caption: captionFor(img)
        });

        img.classList.add('is-zoomable');
        if (anchor) { anchor.classList.add('is-zoomable-link'); }
    });

    if (!items.length) { return; }

    /* ----------------------------------------------------------------
     * Source selection
     * ------------------------------------------------------------- */

    function fullSizeFor(img) {
        // Ghost's cards put the unresized upload in src and only the derived
        // widths in srcset, so src is the one to want. Going through srcset
        // instead would ask for a /size/wNNNN/ copy that Ghost has to generate
        // and cache to disk for no gain -- it never upscales past the original.
        var attr = img.getAttribute('src');
        var src = attr ? new URL(attr, document.baseURI).href : (img.currentSrc || img.src);

        if (GHOST_SIZE.test(src)) {
            return src.replace(GHOST_SIZE, '/');
        }

        if (src.indexOf('/content/images/') !== -1) {
            return src;
        }

        return largestInSrcset(img.getAttribute('srcset')) || src;
    }

    function largestInSrcset(srcset) {
        if (!srcset) { return null; }

        var best = null;
        var bestWidth = 0;

        srcset.split(',').forEach(function (candidate) {
            var parts = candidate.trim().split(/\s+/);
            if (!parts[0]) { return; }

            var width = parseInt(parts[1], 10) || 0;
            if (width >= bestWidth) {
                bestWidth = width;
                best = parts[0];
            }
        });

        return best;
    }

    function captionFor(img) {
        var figure = img.closest('figure');
        var caption = figure && figure.querySelector('figcaption');

        if (caption && caption.textContent.trim()) {
            return caption.textContent.trim();
        }

        return img.getAttribute('alt') || '';
    }

    /* ----------------------------------------------------------------
     * Overlay
     * ------------------------------------------------------------- */

    var box, boxImage, boxCaption, boxCounter, boxPrev, boxNext, boxClose;
    var current = -1;
    var lastFocused = null;
    var loaded = {};

    function build() {
        box = document.createElement('div');
        box.className = 'lightbox';
        box.setAttribute('role', 'dialog');
        box.setAttribute('aria-modal', 'true');
        box.setAttribute('aria-label', 'Image viewer');
        box.tabIndex = -1;
        box.hidden = true;

        box.innerHTML =
            '<button class="lightbox-close" type="button" aria-label="Close">' +
                '<span aria-hidden="true">&times;</span></button>' +
            '<button class="lightbox-nav lightbox-prev" type="button" aria-label="Previous image">' +
                '<span aria-hidden="true">&#8249;</span></button>' +
            '<button class="lightbox-nav lightbox-next" type="button" aria-label="Next image">' +
                '<span aria-hidden="true">&#8250;</span></button>' +
            '<figure class="lightbox-figure">' +
                '<img class="lightbox-image" alt="">' +
                '<figcaption class="lightbox-caption"></figcaption>' +
            '</figure>' +
            '<p class="lightbox-counter" aria-hidden="true"></p>';

        boxImage = box.querySelector('.lightbox-image');
        boxCaption = box.querySelector('.lightbox-caption');
        boxCounter = box.querySelector('.lightbox-counter');
        boxPrev = box.querySelector('.lightbox-prev');
        boxNext = box.querySelector('.lightbox-next');
        boxClose = box.querySelector('.lightbox-close');

        boxClose.addEventListener('click', close);
        boxPrev.addEventListener('click', function () { show(current - 1); });
        boxNext.addEventListener('click', function () { show(current + 1); });

        // Anywhere outside the photo itself dismisses, as a lightbox should.
        box.addEventListener('click', function (event) {
            if (event.target !== boxImage && !event.target.closest('button')) {
                close();
            }
        });

        var single = items.length < 2;
        boxPrev.hidden = single;
        boxNext.hidden = single;
        boxCounter.hidden = single;

        document.body.appendChild(box);
    }

    function show(index) {
        current = (index + items.length) % items.length;

        var item = items[current];
        var thumb = item.img.currentSrc || item.img.src;

        boxImage.alt = item.img.getAttribute('alt') || '';
        boxCaption.textContent = item.caption;
        boxCaption.hidden = !item.caption;
        boxCounter.textContent = (current + 1) + ' / ' + items.length;

        if (loaded[item.full]) {
            box.classList.remove('is-loading');
            boxImage.src = item.full;
            return;
        }

        // Show the already-cached page copy immediately, then swap in the
        // full-resolution file so the click never feels like a dead moment.
        boxImage.src = thumb;
        box.classList.add('is-loading');

        var full = new Image();
        var pending = item.full;

        full.onload = function () {
            loaded[pending] = true;
            if (items[current].full !== pending) { return; }
            boxImage.src = pending;
            box.classList.remove('is-loading');
        };

        full.onerror = function () {
            if (items[current].full !== pending) { return; }
            box.classList.remove('is-loading');
        };

        full.src = pending;
    }

    function open(index, trigger) {
        if (!box) { build(); }

        lastFocused = trigger || document.activeElement;
        box.hidden = false;
        document.body.classList.add('has-lightbox-open');

        show(index);

        // Focus the dialog rather than a control, so screen readers announce
        // it and a mouse click does not leave a focus ring on the X.
        box.focus();

        // Let the element paint hidden-side first so the fade actually runs.
        requestAnimationFrame(function () {
            box.classList.add('is-open');
        });
    }

    function close() {
        if (!box || box.hidden) { return; }

        box.classList.remove('is-open');
        document.body.classList.remove('has-lightbox-open');

        window.setTimeout(function () {
            box.hidden = true;
            boxImage.removeAttribute('src');
        }, 200);

        if (lastFocused && lastFocused.focus) {
            lastFocused.focus();
        }
        current = -1;
    }

    /* ----------------------------------------------------------------
     * Wiring
     * ------------------------------------------------------------- */

    items.forEach(function (item, index) {
        var target = item.anchor || item.img;

        target.addEventListener('click', function (event) {
            // Leave modified clicks alone -- open in a new tab still works.
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
                return;
            }
            event.preventDefault();
            open(index, target);
        });
    });

    document.addEventListener('keydown', function (event) {
        if (!box || box.hidden) { return; }

        if (event.key === 'Escape') {
            close();
        } else if (event.key === 'ArrowLeft' && items.length > 1) {
            show(current - 1);
        } else if (event.key === 'ArrowRight' && items.length > 1) {
            show(current + 1);
        } else if (event.key === 'Tab') {
            // Keep focus inside the dialog.
            var focusable = [boxClose, boxPrev, boxNext].filter(function (el) {
                return !el.hidden;
            });
            var first = focusable[0];
            var last = focusable[focusable.length - 1];
            var here = document.activeElement;

            if (event.shiftKey && (here === first || here === box)) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && (here === last || here === box)) {
                event.preventDefault();
                first.focus();
            }
        }
    });
})();
