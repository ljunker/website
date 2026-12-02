(function () {
    var root = document.documentElement;
    var button = document.getElementById('theme-toggle');

    function effectiveTheme() {
        var set = root.dataset.theme;
        if (set === 'light' || set === 'dark') return set;
        var dark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
        return dark ? 'dark' : 'light';
    }

    function sync() {
        if (!button) return;
        var dark = effectiveTheme() === 'dark';
        button.setAttribute('aria-pressed', dark ? 'true' : 'false');
        button.setAttribute('aria-label', dark ? 'Zum hellen Design wechseln' : 'Zum dunklen Design wechseln');
    }

    if (button) {
        button.addEventListener('click', function () {
            var next = effectiveTheme() === 'dark' ? 'light' : 'dark';
            root.dataset.theme = next;
            try { localStorage.setItem('theme', next); } catch (err) {}
            sync();
        });
        sync();
        if (window.matchMedia) {
            var mq = window.matchMedia('(prefers-color-scheme: dark)');
            if (mq.addEventListener) mq.addEventListener('change', sync);
        }
    }

    // Mobile-Menue (Schublade): Button, Esc, Backdrop, Fokus
    var shell = document.getElementById('nav-shell');
    var menuButton = shell && shell.querySelector('.nav-toggle-button');
    var menuNav = document.getElementById('top-nav');

    if (shell && menuButton && menuNav) {
        var desktop = window.matchMedia ? window.matchMedia('(min-width: 721px)') : null;

        var isOpen = function () {
            return shell.classList.contains('is-open');
        };

        var setOpen = function (open, restoreFocus) {
            shell.classList.toggle('is-open', open);
            menuButton.setAttribute('aria-expanded', open ? 'true' : 'false');
            if (open) {
                var first = menuNav.querySelector('a');
                if (first) first.focus();
            } else if (restoreFocus) {
                menuButton.focus();
            }
        };

        menuButton.addEventListener('click', function () {
            setOpen(!isOpen(), false);
        });

        shell.querySelector('.nav-backdrop').addEventListener('click', function () {
            setOpen(false, false);
        });

        menuNav.addEventListener('click', function (e) {
            if (e.target.closest && e.target.closest('a')) setOpen(false, false);
        });

        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && isOpen()) setOpen(false, true);
        });

        // Fokus verlässt die Schublade → schließen (Button/Brand dahinter sind verdeckt).
        shell.addEventListener('focusout', function (e) {
            if (isOpen() && e.relatedTarget && !menuNav.contains(e.relatedTarget)) setOpen(false, false);
        });

        if (desktop) {
            var onChange = function () {
                if (desktop.matches && isOpen()) setOpen(false, false);
            };
            if (desktop.addEventListener) desktop.addEventListener('change', onChange);
            else if (desktop.addListener) desktop.addListener(onChange);
        }
    }

    // Aktiven Nav-Link markieren. Verglichen werden die aufgeloesten Pfade
    // (inkl. Praefix bei Branch-Previews), ohne Index-Datei und Schlussslash.
    function norm(path) {
        var p = path.replace(/index\.html$/, '').replace(/\/+$/, '');
        return p === '' ? '(root)' : p;
    }

    var here = norm(location.pathname);
    var links = document.querySelectorAll('.brand, #top-nav a');
    for (var i = 0; i < links.length; i++) {
        var a = links[i];
        if (a.origin !== location.origin) continue;
        if (norm(a.pathname) === here) a.setAttribute('aria-current', 'page');
    }
})();
