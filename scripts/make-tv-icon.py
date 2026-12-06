#!/usr/bin/env python3
"""Draw the tvOS app icon: the KJB logo inside a television set.

Writes the three parallax layers of both imagestacks in
ios/TV/Assets.xcassets/App Icon & Top Shelf Image.brandassets:

    Back    background wash, full bleed
    Middle  the television (bezel, stand) with the app logo on its screen
    Front   the glass: a soft diagonal highlight over the screen only

Every size is drawn at its own resolution from one 400x240 design, so nothing is
upscaled. Run from the repo root:

    python3 scripts/make-tv-icon.py            # write the assets
    python3 scripts/make-tv-icon.py --preview out.png   # one 800x480 composite
"""
import argparse
import os

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BRAND = os.path.join(ROOT, "ios", "TV", "Assets.xcassets",
                     "App Icon & Top Shelf Image.brandassets")
LOGO = os.path.join(ROOT, "public", "icons", "kjb-icon-512.png")

# 400x240 design units
DESIGN_W, DESIGN_H = 400, 240
TV = (34, 20, 366, 196)        # x0, y0, x1, y1
BEZEL = 9
SCREEN_RADIUS = 5
BODY_RADIUS = 13
LOGO_INSET = 13
NECK = (188, 196, 212, 207)
BASE = (152, 207, 248, 215)

# Owner 2026-12-04: inside the screen, the logo sits on the left with the
# features listed beside it, so the icon says what the app does.
FEATURES = [
    "The whole Bible, offline",
    "Listen, verse by verse",
    "Search by word or phrase",
    "Dyslexia-friendly typefaces",
    "The Gospel and resources",
]
LOGO_W = 96          # design units
FEATURE_PT = 13
# GitHub Actions runs this generator on macOS, while local previewing may be
# done on Linux. Prefer the platform's bundled sans-serif fonts and fall back
# to DejaVu when available.
def find_font(candidates):
    for candidate in candidates:
        if os.path.exists(candidate):
            return candidate
    raise FileNotFoundError("No supported font file found: " + ", ".join(candidates))

FONT_BOLD = find_font([
    "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
])
FONT_REGULAR = find_font([
    "/System/Library/Fonts/Supplemental/Arial.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
])
TEXT_COLOUR = (238, 243, 255)
BULLET_COLOUR = (255, 206, 64)

BG_TOP = (5, 9, 18)
BG_BOTTOM = (14, 36, 87)
BEZEL_TOP = (38, 43, 52)
BEZEL_BOTTOM = (17, 20, 25)


def scaled(size):
    w, h = size
    return w / DESIGN_W, h / DESIGN_H


def gradient(size, top, bottom):
    w, h = size
    col = Image.new("RGB", (1, h))
    px = col.load()
    for y in range(h):
        t = y / max(1, h - 1)
        px[0, y] = tuple(round(top[i] + (bottom[i] - top[i]) * t) for i in range(3))
    return col.resize((w, h), Image.BILINEAR)


def rounded(size, radius, ss=4):
    w, h = size
    mask = Image.new("L", (w * ss, h * ss), 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        (0, 0, w * ss - 1, h * ss - 1), radius=max(1, round(radius * ss)), fill=255)
    return mask.resize((w, h), Image.LANCZOS)


def back(size):
    """Full-bleed background: navy wash with a soft glow behind the set."""
    w, h = size
    sx, sy = scaled(size)
    img = gradient(size, BG_TOP, BG_BOTTOM).convert("RGBA")
    glow = Image.new("L", size, 0)
    cx, cy = w // 2, round(110 * sy)
    rx, ry = round(210 * sx), round(130 * sy)
    ImageDraw.Draw(glow).ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=90)
    glow = glow.filter(ImageFilter.GaussianBlur(round(60 * min(sx, sy))))
    img = Image.composite(Image.new("RGBA", size, (48, 92, 180, 255)), img, glow)
    return img.convert("RGB")


def middle(size, plain=False):
    """The app icon. Plain: the logo alone, which is what the dock shows. With
    the features: the logo inside a television, for the big landscape icon."""
    w, h = size
    sx, sy = scaled(size)
    s = min(sx, sy)
    layer = Image.new("RGBA", size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)

    if plain:
        # Owner 2026-12-04: the dock icon is the main app icon on its own.
        side = round(min(w, h) - 2 * 26 * s)
        logo = Image.open(LOGO).convert("RGBA").resize((side, side), Image.LANCZOS)
        logo.putalpha(rounded((side, side), max(3, round(side * 0.10))))
        layer.paste(logo, ((w - side) // 2, (h - side) // 2), logo)
        return layer, (0, 0, w, h), Image.new("L", size, 0)

    x0, y0, x1, y1 = (round(v * (sx if i % 2 == 0 else sy)) for i, v in enumerate(TV))

    # Stand first so the body sits over its neck.
    n = [round(v * (sx if i % 2 == 0 else sy)) for i, v in enumerate(NECK)]
    b = [round(v * (sx if i % 2 == 0 else sy)) for i, v in enumerate(BASE)]
    draw.rounded_rectangle(n, radius=max(1, round(3 * s)), fill=(26, 30, 37, 255))
    draw.rounded_rectangle(b, radius=max(1, round(4 * s)), fill=(20, 23, 29, 255))

    # Bezel: vertical metal-ish gradient clipped to a rounded rect.
    body = gradient((x1 - x0, y1 - y0), BEZEL_TOP, BEZEL_BOTTOM).convert("RGBA")
    body.putalpha(rounded(body.size, BODY_RADIUS * s))
    layer.paste(body, (x0, y0), body)

    # Screen.
    bezel = round(BEZEL * s)
    sc = (x0 + bezel, y0 + bezel, x1 - bezel, y1 - bezel)
    screen_mask = Image.new("L", size, 0)
    ImageDraw.Draw(screen_mask).rounded_rectangle(
        sc, radius=max(1, round(SCREEN_RADIUS * s)), fill=255)
    layer.paste(Image.new("RGBA", size, (4, 6, 10, 255)), (0, 0), screen_mask)

    # Logo on the left of the screen, the features listed beside it.
    inset = round(LOGO_INSET * s)
    side = round(LOGO_W * s)
    top = sc[1] + (sc[3] - sc[1] - side) // 2
    logo = Image.open(LOGO).convert("RGBA").resize((side, side), Image.LANCZOS)
    logo.putalpha(rounded((side, side), max(2, round(side * 0.10))))
    lx = sc[0] + inset
    layer.paste(logo, (lx, top), logo)

    # Feature list, shrunk to fit the column beside the logo.
    text_x = lx + side + round(14 * s)
    text_w = sc[2] - inset - text_x
    size_pt = max(6, round(FEATURE_PT * s))
    line_h = round(size_pt * 1.55)
    total = line_h * len(FEATURES)
    ty = sc[1] + (sc[3] - sc[1] - total) // 2
    bullet = "\u2022"
    for line in FEATURES:
        font = ImageFont.truetype(FONT_REGULAR, size_pt)
        # Shrink this line until it clears the bullet and fits the column.
        while size_pt > 6 and (draw.textlength(bullet + "  " + line, font=font)
                               > text_w - round(2 * s)):
            size_pt -= 1
            font = ImageFont.truetype(FONT_REGULAR, size_pt)
        draw.text((text_x, ty), bullet, font=font, fill=BULLET_COLOUR + (255,))
        draw.text((text_x + draw.textlength(bullet + " ", font=font), ty), line,
                  font=font, fill=TEXT_COLOUR + (255,))
        ty += line_h
    return layer, sc, screen_mask


def front(size, screen, screen_mask, plain=False):
    """Glass: diagonal highlight over the screen, plus a lit top edge."""
    if plain:
        return Image.new("RGBA", size, (0, 0, 0, 0))
    w, h = size
    sx, sy = scaled(size)
    s = min(sx, sy)
    layer = Image.new("RGBA", size, (0, 0, 0, 0))
    sheen = Image.new("L", size, 0)
    draw = ImageDraw.Draw(sheen)
    x0, y0, x1, y1 = screen
    draw.polygon([(x0, y0), (x1, y0), (x0, y1)], fill=46)
    sheen = sheen.filter(ImageFilter.GaussianBlur(round(18 * s)))
    sheen = Image.composite(sheen, Image.new("L", size, 0), screen_mask)
    layer.paste(Image.new("RGBA", size, (255, 255, 255, 255)), (0, 0), sheen)
    ImageDraw.Draw(layer).line(
        [(x0 + round(8 * s), y0 + max(1, round(1 * s))),
         (x1 - round(8 * s), y0 + max(1, round(1 * s)))],
        fill=(255, 255, 255, 26), width=max(1, round(1.5 * s)))
    return layer


def build(size, plain=False):
    b = back(size)
    m, screen, screen_mask = middle(size, plain=plain)
    f = front(size, screen, screen_mask, plain=plain)
    return b, m, f


def composite(size, plain=False):
    b, m, f = build(size, plain=plain)
    out = b.convert("RGBA")
    out = Image.alpha_composite(out, m)
    out = Image.alpha_composite(out, f)
    return out.convert("RGB")


def shelf(size):
    """The top shelf banner: the same set and feature list, centred on the wash."""
    w, h = size
    s = min(w / DESIGN_W, h / DESIGN_H)
    inner = (round(DESIGN_W * s), round(DESIGN_H * s))
    art = composite(inner)
    canvas = gradient(size, BG_TOP, BG_BOTTOM).convert("RGB")
    canvas.paste(art, ((w - inner[0]) // 2, (h - inner[1]) // 2))
    return canvas


def write_shelf():
    base = BRAND
    for imageset, size in (("Top Shelf Image.imageset", (1920, 720)),
                           ("Top Shelf Image Wide.imageset", (2320, 720))):
        for suffix, target in (("", size), ("@2x", (size[0] * 2, size[1] * 2))):
            path = os.path.join(base, imageset, f"shelf{suffix}.png")
            if not os.path.exists(path):
                continue
            shelf(target).save(path, optimize=True)
            print(f"wrote {os.path.relpath(path, ROOT)}  {target[0]}x{target[1]}")


def write(size, stack, plain=False):
    """Draw every layer of one imagestack at its own resolution."""
    base = os.path.join(BRAND, stack)
    folders = {"Back": "Back.imagestacklayer", "Middle": "Middle.imagestacklayer",
               "Front": "Front.imagestacklayer"}
    for suffix, target in (("", size), ("@2x", (size[0] * 2, size[1] * 2))):
        layers = dict(zip(("Back", "Middle", "Front"), build(target, plain=plain)))
        for key, folder in folders.items():
            path = os.path.join(base, folder, "Content.imageset", f"Layer 1{suffix}.png")
            if not os.path.exists(path):
                continue
            img = layers[key]
            if key == "Back":
                img.convert("RGB").save(path, optimize=True)
            else:
                img.convert("RGBA").save(path, optimize=True)
            print(f"wrote {os.path.relpath(path, ROOT)}  {target[0]}x{target[1]}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--preview", help="write a flattened 800x480 preview here")
    args = ap.parse_args()
    if args.preview:
        composite((800, 480)).save(args.preview, optimize=True)
        print(f"preview {args.preview}")
        return
    # Owner 2026-12-04: App Store Connect lists two layered assets for the Apple
    # TV build, the App Store Icon and the Home Screen, and they differ. The App
    # Store Icon is the plain main app icon; the Home Screen asset is the icon in
    # a television with the features beside it, the same artwork as the top shelf.
    write((400, 240), "App Icon.imagestack", plain=False)
    write((1280, 768), "App Icon - App Store.imagestack", plain=True)
    write_shelf()


if __name__ == "__main__":
    main()
