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

from PIL import Image, ImageDraw, ImageFilter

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


def middle(size):
    """The television: bezel, screen, stand, with the app logo on the screen."""
    w, h = size
    sx, sy = scaled(size)
    s = min(sx, sy)
    layer = Image.new("RGBA", size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)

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

    # Logo, square, centred on the screen, corners eased so it reads as a screen.
    inset = round(LOGO_INSET * s)
    side = min(sc[2] - sc[0], sc[3] - sc[1]) - inset * 2
    logo = Image.open(LOGO).convert("RGBA").resize((side, side), Image.LANCZOS)
    logo.putalpha(rounded((side, side), max(2, round(side * 0.10))))
    lx = (sc[0] + sc[2] - side) // 2
    ly = (sc[1] + sc[3] - side) // 2
    layer.paste(logo, (lx, ly), logo)
    return layer, sc, screen_mask


def front(size, screen, screen_mask):
    """Glass: diagonal highlight over the screen, plus a lit top edge."""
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


def build(size):
    b = back(size)
    m, screen, screen_mask = middle(size)
    f = front(size, screen, screen_mask)
    return b, m, f


def composite(size):
    b, m, f = build(size)
    out = b.convert("RGBA")
    out = Image.alpha_composite(out, m)
    out = Image.alpha_composite(out, f)
    return out.convert("RGB")


def write(size, stack):
    """Draw every layer of one imagestack at its own resolution."""
    base = os.path.join(BRAND, stack)
    folders = {"Back": "Back.imagestacklayer", "Middle": "Middle.imagestacklayer",
               "Front": "Front.imagestacklayer"}
    for suffix, target in (("", size), ("@2x", (size[0] * 2, size[1] * 2))):
        layers = dict(zip(("Back", "Middle", "Front"), build(target)))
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
    write((400, 240), "App Icon.imagestack")
    write((1280, 768), "App Icon - App Store.imagestack")


if __name__ == "__main__":
    main()
