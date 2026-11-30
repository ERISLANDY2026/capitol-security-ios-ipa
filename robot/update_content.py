#!/usr/bin/env python3
"""Capitol website robot — v1.18 (INFORME §28).

Hourly job (GitHub Actions, .github/workflows/website-robot.yml). It reads
the company's OWN public website (capitolsecurity.net), extracts the
content the app shows — contact data, the services texts and the site's
gallery photos — and, ONLY if the extracted content changed, republishes
the live-content channel (docs/content.json + docs/img/) that every
installed copy of the app reads at open (GitHub Pages).

Design rules:
  * Compare the EXTRACTED content, never the raw HTML (GoDaddy pages carry
    cosmetic noise — class hashes, timestamps — that must not trigger a
    republication). The comparison key is a SHA-256 of the canonical
    extracted payload.
  * Idempotent: with no change it writes nothing and exits 0.
  * Gallery images are downloaded/rebuilt ONLY when the ordered gallery
    asset list changes; a text-only change reuses the published images.
  * WhatsApp rule: the site links its "WhatsApp" button to the landline
    (wa.me/<same number as tel:>). A landline cannot be a WhatsApp line,
    so the robot publishes `whatsapp: null` (and `whatsappSite` for the
    record) whenever the site's wa.me number equals the phone number;
    the app then keeps its bundled WhatsApp number. If the site ever
    publishes a distinct wa.me number, it flows through automatically.
  * Excluded from the gallery: the site logo (blob-a8c4d09.png), favicons,
    assets already bundled in the app under the same source name
    (church.jpg -> img/church.jpg) and assets narrower than 300 px.

Only stdlib + Pillow are used. Exit code 0 = success (changed or not);
non-zero = the run failed and nothing was published.
"""
import hashlib
import html as htmlmod
import io
import json
import os
import re
import sys
import urllib.request
from datetime import datetime, timezone
from html.parser import HTMLParser

SITE = "https://capitolsecurity.net"
PAGES = ["/", "/about", "/services", "/gallery", "/apply"]
UA = "Mozilla/5.0 (compatible; CapitolContentRobot/1.0; +https://capitolsecurity.net)"
LOGO_ASSETS = {"blob-a8c4d09.png"}
BUNDLED_ASSETS = {"church.jpg"}  # already in the app as img/church.jpg
MIN_PHOTO_WIDTH = 300
IMG_MAX_WIDTH = 1000  # the app's gallery recipe (v1.16 §24.5)
IMG_QUALITY = 78


def fetch(url, binary=False, timeout=60):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        data = r.read()
    return data if binary else data.decode("utf-8", "replace")


# ---------------------------------------------------------------- DOM ----
class Node:
    __slots__ = ("tag", "attrs", "children", "text")

    def __init__(self, tag, attrs):
        self.tag = tag
        self.attrs = dict(attrs)
        self.children = []
        self.text = ""


class DomBuilder(HTMLParser):
    VOID = {"br", "img", "hr", "meta", "link", "input", "source", "wbr"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = Node("root", [])
        self.stack = [self.root]

    def handle_starttag(self, tag, attrs):
        n = Node(tag, attrs)
        self.stack[-1].children.append(n)
        if tag not in self.VOID:
            self.stack.append(n)

    def handle_startendtag(self, tag, attrs):
        self.stack[-1].children.append(Node(tag, attrs))

    def handle_endtag(self, tag):
        for i in range(len(self.stack) - 1, 0, -1):
            if self.stack[i].tag == tag:
                del self.stack[i:]
                break

    def handle_data(self, data):
        self.stack[-1].text += data


def parse_html(text):
    p = DomBuilder()
    p.feed(text)
    return p.root


def walk(node):
    yield node
    for c in node.children:
        yield from walk(c)


def node_text(node):
    parts = [node.text]
    for c in node.children:
        parts.append(node_text(c))
    return "".join(parts)


def block_lines(node):
    """Split a content subtree into text lines at block boundaries."""
    lines = []

    def rec(n, buf):
        if n.tag in ("p", "div", "li", "h1", "h2", "h3", "h4", "h5", "section"):
            if buf and buf[-1].strip():
                lines.append(buf[-1])
            buf.append("")
        if n.text.strip():
            buf[-1] = (buf[-1] + " " + n.text.strip()).strip() if buf else n.text.strip()
            if not buf:
                buf.append(n.text.strip())
        for c in n.children:
            rec(c, buf)
        if n.tag == "br":
            buf.append("")

    buf = [""]
    rec(node, buf)
    if buf and buf[-1].strip():
        lines.append(buf[-1])
    out = []
    for ln in lines:
        ln = re.sub(r"\s+", " ", ln).strip()
        if ln:
            out.append(ln)
    return out


def clean(s):
    return re.sub(r"\s+", " ", htmlmod.unescape(s or "")).strip()


# ---------------------------------------------------------- extraction ----
def extract_contact(home_html, home_root):
    tel = re.findall(r'href="tel:\+?(\d+)"', home_html)
    phone_digits = tel[0] if tel else None
    wa = re.findall(r"wa\.me/(\d+)", home_html)
    wa_site = wa[0] if wa else None
    mail = re.findall(r'mailto:([^"?]+)', home_html)
    email = mail[0] if mail else None
    # Address / hours / display phone come from the home page's rendered
    # text lines (block lines keep each GoDaddy text block separate, so
    # nothing gets glued to its neighbours).
    lines = block_lines(home_root)
    blob = "\n".join(lines)
    phone_display = None
    disp = re.search(r"\(\d{3}\)\s*\d{3}\s*-\s*\d{4}", blob)
    if disp:
        phone_display = re.sub(r"\s*-\s*", "-", re.sub(r"\s+", " ", disp.group(0)))
    addr = re.search(
        r"\d{3,5}\s+[\w ]+?Avenue\s*#\s*\d+\s*,\s*Hialeah\s*,\s*Florida\s*\d{5}",
        blob)
    address = None
    if addr:
        address = re.sub(r"\s+", " ", addr.group(0))
        address = re.sub(r"#\s+", "#", address)
        address = re.sub(r"\s+,", ",", address)
    lic = re.search(r"\bB-\d{4,}\b", blob)
    hours = None
    for ln in lines:
        if "OPEN 24 HOURS" in ln:
            hours = ln
            break
    contact = {
        "phoneDisplay": phone_display,
        "phoneTel": ("+1" + phone_digits) if phone_digits else None,
        "email": email,
        "address": address,
        "license": lic.group(0) if lic else None,
        "hoursLine": clean(hours) if hours else None,
        # WhatsApp rule (see module docstring): only a DISTINCT wa.me
        # number is a real WhatsApp line.
        "whatsapp": wa_site if (wa_site and phone_digits and wa_site != phone_digits
                                and wa_site != "1" + phone_digits) else None,
        "whatsappSite": wa_site,
    }
    return contact


def extract_services(services_root):
    services = []
    for n in walk(services_root):
        if n.attrs.get("data-ux") == "ContentBasic":
            heading = None
            body = None
            for d in walk(n):
                if d.tag == "h4" and heading is None:
                    heading = clean(node_text(d))
                if d.attrs.get("data-ux") == "ContentText" and body is None:
                    body = d
            if not heading or body is None:
                continue
            lines = block_lines(body)
            # Everything before the first bullet is the intro (some
            # services split it into a paragraph + an "…include:" lead-in
            # line); everything after the bullets is the closing.
            intro_parts, bullets, closing_parts = [], [], []
            seen_bullet = False
            for ln in lines:
                if ln.startswith("* ") or ln.startswith("• ") or ln.startswith("*"):
                    bullets.append(ln.lstrip("*• ").strip())
                    seen_bullet = True
                elif not seen_bullet:
                    intro_parts.append(ln)
                else:
                    closing_parts.append(ln)
            services.append({
                "name": heading.title().replace(" & ", " & "),
                "intro": " ".join(intro_parts),
                "bullets": bullets,
                "closing": " ".join(closing_parts),
            })
    return services


def extract_services_intro(services_root):
    for ln in block_lines(services_root):
        if ln.startswith("At Capitol Security Services, we customize"):
            return ln
    return ""


def extract_gallery(gallery_html):
    """Ordered gallery photos from the /gallery page's widget scripts."""
    scripts = re.findall(r'src="(//img1\.wsimg\.com/blobby/go/[^"]+/script\.js)"',
                         gallery_html)
    assets = []
    seen = set()
    for src in scripts:
        js = fetch("https:" + src)
        js = js.replace('\\"', '"').replace("\\/", "/")
        # The widget's objects do not all keep the same key order, so the
        # dimensions are looked up in the text window before each URL
        # instead of demanding one fixed object shape.
        for m in re.finditer(r'"image":\s*"(//img1\.wsimg\.com/isteam/ip/[^"]+)"', js):
            url = m.group(1)
            name = url.rsplit("/", 1)[-1]
            if name in seen:
                continue
            seen.add(name)
            if name in LOGO_ASSETS or name in BUNDLED_ASSETS:
                continue
            if name.startswith("favicon"):
                continue
            window = js[max(0, m.start() - 400):m.start()]
            wm = re.findall(r'"oWidth":\s*(\d+)', window)
            hm = re.findall(r'"oHeight":\s*(\d+)', window)
            w = int(wm[-1]) if wm else 0
            h = int(hm[-1]) if hm else 0
            if 0 < w < MIN_PHOTO_WIDTH:
                continue
            assets.append({"asset": name, "url": "https:" + url, "w": w, "h": h})
    return assets


# ------------------------------------------------------------ publish ----
def canonical(payload):
    return json.dumps(payload, ensure_ascii=False, sort_keys=True,
                      separators=(",", ":"))


def build_images(gallery, out_dir):
    from PIL import Image
    img_dir = os.path.join(out_dir, "img")
    os.makedirs(img_dir, exist_ok=True)
    # clear previous channel images (full rebuild of the set)
    for f in os.listdir(img_dir):
        if re.fullmatch(r"w\d+\.jpg", f):
            os.remove(os.path.join(img_dir, f))
    out = []
    for g in gallery:
        raw = fetch(g["url"], binary=True)
        im = Image.open(io.BytesIO(raw))
        if im.width < MIN_PHOTO_WIDTH:
            print("  skip %s — only %d px wide" % (g["asset"], im.width))
            continue
        im = im.convert("RGB")
        i = len(out) + 1
        if im.width > IMG_MAX_WIDTH:
            im = im.resize((IMG_MAX_WIDTH,
                            round(im.height * IMG_MAX_WIDTH / im.width)),
                           Image.LANCZOS)
        name = "w%02d.jpg" % i
        path = os.path.join(img_dir, name)
        im.save(path, "JPEG", quality=IMG_QUALITY, progressive=True, optimize=True)
        with open(path, "rb") as fh:
            sha = hashlib.sha256(fh.read()).hexdigest()
        out.append({"src": "img/" + name, "w": im.width, "h": im.height,
                    "sha256": sha, "asset": g["asset"]})
        print("  image %s <- %s (%dx%d)" % (name, g["asset"], im.width, im.height))
    return out


def main():
    out_dir = sys.argv[1] if len(sys.argv) > 1 else os.path.join(
        os.path.dirname(os.path.abspath(__file__)), "..", "docs")
    out_dir = os.path.abspath(out_dir)
    os.makedirs(out_dir, exist_ok=True)
    print("robot: reading", SITE)

    pages_html = {}
    for p in PAGES:
        pages_html[p] = fetch(SITE + p)
        print("  fetched", p, len(pages_html[p]), "bytes")
    home_root = parse_html(pages_html["/"])
    services_root = parse_html(pages_html["/services"])

    contact = extract_contact(pages_html["/"], home_root)
    services = extract_services(services_root)
    services_intro = extract_services_intro(services_root)
    gallery = extract_gallery(pages_html["/gallery"])
    print("robot: contact =", json.dumps(contact, ensure_ascii=False))
    print("robot: services =", [s["name"] for s in services])
    print("robot: gallery assets =", [g["asset"] for g in gallery])

    if not contact.get("phoneTel") or not services or not gallery:
        print("robot: ERROR — extraction incomplete; refusing to publish",
              file=sys.stderr)
        return 2

    core = {
        "contact": contact,
        "servicesIntro": services_intro,
        "services": services,
        "gallery": [{"asset": g["asset"], "w": g["w"], "h": g["h"]}
                    for g in gallery],
    }
    content_hash = hashlib.sha256(canonical(core).encode("utf-8")).hexdigest()

    existing = None
    cpath = os.path.join(out_dir, "content.json")
    if os.path.exists(cpath):
        try:
            existing = json.load(open(cpath, encoding="utf-8"))
        except Exception:
            existing = None
    if existing and existing.get("contentHash") == content_hash:
        print("robot: NO CHANGE (contentHash %s) — nothing to publish"
              % content_hash[:12])
        return 0

    prev_assets = []
    if existing:
        prev_assets = [g.get("asset") for g in existing.get("gallery", [])]
    new_assets = [g["asset"] for g in gallery]
    if existing and prev_assets == new_assets and os.path.isdir(
            os.path.join(out_dir, "img")):
        print("robot: text-only change — reusing published gallery images")
        gallery_out = existing["gallery"]
    else:
        print("robot: gallery set changed — rebuilding images")
        gallery_out = build_images(gallery, out_dir)

    doc = {
        "version": content_hash[:12],
        "contentHash": content_hash,
        "generated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": SITE,
        "contact": contact,
        "servicesIntro": services_intro,
        "services": services,
        "gallery": gallery_out,
    }
    with open(cpath, "w", encoding="utf-8") as fh:
        json.dump(doc, fh, ensure_ascii=False, indent=1)
    with open(os.path.join(out_dir, "index.html"), "w", encoding="utf-8") as fh:
        fh.write("<!DOCTYPE html><html><head><meta charset=\"utf-8\">"
                 "<title>Capitol Security Services — live content channel"
                 "</title></head><body><h1>Capitol Security Services — "
                 "live content channel</h1><p>Generated by the website "
                 "robot from capitolsecurity.net. Version %s · %s</p>"
                 "<p><a href=\"content.json\">content.json</a></p>"
                 "</body></html>" % (doc["version"], doc["generated"]))
    print("robot: PUBLISHED version %s" % doc["version"])
    return 0


if __name__ == "__main__":
    sys.exit(main())
