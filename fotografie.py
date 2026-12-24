#!/usr/bin/env python3
"""Fotografie-Projekte: Bilder aufbereiten und Seiten erzeugen.

Daten:   fotografie/<projekt>/projekt.json   (Titel, Text, Bildliste)
Bilder:  static/images/fotografie/<projekt>/ (fertige Webversionen, im Repo)

Aufrufe:
  fotografie.py import <projekt> <bild>...  Webversionen erzeugen (480/960/1600 px,
                                            AVIF, WebP, JPEG; sRGB, ohne EXIF) und
                                            die Bilder an projekt.json anhaengen
  fotografie.py build <site-dir>            HTML-Seiten + fotografie.css erzeugen
  fotografie.py txt [<projekt>]             Textinhalt fuer die curl-Version

Die Originale gehoeren nicht ins Repo. `import` braucht Pillow mit AVIF-Support
(requirements.txt), `build` und `txt` nur die Standardbibliothek.
"""
import html
import json
import os
import re
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(ROOT, "fotografie")
IMAGES = os.path.join(ROOT, "static", "images", "fotografie")
URL_IMAGES = "/images/fotografie"
WIDTHS = (480, 960, 1600)
QUALITY = {"avif": 50, "webp": 78, "jpg": 82}
SLUG_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")

# Ohne Projekte ist die Seite leer und nicht verlinkt: dann nicht indexieren.
# Wird in cmd_build gesetzt.
NOINDEX = True


# ---------------------------------------------------------------- Daten

def projects():
    """Alle Projekte, neueste zuerst (nach `datum`, dann Slug)."""
    result = []
    if not os.path.isdir(DATA):
        return result
    for slug in sorted(os.listdir(DATA)):
        path = os.path.join(DATA, slug, "projekt.json")
        if not os.path.isfile(path):
            continue
        if not SLUG_RE.match(slug):
            sys.exit(f"fotografie: ungueltiger Projektname {slug!r} (a-z, 0-9, -)")
        with open(path, encoding="utf-8") as f:
            p = json.load(f)
        p["slug"] = slug
        p.setdefault("bilder", [])
        result.append(p)
    result.sort(key=lambda p: (p.get("datum", ""), p["slug"]), reverse=True)
    return result


def load_project(slug):
    path = os.path.join(DATA, slug, "projekt.json")
    if os.path.isfile(path):
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    return {"titel": slug, "datum": "", "ort": "", "text": "", "titelbild": "", "bilder": []}


def save_project(slug, p):
    os.makedirs(os.path.join(DATA, slug), exist_ok=True)
    p = {k: v for k, v in p.items() if k != "slug"}
    with open(os.path.join(DATA, slug, "projekt.json"), "w", encoding="utf-8") as f:
        json.dump(p, f, ensure_ascii=False, indent=2)
        f.write("\n")


def variant(slug, nr, width, ext):
    return f"{slug}-{nr}-{width}.{ext}"


def widths_for(bild):
    """Vorhandene Breiten eines Bildes (nie hochskaliert)."""
    ws = [w for w in WIDTHS if w < bild["breite"]]
    ws.append(min(bild["breite"], WIDTHS[-1]))
    return sorted(set(ws))


def height_for(bild, width):
    return round(bild["hoehe"] * width / bild["breite"])


# ---------------------------------------------------------------- import

def camera_data(im):
    """Kameradaten fuer die Bildunterschrift, bewusst ohne GPS/Seriennummer."""
    exif = im.getexif()
    sub = exif.get_ifd(0x8769)
    out = {}
    model = exif.get(0x0110)
    if model:
        out["kamera"] = str(model).strip("\x00 ")
    focal35 = sub.get(41989)
    focal = sub.get(37386)
    if focal35:
        out["brennweite"] = f"{int(focal35)} mm"
    elif focal:
        out["brennweite"] = f"{float(focal):g} mm"
    if sub.get(33437):
        out["blende"] = f"f/{float(sub[33437]):g}"
    exp = sub.get(33434)
    if exp:
        exp = float(exp)
        out["zeit"] = f"1/{round(1 / exp)} s" if 0 < exp < 1 else f"{exp:g} s"
    if sub.get(34855):
        out["iso"] = f"ISO {int(sub[34855])}"
    taken = sub.get(36867)
    if taken:
        out["aufgenommen"] = str(taken)[:10].replace(":", "-")
    return out


def to_srgb(im):
    """Nach sRGB wandeln. Adobe liefert z. B. Display-P3-PNGs."""
    import io
    from PIL import ImageCms, ImageOps
    im = ImageOps.exif_transpose(im)
    icc = im.info.get("icc_profile")
    if im.mode not in ("RGB",):
        im = im.convert("RGB")
    if icc:
        src = ImageCms.ImageCmsProfile(io.BytesIO(icc))
        dst = ImageCms.createProfile("sRGB")
        im = ImageCms.profileToProfile(im, src, dst, renderingIntent=0, outputMode="RGB")
    return im


def cmd_import(slug, files):
    from PIL import Image
    if not SLUG_RE.match(slug):
        sys.exit(f"fotografie: ungueltiger Projektname {slug!r} (a-z, 0-9, -)")
    p = load_project(slug)
    outdir = os.path.join(IMAGES, slug)
    os.makedirs(outdir, exist_ok=True)
    nr = max((int(b["nr"]) for b in p["bilder"]), default=0)
    for path in files:
        nr += 1
        key = f"{nr:02d}"
        with Image.open(path) as src:
            meta = camera_data(src)
            im = to_srgb(src)
        bild = {"nr": key, "titel": "", "alt": "", "breite": im.width, "hoehe": im.height}
        bild.update(meta)
        for w in widths_for(bild):
            small = im if w == im.width else im.resize((w, height_for(bild, w)), Image.LANCZOS)
            # Kein exif=/icc_profile= uebergeben: die Dateien sind metadatenfrei (sRGB implizit).
            small.save(os.path.join(outdir, variant(slug, key, w, "avif")), quality=QUALITY["avif"])
            small.save(os.path.join(outdir, variant(slug, key, w, "webp")), quality=QUALITY["webp"], method=6)
            if w == widths_for(bild)[-1]:
                small.save(os.path.join(outdir, variant(slug, key, w, "jpg")), quality=QUALITY["jpg"],
                           optimize=True, progressive=True)
        p["bilder"].append(bild)
        if not p.get("titelbild"):
            p["titelbild"] = key
        print(f"{slug}-{key}: {os.path.basename(path)} ({im.width}x{im.height})")
    save_project(slug, p)


# ---------------------------------------------------------------- HTML

E = html.escape


def head(title, description):
    robots = '\n    <meta name="robots" content="noindex"/>' if NOINDEX else ""
    return f"""<!doctype html>
<html lang="de">
<head>
    <title>{E(title)} | Lars Junker</title>
    <!-- include:head -->
    <link rel="stylesheet" href="/static/fotografie.css?v=1">
    <meta name="description" content="{E(description)}"/>{robots}
</head>
<body class="rosa">
<div id="container">
    <header>
        <!-- include:nav -->
    </header>

    <main>
"""


FOOT = """    </main>

    <!-- include:footer -->
</div>
</body>
</html>
"""


def picture(slug, bild, sizes, cls, lazy=True, priority=False):
    ws = widths_for(bild)
    big = ws[-1]
    srcset = lambda ext: ", ".join(f"{URL_IMAGES}/{slug}/{variant(slug, bild['nr'], w, ext)} {w}w" for w in ws)
    attrs = 'loading="lazy" decoding="async"' if lazy else 'decoding="async"'
    if priority:
        attrs += ' fetchpriority="high"'
    alt = bild.get("alt") or bild.get("titel") or ""
    return (f'<picture class="{cls}">'
            f'<source type="image/avif" srcset="{srcset("avif")}" sizes="{sizes}">'
            f'<source type="image/webp" srcset="{srcset("webp")}" sizes="{sizes}">'
            f'<img src="{URL_IMAGES}/{slug}/{variant(slug, bild["nr"], big, "jpg")}" '
            f'width="{bild["breite"]}" height="{bild["hoehe"]}" alt="{E(alt)}" {attrs}>'
            f'</picture>')


def meta_line(p, sep=" · "):
    parts = [p.get(k, "") for k in ("zeitraum", "ort")]
    parts.append(f"{len(p['bilder'])} Bilder")
    return sep.join(x for x in parts if x)


def exif_line(bild):
    return " · ".join(bild[k] for k in ("brennweite", "blende", "zeit", "iso") if bild.get(k))


def overview_html(ps):
    out = [head("Fotografie", "Fotoprojekte von Lars Junker.")]
    out.append('        <h1 class="title">Fotografie</h1>\n')
    out.append('        <p class="content">Fotoprojekte, meistens mit dem iPhone fotografiert.</p>\n')
    if not ps:
        out.append('        <p class="content">Noch keine Projekte, bald gibt es hier die ersten.</p>\n')
    out.append('        <ul class="foto-projects">\n')
    for i, p in enumerate(ps):
        cover = next((b for b in p["bilder"] if b["nr"] == p.get("titelbild")), p["bilder"][0] if p["bilder"] else None)
        img = picture(p["slug"], cover, "(max-width: 650px) 100vw, 360px", "foto-cover", lazy=i > 2) if cover else ""
        out.append(f'            <li><a href="/fotografie/{p["slug"]}/">{img}'
                   f'<span class="foto-project-title">{E(p.get("titel", p["slug"]))}</span>'
                   f'<span class="foto-project-meta">{E(meta_line(p))}</span></a></li>\n')
    out.append("        </ul>\n")
    out.append(FOOT)
    return "".join(out)


def project_html(p, prev, nxt):
    slug = p["slug"]
    out = [head(p.get("titel", slug), p.get("text", "")[:150] or f"Fotoprojekt {p.get('titel', slug)}")]
    out.append(f'        <h1 class="title">{E(p.get("titel", slug))}</h1>\n')
    out.append(f'        <p class="foto-back"><a href="/fotografie/">← Fotografie</a></p>\n')
    out.append(f'        <p class="foto-project-meta">{E(meta_line(p))}</p>\n')
    for para in [x for x in p.get("text", "").split("\n\n") if x.strip()]:
        out.append(f'        <p class="content">{E(para.strip())}</p>\n')
    out.append('        <div class="foto-gallery">\n')
    for i, b in enumerate(p["bilder"]):
        big = widths_for(b)[-1]
        caption = b.get("titel", "")
        ex = exif_line(b)
        img = picture(slug, b, "(max-width: 650px) 100vw, 50vw", "foto-img", lazy=i > 3, priority=i == 0)
        out.append(f'            <a class="foto-item fg-{slug}-{b["nr"]}" '
                   f'href="{URL_IMAGES}/{slug}/{variant(slug, b["nr"], big, "jpg")}" '
                   f'data-caption="{E(caption)}" data-exif="{E(ex)}">{img}</a>\n')
    out.append("        </div>\n")
    out.append('        <nav class="foto-pager" aria-label="Weitere Projekte">\n')
    if prev:
        out.append(f'            <a href="/fotografie/{prev["slug"]}/" rel="prev">← {E(prev.get("titel", prev["slug"]))}</a>\n')
    if nxt:
        out.append(f'            <a href="/fotografie/{nxt["slug"]}/" rel="next">{E(nxt.get("titel", nxt["slug"]))} →</a>\n')
    out.append("        </nav>\n")
    out.append(FOOT)
    return "".join(out)


def gallery_css(ps):
    """Seitenverhaeltnisse fuer die Galerie-Zeilen. Die CSP verbietet Inline-Styles,
    daher eine Klasse pro Bild in einer generierten Datei."""
    lines = ["/* generiert von fotografie.py, nicht von Hand bearbeiten */"]
    for p in ps:
        for b in p["bilder"]:
            r = b["breite"] / b["hoehe"]
            lines.append(f".fg-{p['slug']}-{b['nr']}{{flex-grow:{r:.4f};flex-basis:{r * 240:.1f}px}}")
    return "\n".join(lines) + "\n"


def render(src, dst):
    with tempfile.NamedTemporaryFile("w", suffix=".html", delete=False, encoding="utf-8") as f:
        f.write(src)
        tmp = f.name
    try:
        page = subprocess.run([os.path.join(ROOT, "make", "make-page"), tmp],
                              check=True, capture_output=True, text=True).stdout
    finally:
        os.unlink(tmp)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    with open(dst, "w", encoding="utf-8") as f:
        f.write(page)


def cmd_build(site):
    global NOINDEX
    ps = projects()
    NOINDEX = not ps
    render(overview_html(ps), os.path.join(site, "fotografie", "index.html"))
    for i, p in enumerate(ps):
        prev = ps[i - 1] if i > 0 else None
        nxt = ps[i + 1] if i + 1 < len(ps) else None
        render(project_html(p, prev, nxt), os.path.join(site, "fotografie", p["slug"], "index.html"))
    os.makedirs(os.path.join(site, "static"), exist_ok=True)
    with open(os.path.join(site, "static", "fotografie.css"), "w", encoding="utf-8") as f:
        f.write(gallery_css(ps))


# ---------------------------------------------------------------- Text (curl)

def cmd_txt(slug=None):
    ps = projects()
    if slug is None:
        print("Fotoprojekte:")
        print()
        if not ps:
            print("Noch keine Projekte, bald gibt es hier die ersten.")
        for p in ps:
            print(f"- {p.get('titel', p['slug'])} ({meta_line(p, ', ')})")
            print(f"  https://kryptikk.de/fotografie/{p['slug']}")
        return
    p = next((p for p in ps if p["slug"] == slug), None)
    if p is None:
        sys.exit(f"fotografie: unbekanntes Projekt {slug!r}")
    print(p.get("titel", slug))
    print(meta_line(p, ", "))
    for para in [x for x in p.get("text", "").split("\n\n") if x.strip()]:
        print()
        print(para.strip())
    print()
    for b in p["bilder"]:
        big = widths_for(b)[-1]
        print(f"{b['nr']}  {b.get('titel') or 'ohne Titel'}")
        print(f"    https://kryptikk.de{URL_IMAGES}/{slug}/{variant(slug, b['nr'], big, 'jpg')}")


def main(argv):
    if len(argv) >= 3 and argv[0] == "import":
        cmd_import(argv[1], argv[2:])
    elif len(argv) == 2 and argv[0] == "build":
        cmd_build(argv[1])
    elif argv[:1] == ["txt"] and len(argv) <= 2:
        cmd_txt(argv[1] if len(argv) == 2 else None)
    elif argv[:1] == ["slugs"] and len(argv) == 1:
        for p in projects():
            print(p["slug"])
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1:])
