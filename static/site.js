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
        var desktop = window.matchMedia ? window.matchMedia('(min-width: 1001px)') : null;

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

// Fotografie: Lightbox fuer die Galerie (natives <dialog>). Ohne JS oeffnet der
// Link einfach das grosse JPEG.
(function () {
    var gallery = document.querySelector('.foto-gallery');
    if (!gallery || typeof HTMLDialogElement !== 'function') return;
    var items = Array.prototype.slice.call(gallery.querySelectorAll('.foto-item'));
    if (!items.length) return;

    var dialog = document.createElement('dialog');
    dialog.className = 'foto-lightbox';
    dialog.setAttribute('aria-label', 'Bildansicht');
    dialog.innerHTML =
        '<figure><img alt=""><figcaption><span class="foto-caption"></span>' +
        '<span class="foto-exif"></span></figcaption></figure>' +
        '<button type="button" class="foto-close" aria-label="Schließen">×</button>' +
        '<button type="button" class="foto-prev" aria-label="Vorheriges Bild">‹</button>' +
        '<button type="button" class="foto-next" aria-label="Nächstes Bild">›</button>';
    document.body.appendChild(dialog);

    var img = dialog.querySelector('img');
    var caption = dialog.querySelector('.foto-caption');
    var exif = dialog.querySelector('.foto-exif');
    var current = 0;

    function show(i) {
        current = (i + items.length) % items.length;
        var a = items[current];
        var thumb = a.querySelector('img');
        img.src = a.getAttribute('href');
        img.alt = thumb ? thumb.alt : '';
        caption.textContent = a.getAttribute('data-caption') || '';
        exif.textContent = a.getAttribute('data-exif') || '';
    }

    items.forEach(function (a, i) {
        a.addEventListener('click', function (e) {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
            e.preventDefault();
            show(i);
            dialog.showModal();
        });
    });

    dialog.querySelector('.foto-close').addEventListener('click', function () { dialog.close(); });
    dialog.querySelector('.foto-prev').addEventListener('click', function () { show(current - 1); });
    dialog.querySelector('.foto-next').addEventListener('click', function () { show(current + 1); });
    dialog.addEventListener('click', function (e) {
        if (e.target === dialog || e.target.tagName === 'FIGURE') dialog.close();
    });
    dialog.addEventListener('close', function () {
        var a = items[current];
        if (a) a.focus();
    });
    document.addEventListener('keydown', function (e) {
        if (!dialog.open) return;
        if (e.key === 'ArrowLeft') show(current - 1);
        if (e.key === 'ArrowRight') show(current + 1);
    });

    // Wischen auf dem Handy
    var startX = null;
    dialog.addEventListener('touchstart', function (e) { startX = e.touches[0].clientX; }, { passive: true });
    dialog.addEventListener('touchend', function (e) {
        if (startX === null) return;
        var dx = e.changedTouches[0].clientX - startX;
        startX = null;
        if (Math.abs(dx) > 50) show(current + (dx < 0 ? 1 : -1));
    });
})();
