/* Mobile menu toggle, matching Twenty Seventeen's toggled-on behaviour. */
(function () {
    var nav = document.querySelector('.main-navigation');
    if (!nav) { return; }

    var toggle = nav.querySelector('.menu-toggle');
    if (!toggle) { return; }

    toggle.addEventListener('click', function () {
        var open = nav.classList.toggle('toggled-on');
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
})();
